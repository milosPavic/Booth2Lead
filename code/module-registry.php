<?php
declare(strict_types=1);

// Only the deployed schema can declare a visitor module or its fields.
function visitorModuleDefinitions(): array
{
    static $definitions;
    if (isset($definitions)) return $definitions;
    $schema = json_decode(file_get_contents(__DIR__.'/schema.json'), true, 512, JSON_THROW_ON_ERROR);
    $definitions = [];
    $reserved = ['library','collections','products','product','gallery','media','attract','welcome',
        'branding','settings','sync','modules','analytics','leads','constructor','prototype'];
    foreach ($schema['modules'] as $m) {
        $name = $m['name'];
        if (!preg_match('/^[a-z][a-z0-9-]{0,39}$/D', $name) || in_array($name, $reserved, true))
            throw new RuntimeException('Duplicate or invalid module name.');
        $reserved[] = $name;
        if (empty($m['visitor'])) continue;
        $fields = [];
        foreach ($m['fields'] ?? [] as $f) {
            $key = $f['name'];
            if (!preg_match('/^[a-z][A-Za-z0-9]{0,39}$/D', $key) || isset($fields[$key]) ||
                in_array($key, [$name,'constructor','prototype','submit','elements'], true) ||
                !in_array($f['type'], ['text','textarea'], true)) {
                throw new RuntimeException('Invalid visitor module field.');
            }
            $fields[$key] = array_intersect_key($f, array_flip(['name','type','title','required']));
        }
        $definitions[$name] = ['name'=>$name,'title'=>$m['title'],'icon'=>$m['icon'],'fields'=>array_values($fields)];
    }
    return $definitions;
}

function prepareVisitorModules(array &$s, bool $public = false): void
{
    $input = $s['moduleContent'] ?? [];
    unset($s['moduleContent']);
    if (!is_array($input)) fail('Check the module content.');
    foreach (visitorModuleDefinitions() as $id => $module) {
        $enabled = array_key_exists($id, $s['modules']) ? $s['modules'][$id] : false;
        if (!is_bool($enabled)) fail('Check the module settings.');
        if ($public && !$enabled) continue;
        $values = $input[$id] ?? [];
        if (!is_array($values)) fail('Check the module content.');
        if ($id==='map') {
            if ($values) $s['moduleContent'][$id] = mapSettings($values);
            if ($enabled && empty($values)) fail('Choose a map image and place a pin.');
            continue;
        }
        foreach ($module['fields'] as $field) {
            $key = $field['name'];
            $value = $values[$key] ?? '';
            $limit = $field['type'] === 'textarea' ? 500 : 95;
            if (!is_string($value) || mb_strlen($value, 'UTF-8') > $limit ||
                (!$public && $enabled && !empty($field['required']) && trim($value) === '')) {
                fail('Check the fields for '.$module['title'].'.');
            }
            if (trim($value) !== '') $s['moduleContent'][$id][$key] = trim($value);
        }
    }
}

// Open counts belong to anonymous visit snapshots only. Ignore obsolete tabs
// from a disconnected kiosk without rejecting the rest of its saved visit.
function normalizeModuleOpens(array &$visit): void
{
    $counters = $visit['moduleOpens'] ?? [];
    unset($visit['moduleOpens']);
    if ($visit['kind'] !== 'analytics' || empty($visit['tracking']) || !is_array($counters)) return;
    foreach (array_merge(['products','gallery','games','survey'], array_keys(visitorModuleDefinitions())) as $id) {
        $value = $counters[$id] ?? null;
        if (is_int($value) && $value > 0 && $value <= 100000) $visit['moduleOpens'][$id] = $value;
    }
}

// The map references existing IDs only. A pin is measured against the
// original picture, independent of orientation or display resolution.
function mapSettings(array $values): array
{
    $seen = [];
    $remaining = 250;
    return mapLevelSettings($values, 1, $seen, $remaining);
}

function mapLevelSettings(array $values, int $depth, array &$seen, int &$remaining): array
{
    $id = static fn($v)=>is_string($v) && preg_match('/^[a-zA-Z0-9_-]{1,80}$/D',$v);
    $coordinate = static fn($n)=>(is_float($n)||is_int($n)) && is_finite($n) && $n>=0 && $n<=100;
    $imageId = $values['imageId'] ?? null;
    $collectionId = $values['collectionId'] ?? '';
    $label = static function ($input, int $max): string {
        if (!is_string($input) || mb_strlen($input, 'UTF-8') > $max || preg_match('/[\x00-\x1f]/u',$input))
            fail('Check the map and point names.');
        return trim($input);
    };
    $title = $label($values['title'] ?? '', 32);
    foreach (['pulse','clickEffect'] as $effect) {
        if (array_key_exists($effect,$values) && !is_bool($values[$effect])) fail('Check map effects.');
    }
    $input = $values['pins'] ?? null;
    $sections = $values['sections'] ?? [];
    if ((!$id($imageId) && !($depth>1 && $imageId==='')) || ($collectionId!=='' && !$id($collectionId)) ||
        !is_array($input) || !array_is_list($input) || !is_array($sections) || !array_is_list($sections) ||
        (!$input && !$sections) || count($sections)>250 || count($input)>$remaining)
        fail('Choose a map and add up to 250 locations across its sections.');
    $remaining -= count($input);
    $meta = [];
    if ($depth>1) {
        $key = $values['id'] ?? '';
        if (!$id($key) || isset($seen[$key]) || $title==='' || !$coordinate($values['x'] ?? null) || !$coordinate($values['y'] ?? null))
            fail('Each section needs a unique ID, title and position.');
        $seen[$key] = true;
        $meta = ['id'=>$key, 'x'=>round($values['x'],4), 'y'=>round($values['y'],4)];
    }
    if ($sections) {
        if ($depth>=3) fail('Use up to three map levels.');
        foreach ($sections as $section) {
            if (!is_array($section)) fail('Check the map section.');
            $meta['sections'][] = mapLevelSettings($section,$depth+1,$seen,$remaining);
        }
    }
    $pins = [];
    foreach ($input as $pin) {
        $productId = $pin['productId'] ?? null;
        $name = $label($pin['label'] ?? '', 64);
        if (!$id($productId) || !$coordinate($pin['x'] ?? null) || !$coordinate($pin['y'] ?? null))
            fail('Each map pin needs a product and a position on the image.');
        $tags = $label($pin['tags'] ?? '', 160);
        $pins[] = ['productId'=>$productId,'label'=>$name,'x'=>round($pin['x'],4),'y'=>round($pin['y'],4)]
            + ($tags!=='' ? ['tags'=>$tags] : []);
    }
    if ($depth===1) $meta += ['pulse'=>$values['pulse'] ?? false,'clickEffect'=>$values['clickEffect'] ?? false];
    return ['title'=>$title,'imageId'=>$imageId,'collectionId'=>$collectionId,'pins'=>$pins] + $meta;
}
