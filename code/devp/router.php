<?php
declare(strict_types=1);

// The PHP development server does not process Apache .htaccess files.
require_once dirname(__DIR__).'/app/paths.php';
$request = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '';
// Avoid PHP's index.php fallback for private storage URLs, even for directories.
if (preg_match('~^/+(?:shows|data)(?:/|$)~i',str_replace('\\','/',rawurldecode($request)))) {
    http_response_code(404);
    exit;
}
if (appRoute($request)) {
    $folder = str_starts_with($request, '/app/') ? '/app' : '/pwa';
    $entry = match (strtolower(basename($request))) {
        'ajax.php' => '/ajax.php',
        'api.php' => '/api.php',
        default => '/index.php',
    };
    require dirname(__DIR__).$folder.$entry;
    return true;
}
$path = realpath($_SERVER['SCRIPT_FILENAME'] ?? '');
$private = __DIR__.DIRECTORY_SEPARATOR;
if ($path && strncasecmp($path, $private, strlen($private)) === 0) {
    http_response_code(404);
    exit;
}
return false;
