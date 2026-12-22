<?php
declare(strict_types=1);
$db=new PDO('sqlite::memory:');
define('BOOTH_PRIVATE_DIR',sys_get_temp_dir().'/b2l-kit-'.bin2hex(random_bytes(8)));
mkdir(BOOTH_PRIVATE_DIR,0700);
require __DIR__.'/../code/badge-service.php';
$path=BOOTH_PRIVATE_DIR.'/badge-kits.json';
try {
    $kits=[];
    $fixture=['approved'=>true,'host'=>'example.invalid','endpoint'=>'https://example.invalid/pass',
        'request'=>['barcode'=>'scan','event'=>'show','token'=>'license'],
        'response'=>['first'=>'people.0.first','company'=>'people.0.organization','address_2'=>'people.0.office']];
    foreach (badgeProfiles() as $id=>$p) if (!empty($p['kit'])) $kits[$id]=$fixture;
    if (count($kits)!==3 || count(badgeProfiles())!==12) throw new Exception('Unexpected profile count');
    file_put_contents($path,json_encode($kits));
    $keys=['mapVersion'=>hash('sha256',json_encode($fixture)),'event'=>'TEST','token'=>'sample'];
    $send=static function($url,$post) {
        if ($url!=='https://example.invalid/pass' ||
            $post!==['scan'=>'https://scan.invalid','show'=>'TEST','license'=>'sample']) throw new Exception('Invalid request');
        return ['people'=>[['first'=>'Test','organization'=>'Sample','office'=>'Unit 3']]];
    };
    foreach ($kits as $id=>$_) {
        $r=BadgeAdapter::lookup($id,$keys,'https://scan.invalid',time(),$send);
        if ($r!==['first'=>'Test','company'=>'Sample','address2'=>'Unit 3']) throw new Exception('Invalid response mapping');
    }
    foreach ([['approved'=>false],['host'=>'other.invalid'],['endpoint'=>'http://example.invalid/pass'],
        ['endpoint'=>'https://example.invalid/changed']] as $change) {
        file_put_contents($path,json_encode(['spargo'=>$change+$fixture]));
        try {
            BadgeAdapter::lookup('spargo',$keys,'https://scan.invalid',time(),$send);
            throw new Exception('Invalid kit accepted');
        } catch (BadgeProblem $expected) {}
    }
    echo "PASS three gated profiles, mapping, fixed HTTPS destination and changed kit refusal without network\n";
} finally {
    if(is_file($path)) unlink($path);
    rmdir(BOOTH_PRIVATE_DIR);
}
