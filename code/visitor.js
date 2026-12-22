'use strict';
const $ = (q) => document.querySelector(q),
  root = $('#root'),
  modal = $('#modal');
const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
let icons,
  show,
  flashTimer,
  statsID = '',
  previewData = {};
const icon = (name, size = 19) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[{ scan: 'scan-line', chart: 'chart-no-axes-column', bag: 'shopping-bag' }[name] || name] || ''}</svg>`;
const btn = (a, label, i = '', cls = '', extra = '') =>
  `<button type="button" data-act="${a}" class="btn ${cls}" ${extra}>${i ? icon(i, 18) : ''}${label}</button>`;
const ib = (a, i, label, cls = '') => btn(a, '', i, 'ib ' + cls, `title="${label}" aria-label="${label}"`);
const kind = { image: 'Image', video: 'Video', pdf: 'PDF' },
  glyph = { image: 'image', video: 'video', pdf: 'file-text' };
const time = (n) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
const titleFor = (s) =>
  s.company
    .split(/\s+/)
    .slice(0, 2)
    .map((t) => t[0])
    .join('')
    .toUpperCase();
function notify(t) {
  const n = $('#notice');
  n.textContent = t;
  n.classList.add('on');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => n.classList.remove('on'), 3800);
}
function clearNotice() {
  clearTimeout(flashTimer);
  const n = $('#notice');
  n.classList.remove('on');
  n.textContent = '';
}
async function api(url, opt = {}) {
  const res = await fetch(url, opt);
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('Local server unavailable. Check the launcher.');
  }
  if (res.status === 401 && typeof studioUser !== 'undefined' && studioUser) location.replace('./studio.php');
  if (!res.ok || data.error)
    throw Object.assign(new Error(data.error || 'Request failed'), {
      blocked: !!data.blocked,
      disconnected: !!data.disconnected,
      captchaRequired: !!data.captchaRequired,
      status: res.status,
    });
  return data;
}
let closer = null;
function closeDialog() {
  const hadViewer = modal.querySelector('.viewer');
  if (closer) closer();
  closer = null;
  modal.close();
  modal.innerHTML = '';
  modal.className = '';
  delete modal.dataset.look;
  modal.removeAttribute('style');
  if (hadViewer) visitorNav.syncUrl();
}
modal.oncancel = (e) => {
  e.preventDefault();
  closeDialog();
};
modal.onclick = (e) => {
  if (e.target === modal) {
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDialog();
  }
};
function dialog(title, content, cls = '') {
  closeDialog();
  if (visitorNav.current && show) paintBrand(modal, activeBrand());
  modal.className = cls;
  modal.innerHTML = `<div class="dialogtitle"><h2>${esc(title)}</h2>${ib('close', 'x', 'Close')}</div>${content}`;
  modal.showModal();
}
function submit(fn) {
  return async (e) => {
    e.preventDefault();
    let f = e.target,
      b = f.querySelector('button:not([type=button])');
    if (b) b.disabled = true;
    try {
      await fn(f);
    } catch (err) {
      let n = f.querySelector('.error');
      if (!n) {
        n = document.createElement('p');
        n.className = 'error';
        f.append(n);
      }
      n.textContent = err.message;
    } finally {
      if (b) b.disabled = false;
    }
  };
}
const groupOf = (id) => show.collections.find((g) => g.id === id);
const groupCount = (n) => n + ' item' + (n === 1 ? '' : 's');
function collectionSymbol(id, size = 22, svg = show?.collectionArt?.[id]) {
  if (!svg) return icon(id, size);
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`;
}
function collectionImage(g, media, products) {
  if (g.cover || g.icon) return g.cover || '';
  const first = media.find((m) => m.visible && g.items.includes(m.id) && (m.cover || m.type === 'image'));
  if (first) return first.cover || first.src;
  const product = products.find((p) => p.visible && g.products?.includes(p.id));
  if (!product) return '';
  const linked = media.find((m) => m.visible && product.items.includes(m.id) && (m.cover || m.type === 'image'));
  return product.cover || linked?.cover || linked?.src || '';
}
function collectionCover(g) {
  const src = collectionImage(g, show.media, show.products);
  return src
    ? `<img src="${esc(src)}" alt="">`
    : `<div class="symbol">${collectionSymbol(g.icon || 'layers', 46)}</div>`;
}
function thumbnail(m) {
  let visual =
    m.cover || m.type === 'image'
      ? `<img src="${esc(m.cover || m.src)}" alt="">`
      : m.type === 'video'
        ? `<video ${videoGuard} muted preload="metadata" src="${esc(m.src)}#t=0.1"></video>`
        : `<div class="paper">${icon('file-text', 54)}<b>PDF</b></div>`;
  return `${visual}${m.type === 'video' ? `<span class="play">${icon('play', 21)}</span>${m.id === 'demo-1' ? '<span class="duration">0:12</span>' : ''}` : ''}${m.visible ? '' : `<span class="hiddenflag">${icon('eye-off', 14)} ${m.gamesOnly ? 'Games only' : 'Hidden'}</span>`}`;
}
function empty(i, title, sub, action = '') {
  return `<div class="empty">${icon(i, 31)}<h3>${esc(title)}</h3><p>${esc(sub)}</p>${action}</div>`;
}
let prizeVisit = { claims: {} };
let session = null,
  basket = [],
  sources = new Map(),
  viewStart = 0,
  activeView = null,
  idleTimer,
  preview = false;
const idlePrompt = document.createElement('booth-idle-prompt');
idlePrompt.addEventListener('continue', idle);
// Arm the same inactivity policy even for a module that only defines onShow/onHide.
visitorNav.onNavigate = (ctx) => {
  ctx.onAction('browse', (id) => visitorNav.openTab(id, availableItems()));
  if (ctx.page?.content && !preview && session && show.modules.analytics) recordTabOpen(ctx);
  idle();
};
function availableItems() {
  return showCatalog(show);
}
function stopIdle() {
  clearTimeout(idleTimer);
  idlePrompt.remove();
}
function showIdlePrompt(seconds, total) {
  if (!idlePrompt.isConnected) {
    paintBrand(idlePrompt, activeBrand());
    idlePrompt.open(modal.open ? modal : document.body);
  }
  idlePrompt.update(seconds, total);
}
function returnToIdle() {
  // A staff sync may redraw the idle screen underneath the staff dialog.
  if (!modal.querySelector('#cacheState')) masterReset();
  if (standAloneSurvey()) {
    visitorNav.navigate('survey', { only: true });
    return;
  }
  const cfg = currentLoop();
  if (cfg.mode === 'leaderboard' && hasLeaderboard(show)) {
    visitorNav.navigate('leaderboard', { mode: 'idle' });
    return;
  }
  const src = cfg.mode === 'video' && loopSource(cfg, availableItems().items);
  if (src && src !== brokenClip) visitorNav.navigate('attract', { src });
  else visitorNav.navigate('welcome');
}
function idle() {
  stopIdle();
  if (!visitorNav.current || visitorNav.current.name === 'attract' ||
      (visitorNav.current.name === 'leaderboard' && !session)) return;
  if (modal.open && modal.querySelector('#cacheState')) return;
  const cfg = currentLoop();
  const visiting = session || surveyRun?.active || modal.open;
  if (!visiting && (cfg.mode === 'leaderboard' ? !hasLeaderboard(show) :
      cfg.mode === 'welcome' || !loopSource(cfg, availableItems().items) || brokenClip)) return;
  const warning = visiting && cfg.promptAfter ? cfg.seconds - cfg.promptAfter : 0;
  const deadline = Date.now() + cfg.seconds * 1000;
  const position = modal.querySelector('video')?.currentTime;
  function check() {
    const player = modal.querySelector('video');
    // A stalled stream must not hold the previous visitor's session indefinitely.
    if (
      player && !player.paused && !player.ended && !player.error &&
      player.readyState > 2 && player.currentTime !== position
    ) return idle();
    const left = deadline - Date.now();
    if (left <= 0) return finish(false);
    const seconds = Math.ceil(left / 1000);
    if (seconds <= warning) showIdlePrompt(seconds, warning);
    idleTimer = setTimeout(check, left - (seconds - 1) * 1000);
  }
  idleTimer = setTimeout(check, (cfg.seconds - warning) * 1000);
}
for (const event of ['playing', 'waiting', 'pause', 'ended', 'error'])
  modal.addEventListener(event, (e) => {
    if (e.target.tagName === 'VIDEO') idle();
  }, true);
let entryChoice = '',
  visitHint = '';
function maskedEmail(email) {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '';
  const prefix = local.slice(0, -1).match(/^[a-z0-9]{1,2}/i)?.[0] || '';
  const suffix = domain.match(/\.[a-z]{2,6}$/i)?.[0] || '';
  return prefix + '•••@•••' + suffix;
}
function newVisit(values = {}) {
  return {
    start: Date.now(),
    slug: show.slug,
    id: crypto.randomUUID(),
    name: '',
    email: '',
    badge: '',
    consent: false,
    tracking: false,
    ts: Date.now(),
    views: [],
    productViews: [],
    moduleOpens: {},
    games: [],
    requested: [],
    ...values,
  };
}
function start(values = {}, phoneHint = '', route = null, saved = null) {
  closeDialog();
  clearNotice();
  surveyRun = null;
  visitHint = values.phoneRef ? phoneHint || 'Checked in' : maskedEmail(values.email || '');
  statsID = saved?.statsID || crypto.randomUUID();
  prizeVisit = { id: crypto.randomUUID(), claims: {} };
  session = saved?.visit || newVisit(values);
  basket = [];
  sources.clear();
  if (!saved) record();
  visitorNav.navigate(route?.name || entryChoice || firstPage(show, availableItems()), route?.params);
}
// Shared visit data survives tab changes. Save it before clearing the
// page and its module state. The display, cached shows and outbox stay intact.
function masterReset() {
  closeDialog();
  clearNotice();
  record(session, statsID, true);
  visitorNav.reset();
  session = null;
  prizeVisit = { claims: {} };
  statsID = '';
  entryChoice = '';
  visitHint = '';
  activeView = null;
  viewStart = 0;
  basket = [];
  sources.clear();
  stopIdle();
}
function finish(thanks, exit = false) {
  if (exit) {
    masterReset();
    previewData = {};
  } else {
    returnToIdle();
    document.dispatchEvent(new Event('visitended'));
  }
  if (thanks) notify('Thank you for visiting!');
}
function extraLeadFields(name) {
  const fields = show.checkin.fields || (typeof schema !== 'undefined' && schema?.leadFields) || {};
  const field = key => `<label class="field">${esc(fields[key])}<input name="lead_${key}" data-touch-keys inputmode="none" autocomplete="off" maxlength="${['first','last'].includes(key) ? 44 : 120}"></label>`;
  return `${name ? `<div class="leadFields">${field('first')}${field('last')}</div>` : ''}
    <details class="leadMore"><summary>Business details (optional)</summary>
    <div class="leadFields">${Object.keys(fields).filter(key => key !== 'first' && key !== 'last').map(field).join('')}</div></details>`;
}
function contactFields(request) {
  const useSaved = request && (session?.email || session?.phoneRef);
  const email = request || show.modules.checkin;
  const config = show.contactForms?.[request ? 'basket' : 'checkin'];
  const name = request ? config?.askName !== false : show.modules.checkin && show.checkin?.askName !== false;
  const requireConsent = config?.requireConsent !== false || (!request && show.modules.badge);
  const askConsent = requireConsent && !(useSaved && session.consent);
  const askTracking = show.modules.analytics && config?.offerTracking !== false && !session?.tracking;
  const company = esc(show.company);
  const agreement = request
    ? `I agree to share my details with ${company} to receive my selection.`
    : `I agree to share my details with ${company} for follow-up about this visit.` +
      (show.modules.badge && show.badgeProfile ? ' Scanning my badge lets the exhibitor retrieve my registration details.' : '');
  let recipient = '';
  if (useSaved)
    recipient = `<div class="savedRecipient"><strong>${icon('mail')}${esc(visitHint || 'Email on file')}</strong>${btn('restartVisit', 'Not you? Start over', '', 'outline')}</div>`;
  else if (email)
    recipient = `<label class="field">Email address<input type="email" data-touch-keys inputmode="none" maxlength="180" name="email" autocomplete="off" placeholder="you@company.com" ${request || !show.modules.badge ? 'required' : ''}></label>`;
  return `${recipient}
 ${!request && show.modules.checkin && show.checkin?.askProfile ? extraLeadFields(name) : name && !session?.phoneRef && !session?.name ? '<label class="field">Name (optional)<input name="name" data-touch-keys inputmode="none" autocomplete="off" maxlength="90"></label>' : ''}
 ${askConsent ? `<label class="tick"><input name="consent" type="checkbox" required>${agreement}</label>`
    : request ? '' : `<p class="contactNotice">By checking in, you share your details with ${company} for follow-up about this visit.</p>`}
 ${askTracking ? '<label class="tick"><input name="tracking" type="checkbox">Link the items I view during this visit to my contact details.</label>' : ''}`;
}
function validScan(provider, badge) {
  if (/[\x00-\x1f\x7f]/.test(badge)) return false;
  if (provider === 'maritz') return /^https:\/\/[^\s]+$/i.test(badge);
  if (provider === 'xpress' || provider === 'csi') {
    const parts = badge.split(provider === 'xpress' ? '$' : '|').map((v) => v.trim());
    return (
      !!parts[3] && (provider === 'xpress' ? /^\d+$/.test(parts[0]) : /^\d+$/.test(parts[1]) && !!parts[2])
    );
  }
  if (provider === 'ats') {
    try {
      const size = atob(badge).length;
      return size >= 16 && size % 16 === 0;
    } catch {
      return false;
    }
  }
  return true;
}
function readContact(f, stage = 'checkin') {
  let a = f.elements,
    email = a.email?.value.trim() ?? session?.email ?? '',
    badge = a.badge?.value.trim() || session?.badge || '';
  if (!email && !badge && !session?.phoneRef) throw new Error('Enter an email address or scan your badge.');
  if (badge && show.prefix && !badge.startsWith(show.prefix))
    throw new Error('Badge does not match this show.');
  if (badge && show.modules.badge && show.badgeProfile && !validScan(show.badgeProfile.provider, badge)) {
    a.badge?.select();
    throw new Error('This code does not match the badge format. Please scan again.');
  }
  const profile = Object.fromEntries(Array.from(a)
    .filter(input => input.name?.startsWith('lead_') && input.value.trim())
    .map(input => [input.name.slice(5), input.value.trim()]));
  return {
    ...(Object.keys(profile).length ? { profile } : {}),
    name: a.name?.value.trim() ?? session?.name ?? [profile.first,profile.last].filter(Boolean).join(' '),
    email,
    badge,
    formStage: stage,
    formVersion: show.version,
    consent: a.consent?.checked ?? !!session?.consent,
    consentSource: a.consent?.checked ? stage : session?.consentSource,
    agreement: a.consent?.checked
      ? { text:a.consent.closest('label').textContent.trim(), at:Date.now() }
      : session?.agreement,
    tracking: !!(a.tracking?.checked || session?.tracking),
    trackingSource: a.tracking?.checked ? stage : session?.trackingSource,
  };
}
function checkIn(destination = '', afterSurvey = false) {
  if (!afterSurvey && activeSurvey(show)?.placement === 'start') {
    surveyRun = null;
    visitorNav.navigate('survey', { entering: true, destination });
    return;
  }
  entryChoice = destination;
  if (!show.modules.checkin && !show.modules.badge) {
    start();
    return;
  }
  dialog(
    show.modules.checkin ? show.checkin?.heading || 'Visitor check-in' : 'Scan your badge',
    `<form id="check" class="pad">${show.modules.badge ? `<label class="field">Badge ID<input name="badge" ${show.modules.checkin ? '' : 'required'} inputmode="none"  autofocus autocomplete="off" maxlength="8192" spellcheck="false" placeholder="Scan or type your badge ID"></label>` : ''}${contactFields(false)}<div class="foot">${btn('guest', 'Skip for now', '', 'outline')}<button class="btn primary">${!show.modules.badge && show.contactForms?.checkin?.requireConsent === false ? 'Check in' : 'Continue'}</button></div></form>`,
  );
  const form = $('#check');
  if (!preview && show.modules.checkin) wirePhoneEntry(form);
  const scan = form.elements.badge;
  if (scan) {
    if (show.badgeProfile) scan.placeholder = 'Scan your badge';
    const feedback = document.createElement('div');
    feedback.className = 'scanFeedback';
    feedback.setAttribute('role', 'status');
    feedback.hidden = true;
    scan.closest('label').after(feedback);
    scan.oninput = () => {
      feedback.hidden = true;
      scan.classList.remove('scanRead', 'scanBad');
    };
    scan.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const code = scan.value.trim();
        const ok =
          !!code &&
          (!show.prefix || code.startsWith(show.prefix)) &&
          validScan(show.badgeProfile?.provider, code);
        feedback.hidden = false;
        feedback.classList.toggle('ok', ok);
        feedback.innerHTML =
          icon(ok ? 'circle-check' : 'x') + (ok ? 'Badge read.' : 'Please scan a valid badge for this show.');
        scan.classList.add(ok ? 'scanRead' : 'scanBad');
        if (!ok) {
          scan.select();
          return;
        }
        const consent = form.elements.consent;
        if (consent.checked) form.requestSubmit();
        else consent.focus();
      }
    };
  }
  $('#check').onsubmit = submit(async (f) => {
    const values = readContact(f);
    if (!values.badge || preview) return start(values);
    // Keep the form open until IndexedDB commits. Never retain an unconfirmed scan.
    if (!values.consent) throw Error('Please confirm consent.');
    const saved = { visit:newVisit(values), statsID:crypto.randomUUID() };
    if (!await record(saved.visit,saved.statsID)) throw Error('Scan not saved. Try again or ask booth staff.');
    if (f.isConnected && modal.open && !session) start(values,'',null,saved);
  });
  idle();
}
// All displays share one show. Device IDs are only used for sync and reporting.
function showCatalog(s) {
  const visible = s.media.filter((m) => m.visible);
  const assigned = new Set(s.collections.flatMap((g) => g.items));
  const productIds = new Set((s.products || []).filter((p) => p.visible).map((p) => p.id));
  const assignedProducts = new Set(s.collections.flatMap((g) => g.products || []));
  const groups = visibleCollections(s.collections).filter(
    (g) =>
      g.visible &&
      (visible.some((m) => g.items.includes(m.id)) || g.products?.some((id) => productIds.has(id))),
  );
  const allowedProducts = new Set(groups.flatMap((g) => g.products || []));
  const allowed = new Set(groups.flatMap((g) => g.items));
  const items = visible.filter((m) => allowed.has(m.id) || (s.home === 'media' && !assigned.has(m.id)));
  const products = (s.products || []).filter(
    (p) => p.visible && (!assignedProducts.has(p.id) || allowedProducts.has(p.id)));
  const map = s.modules?.map && s.moduleContent?.map;
  const published = map ? visibleCollections(s.collections,true) : groups;
  const extra = new Set(published.flatMap(g=>g.items));
  const allItems = map ? visible.filter(m=>extra.has(m.id) || (s.home === 'media' && !assigned.has(m.id))) : items;
  const allIds = new Set(published.flatMap(g=>g.products || []));
  const allProducts = map ? (s.products || []).filter(p=>p.visible && (!assignedProducts.has(p.id) || allIds.has(p.id))) : products;
  return {
    groups, products, allProducts, allItems,
    map: mapCatalog(map, published, allProducts, allItems),
    items,
    games: gameOptions(s, items, products),
    survey: activeSurvey(s)?.placement === 'tab',
    extensions: activeSurvey(s)?.placement === 'only' ? {} : s.modules,
  };
}
// A level can narrow its parent's collection. Search and product paging use
// the same visible catalog, including material scoped to this module.
function mapCatalog(map, groups, products, items) {
  const levels = new Map();
  const empty = { levels, pins:[], products:[], items };
  if (!map) return empty;
  const photos = new Map(items.filter(m=>m.type==='image').map(m=>[m.id,m]));
  const memberships = new Map(groups.map(g=>[g.id,new Set(g.products)]));
  const build = (level, parent, allowed) => {
    const image = level.imageId ? photos.get(level.imageId) : parent?.image;
    if (!image) return null;
    if (level.collectionId) allowed = allowed.filter(p=>memberships.get(level.collectionId)?.has(p.id));
    const byId = new Map(allowed.map(p=>[p.id,p]));
    const pins = level.pins.filter(pin=>byId.has(pin.productId));
    const page = { id:level.id || '', parentId:parent?.id || '', title:level.title, image, items,
      inherited:!level.imageId, x:level.x, y:level.y, pins, locations:pins.map(pin=>byId.get(pin.productId)) };
    page.sections = (level.sections || []).map(s=>build(s,page,allowed)).filter(Boolean);
    page.entries = pins.map((pin,i)=>({pin,product:page.locations[i],section:page.id,area:page.title}))
      .concat(page.sections.flatMap(s=>s.entries));
    if (!page.entries.length) return null;
    page.products = [...new Set(page.entries.map(e=>e.product))];
    levels.set(page.id,page);
    return page;
  };
  return { ...(build(map,null,products) || empty), levels };
}
function contextGroup() {
  const product = openProductContext();
  const g = groupOf(visitorNav.current?.params.collection);
  if (product) return g ? { ...product, collectionId: g.id, collectionName: collectionTree(show.collections).label(g.id) } : product;
  return g
    ? { collectionId: g.id, collectionName: collectionTree(show.collections).label(g.id) }
    : { collectionId: '', collectionName: 'All media' };
}
function useFonts(doc, b, stacks) {
  let style = doc.getElementById('b2l-fonts');
  if (!style) {
    style = doc.createElement('style');
    style.id = 'b2l-fonts';
    doc.head.append(style);
  }
  const definitions = b.customFonts
    .map((f) => {
      stacks[f.id] = `"${f.id}", Inter, Arial, sans-serif`;
      const link = new URL(f.src, document.baseURI).href;
      return `@font-face{font-family:"${f.id}";src:url("${link}");font-display:swap;font-weight:100 900}`;
    })
    .join('\n');
  if (style.textContent !== definitions) style.textContent = definitions;
}
function brandFor(s) {
  return {
    layout: 'studio',
    headingFont: 'inter',
    subtitleFont: 'inter',
    bodyFont: 'inter',
    customFonts: [],
    background: '#fbfaf8',
    ink: '#191b20',
    button: s.accent,
    logo: '',
    backgroundImage: '',
    backgroundMediaId: '',
    backgroundDim: 0,
    ...s.branding,
    accent: s.accent,
  };
}
const activeBrand = () => previewData.brand || brandFor(show);
function luminance(color) {
  const [r, g, b] = color.match(/[a-f\d]{2}/gi).map((hex) => {
    const v = parseInt(hex, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const onColor = (color) => (luminance(color) > 0.179 ? '#000000' : '#ffffff');
function contrast(a, b) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function paintBrand(el, b) {
  el.dataset.look = b.layout;
  el.style.setProperty('--photoBrightness', 100 - b.backgroundDim + '%');
  const stacks = {
    inter: 'Inter, Arial, sans-serif',
    georgia: 'Georgia, "Times New Roman", serif',
    trebuchet: '"Trebuchet MS", Arial, sans-serif',
    arial: 'Arial, sans-serif',
  };
  useFonts(el.ownerDocument, b, stacks);
  for (const name of ['headingFont', 'subtitleFont', 'bodyFont'])
    el.style.setProperty('--' + name, stacks[b[name]] || stacks.inter);
  for (const name of ['background', 'ink', 'button', 'accent']) el.style.setProperty('--' + name, b[name]);
  el.style.setProperty('--buttonInk', onColor(b.button));
  el.style.setProperty('--outlineColor', contrast(b.button, b.background) >= 3 ? b.button : b.ink);
  el.style.setProperty('--accentInk', onColor(b.accent));
  el.style.setProperty('--detail', contrast(b.accent, b.background) >= 3 ? b.accent : b.ink);
}
function signature(s, b) {
  return b.logo
    ? `<img class="exhibitorLogo" src="${esc(b.logo)}" alt="${esc(s.company)}">`
    : `<span class="kbadge">${esc(titleFor(s))}</span><strong>${esc(s.company)}</strong>`;
}
function visitorActions(s, mini, browse, ctx) {
  const { ending, entering, only } = ctx?.params || {};
  const isolated = ending || entering || only;
  const checkedIn = browse && !mini && !isolated && (visitHint || session?.badge);
  return (
    (preview && !mini ? btn('exitpreview', '<span>Exit preview</span>', 'x', 'outline', 'aria-label="Exit preview"') : '') +
    (s.modules.businesscard && s.businessCard && !isolated && activeSurvey(s)?.placement !== 'only'
      ? btn('businessCard', browse ? '' : '<span>Save contact</span>', 'contact', 'outline contactButton', 'aria-label="Save contact" title="Save contact"')
      : '') +
    (browse && !isolated && s.modules.basket
      ? btn('basket', cartIcon(), '', 'outline cartButton', 'aria-label="' + cartLabel() + '"')
      : '') +
    (checkedIn
      ? `<span class="visitHint" dir="ltr">${esc(visitHint || 'Badge scanned')}</span>` +
        btn('finish', 'Exit', '', 'primary', 'aria-label="Exit and end visit"')
      : browse
        ? btn(
            entering ? 'skipSurvey' : 'finish',
            only ? 'Start over' : isolated ? 'Skip survey' : 'End visit',
            '',
            'outline',
          )
        : '') +
    (preview && !mini ? ib('fullscreen', 'maximize', 'Full screen') : '')
  );
}
function visitorScreen(s, b, mini = false, browse = false, ctx = null) {
  const avail = showCatalog(s);
  const { ending, entering, only } = ctx?.params || {};
  const isolated = ending || entering || only;
  const controls = visitorActions(s, mini, browse, ctx);
  return `<div class="kiosk${browse ? ' browsing' : ''}"><header><div class="kbrand">${signature(s, b)}</div>${isolated ? '<div class="surveySpacer"></div>' : browse ? visitorMenu(s, avail, ctx) : ''}<div class="actions">${controls}</div></header>
  ${browse ? browsePage(s, avail, ctx) : welcomePage(s, avail, mini, b)}</div>`;
}
function renderVisitor(ctx, browse) {
  const { node } = ctx;
  const category = ctx.params.collection;
  const b = activeBrand();
  const scroll = ctx.activeCategory === category && ctx.activeType === ctx.params?.mediaType ? pageScroller(node)?.scrollTop : 0;
  const chips = ctx.activeCategory === category ? node.querySelector('.collectionOptions')?.scrollLeft : 0;
  ctx.activeCategory = category;
  node.innerHTML = visitorScreen(show, b, false, browse, ctx);
  ctx.activeType = ctx.params?.mediaType;
  paintBrand(node.firstElementChild, b);
  if (scroll && pageScroller(node)) pageScroller(node).scrollTop = scroll;
  const filters = node.querySelector('.collectionOptions');
  if (filters && chips) filters.scrollLeft = chips;
  else if (filters && category) {
    const selected = filters.querySelector('[aria-pressed="true"]');
    if (selected) selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
function view(m) {
  const action =
    session && show.modules.basket
      ? btn('pick:' + m.id, basket.includes(m.id) ? 'Remove from basket' : 'Add to basket', 'bag', 'dark')
      : '';
  const viewer = `<div class="viewer" data-media-id="${esc(m.id)}">${mediaViewer(m)}</div>`;
  if (m.type === 'pdf') {
    dialog(
      m.title,
      viewer +
        `<div class="viewerfoot"><div>${esc(m.description || groupOf(visitorNav.current?.params.collection)?.title || kind[m.type])}</div>${action || btn('close', 'Done', '', 'outline')}</div>`,
      'wide',
    );
  } else {
    dialog(
      m.title,
      viewer + (action ? '<div class="mediaPickAction">' + action + '</div>' : '') +
        '<div class="mediaPager"></div>',
      'wide lightbox',
    );
    if (session && visitorNav.current)
      attachPager(modal.querySelector('.viewer'), modal.querySelector('.mediaPager'),
        lightboxItems(availableItems(), visitorNav.current), m.id, 'media item', view);
  }
  visitorNav.syncUrl();
  const dispose = setupViewer(m);
  closer = dispose;
  if (session && show.modules.analytics) {
    activeView = { id: m.id, title: m.title, ...contextGroup(), at: Date.now(), seconds: 0 };
    session.views.push(activeView);
    viewStart = Date.now();
    record();
    closer = () => {
      dispose();
      if (!activeView) return;
      activeView.seconds = Math.round((Date.now() - viewStart) / 1000);
      activeView = null;
      record();
    };
  }
}
function basketRow(item, media) {
  const product = item.type === 'product';
  const src = product ? productImageSource(item, media)
    : item.cover || (item.type === 'image' ? item.src : '');
  const type = product ? 'Product' : kind[item.type];
  const fallback = icon(product ? 'package-open' : glyph[item.type], 23);
  return `<div class="basketrow">
    <span class="basketThumb">${fallback}${src ? `<img src="${esc(src)}" alt="">` : ''}</span>
    <div><strong>${esc(item.title)}</strong><small>${type}</small></div>
    <button type="button" class="btn ib" data-remove="${esc(item.id)}" aria-label="Remove ${esc(item.title)}">${icon('x', 20)}</button>
  </div>`;
}
function basketForm() {
  const { allItems: media, allProducts: products } = availableItems();
  const items = basket.map((id) => {
    if (!id.startsWith('@')) return media.find((m) => m.id === id);
    const product = products.find((p) => p.id === id.slice(1));
    return product && { ...product, id, type: 'product' };
  }).filter(Boolean);
  const automatic = show.delivery?.mode === 'auto' && (!preview || show.mailEnabled);
  if (!items.length) {
    dialog('Your basket', empty('shopping-cart', 'Your basket is empty',
      'Add products or media to request them by email.', btn('close', 'Continue browsing', '', 'dark')));
    return;
  }
  const count = () => items.length + (items.length === 1 ? ' item' : ' items');
  dialog('Your basket', `<div id="basketReview" class="pad">
    <booth-scroll class="basketItems" label="basket"><div>${items.map((item) => basketRow(item, media)).join('')}</div></booth-scroll>
    <div class="basketActions">
      <button type="button" class="btn outline" id="clearBasket">${icon('trash-2', 17)}Clear basket</button>
      <button type="button" class="btn primary" id="basketSend">${icon('mail', 19)}Send</button>
    </div>
    <div class="basketActions" id="clearPrompt" hidden>
      <strong>Clear basket?</strong>
      <button type="button" class="btn outline" id="cancelClear">Cancel</button>
      <button type="button" class="btn primary" id="confirmClear">Clear all</button>
    </div>
  </div>
  <form class="pad" id="request" hidden>
    <button type="button" class="basketSummary" id="editBasket">${icon('shopping-cart', 19)}
      <strong id="basketCount">${count()}</strong><span>Edit basket</span>${icon('chevron-down', 18)}
    </button>
    <p>${esc(show.company)} will use your email to ${automatic ? 'send a private link when this display connects to the server.' : 'follow up about the items you selected.'}</p>
    ${contactFields(true)}
    <div class="foot"><button type="button" id="backToBasket" class="btn outline">Back</button>
      <button class="btn primary">${automatic ? 'Email my selection' : 'Request by email'}</button>
    </div>
  </form>`, 'basketDialog');
  const review = $('#basketReview'), request = $('#request'), prompt = $('#clearPrompt');
  const actions = $('#basketReview .basketActions');
  function confirmClear(asking) {
    prompt.hidden = !asking;
    actions.hidden = asking;
  }
  function checkout(open) {
    review.hidden = open;
    request.hidden = !open;
    modal.scrollTop = 0;
  }
  $('#basketSend').onclick = () => checkout(true);
  $('#editBasket').onclick = $('#backToBasket').onclick = () => checkout(false);
  $('#clearBasket').onclick = () => confirmClear(true);
  $('#cancelClear').onclick = () => confirmClear(false);
  $('#confirmClear').onclick = () => {
    basket = [];
    sources.clear();
    clearNotice();
    closeDialog();
    visitorNav.refresh();
  };
  review.addEventListener('error', (event) => {
    if (event.target.matches('.basketThumb img')) event.target.remove();
  }, true);
  review.onclick = (event) => {
    const button = event.target.closest('[data-remove]');
    if (!button) return;
    const id = button.dataset.remove;
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) return;
    // Phone handoff and email submission share this live selection.
    items.splice(index, 1);
    basket = basket.filter((key) => key !== id);
    sources.delete(id);
    button.closest('.basketrow').remove();
    $('#basketCount').textContent = count();
    confirmClear(false);
    if (!items.length) {
      clearNotice();
      closeDialog();
    }
    visitorNav.refresh();
  };
  if (!preview && !session.email && !session.badge && !session.phoneRef)
    wirePhoneEntry(request, items);
  request.onsubmit = submit(async (f) => {
    if (request.hidden || !session || !items.length) return;
    const visit = session;
    const previous = { ...visit };
    const c = readContact(f, 'basket');
    Object.assign(session, c);
    session.mailMode = automatic ? 'auto' : 'staff';
    session.requested = items.map(({ id, title, type }) => ({
      id: type === 'product' ? id.slice(1) : id,
      kind: type === 'product' ? 'product' : 'media',
      title,
      ...(session.tracking ? sources.get(id) : {}),
    }));
    const saved = await record();
    if (visit !== session) return;
    if (!saved) {
      session = previous;
      throw Error('Unable to save your request. Please try again.');
    }
    finishByVisitor(false);
    notify(
      preview
        ? 'Preview complete. No request was saved.'
        : automatic
          ? 'Saved. Your email will be queued when connected.'
          : 'Request recorded for follow-up. Thank you!',
    );
  });
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const [a, id] = b.dataset.act.split(':'),
    m = show?.media.find((x) => x.id === id);
  try {
    switch (a) {
      case 'close':
        closeDialog();
        break;
      case 'view':
        view(m);
        break;
      case 'fullscreen':
        await (document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen());
        break;
      case 'guest':
        start();
        break;
      case 'skipSurvey':
        continueAfterSurvey();
        break;
      case 'finish':
        finishByVisitor(true);
        break;
      case 'restartVisit':
        finish(false);
        break;
      case 'pick':
        if (basket.includes(id)) {
          basket = basket.filter((x) => x !== id);
          sources.delete(id);
        } else {
          basket.push(id);
          const p = id.startsWith('@') && show.products.find((p) => p.id === id.slice(1));
          sources.set(id, p ? { ...contextGroup(), productId: p.id, productName: p.title } : contextGroup());
          if (basket.length === 1) notify('Added. Tap the cart to request your selection by email.');
        }
        if (b.closest('.mediaPickAction')) {
          b.innerHTML = icon('bag', 18) + (basket.includes(id) ? 'Remove from basket' : 'Add to basket');
          visitorNav.refresh();
        } else {
          closeDialog();
          visitorNav.refresh();
        }
        break;
      case 'basket':
        basketForm();
        break;
      case 'businessCard':
        openBusinessCard();
        break;
      case 'retry':
        location.reload();
        break;
    }
  } catch (err) {
    notify(err.message);
  }
});
for (let name of ['pointerdown', 'keydown', 'touchmove', 'wheel', 'input', 'click'])
  document.addEventListener(
    name,
    (e) => {
      if (visitorNav.current && !idlePrompt.contains(e.target)) idle();
    },
    { passive: true },
  );

function startupError(err) {
  root.innerHTML = `<div class="loading">${esc(err.message)} <button class="btn outline" data-act="retry">Retry</button></div>`;
}

// Scroll only the card viewport. Keep native touch momentum and a generous drag target.
class BoothScroll extends HTMLElement {
  connectedCallback() {
    if (!this.querySelector('.scrollBox')) {
      const area = document.createElement('div');
      area.className = 'scrollBox';
      area.id = 'scroll-' + crypto.randomUUID();
      // Tab reaches the cards and the keyboard-controlled scroll rail directly.
      area.tabIndex = -1;
      area.append(...this.childNodes);
      this.append(area);
      this.insertAdjacentHTML(
        'beforeend',
        `<div class="scrollRail" role="scrollbar" aria-label="Scroll ${esc(this.getAttribute('label') || 'items')}" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-controls="${area.id}" tabindex="0" hidden><span></span></div>`,
      );
    }
    const area = this.querySelector('.scrollBox'),
      rail = this.querySelector('.scrollRail'),
      thumb = rail.firstElementChild;
    let drag = null,
      travel = 0,
      max = 0;
    const draw = () => {
      const portion = max > 0 ? Math.min(1, Math.max(0, area.scrollTop / max)) : 0;
      thumb.style.transform = 'translateY(' + portion * travel + 'px)';
      rail.setAttribute('aria-valuenow', Math.round(portion * 100));
    };
    this.update = () => {
      max = Math.max(0, area.scrollHeight - area.clientHeight);
      rail.hidden = max <= 1;
      if (rail.hidden) return;
      const h = rail.clientHeight,
        size = Math.min(h, Math.max(48, (h * area.clientHeight) / area.scrollHeight));
      thumb.style.height = size + 'px';
      travel = h - size;
      draw();
    };
    const move = (e) => {
      if (drag?.id !== e.pointerId || !travel) return;
      area.scrollTop = ((e.clientY - rail.getBoundingClientRect().top - drag.offset) * max) / travel;
    };
    rail.onpointerdown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      rail.setPointerCapture(e.pointerId);
      drag = {
        id: e.pointerId,
        offset: e.target === thumb ? e.clientY - thumb.getBoundingClientRect().top : thumb.clientHeight / 2,
      };
      move(e);
    };
    rail.onpointermove = move;
    rail.onlostpointercapture = () => {
      drag = null;
    };
    rail.onkeydown = (e) => {
      const step = area.clientHeight * 0.85;
      const by = { ArrowUp: -72, ArrowDown: 72, PageUp: -step, PageDown: step, Home: -max, End: max }[e.key];
      if (typeof by === 'number') {
        e.preventDefault();
        area.scrollTop += by;
      }
    };
    area.onscroll = draw;
    this.observer = new ResizeObserver(this.update);
    this.observer.observe(area);
    if (area.firstElementChild) this.observer.observe(area.firstElementChild);
  }
  disconnectedCallback() {
    this.observer?.disconnect();
  }
}
customElements.define('booth-scroll', BoothScroll);
function cartLabel() {
  return 'Basket, ' + basket.length + (basket.length === 1 ? ' item' : ' items');
}
function cartIcon() {
  return icon('shopping-cart', 24) + (basket.length ? `<b>${basket.length}</b>` : '');
}
