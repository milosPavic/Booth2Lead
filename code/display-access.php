<?php

if (!isset($db)) {
    http_response_code(404);
    exit;
}
// A show code pairs a new profile. Subsequent requests use its private display key.
function displayDigest(): string
{
    $token = $_SERVER['HTTP_X_DISPLAY_KEY'] ?? '';
    if (!preg_match('/^[a-f0-9]{64}$/D', $token)) {
        fail('Connect this device using the show code.', 403);
    }
    return hash('sha256', $token);
}
function authorizedDisplay(string $slug, ?string $uuid = null): string
{
    global $pinned;
    if (!$slug || ($pinned !== '' && $slug !== $pinned)) {
        fail('Connect this device using the show code.', 403);
    }
    $entry = run('SELECT uuid,state,challenge FROM display_access WHERE slug=? AND digest=?', [$slug,displayDigest()])->fetch(PDO::FETCH_ASSOC);
    if (!$entry || ($uuid !== null && $uuid !== $entry['uuid'])) {
        fail('Connect this device using the show code.', 403);
    }
    if ($entry['state'] === 'blocked') {
        reply(['error' => 'Display blocked.','blocked' => true], 403);
    }
    if ($entry['state'] === 'disconnected') {
        displayDisconnected();
    }
    if ($entry['state'] !== 'approved') {
        fail('Connect this device using the show code.', 403);
    }
    authorizeLiveWrites($slug);
    return $entry['challenge'];
}
// Only a paired display can retrieve its offline check. Do not send the code
// to the visitor catalog or derive the public revision from the code.
function staffVerifier(string $slug, string $uuid, string $revision, mixed $known): never
{
    if ($known === $revision) reply(['revision'=>$revision]);
    $row = run("SELECT c.code,a.challenge FROM show_codes c JOIN display_access a ON a.slug=c.slug
        WHERE a.slug=? AND a.uuid=? AND a.state='approved'",[$slug,$uuid])->fetch(PDO::FETCH_ASSOC);
    if (!$row) fail('Display unavailable.',403);
    $revision = $row['challenge'];
    $key = ($_SERVER['HTTP_X_SHOW'] ?? '') === showUuid($slug) ? showUuid($slug) : $slug;
    $salt = "Booth2Lead:$key:$uuid:$revision";
    reply(['revision'=>$revision,'proof'=>hash_pbkdf2('sha256',$row['code'],$salt,600000,64)]);
}
function displayDisconnected(): never
{
    reply(['error'=>'Display disconnected. Enter the current show code to reconnect.','disconnected'=>true],403);
}
// Existing website metadata. A paired display normally reads its UUID from the URL.
function registeredShowUuid(string $slug): string
{
    $id = run('SELECT uuid FROM show_routes WHERE slug=?', [$slug])->fetchColumn();
    if (!$id) {
        requirePublisher();
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
        $id = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
        run('INSERT IGNORE INTO show_routes(slug,uuid) VALUES(?,?)', [$slug,$id]);
        $id = run('SELECT uuid FROM show_routes WHERE slug=?', [$slug])->fetchColumn();
        if (!$id) fail('Could not allocate a show URL.', 503);
    }
    return $id;
}
function showUrl(string $slug): string
{
    $id = showUuid($slug);
    return appMount().(defined('BOOTH_LEGACY_APP') ? 'pwa/' : 'app/').$id.'/';
}
// Both PIN entry points share the same counter. Serializing the check and
// failure receipt prevents parallel requests from all using the last attempt.
function pairingTarget(string $code, string $pinned): array
{
    global $db;
    $minute = intdiv(time(),60);
    $client = hash('sha256',$_SERVER['REMOTE_ADDR']);
    run('DELETE FROM pairing_attempts WHERE minute<?',[$minute]);
    $db->beginTransaction();
    run('INSERT INTO pairing_attempts (client,minute,attempts) VALUES (?,?,0)
        ON DUPLICATE KEY UPDATE client=client',[$client,$minute]);
    $attempts = run('SELECT attempts FROM pairing_attempts WHERE client=? FOR UPDATE',[$client])->fetchColumn();
    if ((int)$attempts >= 10) {
        $db->rollBack();
        header('Retry-After: '.(60-time()%60));
        fail('Too many attempts. Try again in one minute.',429);
    }
    $match = run('SELECT c.slug,r.uuid FROM show_codes c JOIN show_routes r ON r.slug=c.slug WHERE c.code=?',
        [$code])->fetch(PDO::FETCH_ASSOC);
    if (!$match || ($pinned !== '' && $match['slug'] !== $pinned)) {
        run('UPDATE pairing_attempts SET attempts=attempts+1 WHERE client=?',[$client]);
        $db->commit();
        fail('Check the current show code in the editor.',404);
    }
    $db->commit();
    return $match;
}

function displaySlots(string $slug): array
{
    $row = run("SELECT
        (SELECT COUNT(*) FROM display_access a WHERE a.slug=s.slug AND a.state='approved') AS used,
        COALESCE(l.capacity, (
            SELECT p.max_devices_per_show FROM subscriptions sub JOIN plans p ON p.code=sub.plan_code
            WHERE sub.company_id=s.company_id AND sub.state IN ('active','trial')
              AND sub.starts_at<=CURRENT_TIMESTAMP AND (sub.ends_at IS NULL OR sub.ends_at>CURRENT_TIMESTAMP)
            ORDER BY sub.starts_at DESC,sub.id DESC LIMIT 1
        ), ?) AS capacity
        FROM shows s LEFT JOIN show_display_limits l ON l.slug=s.slug WHERE s.slug=?",
        [BOOTH_DEFAULT_DISPLAY_SLOTS,$slug])->fetch(PDO::FETCH_ASSOC);
    if (!$row) fail('Show unavailable.',404);
    return ['used'=>(int)$row['used'],'limit'=>(int)$row['capacity']];
}
// Pairing, code changes and access changes share one lock per show. The last
// free slot can only be claimed by one transaction, even across visitor hosts.
function lockDisplayShow(string $slug): string
{
    global $db;
    $db->beginTransaction();
    $code = run('SELECT c.code FROM shows s JOIN show_codes c ON s.slug=c.slug WHERE s.slug=? FOR UPDATE',[$slug])->fetchColumn();
    if ($code === false) fail('Show unavailable.',404);
    return $code;
}
function requireDisplaySlot(string $slug): void
{
    $slots = displaySlots($slug);
    if ($slots['used'] >= $slots['limit']) {
        fail('No free device slots. Disconnect a device in Sync status, then try again.',409);
    }
}
function rotateShowCode(array $data, string $slug): never
{
    global $db;
    $current = lockDisplayShow($slug);
    if (($data['previous'] ?? '') !== $current) fail('Code already changed. Refresh to see the new code.',409);
    for ($i=0; $i<20; $i++) {
        $next = strtoupper(bin2hex(random_bytes(3)));
        if ($next !== $current && run('UPDATE IGNORE show_codes SET code=? WHERE slug=?',[$next,$slug])->rowCount() === 1) {
            // Rotate the offline check with the code, independently of content updates.
            $devices = run("SELECT uuid,challenge FROM display_access WHERE slug=? AND state='approved'",[$slug])->fetchAll(PDO::FETCH_ASSOC);
            foreach ($devices as $device) {
                do { $revision = bin2hex(random_bytes(3)); } while ($revision === $device['challenge']);
                run('UPDATE display_access SET challenge=? WHERE slug=? AND uuid=?',[$revision,$slug,$device['uuid']]);
                revokeDisplayPermission($slug, $device['uuid']);
            }
            $db->commit();
            reply(['showCode'=>$next]);
        }
    }
    fail('Could not generate a new show code.',503);
}
function registerDisplay(array $data, string $slug): never
{
    global $db;
    $uuid = $data['uuid'] ?? '';
    $digest = displayDigest();
    if (!is_string($uuid) || !preg_match('/^[a-f0-9-]{36}$/D', $uuid)) fail('Invalid display.');
    $current = lockDisplayShow($slug);
    $old = run('SELECT * FROM display_access WHERE slug=? AND uuid=? FOR UPDATE',[$slug,$uuid])->fetch(PDO::FETCH_ASSOC);
    $number = run('SELECT number FROM devices WHERE slug=? AND uuid=?',[$slug,$uuid])->fetchColumn();
    if ($old && !hash_equals($old['digest'], $digest)) fail('Display key does not match.',403);
    if ($old && $old['state'] === 'blocked') reply(['error'=>'Display blocked.','blocked'=>true],403);
    if (!$old || $old['state'] !== 'approved') {
        // A previous pending request, its public UUID or an old code cannot grant access.
        if (empty($data['code']) && ($old['state'] ?? '') === 'disconnected') displayDisconnected();
        if (!is_string($data['code'] ?? null) || !hash_equals($current,strtoupper($data['code']))) {
            fail('Enter the current show code.',403);
        }
        requireDisplaySlot($slug);
        if (!$old && run('SELECT 1 FROM display_access WHERE slug=? AND digest=?',[$slug,$digest])->fetchColumn()) {
            fail('This device is already registered.',409);
        }
        $now = time();
        if ($number === false) {
            $number = 1 + (int)run('SELECT MAX(number) FROM devices WHERE slug=?',[$slug])->fetchColumn();
            run('INSERT INTO devices VALUES (?,?,?,?)',[$slug,$uuid,$number,$now]);
        }
        // Internal revision for stale editor actions. Never a second code for staff.
        $revision = bin2hex(random_bytes(3));
        if ($old) {
            run("UPDATE display_access SET state='approved',challenge=?,requested=? WHERE slug=? AND uuid=?",
                [$revision,$now,$slug,$uuid]);
        } else {
            run('INSERT INTO display_access VALUES(?,?,?,?,?,?)',[$slug,$uuid,$digest,'approved',$revision,$now]);
        }
    }
    $db->commit();
    reply(['number'=>(int)$number,'state'=>'approved','url'=>showUrl($slug)]);
}
// A kiosk may surrender only its own slot. The editor uses the same state
// and show lock. A delayed or repeated release must never undo a block.
function releaseDisplay(string $slug, mixed $uuid): never
{
    global $db;
    if (!is_string($uuid) || !preg_match('/^[a-f0-9-]{36}$/D', $uuid)) fail('Invalid display.');
    $digest = displayDigest();
    lockDisplayShow($slug);
    $state = run('SELECT state FROM display_access WHERE slug=? AND uuid=? AND digest=? FOR UPDATE',
        [$slug,$uuid,$digest])->fetchColumn();
    if (!$state) fail('Display not registered.',403);
    authorizeLiveWrites($slug);
    revokeDisplayPermission($slug, $uuid);
    if ($state === 'approved') {
        run("UPDATE display_access SET state='disconnected',challenge=? WHERE slug=? AND uuid=?",
            [bin2hex(random_bytes(3)),$slug,$uuid]);
    }
    $db->commit();
    reply(['ok'=>true,'blocked'=>$state === 'blocked']);
}

function setDisplayAccess(array $data, string $slug): never
{
    global $db;
    $decision = $data['decision'] ?? '';
    $previous = $data['previous'] ?? '';
    $legal = ['approved'=>['disconnected','blocked'], 'blocked'=>['approved'], 'disconnected'=>['blocked']];
    if (!is_string($previous) || !in_array($decision,$legal[$previous] ?? [],true)) fail('Invalid change.');
    lockDisplayShow($slug);
    $uuid = run('SELECT uuid FROM devices WHERE slug=? AND number=?',[$slug,(int)($data['number'] ?? 0)])->fetchColumn();
    if ($decision === 'approved') requireDisplaySlot($slug);
    $changed = run(
        'UPDATE display_access SET state=?,challenge=? WHERE slug=? AND uuid=? AND state=? AND challenge=?',
        [$decision,bin2hex(random_bytes(3)),$slug,$uuid,$previous,$data['challenge'] ?? '']
    );
    if ($changed->rowCount() !== 1) fail('Device changed. Refresh this page.',409);
    revokeDisplayPermission($slug, $uuid);
    $db->commit();
    reply(['ok'=>true]);
}

// The row lock serializes publishing a display grant with disconnect and block.
// A missing grant requires a fresh server-side authorization before it can be issued.
function publishDisplayPermission(string $slug): void
{
    global $db;
    $digest = displayDigest();
    $db->beginTransaction();
    $grant = run("SELECT a.uuid,a.challenge,d.number,r.uuid AS route FROM display_access a
        JOIN devices d ON d.slug=a.slug AND d.uuid=a.uuid
        JOIN show_routes r ON r.slug=a.slug
        WHERE a.slug=? AND a.digest=? AND a.state='approved' FOR UPDATE", [$slug,$digest])->fetch(PDO::FETCH_ASSOC);
    if ($grant) {
        $dir = showLiveFolder($slug);
        $grant['digest'] = $digest;
        withFileLock($dir.'/devices.lock', LOCK_EX, function () use ($dir,$grant) {
            $path = $dir.'/devices/'.$grant['uuid'].'.json';
            if (readShowJson($path) !== $grant) writeShowJson($path, $grant);
        });
    }
    $db->commit();
}
function revokeDisplayPermission(string $slug, string $uuid): void
{
    $dir = showLiveFolder($slug);
    withFileLock($dir.'/devices.lock', LOCK_EX, function () use ($dir,$uuid) {
        $path = $dir.'/devices/'.$uuid.'.json';
        checkShowWrite($path,'revoke');
        if (is_file($path) && !unlink($path)) throw new RuntimeException('Cannot revoke display access.');
    });
}
