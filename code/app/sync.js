// IndexedDB is shared by the installed kiosk and its service worker.
const BoothSync = (() => {
  const home = typeof document === 'undefined' ? new URL('../app/', self.location.href) : new URL('./app/', document.baseURI);
  const legacy = new URL('../pwa/', home).pathname;
  function showPath(path) {
    if (typeof path === 'string' && path.startsWith(legacy))
      path = home.pathname + path.slice(legacy.length);
    if (typeof path !== 'string' || !path.startsWith(home.pathname) ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/$/.test(path.slice(home.pathname.length)))
      throw Error('Invalid show URL.');
    return path;
  }
  const showId = (path) => showPath(path).slice(home.pathname.length, -1);
  function service(op, owner) {
    const path = owner?.url ? showPath(owner.url) : home.pathname;
    return new URL(path + 'ajax.php?op=' + op, home).href;
  }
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
        store = tx.objectStore(Array.isArray(name) ? name[0] : name);
      const request = fn(store,tx);
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  const get = (name, key) => transaction(name, (s) => s.get(key));
  const put = (name, key, value) => transaction(name, (s) => s.put(value, key));
  // v64 saved shows by a website label. The UUID in the saved route now keys
  // the device, catalog, staff state and queue in a single offline transaction.
  async function upgradeShowIds() {
    const conn = await db;
    return new Promise((resolve, reject) => {
      const tx = conn.transaction(['device','catalog','outbox'], 'readwrite');
      const devices = tx.objectStore('device'), catalogs = tx.objectStore('catalog'), rows = tx.objectStore('outbox');
      const keys = devices.getAllKeys(), owners = devices.getAll(), moved = new Map();
      tx.oncomplete = () => resolve(moved);
      tx.onabort = () => reject(Error('Could not upgrade saved shows. Original data retained.'));
      owners.onsuccess = () => {
        const used = new Set(keys.result);
        for (const [i, owner] of owners.result.entries()) {
          if (!owner.url) continue;
          const id = showId(owner.url), old = keys.result[i];
          if (old === id) continue;
          if (used.has(id)) return tx.abort();
          used.add(id);
          moved.set(old,id);
          devices.add({ ...owner, url: showPath(owner.url), previousCache: old }, id);
          devices.delete(old);
          for (const prefix of ['', '@staff:', '@sync:', '@attempts:']) {
            const req = catalogs.get(prefix + old);
            req.onsuccess = () => {
              const item = req.result;
              if (item === undefined) return;
              if (!prefix) Object.assign(item, { slug: id, previousCache: old });
              if (prefix === '@staff:' && item) item.previousSalt = old;
              catalogs.add(item, prefix + id);
              catalogs.delete(prefix + old);
            };
          }
        }
        if (!moved.size) return;
        const active = catalogs.get('@active');
        active.onsuccess = () => {
          if (moved.has(active.result)) catalogs.put(moved.get(active.result),'@active');
        };
        const ids = rows.getAllKeys(), items = rows.getAll();
        items.onsuccess = () => {
          for (const [i, row] of items.result.entries()) {
            if (!moved.has(row.slug)) continue;
            row.slug = moved.get(row.slug);
            rows.add(row, [row.slug,row.id]);
            rows.delete(ids.result[i]);
          }
        };
      };
    });
  }
  async function device(slug) {
    await transaction('device', (store) => {
      const request = store.get(slug);
      request.onsuccess = () => {
        const value = request.result || { uuid: crypto.randomUUID() };
        // Reuse the same device key, slot and pending records after a path change.
        if (value.url?.startsWith(legacy)) {
          value.url = showPath(value.url);
          store.put(value, slug);
        }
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
  const headers = (slug, d) => ({ 'X-Display-Key': d.secret, 'X-Display-Id': d.uuid, 'X-Show': slug });
  let working;
  async function savedShows(boardOptions) {
    const slugs = await transaction('device', (s) => s.getAllKeys());
    const saved = [];
    for (const slug of slugs) {
      const d = await get('device', slug);
      if (!d?.approved || d.blocked || !d.secret) continue;
      const catalog = await get('catalog', slug);
      if (catalog?.slug !== slug) continue;
      const games = boardOptions?.(catalog).map(({ id, title }) => ({ id, title })) || [];
      saved.push({
        slug, leaderboard: games.length > 0, games, boardView: d.boardView,
        boardMode: d.boardMode === true, dualMode: d.dualMode === true,
        version: catalog.version, shellRevision: catalog.shellRevision, title: catalog.title,
        company: catalog.company, number: d.number, url: d.url ? showPath(d.url) : undefined,
      });
    }
    return saved;
  }
  // Keep release requests separate from visitor data. A disconnected display
  // cannot send ordinary visits and cannot be opened from the chooser.
  const releases = new Map();
  function releasePending(slug) {
    if (!releases.has(slug))
      releases.set(slug, releaseOne(slug).finally(() => releases.delete(slug)));
    return releases.get(slug);
  }
  async function releaseOne(slug) {
    const owner = await get('device', slug);
    if (!owner?.pendingRelease) return true;
    await caches.delete(BoothSync.cacheName(slug));
    if (owner.previousCache) await caches.delete(BoothSync.cacheName(owner.previousCache));
    if (!navigator.onLine) return false;
    const res = await fetch(service('release-display', owner), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Booth': '1', ...headers(slug, owner) },
      body: JSON.stringify({ slug, device: owner.uuid }),
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return false;
    const result = await res.json();
    if (!result.ok) return false;
    await transaction('device', (store) => {
      const q = store.get(slug);
      q.onsuccess = () => {
        if (q.result?.pendingRelease && q.result.uuid === owner.uuid) {
          if (result.blocked) store.put({ ...owner, pendingRelease: false, blocked: true }, slug);
          else store.delete(slug);
        }
      };
    });
    return true;
  }
  async function retryReleases() {
    const keys = await transaction('device', (store) => store.getAllKeys());
    for (const slug of keys) {
      if ((await get('device', slug))?.pendingRelease) await releasePending(slug).catch(() => {});
    }
  }
  async function removeShow(slug, uuid) {
    // Test the outbox and retire the pairing in one transaction. Never delete
    // visitor records, shared libraries, or another show's cache.
    const conn = await db;
    await new Promise((resolve, reject) => {
      const tx = conn.transaction(['device','catalog','outbox'], 'readwrite');
      const devices = tx.objectStore('device'), catalogs = tx.objectStore('catalog');
      const owner = devices.get(slug), active = catalogs.get('@active');
      const rows = tx.objectStore('outbox').getAll();
      let problem = 'Could not remove the show.';
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(Error(problem));
      rows.onsuccess = () => {
        if (!owner.result || owner.result.uuid !== uuid) return tx.abort();
        if (rows.result.some((row) => row.slug === slug)) {
          problem = 'Data is still waiting to send. Connect and sync before removing this show.';
          tx.abort();
          return;
        }
        devices.put({ ...owner.result, approved: false, pendingRelease: true }, slug);
        catalogs.delete(slug);
        catalogs.delete(scanRange(slug, uuid));
        catalogs.delete(boardKey(slug, uuid));
        catalogs.delete('@sync:' + slug);
        catalogs.delete('@staff:' + slug);
        catalogs.delete('@attempts:' + slug);
        if (active.result === slug) catalogs.delete('@active');
      };
    });
    const released = await releasePending(slug).catch(() => false);
    if (!released) scheduleSync();
    return released;
  }
  // The page and worker share the outbox. A draft survives a crash but is
  // neither an upload nor part of the staff's pending count until finalized.
  const isDraft = (row) => row.kind === 'analytics' && row.finished === false;
  const tab = 'b2l-visit-' + crypto.randomUUID();
  async function recoverVisits() {
    // A second window using this profile must not end an active visit.
    // The browser releases this lock when the document is destroyed.
    if (navigator.locks) {
      await new Promise((ready, reject) => {
        navigator.locks.request(tab, () => {
          ready();
          return new Promise(() => {});
        }).catch(reject);
      });
    }
    const drafts = (await transaction('outbox', (s) => s.getAll())).filter(isDraft);
    if (!drafts.length) return;
    const active = new Set(navigator.locks ? (await navigator.locks.query()).held.map((l) => l.name) : []);
    await transaction('outbox', (s) => {
      for (const row of drafts) {
        if (active.has(row.tab)) continue;
        const key = [row.slug, row.id], q = s.get(key);
        q.onsuccess = () => {
          // A concurrently completed or acknowledged row must stay that way.
          const latest = q.result;
          if (!latest || !isDraft(latest) || latest.tab !== row.tab) return;
          delete latest.tab;
          latest.finished = true;
          s.put(latest, key);
        };
      }
    });
  }
  // The outbox is the durable local copy until the server confirms the scan.
  // Keep only the scan and its timestamp, without contact or basket details.
  const scanRange = (slug, device) =>
    IDBKeyRange.bound(['scan', slug, device], ['scan', slug, device, []]);
  async function scanKey(owner, slug) {
    const bytes = new TextEncoder();
    const secret = await crypto.subtle.importKey('raw', bytes.encode(owner.secret), 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({
      name:'HKDF', hash:'SHA-256', salt:bytes.encode(slug), info:bytes.encode('Booth2Lead scan archive v1'),
    },secret,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function protectScan(item, owner) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await scanKey(owner,item.slug);
    const bytes = new TextEncoder();
    const data = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes.encode(item.id)},
      key,bytes.encode(item.badge));
    return { id:item.id, time:item.start || item.ts, iv, data };
  }
  async function scanCopies(slug, uuid) {
    const owner = await get('device',slug);
    if (owner?.uuid !== uuid || !owner.approved || owner.blocked) throw Error('Display not paired.');
    const rows = await transaction('catalog',s=>s.getAll(scanRange(slug,uuid)));
    const key = await scanKey(owner,slug);
    const result = [];
    for (const row of rows) {
      const bytes = await crypto.subtle.decrypt({
        name:'AES-GCM',iv:row.iv,additionalData:new TextEncoder().encode(row.id),
      },key,row.data);
      result.push({visit:row.id,time:row.time,badge:new TextDecoder().decode(bytes)});
    }
    return result;
  }
  async function send() {
    // Older installations keyed by UUID alone. Read keys and rows in one snapshot
    // so those records can finish uploading without being reassigned to another show.
    const items = await transaction('outbox', (s) => {
      const keys = s.getAllKeys(), rows = s.getAll();
      return { get result() { return rows.result.map((row, i) => [keys.result[i], row]); } };
    });
    const failed = new Set(), denied = new Set();
    let networkFailures = 0;
    for (const [id, item] of items) {
      if (isDraft(item)) continue;
      // One server serves every show. Don't wait for a network timeout per
      // visitor if the venue Wi-Fi is connected but has no route to the server.
      if (!navigator.onLine || networkFailures >= 2) throw Error('Sync pending');
      if (denied.has(item.slug)) continue;
      const owner = await get('device', item.slug);
      if (!owner?.approved || owner.blocked || !owner.secret || owner.uuid !== item.device) continue;
      let res, archive;
      try {
        res = await fetch(service('visit', owner), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Booth': '1',
            ...headers(item.slug, owner),
          },
          body: JSON.stringify(item),
          signal: AbortSignal.timeout(12000),
        });
        networkFailures = 0;
        // One rejected record must not hold up the rest of a show's uploads.
        if (res.status === 403) denied.add(item.slug);
        const phoneConflict = item.kind === 'survey' && res.status === 409;
        const receipt = (res.ok || phoneConflict) && await res.json();
        if (phoneConflict ? !item.id || receipt.phoneReceipt !== item.id : !receipt.ok)
          throw Error('Sync pending');
        if (item.kind === 'contact' && item.badge && item.consent) {
          if (receipt.scanReceipt !== item.id) throw Error('Waiting for scan backup');
          archive = await protectScan(item, owner);
        }
      } catch {
        if (!res) networkFailures++;
        failed.add(item.slug);
        continue;
      }
      await transaction(archive ? ['outbox','catalog'] : 'outbox', (s,tx) => {
        const q = s.get(id);
        q.onsuccess = () => {
          if (q.result?.slug !== item.slug || q.result.ts !== item.ts) return;
          if (archive) tx.objectStore('catalog').put(archive,['scan',item.slug,item.device,item.id]);
          s.delete(id);
        };
      });
    }
    return failed;
  }
  async function flush(slug) {
    if (!working) working = send().finally(() => (working = null));
    const failed = await working;
    if (slug ? failed.has(slug) : failed.size) throw Error('Sync pending');
  }
  // Only shared names and results appear on the local display. The same
  // transaction queues the original round for independent server scoring.
  const boardKey = (slug, uuid) => ['board', slug, uuid];
  async function saveScore(row, points) {
    const { slug, device, game, id, name, ts } = row;
    const key = boardKey(slug, device);
    await transaction(['outbox','catalog'], (outbox, tx) => {
      const catalog = tx.objectStore('catalog');
      const read = catalog.get(key);
      read.onsuccess = () => {
        const boards = read.result || {};
        const rows = boards[game] || [];
        const previous = rows.find(entry => entry.id === id);
        if (previous && previous.score >= points) return;
        boards[game] = [...rows.filter(entry => entry.id !== id), {id, name, score:points, ts}]
          .sort((a,b) => b.score - a.score || a.ts - b.ts || a.id.localeCompare(b.id)).slice(0, 8);
        catalog.put(boards, key);
        outbox.put(row, [slug, id]);
      };
    });
    scheduleSync();
  }
  async function save(rows) {
    const batch = structuredClone(rows);
    await transaction('outbox', (s) => {
      for (const row of batch) {
        if (isDraft(row)) row.tab = tab;
        s.put(row, [row.slug, row.id]);
      }
    });
    if (batch.some((row) => !isDraft(row))) scheduleSync();
  }
  function scheduleSync() {
    if ('serviceWorker' in navigator)
      navigator.serviceWorker.ready.then((reg) => reg.sync?.register('b2l-send')).catch(() => {});
  }
  return {
    device,
    headers,
    savedShows,
    scanCopies,
    scanCount: (slug,uuid) => transaction('catalog',s=>s.count(scanRange(slug,uuid))),
    recoverVisits,
    removeShow,
    retryReleases,
    releasePending,
    showPath,
    showId,
    upgradeShowIds,
    service,
    cacheName: (slug) => 'b2l-show-v2-' + slug,
    updateOnStart: () => get('catalog', '@updateOnStart'),
    setUpdateOnStart: (enabled) => put('catalog', '@updateOnStart', enabled),
    autoStart: () => get('catalog', '@autoStart'),
    setAutoStart: (enabled) => put('catalog', '@autoStart', enabled),
    mark: (slug, d) => put('device', slug, d),
    // @ is reserved and cannot occur in a show slug.
    active: () => get('catalog', '@active'),
    activate: (slug) => put('catalog', '@active', slug),
    save,
    saveScore,
    localScores: (slug, uuid) => get('catalog', boardKey(slug, uuid)),
    flush,
    catalog: (slug) => get('catalog', slug),
    storeCatalog: (s) => put('catalog', s.slug, s),
    staff: (slug) => get('catalog', '@staff:' + slug),
    saveStaff: (slug, check) => put('catalog', '@staff:' + slug, check),
    attempts: (slug) => get('catalog', '@attempts:' + slug),
    saveAttempts: (slug, value) => put('catalog', '@attempts:' + slug, value),
    lastSync: (slug) => get('catalog', '@sync:' + slug),
    saveSync: (slug, ts) => put('catalog', '@sync:' + slug, ts),
    async queue(slug) {
      const rows = await transaction('outbox', (s) => s.getAll());
      const counts = { leads: 0, analytics: 0, surveys: 0, prizes: 0, scores: 0 };
      for (const row of rows)
        if (row.slug === slug && !isDraft(row))
          counts[row.kind === 'contact' ? 'leads' : row.kind === 'survey' ? 'surveys' : row.kind === 'prize' ? 'prizes' : row.kind === 'score' ? 'scores' : 'analytics']++;
      return counts;
    },
  };
})();
