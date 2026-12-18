// IndexedDB is shared by the installed kiosk and its service worker.
const BoothSync = (() => {
  const endpoint = new URL('./api.php', self.location.href);
  const service = (op) => endpoint.href + '?op=' + op;
  const db = new Promise((resolve, reject) => {
    const open = indexedDB.open('booth2lead', 1);
    open.onupgradeneeded = () => {
      for (const name of ['device', 'catalog', 'outbox']) open.result.createObjectStore(name);
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  async function transaction(name, fn) {
    const conn = await db;
    return new Promise((resolve, reject) => {
      const tx = conn.transaction(name, 'readwrite'),
        store = tx.objectStore(name);
      const request = fn(store);
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  const get = (name, key) => transaction(name, (s) => s.get(key));
  const put = (name, key, value) => transaction(name, (s) => s.put(value, key));
  async function device(slug) {
    await transaction('device', (store) => {
      const request = store.get(slug);
      request.onsuccess = () => {
        const value = request.result || { uuid: crypto.randomUUID() };
        if (!value.secret) {
          value.secret = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
            n.toString(16).padStart(2, '0'),
          ).join('');
          store.put(value, slug);
        }
      };
    });
    return get('device', slug);
  }
  const headers = (slug, d) => ({ 'X-Display-Key': d.secret, 'X-Show': slug });
  let working;
  async function send() {
    const items = await transaction('outbox', (s) => s.getAll());
    let retry = false;
    for (const item of items) {
      const res = await fetch(service('visit'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Booth': '1',
          ...headers(item.slug, await device(item.slug)),
        },
        body: JSON.stringify(item),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok || !(await res.json()).ok) {
        retry = true;
        continue;
      }
      // Do not discard edits that arrived while the previous snapshot was in flight.
      await transaction('outbox', (s) => {
        let q = s.get(item.id);
        q.onsuccess = () => {
          if (q.result?.ts === item.ts) s.delete(item.id);
        };
      });
    }
    if (retry) throw Error('Sync pending');
  }
  function flush() {
    if (!working) working = send().finally(() => (working = null));
    return working;
  }
  async function save(rows) {
    const batch = structuredClone(rows);
    await transaction('outbox', (s) => {
      for (const row of batch) s.put(row, row.id);
    });
    if ('serviceWorker' in navigator)
      navigator.serviceWorker.ready.then((reg) => reg.sync?.register('b2l-send')).catch(() => {});
  }
  return {
    device,
    headers,
    mark: (slug, d) => put('device', slug, d),
    // @ is reserved and cannot occur in a show slug.
    active: () => get('catalog', '@active'),
    activate: (slug) => put('catalog', '@active', slug),
    save,
    flush,
    catalog: (slug) => get('catalog', slug),
    storeCatalog: (s) => put('catalog', s.slug, s),
    lastSync: (slug) => get('catalog', '@sync:' + slug),
    saveSync: (slug, ts) => put('catalog', '@sync:' + slug, ts),
    async queue(slug) {
      const rows = await transaction('outbox', (s) => s.getAll());
      const counts = { leads: 0, analytics: 0, surveys: 0 };
      for (const row of rows)
        if (row.slug === slug)
          counts[row.kind === 'contact' ? 'leads' : row.kind === 'survey' ? 'surveys' : 'analytics']++;
      return counts;
    },
  };
})();
