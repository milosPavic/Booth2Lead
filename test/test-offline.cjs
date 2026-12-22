const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(__dirname+'/../code/app/boot.js','utf8');
const part = source.slice(source.indexOf('async function cachedFilesPresent'),source.indexOf('async function getCatalog'));
const origin='https://visitor.example.invalid', stores=new Map(), requests=[];
let saved, missing='assets/second.mp4';
const paths = JSON.parse(fs.readFileSync(__dirname+'/../code/pdf-assets.json','utf8'));
const context={
  URL, structuredClone, AbortSignal, worker:Promise.resolve(true), device:{}, shellRevision:'test-build',
  location:{origin}, document:{baseURI:origin+'/'}, $:()=>null,
  caches:{open:async name=>{
    if (!stores.has(name)) stores.set(name,new Set());
    const cache=stores.get(name);
    return {
    keys:async()=>[...cache].map(url=>({url})),match:async url=>cache.has(url),
    put:async url=>{cache.add(url);},
  };}},
  api:async path=>{assert.equal(path,'./pdf-assets.json');return paths;},
  fetch:async(url,options)=>{
    requests.push(url);
    if(url.includes('?file='))assert.ok(options.headers.paired);
    return new Response('demo',{status:url.endsWith(missing)?503:200});
  },
  BoothSync:{showPath:p=>p,cacheName:slug=>'show-'+slug,headers:()=>({paired:true}),storeCatalog:async snapshot=>{saved=snapshot;}},
};
vm.runInNewContext(part,context);
(async()=>{
  const demo={slug:'fixture',version:1,media:[{src:'assets/picture.jpg'},{src:'assets/guide.pdf',type:'pdf'}],
    collections:[{cover:'assets/picture.jpg'}],products:[{cover:'assets/chair.jpg'}],
    attract:{src:'assets/loop.mp4'},branding:{logo:'assets/logo.png',backgroundImage:'assets/bg.jpg',
      customFonts:[{src:'api.php?file=demo.woff2'}]}};
  const first=await context.saveOffline(demo);
  assert.equal(first.cachedFiles.length,new Set(paths).size+7);
  assert.equal(requests.length,first.cachedFiles.length);
  assert.equal(await context.cachedFilesPresent(first),true);
  const second={...demo,version:2,media:[...demo.media,{src:missing,type:'video'}]};
  await assert.rejects(context.saveOffline(second),/Missing file/);
  assert.equal(saved.version,1);
  assert.equal(await context.cachedFilesPresent(saved),true);
  missing='never';
  requests.length=0;
  await context.saveOffline(second);
  assert.equal(saved.version,2);
  assert.deepEqual(requests,[origin+'/assets/second.mp4']);
  const copy=await context.saveOffline({...demo,slug:'other'});
  assert.notEqual(copy.media[0].src,first.media[0].src);
  assert.equal(demo.media[0].src,'assets/picture.jpg');
  assert.equal(stores.get('b2l-kiosk-v1').size,new Set(paths).size);
  stores.get('show-fixture').delete(first.media[0].src);
  assert.equal(await context.cachedFilesPresent(copy),true);
  saved=first;
  assert.equal(await context.cachedFilesPresent(saved),false);
  requests.length=0;
  await context.saveOffline(second);
  assert.deepEqual(requests,[origin+'/assets/picture.jpg']);
  requests.length=0;
  const url='/app/d093c79e-d7fd-4f92-9afc-f9b89dc2b2c4/';
  const scoped=await context.saveOffline({...demo,slug:'uploaded'},{url});
  assert.ok(requests.includes(origin+url+'api.php?file=demo.woff2'));
  assert.equal(scoped.branding.customFonts[0].src,origin+url+'api.php?file=demo.woff2&b2lShow=uploaded');
  console.log('PASS initial offline asset set, PDF.js, logos, video, fonts, interrupted update, resume and cache repair');
})().catch(err=>{console.error(err);process.exitCode=1;});
