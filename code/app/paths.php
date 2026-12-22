<?php
declare(strict_types=1);

// Apache and the development server rewrite the path, preserving the original URI.
function appMount(): string
{
    preg_match('~^(/(?:[a-zA-Z0-9._%-]+/)*)(?:app|pwa)/~', $_SERVER['REQUEST_URI'], $mount);
    return $mount[1] ?? '/';
}
function appRoute(string $path): ?string
{
    if (str_starts_with($path,'/pwa/') && str_ends_with($path,'/ajax.php')) return null;
    return preg_match('~^/(?:app|pwa)/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})/(?:(?:api|ajax)[.]php)?$~iD',
        $path, $parts) ? strtolower($parts[1]) : null;
}
