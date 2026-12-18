<?php

declare(strict_types=1);
if (!isset($db)) {
    http_response_code(404);
    exit;
}

// One current handoff per approved display. Do not store raw QR or phone credentials.
$db->exec("CREATE TABLE IF NOT EXISTS phone_handoffs(
 slug TEXT NOT NULL, uuid TEXT NOT NULL, visit TEXT NOT NULL, station INTEGER NOT NULL,
 ticket TEXT NOT NULL UNIQUE, qr TEXT UNIQUE, client TEXT UNIQUE, pin TEXT, tries INTEGER NOT NULL DEFAULT 0,
 issued INTEGER NOT NULL, expires INTEGER NOT NULL, seen INTEGER NOT NULL, state TEXT NOT NULL,
 payload TEXT NOT NULL, PRIMARY KEY(slug,uuid))");
function phoneBase(): string
{
    $url = publicAddress();
    $host = strtolower((string)parse_url($url, PHP_URL_HOST));
    if (!$host || $host === 'localhost' || str_ends_with($host, '.localhost') || str_starts_with($host, '127.') || $host === '[::1]') {
        return '';
    }
    return $url;
}
function phoneAvailable(array $s): bool
{
    return ($s['phoneEntry'] ?? true) === true && phoneBase() !== '' &&
        (empty($s['survey']['enabled']) || ($s['survey']['placement'] ?? '') !== 'only');
}
function expiredPhone(): never
{
    fail('This code is no longer active. Request a new QR code on the display.', 410);
}
function newPhoneToken(): string
{
    return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
}
// Match maskedEmail() on the kiosk. Never disclose the domain or a whole short username.
function phoneEmailHint(string $email): string
{
    [$local,$domain] = explode('@', $email, 2);
    preg_match('/^[a-z0-9]{1,2}/i', substr($local, 0, -1), $prefix);
    preg_match('/\.[a-z]{2,6}$/i', $domain, $suffix);
    return ($prefix[0] ?? '').'•••@•••'.($suffix[0] ?? '');
}
function phoneDisplay(array $d, string $action): never
{
    global $db;
    $slug = $d['slug'];
    $uuid = $d['device'] ?? '';
    authorizedDisplay($slug, $uuid);
    $ticket = $d['ticket'] ?? '';
    if (!is_string($ticket) || !preg_match('/^[a-f0-9-]{36}$/D', $ticket)) {
        fail('Invalid request.');
    }
    $now = time();
    if ($action === 'phone-cancel') {
        run('DELETE FROM phone_handoffs WHERE slug=? AND uuid=? AND ticket=?', [$slug,$uuid,$ticket]);
        reply(['ok' => true]);
    }
    $s = loadShow($slug);
    if (!phoneAvailable($s)) {
        expiredPhone();
    }
    if ($action === 'phone-open') {
        $visit = $d['visit'] ?? null;
        $purpose = $d['purpose'] ?? null;
        if (!is_string($visit) || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D', $visit)
            || !in_array($purpose, ['checkin','basket'], true) || empty($s['modules'][$purpose])) {
            fail('Not available for this visit.');
        }
        $station = (int)run('SELECT number FROM devices WHERE slug=? AND uuid=?', [$slug,$uuid])->fetchColumn();
        if (!$station) {
            expiredPhone();
        }
        $details = ['purpose' => $purpose,'requested' => [],'start' => $now * 1000,'version' => $s['version']];
        if ($purpose === 'basket') {
            $items = $d['items'] ?? [];
            if (!is_array($items) || !$items || count($items) > 1000) {
                fail('Review your selection.');
            }
            $public = publicCatalog($s);
            $media = array_column($public['media'], 'title', 'id');
            $products = array_column($public['products'], 'title', 'id');
            foreach ($items as $item) {
                $id = $item['id'] ?? null;
                $kind = $item['kind'] ?? null;
                if (!is_string($id) || !in_array($kind, ['product','media'], true)) {
                    fail('Review your selection.');
                }
                $title = ($kind === 'product' ? $products : $media)[$id] ?? null;
                if (!is_string($title)) {
                    fail('The selection has changed. Please reopen your basket.');
                }
                $details['requested'][] = ['id' => $id,'kind' => $kind,'title' => $title];
            }
            if (is_int($d['start'] ?? null)) {
                $details['start'] = $d['start'];
            }
        }
        $token = $now.'.'.newPhoneToken();
        $db->exec('BEGIN IMMEDIATE');
        if (run('SELECT 1 FROM visits WHERE id=?', [$visit])->fetchColumn()) {
            fail('This visit is already checked in.', 409);
        }
        run('DELETE FROM phone_handoffs WHERE expires<=? OR (slug=? AND uuid=?)', [$now,$slug,$uuid]);
        run("INSERT INTO phone_handoffs(slug,uuid,visit,station,ticket,qr,issued,expires,seen,state,payload)
          VALUES(?,?,?,?,?,?,?,?,?,'open',?)", [$slug,$uuid,$visit,$station,$ticket,hash('sha256', $token),$now,$now + 90,$now,json_encode($details)]);
        $db->exec('COMMIT');
        reply(['url' => phoneBase().'/phone/#'.$token,'issued' => $now,'expires' => $now + 90]);
    }
    $r = run('SELECT state,pin,expires,payload FROM phone_handoffs WHERE slug=? AND uuid=? AND ticket=?', [$slug,$uuid,$ticket])->fetch(PDO::FETCH_ASSOC);
    if (!$r || $r['expires'] <= $now) {
        expiredPhone();
    }
    run('UPDATE phone_handoffs SET seen=? WHERE ticket=?', [$now,$ticket]);
    $out = ['state' => $r['state']];
    if ($r['state'] === 'paired') {
        $out['pin'] = $r['pin'];
    }
    if ($r['state'] === 'done') {
        $payload = json_decode($r['payload'], true);
        $out['tracking'] = $payload['tracking'];
        $out['phoneRef'] = $payload['phoneRef'];
        if (isset($payload['emailHint'])) {
            $out['emailHint'] = $payload['emailHint'];
        }
    }
    reply($out);
}

// Phone endpoints accept a token only. Show, display, selection and visit are assigned by the server.
function phoneClient(array $d): never
{
    global $db,$pinned;
    $claim = ($d['step'] ?? '') === 'claim';
    $token = $d['token'] ?? '';
    if (!is_string($token) || !preg_match($claim ? '/^[0-9]{10}\.[a-zA-Z0-9_-]{43}$/D' : '/^[a-zA-Z0-9_-]{43}$/D', $token)) {
        expiredPhone();
    }
    $condition = $claim ? "qr=? AND state='open'" : "client=? AND state='paired'";
    // Only contenders for a real, active ticket need a write lock. Recheck after acquiring it.
    if (!run("SELECT 1 FROM phone_handoffs WHERE $condition", [hash('sha256', $token)])->fetchColumn()) {
        expiredPhone();
    }
    $db->exec('BEGIN IMMEDIATE');
    $now = time();
    $r = run("SELECT * FROM phone_handoffs WHERE $condition", [hash('sha256', $token)])->fetch(PDO::FETCH_ASSOC);
    if (!$r || $r['expires'] <= $now || $r['seen'] < $now - 12 || ($pinned !== '' && $r['slug'] !== $pinned)) {
        expiredPhone();
    }
    $slug = $r['slug'];
    if (!run("SELECT 1 FROM display_access WHERE slug=? AND uuid=? AND state='approved'", [$slug,$r['uuid']])->fetchColumn()) {
        expiredPhone();
    }
    $s = loadShow($slug);
    $details = json_decode($r['payload'], true);
    $basket = $details['purpose'] === 'basket';
    if (!phoneAvailable($s) || $details['version'] !== $s['version'] || empty($s['modules'][$details['purpose']])) {
        expiredPhone();
    }
    $askName = $basket || ($s['checkin']['askName'] ?? true);
    if ($claim) {
        $client = newPhoneToken();
        $pin = str_pad((string)random_int(0, 9999), 4, '0', STR_PAD_LEFT);
        run(
            "UPDATE phone_handoffs SET state='paired',qr=NULL,client=?,pin=?,expires=? WHERE ticket=?",
            [hash('sha256', $client),$pin,$now + 120,$r['ticket']]
        );
        $db->exec('COMMIT');
        reply(['token' => $client,'company' => $s['company'],'show' => $s['title'],'askName' => $askName,'analytics' => !empty($s['modules']['analytics']),
            'itemCount' => count($details['requested'])]);
    }
    $pin = $d['pin'] ?? '';
    if (!is_string($pin) || !hash_equals($r['pin'], $pin)) {
        run('UPDATE phone_handoffs SET tries=tries+1 WHERE ticket=?', [$r['ticket']]);
        if ($r['tries'] >= 4) {
            run('DELETE FROM phone_handoffs WHERE ticket=?', [$r['ticket']]);
        }
        $db->exec('COMMIT');
        if ($r['tries'] >= 4) {
            expiredPhone();
        }
        fail('Check the four digits on the display.');
    }
    $email = is_string($d['email'] ?? null) ? trim($d['email']) : '';
    $name = $askName && is_string($d['name'] ?? null) ? trim($d['name']) : '';
    if (strlen($email) > 180 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($name) > 360 || preg_match('/[\x00-\x1f\x7f]/', $name)) {
        fail('Check your name and email address.');
    }
    if (($d['consent'] ?? null) !== true) {
        fail('Please confirm consent.');
    }
    $tracking = !empty($s['modules']['analytics']) && ($d['tracking'] ?? false) === true;
    $ref = newPhoneToken();
    $v = ['id' => $r['visit'],'slug' => $slug,'kind' => 'contact','station' => $r['station'],'booth' => $s['booth'] ?? '','start' => $details['start'],'ts' => $now * 1000,
        'email' => $email,'name' => $name,'badge' => '','consent' => true,'tracking' => $tracking,'views' => [],'productViews' => [],
        'requested' => $details['requested'],'phoneRef' => $ref,'mailMode' => ($s['delivery']['mode'] ?? 'staff') === 'auto' && mailEnabled() ? 'auto' : 'staff'];
    // The first device snapshot must merge even if the display clock is behind the server.
    if (!run('INSERT OR IGNORE INTO visits(id,slug,body,ts) VALUES(?,?,?,0)', [$v['id'],$slug,json_encode($v)])->rowCount()) {
        expiredPhone();
    }
    $receipt = ['tracking' => $tracking,'phoneRef' => $ref];
    if (!$basket) {
        $receipt['emailHint'] = phoneEmailHint($email);
    }
    run(
        "UPDATE phone_handoffs SET state='done',pin=NULL,client=NULL,expires=?,payload=? WHERE ticket=?",
        [$now + 120,json_encode($receipt),$r['ticket']]
    );
    run('UPDATE display_status SET last_lead=? WHERE slug=? AND uuid=?', [$now,$slug,$r['uuid']]);
    $db->exec('COMMIT');
    if ($basket) {
        requestDelivery($s, $v);
    }
    reply(['ok' => true]);
}
