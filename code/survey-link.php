<?php
declare(strict_types=1);

// A bounded handoff file per display. Only an authenticated kiosk issues a link.
// An unclaimed link is replaced by the next one. Claimed sessions can finish
// independently while the next visitor is already using the kiosk.
const SURVEY_SCAN_SECONDS = 90;
const SURVEY_FILL_SECONDS = 600;

function surveyLinkExpired(): never
{
    fail('This survey link is no longer available. Scan a new code at the booth.',410);
}

function phoneSurvey(array $show): array
{
    $form = $show['survey'] ?? [];
    if (phoneBase() === '' || empty($form['enabled']) ||
        !in_array($form['channel'] ?? '', ['phone','both'],true)) surveyLinkExpired();
    return $form;
}

function surveyDisplayRequest(string $action,array $show,array $grant,array $data): never
{
    $form = phoneSurvey($show);
    $ticket = $data['ticket'] ?? '';
    if (!is_string($ticket) || !preg_match('~^'.SHOW_UUID_PATTERN.'$~D',$ticket)) fail('Invalid ticket.');
    $handle = substr(hash('sha256',$grant['uuid']),0,32);
    $path = showLiveFolder($show['slug']).'/survey-links/'.$handle;
    $result = withFileLock($path.'.lock', LOCK_EX, static function () use ($path,$handle,$action,$form,$ticket,$grant,$data) {
        $now = time();
        $file = $path.'.json';
        $state = readShowJson($file) ?? [];
        $active = $state['open'] ?? null;
        if ($action === 'survey-cancel') {
            if (($active['ticket'] ?? '') === $ticket) {
                unset($state['open']);
                writeShowJson($file,$state);
            }
            return ['ok'=>true];
        }
        if ($action === 'survey-status') {
            if (($active['ticket'] ?? '') === $ticket && $active['expires']>$now &&
                $active['revision']===$form['revision']) return ['state'=>'open'];
            foreach ($state['sessions'] ?? [] as $session) {
                if ($session['ticket']===$ticket && $session['expires']>$now &&
                    $session['revision']===$form['revision']) return ['state'=>$session['state']];
            }
            surveyLinkExpired();
        }
        $id = $data['id'] ?? '';
        if (!is_string($id) || !preg_match('~^'.SHOW_UUID_PATTERN.'$~D',$id) ||
            ($data['revision'] ?? '') !== $form['revision']) surveyLinkExpired();
        $state['sessions'] = array_filter($state['sessions'] ?? [], fn($s) => $s['expires']>$now);
        foreach ($state['sessions'] as $session) {
            if ($session['id']===$id) fail('This survey was opened on a phone.',409);
        }
        $times = array_values(array_filter($state['issued'] ?? [],fn($t) => $t>$now-60));
        if (count($times)>=12) fail('Please wait before requesting a new QR code.',429);
        $times[] = $now;
        $state['issued'] = $times;
        $state['device'] = $grant['uuid'];
        $nonce = bin2hex(random_bytes(32));
        $state['open'] = ['id'=>$id,'ticket'=>$ticket,'revision'=>$form['revision'],
            'grant'=>hash('sha256',$grant['digest'].$grant['challenge']),
            'digest'=>hash('sha256',$nonce),'expires'=>$now+SURVEY_SCAN_SECONDS];
        writeShowJson($file,$state);
        // The fragment stays out of HTTP requests, access logs and referrer headers.
        return ['url'=>phoneBase().'/phone/survey.php#'.$grant['route'].'.'.$handle.'.'.$nonce,
            'seconds'=>SURVEY_SCAN_SECONDS];
    });
    reply($result);
}

function surveyPhoneRequest(string $action,array $data,string $pinned): never
{
    $token = $data['token'] ?? null;
    if (!is_string($token) || !preg_match('~^('.SHOW_UUID_PATTERN.')[.]([a-f0-9]{32})[.]([a-f0-9]{64})$~D',$token,$parts))
        surveyLinkExpired();
    [, $route,$handle,$secret] = $parts;
    $root = showRoot($route);
    $dir = $root.'/live';
    $path = $dir.'/survey-links/'.$handle;
    if (!is_file($path.'.json') || !is_file($path.'.lock') || !is_file($dir.'/devices.lock') ||
        !is_file($dir.'/settings.lock')) surveyLinkExpired();
    $digest = hash('sha256',$secret);
    // Never create files for an unknown token. Check again under the exclusive lock.
    $claim = $action === 'survey-claim';
    $valid = withFileLock($path.'.lock',LOCK_SH,static function () use ($path,$digest,$claim) {
        $state = readShowJson($path.'.json');
        return $claim ? hash_equals($state['open']['digest'] ?? '',$digest) : isset($state['sessions'][$digest]);
    });
    if (!$valid) surveyLinkExpired();
    $show = readPublication($root);
    $slug = $show['slug'];
    if ($pinned !== '' && $slug!==$pinned) surveyLinkExpired();
    showUuid($slug,$route);
    authorizeLiveWrites($slug);
    $result = withFileLock($dir.'/devices.lock',LOCK_SH,static function () use ($root,$dir,$path,$digest,$action,$data,$route,$handle,$slug,$claim) {
        return withFileLock($path.'.lock',LOCK_EX,static function () use ($root,$dir,$path,$digest,$action,$data,$route,$handle,$slug,$claim) {
            $state = readShowJson($path.'.json');
            $uuid = $state['device'] ?? '';
            if (!preg_match('~^'.SHOW_UUID_PATTERN.'$~D',$uuid) || substr(hash('sha256',$uuid),0,32)!==$handle)
                surveyLinkExpired();
            $grant = readShowJson($dir.'/devices/'.$uuid.'.json');
            $entry = $claim ? ($state['open'] ?? null) : ($state['sessions'][$digest] ?? null);
            $now = time();
            if (!$entry || $entry['expires']<=$now || ($claim && !hash_equals($entry['digest'],$digest)) ||
                !$grant || $grant['route']!==$route || $grant['uuid']!==$uuid ||
                !hash_equals($entry['grant'],hash('sha256',$grant['digest'].$grant['challenge']))) surveyLinkExpired();
            $show = readPublication($root);
            $form = phoneSurvey($show);
            if ($show['slug']!==$slug || $entry['revision']!==$form['revision']) surveyLinkExpired();
            if ($claim) {
                $client = bin2hex(random_bytes(32));
                $digest = hash('sha256',$client);
                unset($state['open'],$entry['digest']);
                $entry['expires'] = $now+SURVEY_FILL_SECONDS;
                $entry['state'] = 'claimed';
                $entry['requests'] = 0;
            }
            if (++$entry['requests']>30) fail('Too many attempts. Scan a new code at the booth.',429);
            $state['sessions'][$digest] = $entry;
            writeShowJson($path.'.json',$state);
            if ($action === 'survey-submit') {
                $answers = surveyAnswers($form['questions'],$data['answers'] ?? null);
                // The response UUID was bound before scanning. Retries after a lost
                // reply or a crash use the same file and must contain the same answers.
                storeSurveyResponse($slug,$entry['id'],$entry['revision'],(int)$grant['number'],$now*1000,$answers,'phone');
                $state['sessions'][$digest]['state'] = 'done';
                writeShowJson($path.'.json',$state);
                return ['ok'=>true,'state'=>'done'];
            }
            if ($entry['state']==='done') return ['state'=>'done'];
            $out = ['state'=>'claimed','title'=>$form['title'],'questions'=>$form['questions'],
                'accent'=>$show['branding']['button'] ?? '#e74c16','seconds'=>$entry['expires']-$now];
            if ($claim) $out['token'] = $route.'.'.$handle.'.'.$client;
            return $out;
        });
    });
    reply($result);
}
