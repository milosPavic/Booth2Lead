'use strict';
let iconCatalog;
const symbolCache = new Map();
function iconPicker(form, current) {
  const host = form.querySelector('#iconOptions');
  host.innerHTML = `<div class="iconTools">
 <label class="search">${icon('search', 17)}<input type="search" placeholder="Search icons by name" aria-label="Search icons by name"></label>
 <select aria-label="Icon library"><option value="">All libraries</option><option value="lucide">Lucide</option><option value="fa">Font Awesome Free</option><option value="mi">Google Material</option></select></div>
 <input type="hidden" name="symbol" value="${esc(current)}">
 <div class="iconSelection"></div><div class="iconOptions"></div>
 <div class="iconTools"><button type="button" class="btn ib" aria-label="Previous icons">${icon('chevron-left')}</button><small role="status"></small><button type="button" class="btn ib" aria-label="Next icons">${icon('chevron-right')}</button></div>`;
  const q = host.querySelector('input[type=search]'),
    family = host.querySelector('select'),
    selected = host.querySelector('.iconSelection'),
    grid = host.querySelector('.iconOptions'),
    info = host.querySelector('small');
  const [prev, next] = host.querySelectorAll('button');
  const label = (id) => id.split(':').pop().replaceAll('-', ' ');
  const prefix = (id) => (id.includes(':') ? id.split(':')[0] : 'lucide');
  const source = (id) =>
    ({
      fas: 'FA Solid',
      far: 'FA Regular',
      fab: 'FA Brands',
      mi: 'Material Filled',
      mo: 'Material Outlined',
      lucide: 'Lucide',
    })[prefix(id)];
  const art = (id) => symbolCache.get(id) || show.collectionArt?.[id] || icons[id];
  let index = 0,
    seq = 0,
    timer,
    loaded = false;
  function mark() {
    const id = form.elements.symbol.value;
    selected.innerHTML =
      collectionSymbol(id, 22, art(id)) + `<strong>${esc(label(id))}</strong><small>${source(id)}</small>`;
    grid
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.symbol === id)));
  }
  async function render() {
    const token = ++seq;
    try {
      info.textContent = 'Loading icons…';
      iconCatalog ||= Object.keys(await api('./collection-index.json'));
      const needle = q.value.toLowerCase().trim().replace(/[_-]+/g, ' ');
      const terms = needle.split(/\s+/);
      const selectedId = form.elements.symbol.value;
      const all = iconCatalog.filter((id) => {
        const f = prefix(id);
        return (
          (!family.value ||
            (family.value === 'fa'
              ? f.startsWith('fa')
              : family.value === 'mi'
                ? ['mi', 'mo'].includes(f)
                : f === family.value)) &&
          terms.every((t) => label(id).includes(t))
        );
      });
      const top = needle
        ? all.filter((id) => label(id) === needle)
        : [selectedId, ...schema.collectionIcons].filter((id) => all.includes(id));
      const sorted = [...new Set([...top, ...all])];
      const size = 32,
        start = index * size,
        page = sorted.slice(start, start + size);
      const missing = page.filter((id) => !art(id));
      if (missing.length) {
        const data = await api('./api.php?op=artwork&ids=' + encodeURIComponent(missing.join(',')));
        for (const [id, svg] of Object.entries(data)) symbolCache.set(id, svg);
      }
      if (token !== seq || !host.isConnected) return;
      prev.disabled = index === 0;
      next.disabled = start + size >= sorted.length;
      info.textContent = sorted.length
        ? `${start + 1}–${start + page.length} of ${sorted.length.toLocaleString('en-US')}`
        : 'No matching icons';
      grid.innerHTML = page
        .map(
          (id) =>
            `<button type="button" class="btn ib" data-symbol="${id}" title="${label(id)} · ${source(id)}" aria-label="${label(id)} · ${source(id)}">${collectionSymbol(id, 22, art(id))}</button>`,
        )
        .join('');
      mark();
    } catch {
      info.textContent = 'Could not load icons. Retry your search.';
    }
  }
  grid.onclick = (e) => {
    const b = e.target.closest('[data-symbol]');
    if (b) {
      form.elements.symbol.value = b.dataset.symbol;
      mark();
    }
  };
  prev.onclick = () => {
    index--;
    render();
  };
  next.onclick = () => {
    index++;
    render();
  };
  q.oninput = family.onchange = () => {
    clearTimeout(timer);
    index = 0;
    timer = setTimeout(render, 100);
  };
  q.onkeydown = (e) => {
    if (e.key === 'Enter') e.preventDefault();
  };
  return () => {
    if (!loaded) {
      loaded = true;
      render();
    }
  };
}
