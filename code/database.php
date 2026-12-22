<?php
declare(strict_types=1);
require_once __DIR__.'/storage.php';

function boothDatabase(): PDO
{
    $env = BOOTH_TEST ? 'test' : 'main';
    if (getenv('B2L_DB_DSN') && !BOOTH_TEST) {
        $config = ['dsn' => getenv('B2L_DB_DSN'), 'user' => getenv('B2L_DB_USER'), 'password' => getenv('B2L_DB_PASSWORD')];
    } elseif (BOOTH_PRIVATE_DIR && is_file(BOOTH_PRIVATE_DIR.'/database.php')) {
        $config = require BOOTH_PRIVATE_DIR.'/database.php';
    } else {
        throw new RuntimeException('Run database setup first.');
    }
    if (!str_starts_with($config['dsn'], 'mysql:')) {
        throw new RuntimeException('MariaDB configuration required.');
    }
    $db = new PDO($config['dsn'], $config['user'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_STRINGIFY_FETCHES => false, PDO::ATTR_TIMEOUT => 4,
    ]);
    if ($db->query('SELECT environment FROM schema_migrations WHERE version=5')->fetchColumn() !== $env) {
        throw new RuntimeException('Wrong database environment.');
    }
    return $db;
}
