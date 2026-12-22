'use strict';
let studioUser = null, previewFromWorkspace = false;
const testMark = () => document.documentElement.hasAttribute('data-test') ? '<small class="testFlag">TEST</small>' : '';
function signInScreen(info, mode = info.setup ? 'setup-owner' : 'login') {
  const create = mode !== 'login', setup = mode === 'setup-owner';
  const title = setup ? 'Set up your workspace' : create ? 'Create your account' : 'Welcome back';
  const submitLabel = setup ? 'Create owner account' : create ? 'Create workspace' : 'Sign in';
  document.title = title + ' · Booth2Lead';
  root.innerHTML = `<div class="studioAuth">
    <section class="authPanel">
      <a class="authBrand" href="./" aria-label="Booth2Lead home">${logo()}${testMark()}</a>
      <form id="studioAccess">
        <h1>${title}</h1>
        <p>${setup ? 'Create the owner account for this installation. Your existing shows will be here when you sign in.' :
          create ? 'Start a separate workspace for your company.' : 'Sign in to manage your shows and leads.'}</p>
        ${create ? `<div class="ownerNames"><label class="field">Full name<input name="name" autocomplete="name" required maxlength="120" placeholder="Your name"></label>
          <label class="field">Company<input name="company" autocomplete="organization" required maxlength="180" placeholder="Company name"></label></div>` : ''}
        <label class="field">Work email<input name="email" type="email" autocomplete="username" required maxlength="254" placeholder="you@company.com"></label>
        <label class="field">Password<span class="passwordRow"><input type="password" name="password" autocomplete="${create ? 'new-password' : 'current-password'}" required ${create ? 'minlength="10"' : ''} maxlength="72" placeholder="${create ? 'At least 10 characters' : 'Enter your password'}">
          <button id="showPassword" type="button" aria-label="Show password">${icon('eye')}</button></span></label>
        <p class="error" role="alert"></p>
        ${securityFields(icon('refresh-cw',17))}
        <button type="submit" class="btn primary">${submitLabel} ${icon('arrow-right')}</button>
        ${info.registration ? `<div class="accessSwitch">${create ? 'Already have an account?' : 'New to Booth2Lead?'}
          <button type="button" id="accessSwitch">${create ? 'Sign in' : setup || info.setup ? 'Set up workspace' : 'Create account'}</button></div>` : ''}
      </form>
      <a class="kioskEntry" href="./">${icon('arrow-left',17)} Back to website</a>
    </section>
    <div class="authArt" aria-hidden="true"><img src="./assets/booth-studio.svg" alt=""></div>
  </div>`;
  const form = $('#studioAccess');
  $('#showPassword').onclick = (e) => {
    const input = form.elements.password;
    input.type = input.type === 'password' ? 'text' : 'password';
    e.currentTarget.innerHTML = icon(input.type === 'password' ? 'eye' : 'eye-off');
    e.currentTarget.setAttribute('aria-label', (input.type === 'password' ? 'Show' : 'Hide') + ' password');
  };
  if ($('#accessSwitch')) $('#accessSwitch').onclick = () => signInScreen(info, create ? 'login' : info.setup ? 'setup-owner' : 'register-account');
  const { check, refresh, error, id, newCode } = securityCheck(form,
    previous => post('captcha', { purpose: mode, previous }));
  if (create) newCode();
  form.onsubmit = submit(async (f) => {
    error.textContent = '';
    if (!check.hidden && !id.value) {
      if (!refresh.disabled) await newCode(true);
      return;
    }
    refresh.disabled = true;
    try {
      await post(mode, Object.fromEntries(new FormData(f)));
      location.replace(mode === 'register-account' ? './studio.php' : location.href);
    } catch (err) {
      error.textContent = err.message;
      if ((err.captchaRequired || !check.hidden) && err.status !== 429) await newCode(true);
    } finally {
      refresh.disabled = false;
    }
  });
}
function showCard(s, stats) {
  const first = s.media.find((m) => m.type === 'image' && m.visible);
  const cover = s.branding?.backgroundImage || first?.src;
  const connected = stats.devices || 0;
  const content = connected ? `${stats.current}/${connected} up to date` : 'No displays paired';
  const pending = stats.uploadError ? 'Check uploads' : stats.pending ? stats.pending + ' pending'
    : stats.online === connected && stats.confirmed === connected ? 'Data synced at last report' : 'Data unconfirmed';
  const image = cover ? `<img alt="" loading="lazy" src="${esc(cover)}">` : icon('store',44);
  const metric = (label,value) => `<div><strong>${value}</strong><small>${label}</small></div>`;
  return `<article class="workspaceTile">
    <button class="showVisual" type="button" data-act="show:${s.slug}" aria-label="Edit ${esc(s.title)}">${image}</button>
    <div class="showDetails">
      <small>${esc(s.company)}${s.booth ? ' · Booth ' + esc(s.booth) : ''}</small>
      <h2>${esc(s.title)}</h2>
      <div class="tileMetrics">${metric('Online', (stats.online || 0) + '/' + connected)}${metric('Leads', stats.leads || 0)}${metric('Visits',stats.visits || 0)}</div>
      <div class="tileSync">${icon('monitor',16)}${content}${connected ? ' · ' + pending : ''}</div>
      <div class="tileActions">${btn('show:' + s.slug, 'Edit show', 'pencil', 'primary')}
        ${btn('showPreview:' + s.slug, 'Preview', 'eye', 'outline')}
        ${btn('duplicate:' + s.slug, 'Clone show', 'copy', 'outline')}</div>
    </div></article>`;
}
async function workspaceHome() {
  previewFromWorkspace = false;
  page = 'workspace';
  show = null;
  visits = [];
  stationFilter = '';
  devices = [];
  document.title = 'Your shows · Booth2Lead';
  root.innerHTML = `<div class="workspace">
    <div class="workspaceNav"><a class="authBrand" href="./" aria-label="Booth2Lead home">${logo()}${testMark()}</a>
      <div class="accountName"><strong>${esc(studioUser.name)}</strong><small>${esc(studioUser.company)}</small></div>
      ${studioUser.siteOperator ? btn('siteInbox','Website inquiries','inbox','outline') : ''}
      <a class="btn outline" href="./plans.php" target="_blank" rel="noopener">Plans</a>
      ${btn('signout','Sign out','','outline')}</div>
    <section class="workspaceMain">
      <div class="workspaceTitle"><div><h1>Your shows</h1><p>${esc(studioUser.company)}</p></div>
      ${btn('create', 'New show', 'plus', 'primary')}</div>
      ${shows.length ? `<div class="workspaceTools"><label class="search">${icon('search',17)}<input type="search" placeholder="Search shows" aria-label="Search shows"></label>
        <span id="showCount"></span></div>` : ''}
      <div id="showCards"></div>
    </section></div>`;
  const cards = $('#showCards');
  if (!shows.length) {
    cards.innerHTML = `<div class="firstShow"><img src="./assets/booth-studio.svg" alt=""><h2>Create your first show</h2>
      <p>Add media and products, then pair a display with your show code.</p>${btn('create','Create show','plus','primary')}</div>`;
    return;
  }
  const stats = await api('./api.php?op=dashboard');
  if (!cards.isConnected) return;
  const input = $('.workspaceTools input');
  function list() {
    const term = input.value.trim().toLowerCase();
    const matches = shows.filter((s) => [s.title, s.company, s.booth].join(' ').toLowerCase().includes(term));
    $('#showCount').textContent = matches.length + (matches.length === 1 ? ' show' : ' shows');
    cards.innerHTML = matches.map((s) => showCard(s, stats[s.slug] || {})).join('') || '<p>No matching shows.</p>';
  }
  input.oninput = list;
  list();
}
window.addEventListener('storage', (event) => {
  if (event.key === 'studio.logout' && studioUser) location.replace('./studio.php');
});
window.addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });

async function siteMessages() {
  const holder = document.createElement('div');
  dialog('Website inquiries','<div class="pad" id="inquiries"></div>');
  $('#inquiries').append(holder);
  async function addPage(before = 0) {
    const page = await api('./api.php?op=site-inbox&before=' + before);
    if (!holder.isConnected) return;
    holder.querySelector('.moreRequests')?.remove();
    if (!page.items.length && !before) {
      holder.innerHTML = '<p>No messages yet. New requests from the <a href="./contact.php">contact page</a> will appear here.</p>';
    }
    for (const item of page.items) {
      const row = document.createElement('section');
      row.className = 'siteMessage';
      row.innerHTML = `<small>${esc(item.topic)} · ${new Date(item.created_at * 1000).toLocaleString()}</small>
        <h3>${esc(item.name)}${item.company ? ' · ' + esc(item.company) : ''}</h3>
        <a href="mailto:${esc(encodeURIComponent(item.email).replace('%40','@'))}">${esc(item.email)}</a>
        <p>${esc(item.message)}</p><button type="button" class="btn outline"></button>`;
      const button = row.querySelector('button');
      let handled = !!item.handled_at;
      const render = () => { button.textContent = handled ? 'Handled · Reopen' : 'Mark as handled'; };
      render();
      button.onclick = async () => {
        button.disabled = true;
        try {
          await post('site-handle',{id:item.id,handled:!handled});
          handled = !handled;
          render();
        } catch (err) { notify(err.message); }
        finally { button.disabled = false; }
      };
      holder.append(row);
    }
    if (page.more) {
      const more = document.createElement('button');
      more.className = 'btn outline moreRequests';
      more.textContent = 'Load older inquiries';
      more.onclick = () => { more.disabled=true; addPage(page.items.at(-1).id).catch(err => {more.disabled=false; notify(err.message);}); };
      holder.append(more);
    }
  }
  await addPage();
}
