<?php

if (!isset($db)) {
    http_response_code(404);
    exit;
}
// An offline display may still be using a previous version of the questions.
$db->exec('CREATE TABLE IF NOT EXISTS survey_forms(
    slug TEXT NOT NULL, revision TEXT NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL,
    PRIMARY KEY(slug,revision));
    CREATE TABLE IF NOT EXISTS survey_responses(
    slug TEXT NOT NULL, id TEXT NOT NULL, revision TEXT NOT NULL, station INTEGER NOT NULL,
    submitted INTEGER NOT NULL, answers TEXT NOT NULL, PRIMARY KEY(slug,id));
    CREATE INDEX IF NOT EXISTS survey_by_show ON survey_responses(slug, revision, submitted);
    CREATE TABLE IF NOT EXISTS survey_status(
    slug TEXT NOT NULL, uuid TEXT NOT NULL, pending INTEGER DEFAULT 0, received INTEGER,
    PRIMARY KEY(slug, uuid))');

function surveyText($input, int $limit, bool $required = true): string
{
    if (!is_string($input) || ($required && trim($input) === '') || preg_match_all('/./us', $input) > $limit) {
        fail('Check the survey text and required fields.');
    }
    return trim($input);
}

function prepareSurvey(array &$data): void
{
    if (!isset($data['survey'])) {
        return;
    }
    $form = $data['survey'];
    if (!is_array($form) || !is_bool($form['enabled'] ?? null) ||
        !in_array($form['placement'] ?? '', ['only','start','tab','end'], true) ||
        !is_array($form['questions'] ?? null) || !array_is_list($form['questions']) ||
        count($form['questions']) > 20 || count($form['questions']) < 1) {
        fail('Include between 1 and 20 survey questions.');
    }
    $fields = ['title' => surveyText($form['title'] ?? '', 100), 'questions' => []];
    foreach ($form['questions'] as $q) {
        if (!is_array($q) || !in_array($q['type'] ?? '', ['rating','single','multi','text'], true) || !is_bool($q['required'] ?? null)) {
            fail('Invalid survey question.');
        }
        $choices = [];
        if (in_array($q['type'], ['single','multi'], true)) {
            $list = $q['options'] ?? [];
            if (!is_array($list) || !array_is_list($list) || count($list) < 2 || count($list) > 12) {
                fail('Enter 2 to 12 choices.');
            }
            foreach ($list as $label) {
                $choices[] = surveyText($label, 100);
            }
            if (count(array_unique($choices)) !== count($choices)) {
                fail('Each choice must be different.');
            }
        }
        $fields['questions'][] = ['prompt' => surveyText($q['prompt'] ?? '', 240), 'type' => $q['type'], 'required' => $q['required'], 'options' => $choices];
    }
    $data['survey'] = $fields + ['enabled' => $form['enabled'],'placement' => $form['placement'],'revision' => substr(hash('sha256', json_encode($fields)), 0, 32)];
}

function rememberSurvey(array $s): void
{
    $form = $s['survey'] ?? null;
    if (empty($form['enabled'])) {
        return;
    }
    run('INSERT OR IGNORE INTO survey_forms VALUES (?,?,?,?)', [$s['slug'],$form['revision'],$s['version'],json_encode($form)]);
}

function receiveSurvey(string $slug, int $station, array $data): never
{
    $rev = $data['revision'] ?? null;
    $id = $data['id'] ?? null;
    $answers = $data['answers'] ?? null;
    $ts = $data['ts'] ?? null;
    if (!is_string($rev) || !is_string($id) || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D', $id) ||
        !is_int($ts) || $ts < 1 || $ts > 8640000000000000 || !is_array($answers) || !array_is_list($answers)) {
        fail('Invalid survey response.');
    }
    $row = run('SELECT body FROM survey_forms WHERE slug=? AND revision=?', [$slug,$rev])->fetchColumn();
    if (!$row) {
        fail('Unknown survey version.');
    }
    $questions = json_decode($row, true)['questions'];
    if (count($answers) !== count($questions)) {
        fail('Invalid survey response.');
    }
    $clean = [];
    foreach ($questions as $i => $q) {
        $a = $answers[$i];
        if ($a === null || $a === [] || (is_string($a) && trim($a) === '')) {
            if ($q['required']) {
                fail('Please answer the required questions.');
            }
            $clean[] = null;
            continue;
        }
        $valid = match($q['type']) {
            'rating' => is_int($a) && $a >= 1 && $a <= 5,
            'text' => is_string($a),
            'single' => is_int($a) && isset($q['options'][$a]),
            'multi' => is_array($a) && array_is_list($a) && count($a) <= count($q['options']) &&
                      !array_filter($a, fn ($v) => !is_int($v) || !isset($q['options'][$v])) && count(array_unique($a)) === count($a),
        };
        if (!$valid) {
            fail('Invalid survey answer.');
        }
        $clean[] = $q['type'] === 'text' ? surveyText($a, 500) : $a;
    }
    if (!array_filter($clean, fn ($a) => $a !== null)) {
        fail('Answer at least one question.');
    }
    // Only store the answers and display number. Never join a response with a contact or visit.
    run('INSERT OR IGNORE INTO survey_responses VALUES (?,?,?,?,?,?)', [$slug,$id,$rev,$station,$ts,json_encode($clean)]);
    run('INSERT INTO survey_status(slug,uuid,received) VALUES(?,?,?) ON CONFLICT(slug,uuid) DO UPDATE SET received=excluded.received', [$slug,$data['device'],time()]);
    reply(['ok' => true]);
}

function surveyResults(string $slug): never
{
    $s = loadShow($slug);
    $forms = [];
    foreach (run('SELECT revision,body,version FROM survey_forms WHERE slug=? ORDER BY version DESC', [$slug]) as $row) {
        $forms[$row['revision']] = ['form' => json_decode($row['body'], true),'version' => $row['version'],'responses' => []];
    }
    foreach (run('SELECT revision,station,submitted,answers FROM survey_responses WHERE slug=? ORDER BY submitted DESC', [$slug]) as $r) {
        $forms[$r['revision']]['responses'][] = ['station' => $r['station'],'ts' => $r['submitted'],'answers' => json_decode($r['answers'], true)];
    }
    reply(array_values($forms));
}
