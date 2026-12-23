<?php
header("Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; font-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'");
header('Permissions-Policy: camera=(), microphone=(), geolocation=(), picture-in-picture=(), display-capture=()');
// Only the local development server exposes the keyboard refresh shortcut.
$devKeys = PHP_SAPI === 'cli-server' && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1','::1'], true);
?><!doctype html>
<html lang="en"<?= $devKeys ? ' data-dev-keys' : '' ?>><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#ffffff">
<meta name="google" content="notranslate">
<?php
// A saved shell must resolve assets identically at /app/ and /app/<show UUID>/.
require_once __DIR__.'/paths.php';
?>
<base href="<?= htmlspecialchars(appMount(), ENT_QUOTES, 'UTF-8') ?>">
<title>Booth2Lead</title>
<link rel="icon" href="./assets/icon-192.png">
<link rel="manifest" href="./app/manifest.webmanifest">
<link rel="stylesheet" href="./app/app.css">
<link rel="stylesheet" href="./style.css">
<link rel="stylesheet" href="./touch-keys.css">
<script defer src="./touch-keys.js"></script>
<script defer src="./app/qrcode.js"></script>
<script defer src="./business-card.js"></script>
<script defer src="./app/phone-entry.js"></script>
<script defer src="./app/survey-phone.js"></script>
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
<script defer src="./app/sync.js"></script>
<script defer src="./app/record.js"></script>
<script defer src="./app/staff.js"></script>
<script defer src="./app/startup.js"></script>
<script defer src="./app/screens.js"></script>
<script defer src="./app/boot.js"></script></head>
<body><div id="root"><div class="loading">Loading&hellip;</div></div>
<span id="displayInfo" aria-hidden="true" popover="manual" hidden>#<span id="deviceNumber"></span><span id="displayVersions"></span></span>
<dialog id="modal"></dialog><div id="notice" role="status" aria-live="polite"></div></body></html>
