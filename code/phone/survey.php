<?php
header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
header('Cache-Control: private, no-store');
header('Referrer-Policy: no-referrer');
header('X-Content-Type-Options: nosniff');
header('Permissions-Policy: camera=(),microphone=(),geolocation=()');
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Booth survey</title>
<link rel="stylesheet" href="survey.css">
<script defer src="../survey-fields.js"></script>
<script defer src="survey.js"></script>
</head>
<body><main>
<header><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4M10 15l1-4 9-9 3 3-9 9z"/></svg></span>
<strong id="title">Booth survey</strong></header>
<div id="body" aria-live="polite"></div>
<p role="alert" id="error"></p>
</main></body></html>
