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
