const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const source = ['staff', 'startup', 'screens', 'boot'].map(name => fs.readFileSync(__dirname + '/../code/app/' + name + '.js', 'utf8')).join('\n');
const home = 'https://screens.example.invalid/app/';
const first = randomUUID(), second = randomUUID(), showId = randomUUID();

// Run the real offline startup with an isolated browser profile for each case.
async function open({ uuid, href = home, cookie = '', cookies = true, devKeys = false, blocked = false, approved = true }) {
  const location = new URL(href);
  const writes = [];
  const input = { focus() {} };
  const document = {
    baseURI: location.origin + '/', addEventListener() {},
    documentElement: { hasAttribute: name => devKeys && name === 'data-dev-keys' },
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
      upgradeShowIds: async () => new Map(), recoverVisits: async () => {}, showPath: path => path,
      savedShows: async () => uuid && approved && !blocked ? [{slug:'test-show',number:1,url:'/app/'+showId+'/'}] : [],
      active: async () => uuid ? 'test-show' : '',
      updateOnStart: async () => true, autoStart: async () => false, activate: async () => {},
      device: async () => ({ uuid, approved, blocked, url: '/app/'+showId+'/', secret: 'private-key' }),
      catalog: async () => ({ slug:'test-show', company: 'Example', cachedFiles: [] }),
      lastSync: async () => 0, mark: async () => {},
    },
    api: async path => { apiCalls.push(path); return {}; },
    icon: () => '', esc: String, root: {}, visitorNav: {}, closeDialog() {}, flush() {}, $: () => input,
    returnToIdle() { context.shown = true; },
    startupError(err) { throw err; },
  };
  await vm.runInNewContext(source, context);
  if (uuid && approved && !blocked && context.root.innerHTML.includes('Choose a show')) {
    assert.match(context.root.innerHTML,/Choose a show/);
    assert.ok(!context.shown);
    await context.startSaved('test-show');
  }
  assert.deepEqual(apiCalls, ['./assets/icons.json']);
  return { shortcut: vm.runInContext('localRefreshKeys', context), href: location.href, writes, shown: !!context.shown, body: context.root.innerHTML };
}

(async () => {
  const a = await open({uuid: first});
  assert.equal(a.href, home + showId + '/');
  assert.equal(a.shown, true);
  const cookie = 'b2l_display=' + first;
  assert.deepEqual(a.writes, [cookie + '; Path=/app/; SameSite=Strict; Max-Age=31536000; Secure']);
  const restart = await open({uuid: first, cookie});
  assert.equal(restart.href, a.href);
  assert.equal(restart.shown, true);
  assert.equal(restart.writes.length, 0);
  const copied = await open({href: a.href, cookie});
  assert.equal(copied.href, home);
  assert.match(copied.body, /Connect this display/);
  assert.equal(copied.shown, false);
  assert.match(copied.writes[0], /Max-Age=0/);
  const unknown = await open({uuid: second, href: home+randomUUID()+'/', cookie});
  assert.equal(unknown.shown, false);
  assert.match(unknown.body, /Connect this display/);
  const b = await open({uuid: second, href: home, cookie});
  assert.equal(b.href, home + showId + '/');
  assert.ok(b.writes[0].startsWith('b2l_display=' + second + ';'));
  assert.equal((await open({uuid: first, cookies: false})).href, a.href);
  const pending = await open({uuid: first, href: a.href, approved: false});
  assert.equal(pending.shown, false);
  assert.equal(pending.href, home);
  const blocked = await open({uuid: first, blocked: true, href: a.href, cookie});
  assert.match(blocked.body, /Connect this display/);
  assert.equal(blocked.shown, false);
  assert.equal(blocked.href, home);
  const dev = await open({uuid: first, href: 'http://127.0.0.1:8768/app/index.php'});
  assert.equal(dev.href, 'http://127.0.0.1:8768/app/' + showId + '/');
  assert.equal(dev.shortcut, false);
  assert.equal((await open({uuid: first, devKeys: true})).shortcut, false);
  assert.equal((await open({uuid: first, devKeys: true, href: dev.href})).shortcut, true);
  assert.match(dev.writes[0], /^b2l_display_8768=/);
  console.log('PASS display URL, offline restart, copied links, cookies, chooser and blocked displays');
})().catch(error => { console.error(error); process.exitCode = 1; });
