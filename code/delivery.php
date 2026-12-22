<?php

if (!isset($db)) {
    http_response_code(404);
    exit;
}
function checkDelivery(array $s): void
{
    $d = $s['delivery'] ?? [];
    if (!is_array($d) || !in_array($d['mode'] ?? 'staff', ['staff','auto'], true) ||
       (!empty($d['staffEmail']) && !filter_var($d['staffEmail'], FILTER_VALIDATE_EMAIL))) {
        fail('Check email delivery settings.');
    }
    foreach (['days' => 90,'limit' => 100] as $k => $max) {
        if (isset($d[$k]) && (!is_int($d[$k]) || $d[$k] < 1 || $d[$k] > $max)) {
            fail('Check the expiry and download limit.');
        }
    }
    foreach ($s['products'] ?? [] as $p) {
        $url = $p['url'] ?? '';
        if ($url !== '' && (!is_string($url) || strlen($url) > 2048 || !filter_var($url, FILTER_VALIDATE_URL) ||
          !str_starts_with($url, 'https://') || parse_url($url, PHP_URL_USER))) {
            fail('Use a public HTTPS product URL.');
        }
    }
}
function privateId(): string
{
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 15) | 64);
    $bytes[8] = chr((ord($bytes[8]) & 63) | 128);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
}
function selectionForDelivery(array $s, array $v): array
{
    // The device supplies identifiers. Always get file paths and web links from the saved show.
    $catalog = publicCatalog($s, false);
    $products = array_column($s['products'] ?? [], null, 'id');
    $visible = array_flip(array_column($catalog['products'], 'id'));
    $media = array_column($catalog['media'], null, 'id');
    $items = [];
    foreach ($v['requested'] as $record) {
        $id = $record['id'] ?? '';
        if (!is_string($id)) {
            continue;
        }
        if (($record['kind'] ?? 'media') === 'product') {
            if (!isset($visible[$id],$products[$id])) {
                continue;
            }
            $p = $products[$id];
            $photo = $p['cover'];
            if (!$photo) {
                foreach ($p['items'] as $ref) {
                    if (($media[$ref]['type'] ?? '') === 'image') {
                        $photo = $media[$ref]['src'];
                        break;
                    }
                }
            }
            $items['p:'.$id] = ['kind' => 'product','title' => $p['title'],'subtitle' => $p['subtitle'],'description' => $p['description'],'specs' => $p['specs'],'photo' => $photo,'url' => $p['url'] ?? ''];
        } elseif (isset($media[$id])) {
            $m = $media[$id];
            $items['m:'.$id] = ['kind' => $m['type'],'title' => $m['title'],'src' => $m['src'],'description' => $m['description'] ?? ''];
        }
    }
    return ['company' => $s['company'],'show' => $s['title'],'items' => array_values($items)];
}
function deliveryInfo(array $row): array
{
    $token = $row['token'];
    $active = $token && $row['expires'] > time();
    return ['state' => $row['state'],'staffState' => $row['staff_state'],'expires' => (int)$row['expires'],'limit' => (int)$row['max_downloads'],
        'active' => (bool)$active,'link' => $active ? (publicAddress() ?: '.').'/share/?id='.$token : '','local' => !publicAddress()];
}
function deliveryRow(string $visit): array
{
    return run('SELECT * FROM deliveries WHERE visit=?', [$visit])->fetch(PDO::FETCH_ASSOC) ?: [];
}
function createDelivery(array $s, array $v, bool $renew = false): array
{
    $snapshot = selectionForDelivery($s, $v);
    if (!$snapshot['items']) {
        return [];
    }
    $d = $s['delivery'] ?? [];
    $token = privateId();
    $expiry = time() + 86400 * ($d['days'] ?? 7);
    $params = [$token,$expiry,$d['limit'] ?? 10,json_encode($snapshot),'manual',$v['id'],$s['slug']];
    if ($renew) {
        run("UPDATE deliveries SET token=?,expires=?,max_downloads=?,snapshot=?,state=? WHERE visit=? AND slug=? AND state!='sending'", $params);
    } else {
        run(
            'INSERT IGNORE INTO deliveries (token,expires,max_downloads,snapshot,state,visit,slug,staff_state,created) VALUES (?,?,?,?,?,?,?,?,?)',
            [...$params,empty($d['staffEmail']) ? 'off' : 'pending',time()]
        );
    }
    return deliveryRow($v['id']);
}
// A validated Send action permits delivery of the selection only.
function hasMaterialRequest(array $v): bool
{
    return ($v['kind'] ?? '') === 'contact' && !empty($v['requested']) && !empty($v['email']) &&
        (!empty($v['consent']) || ($v['formStage'] ?? '') === 'basket');
}
function sendDelivery(array $s, array $v, bool $staff = false): void
{
    $column = $staff ? 'staff_state' : 'state';
    $to = $staff ? ($s['delivery']['staffEmail'] ?? '') : $v['email'];
    if (!filter_var($to, FILTER_VALIDATE_EMAIL) || !hasMaterialRequest($v)) {
        return;
    }
    $row = deliveryRow($v['id']);
    if (!$row || !$row['token'] || $row['expires'] <= time()) {
        return;
    }
    $allowed = $staff ? "'pending'" : "'manual','setup','failed'";
    if (!run("UPDATE deliveries SET $column='sending' WHERE visit=? AND token=? AND $column IN ($allowed)", [$v['id'],$row['token']])->rowCount()) {
        return;
    }
    $status = 'setup';
    if (mailEnabled()) {
        $snapshot = json_decode($row['snapshot'], true);
        $link = publicAddress().'/share/?id='.$row['token'];
        $names = implode("\r\n", array_map(fn ($item) => '- '.$item['title'].' ('.$item['kind'].')', $snapshot['items']));
        $subject = $staff ? 'New material request' : 'Your requested materials';
        $intro = $staff ? "Visitor email: ".$v['email']."\r\nDisplay: ".$v['station']."\r\n".($v['name'] ?? '') : "Thank you for visiting ".$s['company'].".";
        $message = $intro."\r\n".$s['title']."\r\n\r\n".$names."\r\n\r\n".$link."\r\n\r\nAvailable until ".gmdate('Y-m-d H:i', $row['expires'])." UTC.\r\n";
        $headers = ['From' => getenv('B2L_MAIL_FROM'),'MIME-Version' => '1.0','Content-Type' => 'text/plain; charset=UTF-8','Content-Transfer-Encoding' => 'quoted-printable'];
        if ($staff) {
            $headers['Reply-To'] = $v['email'];
        }
        try {
            $status = @mail($to, $subject, quoted_printable_encode($message), $headers) ? 'accepted' : 'failed';
        } catch (Throwable $e) {
            $status = 'failed';
        }
    }
    run("UPDATE deliveries SET $column=? WHERE visit=? AND token=?", [$status,$v['id'],$row['token']]);
}
function requestDelivery(array $s, array $v): void
{
    if (!hasMaterialRequest($v)) {
        return;
    }
    $cfg = $s['delivery'] ?? [];
    if (!deliveryRow($v['id']) && !createDelivery($s, $v)) {
        return;
    }
    if (!empty($cfg['staffEmail'])) {
        sendDelivery($s, $v, true);
    }
    if (($cfg['mode'] ?? 'staff') === 'auto' && ($v['mailMode'] ?? 'staff') === 'auto' && deliveryRow($v['id'])['state'] === 'manual') {
        sendDelivery($s, $v);
    }
}
function manageDelivery(array $data): never
{
    $slug = $data['slug'];
    $id = $data['id'] ?? '';
    $s = loadShow($slug);
    $v = json_decode(run('SELECT body FROM visits WHERE id=? AND slug=?', [$id,$slug])->fetchColumn() ?: 'null', true);
    if (!$v || !hasMaterialRequest($v)) {
        fail('No approved request for this visit.');
    }
    $op = $data['task'] ?? '';
    if ($op === 'renew') {
        if (!createDelivery($s, $v, (bool)deliveryRow($id))) {
            fail('These materials are no longer available.');
        }
    } elseif ($op === 'revoke') {
        run("UPDATE deliveries SET token=NULL, expires=0,state='revoked' WHERE visit=? AND slug=?", [$id,$slug]);
    } elseif ($op === 'send') {
        if (!mailEnabled()) {
            fail('Configure the mail server and the public URL first.');
        }
        sendDelivery($s, $v);
    } else {
        fail('Select an action.');
    }
    $row = deliveryRow($id);
    if (!$row) {
        fail('Create a link first.');
    }
    reply(deliveryInfo($row));
}
function editorVisits(string $slug): array
{
    $links = [];
    foreach (run('SELECT visit,token,expires,max_downloads,state,staff_state FROM deliveries WHERE slug=?', [$slug])->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $links[$r['visit']] = deliveryInfo($r);
    }
    $badges = [];
    foreach (run('SELECT ref,provider,state,updated,info,error FROM badge_matches WHERE slug=?', [$slug]) as $match) {
        $badges[$match['ref']] = $match;
    }
    $visits = [];
    $analytics = [];
    foreach (run('SELECT body FROM visits WHERE slug=? ORDER BY ts DESC', [$slug])->fetchAll(PDO::FETCH_COLUMN) as $body) {
        $v = json_decode($body, true);
        if (($v['kind'] ?? '') === 'analytics') {
            $analytics[$v['id']] = $v;
            continue;
        }
        if (!empty($v['badgeRef']) && isset($badges[$v['badgeRef']])) {
            badgeEnrich($v, $badges[$v['badgeRef']]);
        }
        completeLeadProfile($v);
        unset($v['badgeRef'],$v['phoneRef']);
        $v['delivery'] = $links[$v['id']] ?? null;
        $visits[] = $v;
    }
    foreach (analyticsRows($slug) as $v) {
        $old = $analytics[$v['id']] ?? null;
        if ($old && $old['station'] !== $v['station']) throw new RuntimeException('Analytics device mismatch.');
        if (!$old || !empty($old['fileVersion']) || $v['ts'] > $old['ts']) $analytics[$v['id']] = $v;
    }
    foreach ($analytics as $v) {
        if (!empty($v['fileVersion'])) throw new RuntimeException('Missing analytics document.');
        unset($v['badgeRef'],$v['phoneRef']);
        $v['delivery'] = null;
        $visits[] = $v;
    }
    usort($visits,static fn($a,$b) => $b['ts'] <=> $a['ts']);
    return $visits;
}
