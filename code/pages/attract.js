'use strict';
let brokenClip = '';
const defaultPromptAfter = (seconds) => seconds > 60 ? 60 : Math.floor(seconds / 2);
const loopFor = (s) => ({
  mode: 'welcome',
  seconds: 120,
  promptAfter: defaultPromptAfter(s.attract?.seconds ?? 120),
  tap: 'welcome',
  hint: '',
  src: '',
  filename: '',
  mediaId: '',
  ...s.attract,
});
const currentLoop = () => previewData.loop || loopFor(show);
function loopSource(cfg, items) {
  return cfg.mediaId ? items.find((m) => m.id === cfg.mediaId && m.type === 'video')?.src || '' : cfg.src;
}
visitorNav.register('attract', {
  beforeShow({ node, params }) {
    const cfg = currentLoop();
    node.innerHTML = `<div class="loopStage"><button class="tapVideo" type="button" aria-label="Tap to explore"><video ${videoGuard} muted autoplay loop src="${esc(params.src)}"></video>${cfg.hint ? `<span>${esc(cfg.hint)}</span>` : ''}</button>${preview ? btn('exitpreview', 'Exit preview', 'x', 'outline') : ''}</div>`;
    paintBrand(node.firstElementChild, activeBrand());
  },
  onShow({ node, params, signal }) {
    stopIdle();
    const video = node.querySelector('video');
    node.querySelector('.tapVideo').addEventListener(
      'click',
      () => {
        visitorNav.navigate('welcome');
        if (currentLoop().tap === 'start' && hasContent(availableItems())) checkIn();
      },
      { signal },
    );
    const fallback = () => {
      if (signal.aborted) return;
      brokenClip = params.src;
      visitorNav.navigate('welcome');
    };
    video.muted = true;
    video.addEventListener('error', fallback, { signal });
    video.play().catch(fallback);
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
