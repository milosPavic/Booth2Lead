'use strict';
// Touch controls stay inside the application. No browser video controls or external links.
const videoGuard =
  'playsinline disablepictureinpicture disableremoteplayback controlslist="nodownload nofullscreen noremoteplayback noplaybackrate" draggable="false" tabindex="-1"';
function mediaViewer(m) {
  const src = esc(m.src);
  if (m.type === 'image') return `<img draggable="false" src="${src}" alt="${esc(m.title)}">`;
  const expand = `<button type="button" class="expand" aria-label="Expand">${icon('maximize', 21)}</button>`;
  if (m.type === 'video')
    return `<div class="movie">
    <video ${videoGuard} preload="auto" src="${src}"></video>
    <button class="surfacePlay" type="button" aria-label="Pause video"><span>${icon('play', 33)}</span></button>
    <div class="playbar"><button class="togglePlay" type="button" aria-label="Pause"></button>
    <output class="elapsed">0:00</output><input type="range" aria-label="Video position" min="0" max="1" step="0.1" value="0" disabled>
    <output class="durationText">0:00</output>${expand}</div>
    <p class="viewerError" role="status"></p></div>`;
  return `<div class="documentView"><div class="paperViewport"><canvas role="img" aria-label="${esc(m.title)}"></canvas></div>
    <div class="playbar"><button class="prevPage" aria-label="Previous page" disabled>${icon('chevron-left')}</button><output>Loading…</output>
    <button class="nextPage" aria-label="Next page" disabled>${icon('chevron-right')}</button>
    <button class="zoomPaper" aria-label="Zoom in">+</button>${expand}</div><p class="viewerError" role="status"></p></div>`;
}
function setupViewer(m) {
  const host = modal.querySelector('.viewer');
  if (m.type === 'image') {
    const image = host.querySelector('img');
    const sizeImage = () => {
      if (host.isConnected && image.naturalHeight)
        modal.style.setProperty('--assetRatio', image.naturalWidth / image.naturalHeight);
    };
    image.onload = sizeImage;
    sizeImage();
    return () => {
      image.onload = null;
    };
  }
  const expand = host.querySelector('.expand');
  expand.onclick = () => {
    const large = modal.classList.toggle('expanded');
    expand.setAttribute('aria-label', large ? 'Restore size' : 'Expand');
    expand.innerHTML = icon(large ? 'minimize' : 'maximize', 21);
  };
  return m.type === 'video' ? setupMovie(host) : setupDocument(host, m.src);
}
function setupMovie(host) {
  const video = host.querySelector('video'),
    surface = host.querySelector('.surfacePlay'),
    toggle = host.querySelector('.togglePlay'),
    range = host.querySelector('input'),
    error = host.querySelector('.viewerError');
  const pauseIcon =
    '<svg width="22" height="22" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true"><rect x="5" y="3" width="4" height="16" rx="1"/><rect x="13" y="3" width="4" height="16" rx="1"/></svg>';
  const showState = () => {
    const paused = video.paused;
    toggle.innerHTML = paused ? icon('play', 22) : pauseIcon;
    toggle.setAttribute('aria-label', paused ? 'Play' : 'Pause');
    surface.setAttribute('aria-label', paused ? 'Play video' : 'Pause video');
    surface.classList.toggle('paused', paused);
  };
  const update = () => {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    range.max = duration || 1;
    range.disabled = !duration;
    range.value = video.currentTime;
    range.style.setProperty('--progress', (duration ? (video.currentTime / duration) * 100 : 0) + '%');
    if (video.videoHeight) modal.style.setProperty('--assetRatio', video.videoWidth / video.videoHeight);
    host.querySelector('.elapsed').textContent = time(Math.floor(video.currentTime));
    host.querySelector('.durationText').textContent = time(Math.floor(duration));
  };
  video.controls = false;
  video.onplay = video.onpause = showState;
  video.onloadedmetadata = video.ontimeupdate = video.ondurationchange = update;
  video.onended = () => {
    if (host.isConnected) closeDialog();
  };
  video.onerror = () => {
    error.textContent = 'This video is unavailable.';
  };
  range.oninput = () => {
    video.currentTime = Number(range.value);
  };
  toggle.onclick = surface.onclick = () => (video.paused ? video.play().catch(showState) : video.pause());
  showState();
  video.play().catch(showState);
  return () => {
    video.onended =
      video.onerror =
      video.ontimeupdate =
      video.ondurationchange =
      video.onloadedmetadata =
      video.onplay =
      video.onpause =
        null;
    video.pause();
    video.removeAttribute('src');
    video.load();
  };
}
// Keep mouse, pen and touch actions inside the visitor surface. Never intercept scanner text or Enter.
for (const event of ['contextmenu', 'dragstart', 'selectstart', 'drop', 'dragover']) {
  document.addEventListener(
    event,
    (e) => {
      if (event === 'selectstart' && e.target.closest?.('input,textarea')) return;
      if (visitorNav.current || document.getElementById('pair') || e.target.closest?.('.viewer,#idleMock video')) e.preventDefault();
    },
    true,
  );
}
document.addEventListener(
  'wheel',
  (e) => {
    if (visitorNav.current && e.ctrlKey) e.preventDefault();
  },
  { passive: false },
);
document.addEventListener(
  'keydown',
  (e) => {
    if (!visitorNav.current && !document.getElementById('pair')) return;
    if (e.ctrlKey && e.altKey && e.code === 'KeyS') return;
    const command = (e.ctrlKey || e.metaKey) && !e.altKey;
    if (
      [
        'F1',
        'F3',
        'F5',
        'F6',
        'F11',
        'F12',
        'ContextMenu',
        'BrowserBack',
        'BrowserForward',
        'BrowserRefresh',
      ].includes(e.key) ||
      (command && /^(Key[DFGHJLNOPRSTUW]|Digit[0-9]|Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(e.code)) ||
      (e.altKey && !e.ctrlKey && ['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key))
    )
      e.preventDefault();
  },
  true,
);
