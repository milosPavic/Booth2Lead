<?php
declare(strict_types=1);
require __DIR__.'/../code/contact-forms.php';

$base = ['email'=>'requested@example.invalid', 'name'=>'', 'start'=>1767225600000,
    'formStage'=>'basket', 'consent'=>false, 'tracking'=>false];
$emailOnly = $base;
completeLeadProfile($emailOnly,true);
$fields = $emailOnly['mmUser'];
if ($fields['i_agree'] || $fields['email']!==$base['email'] || $fields['company']!=='' ||
    $fields['zipcode']!=='' || $fields['zone']!=='UTC' || $fields['date']!=='2026-01-01') {
    throw new Exception('Email-only profile is incomplete');
}

$visit = ['consent'=>true,'consentSource'=>'checkin','badge'=>'Example badge',
    'profile'=>['company'=>'Entered company','postal'=>'00210','address2'=>'Unit B',
        'unexpected'=>'ignore','i_agree'=>false]] + $base;
completeLeadProfile($visit,true);
$visit['badgeInfo'] = ['fields'=>['company'=>'Registration company','first'=>'Taylor','last'=>'Example',
    'email'=>'registered@example.invalid','phone'=>'+1 123','title'=>'Sales']];
completeLeadProfile($visit);
$u = $visit['mmUser'];
if (array_keys($u)!==array_keys($fields) || $u['company']!=='Entered company' ||
    $u['email']!==$base['email'] || $u['zipcode']!=='00210' || $u['address_2']!=='Unit B' ||
    !$u['i_agree'] || $visit['tracking'] || isset($u['unexpected']) || $u['first']!=='Taylor' ||
    $u['job_title']!=='Sales' || $u['phone']!=='+1 123') throw new Exception('Contact field merge failed');
echo "PASS fixed mmUser fields, visitor-entered values, badge supplements and independent consent\n";
