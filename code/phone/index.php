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
<title>Visitor details</title>
<link rel="stylesheet" href="phone.css">
<script defer src="phone.js"></script>
</head>
<body><main>
<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<path d="M4 11V7a3 3 0 013-3h4m10 0h4a3 3 0 013 3v4M4 21v4a3 3 0 003 3h4m10 0h4a3 3 0 003-3v-4M10 16l4 4 8-8"/></svg>
<p id="show"></p>
<h1 id="company">Visitor details</h1>
<p id="message" role="status">Connecting to the display…</p>
<form hidden method="post">
<label class="field">Display code<input name="pin" pattern="[0-9]{4}" inputmode="numeric" placeholder="0000" required maxlength="4" autocomplete="off"></label>
<label class="field">Email address<input name="email" type="email" required autocomplete="email" maxlength="180" placeholder="you@company.com"></label>
<label class="field" id="name">Name (optional)<input name="name" autocomplete="name" maxlength="90"></label>
<p id="contactNotice" hidden></p>
<label class="tick"><input type="checkbox" name="consent" required><span id="agree"></span></label>
<label class="tick" id="analytics"><input type="checkbox" name="tracking">Link the items I view during this visit to my contact details.</label>
<p role="alert" id="error"></p>
<button type="submit">Check in</button>
</form>
</main></body></html>
