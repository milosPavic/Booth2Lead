<?php

declare(strict_types=1);

// Only a controller can initialize an HTTP request.
if (!defined('BOOTH_STUDIO_API') && !defined('BOOTH_VISITOR_API')) {
    http_response_code(404);
    exit;
}
require_once __DIR__.'/module-registry.php';
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
function reply($data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function fail(string $msg, int $status = 400): never
{
    reply(['error' => $msg], $status);
}
$local = in_array($_SERVER['REMOTE_ADDR'], ['127.0.0.1','::1'], true) && preg_match('/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i', $_SERVER['HTTP_HOST']);
$action = $_GET['op'] ?? '';
$pinned = getenv('B2L_SHOW') ?: '';
// A shared visitor host can pair any show, but must never serve editor operations.
$visitorHost = $pinned !== '' || getenv('B2L_VISITOR_ONLY') === '1';
if (!is_string($action)) fail('Invalid request.');
if ($pinned !== '') header('X-Booth2Lead-Show: '.$pinned);
if (!$local && (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS'] === 'off')) {
    fail('HTTPS required.', 403);
}
if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
    fail('Local access only', 403);
}
set_exception_handler(function (Throwable $e) {
    error_log($e->getMessage());
    fail('Could not save or load local data.', 500);
});
require_once __DIR__.'/storage.php';
if (BOOTH_TEST) {
    header('X-Booth2Lead-Test: 1');
}
if ($action === 'ping' && $_SERVER['REQUEST_METHOD'] === 'GET' && !isset($_GET['file'])) {
    if ($visitorHost) header('X-Booth2Lead-Visitor: 1');
    reply(['visitorOnly' => $visitorHost]);
}
$types = ['image/jpeg' => 'jpg','image/png' => 'png','image/webp' => 'webp','video/mp4' => 'mp4','video/webm' => 'webm','application/pdf' => 'pdf'];
require_once __DIR__.'/database.php';
require_once __DIR__.'/app/paths.php';
require_once __DIR__.'/show-files.php';
require_once __DIR__.'/prizes.php';
require_once __DIR__.'/survey.php';
require_once __DIR__.'/leaderboard.php';
require_once __DIR__.'/display-runtime.php';
