<?php

declare(strict_types=1);
if (!isset($db)) {
    http_response_code(404);
    exit;
}
require_once __DIR__.'/badge-adapters.php';

function badgeProfiles(): array
{
    static $all;
    return $all ??= json_decode(file_get_contents(__DIR__.'/schema.json'), true)['badgeProviders'];
}
function badgeKey(): string
{
    global $local;
    if (!extension_loaded('openssl')) {
        throw new BadgeProblem('Enable PHP OpenSSL on the server.');
    }
    $env = (string)getenv('B2L_BADGE_KEY');
    if ($env === '' && $local && BOOTH_PRIVATE_DIR) {
        $path = BOOTH_PRIVATE_DIR.'/badge.key';
        if (!is_file($path)) {
            $f = @fopen($path, 'xb');
            if ($f) {
                @chmod($path, 0600);
                fwrite($f, base64_encode(random_bytes(32)));
                fclose($f);
            }
        }
        $env = trim((string)@file_get_contents($path));
    }
    $key = base64_decode($env, true);
    if ($key === false || strlen($key) !== 32) {
        throw new BadgeProblem('Configure B2L_BADGE_KEY on the server before using a provider.');
    }
    return $key;
}
function lockBadge(string $string, string $scope): string
{
    $key = badgeKey();
    $nonce = random_bytes(12);
    $cipher = openssl_encrypt($string, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $nonce, $tag, $scope);
    if ($cipher === false) {
        throw new BadgeProblem('Cannot protect badge data.');
    }
    return base64_encode($nonce.$tag.$cipher);
}
function openBadge(string $string, string $scope): string
{
    $key = badgeKey();
    $packed = base64_decode($string, true);
    if (!$packed || strlen($packed) < 29) {
        throw new BadgeProblem('Invalid badge configuration.');
    }
    $text = openssl_decrypt(substr($packed, 28), 'aes-256-gcm', $key, OPENSSL_RAW_DATA, substr($packed, 0, 12), substr($packed, 12, 16), $scope);
    if ($text === false) {
        throw new BadgeProblem('Unable to open badge settings. Check the server key.');
    }
    return $text;
}
// Maritz requires a separate staff badge for each capture station. Only the server resolves this mapping.
function badgeStations(string $slug, bool $saved): array
{
    $numbers = run("SELECT d.number FROM devices d JOIN display_access a USING(slug,uuid)
        WHERE d.slug=? AND a.state='approved' ORDER BY d.number", [$slug])->fetchAll(PDO::FETCH_COLUMN);
    $staff = [];
    if ($saved) {
        try {
            [$keys] = badgeCredentials($slug, 'maritz');
            $staff = $keys['staff'] ?? [];
        } catch (BadgeProblem $e) {
            // Let the other editor modules load even when the server key or cURL is unavailable.
        }
    }
    return array_map(static fn ($n) => ['number' => (int)$n,'saved' => isset($staff[$n])], $numbers ?: [1]);
}
function badgeStationKeys(array $keys, int $number): array
{
    if (isset($keys['staff'])) {
        if (empty($keys['staff'][$number])) {
            throw new BadgeProblem('Set the staff badge ID for display '.$number.' in Badge scanner, then retry.');
        }
        $keys['badgeid'] = $keys['staff'][$number];
        unset($keys['staff']);
    }
    return $keys;
}
function badgeCredentials(string $slug, string $id, array $input = []): array
{
    $profile = badgeProfiles()[$id] ?? null;
    if (!$profile || $id === 'id') {
        throw new BadgeProblem('Choose a badge provider.');
    }
    if (!extension_loaded('openssl')) {
        throw new BadgeProblem('Enable PHP OpenSSL on the server.');
    }
    $row = run('SELECT revision,vault FROM badge_keys WHERE slug=? AND provider=?', [$slug,$id])->fetch(PDO::FETCH_ASSOC);
    $stored = $row ? json_decode(openBadge($row['vault'], "keys:$slug:$id:".$row['revision']), true) : [];
    $keys = [];
    foreach ($profile['fields'] as $key => $label) {
        $value = $input[$key] ?? '';
        if (!is_string($value) || strlen($value) > 512 || preg_match('/[\x00-\x1f\x7f]/', $value)) {
            throw new BadgeProblem('Check '.$label.'.');
        }
        if ($key !== 'password') {
            $value = trim($value);
        }
        $keys[$key] = $value !== '' ? $value : ($stored[$key] ?? '');
        if ($keys[$key] === '') {
            throw new BadgeProblem('Enter '.$label.'.');
        }
    }
    if (!empty($profile['kit'])) {
        $kit = BadgeKit::read($id);
        if (!$kit) throw new BadgeProblem('This provider requires an approved event kit on the server.');
        $keys['mapVersion'] = hash('sha256',json_encode($kit));
    }
    // Assigning staff to another display does not change the event or invalidate offline scans.
    $event = $stored;
    unset($event['staff']);
    $revision = $keys === $event ? $row['revision'] : bin2hex(random_bytes(12));
    if ($id === 'maritz') {
        $staff = $stored['staff'] ?? [];
        if ($input !== []) {
            if (!is_array($input['staff'] ?? null)) {
                throw new BadgeProblem('Enter a staff badge ID for each display.');
            }
            $staff = [];
            foreach (badgeStations($slug, false) as $slot) {
                $n = $slot['number'];
                $field = $input['staff'][$n] ?? '';
                if (!is_string($field) || strlen($field) > 512 || preg_match('/[\x00-\x1f\x7f]/', $field)) {
                    throw new BadgeProblem('Check the staff badge ID for display '.$n.'.');
                }
                $staff[$n] = trim($field) ?: ($stored['staff'][$n] ?? '');
                if ($staff[$n] === '') {
                    throw new BadgeProblem('Enter a staff badge ID for display '.$n.'. Reload the editor if displays changed.');
                }
            }
            if (count(array_unique($staff)) !== count($staff)) {
                throw new BadgeProblem('Use a different staff badge ID for each display.');
            }
        }
        $keys['staff'] = $staff;
    }
    if ($id !== 'ats' && !function_exists('curl_init')) {
        throw new BadgeProblem('Enable PHP cURL on the server.');
    }
    return [$keys,$revision];
}
function activeBadge(array $s): ?array
{
    if (empty($s['modules']['badge']) || (!empty($s['survey']['enabled']) && $s['survey']['placement'] === 'only')) {
        return null;
    }
    return $s['badgeProfile'] ?? null;
}
function badgeAdmin(array $data, string $action, string $slug): never
{
    global $db;
    $s = loadShow($slug);
    if (($data['version'] ?? null) !== $s['version']) {
        fail('This show changed. Reload the editor first.', 409);
    }
    try {
        if ($action === 'badge-retry') {
            $v = json_decode(run('SELECT body FROM visits WHERE id=? AND slug=?', [$data['visit'] ?? '',$slug])->fetchColumn() ?: 'null', true);
            if (empty($v['badgeRef']) || empty($v['consent']) || $v['kind'] !== 'contact') {
                fail('No badge request for this visit.');
            }
            doBadgeMatch($s, $v['badgeRef'], true);
            reply(['ok' => true]);
        }
        $id = $data['provider'] ?? 'id';
        if (!is_string($id) || !isset(badgeProfiles()[$id])) {
            fail('Select a supported badge profile.');
        }
        $prefix = $data['prefix'] ?? '';
        if (!is_string($prefix) || strlen($prefix) > 112) {
            fail('Check the badge prefix.');
        }
        $prefix = trim($prefix);
        if ($action === 'badge-test') {
            $scan = $data['scan'] ?? '';
            if (!is_string($scan) || ($prefix !== '' && !str_starts_with(trim($scan), $prefix))) {
                fail('The scan does not match the prefix.');
            }
            if (($data['confirm'] ?? false) !== true || $id === 'id') {
                BadgeAdapter::parse($id, $scan, time());
                reply(['ok' => true,'formatOnly' => true]);
            }
            [$keys] = badgeCredentials($slug, $id, $data['keys'] ?? []);
            $info = BadgeAdapter::lookup($id, badgeStationKeys($keys, (int)($data['station'] ?? 1)), $scan, time(), test:true);
            reply(['ok' => true,'fields' => array_keys($info)]);
        }
        if (!is_bool($data['enabled'] ?? null)) {
            fail('Check the scanner switch.');
        }
        $s['modules']['badge'] = $data['enabled'];
        $s['prefix'] = $prefix;
        $entry = null;
        if ($data['enabled']) {
            if ($id === 'id') {
                unset($s['badgeProfile']);
            } else {
                [$keys,$revision] = badgeCredentials($slug, $id, $data['keys'] ?? []);
                $s['badgeProfile'] = ['provider' => $id,'revision' => $revision];
                $entry = [$slug,$id,$revision,lockBadge(json_encode($keys), "keys:$slug:$id:$revision")];
            }
        }
        $s['version']++;
        $db->beginTransaction();
        $body = run('SELECT body FROM shows WHERE slug=? FOR UPDATE',[$slug])->fetchColumn();
        if (!$body || showDraft($slug,$body)['version'] !== $data['version']) {
            $db->rollBack();
            fail('This show changed. Reload the editor first.', 409);
        }
        run('UPDATE shows SET body=? WHERE slug=?',[storeShowDraft($s),$slug]);
        if ($entry) {
            run('INSERT INTO badge_keys VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE revision=VALUES(revision),vault=VALUES(vault)', $entry);
        }
        $db->commit();
        publishAppSettings(publicCatalog(withCollections($s)));
        reply(editorShow($s));
    } catch (BadgeProblem $e) {
        fail($e->getMessage());
    }
}
// The installed PWA submits a contact once it has consent. A scan never initiates a provider call from the browser.
// Independent of the provider's billable lookup. A scan belongs to a visit,
// even when the same badge is used again the next day.
function archiveBadgeScan(string $slug, string $device, array $visit): ?string
{
    $raw = $visit['badge'] ?? '';
    if ($raw === '') return null;
    $id = $visit['id'];
    $revision = $visit['badgeRevision'] ?? '';
    if (!is_string($revision) || ($revision !== '' && !preg_match('/^[0-9a-f]{24}$/D',$revision))) fail('Invalid badge revision.');
    if (($visit['kind'] ?? '') !== 'contact' || !is_string($raw) || strlen($raw)>8192 || empty($visit['consent']) ||
        !preg_match('~^'.SHOW_UUID_PATTERN.'$~D',$id)) fail('Check the scanned badge.');
    $dir = showLiveFolder($slug).'/scans';
    $scope = 'archive:'.showUuid($slug).':'.$device.':'.$id;
    $path = $dir.'/'.$id.'.json';
    return withFileLock($dir.'/.write.lock',LOCK_EX,static function () use ($raw,$id,$visit,$path,$scope,$device) {
        $old = readShowJson($path);
        if ($old) {
            if ($old['device'] !== $device || $old['station'] !== $visit['station'] ||
                !hash_equals(openBadge($old['scan'],$scope),$raw)) fail('Conflicting badge scan.',409);
            return $id;
        }
        writeShowJson($path,[
            'id'=>$id,'device'=>$device,'station'=>$visit['station'],
            'time'=>(int)($visit['start'] ?? $visit['ts']),'received'=>time(),
            'scan'=>lockBadge($raw,$scope),
        ]);
        return $id;
    });
}

// Raw badge values never appear in a visitor response or anonymous analytics.
function archivedBadgeRows(string $slug): array
{
    requirePublisher();
    $rows = [];
    foreach (glob(showLiveFolder($slug).'/scans/*.json') ?: [] as $file) {
        $row = readShowJson($file);
        if (!$row || basename($file) !== $row['id'].'.json') throw new RuntimeException('Invalid badge archive.');
        $scope = 'archive:'.showUuid($slug).':'.$row['device'].':'.$row['id'];
        $rows[] = [$row['id'],$row['station'],$row['time'],openBadge($row['scan'],$scope)];
    }
    return $rows;
}

function prepareBadgeVisit(array $s, array &$v): void
{
    unset($v['badgeInfo'],$v['badgeRef']);
    $revision = $v['badgeRevision'] ?? '';
    $offset = $v['badgeOffset'] ?? 0;
    unset($v['badgeRevision'], $v['badgeOffset']);
    $raw = $v['badge'] ?? '';
    if (!is_string($raw) || strlen($raw) > 8192 || !is_string($revision)) {
        fail('Check the scanned badge.');
    }
    if ($raw === '' || $v['kind'] !== 'contact' || empty($v['consent']) || $revision === '') {
        return;
    }
    if (!preg_match('/^[0-9a-f]{24}$/D', $revision)) {
        fail('Invalid badge revision.');
    }
    $slug = $s['slug'];
    $ref = hash('sha256', $slug.'|'.$revision.'|'.$raw);
    $v['badgeRef'] = $ref;
    $v['badge'] = 'Scan '.strtoupper(substr($ref, 0, 12));
    if (run('SELECT 1 FROM badge_matches WHERE slug=? AND ref=?', [$slug,$ref])->fetchColumn()) {
        return;
    }
    $profile = activeBadge($s);
    $current = ($profile['revision'] ?? '') === $revision;
    $provider = $current ? $profile['provider'] : '';
    $state = 'pending';
    $error = null;
    if (!$current || !str_starts_with($raw, $s['prefix'] ?? '')) {
        $state = 'held';
        $error = 'The saved connection or prefix changed. This scan was not sent to any provider.';
    }
    try {
        // Keep both event-local and UTC check-in time for delayed uploads and manual retries.
        $start = $v['start'] ?? null;
        $when = is_int($start) && $start > 0 ? intdiv($start, 1000) : time();
        $offset = is_int($offset) && abs($offset) <= 840 ? $offset : 0;
        $scan = lockBadge(json_encode([$raw,$when,$offset,$v['station']]), "scan:$slug:$ref");
    } catch (BadgeProblem $e) {
        fail('Badge storage is unavailable. The display will retry.', 503);
    }
    run('INSERT IGNORE INTO badge_matches(slug,ref,revision,provider,scan,state,updated,error) VALUES (?,?,?,?,?,?,?,?)', [$slug,$ref,$revision,$provider,$scan,$state,time(),$error]);
}
function doBadgeMatch(array $s, string $ref, bool $retry = false): void
{
    $slug = $s['slug'];
    $record = run('SELECT * FROM badge_matches WHERE slug=? AND ref=?', [$slug,$ref])->fetch(PDO::FETCH_ASSOC);
    if (!$record || $record['state'] === 'matched') {
        return;
    }
    $profile = activeBadge($s);
    if (!$profile || $record['revision'] !== $profile['revision'] || $record['provider'] !== $profile['provider']) {
        if ($retry) {
            throw new BadgeProblem('Restore the original connection before trying again.');
        }
        return;
    }
    $now = time();
    $claim = $retry ? "(state='failed' OR (state='working' AND updated<?))" : "state='pending'";
    $args = [$now,$slug,$ref];
    if ($retry) {
        $args[] = $now - 45;
    }
    if (!run("UPDATE badge_matches SET state='working',updated=?,error=NULL WHERE slug=? AND ref=? AND $claim", $args)->rowCount()) {
        return;
    }
    try {
        $id = $profile['provider'];
        [$raw,$when,$offset,$station] = json_decode(openBadge($record['scan'], "scan:$slug:$ref"), true);
        if (!str_starts_with($raw, $s['prefix'] ?? '')) {
            throw new BadgeProblem('Check the badge prefix.');
        }
        if ($id !== 'ats' && run("SELECT count(*) FROM badge_matches WHERE slug=? AND updated>=? AND state IN ('working','matched','failed')", [$slug,$now - 60])->fetchColumn() > 120) {
            throw new BadgeProblem('Please wait before requesting more badge lookups.');
        }
        [$keys,$revision] = badgeCredentials($slug, $id);
        if ($revision !== $record['revision']) {
            throw new BadgeProblem('The badge credentials have changed.');
        }
        $info = BadgeAdapter::lookup($id, badgeStationKeys($keys, $station), $raw, $when, null, $offset);
        run("UPDATE badge_matches SET state='matched',updated=?,info=?,scan=NULL WHERE slug=? AND ref=?", [time(),json_encode($info),$slug,$ref]);
    } catch (Throwable $e) {
        $message = $e instanceof BadgeProblem ? $e->getMessage() : 'Could not read this badge. Verify the provider settings.';
        run("UPDATE badge_matches SET state='failed',error=?,updated=? WHERE slug=? AND ref=?", [$message,time(),$slug,$ref]);
    }
}
function badgeEnrich(array &$v, array $record): void
{
    $info = json_decode($record['info'] ?? '{}', true);
    $state = $record['state'];
    if ($state === 'working' && $record['updated'] < time() - 45) {
        $state = 'failed';
    }
    $v['badgeInfo'] = ['provider' => $record['provider'],'state' => $state,'error' => $record['error'],'fields' => $info];
    if (!$record['info']) {
        return;
    }
    // Preserve visitor-entered contact details and the explicit basket destination.
    if (empty($v['email'])) {
        $v['email'] = $info['email'] ?? '';
    }
    if (empty($v['name'])) {
        $v['name'] = trim(($info['first'] ?? '').' '.($info['last'] ?? ''));
    }
    if (!empty($info['leadId'])) {
        $v['badge'] = $info['leadId'];
    }
}
