<?php
declare(strict_types=1);
require_once __DIR__.'/pricing.php';

// Only the original workspace owner can run the site inbox. A hosted installation
// must additionally opt in by specifying that owner's exact login in the environment.
function siteOperator(array $user, bool $local): bool
{
    if ((int)$user['companyId'] !== 1 || $user['role']!=='owner') return false;
    return ($local && PHP_SAPI === 'cli-server') ||
        strtolower(trim((string)getenv('B2L_SITE_OWNER_EMAIL'))) === $user['email'];
}
function receiveInquiry(string $action): never
{
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 16384) fail('Your message is too long.',413);
    $data=json_decode(file_get_contents('php://input',false,null,0,16385),true);
    if (!is_array($data)) fail('Check your details.');
    run('DELETE FROM login_attempts WHERE expires<=?',[time()]);
    if ($action==='site-code') {
        issueCaptcha(['purpose'=>'contact','previous'=>$data['previous'] ?? ''],false,false);
    }
    studioThrottle(captchaScope('site-forms'),60,20);
    verifyCaptcha($data,'contact');
    foreach (['email'=>254,'name'=>120,'company'=>180,'topic'=>50,'message'=>3000] as $field=>$limit) {
        $v=$data[$field] ?? '';
        if (!is_string($v) || str_contains($v,"\0") || preg_match_all('/./us',$v)>$limit) fail('Check your '.$field.'.');
        $data[$field]=trim($v);
        if ($field!=='company' && $data[$field]==='') fail('Enter your '.$field.'.');
    }
    if (!filter_var($data['email'],FILTER_VALIDATE_EMAIL)) fail('Enter a valid work email.');
    if (!array_key_exists($data['topic'],siteTopics())) fail('Select a topic.');
    studioThrottle(captchaScope('site-sent'),600,8);
    run('INSERT INTO site_inquiries(name,email,company,topic,message,created_at) VALUES (?,?,?,?,?,?)',
        [$data['name'],$data['email'],$data['company'],siteTopics()[$data['topic']],$data['message'],time()]);
    reply(['ok'=>true]);
}
function siteTopics(): array
{
    return ['demo'=>'Request a demo'] + array_map(static fn($p)=>$p['name'],priceBook()['plans']) +
        array_map(static fn($p)=>$p['name'],priceBook()['addons']) +
        ['support'=>'Technical support','privacy'=>'Data request','other'=>'General question'];
}
function siteInbox(string $action): never
{
    if ($_SERVER['REQUEST_METHOD']==='POST' && $action==='site-handle') {
        $data=json_decode(file_get_contents('php://input',false,null,0,500),true);
        if (!is_int($data['id'] ?? null) || !is_bool($data['handled'] ?? null)) fail('Invalid request.');
        run('UPDATE site_inquiries SET handled_at=? WHERE id=?',[$data['handled'] ? time() : null,$data['id']]);
        reply(['ok'=>true]);
    }
    if ($_SERVER['REQUEST_METHOD']!=='GET' || $action!=='site-inbox') fail('Invalid request.',405);
    $before=(int)($_GET['before'] ?? 0);
    $rows=run('SELECT * FROM site_inquiries WHERE id<? ORDER BY id DESC LIMIT 26',[$before>0 ? $before : PHP_INT_MAX])->fetchAll(PDO::FETCH_ASSOC);
    reply(['items'=>array_slice($rows,0,25),'more'=>count($rows)>25]);
}
