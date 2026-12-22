<?php
declare(strict_types=1);

// Keep old bookmarks and desktop shortcuts. Only a validated show UUID is forwarded.
require_once dirname(__DIR__).'/app/paths.php';
$mount = appMount();
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '';
$id = appRoute(substr($path, strlen($mount) - 1));
header('Cache-Control: no-store');
header('Location: '.$mount.'app/'.($id ? $id.'/' : ''), true, 302);
exit;
