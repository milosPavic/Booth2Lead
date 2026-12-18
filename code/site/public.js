'use strict';
const menuToggle = document.getElementById('toggleMenu');
const menu = document.getElementById('nav');
function setMenu(open) {
  menuToggle.setAttribute('aria-expanded',String(open));
  menu.classList.toggle('open',open);
}
menuToggle.onclick=()=>setMenu(!menu.classList.contains('open'));
document.addEventListener('click',event=>{ if (!menuToggle.contains(event.target)) setMenu(false); });
document.addEventListener('keydown',e=>{
  if (e.key==='Escape' && menu.classList.contains('open')) { setMenu(false); menuToggle.focus(); }
});
const features = document.querySelectorAll('[data-feature]');
for (const option of features) option.onclick=()=>{
  features.forEach(other=>other.setAttribute('aria-pressed',String(other===option)));
  document.querySelectorAll('[data-panel]').forEach(panel=>{ panel.hidden=panel.dataset.panel!==option.dataset.feature; });
};
async function websiteRequest(op,data) {
  const r=await fetch('./api.php?op='+op,{method:'POST',headers:{'X-Studio':'1','Content-Type':'application/json'},
    body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
  const response=await r.json();
  if (!r.ok || response.error) throw new Error(response.error || 'Please try again.');
  return response;
}
const form=document.getElementById('inquiry');
if (form) {
  document.getElementById('verify').innerHTML=securityFields('<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2"><path d="M3 11a9 9 0 0 1 16-5l2 2m0-5v5h-5M21 13A9 9 0 0 1 5 18l-2-2m0 5v-5h5"/></svg>');
  const {id,refresh,error,newCode}=securityCheck(form,previous=>websiteRequest('site-code',{previous}));
  const send=form.querySelector('button[type=submit]');
  newCode().then(()=>{ send.disabled=false; });
  form.onsubmit=async e=>{
    e.preventDefault();
    if (send.disabled || refresh.disabled) return;
    error.textContent='';
    if (!id.value) { await newCode(true); return; }
    send.disabled=refresh.disabled=true;
    try {
      await websiteRequest('site-contact',Object.fromEntries(new FormData(form)));
      form.reset();
      form.hidden=true;
      const received=document.getElementById('received');
      received.hidden=false;
      received.focus();
    } catch (err) {
      error.textContent=err.message || 'Please try again.';
      await newCode(true);
    } finally { send.disabled=refresh.disabled=false; }
  };
}
