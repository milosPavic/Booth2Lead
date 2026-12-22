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
