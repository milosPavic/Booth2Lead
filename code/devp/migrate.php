<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$mode = $argv[1] ?? '';
if (!in_array($mode, ['main','test'], true)) {
    throw new RuntimeException('Choose main or test.');
}
require __DIR__.'/settings.php';
$test = $mode === 'test';
$dir = boothPrivateDir($test);
if (!$dir && getenv('B2L_LOCAL_ADMIN')) throw new RuntimeException('Set B2L_PRIVATE_DIR first.');
if ($dir && !is_dir($dir)) mkdir($dir, 0700, true);
$local = (bool)getenv('B2L_LOCAL_ADMIN');
$name = $test ? 'booth2lead_test' : 'booth2lead';
$user = $test ? 'booth_test' : 'booth_app';
$host = 'mysql:host=127.0.0.1;port=3317;charset=utf8mb4';
$cfg = $dir.'/database.php';
function writePrivate(string $filename, string $data): void
{
    $handle = fopen($filename, 'xb');
    if (!$handle || fwrite($handle, $data) !== strlen($data)) throw new RuntimeException('Failed to save configuration.');
    fclose($handle);
    @chmod($filename, 0600);
}
set_exception_handler(function(Throwable $e) {
    fwrite(STDERR, 'Setup failed at line '.$e->getLine().': '.$e->getMessage().PHP_EOL);
    exit(1);
});
if ($local) {
    $db = new PDO($host, 'root', getenv('B2L_LOCAL_ADMIN'));
    if (!$db->query("SELECT GET_LOCK('b2l-setup', 8)")->fetchColumn()) throw new RuntimeException('Setup in progress.');
    if (!is_file($cfg)) {
        if ($db->query("SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name='$name'")->fetchColumn()) {
            throw new RuntimeException('An existing database is already associated with another installation. Restore its private configuration.');
        }
        $config = ['dsn'=>$host.';dbname='.$name, 'user'=>$user, 'password'=>bin2hex(random_bytes(24))];
        writePrivate($cfg,"<?php\nreturn ".var_export($config,true).";\n");
    }
    $config = require $cfg;
    if ($config['user'] !== $user || $config['dsn'] !== $host.';dbname='.$name) throw new RuntimeException('Check the local database configuration.');
    $db->exec("CREATE DATABASE IF NOT EXISTS `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_bin");
    $db->exec("USE `$name`");
    $db->exec("CREATE USER IF NOT EXISTS '$user'@'127.0.0.1' IDENTIFIED BY ".$db->quote($config['password']));
    $db->exec("GRANT SELECT, INSERT, UPDATE, DELETE ON `$name`.* TO '$user'@'127.0.0.1'");
    $check = new PDO($config['dsn'], $user, $config['password']);
} else {
    // Hosted environments use a dedicated provisioner. The web login only needs CRUD grants.
    if (!getenv('B2L_MIGRATE_DSN')) throw new RuntimeException('Run local-db.ps1 or configure B2L_MIGRATE_DSN.');
    $db = new PDO(getenv('B2L_MIGRATE_DSN'), getenv('B2L_MIGRATE_USER'), getenv('B2L_MIGRATE_PASSWORD'));
    if (!$db->query("SELECT GET_LOCK('b2l-setup', 8)")->fetchColumn()) throw new RuntimeException('Setup in progress.');
}
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$db->setAttribute(PDO::ATTR_STRINGIFY_FETCHES, true);
$db->exec("SET SESSION sql_mode='STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION'");
$db->exec(file_get_contents(__DIR__.'/schema.sql'));
function recordStudioSchema(PDO $db, string $mode): void
{
    foreach ([2,3,4,5] as $version) {
        $db->prepare('INSERT IGNORE INTO schema_migrations(version,environment) VALUES (?,?)')->execute([$version,$mode]);
        if ($db->query("SELECT environment FROM schema_migrations WHERE version=$version")->fetchColumn() !== $mode) {
            throw new RuntimeException('Wrong database environment.');
        }
    }
}
$installed = $db->query('SELECT environment FROM schema_migrations WHERE version=1')->fetchColumn();
if ($installed !== false) {
    if ($installed !== $mode) throw new RuntimeException('Wrong database environment.');
    recordStudioSchema($db,$mode);
    echo "MariaDB $mode ready. Schema v5.\n";
    exit;
}
$tables = ['shows','show_codes','devices','display_access','display_status','visits','deliveries',
    'download_counts','survey_forms','survey_responses','survey_status','badge_keys','badge_matches',
    'phone_handoffs','pairing_attempts'];
foreach (array_merge(['companies','users'], $tables) as $table) {
    if ($db->query("SELECT COUNT(*) FROM `$table`")->fetchColumn()) throw new RuntimeException("Unexpected records in $table.");
}
$db->beginTransaction();
$db->exec("INSERT INTO companies(id,name) VALUES (1,'My company')");
$db->exec("INSERT INTO plans(code,title) VALUES ('event','Event Pass'),('starter','Starter'),('professional','Professional'),('enterprise','Enterprise')");
if ($dir && is_file($dir.'/studio.sqlite')) {
    $source = new PDO('sqlite:'.$dir.'/studio.sqlite');
    $source->setAttribute(PDO::ATTR_STRINGIFY_FETCHES,true);
    $source->exec('PRAGMA query_only=ON');
    $source->beginTransaction();
    if ($source->query('PRAGMA integrity_check')->fetchColumn() !== 'ok') throw new RuntimeException('SQLite integrity check failed.');
    $known = $source->query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")->fetchAll(PDO::FETCH_COLUMN);
    if (array_diff($known, $tables)) throw new RuntimeException('Unrecognized tables. Check the SQLite source before migrating.');
    foreach ($tables as $table) {
        if (!in_array($table, $known, true)) continue;
        $columns = array_column($source->query("PRAGMA table_info($table)")->fetchAll(PDO::FETCH_ASSOC), 'name');
        $expected = $db->query("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_ASSOC);
        if (array_diff($columns, array_column($expected,'Field'))) throw new RuntimeException("Unknown column on $table.");
        $pk = array_column(array_filter($expected,fn($c) => $c['Key']==='PRI'),'Field');
        if ($table === 'shows') $pk = ['slug'];
        $names = '`'.implode('`,`',$columns).'`';
        $bindings = implode(',',array_fill(0,count($columns),'?'));
        $insert = $db->prepare("INSERT INTO `$table` ($names".($table==='shows'?',company_id':'').") VALUES ($bindings".($table==='shows'?',1':'').")");
        $where = implode(' AND ',array_map(fn($c) => "`$c`=?", $pk));
        $verify = $db->prepare("SELECT $names FROM `$table` WHERE $where");
        $count = 0;
        foreach ($source->query("SELECT $names FROM `$table` ORDER BY rowid") as $row) {
            $values = array_map(fn($col)=>$row[$col],$columns);
            $insert->execute($values);
            $verify->execute(array_map(fn($col)=>$row[$col],$pk));
            if ($verify->fetch(PDO::FETCH_NUM) !== $values) throw new RuntimeException("Verification failed on $table.");
            $verify->closeCursor();
            $count++;
        }
        if ((int)$db->query("SELECT COUNT(*) FROM `$table`")->fetchColumn() !== $count) throw new RuntimeException("Count mismatch on $table.");
        if ($count) echo "$table: $count verified\n";
    }
    $source->commit();
}
if (!$db->query('SELECT COUNT(*) FROM shows')->fetchColumn() && $local && !$test) {
    // Only seed a new, local editor. No devices, visitor data or access codes travel with the demo.
    $demo = json_decode(file_get_contents(__DIR__.'/milan-demo.json'),true,512,JSON_THROW_ON_ERROR);
    require_once dirname(__DIR__).'/survey.php';
    prepareSurvey($demo);
    foreach ($demo['media'] as &$item) $item['bytes'] = filesize(dirname(__DIR__).'/'.$item['src']);
    unset($item);
    $db->prepare('INSERT INTO shows(slug,body,company_id) VALUES(?,?,1)')->execute([$demo['slug'],json_encode($demo)]);
} elseif (!$db->query('SELECT COUNT(*) FROM shows')->fetchColumn() && $test) {
    // Keep the original minimal fixture to exercise legacy catalog conversion.
    $items = [];
    foreach ([['16.jpg','Linea Armchair','Seating',''],['studio.mp4','Inside Forma Studio','Brand film','7.jpg'],['3.jpg','Halo Pendant','Lighting',''],['2.jpg','Lounge Collection','Lookbook',''],['10.jpg','Shell Chair','Seating',''],['23.jpg','Quiet Spaces','Interiors','']] as $i => [$file,$title,$category,$cover]) {
        if ($i === 3) {
            $file = 'lounge.pdf';
            $cover = '2.jpg';
        }
        $items[] = ['id' => 'demo-'.$i,'title' => $title,'category' => $category,'description' => '','src' => 'assets/'.$file,'cover' => $cover ? 'assets/'.$cover : '','type' => $i === 1 ? 'video' : ($i === 3 ? 'pdf' : 'image'),'bytes' => filesize(dirname(__DIR__).'/assets/'.$file),'visible' => true];
    }
    $demo = ['slug' => 'milan-2027','title' => 'Milan Design Week 2027','company' => 'Forma Studio','booth' => 'A-24','accent' => '#ef5527','headline' => 'Explore the collection','modules' => ['checkin' => true,'badge' => false,'basket' => true,'analytics' => true],'prefix' => '','media' => $items,'version' => 1];
    $db->prepare('INSERT INTO shows(slug,body,company_id) VALUES(?,?,1)')->execute([$demo['slug'],json_encode($demo)]);
}
$asset = $db->prepare('INSERT INTO uploads(filename,company_id,bytes) VALUES (?,1,?)');
// The legacy SQLite installation kept uploads alongside the old data/shows folder.
$legacy = dirname(__DIR__,2).($test ? BOOTH_TEST_STORAGE : '/data');
foreach (is_dir($legacy) ? scandir($legacy) : [] as $name) {
    if (preg_match('/^[a-f0-9]{32}\.(jpg|png|webp|mp4|webm|pdf|woff2?|otf|ttf)$/D',$name)) $asset->execute([$name,filesize("$legacy/$name")]);
}
if ($test && $local) {
    $file = $dir.'/runner.json';
    if (!is_file($file)) writePrivate($file,json_encode(['email'=>'runner@example.invalid','password'=>bin2hex(random_bytes(24))]));
    $qa = json_decode(file_get_contents($file),true);
    $db->prepare("INSERT INTO users(email,password_hash,display_name) VALUES (?,?,'Test runner')")->execute([$qa['email'],password_hash($qa['password'], PASSWORD_DEFAULT)]);
    $db->prepare("INSERT INTO company_members VALUES(?,1,'owner')")->execute([$db->lastInsertId()]);
}
$db->prepare('INSERT INTO schema_migrations(version,environment) VALUES (1,?)')->execute([$mode]);
recordStudioSchema($db,$mode);
$db->commit();
echo "MariaDB $mode migration complete. Original SQLite retained.\n";
