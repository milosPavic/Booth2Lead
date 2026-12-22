<?php
declare(strict_types=1);
require_once __DIR__.'/game-rules.php';

// Reuse the exact game settings for the version that produced each offline score.
function leaderboardGames(array $show): array
{
    if (empty($show['modules']['leaderboard']) || !($show['games']['enabled'] ?? true) ||
        (!empty($show['survey']['enabled']) && ($show['survey']['placement'] ?? '') === 'only')) return [];
    return array_values(array_filter(SHOW_GAMES, fn($id) => !empty($show['games'][$id])));
}

function receiveScore(array $show, int $station, array $data): never
{
    $id = $data['id'] ?? '';
    $game = $data['game'] ?? '';
    $version = $data['version'] ?? null;
    $name = $data['name'] ?? '';
    $value = $data['value'] ?? null;
    if (!is_string($id) || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D', $id) ||
        !is_string($game) || !is_int($version) || !is_int($value) || $value < 0 ||
        !is_string($name) || !preg_match("/^\\p{L}[\\p{L}\\p{M}0-9 '-]{0,15}(?: \\p{L}\\.)?$/uD", $name)) {
        fail('Invalid leaderboard entry.');
    }
    $slug = $show['slug'];
    $dir = showLiveFolder($slug);
    $rules = readShowJson(showContentFolder($slug).'/rules/'.$version.'.json') ?? [];
    if (!in_array($game, $rules['ranked'] ?? [], true)) fail('Invalid leaderboard settings.');
    // Retire a pending score if the organizer turned off the board or its game.
    if (!in_array($game, leaderboardGames($show), true)) reply(['ok'=>true,'skipped'=>true]);
    if ($game === 'twentyOne') {
        $ties = $data['ties'] ?? null;
        if (!is_int($ties) || $ties < 0 || $value + $ties > $rules['hands'] ||
            $value <= $rules['hands'] - $ties - $value) fail('A winning round is required.');
    }
    $score = prizePoints($game, $value, $rules);
    // A random, per-game key lives only for this visit. It has no contact or analytics ID.
    $ok = withFileLock($dir.'/leaderboard.lock', LOCK_EX, function () use ($dir,$id,$station,$version,$game,$name,$score) {
        $path = $dir.'/scores/'.$id.'.json';
        $old = readShowJson($path);
        if ($old && ($old['station'] !== $station || $old['game'] !== $game)) return false;
        $row = $old;
        if (!$old || $old['score'] < $score) {
            $row = compact('id','station','version','game','name','score') + ['submitted'=>time()];
            writeShowJson($path, $row);
        }
        // Also repair a retry after an interruption between the two writes.
        $top = leaderboardIndex($dir);
        $next = $top;
        addStanding($next, $row);
        if ($top !== $next) writeShowJson($dir.'/leaderboard.json', $next);
        return true;
    });
    if (!$ok) fail('Score already exists.',409);
    reply(['ok'=>true]);
}

function addStanding(array &$top, array $row): void
{
    $game = $row['game'];
    $rows = $top[$game] ?? [];
    $rows[$row['id']] = array_intersect_key($row,array_flip(['name','score','submitted']));
    // High scores can only improve. Updating the top eight never needs a full scan.
    uksort($rows, static fn($a,$b) => ($rows[$b]['score'] <=> $rows[$a]['score'])
        ?: ($rows[$a]['submitted'] <=> $rows[$b]['submitted']) ?: strcmp($a,$b));
    $top[$game] = array_slice($rows,0,8,true);
}
function leaderboardIndex(string $dir): array
{
    $path = $dir.'/leaderboard.json';
    try { $index = readShowJson($path); }
    catch (JsonException $e) { $index = null; }
    if ($index !== null) return $index;
    // Rebuild once on first use or after the small derived file was lost.
    $top = [];
    foreach (glob($dir.'/scores/*.json') as $file) {
        $row = readShowJson($file);
        if ($row) addStanding($top,$row);
    }
    writeShowJson($path,$top);
    return $top;
}
function readLeaderboard(array $show): never
{
    $dir = showLiveFolder($show['slug']);
    $games = leaderboardGames($show);
    $top = [];
    if ($games) {
        try {
            $top = withFileLock($dir.'/leaderboard.lock',LOCK_SH,fn() => readShowJson($dir.'/leaderboard.json'));
        } catch (JsonException $e) { $top = null; }
        if ($top === null) $top = withFileLock($dir.'/leaderboard.lock',LOCK_EX,fn() => leaderboardIndex($dir));
    }
    $boards = [];
    foreach ($games as $game) {
        $boards[$game] = array_map(fn($row) => ['name'=>$row['name'],'score'=>$row['score']],
            array_values($top[$game] ?? []));
    }
    reply(['boards'=>(object)$boards,'version'=>$show['version'],'time'=>time()]);
}
