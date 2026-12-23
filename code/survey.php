<?php

declare(strict_types=1);
// An offline display may still be using a previous version of the questions.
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
        !in_array($form['channel'] ?? 'kiosk', ['kiosk','phone','both'], true) ||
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
    $data['survey'] = $fields + ['channel'=>$form['channel'] ?? 'kiosk','enabled' => $form['enabled'],'placement' => $form['placement'],'revision' => substr(hash('sha256', json_encode($fields)), 0, 32)];
}

function rememberSurvey(array $s): void
{
    requirePublisher();
    $form = $s['survey'] ?? null;
    if (empty($form['enabled'])) {
        return;
    }
    $root = showContentFolder($s['slug']);
    $revision = $form['revision'];
    if (!is_string($revision) || !preg_match('/^[a-f0-9]{32}$/D',$revision))
        throw new RuntimeException('Invalid survey revision.');
    $path = $root.'/forms/'.$revision.'.json';
    withFileLock(showLiveFolder($s['slug']).'/forms.lock', LOCK_EX, static function () use ($path,$s,$form) {
        $old = readShowJson($path);
        if ($old) {
            // Placement may change while the questions stay identical.
            if ($old['form']['questions'] !== $form['questions'] || $old['form']['title'] !== $form['title'])
                throw new RuntimeException('Conflicting survey revision.');
            return;
        }
        writeShowJson($path,['version'=>(int)$s['version'],'form'=>$form]);
    });
}

function receiveSurvey(string $slug, int $station, array $data): never
{
    $rev = $data['revision'] ?? null;
    $id = $data['id'] ?? null;
    $answers = $data['answers'] ?? null;
    $ts = $data['ts'] ?? null;
    if (!is_string($rev) || !preg_match('/^[a-f0-9]{32}$/D',$rev) || !is_string($id) || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D', $id) ||
        !is_int($ts) || $ts < 1 || $ts > 8640000000000000 || !is_array($answers) || !array_is_list($answers)) {
        fail('Invalid survey response.');
    }
    $row = readShowJson(showContentFolder($slug).'/forms/'.$rev.'.json');
    if (!$row) {
        fail('Unknown survey version.');
    }
    $clean = surveyAnswers($row['form']['questions'], $answers);
    storeSurveyResponse($slug,$id,$rev,$station,$ts,$clean);
    surveyReceipt($slug,$data['device'],time());
    reply(['ok'=>true]);
}

function surveyAnswers(array $questions, mixed $answers): array
{
    if (!is_array($answers) || !array_is_list($answers) || count($answers) !== count($questions)) {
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
    return $clean;
}

function storeSurveyResponse(string $slug,string $id,string $revision,int $station,int $ts,array $answers,string $channel='kiosk'): void
{
    if (!preg_match('/^[a-f0-9-]{36}$/D',$id) || !preg_match('/^[a-f0-9]{32}$/D',$revision))
        throw new RuntimeException('Invalid survey identifiers.');
    $base = showLiveFolder($slug).'/responses/'.substr($id,0,2);
    $path = $base.'/'.$id.'.json';
    $response = compact('revision','station','ts','answers','channel') + ['received'=>time()];
    withFileLock($base.'/.write.lock',LOCK_EX,static function () use ($path,$response,$id) {
        $old = readShowJson($path);
        if (!$old) {
            writeShowJson($path,$response);
            return;
        }
        // The phone can claim and submit just as the kiosk loses the link.
        // Only retire its local fallback for this same screen, revision and ID.
        if (($old['channel'] ?? '') === 'phone' && $response['channel'] === 'kiosk' &&
            $old['station'] === $response['station'] && $old['revision'] === $response['revision']) {
            reply(['error'=>'Already submitted on phone.','phoneReceipt'=>$id],409);
        }
        if (($old['channel'] ?? 'kiosk') !== $response['channel'] || $old['station'] !== $response['station'] || $old['revision'] !== $response['revision'] ||
                $old['answers'] !== $response['answers']) {
            if (PHP_SAPI === 'cli') throw new RuntimeException('Conflicting survey response.');
            fail('Survey response already received.',409);
        }
    });
}

function surveyReceipt(string $slug,string $uuid,int $time,int $pending=0): void
{
    if (!preg_match('/^[a-f0-9-]{36}$/D',$uuid)) throw new RuntimeException('Invalid display.');
    $base = showLiveFolder($slug).'/status/'.$uuid;
    withFileLock($base.'.lock',LOCK_EX,static function () use ($base,$time,$pending) {
        $path = $base.'.survey.json';
        $old = readShowJson($path);
        if (!$old || $time > $old['received']) writeShowJson($path,['received'=>$time,'pending'=>$pending]);
    });
}

// Only the authorized editor assembles a report. A kiosk reads one revision
// and writes a single anonymous submission even when an old form arrives offline.
function surveyReport(string $slug): array
{
    $content = showContentFolder($slug);
    $live = showLiveFolder($slug);
    $forms = [];
    foreach (glob($content.'/forms/*.json',GLOB_NOSORT) as $path) {
        $record = readShowJson($path);
        $key = basename($path,'.json');
        if (!$record || $record['form']['revision'] !== $key) throw new RuntimeException('Invalid survey form.');
        $forms[$key] = ['form'=>$record['form'],'version'=>$record['version'],'responses'=>[]];
    }
    foreach (glob($live.'/responses/??/*.json',GLOB_NOSORT) as $path) {
        $row = readShowJson($path);
        if (!$row || !isset($forms[$row['revision']])) throw new RuntimeException('Missing survey form.');
        $forms[$row['revision']]['responses'][] = ['station'=>$row['station'],'ts'=>$row['ts'],
            'channel'=>$row['channel'] ?? 'kiosk','answers'=>$row['answers']];
    }
    foreach ($forms as &$group) {
        usort($group['responses'],static fn($a,$b) => $b['ts'] <=> $a['ts']);
    }
    unset($group);
    usort($forms,static fn($a,$b) => $b['version'] <=> $a['version']);
    return $forms;
}
