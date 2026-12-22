<?php

declare(strict_types=1);

// Website and authenticated editor only. No device operations are dispatched here.
define('BOOTH_STUDIO_API', true);
require __DIR__.'/api-bootstrap.php';
if ($visitorHost || isset($_SERVER['HTTP_X_BOOTH']) || isset($_SERVER['HTTP_X_DISPLAY_KEY'])) {
    fail('Use the display service.', 403);
}
$db = boothDatabase();
require __DIR__.'/show-service.php';
require_once __DIR__.'/accounts.php';
$account = studioAccount($db, $action, (bool)$local);
$companyId = $account['companyId'];
if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['show'])) {
    requireOwnedShow($_GET['show'], $companyId);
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
            !preg_match('~^api\.php\?file=([a-f0-9]{32}\.(woff2?|ttf|otf))$~D', $font['src'])) {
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
            !preg_match('~^api\.php\?file=[a-f0-9]{32}\.(jpg|png|webp)$~D', $src))) {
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
            !is_string($c['description'] ?? null) || !is_bool($c['visible'] ?? null) || !is_bool($c['moduleOnly'] ?? false) ||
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
    if (!is_array($loop) || !in_array($loop['mode'] ?? null, ['welcome', 'video', 'leaderboard'], true) ||
        !in_array($loop['tap'] ?? null, ['welcome', 'start'], true) ||
        !is_int($loop['seconds'] ?? null) || $loop['seconds'] < 5 || $loop['seconds'] > 86400 ||
        !is_string($loop['hint'] ?? null) || !is_string($loop['mediaId'] ?? null) ||
        !is_string($loop['src'] ?? null) || !is_string($loop['filename'] ?? null)) {
        fail('Check the idle screen settings.');
    }
    if (array_key_exists('sound', $loop) && !is_bool($loop['sound'])) {
        fail('Choose whether to play sound on the attract loop.');
    }
    if (array_key_exists('promptAfter', $loop) &&
        (!is_int($loop['promptAfter']) || $loop['promptAfter'] < 0 || $loop['promptAfter'] >= $loop['seconds'])) {
        fail('Choose a prompt time before the inactivity timeout.');
    }
    if ($loop['src'] !== '' &&
        !preg_match('~^api\.php\?file=[a-f0-9]{32}\.(mp4|webm)$~D', $loop['src'])) {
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
            !preg_match('~^api\.php\?file=[a-f0-9]{32}\.(jpg|png|webp)$~D', $p['cover'])) {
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

function editorShow(array $s): array
{
    prepareLegacyPublication($s);
    $s['showId'] = showUuid($s['slug']);
    unset($s['contactFormHistory']);
    // Keep pairing independent of edits and catalog versions.
    for ($i = 0; $i < 20; $i++) {
        $code = run('SELECT code FROM show_codes WHERE slug=?', [$s['slug']])->fetchColumn();
        if ($code !== false) {
            $s['showCode'] = $code;
            $s['mailEnabled'] = mailEnabled();
            $s['phoneReady'] = phoneBase() !== '';
            $s['availableKits'] = array_keys(array_filter(badgeProfiles(),
                static fn($p,$id)=>!empty($p['kit']) && BadgeKit::read($id), ARRAY_FILTER_USE_BOTH));
            $s['savedBadges'] = run('SELECT provider FROM badge_keys WHERE slug=?', [$s['slug']])->fetchAll(PDO::FETCH_COLUMN);
            $s['badgeStations'] = badgeStations($s['slug'], in_array('maritz', $s['savedBadges'], true));
            return withArtwork($s);
        }
        run('INSERT IGNORE INTO show_codes (slug,code) VALUES (?,?)', [$s['slug'],strtoupper(bin2hex(random_bytes(3)))]);
    }
    fail('Could not allocate a show code.', 503);
}

if (isset($_GET['file'])) {
    $name = $_GET['file'];
    $file = is_string($name) ? ownedEditorMedia($name,$companyId) : null;
    if (!$file) fail('Media unavailable.',404);
    serveUpload($name,false,dirname($file));
}
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if ($action === 'dashboard') {
        reply(workspaceStats($companyId));
    }
    if ($action === 'artwork') {
        reply(artwork(array_slice(explode(',', (string)($_GET['ids'] ?? '')), 0, 48)));
    }
    if ($action === 'prizes' && isset($_GET['show'])) listPrizes($_GET['show']);
    if ($action === 'survey-results') {
        reply(surveyReport($_GET['show'] ?? ''));
    }
    if ($action === 'display-status') {
        $s = loadShow($_GET['show'] ?? '');
        $summary = ['showCode'=>run('SELECT code FROM show_codes WHERE slug=?',[$s['slug']])->fetchColumn(),
            'slots'=>displaySlots($s['slug'])];
        if (!empty($_GET['compact'])) reply($summary);
        $rows = run('SELECT d.uuid,d.number,a.state,a.challenge,a.requested,s.seen,s.version,s.content,s.leads,s.analytics,s.data_error,s.drained,s.last_lead,s.last_analytics,0 AS surveys,NULL AS last_survey,COALESCE(p.pending,0) AS prizes,p.received AS last_prize
            FROM devices d LEFT JOIN display_access a ON d.slug=a.slug AND d.uuid=a.uuid LEFT JOIN display_status s ON d.slug=s.slug AND d.uuid=s.uuid
            LEFT JOIN prize_status p ON p.slug=d.slug AND p.uuid=d.uuid
            WHERE d.slug=? AND a.state IN (\'approved\',\'blocked\',\'disconnected\') ORDER BY d.number', [$s['slug']])->fetchAll(PDO::FETCH_ASSOC);
        $rows = array_map(fn($row) => displayReport($s['slug'],$row),$rows);
        reply($summary + ['serverTime' => time(),'version' => $s['version'],'devices' => $rows]);
    }
    if ($action === 'devices') {
        reply(run('SELECT number,created FROM devices WHERE slug=? ORDER BY number', [$_GET['show'] ?? ''])->fetchAll(PDO::FETCH_ASSOC));
    }
    if ($action === 'visits') {
        reply(editorVisits($_GET['show'] ?? ''));
    }
    if ($action !== '') fail('Unknown workspace operation.', 403);
    $shows = run('SELECT s.slug,s.body,r.uuid FROM shows s LEFT JOIN show_routes r ON r.slug=s.slug
        WHERE s.company_id=? ORDER BY s.id',[$companyId])->fetchAll(PDO::FETCH_ASSOC);
    reply(array_map(static function ($row) {
        showUuid($row['slug'],$row['uuid']);
        return editorShow(withCollections(showDraft($row['slug'],$row['body'])));
    },$shows));
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || ($_SERVER['HTTP_X_STUDIO'] ?? '') !== '1') {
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
    $dir = editorUploadFolder($_GET['show'] ?? null,$companyId);
    if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) {
        fail('Could not store the font.');
    }
    rememberUpload($name, $companyId, (int)$f['size']);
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
    $dir = editorUploadFolder($_GET['show'] ?? null,$companyId);
    if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) {
        fail('Could not store file.');
    }
    rememberUpload($name, $companyId, (int)$f['size']);
    reply(['id' => substr($name, 0, 32),'src' => 'api.php?file='.$name,'bytes' => $f['size'],'type' => $mime === 'application/pdf' ? 'pdf' : explode('/', $mime)[0],'cover' => '']);
}
$data = json_decode(file_get_contents('php://input'), true);
$slug = $data['slug'] ?? '';
if (!preg_match('/^[a-z0-9-]{1,64}$/D', $slug)) {
    fail('Choose a valid show name.');
}
if ($action !== 'save') {
    requireOwnedShow($slug, $companyId);
}
if ($action === 'scan-archive') {
    if (($account['role'] ?? '') !== 'owner') fail('Workspace owner required.',403);
    reply(archivedBadgeRows($slug));
}
if ($action === 'collect-prize') collectPrize($slug, $data);
if (in_array($action, ['badge-save','badge-test','badge-retry'], true)) {
    badgeAdmin($data, $action, $slug);
}
if ($action === 'delivery') {
    manageDelivery($data);
}
if ($action === 'new-code') {
    rotateShowCode($data, $slug);
}
if ($action === 'access') {
    setDisplayAccess($data, $slug);
}
if ($action === 'clone') {
    // requireOwnedShow above authorizes the source. The destination is always new.
    $data = newEventDraft(loadShow($slug),$data);
    $slug = $data['slug'];
}
if ($action === 'save' || $action === 'clone') {
    unset($data['phoneReady'], $data['companyId'], $data['company_id'], $data['gameImages'], $data['games']['uploads']);
    $uploads = validateUploadOwnership($data, $companyId);
    if (isset($data['phoneEntry']) && !is_bool($data['phoneEntry'])) {
        fail('Check phone entry settings.');
    }
    unset($data['availableKits'],$data['showId'],$data['showCode'],$data['slots'],$data['collectionArt'],$data['mailEnabled'],$data['savedBadges'],$data['badgeStations'],$data['badgeProfile'],$data['keys']);
    if (!is_array($data['modules'] ?? null)) {
        fail('Check the module settings.');
    }
    foreach (['checkin','badge','basket','analytics','businesscard'] as $module) {
        if (!is_bool($data['modules'][$module] ?? false)) {
            fail('Check the module settings.');
        }
    }
    if (array_key_exists('leaderboard', $data['modules']) && !is_bool($data['modules']['leaderboard'])) fail('Check the leaderboard setting.');
    if (isset($data['checkin'])) {
        $entry = $data['checkin'];
        if (!is_array($entry) || !is_string($entry['heading'] ?? null) || strlen($entry['heading']) > 380 || !is_bool($entry['askName'] ?? null)) {
            fail('Check the visitor check-in settings.');
        }
        $data['checkin'] = ['heading' => trim($entry['heading']),'askName' => $entry['askName'],
            'askProfile' => ($entry['askProfile'] ?? false) === true];
    }
    prepareVisitorModules($data);
    checkBusinessCard($data);
    checkDelivery($data);
    prepareSurvey($data);
    if (!trim($data['title'] ?? '') || !trim($data['company'] ?? '') || !is_array($data['media'] ?? null) || !preg_match('/^#[a-f0-9]{6}$/i', $data['accent'] ?? '')) {
        fail('Please enter show details.');
    }
    foreach ($data['media'] as $m) {
        if (!is_bool($m['gamesOnly'] ?? false) ||
            (!empty($m['gamesOnly']) && (($m['type'] ?? '') !== 'image' || !empty($m['visible'])))) {
            fail('Games-only images cannot be visible in the gallery.');
        }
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
            !is_bool($games['twentyOne'] ?? false) || !is_bool($games['wheel'] ?? false)) {
            fail('Check the game settings.');
        }
        foreach (OPTIONAL_GAMES as $id) {
            if (array_key_exists($id,$games) && !is_bool($games[$id])) fail('Check the game settings.');
        }
        checkPrizes($games);
        $pools = [];
        if (array_key_exists('items', $games)) {
            $pools[] = $games['items'];
        }
        if (array_key_exists('sources', $games)) {
            $sources = $games['sources'];
            $gamesList = CORE_GAMES;
            foreach (OPTIONAL_GAMES as $id) {
                if (isset($sources[$id]) || !empty($games[$id])) $gamesList[]=$id;
            }
            if (!is_array($sources) || count($sources) !== count($gamesList)) {
                fail('Choose a source for each game.');
            }
            foreach ($gamesList as $game) {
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
    $db->beginTransaction();
    $entry = run('SELECT body,company_id FROM shows WHERE slug=? FOR UPDATE', [$slug])->fetch(PDO::FETCH_ASSOC);
    if ($entry && (int)$entry['company_id'] !== $companyId) fail('Show unavailable.', 404);
    $original = $entry ? showDraft($slug,$entry['body']) : [];
    if (($original['version'] ?? 0) !== $version) {
        $db->rollBack();
        fail('This show changed in another window. Reload before editing.', 409);
    }
    prepareContactForms($data, $original);
    if (isset($original['badgeProfile'])) {
        $data['badgeProfile'] = $original['badgeProfile'];
    }
    // Reserve the website row and its stable UUID in this transaction before
    // creating the first private folder. Neither becomes visible until commit.
    $pointer = draftPointer($data);
    if ($entry) {
        run('UPDATE shows SET body=? WHERE slug=? AND company_id=?', [$pointer,$slug,$companyId]);
    } else {
        run('INSERT INTO shows(slug,body,company_id) VALUES (?,?,?)', [$slug,$pointer,$companyId]);
    }
    $staged = attachShowUploads($slug,$companyId,$uploads);
    storeShowDraft($data);
    rememberPrizes($data);
    $db->commit();
    foreach ($staged as $file) @unlink($file);
    publishAppSettings(publicCatalog(withCollections($data)));
    reply(editorShow($data));
}
fail('Unknown workspace operation.', 403);
