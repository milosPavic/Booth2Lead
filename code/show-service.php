<?php

declare(strict_types=1);
require_once __DIR__.'/game-rules.php';

// The editor, the import tool and legacy device operations share the catalog format.
if (!isset($db)) { http_response_code(404); exit; }
require __DIR__.'/display-access.php';
require __DIR__.'/contact-forms.php';
require __DIR__.'/delivery.php';
require __DIR__.'/phone-service.php';
require __DIR__.'/badge-service.php';

function run($sql, $args = [])
{
    global $db;
    $r = $db->prepare($sql);
    $r->execute($args);
    return $r;
}
// Read legacy labels without changing the stored show until its owner saves it.
function withCollections(array $show): array
{
    if (!isset($show['collections'])) {
        $groups = [];
        foreach ($show['media'] as $item) {
            $name = trim($item['category'] ?? '');
            if ($name === '') {
                continue;
            }
            $id = 'group-'.substr(hash('sha256', $name), 0, 16);
            $groups[$id] ??= ['id' => $id, 'title' => $name, 'description' => '', 'visible' => true,
                'cover' => '', 'icon' => '', 'items' => []];
            $groups[$id]['items'][] = $item['id'];
        }
        $show['collections'] = array_values($groups);
    }
    foreach ($show['media'] as $i => $item) {
        unset($show['media'][$i]['category']);
    }
    $show['home'] ??= ($show['slug'] === 'milan-2027' && $show['version'] === 1 && $show['collections']) ? 'collections' : 'media';
    // Keep example content limited to the original, unedited showroom.
    if ($show['slug'] === 'milan-2027' && $show['version'] === 1 && $show['company'] === 'Forma Studio' &&
        !isset($show['products']) && array_column($show['media'], 'id') === ['demo-0','demo-1','demo-2','demo-3','demo-4','demo-5']) {
        $show['games'] = ['puzzle' => true,'match' => true,'items' => ['demo-0','demo-2','demo-4','demo-5']];
        $show['products'] = [];
        foreach ([
            ['linea','Linea Armchair','Lounge seating','A sculpted lounge chair with a deep seat and a warm orange finish.',"Upholstery — Woven fabric\nBase — Solid wood",['demo-0','demo-1','demo-3']],
            ['halo','Halo Pendant','Lighting','A pendant that brings a soft pool of light to the table.',"Mount — Ceiling\nLight — Warm white",['demo-2','demo-3']],
            ['shell','Shell Chair','Dining seating','A compact chair with a curved back for dining and meeting spaces.',"Seat — Moulded shell\nBase — Four legs",['demo-4','demo-5']]
        ] as [$id,$title,$subtitle,$description,$specs,$items]) {
            $show['products'][] = compact('id', 'title', 'subtitle', 'description', 'specs', 'items') + ['visible' => true,'cover' => ''];
        }
    }
    // Offer the card game only in the bundled sample. Client shows opt in.
    if ($show['slug'] === 'milan-2027' && $show['company'] === 'Forma Studio' &&
        ($show['games']['items'] ?? []) === ['demo-0','demo-2','demo-4','demo-5'] && !isset($show['games']['sources'])) {
        $show['games']['twentyOne'] ??= true;
    }
    // Older editor and kiosk builds read .stations.length. Empty arrays keep them
    // compatible and discard obsolete device assignments without touching visibility.
    foreach (['collections','products'] as $key) {
        if (!is_array($show[$key] ?? null)) {
            continue;
        }
        foreach ($show[$key] as $index => $entry) {
            if (is_array($entry)) {
                $show[$key][$index]['stations'] = [];
            }
        }
    }
    return $show;
}

function artworkIndex(): array
{
    static $index = null;
    return $index ??= json_decode(file_get_contents(__DIR__.'/collection-index.json'), true, 512, JSON_THROW_ON_ERROR);
}
function artwork(array $keys): array
{
    $entries = [];
    if (!$keys) {
        return $entries;
    }
    $index = artworkIndex();
    $handle = fopen(__DIR__.'/collection-art.dat', 'rb');
    foreach (array_unique($keys) as $k) {
        if (!is_string($k) || !isset($index[$k])) {
            continue;
        }
        [$offset,$length] = $index[$k];
        fseek($handle, $offset);
        $entries[$k] = fread($handle, $length);
    }
    fclose($handle);
    return $entries;
}
function withArtwork(array $s): array
{
    // Only render artwork from the packaged, trusted SVG registry.
    unset($s['collectionArt']);
    $keys = array_filter(array_column($s['collections'], 'icon'));
    if ($keys) {
        $s['collectionArt'] = artwork($keys);
    }
    return $s;
}
// Walk parent links independently of the order in which the editor sent the rows.
function collectionPath(array $row, array $index): array
{
    $path = [];
    while (true) {
        $id = $row['id'];
        if (isset($path[$id])) {
            fail('A collection cannot contain itself.');
        }
        $path[$id] = $row;
        if (count($path) > BOOTH_MAX_COLLECTION_DEPTH) {
            fail('Collections can have up to '.BOOTH_MAX_COLLECTION_DEPTH.' levels.');
        }
        $parent = array_key_exists('parentId', $row) ? $row['parentId'] : '';
        if ($parent === '') {
            return $path;
        }
        if (!is_string($parent) || !isset($index[$parent])) {
            fail('Choose an existing parent collection.');
        }
        $row = $index[$parent];
    }
}

function publicCatalog(array $s, bool $forDisplay = true): array
{
    unset($s['contactFormHistory'], $s['gameImages'], $s['games']['uploads']);
    if (($s['games']['enabled'] ?? true) === false) {
        unset($s['games']);
    }
    if (empty($s['modules']['checkin'])) {
        unset($s['checkin']);
    } elseif (!empty($s['checkin']['askProfile'])) {
        $s['checkin']['fields'] = leadProfileFields();
    }
    if (empty($s['modules']['badge'])) {
        unset($s['prefix']);
    }
    if (empty($s['survey']['enabled'])) {
        unset($s['survey']);
    }
    unset($s['availableKits'],$s['showId'],$s['showCode'],$s['importQueue'],$s['mailEnabled'],$s['savedBadges'],$s['badgeStations']);
    unset($s['phoneReady']);
    $s['phoneEntry'] ??= true;
    if (!activeBadge($s)) {
        unset($s['badgeProfile']);
    }
    if ($forDisplay && ($s['survey']['placement'] ?? '') === 'only') {
        // A dedicated survey display downloads only its branding and questions.
        $s['collections'] = $s['media'] = $s['products'] = [];
        unset($s['games'],$s['collectionArt'],$s['branding']['backgroundImage'],$s['branding']['backgroundMediaId']);
        $s['modules'] = ['basket' => false,'checkin' => false,'badge' => false,'analytics' => false];
        $s['attract'] = ['mode' => 'welcome','mediaId' => '','seconds' => $s['attract']['seconds'] ?? 120]
            + array_intersect_key($s['attract'] ?? [], ['promptAfter' => true]);
    }
    if (empty($s['modules']['businesscard'])) {
        unset($s['businessCard']);
    }
    prepareVisitorModules($s, true);
    $s['delivery'] = ['mode' => (($s['delivery']['mode'] ?? 'staff') === 'auto') ? 'auto' : 'staff'];
    foreach ($s['media'] as &$file) {
        unset($file['filename']);
    }
    unset($file);
    $assigned = $allowed = $groups = $assignedProducts = $allowedProducts = [];
    $productIds = array_column(array_filter($s['products'] ?? [], fn ($p) => !empty($p['visible'])), 'id');
    $visible = array_values(array_filter($s['media'], fn ($m) => !empty($m['visible'])));
    $itemIds = array_column($visible, 'id');
    $index = array_column($s['collections'], null, 'id');
    $included = [];
    foreach ($s['collections'] as $c) {
        foreach ($c['items'] as $id) {
            $assigned[$id] = true;
        }
        foreach ($c['products'] ?? [] as $id) {
            $assignedProducts[$id] = true;
        }
        $path = collectionPath($c, $index);
        if (in_array(false, array_column($path, 'visible'), true) ||
            (empty($s['modules']['map']) && in_array(true, array_column($path, 'moduleOnly'), true))) {
            continue;
        }
        $c['items'] = array_values(array_intersect($c['items'], $itemIds));
        $c['products'] = array_values(array_intersect($c['products'] ?? [], $productIds));
        foreach ($c['products'] as $id) {
            $allowedProducts[$id] = true;
        }
        if (!$c['items'] && !$c['products']) {
            continue;
        }
        foreach ($c['items'] as $id) {
            $allowed[$id] = true;
        }
        // Preserve empty parents as navigation steps. Never copy a child's memberships.
        $groups[$c['id']] = $c;
        $included += $path;
    }
    $visibleGroups = [];
    foreach ($s['collections'] as $c) {
        $id = $c['id'];
        if (isset($included[$id])) {
            $visibleGroups[] = $groups[$id] ?? array_replace($c, ['items' => [], 'products' => []]);
        }
    }
    $s['collections'] = $visibleGroups;
    if (isset($s['branding']['customFonts'])) {
        $b = $s['branding'];
        $selected = [$b['headingFont'], $b['subtitleFont'], $b['bodyFont']];
        $s['branding']['customFonts'] = array_values(array_filter($b['customFonts'], fn ($font) => in_array($font['id'], $selected, true)));
    }
    // Only explicitly selected, games-only photos go to the display. Keep them
    // separate from the gallery, products, collections and downloadable items.
    $gameImages = [];
    if ($forDisplay && isset($s['games'])) {
        $used = [];
        foreach (SHOW_GAMES as $id) {
            if (empty($s['games'][$id])) continue;
            $source = $s['games']['sources'][$id] ?? null;
            $ids = $source ? ($source['mode'] === 'choose' ? $source['items'] : [])
                : (!in_array($id,['puzzle','match'],true) ? [] : ($s['games']['items'] ?? []));
            foreach ($ids as $mediaId) $used[$mediaId] = true;
        }
        foreach ($s['media'] as $m) {
            if (!empty($m['gamesOnly']) && empty($m['visible']) && $m['type'] === 'image' && isset($used[$m['id']])) {
                $gameImages[] = array_intersect_key($m, array_flip(['id','src','title','type','gamesOnly']));
            }
        }
        if ($gameImages) $s['gameImages'] = $gameImages;
    }
    $s['media'] = array_values(array_filter($visible, fn ($m) =>
        isset($allowed[$m['id']]) || ($s['home'] === 'media' && !isset($assigned[$m['id']]))));
    $mediaIds = array_column($s['media'], 'id');
    if (isset($s['branding']['backgroundMediaId']) && !in_array($s['branding']['backgroundMediaId'], $mediaIds, true)) {
        $s['branding']['backgroundMediaId'] = '';
    }
    if (isset($s['games'])) {
        $gameIds = array_merge($mediaIds, array_column($gameImages, 'id'));
        // Legacy clients expect an items array even when new shows use separate pools.
        $s['games']['items'] = array_values(array_intersect($s['games']['items'] ?? [], $gameIds));
        foreach ($s['games']['sources'] ?? [] as $name => $source) {
            $s['games']['sources'][$name]['items'] = $source['mode'] === 'choose'
                ? array_values(array_intersect($source['items'], $gameIds)) : [];
        }
    }
    $products = [];
    foreach ($s['products'] ?? [] as $p) {
        if ($p['visible'] && (!isset($assignedProducts[$p['id']]) || isset($allowedProducts[$p['id']]))) {
            unset($p['importKey'],$p['url']);
            $p['items'] = array_values(array_intersect($p['items'], $mediaIds));
            $products[] = $p;
        }
    }
    $s['products'] = $products;
    if (!empty($s['modules']['map'])) {
        $members = [];
        foreach ($visibleGroups as $group) {
            foreach (collectionPath($group,$index) as $key=>$ancestor) {
                $members[$key] ??= [];
                $members[$key] += array_fill_keys($group['products'] ?? [],true);
            }
        }
        $pictures = array_column($s['media'],'type','id');
        $visibleMap = static function(array $map,array $ids) use (&$visibleMap,$members,$pictures): ?array {
            if ($map['imageId']!=='' && ($pictures[$map['imageId']] ?? '')!=='image') return null;
            if ($map['collectionId']!=='') $ids = array_intersect_key($ids,$members[$map['collectionId']] ?? []);
            $map['pins'] = array_values(array_filter($map['pins'],fn($pin)=>isset($ids[$pin['productId']])));
            $children = [];
            foreach ($map['sections'] ?? [] as $section) {
                $child = $visibleMap($section,$ids);
                if ($child) $children[] = $child;
            }
            if (isset($map['sections'])) $map['sections'] = $children;
            return $children || $map['pins'] ? $map : null;
        };
        $map = $visibleMap($s['moduleContent']['map'],array_fill_keys(array_column($products,'id'),true));
        if (!$map) {
            $s['modules']['map'] = false;
            unset($s['moduleContent']['map']);
        } else $s['moduleContent']['map'] = $map;
    }
    if (isset($s['attract'])) {
        $loop = &$s['attract'];
        if ($loop['mode'] !== 'video' || $loop['mediaId'] !== '') {
            $loop['src'] = $loop['filename'] = '';
        }
        if ($loop['mode'] !== 'video') $loop['mediaId'] = '';
        if ($loop['mediaId'] !== '' && !in_array($loop['mediaId'], array_column($s['media'], 'id'), true)) {
            $loop['mode'] = 'welcome';
            $loop['mediaId'] = '';
        }
        unset($loop);
    }
    return withArtwork($s);
}
function loadShow($slug)
{
    $s = run('SELECT body FROM shows WHERE slug=?', [$slug])->fetchColumn();
    if (!$s) {
        fail('Show not found', 404);
    }
    return withCollections(showDraft($slug,$s));
}

// Only the editor and the offline import may prepare a pre-publication show.
function prepareLegacyPublication(array $show): void
{
    requirePublisher();
    $dir = showContentFolder($show['slug']);
    $active = readShowJson($dir.'/app.json');
    $version = (int)$show['version'];
    $base = $dir.'/versions/'.$version;
    if (!empty($active['published']) && $active['version'] === $version &&
        is_file($base.'/catalog.json') && is_file($base.'/files.json')) return;
    publishAppSettings(publicCatalog(withCollections($show)));
}
