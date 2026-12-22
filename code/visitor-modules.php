<?php
declare(strict_types=1);
require_once __DIR__.'/module-registry.php';
header('Content-Type: application/javascript; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-cache');
// One versioned shell asset for both Preview and offline displays. No show
// settings, credentials, user filenames or uploads are used here.
echo "'use strict';\n";
foreach (visitorModuleDefinitions() as $name => $definition) {
    $script = __DIR__.'/modules/'.$name.'.js';
    echo 'registerVisitorModule(', json_encode($definition, JSON_THROW_ON_ERROR);
    if (is_file($script)) {
        echo ", (hooks) => {\n";
        readfile($script);
        echo "\n}";
    }
    echo ");\n";
}
