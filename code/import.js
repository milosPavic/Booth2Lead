'use strict';
// Only the editor stores pending spreadsheet rows. A catalog never references a local File.
const Imports = (() => {
  const fields = {
    products: {
      title: ['Product name', 'product', 'name', 'title', 'naziv', 'proizvod'],
      subtitle: ['Subtitle', 'subheading', 'podnaslov'],
      description: ['Description', 'body', 'opis'],
      specs: ['Specifications', 'specs', 'specification', 'specifikacije'],
      image: ['Image', 'photo', 'product image', 'cover', 'image filename', 'image url', 'slika', 'filename'],
      related: ['Related content', 'Related media', 'media', 'attachments', 'files', 'dokumenti'],
      url: ['Product URL', 'website', 'link', 'url'],
      sku: ['SKU', 'product id', 'id', 'code', 'sifra'],
      groups: ['Collection', 'collections', 'category', 'group', 'grupa', 'kolekcija'],
    },
    media: {
      filename: ['Filename', 'file name', 'file', 'path', 'name of file', 'url', 'fajl'],
      title: ['Media title', 'title', 'name', 'naziv'],
      description: ['Description', 'opis'],
      groups: ['Collection', 'collections', 'category', 'group', 'grupa', 'kolekcija'],
    },
  };
  const normalize = (s) =>
    String(s || '')
      .trim()
      .normalize('NFC')
      .toLowerCase();
  const header = (s) => normalize(s).replace(/[^a-z0-9]/g, '');
  const base = (s) => (s || '').trim().split(/[?#]/)[0].split(/[\\/]/).pop().trim();
  const fileKey = (s) => normalize(base(s));
  const supported = (s) => /\.(jpe?g|webp|png|mp4|webm|pdf)$/i.test(s);
  const photo = (s) => /\.(jpe?g|webp|png)$/i.test(s);
  const split = (s) =>
    s
      .split(/[|;\n]/)
      .map((x) => x.trim())
      .filter(Boolean);
  const key = (r) => (r.kind === 'media' ? 'm:' + fileKey(r.filename) : 'p:' + normalize(r.sku || r.title));
  const refs = (r) => (r.kind === 'media' ? [r.filename] : [r.image, ...r.related].filter(Boolean));
  const mediaName = (m) => m.filename || (m.src.startsWith('assets/') ? base(m.src) : '');
  function parse(raw) {
    const text = raw
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .trim();
    if (!text || text.includes('\0')) throw Error('Choose a UTF-8 CSV file with a header row.');
    const first = text.split('\n')[0].replace(/"(?:[^"]|"")*"/g, '');
    const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    let rows = [],
      row = [],
      cell = '',
      quoted = false,
      closed = false;
    for (let i = 0; i < text.length + 1; i++) {
      const c = text[i] || '\n';
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i++;
          } else {
            quoted = false;
            closed = true;
          }
        } else cell += c;
      } else if (c === sep || c === '\n') {
        row.push(cell.trim());
        cell = '';
        closed = false;
        if (c === '\n') {
          if (row.some(Boolean)) rows.push(row);
          row = [];
        }
      } else if (c === '"' && !cell.trim() && !closed) {
        cell = '';
        quoted = true;
      } else if (closed && c.trim())
        throw Error('Check the quotation marks in row ' + (rows.length + 1) + '.');
      else cell += c;
    }
    if (quoted) throw Error('A quoted value is missing its closing quote.');
    if (rows.length < 2) throw Error('Include a header and at least one data row.');
    const headings = rows.shift();
    if (headings.some((x) => !x)) throw Error('Every column needs a header.');
    const bad = rows.findIndex((r) => r.length > headings.length);
    if (bad >= 0)
      throw Error('Row ' + (bad + 2) + ' has extra columns. Quote fields containing a separator.');
    return { headings, rows };
  }
  function autoMap(type, headings) {
    return Object.fromEntries(
      Object.entries(fields[type]).map(([k, names]) => [
        k,
        headings.findIndex((x) => names.map(header).includes(header(x))),
      ]),
    );
  }
  function read(type, source, map) {
    const seen = new Set(),
      out = [];
    for (const [i, line] of source.rows.entries()) {
      const val = (k) => line[map[k]] || '';
      const r =
        type === 'media'
          ? {
              kind: type,
              filename: base(val('filename')),
              title: val('title') || base(val('filename')).replace(/\.[^.]+$/, ''),
              description: val('description'),
              groups: split(val('groups')),
            }
          : {
              kind: type,
              title: val('title'),
              subtitle: val('subtitle'),
              description: val('description'),
              specs: val('specs')
                .split('|')
                .map((x) => x.trim())
                .join('\n'),
              image: base(val('image')),
              related: split(val('related')).map(base),
              sku: val('sku'),
              url: val('url'),
              groups: split(val('groups')),
            };
      const error = (msg) => {
        throw Error('Row ' + (i + 2) + ' · ' + msg);
      };
      for (const name of r.groups) {
        const parts = name.split(/[>›]/).map((p) => p.trim());
        if (parts.length > collectionDepth || parts.includes('')) error('Use up to ' + collectionDepth + ' collection levels, separated by >.');
      }
      if (type === 'media' && !r.filename) error('Choose a filename column.');
      if (!r.title) error('A product name is required.');
      if (r.image && !photo(r.image)) error('Use a JPG, PNG or WebP product image.');
      for (const f of refs(r)) if (!supported(f)) error('Unsupported file · ' + f);
      if (seen.has(key(r)))
        error('Duplicate ' + (r.sku || r.filename || r.title) + '. Use unique filenames or SKUs.');
      seen.add(key(r));
      out.push(r);
    }
    return out;
  }
  function template(type) {
    const titles = Object.values(fields[type]).map((x) => x[0]);
    const samples =
      type === 'products'
        ? [
            [
              'Linea sofa',
              'Two seats',
              'Linen upholstery',
              'Width 180 cm | Depth 90 cm',
              'sofa.jpg',
              'sofa.pdf | sofa.mp4',
              '',
              'SOFA-01',
              'Seating',
            ],
          ]
        : [
            ['sofa.jpg', 'Linea sofa', 'Front view', 'Seating'],
            ['sofa.pdf', 'Specification sheet', '', 'Seating'],
            ['sofa.mp4', 'Studio film', '', 'Films'],
          ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob(['\uFEFF' + [titles, ...samples].map((x) => x.join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      }),
    );
    a.download = 'Booth2Lead-' + type + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function indexFiles(catalog, rows, files, choices) {
    const index = new Map(),
      needed = new Map();
    for (const r of rows) for (const ref of refs(r)) needed.set(fileKey(ref), ref);
    function add(name, obj) {
      const k = fileKey(name);
      if (!needed.has(k)) return;
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(obj);
    }
    for (const m of catalog.media) add(mediaName(m), { media: m });
    let ignored = 0;
    for (const f of files) {
      if (!needed.has(fileKey(f.name))) {
        ignored++;
        continue;
      }
      add(f.name, { file: f });
    }
    const matched = new Map(),
      conflicts = [];
    for (const [k, list] of index) {
      const i = list.length === 1 ? 0 : choices.get(k);
      if (list.length > 1) conflicts.push({ k, list });
      if (list[i]) matched.set(k, list[i]);
    }
    return { needed, matched, conflicts, ignored };
  }
  function apply(catalog, rows, lookup) {
    const next = structuredClone(catalog);
    next.products ||= [];
    next.importQueue = [];
    const old = new Set(next.media.map((m) => m.id));
    const known = new Map(next.media.map((m) => [m.id, m]));
    const byParent = new Map(), byName = new Map();
    const groupKey = (parent, title) => JSON.stringify([parent, normalize(title)]);
    function indexGroup(g) {
      byParent.set(groupKey(g.parentId || '', g.title), g);
      const name = normalize(g.title);
      byName.set(name, byName.has(name) ? null : g);
    }
    next.collections.forEach(indexGroup);
    function ensureGroup(path) {
      const parts = path.split(/[>›]/).map((p) => p.trim());
      if (parts.length > collectionDepth || parts.includes('')) throw Error('Check the collection path: ' + path);
      if (parts.length === 1 && byName.has(normalize(path))) {
        const match = byParent.get(groupKey('', path)) || byName.get(normalize(path));
        if (!match) throw Error('Use the full collection path for “' + path + '”.');
        return match;
      }
      let group;
      for (const title of parts) {
        const parentId = group?.id || '';
        group = byParent.get(groupKey(parentId, title));
        if (group) continue;
        group = { id: crypto.randomUUID(), parentId, title, description: '', items: [], products: [],
          visible: true, cover: '', icon: '' };
        next.collections.push(group);
        indexGroup(group);
        groupItems.set(group.id, new Set());
      }
      return group;
    }
    const groupItems = new Map(next.collections.map((g) => [g.id, new Set(g.items)]));
    const meta = new Map(rows.filter((r) => r.kind === 'media').map((r) => [fileKey(r.filename), r]));
    for (const [name, m] of lookup) {
      const spec = meta.get(name);
      if (!known.has(m.id)) {
        const item = { ...m, title: m.filename.replace(/\.[^.]+$/, ''), description: '', visible: true };
        next.media.push(item);
        known.set(m.id, item);
      }
      const item = known.get(m.id);
      if (spec) {
        item.title = spec.title;
        item.description = spec.description;
      }
      const titles = spec?.groups?.length
        ? spec.groups
        : !old.has(item.id) && next.home === 'collections'
          ? ['Imported media']
          : [];
      for (const title of titles) groupItems.get(ensureGroup(title).id).add(item.id);
    }
    for (const g of next.collections) g.items = [...groupItems.get(g.id)];
    const visibleItems = new Set(visibleCollections(next.collections).flatMap((g) => g.items));
    const products = new Set(next.products.map((p) => normalize(p.importKey || p.title)));
    for (const r of rows) {
      if (refs(r).some((name) => !lookup.has(fileKey(name))) || (r.picked && !known.has(r.picked))) {
        next.importQueue.push(r);
        continue;
      }
      if (r.kind !== 'products') continue;
      const id = normalize(r.sku || r.title);
      if (products.has(id)) continue;
      products.add(id);
      const image = r.picked || lookup.get(fileKey(r.image))?.id;
      const items = [
        ...new Set([image, ...r.related.map((name) => lookup.get(fileKey(name)).id)].filter(Boolean)),
      ];
      const visible =
        !!image &&
        known.get(image)?.visible &&
        (visibleItems.has(image) ||
          (next.home === 'media' && !next.collections.some((g) => groupItems.get(g.id).has(image))));
      const uid = crypto.randomUUID();
      for (const title of r.groups || []) {
        const group = ensureGroup(title);
        group.products = [...new Set([...(group.products || []), uid])];
      }
      next.products.push({
        id: uid,
        importKey: id,
        url: r.url || '',
        title: r.title,
        subtitle: r.subtitle,
        description: r.description,
        specs: r.specs,
        visible: !!visible,
        items,
        cover: '',
      });
    }
    return next;
  }
  function open(type) {
    dialog(
      type === 'products' ? 'Import products' : 'Import media',
      `<div class="pad">
   <h3>Start with a CSV</h3><p>${type === 'products' ? 'Map your product columns and image filenames. Separate related files with a vertical bar ( | ).' : 'Match photos, videos and PDFs by filename. Separate collection names with a vertical bar ( | ).'} For subcollections, use a path like Furniture &gt; Seating &gt; Armchairs. Drop the files now or come back later.</p>
   <button type="button" class="btn outline" id="csvTemplate">${icon('download', 17)}Download template</button>
   <label class="csvDrop">${icon('file-text', 22)}<strong>Choose a CSV or drop it here</strong><input type="file" id="csvInput" aria-label="Choose CSV" accept=".csv,.tsv,text/csv"></label>
   <div id="mapping"></div><p class="csvBad" role="alert"></p>
   <div class="foot">${btn('close', 'Cancel', '', 'outline')}<button type="button" class="btn primary" id="csvReview" disabled>Review import</button></div></div>`,
      'csvDialog',
    );
    $('#csvTemplate').onclick = () => template(type);
    const input = $('#csvInput'),
      err = $('.csvBad'),
      review = $('#csvReview'),
      holder = $('#mapping');
    let source;
    input.onchange = async () => {
      err.textContent = '';
      holder.innerHTML = '';
      review.disabled = true;
      const file = input.files[0];
      if (!file) return;
      try {
        source = parse(await file.text());
        const map = autoMap(type, source.headings);
        holder.innerHTML = `<p><b>${esc(file.name)}</b> · ${source.rows.length} rows</p><div class="csvMapping">${Object.entries(
          fields[type],
        )
          .map(
            ([k, names]) =>
              `<label class="field">${names[0]}${k === (type === 'products' ? 'title' : 'filename') ? ' *' : ''}<select name="${k}"><option value="-1">Skip column</option>${source.headings.map((h, i) => `<option value="${i}" ${map[k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`,
          )
          .join('')}</div>`;
        review.disabled = false;
      } catch (e) {
        err.textContent = e.message;
      }
    };
    review.onclick = () => {
      try {
        const map = Object.fromEntries(
          [...holder.querySelectorAll('select')].map((s) => [s.name, Number(s.value)]),
        );
        const rows = read(type, source, map);
        const existing = new Set((show.products || []).map((p) => normalize(p.importKey || p.title)));
        const batch = new Map((show.importQueue || []).map((r) => [key(r), r]));
        let skipped = 0;
        for (const row of rows)
          if (type === 'products' && existing.has(normalize(row.sku || row.title))) skipped++;
          else batch.set(key(row), row);
        if (!batch.size) throw Error('These products already exist. No changes were made.');
        reviewRows([...batch.values()], [], skipped);
      } catch (e) {
        err.textContent = e.message;
      }
    };
  }
  function reviewRows(rows, initial = [], skipped = 0) {
    let files = [...initial],
      choices = new Map(),
      result,
      offset = 0;
    const photos = showCatalog(show).items.filter((m) => m.type === 'image');
    const uploaded = new Map();
    const original = show;
    function mount() {
      dialog(
        'Match files',
        `<div class="pad">
    <p>Filenames match automatically. Existing media rows update the title and description. Unmatched rows stay in the editor until you add their files.</p>
    <label class="csvDrop">${icon('cloud-upload', 22)}<strong>Choose files or drop them here</strong><input type="file" multiple aria-label="Choose media files" id="csvFiles" accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.pdf"></label>
    ${videoUploadTips()}
    <div id="csvTotals" role="status"></div><div id="duplicates"></div><div id="csvRows" class="csvRows"></div>
    <div class="csvButtons" id="csvPages"></div><p role="alert" class="csvBad"></p>
    <div class="foot">${btn('close', 'Cancel', '', 'outline')}<button type="button" class="btn primary" id="csvApply">Save import</button></div></div>`,
        'csvDialog',
      );
      $('#csvFiles').onchange = (e) => {
        for (const f of e.target.files)
          if (
            !files.some(
              (old) => old.name === f.name && old.size === f.size && old.lastModified === f.lastModified,
            )
          )
            files.push(f);
        choices.clear();
        e.target.value = '';
        render();
      };
      $('#csvApply').onclick = commit;
      render();
    }
    function render() {
      result = indexFiles(show, rows, files, choices);
      const { needed, matched, conflicts, ignored } = result;
      const existing = [...matched.values()].filter((x) => x.media).length;
      const updating = rows.filter(
        (r) => r.kind === 'media' && matched.get(fileKey(r.filename))?.media,
      ).length;
      $('#csvTotals').innerHTML =
        `<b>${rows.length} rows · ${matched.size} of ${needed.size} files matched</b><p>${matched.size - existing} to upload · ${existing} in library · ${updating} media updates${ignored ? ' · ' + ignored + ' unrelated files ignored' : ''}${skipped ? ' · ' + skipped + ' existing products skipped' : ''}</p>`;
      $('#duplicates').innerHTML = conflicts.length
        ? `<p>Multiple matches. Select the file to use.</p><div class="csvRows">${conflicts.map(({ k, list }, j) => `<div><span>${esc(needed.get(k))}</span><select data-choice="${j}" aria-label="Choose ${esc(needed.get(k))}"><option value="">Choose file</option>${list.map(({ media: m, file: f }, i) => `<option value="${i}" ${choices.get(k) === i ? 'selected' : ''}>${esc(m ? 'Library · ' + m.title : 'Upload ' + (i + 1) + ' · ' + size(f.size) + ' · ' + new Date(f.lastModified).toLocaleString())}</option>`).join('')}</select></div>`).join('')}</div>`
        : '';
      $('#duplicates').onchange = (e) => {
        const k = conflicts[Number(e.target.dataset.choice)].k;
        if (e.target.value === '') choices.delete(k);
        else choices.set(k, +e.target.value);
        render();
      };
      const list = $('#csvRows');
      const limit = 30;
      offset = Math.max(0, Math.min(offset, Math.floor((rows.length - 1) / limit) * limit));
      list.innerHTML =
        rows
          .slice(offset, offset + limit)
          .map((r, j) => {
            const i = j + offset;
            const missing = refs(r).filter((n) => !matched.has(fileKey(n)));
            const p = photos.find((m) => m.id === r.picked);
            const state = missing.length
              ? 'Waiting for ' + missing.join(', ')
              : r.kind === 'products' && !r.image && !p
                ? 'No image · saved as hidden'
                : 'Ready';
            return `<div>${p ? `<img src="${esc(p.src)}" alt="">` : ''}<span><b>${esc(r.title)}</b><small>${esc([r.sku, p?.title, ...refs(r)].filter(Boolean).join(' · '))}</small><small>${esc(state)}</small></span>
     ${r.kind === 'products' && photos.length ? `<button class="btn outline" type="button" data-pick="${i}">${p ? 'Change' : 'Choose image'}</button>` : ''}
     <button type="button" class="btn ib" aria-label="Remove ${esc(r.title)} from import" data-remove="${i}">${icon('x')}</button></div>`;
          })
          .join('') || '<div>Save to clear the pending import.</div>';
      list.onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.remove !== undefined) {
          rows.splice(+b.dataset.remove, 1);
          render();
          return;
        }
        const r = rows[+b.dataset.pick];
        if (!r) return;
        pickMediaImages(
          r.title,
          photos,
          r.picked ? [r.picked] : [],
          (chosen) => {
            r.image = '';
            r.picked = [...chosen][0];
          },
          true,
        );
        // Restore the in-memory batch on both Cancel and Apply.
        modal.addEventListener('close', function restore() {
          if (modal.open) return;
          modal.removeEventListener('close', restore);
          mount();
        });
      };
      const pages = $('#csvPages');
      pages.innerHTML =
        rows.length > limit
          ? `<button type="button" class="btn outline" ${offset ? '' : 'disabled'}>Previous</button><small>${offset + 1}–${Math.min(rows.length, offset + limit)} of ${rows.length}</small><button type="button" class="btn outline" ${offset + limit >= rows.length ? 'disabled' : ''}>Next</button>`
          : '';
      pages.onclick = (e) => {
        if (e.target.tagName === 'BUTTON') {
          offset += e.target.textContent === 'Next' ? limit : -limit;
          render();
          list.scrollTop = 0;
        }
      };
      $('#csvApply').disabled = conflicts.some(({ k }) => !matched.has(k));
    }
    async function commit() {
      const message = $('.csvBad'),
        submit = $('#csvApply');
      const locked = [...modal.querySelectorAll('button,input,select')].filter((b) => !b.disabled);
      for (const b of locked) b.disabled = true;
      const lookup = new Map();
      const cancel = (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      modal.addEventListener('cancel', cancel, true);
      modal.addEventListener('click', cancel, true);
      try {
        for (const [name, { media, file }] of result.matched) {
          if (show !== original || !submit.isConnected) throw Error('Show changed. Reopen the import.');
          if (media) {
            lookup.set(name, media);
            continue;
          }
          if (file.size > 104857600) throw Error(file.name + ' exceeds 100 MB.');
          if (!uploaded.has(file)) {
            submit.textContent = 'Uploading ' + (lookup.size + 1) + ' / ' + result.matched.size;
            const data = new FormData();
            data.append('media', file);
            const m = await post('upload', data);
            if (photo(file.name) && m.type !== 'image') throw Error('Invalid image · ' + file.name);
            uploaded.set(file, { ...m, filename: file.name });
          }
          lookup.set(name, uploaded.get(file));
        }
        if (show !== original || !submit.isConnected) throw Error('Show changed. Reopen the import.');
        const next = apply(original, rows, lookup);
        submit.textContent = 'Saving…';
        filter = 'all';
        search = '';
        await save(
          next,
          next.importQueue.length ? next.importQueue.length + ' rows waiting for files' : 'Import saved',
        );
      } catch (e) {
        message.textContent = e.message;
      } finally {
        modal.removeEventListener('cancel', cancel, true);
        modal.removeEventListener('click', cancel, true);
        for (const b of locked) b.disabled = false;
        submit.textContent = 'Save import';
      }
    }
    mount();
  }
  function banner() {
    const rows = show.importQueue || [];
    if (!rows.length) return;
    const el = document.createElement('div');
    el.className = 'importBanner';
    el.innerHTML = `<div><strong>${rows.length} CSV ${rows.length === 1 ? 'row is' : 'rows are'} waiting for files</strong><small>Drop matching files here or open the list to review missing filenames.</small></div><button type="button" class="btn outline">${icon('cloud-upload', 18)}Match files</button>`;
    el.querySelector('button').onclick = () => reviewRows(structuredClone(rows));
    el.ondragover = (e) => e.preventDefault();
    el.ondrop = (e) => {
      e.preventDefault();
      reviewRows(structuredClone(rows), e.dataTransfer.files);
    };
    $('#panel').prepend(el);
  }
  return { banner, open, parse, autoMap, read, apply, indexFiles };
})();
const openImport = Imports.open,
  importBanner = Imports.banner;
