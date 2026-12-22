<?php
declare(strict_types=1);
// CLI only. Grant extra test screens to a newly created QA event.
if (PHP_SAPI !== 'cli') exit(1);
$settings=require __DIR__.'/data/database.php';
$db=new PDO($settings['dsn'],$settings['user'],$settings['password']);
if ($db->query('SELECT DATABASE()')->fetchColumn()!=='booth2lead_test' ||
    $db->query('SELECT environment FROM schema_migrations WHERE version=5')->fetchColumn()!=='test') exit(1);
$slug = $argv[1] ?? '';
$limit = (int)($argv[2] ?? 0);
if (!preg_match('/^(qa|separate|tree|card|prompt)-[0-9a-f-]{32,36}$/D',$slug) || !in_array($limit,[2,4],true)) exit(1);
$db->prepare('INSERT INTO show_display_limits (slug,capacity) VALUES(?,?)')->execute([$slug,$limit]);
