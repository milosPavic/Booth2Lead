<?php
declare(strict_types=1);

// Paths and identifiers are verified before dispatch. Legacy or newly upgraded
// installations first obtain their grant via the original server-side checks.
function tryDisplayRequest(string $action, string $pinned): void
{
    $get = $_SERVER['REQUEST_METHOD'] === 'GET';
    $file = isset($_GET['file']);
    $data = [];
    if ($get) {
        if ($file ? $action !== '' : $action !== 'kiosk') return;
    } else {
        if ($file || ($_SERVER['HTTP_X_BOOTH'] ?? '') !== '1' ||
            !in_array($action, ['status','leaderboard','visit','survey-open','survey-status','survey-cancel'],true)) return;
        $data = json_decode(file_get_contents('php://input'),true);
        if (!is_array($data) || ($action === 'visit' &&
            !in_array($data['kind'] ?? '', ['score','analytics','survey'],true))) return;
        if ($action === 'visit' && ($data['kind'] ?? '') === 'survey') {
            if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 131072) fail('Request too large.',413);
        } elseif (($data['kind'] ?? '') !== 'analytics' && (int)($_SERVER['CONTENT_LENGTH'] ?? 0)>4096) return;
    }
    $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '';
    $route = appRoute(substr($path, strlen(appMount()) - 1));
    if (!$route) return;
    $keyShow = $_SERVER['HTTP_X_SHOW'] ?? '';
    $device = $get ? ($_SERVER['HTTP_X_DISPLAY_ID'] ?? '') : ($data['device'] ?? '');
    if ($get && $device === '') return;
    $key = $_SERVER['HTTP_X_DISPLAY_KEY'] ?? '';
    if (!preg_match('/^[a-z0-9-]{1,64}$/D',$keyShow) || !is_string($device) ||
        !preg_match('/^[a-f0-9-]{36}$/D',$device) || !preg_match('/^[a-f0-9]{64}$/D',$key) ||
        (!$get && ($data['slug'] ?? '') !== $keyShow) ||
        ($action === 'kiosk' && ($_GET['show'] ?? $keyShow) !== $keyShow)) fail('Display unavailable.',403);
    $root = showRoot($route);
    if (!is_dir($root)) fail('Display unavailable.',403);
    if (!is_dir($root.'/content')) fail('Show not published. Please try again later.',503);
    $dir = $root.'/live';
    $path = $dir.'/devices/'.$device.'.json';
    if (!is_file($path)) return;
    $grant = withFileLock($dir.'/devices.lock',LOCK_SH,fn() => readShowJson($path));
    if (!$grant) return;
    if ($grant['uuid'] !== $device || $grant['route'] !== $route ||
        !hash_equals($grant['digest'],hash('sha256',$key))) fail('Display unavailable.',403);
    $show = readPublication($root);
    $slug = $show['slug'];
    if (($keyShow !== $route && $keyShow !== $slug) || ($pinned !== '' && $pinned !== $slug))
        fail('Display unavailable.',403);
    showUuid($slug,$route);
    authorizeLiveWrites($slug);
    if (str_starts_with($action,'survey-')) surveyDisplayRequest($action,$show,$grant,$data);
    if ($action === 'leaderboard') readLeaderboard($show);
    if ($action === 'visit') {
        if ($data['kind'] === 'survey') receiveSurvey($slug,(int)$grant['number'],$data);
        if ($data['kind'] === 'score') receiveScore($show,(int)$grant['number'],$data);
        receiveAnalytics($slug,$device,(int)$grant['number'],$data);
    }
    if (empty($grant['challenge'])) return;
    $version = (int)$show['version'];
    if ($action === 'status') receiveStatus($slug,$device,$version,$grant['challenge'],$data);
    servePublishedContent($show);
}

// Apply host capabilities in memory. A private editor and a public display
// can use different domains without rewriting the shared catalog.
function publicAddress(): string
{
    $url = rtrim((string)getenv('B2L_PUBLIC_URL'), '/');
    return filter_var($url, FILTER_VALIDATE_URL) && str_starts_with($url, 'https://') &&
        !preg_match('/[?#\s]/', $url) && !parse_url($url, PHP_URL_USER) ? $url : '';
}
function mailEnabled(): bool
{
    return publicAddress() !== '' && function_exists('mail') && filter_var(getenv('B2L_MAIL_FROM'), FILTER_VALIDATE_EMAIL);
}
function phoneBase(): string
{
    $url = publicAddress();
    $host = strtolower((string)parse_url($url, PHP_URL_HOST));
    if (!$host || $host === 'localhost' || str_ends_with($host, '.localhost') || str_starts_with($host, '127.') || $host === '[::1]') {
        return '';
    }
    return $url;
}
function phoneAvailable(array $s): bool
{
    return ($s['phoneEntry'] ?? true) === true && phoneBase() !== '' &&
        (empty($s['survey']['enabled']) || ($s['survey']['placement'] ?? '') !== 'only');
}

// Both the file-only path and renewed SQL grants serve the same published version.
function servePublishedContent(array $show): never
{
    $slug = $show['slug'];
    $version = (int)$show['version'];
    $base = showContentFolder($slug).'/versions/'.$version;
    if (isset($_GET['file'])) {
        $allowed = readShowJson($base.'/files.json');
        if ($allowed === null) fail('Show media not published.',503);
        if (!is_string($_GET['file']) || empty($allowed[$_GET['file']])) fail('Media unavailable.',404);
        serveUpload($_GET['file'],true,showMediaFolder(showUuid($slug)));
    }
    if (($_GET['version'] ?? '') === (string)$version) reply(['unchanged'=>true,'version'=>$version]);
    $catalog = readShowJson($base.'/catalog.json');
    if (!$catalog || $catalog['slug'] !== $slug || $catalog['version'] !== $version) fail('Catalog not published.',503);
    if (($_SERVER['HTTP_X_SHOW'] ?? '') === showUuid($slug)) $catalog['slug'] = showUuid($slug);
    if (isset($catalog['survey']) && ($catalog['survey']['channel'] ?? 'kiosk') !== 'kiosk')
        $catalog['surveyPhoneReady'] = phoneBase() !== '';
    if (isset($catalog['phoneEntry'])) $catalog['phoneEntry'] = phoneAvailable($catalog);
    if (($catalog['delivery']['mode'] ?? '') === 'auto' && !mailEnabled()) $catalog['delivery']['mode'] = 'staff';
    reply($catalog);
}

function serveUpload(string $name, bool $public, string $dir): never
{
    global $types;
    $types += ['font/woff2' => 'woff2', 'font/woff' => 'woff', 'font/otf' => 'otf', 'font/ttf' => 'ttf'];
    $path = "$dir/$name";
    if (!preg_match('~^'.SHOW_MEDIA_PATTERN.'$~D',$name,$mat) || !is_file($path) ||
        is_link($path) || is_link($dir) || is_link(dirname($dir))) {
        fail('Media unavailable', 404);
    }
    header('Content-Type: '.array_search($mat[1], $types, true));
    header($public ? 'Cache-Control: private, max-age=86400' : 'Cache-Control: private, no-store');
    header('Accept-Ranges: bytes');
    $len = filesize($path);
    $a = 0;
    $b = $len - 1;
    if (preg_match('/^bytes=(\d+)-(\d*)$/', $_SERVER['HTTP_RANGE'] ?? '', $m)) {
        $a = (int)$m[1];
        if ($m[2] !== '') {
            $b = min($b, (int)$m[2]);
        }
        if ($a > $b) {
            fail('Invalid range', 416);
        }
        http_response_code(206);
        header("Content-Range: bytes $a-$b/$len");
    }
    header('Content-Length: '.($b - $a + 1));
    $h = fopen($path, 'rb');
    fseek($h, $a);
    for ($n = $b - $a + 1;$n > 0 && !feof($h);$n -= strlen($piece)) {
        $piece = fread($h, min(65536, $n));
        echo $piece;
    }exit;
}

function receiveStatus(string $slug, string $uuid, int $published, string $staffRevision, array $data): never
{
    $version = $data['version'] ?? null;
    $content = $data['content'] ?? null;
    if (!is_int($version) || $version < 0 || !in_array($content, ['ready','downloading','waiting','failed'],true))
        fail('Invalid status report.');
    $row = compact('version','content') + ['data_error'=>(int)!empty($data['dataError'])];
    foreach (['leads','analytics','surveys','prizes','scores'] as $field) {
        $count = $data[$field] ?? (in_array($field,['leads','analytics'],true) ? null : 0);
        if (!is_int($count) || $count<0 || $count>2147483647) fail('Invalid status report.');
        $row[$field] = $count;
    }
    $row['analytics'] += $row['scores'];
    unset($row['scores']);
    $ready = !$row['data_error'] && !$row['leads'] && !$row['analytics'] && !$row['surveys'] && !$row['prizes'];
    $base = showLiveFolder($slug).'/status/'.$uuid;
    $now = withFileLock($base.'.lock',LOCK_EX,static function () use ($base,$row,$ready) {
        $now = time();
        $row['seen'] = $now;
        $row['drained'] = $ready ? $now : (readShowJson($base.'.json')['drained'] ?? null);
        writeShowJson($base.'.json',$row);
        return $now;
    });
    reply(['serverTime'=>$now,'dataSyncedAt'=>$ready ? $now : null,'version'=>$published,'staffRevision'=>$staffRevision]);
}

// Read legacy receipts as a fallback. Never return the device UUID to the editor.
function displayReport(string $slug, array $row): array
{
    $base = showLiveFolder($slug).'/status/'.$row['uuid'];
    unset($row['uuid']);
    if (is_file($base.'.survey.json')) {
        $survey = withFileLock($base.'.lock',LOCK_SH,fn() => readShowJson($base.'.survey.json'));
        $row['last_survey'] = $survey['received'] ?: null;
        $row['surveys'] = $survey['pending'] ?? 0;
    }
    if (is_file($base.'.json')) {
        $report = withFileLock($base.'.lock',LOCK_SH,fn() => readShowJson($base.'.json'));
        if ($report && $report['seen'] >= ($row['seen'] ?? 0)) {
            $report['drained'] ??= $row['drained'] ?? null;
            $row = $report + $row;
        }
    }
    if (is_file($base.'.analytics')) $row['last_analytics'] = max($row['last_analytics'] ?? 0,filemtime($base.'.analytics'));
    return $row;
}
