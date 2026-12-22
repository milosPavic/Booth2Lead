<?php
declare(strict_types=1);
define('BOOTH_PRIVATE_DIR',sys_get_temp_dir().'/b2l-price-'.bin2hex(random_bytes(8)));
mkdir(BOOTH_PRIVATE_DIR,0700);
require __DIR__.'/../code/site-inquiries.php';
$path=BOOTH_PRIVATE_DIR.'/pricing.json';
try {
    $data=json_decode(file_get_contents(__DIR__.'/../code/devp/pricing.json'),true);
    $data['published']=true;
    $data['plans']['event']['name']='Sample offer';
    $data['plans']['event']['cents']=12345;
    file_put_contents($path,json_encode($data));
    $snap=priceSnapshot('event');
    if(siteTopics()['event']!=='Sample offer'||$snap['cents']!==12345||priceLabel(priceBook()['plans']['event'])!=='$123.45 / event') throw new Exception('Price mismatch');
    foreach (['agency','badge','missing'] as $id) {
        try { priceSnapshot($id); throw new Exception('Missing quote'); }
        catch (LogicException $expected) {}
    }
    echo "PASS shared plan labels, custom prices and quote-only services\n";
} finally { if(is_file($path)) unlink($path); rmdir(BOOTH_PRIVATE_DIR); }
