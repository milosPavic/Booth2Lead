<?php

if (!isset($db)) {
    http_response_code(404);
    exit;
}
// The six-character show code is a locator. Grant access to a specific installation only.
$db->exec("CREATE TABLE IF NOT EXISTS display_access (
 slug TEXT NOT NULL,uuid TEXT NOT NULL,digest TEXT NOT NULL,state TEXT NOT NULL,
 challenge TEXT NOT NULL,requested INTEGER NOT NULL,PRIMARY KEY(slug,uuid))");
$db->exec("CREATE UNIQUE INDEX IF NOT EXISTS display_key ON display_access(slug,digest)");
function displayDigest(): string
{
    $token = $_SERVER['HTTP_X_DISPLAY_KEY'] ?? '';
    if (!preg_match('/^[a-f0-9]{64}$/D', $token)) {
        fail('Display approval required.', 403);
    }
    return hash('sha256', $token);
}
function authorizedDisplay(string $slug, ?string $uuid = null): void
{
    global $pinned;
    if (!$slug || ($pinned !== '' && $slug !== $pinned)) {
        fail('Display approval required.', 403);
    }
    $entry = run('SELECT uuid,state FROM display_access WHERE slug=? AND digest=?', [$slug,displayDigest()])->fetch(PDO::FETCH_ASSOC);
    if (!$entry || ($uuid !== null && $uuid !== $entry['uuid'])) {
        fail('Display approval required.', 403);
    }
    if ($entry['state'] === 'blocked') {
        reply(['error' => 'Display blocked.','blocked' => true], 403);
    }
    if ($entry['state'] !== 'approved') {
        fail('Display approval required.', 403);
    }
}
function registerDisplay(array $data, string $slug): never
{
    global $db;
    $uuid = $data['uuid'] ?? '';
    $digest = displayDigest();
    if (!is_string($uuid) || !preg_match('/^[a-f0-9-]{36}$/D', $uuid)) {
        fail('Invalid display.');
    }
    $db->exec('BEGIN IMMEDIATE');
    $old = run('SELECT * FROM display_access WHERE slug=? AND uuid=?', [$slug,$uuid])->fetch(PDO::FETCH_ASSOC);
    $number = run('SELECT number FROM devices WHERE slug=? AND uuid=?', [$slug,$uuid])->fetchColumn();
    if ($old && !hash_equals($old['digest'], $digest)) {
        fail('Display approval required.', 403);
    }
    if ($old && $old['state'] === 'blocked') {
        reply(['error' => 'Display blocked.','blocked' => true], 403);
    }
    $now = time();
    if (!$old || ($old['state'] === 'pending' && $old['requested'] < $now - 600)) {
        if (empty($data['code'])) {
            fail('Pairing expired. Enter the show code again.', 403);
        }
        if (run("SELECT COUNT(*) FROM display_access WHERE slug=? AND state='pending' AND requested>?", [$slug,$now - 600])->fetchColumn() >= 16) {
            fail('Too many pending displays.', 429);
        }
        if ($number === false) {
            $number = 1 + (int)run('SELECT MAX(number) FROM devices WHERE slug=?', [$slug])->fetchColumn();
            run('INSERT INTO devices VALUES (?,?,?,?)', [$slug,$uuid,$number,$now]);
        }
        $old = ['state' => 'pending','challenge' => strtoupper(bin2hex(random_bytes(3))),'requested' => $now];
        run('INSERT OR REPLACE INTO display_access VALUES(?,?,?,?,?,?)', [$slug,$uuid,$digest,$old['state'],$old['challenge'],$now]);
    }
    $db->exec('COMMIT');
    reply(['number' => (int)$number,'state' => $old['state'],'challenge' => $old['challenge'],'expires' => (int)$old['requested'] + 600]);
}
function setDisplayAccess(array $data, string $slug): never
{
    $decision = $data['decision'] ?? '';
    $previous = $data['previous'] ?? '';
    $legal = ['pending' => ['approved','blocked'],'approved' => ['blocked'],'blocked' => ['approved']];
    if (!in_array($decision, $legal[$previous] ?? [], true)) {
        fail('Invalid change.');
    }
    $uuid = run('SELECT uuid FROM devices WHERE slug=? AND number=?', [$slug,(int)($data['number'] ?? 0)])->fetchColumn();
    $challenge = $data['challenge'] ?? '';
    $changed = run(
        "UPDATE display_access SET state=? WHERE slug=? AND uuid=? AND state=? AND challenge=? AND (state!='pending' OR requested>=?)",
        [$decision,$slug,$uuid,$previous,$challenge,time() - 600]
    );
    if ($changed->rowCount() !== 1) {
        fail('Request expired or changed. Refresh this page.', 409);
    }
    reply(['ok' => true]);
}
