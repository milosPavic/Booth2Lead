const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const ctx = {visitorNav:{register(){}}};
vm.runInNewContext(fs.readFileSync(__dirname+'/../code/pages/attract.js','utf8'),ctx);
async function check(sound,error,aborted,expected,failures) {
  const seen=[];
  let failed=0;
  const video={async play() {
    seen.push(this.muted);
    if (error && seen.length===1) throw {name:error};
  }};
  await ctx.startLoopVideo(video,sound,{aborted},()=>failed++);
  assert.deepEqual(seen,expected);
  assert.equal(failed,failures);
}
(async()=>{
  assert.equal(vm.runInNewContext("loopFor({}).sound",ctx),false);
  await check(false,null,false,[true],0);
  await check(true,null,false,[false],0);
  await check(true,'NotAllowedError',false,[false,true],0);
  await check(true,'NotAllowedError',true,[false],0);
  await check(true,'NotSupportedError',false,[false],1);
  console.log('PASS autoplay sound preference, muted fallback, leaving and broken clip');
})().catch(err=>{ console.error(err); process.exitCode=1; });
