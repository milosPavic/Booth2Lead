<?php
declare(strict_types=1);
// Generate a mock challenge for integration tests only, outside the webroot.
if (PHP_SAPI !== 'cli') exit(1);
$settings=require __DIR__.'/data/database.php';
$db=new PDO($settings['dsn'],$settings['user'],$settings['password']);
if ($db->query('SELECT DATABASE()')->fetchColumn()!=='booth2lead_test' ||
    $db->query('SELECT environment FROM schema_migrations WHERE version=2')->fetchColumn()!=='test') exit(1);
$purpose=$argv[1] ?? '';
if (!in_array($purpose,['login','register-account','contact'],true)) exit(1);
$id=bin2hex(random_bytes(24));
$answer=bin2hex(random_bytes(3));
$db->prepare('INSERT INTO studio_captchas(id,scope,answer_hash,expires) VALUES(?,?,?,?)')
    ->execute([$id,hash('sha256',$purpose.'|127.0.0.1'),hash('sha256',$id.'|'.strtoupper($answer)),
        time()+(($argv[2] ?? '')==='expired' ? -5 : 300)]);
echo json_encode(['captchaId'=>$id,'captchaAnswer'=>$answer]);
