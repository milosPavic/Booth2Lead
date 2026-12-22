<?php
declare(strict_types=1);

// Unconfigured shows keep the original forms. Disabling the checkbox only
// authorizes the action described next to the submit button, never a marketing opt-in.
function contactRules(array $show): array
{
    $rules = [];
    foreach (['checkin','basket'] as $stage) {
        $form = $show['contactForms'][$stage] ?? [];
        $rules[$stage] = [
            'allowSubmit' => !empty($show['modules'][$stage]) && ($form['requireConsent'] ?? true) === false,
            'offerTracking' => !empty($show['modules']['analytics']) && ($form['offerTracking'] ?? true) === true &&
                (!empty($show['modules'][$stage]) || ($stage === 'checkin' && !empty($show['modules']['badge']))),
        ];
    }
    return $rules;
}

function prepareContactForms(array &$show, array $previous): void
{
    $forms = $show['contactForms'] ?? [];
    if (!is_array($forms)) fail('Check visitor form settings.');
    unset($show['contactForms']);
    foreach (['checkin','basket'] as $stage) {
        if (!array_key_exists($stage, $forms)) continue;
        if (!is_array($forms[$stage])) fail('Check visitor form settings.');
        $keys = $stage === 'basket' ? ['requireConsent','offerTracking','askName'] : ['requireConsent','offerTracking'];
        $clean = [];
        foreach ($keys as $key) {
            if (!array_key_exists($key, $forms[$stage])) continue;
            if (!is_bool($forms[$stage][$key])) fail('Check visitor form settings.');
            $clean[$key] = $forms[$stage][$key];
        }
        $show['contactForms'][$stage] = $clean;
    }
    // Keep only rule changes, so an offline request is judged by the form actually displayed.
    $history = $previous['contactFormHistory'] ?? [];
    if ($previous && contactRules($previous) !== contactRules($show)) {
        $history[$previous['version']] = contactRules($previous);
    }
    unset($show['contactFormHistory']);
    if ($history) $show['contactFormHistory'] = $history;
}

function validateContactForm(array $show, array &$visit): void
{
    $version = $visit['formVersion'] ?? $show['version'];
    if (!is_int($version) || $version < 1 || $version > $show['version']) fail('Invalid visitor form version.');
    $rules = contactRules($show);
    foreach ($show['contactFormHistory'] ?? [] as $through => $old) {
        if ($version <= $through) {
            $rules = $old;
            break;
        }
    }
    $stage = empty($visit['requested']) ? 'checkin' : 'basket';
    if (isset($visit['formStage']) && !in_array($visit['formStage'], ['checkin','basket','card'], true)) {
        fail('Invalid visitor form.');
    }
    $visit['consent'] = ($visit['consent'] ?? false) === true;
    if (!$visit['consent'] || !in_array($visit['consentSource'] ?? '', ['checkin','basket','card'], true)) {
        unset($visit['consentSource']);
    }
    if (empty($visit['consentSource'])) unset($visit['agreement']);
    if (isset($visit['agreement'])) {
        $a = $visit['agreement'];
        if (!is_string($a['text'] ?? null) || strlen($a['text'])>2048 ||
            !is_int($a['at'] ?? null) || $a['at']<1 || $a['at']>253402300799999) fail('Invalid agreement.');
        $visit['agreement'] = ['text'=>$a['text'],'at'=>$a['at']];
    }
    if (!$visit['consent'] && (
        !$rules[$stage]['allowSubmit'] || ($visit['formStage'] ?? '') !== $stage ||
        !isset($visit['formVersion']) || empty($visit['email']) ||
        !empty($visit['badge']) || !empty($visit['cardSignup'])
    )) fail('Please confirm consent.');

    $source = $visit['trackingSource'] ?? $stage;
    $visit['tracking'] = ($visit['tracking'] ?? false) === true &&
        ($source === $stage || ($stage === 'basket' && $source === 'checkin')) &&
        $rules[$source]['offerTracking'];
    if (!$visit['tracking']) {
        unset($visit['trackingSource']);
        $visit['views'] = $visit['productViews'] = [];
        foreach ($visit['requested'] as &$item) {
            if (is_array($item)) unset($item['productId'],$item['productName'],$item['collectionId'],$item['collectionName']);
        }
        unset($item);
    }
}

function leadProfileFields(): array
{
    static $fields;
    return $fields ??= json_decode(file_get_contents(__DIR__.'/schema.json'),true,512,JSON_THROW_ON_ERROR)['leadFields'];
}

// The same fixed mmUser record is built for kiosk, phone and old leads.
// Badge values fill blanks only. A name is never guessed from the email address.
function completeLeadProfile(array &$v, bool $submitted = false): void
{
    $input = $submitted ? ($v['profile'] ?? []) : ($v['mmUser'] ?? []);
    unset($v['profile']);
    if (!is_array($input)) fail('Invalid contact profile.');
    $aliases = ['title'=>'job_title','address'=>'address_1','address2'=>'address_2','postal'=>'zipcode'];
    $registration = $submitted ? [] : ($v['badgeInfo']['fields'] ?? []);
    $user = ['email'=>$v['email'] ?? '', 'name'=>$v['name'] ?? ''];
    foreach (leadProfileFields() as $key => $_) {
        $column = $aliases[$key] ?? $key;
        $value = $input[$submitted ? $key : $column] ?? '';
        if (!is_string($value) || ($submitted && (strlen($value)>480 || preg_match('/[\x00-\x1f\x7f]/',$value)))) fail('Check the contact fields.');
        $user[$column] = trim($value) !== '' ? trim($value) : ($registration[$key] ?? '');
    }
    $seconds = intdiv((int)($v['start'] ?? $v['ts'] ?? 0),1000);
    $v['mmUser'] = $user + [
        'i_agree'=>!empty($v['consent']) && !empty($v['consentSource']),
        'badge_id'=>$v['badge'] ?? '', 'is_user'=>true, 'is_redeem'=>'', 'gift'=>'',
        'date'=>gmdate('Y-m-d',$seconds), 'time'=>gmdate('H:i:s',$seconds), 'zone'=>'UTC', 'unix'=>$seconds,
    ];
    $v['contactSource'] = !empty($v['phoneRef']) ? 'Phone' : (!empty($v['badge']) ? 'Badge' :
        (!empty($v['cardSignup']) ? 'Business card' : (($v['formStage'] ?? '')==='basket' ? 'Basket' : 'Check-in')));
}
