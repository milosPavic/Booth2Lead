<?php

declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
function reply($data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function fail(string $msg, int $status = 400): never
{
    reply(['error' => $msg], $status);
}
$local = in_array($_SERVER['REMOTE_ADDR'], ['127.0.0.1','::1'], true) && preg_match('/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i', $_SERVER['HTTP_HOST']);
$action = $_GET['op'] ?? '';
$pinned = getenv('B2L_SHOW') ?: '';
$public = $_SERVER['REQUEST_METHOD'] === 'GET' ? (in_array($action, ['kiosk','ping'], true) || (isset($_GET['file']) && ($pinned !== '' || defined('BOOTH_VISITOR_API') || isset($_SERVER['HTTP_X_DISPLAY_KEY'])))) : in_array($action, ['pair','register','visit','status'], true);
if ($_SERVER['REQUEST_METHOD'] === 'POST' && in_array($action, ['phone-open','phone-poll','phone-cancel','phone-claim','phone-submit'], true)) {
    $public = true;
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > ($action === 'phone-open' ? 131072 : 4096)) {
        fail('Request too large.', 413);
    }
}
if (defined('BOOTH_VISITOR_API') && !$public) {
    fail('Visitor access only.', 403);
}
if ($pinned !== '') {
    if (!$public || ($action === 'kiosk' && ($_GET['show'] ?? '') !== $pinned)) {
        fail('Visitor access only.', 403);
    }
    header('X-Booth2Lead-Show: '.$pinned);
}
if (!$local) {
    $hash = getenv('B2L_ADMIN_HASH');
    if ((!$hash && !$pinned) || empty($_SERVER['HTTPS']) || $_SERVER['HTTPS'] === 'off') {
        fail('Private server setup required.', 403);
    }
    if (!$public && !(($_SERVER['PHP_AUTH_USER'] ?? '') === 'studio' && password_verify($_SERVER['PHP_AUTH_PW'] ?? '', $hash))) {
        header('WWW-Authenticate: Basic realm="Booth2Lead studio"');
        fail('Sign in to your workspace.', 401);
    }
}
if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
    fail('Local access only', 403);
}
set_exception_handler(function (Throwable $e) {
    error_log($e->getMessage());
    fail('Could not save or load local data.', 500);
});
require_once __DIR__.'/storage.php';
if (BOOTH_TEST) {
    header('X-Booth2Lead-Test: 1');
}
$dir = BOOTH_DATA_DIR;
if (!is_dir($dir)) {
    mkdir($dir, 0700, true);
}
$types = ['image/jpeg' => 'jpg','image/png' => 'png','image/webp' => 'webp','video/mp4' => 'mp4','video/webm' => 'webm','application/pdf' => 'pdf'];
$db = new PDO('sqlite:'.$dir.'/studio.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS shows (slug TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS visits (id TEXT PRIMARY KEY, slug TEXT, body TEXT, ts INTEGER);');
function run($sql, $args = [])
{
    global $db;
    $r = $db->prepare($sql);
    $r->execute($args);
    return $r;
}
// Read legacy labels without changing the stored show until its owner saves it.
function withCollections(array $show): array
{
    if (!isset($show['collections'])) {
        $groups = [];
        foreach ($show['media'] as $item) {
            $name = trim($item['category'] ?? '');
            if ($name === '') {
                continue;
            }
            $id = 'group-'.substr(hash('sha256', $name), 0, 16);
            $groups[$id] ??= ['id' => $id, 'title' => $name, 'description' => '', 'visible' => true,
                'cover' => '', 'icon' => '', 'items' => []];
            $groups[$id]['items'][] = $item['id'];
        }
        $show['collections'] = array_values($groups);
    }
    foreach ($show['media'] as $i => $item) {
        unset($show['media'][$i]['category']);
    }
    $show['home'] ??= ($show['slug'] === 'milan-2027' && $show['version'] === 1 && $show['collections']) ? 'collections' : 'media';
    // Keep example content limited to the original, unedited showroom.
    if ($show['slug'] === 'milan-2027' && $show['version'] === 1 && $show['company'] === 'Forma Studio' &&
        !isset($show['products']) && array_column($show['media'], 'id') === ['demo-0','demo-1','demo-2','demo-3','demo-4','demo-5']) {
        $show['games'] = ['puzzle' => true,'match' => true,'items' => ['demo-0','demo-2','demo-4','demo-5']];
        $show['products'] = [];
        foreach ([
            ['linea','Linea Armchair','Lounge seating','A sculpted lounge chair with a deep seat and a warm orange finish.',"Upholstery — Woven fabric\nBase — Solid wood",['demo-0','demo-1','demo-3']],
            ['halo','Halo Pendant','Lighting','A pendant that brings a soft pool of light to the table.',"Mount — Ceiling\nLight — Warm white",['demo-2','demo-3']],
            ['shell','Shell Chair','Dining seating','A compact chair with a curved back for dining and meeting spaces.',"Seat — Moulded shell\nBase — Four legs",['demo-4','demo-5']]
        ] as [$id,$title,$subtitle,$description,$specs,$items]) {
            $show['products'][] = compact('id', 'title', 'subtitle', 'description', 'specs', 'items') + ['visible' => true,'cover' => ''];
        }
    }
    // Offer the card game only in the bundled sample. Client shows opt in.
    if ($show['slug'] === 'milan-2027' && $show['company'] === 'Forma Studio' &&
        ($show['games']['items'] ?? []) === ['demo-0','demo-2','demo-4','demo-5'] && !isset($show['games']['sources'])) {
        $show['games']['twentyOne'] ??= true;
    }
    // Older editor and kiosk builds read .stations.length. Empty arrays keep them
    // compatible and discard obsolete device assignments without touching visibility.
    foreach (['collections','products'] as $key) {
        if (!is_array($show[$key] ?? null)) {
            continue;
        }
        foreach ($show[$key] as $index => $entry) {
            if (is_array($entry)) {
                $show[$key][$index]['stations'] = [];
            }
        }
    }
    return $show;
}
function checkBranding(array $s): void
{
    if (!array_key_exists('branding', $s)) {
        return;
    }
    $b = $s['branding'];
    $options = json_decode(file_get_contents(__DIR__.'/schema.json'), true)['branding'];
    if (!is_array($b) || !in_array($b['layout'] ?? null, array_keys($options['layouts']), true)) {
        fail('Choose a layout.');
    }
    $choices = array_keys($options['fonts']);
    $custom = $b['customFonts'] ?? [];
    if (!is_array($custom) || !array_is_list($custom)) {
        fail('Invalid font list.');
    }
    foreach ($custom as $font) {
        $id = $font['id'] ?? '';
        if (!is_string($id) || !preg_match('/^cf-[a-f0-9]{32}$/D', $id) || in_array($id, $choices, true) ||
            !is_string($font['name'] ?? null) || trim($font['name']) === '' ||
            !is_string($font['src'] ?? null) ||
            !preg_match('~^api\.php\?file=([a-f0-9]{32}\.(woff2?|ttf|otf))$~D', $font['src'], $parts) ||
            !is_file(BOOTH_DATA_DIR.'/'.$parts[1])) {
            fail('Invalid custom font.');
        }
        $choices[] = $id;
    }
    foreach (array_keys($options['typography']) as $role) {
        if (!in_array($b[$role] ?? null, $choices, true)) {
            fail('Choose a font.');
        }
    }
    foreach (['background', 'ink', 'button'] as $field) {
        if (!is_string($b[$field] ?? null) || !preg_match('/^#[a-f0-9]{6}$/iD', $b[$field])) {
            fail('Invalid brand color.');
        }
    }
    foreach (['logo', 'backgroundImage'] as $field) {
        $src = array_key_exists($field, $b) ? $b[$field] : ($field === 'logo' ? null : '');
        if (!is_string($src) || ($src !== '' &&
            (!preg_match('~^api\.php\?file=([a-f0-9]{32}\.(jpg|png|webp))$~D', $src, $match) ||
            !is_file(BOOTH_DATA_DIR.'/'.$match[1])))) {
            fail('Use an uploaded JPG, PNG or WebP image.');
        }
    }
    $source = $b['backgroundMediaId'] ?? '';
    $dim = $b['backgroundDim'] ?? 0;
    if (!is_int($dim) || $dim < 0 || $dim > 90) {
        fail('Choose a dimming level from 0 to 90%.');
    }
    if ($source !== '') {
        $photos = array_filter($s['media'], fn ($m) => $m['type'] === 'image');
        if (!empty($b['backgroundImage']) || !in_array($source, array_column($photos, 'id'), true)) {
            fail('Select one image from this media library.');
        }
    }
}
function artworkIndex(): array
{
    static $index = null;
    return $index ??= json_decode(file_get_contents(__DIR__.'/collection-index.json'), true, 512, JSON_THROW_ON_ERROR);
}
function artwork(array $keys): array
{
    $entries = [];
    if (!$keys) {
        return $entries;
    }
    $index = artworkIndex();
    $handle = fopen(__DIR__.'/collection-art.dat', 'rb');
    foreach (array_unique($keys) as $k) {
        if (!is_string($k) || !isset($index[$k])) {
            continue;
        }
        [$offset,$length] = $index[$k];
        fseek($handle, $offset);
        $entries[$k] = fread($handle, $length);
    }
    fclose($handle);
    return $entries;
}
function withArtwork(array $s): array
{
    // Only render artwork from the packaged, trusted SVG registry.
    unset($s['collectionArt']);
    $keys = array_filter(array_column($s['collections'], 'icon'));
    if ($keys) {
        $s['collectionArt'] = artwork($keys);
    }
    return $s;
}
// Walk parent links independently of the order in which the editor sent the rows.
function collectionPath(array $row, array $index): array
{
    $path = [];
    while (true) {
        $id = $row['id'];
        if (isset($path[$id])) {
            fail('A collection cannot contain itself.');
        }
        $path[$id] = $row;
        if (count($path) > BOOTH_MAX_COLLECTION_DEPTH) {
            fail('Collections can have up to '.BOOTH_MAX_COLLECTION_DEPTH.' levels.');
        }
        $parent = array_key_exists('parentId', $row) ? $row['parentId'] : '';
        if ($parent === '') {
            return $path;
        }
        if (!is_string($parent) || !isset($index[$parent])) {
            fail('Choose an existing parent collection.');
        }
        $row = $index[$parent];
    }
}
function checkCollections(array $s): void
{
    $media = array_column($s['media'], 'id');
    if (count(array_unique($media)) !== count($s['media']) ||
        !is_array($s['collections']) || !array_is_list($s['collections']) ||
        !in_array($s['home'], ['media','collections'], true)) {
        fail('Invalid collection settings.');
    }
    foreach ($media as $id) {
        if (!is_string($id) || !preg_match('/^[A-Za-z0-9_-]{1,80}$/D', $id)) {
            fail('Invalid media identifier.');
        }
    }
    $productIds = array_column($s['products'] ?? [], 'id');
    $ids = [];
    foreach ($s['collections'] as $c) {
        $id = $c['id'] ?? '';
        if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_-]{1,80}$/D', $id) || isset($ids[$id]) ||
            !is_string($c['title'] ?? null) || trim($c['title']) === '' ||
            !is_string($c['description'] ?? null) || !is_bool($c['visible'] ?? null) ||
            !is_array($c['items'] ?? null) || !array_is_list($c['items']) ||
            !is_string($c['icon'] ?? null) || ($c['icon'] !== '' && !isset(artworkIndex()[$c['icon']])) ||
            !is_string($c['cover'] ?? null) ||
            !preg_match('~^(api\.php\?file=[0-9a-f]{32}\.(jpg|png|webp))?$~D', $c['cover'])) {
            fail('Check the collection details.');
        }
        $ids[$id] = true;
        $members = $c['products'] ?? [];
        if (!is_array($members) || !array_is_list($members)) {
            fail('Check the collection products.');
        }
        foreach ($members as $member) {
            if (!is_string($member) || !in_array($member, $productIds, true)) {
                fail('Unknown product in collection.');
            }
        }
        foreach ($c['items'] as $ref) {
            if (!in_array($ref, $media, true)) {
                fail('One of the selected media items no longer exists.');
            }
        }
        if (count(array_unique($c['items'])) !== count($c['items'])) {
            fail('Repeated media item.');
        }
    }
    $index = array_column($s['collections'], null, 'id');
    foreach ($s['collections'] as $c) {
        collectionPath($c, $index);
    }
}
function checkAttract(array $s): void
{
    if (!array_key_exists('attract', $s)) {
        return;
    }
    $loop = $s['attract'];
    if (!is_array($loop) || !in_array($loop['mode'] ?? null, ['welcome', 'video'], true) ||
        !in_array($loop['tap'] ?? null, ['welcome', 'start'], true) ||
        !is_int($loop['seconds'] ?? null) || $loop['seconds'] < 5 || $loop['seconds'] > 86400 ||
        !is_string($loop['hint'] ?? null) || !is_string($loop['mediaId'] ?? null) ||
        !is_string($loop['src'] ?? null) || !is_string($loop['filename'] ?? null)) {
        fail('Check the idle screen settings.');
    }
    if (array_key_exists('promptAfter', $loop) &&
        (!is_int($loop['promptAfter']) || $loop['promptAfter'] < 0 || $loop['promptAfter'] >= $loop['seconds'])) {
        fail('Choose a prompt time before the inactivity timeout.');
    }
    if ($loop['src'] !== '' &&
        (!preg_match('~^api\.php\?file=([a-f0-9]{32}\.(mp4|webm))$~D', $loop['src'], $match) ||
        !is_file(BOOTH_DATA_DIR.'/'.$match[1]))) {
        fail('Use an uploaded MP4 or WebM video.');
    }
    if ($loop['mediaId'] !== '') {
        $media = array_column($s['media'], null, 'id');
        if (($media[$loop['mediaId']]['type'] ?? '') !== 'video') {
            fail('Choose a video from the library.');
        }
    } elseif ($loop['mode'] === 'video' && !$loop['src']) {
        fail('Choose an attract video first.');
    }
}
function checkProducts(array $s): void
{
    $list = $s['products'] ?? [];
    if (!is_array($list) || !array_is_list($list) || !in_array($s['firstTab'] ?? 'media', ['products','media'], true)) {
        fail('Check the product settings.');
    }
    $ids = [];
    $media = array_column($s['media'], 'id');
    foreach ($list as $p) {
        $id = $p['id'] ?? '';
        if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_-]{1,80}$/D', $id) || isset($ids[$id]) ||
            !is_bool($p['visible'] ?? null) ||
            !is_string($p['title'] ?? null) || trim($p['title']) === '' ||
            !is_string($p['subtitle'] ?? null) || !is_string($p['specs'] ?? null) ||
            !is_string($p['description'] ?? null) || !is_string($p['cover'] ?? null) ||
            !is_array($p['items'] ?? null) || !array_is_list($p['items'])) {
            fail('Check the product details.');
        }
        if ($p['cover'] !== '' &&
            (!preg_match('~^api\.php\?file=([a-f0-9]{32}\.(jpg|png|webp))$~D', $p['cover'], $match) ||
            !is_file(BOOTH_DATA_DIR.'/'.$match[1]))) {
            fail('Choose a valid product image.');
        }
        $ids[$id] = true;
        foreach ($p['items'] as $ref) {
            if (!in_array($ref, $media, true)) {
                fail('A linked material no longer exists.');
            }
        }
    }
}
function checkBusinessCard(array &$data): void
{
    $enabled = !empty($data['modules']['businesscard']);
    if (!$enabled && !isset($data['businessCard'])) {
        return;
    }
    $input = $data['businessCard'] ?? null;
    if (!is_array($input) || !is_bool($input['requireEmail'] ?? null)) {
        fail('Check the business card settings.');
    }
    $card = ['requireEmail' => $input['requireEmail']];
    foreach (['person'=>95,'jobTitle'=>95,'email'=>180,'phone'=>45,'website'=>250,'address'=>160] as $field => $limit) {
        $v = $input[$field] ?? '';
        if (!is_string($v) || preg_match('/[\x00-\x1f\x7f]/', $v) || !preg_match('/^.{0,'.$limit.'}$/uD', $v)) {
            fail('Check the business card fields.');
        }
        $card[$field] = trim($v);
    }
    if ($enabled && !$card['email'] && !$card['phone']) {
        fail('Enter a work email or phone number for the business card.');
    }
    if ($card['email'] !== '' && !filter_var($card['email'], FILTER_VALIDATE_EMAIL)) {
        fail('Check the work email.');
    }
    if ($card['phone'] !== '' && !preg_match('/[0-9]/', $card['phone'])) {
        fail('Check the work phone.');
    }
    $url = $card['website'];
    if ($url !== '' && (!preg_match('~^https?://~i', $url) || !filter_var($url, FILTER_VALIDATE_URL) || parse_url($url, PHP_URL_USER) !== null)) {
        fail('Enter a valid website beginning with https:// or http://.');
    }
    if (strlen(implode('', $card)) > 950) {
        fail('Shorten the business card to keep the QR code readable.');
    }
    $data['businessCard'] = $card;
}
function publicCatalog(array $s, bool $forDisplay = true): array
{
    if (($s['games']['enabled'] ?? true) === false) {
        unset($s['games']);
    }
    if (empty($s['modules']['checkin'])) {
        unset($s['checkin']);
    }
    if (empty($s['modules']['badge'])) {
        unset($s['prefix']);
    }
    if (empty($s['survey']['enabled'])) {
        unset($s['survey']);
    }
    unset($s['showCode'],$s['importQueue'],$s['mailEnabled'],$s['savedBadges'],$s['badgeStations']);
    unset($s['phoneReady']);
    $s['phoneEntry'] = phoneAvailable($s);
    if (!activeBadge($s)) {
        unset($s['badgeProfile']);
    }
    if ($forDisplay && ($s['survey']['placement'] ?? '') === 'only') {
        // A dedicated survey display downloads only its branding and questions.
        $s['collections'] = $s['media'] = $s['products'] = [];
        unset($s['games'],$s['collectionArt'],$s['branding']['backgroundImage'],$s['branding']['backgroundMediaId']);
        $s['modules'] = ['basket' => false,'checkin' => false,'badge' => false,'analytics' => false];
        $s['attract'] = ['mode' => 'welcome','mediaId' => '','seconds' => $s['attract']['seconds'] ?? 120]
            + array_intersect_key($s['attract'] ?? [], ['promptAfter' => true]);
    }
    if (empty($s['modules']['businesscard'])) {
        unset($s['businessCard']);
    }
    $s['delivery'] = ['mode' => (($s['delivery']['mode'] ?? 'staff') === 'auto' && mailEnabled()) ? 'auto' : 'staff'];
    foreach ($s['media'] as &$file) {
        unset($file['filename']);
    }
    unset($file);
    $assigned = $allowed = $groups = $assignedProducts = $allowedProducts = [];
    $productIds = array_column(array_filter($s['products'] ?? [], fn ($p) => !empty($p['visible'])), 'id');
    $visible = array_values(array_filter($s['media'], fn ($m) => !empty($m['visible'])));
    $itemIds = array_column($visible, 'id');
    $index = array_column($s['collections'], null, 'id');
    $included = [];
    foreach ($s['collections'] as $c) {
        foreach ($c['items'] as $id) {
            $assigned[$id] = true;
        }
        foreach ($c['products'] ?? [] as $id) {
            $assignedProducts[$id] = true;
        }
        $path = collectionPath($c, $index);
        if (in_array(false, array_column($path, 'visible'), true)) {
            continue;
        }
        $c['items'] = array_values(array_intersect($c['items'], $itemIds));
        $c['products'] = array_values(array_intersect($c['products'] ?? [], $productIds));
        foreach ($c['products'] as $id) {
            $allowedProducts[$id] = true;
        }
        if (!$c['items'] && !$c['products']) {
            continue;
        }
        foreach ($c['items'] as $id) {
            $allowed[$id] = true;
        }
        // Preserve empty parents as navigation steps. Never copy a child's memberships.
        $groups[$c['id']] = $c;
        $included += $path;
    }
    $visibleGroups = [];
    foreach ($s['collections'] as $c) {
        $id = $c['id'];
        if (isset($included[$id])) {
            $visibleGroups[] = $groups[$id] ?? array_replace($c, ['items' => [], 'products' => []]);
        }
    }
    $s['collections'] = $visibleGroups;
    if (isset($s['branding']['customFonts'])) {
        $b = $s['branding'];
        $selected = [$b['headingFont'], $b['subtitleFont'], $b['bodyFont']];
        $s['branding']['customFonts'] = array_values(array_filter($b['customFonts'], fn ($font) => in_array($font['id'], $selected, true)));
    }
    $s['media'] = array_values(array_filter($visible, fn ($m) =>
        isset($allowed[$m['id']]) || ($s['home'] === 'media' && !isset($assigned[$m['id']]))));
    $mediaIds = array_column($s['media'], 'id');
    if (isset($s['branding']['backgroundMediaId']) && !in_array($s['branding']['backgroundMediaId'], $mediaIds, true)) {
        $s['branding']['backgroundMediaId'] = '';
    }
    if (isset($s['games'])) {
        // Legacy clients expect an items array even when new shows use separate pools.
        $s['games']['items'] = array_values(array_intersect($s['games']['items'] ?? [], $mediaIds));
        foreach ($s['games']['sources'] ?? [] as $name => $source) {
            $s['games']['sources'][$name]['items'] = $source['mode'] === 'choose'
                ? array_values(array_intersect($source['items'], $mediaIds)) : [];
        }
    }
    $products = [];
    foreach ($s['products'] ?? [] as $p) {
        if ($p['visible'] && (!isset($assignedProducts[$p['id']]) || isset($allowedProducts[$p['id']]))) {
            unset($p['importKey'],$p['url']);
            $p['items'] = array_values(array_intersect($p['items'], $mediaIds));
            $products[] = $p;
        }
    }
    $s['products'] = $products;
    if (isset($s['attract'])) {
        $loop = &$s['attract'];
        if ($loop['mode'] !== 'video' || $loop['mediaId'] !== '') {
            $loop['src'] = $loop['filename'] = '';
        }
        if ($loop['mediaId'] !== '' && !in_array($loop['mediaId'], array_column($s['media'], 'id'), true)) {
            $loop['mode'] = 'welcome';
            $loop['mediaId'] = '';
        }
        unset($loop);
    }
    return withArtwork($s);
}
function loadShow($slug)
{
    $s = run('SELECT body FROM shows WHERE slug=?', [$slug])->fetchColumn();
    if (!$s) {
        fail('Show not found', 404);
    }return withCollections(json_decode($s, true));
}
if (!run('SELECT count(*) FROM shows')->fetchColumn()) {
    $items = [];
    foreach ([['16.jpg','Linea Armchair','Seating',''],['studio.mp4','Inside Forma Studio','Brand film','7.jpg'],['3.jpg','Halo Pendant','Lighting',''],['2.jpg','Lounge Collection','Lookbook',''],['10.jpg','Shell Chair','Seating',''],['23.jpg','Quiet Spaces','Interiors','']] as $i => [$file,$title,$category,$cover]) {
        if ($i === 3) {
            $file = 'lounge.pdf';
            $cover = '2.jpg';
        }
        $items[] = ['id' => 'demo-'.$i,'title' => $title,'category' => $category,'description' => '','src' => 'assets/'.$file,'cover' => $cover ? 'assets/'.$cover : '','type' => $i === 1 ? 'video' : ($i === 3 ? 'pdf' : 'image'),'bytes' => filesize(__DIR__.'/assets/'.$file),'visible' => true];
    }
    $demo = ['slug' => 'milan-2027','title' => 'Milan Design Week 2027','company' => 'Forma Studio','booth' => 'A-24','accent' => '#ef5527','headline' => 'Explore the collection','modules' => ['checkin' => true,'badge' => false,'basket' => true,'analytics' => true],'prefix' => '','media' => $items,'version' => 1];
    run('INSERT OR IGNORE INTO shows VALUES (?,?)', [$demo['slug'],json_encode($demo)]);
}
$db->exec('CREATE TABLE IF NOT EXISTS devices (slug TEXT NOT NULL, uuid TEXT NOT NULL, number INTEGER NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(slug,uuid), UNIQUE(slug,number))');
$db->exec('CREATE TABLE IF NOT EXISTS show_codes (slug TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE)');
$db->exec('CREATE TABLE IF NOT EXISTS display_status (
    slug TEXT NOT NULL, uuid TEXT NOT NULL, seen INTEGER, version INTEGER, content TEXT, leads INTEGER, analytics INTEGER,
    data_error INTEGER, drained INTEGER, last_lead INTEGER, last_analytics INTEGER, PRIMARY KEY(slug,uuid))');
function editorShow(array $s): array
{
    // Keep pairing independent of edits and catalog versions.
    for ($i = 0; $i < 20; $i++) {
        $code = run('SELECT code FROM show_codes WHERE slug=?', [$s['slug']])->fetchColumn();
        if ($code !== false) {
            $s['showCode'] = $code;
            $s['mailEnabled'] = mailEnabled();
            $s['phoneReady'] = phoneBase() !== '';
            $s['savedBadges'] = run('SELECT provider FROM badge_keys WHERE slug=?', [$s['slug']])->fetchAll(PDO::FETCH_COLUMN);
            $s['badgeStations'] = badgeStations($s['slug'], in_array('maritz', $s['savedBadges'], true));
            return withArtwork($s);
        }
        run('INSERT OR IGNORE INTO show_codes (slug,code) VALUES (?,?)', [$s['slug'],strtoupper(bin2hex(random_bytes(3)))]);
    }
    fail('Could not allocate a show code.', 503);
}
require __DIR__.'/display-access.php';
require __DIR__.'/delivery.php';
require __DIR__.'/phone-service.php';
require __DIR__.'/badge-service.php';
require __DIR__.'/survey.php';
if ($action === 'ping' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    reply(['visitorOnly' => $pinned !== '']);
}
if (isset($_GET['file']) && $public) {
    $owner = $_SERVER['HTTP_X_SHOW'] ?? '';
    authorizedDisplay($owner);
    $visible = publicCatalog(loadShow($owner));
    $files = [];
    array_walk_recursive($visible, function ($v, $key) use (&$files) {
        if (in_array($key, ['src','cover','logo','backgroundImage'], true) && is_string($v)) {
            $files[] = $v;
        }
    });
    if (!is_string($_GET['file']) || !in_array('api.php?file='.$_GET['file'], $files, true)) {
        fail('Media unavailable.', 404);
    }
}
if (isset($_GET['file'])) {
    $types += ['font/woff2' => 'woff2', 'font/woff' => 'woff', 'font/otf' => 'otf', 'font/ttf' => 'ttf'];
    $name = $_GET['file'];
    $path = "$dir/$name";
    if (!preg_match('/^[a-f0-9]{32}\.(jpg|png|webp|mp4|webm|pdf|woff2?|otf|ttf)$/D', $name, $mat) || !is_file($path)) {
        fail('Media unavailable', 404);
    }
    header('Content-Type: '.array_search($mat[1], $types, true));
    header('Cache-Control: private, max-age=86400');
    header('Accept-Ranges: bytes');
    $len = filesize($path);
    $a = 0;
    $b = $len - 1;
    if (preg_match('/^bytes=(\d+)-(\d*)$/', $_SERVER['HTTP_RANGE'] ?? '', $m)) {
        $a = (int)$m[1];
        if ($m[2] !== '') {
            $b = min($b, (int)$m[2]);
        }
        if ($a > $b) {
            fail('Invalid range', 416);
        }
        http_response_code(206);
        header("Content-Range: bytes $a-$b/$len");
    }
    header('Content-Length: '.($b - $a + 1));
    $h = fopen($path, 'rb');
    fseek($h, $a);
    for ($n = $b - $a + 1;$n > 0 && !feof($h);$n -= strlen($piece)) {
        $piece = fread($h, min(65536, $n));
        echo $piece;
    }exit;
}
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if ($action === 'artwork') {
        reply(artwork(array_slice(explode(',', (string)($_GET['ids'] ?? '')), 0, 48)));
    }
    if ($action === 'survey-results') {
        surveyResults($_GET['show'] ?? '');
    }
    if ($action === 'display-status') {
        $s = loadShow($_GET['show'] ?? '');
        $rows = run('SELECT d.number,a.state,a.challenge,a.requested,s.seen,s.version,s.content,s.leads,s.analytics,s.data_error,s.drained,s.last_lead,s.last_analytics,COALESCE(q.pending,0) AS surveys,q.received AS last_survey
            FROM devices d LEFT JOIN display_access a ON d.slug=a.slug AND d.uuid=a.uuid LEFT JOIN display_status s ON d.slug=s.slug AND d.uuid=s.uuid
            LEFT JOIN survey_status q ON q.slug=d.slug AND q.uuid=d.uuid
            WHERE d.slug=? ORDER BY d.number', [$s['slug']])->fetchAll(PDO::FETCH_ASSOC);
        reply(['serverTime' => time(),'version' => $s['version'],'devices' => $rows]);
    }
    if ($action === 'devices') {
        reply(run('SELECT number,created FROM devices WHERE slug=? ORDER BY number', [$_GET['show'] ?? ''])->fetchAll(PDO::FETCH_ASSOC));
    }
    if ($action === 'kiosk') {
        authorizedDisplay($_GET['show'] ?? '');
        $s = loadShow($_GET['show'] ?? '');
        if (isset($_GET['version']) && (string)$s['version'] === $_GET['version']) {
            reply(['unchanged' => true,'version' => $s['version']]);
        }
        reply(publicCatalog($s));
    }
    if ($action === 'visits') {
        reply(editorVisits($_GET['show'] ?? ''));
    }
    reply(array_map(fn ($b) => editorShow(withCollections(json_decode($b, true))), run('SELECT body FROM shows ORDER BY rowid')->fetchAll(PDO::FETCH_COLUMN)));
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || (($_SERVER['HTTP_X_STUDIO'] ?? '') !== '1' && !($public && ($_SERVER['HTTP_X_BOOTH'] ?? '') === '1'))) {
    fail('Unsupported request', 403);
}
if ($action === 'font') {
    $f = $_FILES['font'] ?? null;
    if (!$f || $f['error'] || $f['size'] < 32 || $f['size'] > 5 * 1024 * 1024) {
        fail('Choose a font up to 5 MB.');
    }
    $header = file_get_contents($f['tmp_name'], false, null, 0, 12);
    $ext = match (substr($header, 0, 4)) {
        'wOF2' => 'woff2',
        'wOFF' => 'woff',
        'OTTO' => 'otf',
        "\x00\x01\x00\x00" => 'ttf',
        default => '',
    };
    if (!$ext || $ext !== strtolower(pathinfo($f['name'], PATHINFO_EXTENSION))) {
        fail('Choose a valid WOFF2, WOFF, TTF or OTF font.');
    }
    if (str_starts_with($ext, 'woff')) {
        if (unpack('N', substr($header, 8, 4))[1] !== $f['size']) {
            fail('Invalid web font length.');
        }
    } else {
        $tables = unpack('n', substr($header, 4, 2))[1];
        if (!$tables || $tables * 16 + 12 > $f['size']) {
            fail('Invalid font directory.');
        }
    }
    $name = bin2hex(random_bytes(16)).'.'.$ext;
    if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) {
        fail('Could not store the font.');
    }
    reply(['src' => 'api.php?file='.$name]);
}
if ($action === 'upload') {
    $f = $_FILES['media'] ?? null;
    if (!$f || $f['error'] || !$f['size'] || $f['size'] > 100 * 1024 * 1024) {
        fail('Please choose a file under 100 MB.');
    }
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
    if (!isset($types[$mime])) {
        fail('Use a JPG, PNG, WebP, MP4, WebM or PDF file.');
    }
    $name = bin2hex(random_bytes(16)).'.'.$types[$mime];
    if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) {
        fail('Could not store file.');
    }
    reply(['id' => substr($name, 0, 32),'src' => 'api.php?file='.$name,'bytes' => $f['size'],'type' => $mime === 'application/pdf' ? 'pdf' : explode('/', $mime)[0],'cover' => '']);
}
$data = json_decode(file_get_contents('php://input'), true);
if (in_array($action, ['phone-claim','phone-submit','phone-open','phone-poll','phone-cancel'], true)) {
    if (!is_array($data)) {
        fail('Invalid request.');
    }
    if ($action === 'phone-claim' || $action === 'phone-submit') {
        $data['step'] = $action === 'phone-claim' ? 'claim' : 'submit';
        phoneClient($data);
    }
}
if ($action === 'pair' || ($action === 'register' && !empty($data['code']))) {
    $code = $data['code'] ?? '';
    if (!is_string($code) || !preg_match('/^[0-9a-f]{6}$/iD', $code)) {
        fail('Enter a six-character show code.');
    }
    $code = strtoupper($code);
    $db->exec('CREATE TABLE IF NOT EXISTS pairing_attempts (client TEXT PRIMARY KEY, minute INTEGER, attempts INTEGER)');
    $minute = intdiv(time(), 60);
    $client = hash('sha256', $_SERVER['REMOTE_ADDR']);
    run('DELETE FROM pairing_attempts WHERE minute<?', [$minute]);
    if ((int) run('SELECT attempts FROM pairing_attempts WHERE client=?', [$client])->fetchColumn() >= 10) {
        fail('Too many attempts. Try again in one minute.', 429);
    }
    $target = run('SELECT slug FROM show_codes WHERE code=?', [$code])->fetchColumn();
    if ($target === false || ($pinned !== '' && $target !== $pinned)) {
        run('INSERT INTO pairing_attempts VALUES (?,?,1) ON CONFLICT(client) DO UPDATE SET attempts=attempts+1', [$client,$minute]);
        fail('Code not found. Check the code in Show settings.', 404);
    }
    if ($action === 'pair') {
        reply(['slug' => $target]);
    }
    if (($data['slug'] ?? '') !== $target) {
        fail('Invalid request.', 403);
    }
}
$slug = $data['slug'] ?? '';
if ($pinned !== '' && $slug !== $pinned) {
    fail('Visitor access only.', 403);
}
if (!preg_match('/^[a-z0-9-]{1,64}$/D', $slug)) {
    fail('Choose a valid show name.');
}
if ($action === 'register') {
    registerDisplay($data, $slug);
}
if (in_array($action, ['phone-open','phone-poll','phone-cancel'], true)) {
    phoneDisplay($data, $action);
}
if (in_array($action, ['badge-save','badge-test','badge-retry'], true)) {
    badgeAdmin($data, $action, $slug);
}
if ($action === 'delivery') {
    manageDelivery($data);
}
if ($action === 'access') {
    setDisplayAccess($data, $slug);
}
if (in_array($action, ['visit','status'], true)) {
    authorizedDisplay($slug, $data['device'] ?? '');
}
if ($action === 'save') {
    unset($data['phoneReady']);
    if (isset($data['phoneEntry']) && !is_bool($data['phoneEntry'])) {
        fail('Check phone entry settings.');
    }
    unset($data['showCode'],$data['collectionArt'],$data['mailEnabled'],$data['savedBadges'],$data['badgeStations'],$data['badgeProfile'],$data['keys']);
    if (!is_array($data['modules'] ?? null)) {
        fail('Check the module settings.');
    }
    foreach (['checkin','badge','basket','analytics','businesscard'] as $module) {
        if (!is_bool($data['modules'][$module] ?? false)) {
            fail('Check the module settings.');
        }
    }
    if (isset($data['checkin'])) {
        $entry = $data['checkin'];
        if (!is_array($entry) || !is_string($entry['heading'] ?? null) || strlen($entry['heading']) > 380 || !is_bool($entry['askName'] ?? null)) {
            fail('Check the visitor check-in settings.');
        }
        $data['checkin'] = ['heading' => trim($entry['heading']),'askName' => $entry['askName']];
    }
    checkBusinessCard($data);
    checkDelivery($data);
    prepareSurvey($data);
    if (!trim($data['title'] ?? '') || !trim($data['company'] ?? '') || !is_array($data['media'] ?? null) || !preg_match('/^#[a-f0-9]{6}$/i', $data['accent'] ?? '')) {
        fail('Please enter show details.');
    }
    foreach ($data['media'] as $m) {
        if (!preg_match('~^(assets/[a-z0-9.-]+|api\.php\?file=[0-9a-f]{32}\.[a-z0-9]+)$~D', $m['src']) || !preg_match('~^(assets/[a-z0-9.-]+)?$~D', $m['cover'] ?? '') || !trim($m['title'])) {
            fail('Invalid media item.');
        }
    }
    $version = (int)($data['version'] ?? 0);
    $data['version'] = $version + 1;
    if ($version && !isset($data['collections'])) {
        fail('Reload the editor to use collections.', 409);
    }
    $data = withCollections($data);
    checkCollections($data);
    checkBranding($data);
    checkAttract($data);
    checkProducts($data);
    if (isset($data['games'])) {
        $games = $data['games'];
        $images = array_column(array_filter($data['media'], fn ($m) => $m['type'] === 'image'), 'id');
        if (!is_array($games) || !is_bool($games['enabled'] ?? true) || !in_array($games['pairs'] ?? 12, [8,10,12,15,18], true) ||
            !is_bool($games['puzzle'] ?? null) || !is_bool($games['match'] ?? null) ||
            !is_bool($games['twentyOne'] ?? false)) {
            fail('Check the game settings.');
        }
        $pools = [];
        if (array_key_exists('items', $games)) {
            $pools[] = $games['items'];
        }
        if (array_key_exists('sources', $games)) {
            $sources = $games['sources'];
            if (!is_array($sources) || count($sources) !== 3) {
                fail('Choose a source for each game.');
            }
            foreach (['puzzle','match','twentyOne'] as $game) {
                $source = $sources[$game] ?? null;
                if (!is_array($source) || !in_array($source['mode'] ?? null, ['random','choose'], true)) {
                    fail('Choose a valid image source.');
                }
                $pools[] = $source['items'] ?? null;
            }
        }
        if (!$pools) {
            fail('Choose game images.');
        }
        foreach ($pools as $pool) {
            if (!is_array($pool) || !array_is_list($pool) || count($pool) > count($images)) {
                fail('Check the game images.');
            }
            foreach ($pool as $id) {
                if (!in_array($id, $images, true)) {
                    fail('Choose images from this library.');
                }
            }
        }
    }
    $db->exec('BEGIN IMMEDIATE');
    $cur = run('SELECT body FROM shows WHERE slug=?', [$slug])->fetchColumn();
    if (($cur ? json_decode($cur, true)['version'] : 0) !== $version) {
        $db->exec('ROLLBACK');
        fail('This show changed in another window. Reload before editing.', 409);
    }
    $original = $cur ? json_decode($cur, true) : [];
    if (isset($original['badgeProfile'])) {
        $data['badgeProfile'] = $original['badgeProfile'];
    }
    rememberSurvey($data);
    run('INSERT OR REPLACE INTO shows VALUES (?,?)', [$slug,json_encode($data)]);
    $db->exec('COMMIT');
    reply(editorShow($data));
}
if ($action === 'status') {
    $uuid = $data['device'] ?? '';
    if (!is_string($uuid) || !run('SELECT number FROM devices WHERE slug=? AND uuid=?', [$slug,$uuid])->fetchColumn()) {
        fail('Display not registered.', 403);
    }
    $version = $data['version'] ?? null;
    $content = $data['content'] ?? null;
    $leads = $data['leads'] ?? null;
    $analytics = $data['analytics'] ?? null;
    $error = !empty($data['dataError']);
    if (!is_int($version) || $version < 0 || !is_int($leads) || $leads < 0 || !is_int($analytics) || $analytics < 0 ||
        !in_array($content, ['ready','downloading','waiting','failed'], true)) {
        fail('Invalid status report.');
    }
    $now = time();
    $surveys = $data['surveys'] ?? 0;
    if (!is_int($surveys) || $surveys < 0) {
        fail('Invalid status report.');
    }
    $drained = (!$error && !$leads && !$analytics && !$surveys) ? $now : null;
    run('INSERT INTO survey_status(slug,uuid,pending) VALUES (?,?,?) ON CONFLICT(slug,uuid) DO UPDATE SET pending=excluded.pending', [$slug,$uuid,$surveys]);
    run(
        'INSERT INTO display_status(slug,uuid,seen,version,content,leads,analytics,data_error,drained) VALUES (?,?,?,?,?,?,?,?,?)
        ON CONFLICT(slug,uuid) DO UPDATE SET seen=excluded.seen,version=excluded.version,content=excluded.content,
        leads=excluded.leads,analytics=excluded.analytics,data_error=excluded.data_error,drained=COALESCE(excluded.drained,display_status.drained)',
        [$slug,$uuid,$now,$version,$content,$leads,$analytics,(int)$error,$drained]
    );
    reply(['serverTime' => $now,'version' => loadShow($slug)['version']]);
}
if ($action === 'visit') {
    $s = loadShow($slug);
    $number = run('SELECT number FROM devices WHERE slug=? AND uuid=?', [$slug,$data['device'] ?? ''])->fetchColumn();
    if (!$number) {
        fail('Device not registered for this booth.', 403);
    }
    if (($data['kind'] ?? '') === 'survey') {
        receiveSurvey($slug, (int)$number, $data);
    }
    unset($data['delivery']);
    $data['station'] = (int)$number;
    $uuid = $data['device'];
    unset($data['device']);
    if (!in_array($data['kind'] ?? '', ['analytics','contact'], true)) {
        fail('Unknown visit type');
    }
    if ($data['kind'] === 'analytics') {
        $data['name'] = $data['email'] = $data['badge'] = '';
        $data['requested'] = [];
        $data['consent'] = false;
    }
    if (!preg_match('/^[a-f0-9-]{36}$/D', $data['id'] ?? '') || !is_array($data['views'] ?? null) || !is_array($data['requested'] ?? null)) {
        fail('Invalid visit.');
    }
    if (!empty($data['email']) && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        fail('Check the email address.');
    }
    if (($data['consent'] ?? false) !== true && (!empty($data['email']) || ($data['badge'] ?? '') !== '' || !empty($data['name']))) {
        fail('Please confirm consent.');
    }
    if (empty($data['tracking'])) {
        $data['views'] = [];
        $data['productViews'] = [];
    }
    $ts = (int)$data['ts'];
    $prior = run('SELECT slug,body FROM visits WHERE id=?', [$data['id']])->fetch(PDO::FETCH_ASSOC);
    $old = [];
    if ($prior) {
        $old = json_decode($prior['body'], true);
        if ($prior['slug'] !== $slug || ($old['station'] ?? null) !== (int)$number || ($old['kind'] ?? '') !== $data['kind']) {
            fail('Invalid visit.', 409);
        }
    }
    // The kiosk only receives an opaque receipt. Keep phone-entered identity on the server.
    if (isset($data['phoneRef']) || isset($old['phoneRef'])) {
        if (empty($old['phoneRef']) || !is_string($data['phoneRef'] ?? null) ||
            !hash_equals($old['phoneRef'], $data['phoneRef']) || ($data['consent'] ?? false) !== true) {
            fail('Invalid phone receipt.', 403);
        }
        $data['name'] = $old['name'];
        $data['email'] = $old['email'];
        $data['badge'] = '';
        if (!empty($old['requested'])) {
            $data['requested'] = $old['requested'];
            $data['mailMode'] = $old['mailMode'];
        }
    }
    prepareBadgeVisit($s, $data);
    run('INSERT INTO visits VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,ts=excluded.ts WHERE excluded.ts>visits.ts AND excluded.slug=visits.slug', [$data['id'],$slug,json_encode($data),$ts]);
    if (!empty($data['badgeRef']) && run("SELECT 1 FROM visits WHERE id=? AND slug=? AND json_extract(body,'$.badgeRef')=?", [$data['id'],$slug,$data['badgeRef']])->fetchColumn()) {
        doBadgeMatch($s, $data['badgeRef']);
    }
    if ($data['kind'] === 'contact' && !empty($data['requested'])) {
        $stored = json_decode(run('SELECT body FROM visits WHERE id=? AND slug=?', [$data['id'],$slug])->fetchColumn(), true);
        if ($stored) {
            requestDelivery($s, $stored);
        }
    }
    $field = $data['kind'] === 'contact' ? 'last_lead' : 'last_analytics';
    run("INSERT INTO display_status(slug,uuid,$field) VALUES (?,?,?) ON CONFLICT(slug,uuid) DO UPDATE SET $field=excluded.$field", [$slug,$uuid,time()]);
    reply(['ok' => true]);
}
fail('Unknown operation');
