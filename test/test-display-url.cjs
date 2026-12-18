const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const source = fs.readFileSync(__dirname + '/../code/pwa/boot.js', 'utf8');
const home = 'https://screens.example.invalid/pwa/';
const first = randomUUID(), second = randomUUID();

// Run the real offline startup with an isolated browser profile for each case.
async function open({ uuid, href = home, cookie = '', cookies = true, blocked = false, approved = true }) {
  const location = new URL(href);
  const writes = [];
  const input = { focus() {} };
  const document = {
    addEventListener() {},
    get cookie() {
      if (!cookies) throw Error('Cookies disabled');
      return cookie;
    },
    set cookie(value) { writes.push(value); },
  };
  const apiCalls = [];
  const context = {
    icons: null, key: '', device: null, show: null, online: false,
    document, location, URL, window: { addEventListener() {} },
    navigator: { onLine: false }, setInterval() {}, clearTimeout() {}, setTimeout() {},
    history: { replaceState(_state, _title, url) { location.href = url; } },
    BoothSync: {
      active: async () => uuid ? 'test-show' : '',
      device: async () => ({ uuid, approved, blocked, secret: 'private-key' }),
      catalog: async () => ({ company: 'Example', cachedFiles: [] }),
      lastSync: async () => 0, mark: async () => {},
    },
    api: async path => { apiCalls.push(path); return {}; },
    root: {}, visitorNav: {}, closeDialog() {}, flush() {}, $: () => input,
    returnToIdle() { context.shown = true; },
    startupError(err) { throw err; },
  };
  await vm.runInNewContext(source, context);
  assert.deepEqual(apiCalls, ['./assets/icons.json']);
  return { href: location.href, writes, shown: !!context.shown, body: context.root.innerHTML };
}

(async () => {
  const a = await open({uuid: first});
  assert.equal(a.href, home + '#' + first);
  assert.equal(a.shown, true);
  const cookie = 'b2l_display=' + first;
  assert.deepEqual(a.writes, [cookie + '; Path=/pwa/; SameSite=Strict; Max-Age=31536000; Secure']);
  const restart = await open({uuid: first, cookie});
  assert.equal(restart.href, a.href);
  assert.equal(restart.shown, true);
  assert.equal(restart.writes.length, 0);
  const copied = await open({href: a.href, cookie});
  assert.equal(copied.href, home);
  assert.match(copied.body, /Connect this display/);
  assert.equal(copied.shown, false);
  assert.match(copied.writes[0], /Max-Age=0/);
  const b = await open({uuid: second, href: a.href, cookie});
  assert.equal(b.href, home + '#' + second);
  assert.ok(b.writes[0].startsWith('b2l_display=' + second + ';'));
  assert.equal((await open({uuid: first, cookies: false})).href, a.href);
  const pending = await open({uuid: first, href: a.href, approved: false});
  assert.equal(pending.shown, false);
  assert.equal(pending.href, home);
  const blocked = await open({uuid: first, blocked: true, href: a.href, cookie});
  assert.match(blocked.body, /Display blocked/);
  assert.equal(blocked.shown, false);
  assert.equal(blocked.href, home);
  const dev = await open({uuid: first, href: 'http://127.0.0.1:8768/pwa/index.php'});
  assert.equal(dev.href, 'http://127.0.0.1:8768/pwa/#' + first);
  assert.match(dev.writes[0], /^b2l_display_8768=/);
  console.log('PASS display URL, offline restart, copied links, cookies, approval and blocked displays');
})().catch(error => { console.error(error); process.exitCode = 1; });
