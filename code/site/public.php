<?php
declare(strict_types=1);
if (!isset($section)) { http_response_code(404); exit; }
if (getenv('B2L_SHOW') || getenv('B2L_VISITOR_ONLY') === '1') { header('Location: ./app/'); exit; }
require_once dirname(__DIR__).'/storage.php';
require_once dirname(__DIR__).'/site-inquiries.php';
header('Cache-Control: no-store');
header("Content-Security-Policy: default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
header('Referrer-Policy: same-origin');
$pages=[
    'home'=>['Trade show kiosk software & lead capture','Turn a touchscreen into a branded trade show kiosk. Show products, collect visitor requests offline and export leads after the event.'],
    'plans'=>['Plans for exhibitors','Compare options for a single trade show, a regular event schedule or a multi-brand program.'],
    'privacy'=>['Privacy and visitor data','Understand what happens to an inquiry, a badge scan and an offline request.'],
    'ordering'=>['Ordering and support','Prepare a quote, understand event requirements and get help with your booth.'],
    'about'=>['About Booth2Lead','How Booth2Lead connects the visitor experience at a trade show with the team that follows up.'],
    'contact'=>['Contact the team','Talk to the Booth2Lead team about your next trade show, badge integration or kiosk setup.'],
];
function siteEscape(string $value): string { return htmlspecialchars($value,ENT_QUOTES,'UTF-8'); }
function symbol(string $name,int $size=20): string {
    static $icons;
    $icons ??= json_decode(file_get_contents(dirname(__DIR__).'/assets/icons.json'),true)+[
        'offline'=>'<path d="m2 2 20 20M8.5 5.3a16 16 0 0 1 13.1 2.9M2.4 8.2A16 16 0 0 1 5 6.5m7.4 2.4a12 12 0 0 1 6.5 2.5M5.1 11.4a11 11 0 0 1 3.1-1.8m-.4 5a6.4 6.4 0 0 1 5.7-1.4M11.9 18.9h.2" />',
        'game'=>'<path d="M7.5 6h9a4 4 0 0 1 4 3l1.6 7a2.7 2.7 0 0 1-4.5 2.5L15 16H9l-2.6 2.5A2.7 2.7 0 0 1 2 16l1.5-7a4 4 0 0 1 4-3Z"/><path d="M6 11h4m-2-2v4m7-1h.1m2-2h.1"/>',
    ];
    return '<svg width="'.$size.'" height="'.$size.'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'.$icons[$name].'</svg>';
}
function logoMark(): string {
    return '<a href="./" class="siteBrand" aria-label="Booth2Lead home"><svg aria-hidden="true" viewBox="0 0 44 40" width="39" height="36" fill="currentColor"><path d="M2 8L14 2V32L2 38Z M17 2L29 8V38L17 32Z M32 8L43 2V32L32 38Z"/></svg>Booth2Lead</a>';
}
$studioLabel=isset($_COOKIE[BOOTH_TEST?'b2l_test_session':'b2l_studio_session']) ? 'My shows' : 'Sign in';
$selectedTopic=is_string($_GET['topic'] ?? null) && isset(siteTopics()[$_GET['topic']]) ? $_GET['topic'] : 'other';
?><!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?=siteEscape($pages[$section][0])?> · Booth2Lead</title>
<meta name="description" content="<?=siteEscape($pages[$section][1])?>">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="./assets/icon-192.png">
<link rel="preload" as="font" crossorigin href="./assets/inter.woff2" type="font/woff2">
<link rel="stylesheet" href="./site/style.css">
<?php if ($section==='contact'): ?>
<link rel="stylesheet" href="./security-code.css">
<script defer src="./security-code.js"></script>
<?php endif; ?>
<script defer src="./site/public.js"></script>
</head><body>
<a class="skip" href="#content">Skip to content</a>
<header class="top"><div class="wrap bar">
<?=logoMark()?><?php if (BOOTH_TEST): ?><small class="testLabel">TEST</small><?php endif; ?>
<nav id="nav" aria-label="Main">
<a href="./#product">Product</a><a href="./#how">How it works</a>
<a href="./plans.php" <?=$section==='plans'?'aria-current="page"':''?>>Plans</a>
<a href="./about.php" <?=$section==='about'?'aria-current="page"':''?>>About</a>
<a href="./contact.php" <?=$section==='contact'?'aria-current="page"':''?>>Contact</a>
</nav>
<div class="access"><a class="login" href="./studio.php"><?=$studioLabel?></a>
<a class="button primary headerCta" href="./contact.php?topic=demo">Request a demo <?=symbol('arrow-up-right',17)?></a>
<button type="button" id="toggleMenu" aria-expanded="false" aria-controls="nav" aria-label="Toggle menu"><?=symbol('menu',24)?><?=symbol('x',24)?></button></div>
</div></header>
<main id="content">
<?php if ($section==='home'): ?>
<section class="wrap hero">
  <div class="heroCopy">
    <div class="eyebrow">Trade show kiosk software</div>
    <h1>Turn booth<br> visits into<br> <em>real leads.</em></h1>
    <p>Give visitors a touchscreen to explore your products, pick the materials they want and leave their email. Even when the show floor Wi-Fi drops.</p>
    <div class="buttons"><a class="button primary" href="#product">Explore features <?=symbol('arrow-right',19)?></a>
      <a class="button plain" href="#how">How it works <?=symbol('arrow-down',18)?></a></div>
  </div>
  <div class="heroArt">
    <img class="floor" fetchpriority="high" src="./assets/show-floor.png" width="1254" height="1254" alt="A visitor choosing a lamp from a furniture catalog on a trade show touchscreen">
    <div class="receipt" aria-hidden="true"><span><?=symbol('check',22)?></span><div><strong>Lead captured</strong><small>3 items requested</small></div><div class="picks"><img src="./assets/16.jpg" alt=""><img src="./assets/3.jpg" alt=""><b>+1</b></div></div>
  </div>
</section>
<div class="strip"><ul class="wrap">
<?php foreach (['offline'=>'Works offline','palette'=>'Your branding','scan-line'=>'Badge scanning','download'=>'CSV lead export'] as $i=>$label): ?>
<li><?=symbol($i,25)?><?=$label?></li>
<?php endforeach; ?></ul></div>
<section id="product" class="wrap block">
  <div class="eyebrow">The product</div>
  <h2>What happens at the kiosk?</h2>
  <div class="featureLayout">
    <div class="features">
    <?php foreach ([
      ['package-open','Explore the catalog','Group products by collection. Visitors can open a product, watch a video or flip through a brochure without leaving the kiosk.'],
      ['shopping-cart','Save a selection','Visitors add products and files to a cart and enter an email once. Send a private link automatically or leave the follow-up to your team.'],
      ['game','Play a game','Turn photos from your own library into a jigsaw puzzle or a matching game. Switch on a short survey when you want feedback.'],
      ['chart-no-axes-column','Review the results','See visits by screen, compare content views and export contacts with the materials they requested.'],
    ] as $i=>[$icon,$heading,$text]): ?>
      <button class="feature" type="button" data-feature="<?=$i?>" aria-pressed="<?=$i===0?'true':'false'?>"><?=symbol($icon,23)?><span><strong><?=$heading?></strong><small><?=$text?></small></span><?=symbol('chevron-right',18)?></button>
    <?php endforeach; ?>
    </div>
    <div class="display" aria-live="polite">
      <div class="mock" data-panel="0"><div class="mockBar"><b>Forma Studio</b><?=symbol('shopping-cart')?></div>
        <h3>Explore the collection</h3><div class="sampleGrid"><?php foreach (['16'=>'Linea Armchair','3'=>'Halo Pendant','10'=>'Shell Chair'] as $photo=>$name): ?><div><img loading="lazy" src="./assets/<?=$photo?>.jpg" alt=""><b><?=$name?></b></div><?php endforeach; ?></div>
      </div>
      <div class="mock" data-panel="1" hidden><div class="mockBar"><b>My selection</b><?=symbol('shopping-cart')?></div>
        <div class="requestRow"><img src="./assets/16.jpg" alt="">Linea Armchair<?=symbol('check')?></div>
        <div class="requestRow"><img src="./assets/2.jpg" alt="">Lounge Collection PDF<?=symbol('check')?></div>
        <div class="requestRow"><img src="./assets/7.jpg" alt="">Studio film<?=symbol('check')?></div></div>
      <div class="mock" data-panel="2" hidden><div class="mockBar"><b>Match the cards</b><small>Forma Studio</small></div>
        <div class="samples"><?php foreach ([16,0,3,0,0,7,0,16] as $photo): ?><?php if($photo): ?><img loading="lazy" src="./assets/<?=$photo?>.jpg" alt=""><?php else: ?><span>FS</span><?php endif; ?><?php endforeach; ?></div></div>
      <div class="mock" data-panel="3" hidden><div class="mockBar"><b>Product views</b><small>Sample report</small></div>
        <?php foreach (['Linea Armchair','Halo Pendant','Shell Chair'] as $i=>$label): ?><div class="meter"><div><?=$label?> <b><?= [84,58,39][$i]?></b></div><i></i></div><?php endforeach; ?>
      </div>
    </div>
  </div>
</section>
<section class="steps" id="how"><div class="wrap block">
  <div class="eyebrow">How it works</div>
  <h2>From setup to follow-up.</h2>
  <div class="stepGrid">
    <div><span>01</span><h3>Build your show</h3><p>Upload your media, import products from CSV and choose your colors, fonts and logo in the online editor.</p></div>
    <div><span>02</span><h3>Connect your screens</h3><p>Install Booth2Lead Kiosk on each Windows PC. Start it from the desktop, enter the show code and choose your show. Download the catalog before you go offline.</p></div>
    <div><span>03</span><h3>Follow up with visitors</h3><p>When a screen reconnects, it sends saved contacts and activity to your workspace. Export your leads and see who asked for what.</p></div>
  </div>
  <a class="button primary" href="./plans.php">Compare plans <?=symbol('arrow-right')?></a>
</div></section>
<section class="wrap block faq"><div><div class="eyebrow">Common questions</div><h2>Before the show.</h2></div>
<div><?php foreach ([
  'What do I need at the booth?'=>'A Windows PC with Google Chrome installed, a touchscreen and the Booth2Lead Kiosk desktop app. The app launches Chrome in full-screen kiosk mode. Use a dedicated Windows kiosk account to restrict access to other apps.',
  'Do visitors need an account?'=>'No. They can browse the touchscreen as a guest and enter their email when they want a copy of their selection.',
  'What if the venue loses internet?'=>'A prepared kiosk keeps its downloaded catalog and saves new visits locally. It uploads them when the connection returns. Email delivery and phone entry require a connection.',
  'Can I use several screens at one booth?'=>'Yes. They share the same content and settings for the show. Each display reports its own activity so you can compare locations.',
  'Does it work with my badge scanner?'=>'The kiosk supports scanners that type a badge ID. Looking up attendee details can require a separate license from your event organizer. Contact us with the show name and badge provider.',
] as $q=>$a): ?><details><summary><?=$q?><?=symbol('plus')?></summary><p><?=$a?></p></details><?php endforeach; ?></div></section>
<?php elseif ($section==='plans'): ?>
<section class="wrap block plans">
  <div class="eyebrow">Plans</div><h1>How often do you <em>exhibit?</em></h1>
  <p class="intro">Start with your event schedule. Tell us how many screens you need for a tailored quote.</p>
  <div class="planGrid">
  <?php foreach (priceBook()['plans'] as $key=>$plan): ?>
    <article><h3><?=siteEscape($plan['name'])?></h3><strong class="price"><?=siteEscape(priceLabel($plan))?></strong>
      <p><?=siteEscape($plan['description'])?></p><ul>
      <li><?=symbol('check',17)?><?=isset($plan['screens']) ? ($plan['screens']===1?'1 screen':'Up to '.$plan['screens'].' screens') : 'Screen count by quote'?></li>
      <?php foreach($plan['features'] as $item): ?><li><?=symbol('check',17)?><?=siteEscape($item)?></li><?php endforeach; ?></ul>
    <a class="button plain" href="./contact.php?topic=<?=$key?>">Request a quote <?=symbol('arrow-right',17)?></a></article>
  <?php endforeach; ?></div>
  <h3>Optional services</h3>
  <dl class="addons"><?php foreach (priceBook()['addons'] as $extra): ?>
    <div><dt><?=siteEscape($extra['name'])?></dt><dd><?=siteEscape(priceLabel($extra))?></dd></div>
  <?php endforeach; ?></dl>
  <p class="note"><?php if (!priceBook()['published'] && priceLabel($plan)!=='Request a quote'): ?>Local preview · Proposed prices in USD. <?php endif; ?>We confirm your screen count, features and final price before the event. Badge provider fees vary by show.</p>
</section>
<?php elseif ($section==='privacy' || $section==='ordering'): ?>
<section class="wrap block infoPage">
  <?php if ($section==='privacy'): ?>
  <div class="eyebrow">Privacy</div><h1>Visitor data</h1>
  <h3>At a booth</h3><p>The exhibitor chooses which forms to show. A visitor can request materials by email. If the exhibitor offers badge scanning, a confirmed scan may retrieve registration details from the event provider. The exhibitor can export contacts and requests.</p>
  <h3>Activity and games</h3><p>When analytics are enabled, the display records activity separately. Choosing to link views adds viewing details to your contact. If you submit a leaderboard name, other visitors may see it alongside your score.</p>
  <h3>While the display is offline</h3><p>The display saves pending requests locally and sends them once it reconnects. Badge scans can remain in a backup on the device and on the server after synchronization. Ask the exhibitor how long it keeps these records.</p>
  <h3>Website inquiries</h3><p>We store your name, work email, optional company and message in our website inbox so the team can respond. For a data request, include the event and exhibitor. Please leave badge codes, passwords and contact lists out of your message.</p>
  <a class="button primary" href="./contact.php?topic=privacy">Make a data request</a>
  <?php else: ?>
  <div class="eyebrow">Ordering and support</div><h1>Before the show</h1>
  <?php if (getenv('B2L_SELLER_NAME')): ?><h3>Seller</h3><p><?=siteEscape(getenv('B2L_SELLER_NAME'))?><br><?=siteEscape((string)getenv('B2L_SELLER_DETAILS'))?></p><?php endif; ?>
  <h3>Request a quote</h3><p>Tell us your dates, venue, number of displays and preferred modules. Include the registration provider if you plan to scan badges. Confirm the offer, license dates, payment and cancellation terms in writing before placing an order. A website inquiry creates no charge.</p>
  <h3>Prepare the equipment</h3><p>Use an internet connection for setup and the initial download. Check the content and data sync status on each display. Test your videos, touch keyboard and scanner at the booth before visitors arrive. Live rankings and phone handoff require connectivity.</p>
  <h3>Get help</h3><p>Send the event name, device number, show version and the time of the issue. Leave the show installed until your pending requests have synced. Never send access codes or visitor records through this form.</p>
  <a class="button primary" href="./contact.php?topic=support">Contact support</a>
  <?php endif; ?>
</section>
<?php elseif ($section==='about'): ?>
<section class="wrap block about">
  <div><div class="eyebrow">About Booth2Lead</div><h1>Built for the<br><em>show floor.</em></h1>
    <p class="intro">We build interactive kiosks for exhibitors who want visitors to explore their work and take something useful home.</p>
    <p>Imagine someone trying out a chair on your stand. They want its dimensions, a photo and the fabric guide. Your team is busy with another visitor.</p>
    <p>With Booth2Lead, they can find the chair, choose the files and request them by email. Your team sees the exact selection when it’s time to follow up.</p>
    <a href="./#product" class="button primary">Explore features <?=symbol('arrow-right')?></a>
  </div>
  <img src="./assets/booth-studio.svg" alt="Illustration of a Booth2Lead exhibition stand">
</section>
<?php elseif ($section==='contact'): ?>
<section class="wrap block contact">
  <div><div class="eyebrow">Contact</div><h1>Tell us about<br><em>your show.</em></h1>
    <p class="intro">Planning a demo or comparing options? Tell us your event dates, screen count and what visitors should be able to do.</p>
    <a href="./#product" class="inline">Explore features <?=symbol('arrow-right',17)?></a>
  </div>
  <div class="formBox">
    <form id="inquiry" method="post">\n      <a href="./privacy.php" class="inline">How we use your details</a>
      <h3><?=$selectedTopic==='demo'?'Request a demo':'Get in touch'?></h3>
      <div class="two"><label>Your name<input required autocomplete="name" name="name" maxlength="120"></label>
      <label>Work email<input required type="email" autocomplete="email" name="email" maxlength="254"></label></div>
      <div class="two"><label>Company (optional)<input name="company" autocomplete="organization" maxlength="180"></label>
      <label>Topic<select name="topic"><?php foreach(siteTopics() as $key=>$name): ?><option value="<?=$key?>" <?=$selectedTopic===$key?'selected':''?>><?=siteEscape($name)?></option><?php endforeach; ?></select></label></div>
      <label>Message<textarea rows="4" required name="message" maxlength="3000" placeholder="What are you planning?"></textarea></label>
      <p class="error" role="alert"></p>
      <div id="verify"></div>
      <p class="note">Booth2Lead stores these details so our team can respond to your inquiry.</p>
      <button type="submit" disabled class="button primary">Send message <?=symbol('arrow-right',18)?></button>
      <noscript>Enable JavaScript to load the security code and send a message.</noscript>
    </form>
    <div id="received" hidden tabindex="-1"><span><?=symbol('check',30)?></span><h3>Message received</h3>
      <p>Thanks for telling us about your event. Your message is in the Booth2Lead team’s inbox.</p>
      <a class="inline" href="./">Back to home <?=symbol('arrow-right',17)?></a></div>
  </div>
</section>
<?php endif; ?>
<?php if ($section!=='contact'): ?><section class="wrap end">
  <h2>Planning your next show?</h2><a class="button primary" href="./contact.php">Talk to us <?=symbol('arrow-up-right')?></a>
</section><?php endif; ?>
</main>
<footer><div class="wrap"><div><?=logoMark()?><p>Trade show kiosks &amp; lead capture</p></div><nav aria-label="Footer">
<a href="./plans.php">Plans</a><a href="./about.php">About</a><a href="./contact.php">Contact</a><a href="./privacy.php">Privacy</a><a href="./ordering.php">Ordering &amp; support</a><a href="./studio.php">Exhibitor sign in</a>
</nav></div></footer>
</body></html>
