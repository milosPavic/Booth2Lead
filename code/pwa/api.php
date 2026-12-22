<?php
// Installed clients may still be running their cached pre-migration version.
define('BOOTH_LEGACY_APP', true);
require dirname(__DIR__).'/app/api.php';
