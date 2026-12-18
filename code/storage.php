<?php
declare(strict_types=1);

require_once __DIR__.'/devp/settings.php';

// Only the local PHP development server can opt into test storage.
define('BOOTH_TEST', PHP_SAPI === 'cli-server' && getenv('B2L_TEST') === '1');
define('BOOTH_DATA_DIR', dirname(__DIR__).(BOOTH_TEST ? BOOTH_TEST_STORAGE : BOOTH_STORAGE));
