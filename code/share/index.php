<?php
declare(strict_types=1);
header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('Referrer-Policy: no-referrer');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow, noarchive');
function problem(int $code = 404, string $message = 'This link is unavailable or has expired.'): never
{
    http_response_code($code);
    header('Content-Type: text/plain; charset=UTF-8');
    exit($message);
}
function h(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
set_exception_handler(fn (Throwable $e) => problem(503, 'Please try again later.'));
$token = $_GET['id'] ?? '';
$local = in_array($_SERVER['REMOTE_ADDR'], ['127.0.0.1','::1'], true);
if (!$local && (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS'] === 'off')) {
    problem(403);
}
if (!is_string($token) || !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/D', $token)) {
    problem();
}
require_once dirname(__DIR__).'/storage.php';
require_once dirname(__DIR__).'/show-files.php';
require_once dirname(__DIR__).'/database.php';
$db = boothDatabase();
$q = $db->prepare('SELECT d.slug,r.uuid,d.expires,d.max_downloads,d.snapshot FROM deliveries d JOIN show_routes r ON r.slug=d.slug WHERE d.token=? AND d.expires>?');
$q->execute([$token,time()]);
$row = $q->fetch(PDO::FETCH_ASSOC);
$q->closeCursor();
if (!$row || (getenv('B2L_SHOW') && getenv('B2L_SHOW') !== $row['slug'])) {
    problem();
}
$snapshot = json_decode($row['snapshot'], true);
$items = $snapshot['items'];
$download = $_SERVER['REQUEST_METHOD'] === 'POST';
$preview = isset($_GET['photo']);
if ($download || $preview) {
    if ($preview && $download) {
        problem();
    }
    $idx = $download ? ($_POST['item'] ?? '') : $_GET['photo'];
    if (!is_string($idx) || !ctype_digit($idx) || !isset($items[(int)$idx])) {
        problem();
    }
    $i = (int)$idx;
    $item = $items[$i];
    $src = $preview ? ($item['photo'] ?? '') : ($item['src'] ?? '');
    if (preg_match('/^api\.php\?file=([0-9a-f]{32}\.(jpg|png|webp|pdf|mp4|webm))$/D', $src, $m)) {
        $dir = showMediaFolder($row['uuid']);
        $path = $dir.'/'.$m[1];
        if (is_link($dir) || is_link(dirname($dir)) || is_link($path)) problem();
    } elseif (preg_match('~^assets/([a-z0-9-]+\.(jpg|png|webp|pdf|mp4|webm))$~D', $src, $m)) {
        $path = dirname(__DIR__).'/assets/'.$m[1];
    } else {
        problem();
    }
    if (!is_file($path)) {
        problem();
    }
    $mime = ['jpg' => 'image/jpeg','png' => 'image/png','webp' => 'image/webp','pdf' => 'application/pdf','mp4' => 'video/mp4','webm' => 'video/webm'][$m[2]];
    if ($preview && !str_starts_with($mime, 'image/')) {
        problem();
    }
    if ($preview) {
        // Repeated cover requests should not stream the original full-resolution upload.
        $key = hash('sha256', $row['uuid'].'/'.$src);
        $thumb = BOOTH_PRIVATE_DIR ? BOOTH_PRIVATE_DIR.'/previews/'.$key.'.jpg' : null;
        if ($thumb && !is_file($thumb) && extension_loaded('gd')) {
            ensureFolder(dirname($thumb));
            $dimensions = @getimagesize($path);
            if ($dimensions && $dimensions[0] * $dimensions[1] <= 18000000 && filesize($path) <= 12582912) {
                $loader = ['jpg' => 'imagecreatefromjpeg','png' => 'imagecreatefrompng','webp' => 'imagecreatefromwebp'][$m[2]];
                $image = function_exists($loader) ? @$loader($path) : false;
                if ($image) {
                    $scale = min(1, 640 / max($dimensions[0], $dimensions[1]));
                    $scaled = imagescale($image, max(1, (int)($dimensions[0] * $scale)), max(1, (int)($dimensions[1] * $scale)));
                    if ($scaled) {
                        imagejpeg($scaled, $thumb, 82);
                    }
                }
            }
        }
        if ($thumb && is_file($thumb)) {
            $path = $thumb;
            $mime = 'image/jpeg';
        } elseif (filesize($path) > 1500000) {
            problem();
        }
    }
    if ($download) {
        $db->beginTransaction();
        $claim = $db->prepare('INSERT IGNORE INTO download_counts(token,item,uses) VALUES (?,?,0)');
        $claim->execute([$token,$i]);
        $claim = $db->prepare('UPDATE download_counts SET uses=uses+1 WHERE token=? AND item=? AND uses<(SELECT max_downloads FROM deliveries WHERE token=? AND expires>?)');
        $claim->execute([$token,$i,$token,time()]);
        $ok = $claim->rowCount() === 1;
        $db->commit();
        if (!$ok) {
            problem(429, 'This file has reached its download limit.');
        }
        $filename = preg_replace('~[^\pL\pN\-_. ]+~u', '-', $item['title']).'.'.$m[2];
        header("Content-Disposition: attachment; filename=\"material.".$m[2]."\"; filename*=UTF-8''".rawurlencode($filename));
    }
    header('Content-Type: '.$mime);
    header('Content-Length: '.filesize($path));
    readfile($path);
    exit;
}
if (!in_array($_SERVER['REQUEST_METHOD'], ['GET','HEAD'], true)) {
    problem(405);
}
header('Content-Type: text/html; charset=UTF-8');
?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Your materials · <?=h($snapshot['company'])?></title>
<link rel="stylesheet" href="./share.css"></head><body><main>
<header><strong><?=h($snapshot['company'])?></strong><span><?=h($snapshot['show'])?></span></header>
<h1>Your selection</h1><p>Available until <?=gmdate('j M Y, H:i', $row['expires'])?> UTC · Up to <?=(int)$row['max_downloads']?> downloads per file.</p>
<?php foreach ($items as $i => $item):?>
<article>
<?php if (!empty($item['photo'])): ?><img alt="" loading="lazy" src="?id=<?=h($token)?>&amp;photo=<?=$i?>"><?php endif;?>
<div><small><?=h(strtoupper($item['kind']))?></small><h2><?=h($item['title'])?></h2>
<?php foreach (['subtitle','description','specs'] as $field) {
    if (!empty($item[$field])): ?><p><?=h($item[$field])?></p><?php endif;
}?></div>
<?php if ($item['kind'] !== 'product'): ?>
<form method="post"><button name="item" value="<?=$i?>">Download ↓</button></form>
<?php elseif (!empty($item['url']) && str_starts_with($item['url'], 'https://')):?>
<a href="<?=h($item['url'])?>" rel="noreferrer noopener" target="_blank">View product ↗</a>
<?php endif;?>
</article>
<?php endforeach;?>
<footer>This link is private. Anyone with the link can view these materials until it expires.</footer>
</main></body></html>
