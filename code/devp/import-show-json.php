<?php
declare(strict_types=1);

// One-time import for installations with pre-JSON drafts or survey history.
// Preserve source records. Allocate missing URL UUIDs before the read-only import.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$mode = $argv[1] ?? '';
if (!in_array($mode,['main','test'],true)) throw new RuntimeException('Choose main or test.');
require __DIR__.'/settings.php';
define('BOOTH_SHOWS_DIR',boothShowsDir($mode === 'test'));
define('BOOTH_PRIVATE_DIR',boothPrivateDir($mode === 'test'));
require dirname(__DIR__).'/show-files.php';
// UUID-only layout upgrades need no database, account or active kiosk.
if (($argv[2] ?? '') === 'layout') {
    if (!is_dir(BOOTH_SHOWS_DIR) || is_link(BOOTH_SHOWS_DIR)) throw new RuntimeException('Missing show storage.');
    $checked = $moved = 0;
    foreach (new DirectoryIterator(BOOTH_SHOWS_DIR) as $entry) {
        $id = $entry->getFilename();
        if (!preg_match('~^'.SHOW_UUID_PATTERN.'$~D',$id)) continue;
        $root = showRoot($id);
        if ($entry->isLink() || !$entry->isDir()) throw new RuntimeException('Unexpected show directory.');
        if (file_exists($root.'/_data') || is_link($root.'/_data') || !is_dir($root.'/content')) {
            upgradeShowFolder($root);
            ++$moved;
        }
        ++$checked;
    }
    echo 'Show layout '.$mode.' '.json_encode(compact('checked','moved')).PHP_EOL;
    exit;
}
require dirname(__DIR__).'/survey.php';
if ($mode === 'main' && getenv('B2L_DB_DSN')) {
    $config = ['dsn'=>getenv('B2L_DB_DSN'),'user'=>getenv('B2L_DB_USER'),'password'=>getenv('B2L_DB_PASSWORD')];
} else {
    if (!BOOTH_PRIVATE_DIR) throw new RuntimeException('Set B2L_PRIVATE_DIR or B2L_DB_DSN.');
    $config = require BOOTH_PRIVATE_DIR.'/database.php';
}
$db = new PDO($config['dsn'],$config['user'],$config['password'],[
    PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_STRINGIFY_FETCHES=>false,
]);
if ($db->query('SELECT environment FROM schema_migrations WHERE version=5')->fetchColumn() !== $mode)
    throw new RuntimeException('Wrong database environment.');
require dirname(__DIR__).'/module-registry.php';
require dirname(__DIR__).'/leaderboard.php';
require dirname(__DIR__).'/show-service.php';
// Include old revisions and outstanding download links. Only copy files that
// belong to the workspace. Keep the originals for verification and rollback.
function importShowMedia(array $row, string $source): int
{
    $slug = $row['slug'];
    $dir = prepareShowMedia($slug);
    $names = [];
    $collect = static function(array $record) use (&$names) {
        array_walk_recursive($record,static function($value) use (&$names) {
            if (is_string($value) && preg_match('~^api[.]php[?]file=('.SHOW_MEDIA_PATTERN.')$~D',$value,$m))
                $names[$m[1]] = true;
        });
    };
    $collect(json_decode($row['body'],true,512,JSON_THROW_ON_ERROR));
    $versions = showContentFolder($slug).'/versions';
    foreach (glob($versions.'/*',GLOB_ONLYDIR) ?: [] as $version) {
        foreach (['editor.json','catalog.json'] as $file) $collect(readShowJson($version.'/'.$file) ?? []);
        foreach (readShowJson($version.'/files.json') ?? [] as $name=>$allowed) {
            if ($allowed && preg_match('~^'.SHOW_MEDIA_PATTERN.'$~D',$name)) $names[$name] = true;
        }
    }
    foreach (run('SELECT snapshot FROM deliveries WHERE slug=? AND snapshot IS NOT NULL',[$slug]) as $delivery)
        $collect(json_decode($delivery['snapshot'],true,512,JSON_THROW_ON_ERROR));
    $copied = 0;
    foreach (array_keys($names) as $name) {
        $target = $dir.'/'.$name;
        $original = $source.'/'.$name;
        if (is_link($target) || is_link($original)) throw new RuntimeException('Unexpected media link.');
        if (is_file($target) && !is_file($original)) continue;
        $size = run('SELECT bytes FROM uploads WHERE filename=? AND company_id=?',[$name,$row['company_id']])->fetchColumn();
        if ($size === false || !is_file($original) || filesize($original) !== (int)$size)
            throw new RuntimeException('Missing or unowned upload for '.$slug.': '.$name);
        if (!is_file($target)) {
            copyShowMedia($original,$target);
            ++$copied;
        }
        if (hash_file('sha256',$original) !== hash_file('sha256',$target))
            throw new RuntimeException('Conflicting show media for '.$slug.': '.$name);
    }
    return $copied;
}

$moved = $allocated = 0;
foreach ($db->query('SELECT s.slug,r.uuid FROM shows s LEFT JOIN show_routes r ON s.slug=r.slug')->fetchAll(PDO::FETCH_ASSOC) as $row) {
    showUuid($row['slug'],$row['uuid']);
    if (!$row['uuid']) ++$allocated;
    if (migrateShowRoot($row['slug'])) ++$moved;
    showFolder($row['slug']);
}
echo 'UUID folders '.$mode.' '.json_encode(compact('moved','allocated')).PHP_EOL;
if (($argv[2] ?? '') === 'folders') exit;
$db->exec('SET TRANSACTION READ ONLY');
$db->beginTransaction();
$counts = ['shows'=>0,'media'=>0,'forms'=>0,'responses'=>0,'status'=>0];
$legacy = dirname(__DIR__,2).($mode === 'test' ? BOOTH_TEST_STORAGE : '/data');
foreach ($db->query('SELECT slug,body,company_id FROM shows') as $row) {
    $counts['media'] += importShowMedia($row,$legacy);
    if (($argv[2] ?? '') === 'media') {
        ++$counts['shows'];
        continue;
    }
    $slug = $row['slug'];
    $source = json_decode($row['body'],true,512,JSON_THROW_ON_ERROR);
    $show = isset($source['slug']) ? $source : showDraft($slug,$row['body']);
    if ($show['slug'] !== $slug) throw new RuntimeException('Wrong show.');
    $path = showContentFolder($slug).'/versions/'.(int)$show['version'].'/editor.json';
    if (!is_file($path)) storeShowDraft($show);
    if (readShowJson($path) !== $show) throw new RuntimeException('Conflicting draft.');
    prepareLegacyPublication($show);
    ++$counts['shows'];
}
if (($argv[2] ?? '') === 'media') {
    $db->rollBack();
    echo 'Verified '.$mode.' '.json_encode($counts).PHP_EOL;
    exit;
}
foreach ($db->query('SELECT slug,revision,version,body FROM survey_forms ORDER BY version') as $row) {
    $form = json_decode($row['body'],true,512,JSON_THROW_ON_ERROR);
    if (empty($form['enabled']) || $form['revision'] !== $row['revision']) throw new RuntimeException('Invalid form.');
    rememberSurvey(['slug'=>$row['slug'],'survey'=>$form,'version'=>$row['version']]);
    ++$counts['forms'];
}
foreach ($db->query('SELECT slug,id,revision,station,submitted,answers FROM survey_responses') as $row) {
    $answers = json_decode($row['answers'],true,512,JSON_THROW_ON_ERROR);
    storeSurveyResponse($row['slug'],$row['id'],$row['revision'],(int)$row['station'],(int)$row['submitted'],$answers);
    ++$counts['responses'];
}
foreach ($db->query('SELECT slug,uuid,received,pending FROM survey_status WHERE received IS NOT NULL OR pending>0') as $row) {
    surveyReceipt($row['slug'],$row['uuid'],(int)$row['received'],(int)$row['pending']);
    ++$counts['status'];
}
$db->rollBack();
echo 'Verified '.$mode.' '.json_encode($counts).PHP_EOL;
