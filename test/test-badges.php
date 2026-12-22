<?php
$db=new PDO('sqlite::memory:');
require __DIR__.'/../code/badge-service.php';
function expect($bool) { if(!$bool)throw new Exception('Unexpected test result'); }
$staff=['apikey'=>'abc','actcode'=>'code','staff'=>[1=>'first',2=>'second']];
expect(badgeStationKeys($staff,2)===['apikey'=>'abc','actcode'=>'code','badgeid'=>'second']);
try{badgeStationKeys($staff,3);throw new Exception('Missing ID not caught');}catch(BadgeProblem $e){}
$fixtures=[
    'mci'=>[['license_code'=>'FAKE-EVENT+CODE'],'F?P&2',['lead_id'=>'m-01','profile'=>['first_name'=>'Test','company'=>'Example','email'=>'test@example.invalid']]],
    'maritz'=>[['apikey'=>'a','actcode'=>'b','badgeid'=>'c'],'https://test.invalid/?a=one&b=two',['Success'=>true,'LeadInfo'=>['FirstName'=>'Test','Company'=>'Example','Email'=>'test@example.invalid']]],
    'xpress'=>[['authkey'=>'a','eventcode'=>'b','exid'=>'c'],'00123$event$Test$Tester',['Results'=>['First Name'=>'Test','Company'=>'Example','Email'=>'test@example.invalid']]],
    'csi'=>[['evt_uid'=>'a','token'=>'b'],'CSI|123456|Test|Sample|Exhibitor|0',['First Name'=>'Test','Company'=>'Example','Email Address'=>'test@example.invalid']]
];
foreach($fixtures as $id=>[$keys,$barcode,$reply]){
 $transport=function($url,$body)use($id,$keys,$barcode,$reply){
    $uri=parse_url($url);
    parse_str($uri['query'],$get);
    expect($uri['scheme']==='https');
    if ($id==='csi'){
      expect($uri['host']==='www.compusystems.com'&&$get===['type'=>'submit']&&$body['first']==='T'&&$body['last']==='S'&&$body['badge_id']==='123456');
    }else{
      expect($body===null);
      if($id==='xpress')expect($get['function']==='GETBADGEINFO'&&$get['lastname']==='Tester'&&$get['badge']==='00123'&&$get['SCAN_TS_UTC']==='2026-01-01 00:00:00'&&$get['SCAN_TS']==='2025-12-31 19:00:00');
      else expect($get['barcode']===$barcode);
    }
    foreach($keys as $k=>$v) expect(($body??$get)[$k]===$v);
    return $reply;
 };
 $lead=BadgeAdapter::lookup($id,$keys,$barcode,1767225600,$transport,300);
 expect($lead['first']==='Test'&&$lead['email']==='test@example.invalid'&&$lead['company']==='Example');
 try{BadgeAdapter::lookup($id,$keys,$barcode,time(),fn()=>['Success'=>false]);throw new Exception('unhandled invalid reply');}catch(BadgeProblem $e){}
}
echo "PASS four simulated provider requests and replies, nested/flat mapping, no network calls.\n";

// No live endpoint, credentials or attendee data in tests.
foreach (badgeProfiles() as $provider=>$profile) {
    $hooks = BadgeHooks::forProvider($provider);
    if (get_class($hooks)===BadgeHooks::class) {
        expect($hooks->beforeScan('sample')==='sample');
        expect($hooks->afterScan(['a'=>1])===['a'=>1]);
    }
}
$scan = 'https://scan.invalid/qr?id=1&code=Test+One%20Two';
$calls = 0;
$mock = static function ($url,$body,$headers) use (&$calls,$scan) {
    $calls++;
    expect($url==='https://devkit.leadretrieval.gocadmium.com/v1/devkitapi/lookup?payload='.rawurlencode($scan));
    expect($body===null && $headers===['x-api-key: QA-SAMPLE']);
    return ['id'=>123,'firstName'=>'Test','lastName'=>'Visitor','organization'=>'Example','organizationPosition'=>'Engineer',
        'address2'=>'Test Ave','address3'=>'Unit B','stateProv'=>'CA','postalCode'=>'00001','countryCode'=>'USA',
        'email'=>'invalid','eventId'=>'unused'];
};
$keys=['token'=>'QA-SAMPLE'];
$info=BadgeAdapter::lookup('eventscribe',$keys,$scan,time(),$mock);
expect($info===['leadId'=>'123','first'=>'Test','last'=>'Visitor','company'=>'Example','title'=>'Engineer','address2'=>'Test Ave, Unit B','state'=>'CA','postal'=>'00001','country'=>'USA']);
expect(BadgeAdapter::parse('eventscribe','00000000-0000-0000-0000-000000000001',time())['barcode']!=='' && $calls===1);
foreach ([[$keys,'wrong'],[['token'=>"invalid\r\nkey"],$scan]] as [$input,$code]) {
    try {
        BadgeAdapter::lookup('eventscribe',$input,$code,time(),$mock);
        throw new Exception('Invalid provider input accepted');
    } catch (BadgeProblem $expected) {}
}
expect($calls===1);
echo "PASS per-provider hooks, Eventscribe request, profile mapping and format-only checks.\n";

$steps=[];
$cvent = static function($url,$post,$headers) use (&$steps) {
    $steps[]=$url;
    expect($post===null);
    if (count($steps)===1) {
        expect($url==='https://io.cvent.com/onsite/v1/auth' && $headers===['apikey: test','secret: sample']);
        return ['accessToken'=>'qa-access'];
    }
    expect($url==='https://io.cvent.com/onsite/v1/events/E1/exhibitors/EX2/attendees/ref%2F%3Fx?includeCustomFields=false');
    expect($headers===['Authorization: Bearer qa-access']);
    return ['firstName'=>'First','workAddress'=>['zip'=>'01234'],'homeAddress'=>['city'=>'Do not use'],'eventId'=>'E1'];
};
$credentials=['event'=>'E1','exhibitor'=>'EX2','apiKey'=>'test','secret'=>'sample'];
expect(BadgeAdapter::lookup('cvent',$credentials,'ref/?x',time(),$cvent)===['first'=>'First','postal'=>'01234']);
expect(count($steps)===2);
try {
    BadgeAdapter::lookup('cvent',$credentials,'ref',time(),fn()=>['accessToken'=>"bad\nheader"]);
    throw new Exception('Invalid bearer passed');
} catch (BadgeProblem $expected) {}
foreach ([false,true] as $test) {
    $input=$test?'EVEOS-TEST-OK':'DEMO-123';
    $eveos = static function($url,$post,$headers) use ($test,$input) {
        expect($url==='https://backend.eveos.com/api/v1/public/easycontact/badges/lookup' && $headers===['X-Api-Key: QA-SAMPLE']);
        expect($post===['barcode'=>$input,'testMode'=>$test]);
        return ['companyName'=>'Demo','mobile'=>'0000','customFields'=>['not collected']];
    };
    expect(BadgeAdapter::lookup('eveos',$keys,$input,time(),$eveos,test:$test)===['company'=>'Demo','phone'=>'0000']);
}
try {
    BadgeAdapter::lookup('eveos',$keys,'real',time(),$mock,test:true);
    throw new Exception('Real scan sent in test');
} catch (BadgeProblem $expected) {}
expect($calls===1);
echo "PASS Cvent NA auth, scoped lookup, work-only address, Eveos live vs fictional request without network\n";
