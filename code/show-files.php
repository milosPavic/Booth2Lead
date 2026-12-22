<?php
declare(strict_types=1);

const SHOW_UUID_PATTERN = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';

const SHOW_MEDIA_PATTERN = '[a-f0-9]{32}[.](jpg|png|webp|mp4|webm|pdf|woff2?|otf|ttf)';

// A trusted route comes from a checked device grant or the server's show_routes
// record. Keep it only for this request. Never read this mapping from a draft.
function showUuid(string $slug, ?string $verified = null): string
{
    static $ids = [];
    if (!preg_match('/^[a-z0-9-]{1,64}$/D',$slug)) throw new InvalidArgumentException('Invalid show.');
    if (isset($ids[$slug])) {
        if ($verified !== null && $ids[$slug] !== $verified) throw new LogicException('Conflicting show UUID.');
        return $ids[$slug];
    }
    $id = $verified ?? registeredShowUuid($slug);
    if (!preg_match('~^'.SHOW_UUID_PATTERN.'$~D',$id)) throw new InvalidArgumentException('Invalid show UUID.');
    return $ids[$slug] = $id;
}

function showRoot(string $id): string
{
    if (!preg_match('~^'.SHOW_UUID_PATTERN.'$~D',$id)) throw new InvalidArgumentException('Invalid show UUID.');
    return BOOTH_SHOWS_DIR.'/'.$id;
}

function showMediaFolder(string $uuid): string
{
    return showRoot($uuid).'/media';
}

function prepareShowMedia(string $slug): string
{
    requirePublisher();
    showFolder($slug); // Finish any legacy rename before creating a new directory.
    $dir = showMediaFolder(showUuid($slug));
    checkShowWrite($dir,'media');
    ensureFolder($dir);
    return $dir;
}

// Only the editor and the offline import can copy an owned file to a new show.
// An unfinished copy must never be visible to a reader.
function copyShowMedia(string $source, string $destination): void
{
    requirePublisher();
    checkShowWrite($destination,'media');
    if (is_link($source) || !is_file($source) || basename($source) !== basename($destination) ||
        !preg_match('~^'.SHOW_MEDIA_PATTERN.'$~D',basename($source)) || file_exists($destination))
        throw new RuntimeException('Invalid media copy.');
    $tmp = $destination.'.'.bin2hex(random_bytes(8)).'.tmp';
    try {
        if (!copy($source,$tmp) || filesize($source) !== filesize($tmp) || !rename($tmp,$destination))
            throw new RuntimeException('Incomplete media copy.');
    } finally {
        if (is_file($tmp)) unlink($tmp);
    }
}

// Bind file writes to the show authenticated by the server, never to an input path.
function authorizeLiveWrites(string $slug): void
{
    if (!defined('BOOTH_VISITOR_API') || !preg_match('/^[a-z0-9-]{1,64}$/D',$slug))
        throw new LogicException('Invalid display scope.');
    $id = showUuid($slug);
    if (!defined('BOOTH_LIVE_SHOW')) define('BOOTH_LIVE_SHOW',$id);
    if (BOOTH_LIVE_SHOW !== $id) throw new LogicException('Cannot change display scope.');
}
function requirePublisher(): void
{
    if (defined('BOOTH_VISITOR_API') || (!defined('BOOTH_STUDIO_API') && PHP_SAPI !== 'cli'))
        throw new LogicException('Only the editor can publish content.');
}

// Keep write permissions here, including log appends, lock creation and revocation.
// Only the offline import can populate both sides of a show.
function checkShowWrite(string $path, string $operation = 'write'): void
{
    $base = str_replace('\\','/',BOOTH_SHOWS_DIR);
    $path = str_replace('\\','/',$path);
    if (defined('BOOTH_VISITOR_API')) {
        if (!defined('BOOTH_LIVE_SHOW')) throw new LogicException('Display is not authorized.');
        $root = $base.'/'.BOOTH_LIVE_SHOW;
        if (!is_dir($root.'/content') || ($path !== $root.'/live' && !str_starts_with($path,$root.'/live/')))
            throw new LogicException('Display writes require a prepared live folder.');
    } elseif (defined('BOOTH_STUDIO_API')) {
        $target = match ($operation) {
            'lock' => '(?:[.]layout[.]lock|live/(?:devices|forms|settings)[.]lock)',
            'media' => 'media(?:/'.SHOW_MEDIA_PATTERN.')?',
            'revoke' => 'live/devices/[a-f0-9-]{36}[.]json',
            default => 'content/[a-zA-Z0-9_/-]+[.]json',
        };
        if (!str_starts_with($path,$base.'/') ||
            !preg_match('~^'.SHOW_UUID_PATTERN.'/'.$target.'$~D',substr($path,strlen($base)+1)))
            throw new LogicException('Editor cannot write display records.');
    } elseif (PHP_SAPI === 'cli') {
        return;
    } else {
        throw new LogicException('Missing show controller.');
    }

    // Refuse traversal and links, including an existing parent redirected outside live.
    $parent = realpath(BOOTH_SHOWS_DIR);
    if (!$parent || is_link(BOOTH_SHOWS_DIR) || $parent !== realpath(dirname(BOOTH_SHOWS_DIR)).DIRECTORY_SEPARATOR.'shows')
        throw new RuntimeException('Missing or redirected show storage.');
    foreach (explode('/',substr($path,strlen(BOOTH_SHOWS_DIR)+1)) as $part) {
        if (!preg_match('/^[a-zA-Z0-9._-]+$/D',$part) || str_ends_with($part,'.'))
            throw new LogicException('Invalid show path.');
        $parent .= DIRECTORY_SEPARATOR.$part;
        if (is_link($parent) || (file_exists($parent) && realpath($parent) !== $parent))
            throw new LogicException('Unexpected show path.');
    }
}

// Private, persistent data. Never use a filename, device label or path supplied by a visitor.
function showFolder(string $slug): string
{
    $root = showRoot(showUuid($slug));
    // Only the editor/import tool can upgrade an older installation.
    if (!defined('BOOTH_VISITOR_API') && !is_dir($root)) migrateShowRoot($slug);
    if (!defined('BOOTH_VISITOR_API') && is_dir($root) &&
        (!is_dir($root.'/content') || is_dir($root.'/_data/content') || is_dir($root.'/_data/live')))
        upgradeShowFolder($root);
    return $root;
}

// A same-volume rename preserves the entire show, including older layouts.
// Never merge two roots or follow a link during conversion.
function migrateShowRoot(string $slug): bool
{
    requirePublisher();
    $to = showRoot(showUuid($slug));
    $from = BOOTH_SHOWS_DIR.'/show-'.$slug;
    if (!file_exists($from) && !is_link($from)) return false;
    $base = realpath(dirname(BOOTH_SHOWS_DIR));
    $parent = realpath(dirname($from));
    if (!$base || $parent !== $base.DIRECTORY_SEPARATOR.'shows' || is_link(dirname($from)) ||
        !is_dir($from) || is_link($from) || realpath($from) !== $parent.DIRECTORY_SEPARATOR.basename($from) ||
        dirname($to) !== dirname($from) || file_exists($to) || is_link($to))
        throw new RuntimeException('Unexpected or conflicting show directory.');
    foreach ([$from,$from.'/_data'] as $layout) {
        if (is_link($layout)) throw new RuntimeException('Unexpected show layout link.');
        $settings = readShowJson($layout.'/content/app.json');
        if (isset($settings['slug']) && $settings['slug'] !== $slug) throw new RuntimeException('Wrong show content.');
        foreach (glob($layout.'/live/devices/*.json') ?: [] as $file) {
            $grant = readShowJson($file);
            if (isset($grant['route']) && $grant['route'] !== basename($to)) throw new RuntimeException('Wrong device route.');
        }
    }
    if (!rename($from,$to)) throw new RuntimeException('Could not move show folder. Retry the import.');
    return true;
}

// The editor publishes content. Display traffic only writes inside live.
function showContentFolder(string $slug): string
{
    return showFolder($slug).'/content';
}
function showLiveFolder(string $slug): string
{
    return showFolder($slug).'/live';
}

// During migration all paths come from the fixed lists below. Resolve both
// parents before moving a directory and never merge conflicting originals.
function layoutDirectory(string $parent, string $name): string
{
    $path = $parent.'/'.$name;
    ensureFolder($path);
    $resolved = realpath($path);
    if (!$resolved || is_link($path) || dirname($resolved) !== $parent)
        throw new RuntimeException('Unexpected show layout directory.');
    return $resolved;
}
function moveShowEntries(string $source, string $target, array $names): void
{
    requirePublisher();
    foreach ($names as $name) {
        $from = $source.'/'.$name;
        $to = $target.'/'.$name;
        if (is_link($from) || is_link($to)) throw new RuntimeException('Unexpected show layout link.');
        if (!file_exists($from)) continue;
        if (dirname(realpath($from) ?: '') !== $source || file_exists($to) || !rename($from,$to))
            throw new RuntimeException('Cannot move show data without a conflict.');
    }
}

function upgradeShowFolder(string $root): void
{
    requirePublisher();
    $base = realpath(BOOTH_SHOWS_DIR);
    $resolved = realpath($root);
    if (!$base || is_link(BOOTH_SHOWS_DIR) || $base !== realpath(dirname(BOOTH_SHOWS_DIR)).DIRECTORY_SEPARATOR.'shows' ||
        !$resolved || $resolved !== $base.DIRECTORY_SEPARATOR.basename($root) || is_link($root) ||
        !preg_match('~^'.SHOW_UUID_PATTERN.'$~D',basename($root)) || is_link($resolved.'/.layout.lock'))
        throw new RuntimeException('Unexpected show directory.');
    withFileLock($resolved.'/.layout.lock',LOCK_EX,static function () use ($resolved) {
        clearstatcache();
        $old = $resolved.'/_data';
        foreach ([$old,$resolved.'/content',$resolved.'/live',$old.'/content',$old.'/live'] as $folder) {
            if (is_link($folder) || (file_exists($folder) && (!is_dir($folder) ||
                realpath($folder) !== realpath(dirname($folder)).DIRECTORY_SEPARATOR.basename($folder))))
                throw new RuntimeException('Unexpected show layout directory.');
        }
        if (is_dir($resolved.'/content')) {
            if (is_dir($old.'/content') || is_dir($old.'/live')) throw new RuntimeException('Conflicting show layouts.');
            if (is_dir($old) && scandir($old) === ['.','..']) rmdir($old);
            return;
        }

        // Older releases stored individual files either at the root or inside _data.
        // Complete interrupted upgrades in place, then publish content last.
        $data = is_dir($old) ? realpath($old) : $resolved;
        if (!is_dir($data.'/content')) {
            $pending = layoutDirectory($data,'.content-pending');
            $live = layoutDirectory($data,'live');
            $published = ['app.json','versions','rules'];
            $runtime = ['devices','status','analytics','analytics.log','scores','leaderboard.json',
                'devices.lock','leaderboard.lock','settings.lock'];
            if (is_dir($data.'/.layout-pending')) {
                $partial = layoutDirectory($data,'.layout-pending');
                moveShowEntries($partial,$data,[...$published,...$runtime,'surveys']);
                if (scandir($partial) === ['.','..']) rmdir($partial);
            }
            moveShowEntries($data,$pending,$published);
            moveShowEntries($data,$live,$runtime);
            if (is_dir($data.'/surveys')) {
                $survey = layoutDirectory($data,'surveys');
                moveShowEntries($survey,$pending,['forms']);
                moveShowEntries($survey,$live,['forms.lock','responses']);
                if (scandir($survey) === ['.','..']) rmdir($survey);
            }
            if (!rename($pending,$data.'/content')) throw new RuntimeException('Cannot activate show content.');
        }
        if ($data !== $resolved) {
            // Same-volume directory renames keep all revisions, grants and logs intact.
            // A retry after the first rename only has to move content.
            moveShowEntries($data,$resolved,['live','content']);
            if (scandir($data) === ['.','..']) rmdir($data);
        }
    });
}
function ensureFolder(string $dir): void
{
    if (is_dir($dir)) return;
    if (defined('BOOTH_VISITOR_API')) checkShowWrite($dir);
    if (!@mkdir($dir, 0700, true) && !is_dir($dir))
        throw new RuntimeException('Cannot create show storage.');
}
function withFileLock(string $file, int $mode, callable $action): mixed
{
    if ($mode === LOCK_SH) {
        // Legacy documents may predate their lock. Readers must not create files.
        if (!is_file($file)) return $action();
        $handle = fopen($file, 'rb');
    } else {
        checkShowWrite($file,'lock');
        ensureFolder(dirname($file));
        $handle = fopen($file, 'c+b');
    }
    if (!$handle) throw new RuntimeException('Cannot open lock.');
    try {
        if (!flock($handle, $mode)) throw new RuntimeException('Cannot lock show data.');
        return $action($handle);
    } finally {
        fclose($handle);
    }
}
function readShowJson(string $path): ?array
{
    if (!is_file($path)) return null;
    $raw = file_get_contents($path);
    if ($raw === false) throw new RuntimeException('Cannot read show data.');
    $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($data)) throw new UnexpectedValueException('Invalid show data.');
    return $data;
}
// Complete a temporary file on the same filesystem before replacing a live document.
function writeShowJson(string $path, array $data): void
{
    checkShowWrite($path);
    $bytes = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    ensureFolder(dirname($path));
    $tmp = $path.'.'.bin2hex(random_bytes(8)).'.tmp';
    $file = fopen($tmp,'xb');
    if (!$file) throw new RuntimeException('Cannot create temporary file.');
    try {
        if (fwrite($file, $bytes) !== strlen($bytes) || !fflush($file) || (function_exists('fsync') && !fsync($file)))
            throw new RuntimeException('Incomplete write.');
        fclose($file);
        if (!rename($tmp, $path)) throw new RuntimeException('Cannot publish show data.');
    } finally {
        if (is_resource($file)) fclose($file);
        if (is_file($tmp)) unlink($tmp);
    }
}

// The existing website record retains the owner and a revision pointer.
// Never expose editor.json in the public catalog or the media allowlist.
function storeShowDraft(array $show): string
{
    requirePublisher();
    $version = (int)$show['version'];
    prepareShowMedia($show['slug']);
    $path = showContentFolder($show['slug']).'/versions/'.$version.'/editor.json';
    writeShowJson($path,$show);
    return draftPointer($show);
}

function draftPointer(array $show): string
{
    return json_encode(['version'=>(int)$show['version'],'privateDraft'=>true],JSON_THROW_ON_ERROR);
}

function showDraft(string $slug, string $body): array
{
    $record = json_decode($body,true,512,JSON_THROW_ON_ERROR);
    // The website still selects a revision. Prefer its private file even if the
    // website still has an older full row from before the import.
    $legacy = ($record['slug'] ?? null) === $slug;
    if ((!$legacy && empty($record['privateDraft'])) || !is_int($record['version']))
        throw new RuntimeException('Invalid show pointer.');
    $draft = readShowJson(showContentFolder($slug).'/versions/'.$record['version'].'/editor.json');
    if ($draft === null && $legacy) return $record;
    if (!$draft || $draft['slug'] !== $slug || $draft['version'] !== $record['version'])
        throw new RuntimeException('Missing show draft.');
    return $draft;
}

// Resolve the allowlist once per publication, never from the input filename.
function catalogFiles(array $catalog): array
{
    $files = [];
    array_walk_recursive($catalog, static function ($value, $key) use (&$files) {
        if (in_array($key, ['src','cover','logo','backgroundImage'], true) &&
            is_string($value) && str_starts_with($value,'api.php?file=')) {
            $files[substr($value,13)] = true;
        }
    });
    return $files;
}

// The editor owns the draft. Publish display settings only, never admin fields or keys.
// Legacy shows are prepared by the import tool or the editor.
function publishAppSettings(array $catalog): array
{
    requirePublisher();
    $dir = showContentFolder($catalog['slug']);
    $settings = array_intersect_key($catalog, array_flip(['slug','version','home','firstTab','branding',
        'modules','moduleContent','attract','games','checkin','contactForms','survey','businessCard']));
    return withFileLock(showLiveFolder($catalog['slug']).'/settings.lock', LOCK_EX, function () use ($dir, $settings, $catalog) {
        if (!empty($catalog['survey']['enabled'])) rememberSurvey($catalog);
        $current = readShowJson($dir.'/app.json');
        $version = $settings['version'];
        if ($current && $current['version'] > $version) return $current;
        $base = $dir.'/versions/'.$version;
        if (($current['version'] ?? null) === $version && !empty($current['published']) &&
            is_file($base.'/catalog.json') && is_file($base.'/files.json')) return $current;
        $ranked = leaderboardGames($settings);
        if ($ranked) {
            $rules = $dir.'/rules/'.$version.'.json';
            if (!is_file($rules)) writeShowJson($rules, ['ranked'=>$ranked,
                'pairs'=>$settings['games']['pairs'] ?? 12,'hands'=>$settings['games']['hands'] ?? 5]);
        }
        // Only switch readers to this version after both immutable files are complete.
        writeShowJson($base.'/catalog.json', $catalog);
        writeShowJson($base.'/files.json', catalogFiles($catalog));
        $settings['published'] = true;
        writeShowJson($dir.'/app.json', $settings);
        return $settings;
    });
}
function readPublication(string $root): array
{
    $settings = withFileLock($root.'/live/settings.lock', LOCK_SH, fn() => readShowJson($root.'/content/app.json'));
    if (empty($settings['published']) || !is_string($settings['slug'] ?? null))
        fail('Show not published. Please try again later.',503);
    return $settings;
}
function publishedSettings(string $slug): array
{
    $settings = readPublication(showFolder($slug));
    if ($settings['slug'] !== $slug) fail('Show unavailable.',403);
    return $settings;
}

// One newline commits one finished visit. The UUID is always the first field
// so retries can be checked without decoding the history or maintaining an index.
function appendAnalytics(string $slug, array $row): void
{
    $path = showLiveFolder($slug).'/analytics.log';
    $bytes = json_encode($row,JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";
    withFileLock($path,LOCK_EX,static function ($file) use ($row,$bytes) {
        $prefix = '{"id":"'.$row['id'].'"';
        $end = 0;
        while (($line = fgets($file)) !== false) {
            if (!str_ends_with($line,"\n")) break;
            if (str_starts_with($line,$prefix)) {
                $old = json_decode($line,true,512,JSON_THROW_ON_ERROR);
                if ($old['station'] !== $row['station'] || $old['slug'] !== $row['slug'])
                    fail('Invalid visit.',409);
                // A completed visit is immutable, even after a lost acknowledgement.
                return;
            }
            $end += strlen($line);
        }
        if (!feof($file)) throw new RuntimeException('Cannot read analytics.');
        // An interrupted, unacknowledged write can leave an incomplete last line.
        // Never truncate a committed row or rewrite the rest of the show.
        if (($line !== false && !ftruncate($file,$end)) || fseek($file,0,SEEK_END) !== 0 ||
            fwrite($file,$bytes) !== strlen($bytes) || !fflush($file) ||
            (function_exists('fsync') && !fsync($file)))
            throw new RuntimeException('Incomplete analytics write.');
    });
}

// Cached clients before v63 sent many snapshots without a completion flag.
// Keep that protocol isolated so the first click never becomes a final visit.
function legacyAnalyticsSnapshot(string $slug, array $row): void
{
    $path = showLiveFolder($slug).'/analytics/'.substr($row['id'],0,2).'/'.$row['id'].'.json';
    withFileLock(dirname($path).'/.write.lock',LOCK_EX,static function () use ($path,$row) {
        $old = readShowJson($path);
        if ($old && ($old['station'] !== $row['station'] || $old['slug'] !== $row['slug'] ||
            $old['id'] !== $row['id'] || $old['kind'] !== 'analytics')) fail('Invalid visit.',409);
        if (!$old || $row['ts'] > $old['ts']) writeShowJson($path,$row);
    });
}

function receiveAnalytics(string $slug, string $uuid, int $station, array $data): never
{
    $id = $data['id'] ?? '';
    if (!is_string($id) || !preg_match('/^[a-f0-9-]{36}$/D',$id) ||
        !is_int($data['ts'] ?? null) || !is_array($data['views'] ?? null)) fail('Invalid visit.');
    if (isset($data['phoneRef'])) fail('Invalid phone receipt.',403);
    if (empty($data['tracking'])) $data['views'] = $data['productViews'] = [];
    normalizeModuleOpens($data);
    $row = compact('id','station','slug') + ['kind'=>'analytics','ts'=>$data['ts'],'tracking'=>!empty($data['tracking'])];
    if (is_int($data['start'] ?? null)) $row['start'] = $data['start'];
    if (is_string($data['booth'] ?? null)) $row['booth'] = $data['booth'];
    if (isset($data['moduleOpens'])) $row['moduleOpens'] = $data['moduleOpens'];
    // Only catalog, game and timing fields belong in anonymous records.
    $context = ['productId','productName','collectionId','collectionName'];
    foreach (['views'=>[...$context,'id','title','at','seconds'], 'productViews'=>[...$context,'at'],
        'requestSources'=>$context, 'games'=>['game','complete','points','pairs','moves','seconds','hands','wins','ties','segment','value']] as $field=>$keys) {
        $row[$field] = [];
        $allowed = array_flip($keys);
        foreach ((array)($data[$field] ?? []) as $item) {
            if (!is_array($item)) continue;
            $row[$field][] = array_filter(array_intersect_key($item,$allowed),'is_scalar');
        }
    }
    if (!array_key_exists('finished',$data)) {
        legacyAnalyticsSnapshot($slug,$row);
    } elseif ($data['finished'] === true) {
        appendAnalytics($slug,$row);
    } else {
        fail('Visit is still active.');
    }
    $status = showLiveFolder($slug).'/status';
    checkShowWrite($status.'/'.$uuid.'.analytics');
    ensureFolder($status);
    if (!touch($status.'/'.$uuid.'.analytics')) throw new RuntimeException('Cannot record analytics receipt.');
    reply(['ok'=>true]);
}

function legacyAnalyticsPaths(string $slug): array
{
    $list = glob(showLiveFolder($slug).'/analytics/??/*.json',GLOB_NOSORT);
    if ($list === false) throw new RuntimeException('Cannot list analytics.');
    return $list;
}

function analyticsLines(string $slug): Generator
{
    $path = showLiveFolder($slug).'/analytics.log';
    if (!is_file($path)) return;
    $file = fopen($path,'rb');
    if (!$file) throw new RuntimeException('Cannot open analytics.');
    try {
        if (!flock($file,LOCK_SH)) throw new RuntimeException('Cannot lock analytics.');
        while (($line = fgets($file)) !== false) {
            if (!str_ends_with($line,"\n")) break;
            yield $line;
        }
        if (!feof($file)) throw new RuntimeException('Cannot read analytics.');
    } finally {
        fclose($file);
    }
}

function analyticsCount(string $slug): int
{
    return count(legacyAnalyticsPaths($slug)) + iterator_count(analyticsLines($slug));
}

function analyticsRows(string $slug): Generator
{
    // Preserve the editor's visit shape without storing contact fields in the log.
    $empty = ['name'=>'','email'=>'','badge'=>'','consent'=>false,'requested'=>[]];
    foreach (legacyAnalyticsPaths($slug) as $path) {
        $row = withFileLock(dirname($path).'/.write.lock',LOCK_SH,fn() => readShowJson($path));
        if (!$row || ($row['slug'] ?? null) !== $slug || ($row['id'] ?? '') !== basename($path,'.json') ||
            ($row['kind'] ?? '') !== 'analytics') throw new RuntimeException('Invalid analytics document.');
        yield $empty + $row;
    }
    foreach (analyticsLines($slug) as $line) {
        $row = json_decode($line,true,512,JSON_THROW_ON_ERROR);
        if (($row['slug'] ?? null) !== $slug || ($row['kind'] ?? null) !== 'analytics' ||
            !is_string($row['id'] ?? null)) throw new RuntimeException('Invalid analytics record.');
        yield $empty + $row;
    }
}
