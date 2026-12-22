<?php
declare(strict_types=1);
require_once __DIR__.'/captcha.php';
require_once __DIR__.'/site-inquiries.php';

function requireOwnedShow(mixed $slug, int $companyId): void
{
    if (!is_string($slug) || !run('SELECT 1 FROM shows WHERE company_id=? AND slug=?', [$companyId,$slug])->fetchColumn()) {
        fail('Show unavailable.', 404);
    }
}
// The editor sends event details only. Never copy a show folder, live data,
// access credentials, delivery recipients, import jobs or historical revisions.
function newEventDraft(array $source, array $input): array
{
    if (($input['version'] ?? null) !== $source['version']) {
        fail('The source show changed. Reload it before cloning.',409);
    }
    $draft = array_intersect_key($source,array_flip([
        'accent','branding','headline','home','firstTab','attract','collections','media','products',
        'modules','moduleContent','checkin','contactForms','businessCard','games','survey',
    ]));
    foreach (['title','company','booth','headline'] as $key) {
        $value = $input[$key] ?? '';
        if (!is_string($value) || strlen($value)>380) fail('Check the new event details.');
        $draft[$key] = trim($value);
    }
    $draft['slug'] = 'event-'.bin2hex(random_bytes(12));
    $draft['version'] = 0;
    $draft['modules']['badge'] = false;
    $draft['prefix'] = '';
    $draft['phoneEntry'] = false;
    $draft['delivery'] = ['mode'=>'staff','days'=>7,'limit'=>10,'staffEmail'=>''];
    return $draft;
}

function editorUploadFolder(mixed $slug, int $companyId): string
{
    requirePublisher();
    if ($slug !== null) {
        requireOwnedShow($slug,$companyId);
        return prepareShowMedia($slug);
    }
    // Older editors can upload before the first save.
    if (!BOOTH_PRIVATE_DIR) fail('Select a show before uploading.');
    $dir = BOOTH_PRIVATE_DIR.'/pending';
    ensureFolder($dir);
    return $dir;
}

// Called only after upload ownership has been verified. Old editor URLs carry
// just the file ID. Never use this workspace lookup for kiosk or share requests.
function editorMediaSource(string $name, int $companyId): ?string
{
    requirePublisher();
    if (!preg_match('~^'.SHOW_MEDIA_PATTERN.'$~D',$name)) return null;
    if (BOOTH_PRIVATE_DIR && is_file($path = BOOTH_PRIVATE_DIR.'/pending/'.$name) && !is_link($path)) return $path;
    static $folders = [];
    $folders[$companyId] ??= run('SELECT r.uuid FROM shows s JOIN show_routes r ON s.slug=r.slug WHERE s.company_id=?',
        [$companyId])->fetchAll(PDO::FETCH_COLUMN);
    foreach ($folders[$companyId] as $id) {
        $dir = showMediaFolder($id);
        $path = $dir.'/'.$name;
        if (is_file($path) && !is_link($path) && !is_link($dir) && !is_link(dirname($dir))) return $path;
    }
    return null;
}

function attachShowUploads(string $slug, int $companyId, array $uploads): array
{
    if (!$uploads) return [];
    $staged = [];
    $dir = prepareShowMedia($slug);
    foreach ($uploads as $name) {
        $target = $dir.'/'.$name;
        checkShowWrite($target,'media');
        if (is_file($target)) continue;
        $source = editorMediaSource($name,$companyId);
        if (!$source) fail('File unavailable in this workspace.',404);
        copyShowMedia($source,$target);
        if (BOOTH_PRIVATE_DIR && dirname($source) === BOOTH_PRIVATE_DIR.'/pending') $staged[] = $source;
    }
    return $staged;
}

function rememberUpload(string $name, int $companyId, int $bytes): void
{
    run('INSERT INTO uploads(filename,company_id,bytes) VALUES (?,?,?)',
        [$name,$companyId,$bytes]);
}
function ownedEditorMedia(string $filename, int $companyId): ?string
{
    if (!preg_match('~^'.SHOW_MEDIA_PATTERN.'$~D',$filename)) return null;
    // The editor URL is a lookup hint only. Verify the upload and the show
    // against the authenticated workspace in one query, even with a forged hint.
    $query = parse_url($_SERVER['HTTP_REFERER'] ?? '',PHP_URL_QUERY);
    $hint = preg_match('/(?:^|&)show=([a-z0-9-]{1,64})(?:&|$)/D',(string)$query,$m) ? $m[1] : '';
    $owner = run('SELECT r.uuid FROM uploads u
        LEFT JOIN shows s ON s.company_id=u.company_id AND s.slug=?
        LEFT JOIN show_routes r ON r.slug=s.slug
        WHERE u.filename=? AND u.company_id=?',[$hint,$filename,$companyId])->fetch(PDO::FETCH_ASSOC);
    if (!$owner) return null;
    if ($owner['uuid']) {
        $path = showMediaFolder($owner['uuid']).'/'.$filename;
        if (is_file($path)) return $path;
    }
    return editorMediaSource($filename,$companyId);
}
function validateUploadOwnership(array $data, int $companyId): array
{
    $names = [];
    array_walk_recursive($data, function($value) use (&$names) {
        if (is_string($value) && preg_match('~^api\.php\?file=([a-f0-9]{32}\.[a-z0-9]+)$~D', $value, $m)) $names[$m[1]] = true;
    });
    foreach (array_chunk(array_keys($names), 200) as $batch) {
        $marks = implode(',',array_fill(0,count($batch),'?'));
        $count = run("SELECT COUNT(*) FROM uploads WHERE company_id=? AND filename IN ($marks)",[$companyId,...$batch])->fetchColumn();
        if ((int)$count !== count($batch)) fail('File unavailable in this workspace.',404);
    }
    return array_keys($names);
}
function workspaceSetupAvailable(bool $local): bool
{
    // Only a local operator can claim an imported workspace. The separate test runner is not its owner.
    return $local && PHP_SAPI === 'cli-server' && !run("SELECT 1 FROM company_members m JOIN users u ON u.id=m.user_id
        WHERE m.company_id=1 AND m.role='owner' AND u.email!='runner@example.invalid' LIMIT 1")->fetchColumn();
}
function openStudioSession(int $uid, int $company, string $cookie, array $options): never
{
    $token = bin2hex(random_bytes(32));
    run('DELETE FROM studio_sessions WHERE expires<=?', [time()]);
    run('INSERT INTO studio_sessions(digest,user_id,company_id,expires) VALUES(?,?,?,?)',
        [hash('sha256',$token),$uid,$company,time()+43200]);
    setcookie($cookie,$token,$options);
    reply(['ok'=>true]);
}
function studioAccount(PDO $db, string $action, bool $local): array
{
    $secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    $cookie = BOOTH_TEST ? 'b2l_test_session' : 'b2l_studio_session';
    $options = ['path'=>rtrim(str_replace('\\','/',dirname($_SERVER['SCRIPT_NAME'])),'/').'/',
        'secure'=>$secure,'httponly'=>true,'samesite'=>'Strict'];
    $token = $_COOKIE[$cookie] ?? '';
    $digest = hash('sha256', is_string($token) ? $token : '');
    $row = $token ? run('SELECT u.display_name AS name,u.email,c.name AS company,c.id AS companyId,m.role
        FROM studio_sessions s JOIN company_members m ON m.user_id=s.user_id AND m.company_id=s.company_id
        JOIN companies c ON c.id=m.company_id JOIN users u ON u.id=m.user_id
        WHERE s.digest=? AND s.expires>? AND u.disabled_at IS NULL', [$digest,time()])->fetch(PDO::FETCH_ASSOC) : null;
    $register = ($local && PHP_SAPI === 'cli-server') || getenv('B2L_ALLOW_REGISTRATION') === '1';
    $post = $_SERVER['REQUEST_METHOD'] === 'POST';
    if ($post) {
        $origin = ($secure ? 'https://' : 'http://').$_SERVER['HTTP_HOST'];
        if (($_SERVER['HTTP_X_STUDIO'] ?? '') !== '1' || (isset($_SERVER['HTTP_ORIGIN']) && $_SERVER['HTTP_ORIGIN'] !== $origin))
            fail('Invalid workspace request.',403);
    }
    if ($post && in_array($action,['site-code','site-contact'],true)) receiveInquiry($action);
    if ($row) $row['siteOperator']=siteOperator($row,$local);
    if (in_array($action,['site-inbox','site-handle'],true)) {
        if (empty($row['siteOperator'])) fail('Not available.',403);
        siteInbox($action);
    }
    if ($action === 'account' && !$post) {
        reply(['account'=>$row ?: null,'setup'=>!$row && workspaceSetupAvailable($local),'registration'=>$register]);
    }
    if ($action === 'logout' && $post) {
        run('DELETE FROM studio_sessions WHERE digest=?',[$digest]);
        setcookie($cookie,'',$options+['expires'=>1]);
        reply(['ok'=>true]);
    }
    if ($post && in_array($action, ['login','register-account','setup-owner','captcha'],true)) {
        if ($row) fail('Sign out before changing accounts.',409);
        if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 4096) fail('Invalid account details.');
        $data=json_decode(file_get_contents('php://input'),true);
        if (!is_array($data)) fail('Invalid request.');
        run('DELETE FROM login_attempts WHERE expires<=?',[time()]);
        if ($action==='captcha') issueCaptcha($data,$register,$local);
        studioThrottle(captchaScope('forms'),60,90);
        foreach (['email','password','name','company'] as $field) {
            if (array_key_exists($field,$data) && !is_string($data[$field])) fail('Check your account details.');
        }
        $email=strtolower(trim($data['email'] ?? ''));
        $password=$data['password'] ?? '';
        if (strlen($email)>254 || !filter_var($email,FILTER_VALIDATE_EMAIL) || $email==='runner@example.invalid' && !BOOTH_TEST)
            fail('Enter a valid email address.');
        if (strlen($password)>72 || str_contains($password,"\0")) fail('Use a password of at most 72 bytes.');
        $key=hash('sha256', $action.'|'.$_SERVER['REMOTE_ADDR'].'|'.$email);
        $attempts=(int)run('SELECT attempts FROM login_attempts WHERE bucket=?',[$key])->fetchColumn();
        if ($action!=='login' || $attempts>=3 || !empty($data['captchaId'])) verifyCaptcha($data,$action);
        $attempts=studioThrottle($key,600,10);
        if ($action === 'login') {
            // Simultaneous requests may have observed the same counter before the increment.
            if ($attempts>3 && empty($data['captchaId'])) {
                reply(['captchaRequired'=>true,'error'=>'Enter the security code to continue.'],422);
            }
            $user = run('SELECT u.id,u.password_hash,m.company_id FROM users u JOIN company_members m ON m.user_id=u.id
                WHERE u.email=? AND u.disabled_at IS NULL ORDER BY m.company_id LIMIT 1',[$email])->fetch(PDO::FETCH_ASSOC);
            if (!$user) password_hash($password, PASSWORD_DEFAULT);
            if (!$user || !password_verify($password, $user['password_hash'])) {
                reply(['error'=>'Incorrect email or password.','captchaRequired'=>$attempts>=3],401);
            }
            $uid=(int)$user['id'];
            $company=(int)$user['company_id'];
        } else {
            $name=trim($data['name'] ?? '');
            $title=trim($data['company'] ?? '');
            if (!$register) fail('Registration is currently closed.',403);
            if ($email==='runner@example.invalid' || !$name || !$title || strlen($name)>120 || strlen($title)>180)
                fail('Enter your name and company.');
            if (preg_match_all('/./us', $password) < 10) fail('Use at least 10 characters for your password.');
            $hash=password_hash($password,PASSWORD_DEFAULT);
            $db->beginTransaction();
            if ($action==='setup-owner') {
                run('SELECT id FROM companies WHERE id=1 FOR UPDATE')->fetchColumn();
                if (!workspaceSetupAvailable($local)) fail('The owner is already configured.',409);
                $company=1;
                run('UPDATE companies SET name=? WHERE id=1',[$title]);
            } else {
                run('INSERT INTO companies(name) VALUES (?)',[$title]);
                $company=(int)$db->lastInsertId();
            }
            try {
                run('INSERT INTO users(email,password_hash,display_name) VALUES(?,?,?)',[$email,$hash,$name]);
            } catch (PDOException $e) {
                if ((int)($e->errorInfo[1] ?? 0)!==1062) throw $e;
                $db->rollBack();
                fail('An account already exists for this email. Sign in instead.',409);
            }
            $uid=(int)$db->lastInsertId();
            run("INSERT INTO company_members(user_id,company_id,role) VALUES (?,?,'owner')",[$uid,$company]);
            $db->commit();
        }
        run('DELETE FROM login_attempts WHERE bucket=?',[$key]);
        openStudioSession($uid,$company,$cookie,$options);
    }
    if (!$row) fail('Sign in to your workspace.',401);
    $row['companyId']=(int)$row['companyId'];
    return $row;
}

function workspaceStats(int $companyId): array
{
    $result = [];
    $numbers = run("SELECT v.slug,
        COUNT(DISTINCT COALESCE(NULLIF(LOWER(TRIM(JSON_VALUE(v.body,'$.email'))),''),
            NULLIF(JSON_VALUE(v.body,'$.badge'),''))) AS leads,
        SUM(CASE WHEN JSON_VALUE(v.body,'$.kind')='analytics' AND JSON_VALUE(v.body,'$.fileVersion') IS NULL THEN 1 ELSE 0 END) AS visits
        FROM visits v JOIN shows s ON v.slug=s.slug WHERE s.company_id=? GROUP BY v.slug",[$companyId]);
    foreach ($numbers as $row) {
        $result[$row['slug']] = ['leads'=>(int)$row['leads'],'visits'=>(int)$row['visits']];
    }
    $displays = run("SELECT s.slug,r.uuid AS route,JSON_VALUE(s.body,'$.version') AS current_version,a.uuid,
        d.seen,d.version,d.content,d.leads,d.analytics,d.data_error,d.drained,
        0 AS surveys,COALESCE(p.pending,0) AS prizes
        FROM shows s LEFT JOIN show_routes r ON r.slug=s.slug LEFT JOIN display_access a ON a.slug=s.slug AND a.state='approved'
        LEFT JOIN display_status d ON a.slug=d.slug AND a.uuid=d.uuid
        LEFT JOIN prize_status p ON a.slug=p.slug AND a.uuid=p.uuid
        WHERE s.company_id=?",[$companyId]);
    $recent = time()-65;
    foreach ($displays as $row) {
        $slug = $row['slug'];
        showUuid($slug,$row['route']);
        if (!isset($result[$slug]['devices'])) {
            $result[$slug] ??= ['leads'=>0,'visits'=>0];
            $result[$slug]['visits'] += analyticsCount($slug);
            $result[$slug] += ['devices'=>0,'online'=>0,'current'=>0,'confirmed'=>0,'pending'=>0,'uploadError'=>false];
        }
        if (!$row['uuid']) continue;
        $d = displayReport($slug,$row);
        $result[$slug]['devices']++;
        if ($d['seen'] >= $recent) $result[$slug]['online']++;
        if ($d['content']==='ready' && $d['version']==$row['current_version']) $result[$slug]['current']++;
        $pending = $d['leads'] + $d['analytics'] + $d['surveys'] + $d['prizes'];
        $result[$slug]['pending'] += $pending;
        if ($d['data_error']) $result[$slug]['uploadError'] = true;
        if (!$pending && !$d['data_error'] && $d['seen'] && $d['drained']===$d['seen']) $result[$slug]['confirmed']++;
    }
    return $result;
}
