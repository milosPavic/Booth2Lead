<?php
declare(strict_types=1);

// The operator installs vendor-approved JSON mappings outside the document root.
// Never load an endpoint, response path or mapping from a visitor or editor payload.
final class BadgeKit
{
    public static function read(string $id): ?array
    {
        if (!defined('BOOTH_PRIVATE_DIR') || !BOOTH_PRIVATE_DIR) return null;
        $path = BOOTH_PRIVATE_DIR.'/badge-kits.json';
        if (!is_file($path) || is_link($path)) return null;
        $kit = json_decode((string)file_get_contents($path),true)[$id] ?? null;
        if (!is_array($kit) || ($kit['approved'] ?? false) !== true) return null;
        $url = $kit['endpoint'] ?? '';
        if (!is_string($url) || !filter_var($url,FILTER_VALIDATE_URL) ||
            parse_url($url, PHP_URL_SCHEME)!=='https' || parse_url($url,PHP_URL_USER)!==null ||
            parse_url($url, PHP_URL_FRAGMENT)!==null || parse_url($url,PHP_URL_QUERY)!==null ||
            ($kit['host'] ?? '') !== parse_url($url,PHP_URL_HOST)) return null;
        $params = $kit['request'] ?? [];
        if (!is_array($params) || count($params)!==3 ||
            !isset($params['barcode'],$params['event'],$params['token'])) return null;
        foreach ($params as $field) if (!is_string($field) || !preg_match('/^[a-zA-Z][\w.-]{0,79}$/D',$field)) return null;
        if (count(array_unique($params))!==3 || empty($kit['response']) || !is_array($kit['response'])) return null;
        foreach ($kit['response'] as $field=>$name) {
            if (!is_string($name) || !preg_match('/^[\w.-]{1,150}$/D',$name) ||
                !in_array($field,['badge_id','email','first','last','company','job_title','address_1','address_2','city','state','zipcode','country','phone'],true)) return null;
        }
        return $kit;
    }

    public static function lookup(string $id, array $keys, string $raw, callable $send): array
    {
        $kit = self::read($id);
        if (!$kit || !hash_equals(hash('sha256',json_encode($kit)), $keys['mapVersion'] ?? ''))
            throw new BadgeProblem('This event kit is missing or changed. Review the connection in the editor.');
        $params = [];
        foreach ($kit['request'] as $key=>$field) {
            $params[$field] = $key === 'barcode' ? $raw : ($keys[$key] ?? '');
            if ($params[$field] === '') throw new BadgeProblem('Missing event credentials.');
        }
        $response = $send($kit['endpoint'],$params);
        $record = [];
        foreach ($kit['response'] as $key=>$path) {
            $value = $response;
            foreach (explode('.',$path) as $part) $value = is_array($value) ? ($value[$part] ?? null) : null;
            if (is_string($value) || is_int($value)) $record[$key] = (string)$value;
        }
        return $record;
    }
}
