'use strict';
// Reuse rendered pages on repeat opens. Keep a small hot set in RAM and compressed pages on disk.
const pageImages = (() => {
  const recent = new Map();
  const persistent = window.caches
    ? caches.open('b2l-pdf-pages-v1').catch(() => null)
    : Promise.resolve(null);
  const key = (src, n) =>
    new URL('./.pdf-preview?doc=' + encodeURIComponent(src) + '&page=' + n, document.baseURI).href;
  function remember(id, value) {
    recent.delete(id);
    recent.set(id, value);
    while (recent.size > 6) recent.delete(recent.keys().next().value);
    return value;
  }
  async function get(src, n) {
    const id = key(src, n);
    if (recent.has(id)) return remember(id, recent.get(id));
    try {
      const saved = await (await persistent)?.match(id);
      if (!saved) return null;
      const count = Number(saved.headers.get('X-Pages'));
      if (!count) return null;
      const image = await createImageBitmap(await saved.blob());
      return remember(id, { image, count });
    } catch {
      return null;
    }
  }
  function put(src, n, value) {
    const id = key(src, n);
    remember(id, value);
    value.image.toBlob(
      async (blob) => {
        if (!blob) return;
        try {
          const store = await persistent;
          if (!store) return;
          const keys = await store.keys();
          if (keys.length >= 240)
            await Promise.all(keys.slice(0, keys.length - 239).map((k) => store.delete(k)));
          await store.put(
            id,
            new Response(blob, { headers: { 'Content-Type': blob.type, 'X-Pages': String(value.count) } }),
          );
        } catch {
          /* In-memory page reuse still works with limited device storage. */
        }
      },
      'image/webp',
      0.95,
    );
    return value;
  }
  return { get, put };
})();
function setupDocument(host, src) {
  const viewport = host.querySelector('.paperViewport'),
    canvas = host.querySelector('canvas'),
    pageLabel = host.querySelector('output'),
    error = host.querySelector('.viewerError');
  const prev = host.querySelector('.prevPage'),
    next = host.querySelector('.nextPage'),
    zoom = host.querySelector('.zoomPaper');
  let closed = false,
    task,
    loading,
    number = 1,
    count = 0,
    revision = 0,
    preloadTimer,
    current,
    level = 0;
  const inFlight = new Map(),
    renders = new Set(),
    levels = [1, 1.2, 1.5, 1.7, 2];
  async function load() {
    const pdf = await import('./assets/pdfjs/pdf.min.mjs');
    if (closed) return;
    const base = new URL('./assets/pdfjs/', document.baseURI).href;
    pdf.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
    task = pdf.getDocument({
      url: new URL(src, document.baseURI).href,
      cMapUrl: base + 'cmaps/',
      cMapPacked: true,
      standardFontDataUrl: base + 'standard_fonts/',
      wasmUrl: base + 'wasm/',
      iccUrl: base + 'iccs/',
      isEvalSupported: false,
      enableXfa: false,
    });
    return task.promise;
  }
  async function read(n) {
    const saved = await pageImages.get(src, n);
    if (saved || closed) return saved;
    const doc = await (loading ||= load());
    if (closed) return;
    const page = await doc.getPage(n);
    if (closed) return;
    const size = page.getViewport({ scale: 1 });
    const view = page.getViewport({ scale: 2048 / Math.max(size.width, size.height) });
    const image = document.createElement('canvas');
    image.width = Math.ceil(view.width);
    image.height = Math.ceil(view.height);
    const render = page.render({ canvas: image, canvasContext: image.getContext('2d'), viewport: view });
    renders.add(render);
    try {
      await render.promise;
      return pageImages.put(src, n, { image, count: doc.numPages });
    } finally {
      renders.delete(render);
      page.cleanup();
    }
  }
  function fetchPage(n) {
    if (!inFlight.has(n))
      inFlight.set(
        n,
        read(n).finally(() => inFlight.delete(n)),
      );
    return inFlight.get(n);
  }
  function fit() {
    if (!current || closed) return;
    const k =
      Math.min((viewport.clientWidth - 16) / canvas.width, (viewport.clientHeight - 16) / canvas.height) *
      levels[level];
    canvas.style.width = canvas.width * k + 'px';
    canvas.style.height = canvas.height * k + 'px';
    viewport.style.touchAction = level ? 'pan-x pan-y' : 'pan-y';
  }
  async function showPage(n) {
    if (closed || n < 1 || (count && n > count)) return;
    const request = ++revision;
    number = n;
    clearTimeout(preloadTimer);
    try {
      const value = await fetchPage(n);
      if (closed || request !== revision || !value) return;
      current = value.image;
      count = value.count;
      canvas.width = current.width;
      canvas.height = current.height;
      canvas.getContext('2d').drawImage(current, 0, 0);
      fit();
      viewport.scrollTo(0, 0);
      pageLabel.textContent = n + ' / ' + count;
      error.textContent = '';
      prev.disabled = n === 1;
      next.disabled = n === count;
      preloadTimer = setTimeout(async () => {
        for (const neighbor of [n + 1, n - 1]) {
          if (closed || request !== revision) return;
          if (neighbor > 0 && neighbor <= count) await fetchPage(neighbor).catch(() => {});
        }
      }, 160);
    } catch (err) {
      if (closed || request !== revision) return;
      error.textContent = 'This document could not be displayed.';
      pageLabel.textContent = '—';
      console.warn('PDF rendering failed', err.message);
    }
  }
  prev.onclick = () => showPage(number - 1);
  next.onclick = () => showPage(number + 1);
  zoom.textContent = '1×';
  zoom.setAttribute('aria-label', 'Change zoom');
  zoom.onclick = () => {
    level = (level + 1) % levels.length;
    zoom.textContent = levels[level] + '×';
    fit();
    viewport.scrollTo((viewport.scrollWidth - viewport.clientWidth) / 2, 0);
  };
  let touch;
  viewport.onpointerdown = (e) => {
    if (level === 0 && e.isPrimary) touch = { x: e.clientX, y: e.clientY };
  };
  viewport.onpointercancel = () => {
    touch = null;
  };
  viewport.onpointerup = (e) => {
    if (!touch || level) return;
    const dx = e.clientX - touch.x,
      dy = e.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) showPage(number + (dx < 0 ? 1 : -1));
  };
  const resize = new ResizeObserver(fit);
  resize.observe(viewport);
  showPage(1);
  return () => {
    closed = true;
    clearTimeout(preloadTimer);
    resize.disconnect();
    for (const render of renders) render.cancel();
    task?.destroy().catch(() => {});
    canvas.width = canvas.height = 0;
  };
}
