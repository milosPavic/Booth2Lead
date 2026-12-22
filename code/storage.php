<?php
declare(strict_types=1);

require_once __DIR__.'/devp/settings.php';

// Only the local PHP development server can opt into test storage.
define('BOOTH_TEST', PHP_SAPI === 'cli-server' && getenv('B2L_TEST') === '1');
define('BOOTH_SHOWS_DIR', boothShowsDir(BOOTH_TEST));
define('BOOTH_PRIVATE_DIR', boothPrivateDir(BOOTH_TEST));
