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
