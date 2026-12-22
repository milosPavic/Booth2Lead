<?php
declare(strict_types=1);

function priceBook(): array
{
    static $book;
    if (isset($book)) return $book;
    $private = defined('BOOTH_PRIVATE_DIR') && BOOTH_PRIVATE_DIR ? BOOTH_PRIVATE_DIR.'/pricing.json' : '';
    $path = $private && is_file($private) ? $private : __DIR__.'/devp/pricing.json';
    $data = json_decode(file_get_contents($path),true,512,JSON_THROW_ON_ERROR);
    if (!is_bool($data['published'] ?? null) || ($data['currency'] ?? '') !== 'USD' ||
        empty($data['plans']) || empty($data['addons'])) throw new RuntimeException('Check pricing configuration.');
    foreach (['plans','addons'] as $type) foreach ($data[$type] as $key=>$entry) {
        if (strlen($entry['name'] ?? '')>50 || !preg_match('/^[a-z][a-z0-9-]{0,22}$/D',$key) || empty($entry['name']) ||
            !in_array($entry['unit'] ?? '',['event','year','project','screen'],true) ||
            !array_key_exists('cents',$entry) ||
            (isset($entry['cents']) && (!is_int($entry['cents']) || $entry['cents']<0)) ||
            (isset($entry['screens']) && (!is_int($entry['screens']) || $entry['screens']<1)))
            throw new RuntimeException('Invalid price book entry.');
    }
    return $book = $data;
}

// Store this snapshot with a future order. Never recompute historical prices.
function priceSnapshot(string $id): array
{
    $book = priceBook();
    if (!$book['published']) throw new LogicException('Pricing is pending approval.');
    $entry = $book['plans'][$id] ?? $book['addons'][$id] ?? null;
    if (!isset($entry['cents']) || !empty($entry['from'])) throw new LogicException('Quote required.');
    return ['id'=>$id,'currency'=>$book['currency'],'cents'=>$entry['cents'],'unit'=>$entry['unit'],
        'screens'=>$entry['screens'] ?? null,'name'=>$entry['name']];
}

function priceLabel(array $entry): string
{
    $book = priceBook();
    if (!$book['published'] && PHP_SAPI!=='cli' &&
        !(PHP_SAPI==='cli-server' && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1','::1'],true))) return 'Request a quote';
    if (!isset($entry['cents'])) return 'By quote';
    return (!empty($entry['from'])?'From ':'').'$'.number_format($entry['cents']/100,$entry['cents']%100 ? 2 : 0).' / '.$entry['unit'];
}
