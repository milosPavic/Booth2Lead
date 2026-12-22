const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto');
const records=new Map(),elements={},timer=new Map();
let now=Date.now();
const makePrompt=()=>({clock:{},addEventListener(_,fn){this.onclick=fn},open(parent){this.isConnected=true},remove(){this.isConnected=false},update(n,total){this.clock.textContent=n}});
const el=()=>({dataset:{},textContent:'',classList:{add(){},remove(){}},addEventListener(){},removeAttribute(){},close(){this.open=false},showModal(){this.open=true},querySelector(){return null}});
const ctx=vm.createContext({
  crypto,assert,console,records,timer,
  Date:{now:()=>now},advance:(ms)=>{now+=ms},
  document:{createElement:makePrompt,body:{append(){}},querySelector:key=>elements[key]??=el(),addEventListener(){},dispatchEvent(){}},
  visitorNav:{register(name,page){this[name]=page},reset(){this.current=null;this.survey.onReset()},current:null,navigate(name,params={}){this.current={name,params};if(name==='survey')ctx.renderSurvey({params})}},
  setTimeout(fn,ms){timer.set(fn,ms);return fn},clearTimeout(fn){timer.delete(fn)},
  HTMLElement:class{},customElements:{define(){}},window:{addEventListener(){}},Event:class{},
  gameOptions:()=>({cards:[]}),firstPage:()=> 'products',visitorTabs:()=>[{name:'products'}],
  visitorMenu:()=>'',browsePage:()=>'',welcomePage:()=>'',wirePhoneEntry(){},
  BoothSync:{async save(rows){for(const r of rows)records.set(r.id,structuredClone(r))}},
  currentLoop:()=>({mode:'welcome',seconds:90,promptAfter:80})
});
const run=s=>vm.runInContext(s,ctx);
for(const file of ['collection-tree','pages/survey','visitor','app/record'])
  run(fs.readFileSync(__dirname+'/../code/'+file+'.js','utf8'));
run(`
  key='test';device={uuid:crypto.randomUUID()};icons={};
  function tick(){ const cb=idleTimer;assert(timer.has(cb));advance(timer.get(cb));timer.delete(cb);cb() }
  flush=async()=>{};paintBrand=()=>{};renderVisitor=()=>{};bindSurvey=()=>{};
  show={slug:key,home:'media',company:'Demo',media:[{id:'m1',visible:true,type:'pdf',title:'PDF'}],products:[],collections:[],modules:{checkin:true,basket:true,analytics:true}};
  const email='john@example.com', person={email,name:'John Person',consent:true,tracking:true};
  function verifyEmpty(){
    assert.equal(session,null);assert.equal(statsID,'');assert.equal(visitHint,'');
    assert.equal(basket.length,0);assert.equal(sources.size,0);assert(!visitorNav.current?.params.collection);assert.equal(modal.innerHTML,'');
  }
  assert.equal(maskedEmail(email),'jo•••@•••.com');
  assert.equal(maskedEmail('x@me.io'),'•••@•••.io');
  assert.equal(maskedEmail('xy@me.org'),'x•••@•••.org');
  assert.equal(maskedEmail('xya@example.us'),'xy•••@•••.us');
  start(person); const id1=session.id, st1=statsID;
  session.views.push({id:'m1'});basket.push('m1');visitorNav.current.params.collection='old';sources.set('m1',{});
  const ui=visitorScreen(show,{},false,true)+contactFields(true);
  assert(ui.includes('jo•••@•••.com') && !ui.includes(email) && !ui.includes(person.name) && !ui.includes('name="email"'));
  assert(ui.includes('Not you? Start over'));
  notify('Added');finishByVisitor(true);verifyEmpty();
  assert.equal(visitorNav.current.name,'welcome');assert.equal(records.size,2);
  assert.equal(records.get(id1).views.length,1);assert.equal(records.get(st1).views.length,1);
  start({...person,tracking:false});
  assert.equal($('#notice').textContent,'');assert.notEqual(session.id,id1);assert.notEqual(st1,statsID);
  assert.equal(session.views.length,0);assert.equal(basket.length,0);
  const id2=session.id, st2=statsID;session.productViews.push({productId:'p2'});
  show.survey={enabled:true,placement:'end',questions:[{type:'text'}]};
  basket.push('m1');basketForm();$('#basketSend').onclick();
`);
async function suite(){
  await run(`$('#request').onsubmit({preventDefault(){},target:{querySelector(){return null},elements:{consent:{checked:true,closest:()=>({textContent:'I agree'})},tracking:{checked:false}}}})`);
  run(`
    verifyEmpty();assert.equal(visitorNav.current.name,'survey');assert(surveyRun.active);
    assert.equal(records.size,4);assert.equal(records.get(id2).email,email);assert.equal(records.get(id2).name,person.name);
    assert.equal(records.get(id1).requested.length,0);assert.equal(records.get(id2).requested.length,1);
    assert.equal(records.get(id2).productViews.length,0);assert.equal(records.get(st2).productViews.length,1);
    for(const r of records.values())if(r.kind==='analytics')assert(r.finished && !r.email && !r.name && !r.emailHint);
    idle();assert.equal(timer.get(idleTimer),80000);tick();
    assert.equal(idlePrompt.clock.textContent,10);tick();assert.equal(idlePrompt.clock.textContent,9);
    for(let i=0;i<9;i++)tick();verifyEmpty();
    assert.equal(visitorNav.current.name,'welcome');assert.equal(records.size,4);
    show.survey=null;start();const guest=statsID;assert.equal(visitHint,'');assert.equal(session.email,'');
    assert.equal(records.get(guest).finished,false);
    session.views.push({id:'guest'});finish(false);assert.equal(records.get(guest).finished,true);assert.equal(records.size,5);assert.equal(records.get(guest).views.length,1);
    start({phoneRef:'ref',consent:true},'ab•••@•••.net');assert(contactFields(true).includes('ab•••@•••.net'));
    const phoneID=session.id;idle();tick();idlePrompt.onclick({stopPropagation(){}});
    assert(!idlePrompt.isConnected && session.id===phoneID && visitHint);assert.equal(timer.get(idleTimer),80000);
    advance(120000);tick();verifyEmpty();assert(!JSON.stringify(records.get(phoneID)).includes('•••'));
    start({badge:'BADGE-QA',consent:true});assert(visitorScreen(show,{},false,true).includes('Badge scanned'));
    finish(false);verifyEmpty();
    start(person);let video={currentTime:0,readyState:4,paused:false,ended:false};
    modal.querySelector=(q)=>q==='video'?video:null;
    idle();for(let i=0;i<4;i++){video.currentTime+=80;tick();assert(!idlePrompt.isConnected && session.email===email)}
    video.paused=true;idle();tick();assert.equal(idlePrompt.clock.textContent,10);
    video.paused=false;idle();assert(!idlePrompt.isConnected);
    video.readyState=2;tick();assert.equal(idlePrompt.clock.textContent,10);
    idle();video.readyState=4;video.currentTime+=80;tick();assert(!idlePrompt.isConnected);
    modal.querySelector=()=>null;currentLoop=()=>({mode:'welcome',seconds:5,promptAfter:2});
    idle();assert.equal(timer.get(idleTimer),2000);tick();assert.equal(idlePrompt.clock.textContent,3);tick();tick();tick();
    verifyEmpty();assert(!idlePrompt.isConnected);idle();assert(!timer.has(idleTimer));
    start(person);currentLoop=()=>({mode:'welcome',seconds:120,promptAfter:60});
    idle();assert.equal(timer.get(idleTimer),60000);tick();assert.equal(idlePrompt.clock.textContent,60);
    tick();assert.equal(idlePrompt.clock.textContent,59);
    idlePrompt.onclick();assert(!idlePrompt.isConnected);assert.equal(timer.get(idleTimer),60000);
    currentLoop=()=>({mode:'welcome',seconds:120,promptAfter:0});idle();assert.equal(timer.get(idleTimer),120000);
    tick();verifyEmpty();assert(!idlePrompt.isConnected);
    visitorNav.navigate('attract');idle();assert(!timer.has(idleTimer));
  `);
  console.log('PASS two check-ins, distinct IDs and views, saved selection, exit survey, guest, phone, badge, timeout and mask.');
}
suite().catch(err=>{console.error(err);process.exitCode=1});
