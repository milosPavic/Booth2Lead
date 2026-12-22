<?php
declare(strict_types=1);
require_once __DIR__.'/game-rules.php';

function checkPrizes(array $games): void
{
    if (!in_array($games['hands'] ?? 5, [3,5,10,20], true) || !is_array($games['levels'] ?? [])) {
        fail('Check the scoring settings.');
    }
    foreach ($games['levels'] ?? [] as $game => $levels) {
        if (!in_array($game, SHOW_GAMES, true) || !is_array($levels) ||
            !array_is_list($levels) || count($levels) > 10) fail('Check the prize levels.');
        $previous = 0;
        foreach ($levels as $level) {
            $score = $level['score'] ?? null;
            $name = $level['name'] ?? null;
            if (!is_int($score) || $score <= $previous || $score > 10000 ||
                !is_string($name) || !preg_match('/^[^\p{C}]{1,80}$/uD', trim($name)) || trim($name) !== $name) {
                fail('Give each prize a name and a unique winning score from 1 to 10,000.');
            }
            $previous = $score;
        }
    }
}

// A display can finish a visit offline after the editor has changed the prizes.
function rememberPrizes(array $show): void
{
    $cfg = $show['games'] ?? [];
    if (!($cfg['enabled'] ?? true) || (($show['survey']['enabled'] ?? false) &&
        ($show['survey']['placement'] ?? '') === 'only')) return;
    $levels = [];
    foreach ($cfg['levels'] ?? [] as $id => $list) {
        if (!empty($cfg[$id]) && $list) $levels[$id] = $list;
    }
    if (!$levels) return;
    $rules = ['levels'=>$levels,'pairs'=>$cfg['pairs'] ?? 12,'hands'=>$cfg['hands'] ?? 5];
    run('INSERT INTO game_rules(slug,version,body) VALUES (?,?,?)', [$show['slug'],$show['version'],json_encode($rules)]);
}

function prizePoints(string $game, int $value, array $rules): int
{
    // Keep in step with roundPoints. The display reports the outcome, never the award.
    if ($game === 'scratch' && $value >= 0 && $value <= 9) return 10 * ($value + 1);
    if ($game === 'quiz' && $value >= 0 && $value <= 3) return (int)round(100 * $value / 3);
    if ($game === 'reaction' && $value >= 0 && $value <= 3600000)
        return max(10, 100 - intdiv(max(0, $value - 300), 10));
    if (in_array($game, ['differences','productMatch'], true) && $value >= 0 && $value <= 100000)
        return max(10, 100 - 10 * $value);
    if ($game === 'wheel' && $value >= 0 && $value < 10) return [100,30,60,10,80,40,90,20,70,50][$value];
    if ($game === 'puzzle' && $value >= 1) return max(10, min(100, intdiv(12000, $value)));
    if ($game === 'match' && $value >= $rules['pairs']) return (int)round(100 * $rules['pairs'] / $value);
    if ($game === 'twentyOne' && $value >= 0 && $value <= $rules['hands']) return (int)round(100 * $value / $rules['hands']);
    fail('Invalid game result.');
}

function receivePrize(string $slug, int $station, array $data): never
{
    $id = $data['id'] ?? '';
    $visit = $data['visit'] ?? '';
    $version = $data['version'] ?? null;
    $game = $data['game'] ?? '';
    $results = $data['results'] ?? [];
    $uuid = '/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D';
    if (!is_string($id) || !preg_match($uuid, $id) || !is_string($visit) || !preg_match($uuid, $visit) ||
        !is_int($version) || !is_string($game) || !is_array($results) || !array_is_list($results) ||
        !$results || count($results) > 10000) fail('Invalid prize claim.');
    $body = run('SELECT body FROM game_rules WHERE slug=? AND version=?', [$slug,$version])->fetchColumn();
    $rules = $body ? json_decode($body, true) : [];
    $levels = $rules['levels'][$game] ?? [];
    if (!$levels) fail('Unknown prize settings.');
    $total = 0;
    foreach ($results as $value) {
        if (!is_int($value)) fail('Invalid result.');
        $total += prizePoints($game, $value, $rules);
    }
    $earned = null;
    foreach ($levels as $level) {
        if ($level['score'] <= $total) $earned = $level;
    }
    if (!$earned) fail('Winning score not reached.');
    $code = strtoupper(substr(str_replace('-', '', $id), 0, 12));
    $now = time();
    // Retrying the same upload cannot issue a second code or reset a collected prize.
    run('INSERT INTO game_claims (slug,id,code,version,station,visit,game,score,threshold,prize,submitted)
         VALUES (?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=id',
        [$slug,$id,$code,$version,$station,$visit,$game,$total,$earned['score'],$earned['name'],$now]);
    if (!run('SELECT 1 FROM game_claims WHERE slug=? AND id=? AND station=? AND visit=? AND game=? AND version=? AND score=?',
        [$slug,$id,$station,$visit,$game,$version,$total])->fetchColumn()) fail('Claim already exists.',409);
    run('INSERT INTO prize_status(slug,uuid,received) VALUES(?,?,?) ON DUPLICATE KEY UPDATE received=VALUES(received)', [$slug,$data['device'],$now]);
    reply(['ok'=>true]);
}

function listPrizes(string $slug): never
{
    $filter = $_GET['code'] ?? '';
    if (!is_string($filter) || !preg_match('/^[A-F0-9]{0,12}$/D', $filter)) fail('Invalid code.');
    reply(run('SELECT code,station,game,prize,score,threshold,submitted,collected FROM game_claims
        WHERE slug=? AND code LIKE ? ORDER BY submitted DESC,id DESC LIMIT 100', [$slug,$filter.'%'])->fetchAll(PDO::FETCH_ASSOC));
}

function collectPrize(string $slug, array $data): never
{
    $code = $data['code'] ?? '';
    if (!is_string($code) || !preg_match('/^[A-F0-9]{12}$/D', $code)) fail('Invalid code.');
    if (!run('UPDATE game_claims SET collected=? WHERE slug=? AND code=? AND collected IS NULL',
        [time(),$slug,$code])->rowCount()) fail('Already collected or unknown code.', 409);
    reply(['ok'=>true]);
}
