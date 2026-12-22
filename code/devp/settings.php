<?php
declare(strict_types=1);

// Shared development defaults. Credentials are supplied by the server environment.
const BOOTH_MAX_COLLECTION_DEPTH = 3;
const BOOTH_DEFAULT_DISPLAY_SLOTS = 1;
const BOOTH_TEST_STORAGE = '/test/data';

function boothShowsDir(bool $test): string
{
    return dirname(__DIR__,2).($test ? BOOTH_TEST_STORAGE : '').'/shows';
}

// Optional with a provisioned DSN. Never fall back to the web root.
function boothPrivateDir(bool $test): ?string
{
    if ($test) return dirname(__DIR__,2).BOOTH_TEST_STORAGE;
    $dir = getenv('B2L_PRIVATE_DIR');
    if (!$dir && getenv('LOCALAPPDATA')) $dir = getenv('LOCALAPPDATA').'/Booth2Lead/config';
    if (!$dir) return null;
    if (!preg_match('~^(?:[A-Za-z]:)?[/\\\\]~',$dir)) throw new RuntimeException('Use an absolute private path.');
    return rtrim($dir,'/\\');
}
