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
function rememberUpload(string $name, int $companyId): void
{
    run('INSERT INTO uploads(filename,company_id,bytes) VALUES (?,?,?)',
        [$name,$companyId,filesize(BOOTH_DATA_DIR.'/'.$name)]);
}
function ownsUpload(string $filename, int $companyId): bool
{
    return (bool)run('SELECT 1 FROM uploads WHERE filename=? AND company_id=?', [$filename,$companyId])->fetchColumn();
}
function validateUploadOwnership(array $data, int $companyId): void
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
        SUM(CASE WHEN JSON_VALUE(v.body,'$.kind')='analytics' THEN 1 ELSE 0 END) AS visits
        FROM visits v JOIN shows s ON v.slug=s.slug WHERE s.company_id=? GROUP BY v.slug",[$companyId]);
    foreach ($numbers as $row) {
        $result[$row['slug']] = ['leads'=>(int)$row['leads'],'visits'=>(int)$row['visits']];
    }
    $displays = run("SELECT a.slug,COUNT(*) AS devices,
        SUM(CASE WHEN d.seen>=? THEN 1 ELSE 0 END) AS online,
        SUM(CASE WHEN d.content='ready' AND d.version=JSON_VALUE(s.body,'$.version') THEN 1 ELSE 0 END) AS current_content,
        SUM(COALESCE(d.leads,0)+COALESCE(d.analytics,0)+COALESCE(q.pending,0)) AS pending,
        MAX(COALESCE(d.data_error,0)) AS upload_error
        FROM display_access a JOIN shows s ON s.slug=a.slug
        LEFT JOIN display_status d ON a.slug=d.slug AND a.uuid=d.uuid
        LEFT JOIN survey_status q ON a.slug=q.slug AND a.uuid=q.uuid
        WHERE s.company_id=? AND a.state='approved' GROUP BY a.slug",[time()-65,$companyId]);
    foreach ($displays as $row) {
        $result[$row['slug']] = ($result[$row['slug']] ?? []) + [
            'devices'=>(int)$row['devices'], 'online'=>(int)$row['online'],
            'current'=>(int)$row['current_content'], 'pending'=>(int)$row['pending'], 'uploadError'=>(bool)$row['upload_error']];
    }
    return $result;
}
