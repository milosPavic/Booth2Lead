<?php
// The editor has no manifest, service worker or offline visit queue.
if (getenv('B2L_SHOW') || getenv('B2L_VISITOR_ONLY') === '1') {
    header('Location: ./app/');
    exit;
}
header('Cache-Control: no-store');
require_once __DIR__.'/storage.php';
if (!defined('BOOTH_STUDIO') && !isset($_GET['show']) && !isset($_GET['page'])) {
    $section='home';
    require __DIR__.'/site/public.php';
    exit;
}
?><!doctype html>
<html lang="en" data-collection-depth="<?=BOOTH_MAX_COLLECTION_DEPTH?>"<?= BOOTH_TEST ? ' data-test' : '' ?>><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#ffffff">
<meta name="google" content="notranslate">
<title>Booth2Lead · Trade Show Editor</title>
<link rel="icon" href="./assets/icon-192.png">
<link rel="stylesheet" href="./style.css">
<link rel="stylesheet" href="./editor.css">
<link rel="stylesheet" href="./workspace.css">
<link rel="stylesheet" href="./security-code.css">
<link rel="stylesheet" href="./touch-keys.css">
<script defer src="./touch-keys.js"></script>
<script defer src="./app/qrcode.js"></script>
<script defer src="./business-card.js"></script>
<script defer src="./display-ui.js"></script>
<script defer src="./navigation.js"></script>
<script defer src="./pages/attract.js"></script>
<script defer src="./pages/welcome.js"></script>
<script defer src="./collection-tree.js"></script>
<script defer src="./pages/gallery.js"></script>
<script defer src="./pages/products.js"></script>
<script defer src="./pdf-reader.js"></script>
<script defer src="./player.js"></script>
<script defer src="./pages/jigsaw.js"></script>
<script defer src="./pages/twenty-one.js"></script>
<script defer src="./pages/games.js"></script>
<script defer src="./pages/activities.js"></script>
<script defer src="./pages/leaderboard.js"></script>
<script defer src="./survey-fields.js"></script>
<script defer src="./pages/survey.js"></script>
<script defer src="./idle-prompt.js"></script>
<script defer src="./visitor.js"></script>
<script defer src="./module-registry.js"></script>
<script defer src="./visitor-modules.php"></script>
<script defer src="./attract-editor.js"></script>
<script defer src="./collections-editor.js"></script>
<script defer src="./product-editor.js"></script>
<script defer src="./games-editor.js"></script>
<script defer src="./sync-status.js"></script>
<script defer src="./import.js"></script>
<script defer src="./icon-picker.js"></script>
<script defer src="./delivery-editor.js"></script>
<script defer src="./survey-editor.js"></script>
<script defer src="./modules-editor.js"></script>
<script defer src="./map-editor.js"></script>
<script defer src="./badge-editor.js"></script>
<script defer src="./security-code.js"></script>
<script defer src="./workspace.js"></script>
<script defer src="./app.js"></script></head>
<body><div id="root"><div class="loading">Loading&hellip;</div></div>
<dialog id="modal"></dialog><div id="notice" role="status" aria-live="polite"></div></body></html>
