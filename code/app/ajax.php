<?php

declare(strict_types=1);

// The only controller for display traffic, including queued data from older apps.
define('BOOTH_VISITOR_API', true);
require dirname(__DIR__).'/api-bootstrap.php';

$get = $_SERVER['REQUEST_METHOD'] === 'GET';
if ($get) {
    if (isset($_GET['file']) ? $action !== '' : $action !== 'kiosk') fail('Visitor access only.',403);
} else {
    $allowed = ['pair','register','visit','status','leaderboard','staff-code','release-display',
        'phone-open','phone-poll','phone-cancel','phone-claim','phone-submit',
        'survey-open','survey-status','survey-cancel','survey-claim','survey-resume','survey-submit'];
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || ($_SERVER['HTTP_X_BOOTH'] ?? '') !== '1' ||
        isset($_GET['file']) || !in_array($action,$allowed,true)) fail('Visitor access only.',403);
    if (str_starts_with($action,'phone-') &&
        (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > ($action === 'phone-open' ? 131072 : 4096))
        fail('Request too large.',413);
}

if (str_starts_with($action,'survey-')) {
    require dirname(__DIR__).'/survey-link.php';
    $limit = $action === 'survey-submit' ? 131072 : 2048;
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > $limit) fail('Request too large.',413);
    if (in_array($action,['survey-claim','survey-resume','survey-submit'],true)) {
        $raw = file_get_contents('php://input',false,null,0,$limit+1);
        if (strlen($raw)>$limit) fail('Request too large.',413);
        $data = json_decode($raw,true,10);
        if (!is_array($data)) fail('Invalid request.');
        surveyPhoneRequest($action,$data,$pinned);
    }
}

// For paired devices this handles the common operations before connecting to SQL.
tryDisplayRequest($action,$pinned);
if (str_starts_with($action,'survey-')) fail('Please sync this display.',403);
$db = boothDatabase();
require dirname(__DIR__).'/show-service.php';
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '';
$route = appRoute(substr($path, strlen(appMount()) - 1));
if ($route !== null) {
    $owner = run('SELECT slug FROM show_routes WHERE uuid=?', [$route])->fetchColumn();
    if (!$owner || ($pinned !== '' && $pinned !== $owner)) fail('Show unavailable.',404);
    // Scope every catalog, file, phone handoff, status and upload to this URL.
    $pinned = $owner;
    showUuid($owner,$route);
}
// Current installations use only their URL UUID. Older queues still carry
// the historical website key and must pass the same route and device checks.
$byId = $route !== null && ($_SERVER['HTTP_X_SHOW'] ?? '') === $route;
if ($get) {
    $slug = $_GET['show'] ?? ($_SERVER['HTTP_X_SHOW'] ?? '');
    if (isset($_GET['file'])) $slug = $_SERVER['HTTP_X_SHOW'] ?? '';
    if (!is_string($slug)) fail('Invalid show.');
    if ($byId) {
        if ($slug !== $route) fail('Display unavailable.',403);
        $slug = $owner;
    }
    authorizedDisplay($slug);
    $show = publishedSettings($slug);
    if ($action === 'kiosk') publishDisplayPermission($slug);
    servePublishedContent($show);
}
$data = json_decode(file_get_contents('php://input'), true);
if (!is_array($data)) fail('Invalid request.');
if ($byId) {
    if (($data['slug'] ?? '') !== $route) fail('Display unavailable.',403);
    $data['slug'] = $owner;
}
if ($action === 'phone-claim' || $action === 'phone-submit') {
    $data['step'] = $action === 'phone-claim' ? 'claim' : 'submit';
    phoneClient($data);
}
if ($action === 'pair' || ($action === 'register' && isset($data['code']))) {
    $code = $data['code'] ?? '';
    if (!is_string($code) || !preg_match('/^[0-9a-f]{6}$/iD', $code)) {
        fail('Enter a six-character show code.');
    }
    $code = strtoupper($code);
    $match = pairingTarget($code,$pinned);
    $target = $match['slug'];
    $id = showUuid($target,$match['uuid']);
    if ($action === 'pair') {
        if (($data['byUuid'] ?? false) === true) reply(['showId'=>$id,'url'=>showUrl($target)]);
        reply(['slug' => $target, 'url' => showUrl($target)]);
    }
    if (($data['slug'] ?? '') !== $target) {
        fail('Invalid request.', 403);
    }
}
$slug = $data['slug'] ?? '';
if ($pinned !== '' && $slug !== $pinned) {
    fail('Visitor access only.', 403);
}
if (!is_string($slug) || !preg_match('/^[a-z0-9-]{1,64}$/D', $slug)) {
    fail('Choose a valid show name.');
}
if ($action === 'release-display') releaseDisplay($slug, $data['device'] ?? null);
if ($action === 'register') {
    registerDisplay($data, $slug);
}
if (in_array($action, ['phone-open','phone-poll','phone-cancel'], true)) {
    phoneDisplay($data, $action);
}
if (in_array($action, ['visit','status','leaderboard','staff-code'], true)) {
    $staffRevision = authorizedDisplay($slug, $data['device'] ?? '');
    if ($action === 'leaderboard') readLeaderboard(publishedSettings($slug));
    if ($action === 'staff-code') staffVerifier($slug, $data['device'], $staffRevision, $data['revision'] ?? null);
}
if ($action === 'status') {
    $uuid = $data['device'] ?? '';
    if (!is_string($uuid) || !run('SELECT number FROM devices WHERE slug=? AND uuid=?', [$slug,$uuid])->fetchColumn()) {
        fail('Display not registered.', 403);
    }
    $s = publishedSettings($slug);
    publishDisplayPermission($slug);
    receiveStatus($slug,$uuid,$s['version'],$staffRevision,$data);
}
if ($action === 'visit') {
    $number = run('SELECT number FROM devices WHERE slug=? AND uuid=?', [$slug,$data['device'] ?? ''])->fetchColumn();
    if (!$number) {
        fail('Device not registered for this booth.', 403);
    }
    if (($data['kind'] ?? '') === 'analytics') receiveAnalytics($slug,$data['device'],(int)$number,$data);
    if (($data['kind'] ?? '') === 'score') receiveScore(publishedSettings($slug), (int)$number, $data);
    if (($data['kind'] ?? '') === 'prize') receivePrize($slug, (int)$number, $data);
    if (($data['kind'] ?? '') === 'survey') {
        receiveSurvey($slug, (int)$number, $data);
    }
    if (($data['kind'] ?? '') !== 'contact') fail('Unknown visit type');
    $s = loadShow($slug);
    unset($data['delivery'],$data['fileVersion']);
    $data['station'] = (int)$number;
    $uuid = $data['device'];
    unset($data['device']);
    if (!preg_match('/^[a-f0-9-]{36}$/D', $data['id'] ?? '') || !is_array($data['views'] ?? null) || !is_array($data['requested'] ?? null)) {
        fail('Invalid visit.');
    }
    if (!empty($data['email']) && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        fail('Check the email address.');
    }
    unset($data['mmUser'],$data['contactSource']);
    normalizeModuleOpens($data);
    $ts = (int)$data['ts'];
    $db->beginTransaction();
    $prior = run('SELECT slug,body,ts FROM visits WHERE id=? FOR UPDATE', [$data['id']])->fetch(PDO::FETCH_ASSOC);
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
            !hash_equals($old['phoneRef'], $data['phoneRef'])) {
            fail('Invalid phone receipt.', 403);
        }
        if (isset($old['agreement'])) $data['agreement'] = $old['agreement'];
        $data['name'] = $old['name'];
        $data['email'] = $old['email'];
        $data['badge'] = '';
        // The phone owns the original choices. Older displays cannot turn a
        // form submission on the phone into an explicit checkbox confirmation.
        if (empty($data['requested']) || !empty($old['requested'])) {
            foreach (['formStage','formVersion','consent','consentSource','tracking','trackingSource'] as $field) {
                if (isset($old[$field])) $data[$field] = $old[$field];
                else unset($data[$field]);
            }
        }
        if (!empty($old['requested'])) {
            $data['requested'] = $old['requested'];
            $data['mailMode'] = $old['mailMode'];
        }
    }
    validateContactForm($s, $data);
    $scanReceipt = archiveBadgeScan($slug,$uuid,$data);
    if (!$prior || $ts > (int)$prior['ts']) {
        prepareBadgeVisit($s, $data);
        if (!empty($data['phoneRef'])) unset($data['profile']);
        completeLeadProfile($data, true);
        if ($prior) {
            run('UPDATE visits SET body=?,ts=? WHERE id=? AND slug=?', [json_encode($data),$ts,$data['id'],$slug]);
        } else {
            run('INSERT INTO visits(id,slug,body,ts) VALUES (?,?,?,?)', [$data['id'],$slug,json_encode($data),$ts]);
        }
    } else {
        unset($data['badgeRef']);
    }
    $db->commit();
    if (!empty($data['badgeRef']) && run("SELECT 1 FROM visits WHERE id=? AND slug=? AND JSON_UNQUOTE(JSON_EXTRACT(body,'$.badgeRef'))=?", [$data['id'],$slug,$data['badgeRef']])->fetchColumn()) {
        doBadgeMatch($s, $data['badgeRef']);
    }
    if ($data['kind'] === 'contact' && !empty($data['requested'])) {
        $stored = json_decode(run('SELECT body FROM visits WHERE id=? AND slug=?', [$data['id'],$slug])->fetchColumn(), true);
        if ($stored) {
            requestDelivery($s, $stored);
        }
    }
    run("INSERT INTO display_status(slug,uuid,last_lead) VALUES (?,?,?) ON DUPLICATE KEY UPDATE last_lead=VALUES(last_lead)", [$slug,$uuid,time()]);
    reply(['ok' => true,'scanReceipt'=>$scanReceipt]);
}
fail('Unknown operation');
