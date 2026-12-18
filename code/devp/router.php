<?php
declare(strict_types=1);

// The PHP development server does not process Apache .htaccess files.
$path = realpath($_SERVER['SCRIPT_FILENAME'] ?? '');
$private = __DIR__.DIRECTORY_SEPARATOR;
if ($path && strncasecmp($path, $private, strlen($private)) === 0) {
    http_response_code(404);
    exit;
}
return false;
