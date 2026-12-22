'use strict';
let brokenClip = '';
const defaultPromptAfter = (seconds) => seconds > 60 ? 60 : Math.floor(seconds / 2);
const loopFor = (s) => ({
  mode: 'welcome',
  sound: false,
  seconds: 120,
  promptAfter: defaultPromptAfter(s.attract?.seconds ?? 120),
  tap: 'welcome',
  hint: '',
  src: '',
  filename: '',
  mediaId: '',
  ...s.attract,
});
function currentLoop() {
  const cfg = previewData.loop || loopFor(show);
  if (!preview && typeof device !== 'undefined' && device?.boardMode && !device.scoresOnly && hasLeaderboard(show))
    return { ...cfg, mode: 'leaderboard' };
  return cfg;
}
function enterFromLoop() {
  const start = currentLoop().tap === 'start';
  visitorNav.navigate('welcome');
  if (start && hasContent(availableItems())) checkIn();
}
function loopSource(cfg, items) {
  return cfg.mediaId ? items.find((m) => m.id === cfg.mediaId && m.type === 'video')?.src || '' : cfg.src;
}
// Audio permission is handled by Chrome for this profile. Never synthesize input.
async function startLoopVideo(video, sound, signal, onFailure) {
  video.muted = !sound;
  try {
    await video.play();
  } catch (error) {
    if (signal.aborted) return;
    if (sound && error.name === 'NotAllowedError') {
      video.muted = true;
      try { await video.play(); return; }
      catch { if (signal.aborted) return; }
    }
    onFailure();
  }
}
visitorNav.register('attract', {
  route: false,
  beforeShow({ node, params }) {
    const cfg = currentLoop();
    node.innerHTML = `<div class="loopStage"><button class="tapVideo" type="button" aria-label="Tap to explore"><video ${videoGuard} loop src="${esc(params.src)}"></video>${cfg.hint ? `<span>${esc(cfg.hint)}</span>` : ''}</button>${preview ? btn('exitpreview', 'Exit preview', 'x', 'outline') : ''}</div>`;
    paintBrand(node.firstElementChild, activeBrand());
  },
  onShow({ node, params, signal, onClick, on }) {
    const video = node.querySelector('video');
    onClick('.tapVideo', enterFromLoop);
    const fallback = () => {
      if (signal.aborted) return;
      brokenClip = params.src;
      visitorNav.navigate('welcome');
    };
    on(video, 'error', fallback);
    startLoopVideo(video, currentLoop().sound === true, signal, fallback);
  },
  beforeHide({ node }) {
    node.querySelector('video').pause();
  },
  onHide({ node }) {
    const video = node.querySelector('video');
    video.removeAttribute('src');
    video.load();
  },
});
