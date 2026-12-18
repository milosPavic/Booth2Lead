<?php
declare(strict_types=1);

// Editor only. All challenges live on the server and are consumed on the first attempt.
function studioThrottle(string $key, int $seconds, int $limit): int
{
    run('INSERT INTO login_attempts VALUES (?,1,?) ON DUPLICATE KEY UPDATE attempts=attempts+1',
        [$key,time()+$seconds]);
    $count=(int)run('SELECT attempts FROM login_attempts WHERE bucket=?',[$key])->fetchColumn();
    if ($count>$limit) {
        header('Retry-After: '.$seconds);
        fail($seconds===600 ? 'Too many attempts. Try again in 10 minutes.' : 'Too many requests. Try again in a minute.',429);
    }
    return $count;
}

function captchaScope(string $purpose): string
{
    return hash('sha256',$purpose.'|'.$_SERVER['REMOTE_ADDR']);
}

function captchaPng(string $answer): string
{
    if (!function_exists('imagecreatetruecolor')) fail('Security check unavailable. Enable PHP GD.',503);
    $image=imagecreatetruecolor(384,112);
    $paper=imagecolorallocate($image,246,247,250);
    imagefill($image,0,0,$paper);
    $colors=[0x172b47,0x234063,0x4c314a,0x274f50];
    imageantialias($image,true);
    for ($i=0;$i<240;$i++) {
        imagesetpixel($image,random_int(0,383),random_int(0,111),0xa7b4c5);
    }
    $font=null;
    foreach (['C:/Windows/Fonts/arialbd.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'] as $candidate) {
        if (function_exists('imagettftext') && @is_readable($candidate)) { $font=$candidate; break; }
    }
    for ($i=0;$i<strlen($answer);$i++) {
        $x=17+60*$i+random_int(-3,3);
        $angle=random_int(-14,14);
        $ink=$colors[random_int(0,count($colors)-1)];
        if ($font) {
            imagettftext($image,random_int(39,44),$angle,$x,random_int(69,82),$ink,$font,$answer[$i]);
        } else {
            $glyph=imagecreatetruecolor(11,17);
            imagefill($glyph,0,0,$paper);
            imagestring($glyph,5,1,1,$answer[$i],$ink);
            $letter=imagerotate(imagescale($glyph,48,78),$angle,$paper);
            imagecopy($image,$letter,$x,random_int(8,22),0,0,imagesx($letter),imagesy($letter));
        }
    }
    for ($i=0;$i<3;$i++) {
        imageline($image,0,random_int(5,106),383,random_int(5,106),0xabb7c6);
    }
    ob_start();
    imagepng($image);
    return 'data:image/png;base64,'.base64_encode(ob_get_clean());
}

function issueCaptcha(array $data, bool $registration, bool $local): never
{
    $purpose=$data['purpose'] ?? '';
    if (!in_array($purpose,['login','setup-owner','register-account','contact'],true)) fail('Invalid form.');
    if (!in_array($purpose,['login','contact'],true) && (!$registration || ($purpose==='setup-owner' && !workspaceSetupAvailable($local)))) {
        fail('Registration is unavailable.',403);
    }
    studioThrottle(captchaScope('images'),60,40);
    run('DELETE FROM studio_captchas WHERE expires<=?', [time()]);
    $scope=captchaScope($purpose);
    $previous=$data['previous'] ?? '';
    if (is_string($previous) && preg_match('/^[a-f0-9]{48}$/D',$previous)) {
        run('DELETE FROM studio_captchas WHERE id=? AND scope=?',[$previous,$scope]);
    }
    $alphabet='23456789ACDEFGHJKMNPQRTUVWXY';
    $answer='';
    for ($i=0;$i<6;$i++) $answer.=$alphabet[random_int(0,strlen($alphabet)-1)];
    $id=bin2hex(random_bytes(24));
    $image=captchaPng($answer);
    run('INSERT INTO studio_captchas(id,scope,answer_hash,expires) VALUES(?,?,?,?)',
        [$id,$scope,hash('sha256',$id.'|'.$answer),time()+300]);
    reply(['id'=>$id,'image'=>$image]);
}

function verifyCaptcha(array $data, string $purpose): void
{
    $id=$data['captchaId'] ?? '';
    $answer=$data['captchaAnswer'] ?? '';
    if (is_string($id) && preg_match('/^[a-f0-9]{48}$/D',$id)) {
        $scope=captchaScope($purpose);
        $row=run('SELECT answer_hash,expires FROM studio_captchas WHERE id=? AND scope=?', [$id,$scope])->fetch(PDO::FETCH_ASSOC);
        // Only the request that actually deletes the matching row may continue.
        if ($row && run('DELETE FROM studio_captchas WHERE id=? AND scope=?',[$id,$scope])->rowCount()===1 &&
            (int)$row['expires']>time() && is_string($answer) &&
            hash_equals($row['answer_hash'],hash('sha256',$id.'|'.strtoupper(trim($answer))))) {
            return;
        }
    }
    reply(['captchaRequired'=>true,'error'=>'Check the new security code and try again.'],422);
}
