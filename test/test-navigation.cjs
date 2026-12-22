'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ctx = vm.createContext({
  TextEncoder, qrcode: require('../code/app/qrcode.js'), icon: () => '',
  idle() {}, visitorNav: { register() {} },
});
for (const file of ['collection-tree', 'pages/gallery', 'business-card', 'pages/attract']) {
  vm.runInContext(fs.readFileSync(__dirname + '/../code/' + file + '.js', 'utf8'), ctx);
}
assert.equal(vm.runInContext('loopFor({}).promptAfter', ctx), 60);
assert.equal(vm.runInContext('loopFor({}).seconds', ctx), 120);

const available = {
  items: ['image', 'video', 'pdf', 'image'].map((type, i) => ({type, id: 'm' + i})),
  products: [{id: 'p1', items: ['m1','m2','m3']}, {id: 'p2'}, {id: 'p3'}],
  groups: [{id: 'A', items: ['m0','m1','m2'], products: ['p1','p3']}]
};
const media = ctx.lightboxItems(available, {name:'gallery',params:{collection:'A'}});
const related = ctx.lightboxItems(available, {name:'product', params:{id:'p1'}});
const products = ctx.collectionEntries(available, 'products', 'A');
const ids = list => list.map(item => item.id);
assert.deepEqual(ids(media), ['m0','m1']);
const filtered = type => ({name:'gallery', params:{mediaType:type,collection:'A'}});
assert.deepEqual(ids(ctx.lightboxItems(available,filtered('image'))),['m0']);
assert.deepEqual(ids(ctx.lightboxItems(available,filtered('video'))),['m1']);
assert.deepEqual(ids(ctx.gallerySelection(available,filtered('pdf')).items),['m2']);
assert.deepEqual(ids(ctx.lightboxItems(available,filtered('pdf'))),[]);
assert.deepEqual(ids(ctx.lightboxItems(available,{name:'product',params:{id:'p1',mediaType:'video'}})),['m1','m3']);
assert.deepEqual(ids(related), ['m1','m3']);
assert.deepEqual(ids(products), ['p1','p3']);
const surface = {classList: {add() {}}};
const bar = {firstElementChild:{}, lastElementChild:{}};
const seen = [];
ctx.attachPager(surface, bar, available.products, 'p1', 'product', item => seen.push(item.id));
bar.firstElementChild.onclick();
bar.lastElementChild.onclick();
const down = {isPrimary:true, button:0, pointerId:1, clientX:90, clientY:10,
              target:{closest:()=>null,setPointerCapture(){}}};
for (const [x,y] of [[12,13],[186,11],[88,100],[83,11]]) {
  surface.onpointerdown(down);
  surface.onpointerup({...down,clientX:x,clientY:y});
}
assert.deepEqual(seen,['p3','p2','p2','p3']);
const empty = {};
ctx.attachPager({}, empty, [media[0]], 'm0', 'media', () => {});
assert.deepEqual(empty,{});

const company = 'Studio, Inc.';
const card = {person:'Željko Petrović', email:'contact@example.org', phone:'+1 212 555 0155',
  address:'Chicago, IL', website:'https://example.org/', visitor:'guest@example.net'};
const text = ctx.businessVCard(company,card);
const svg = ctx.businessQR(company,card);
assert.ok(text.includes('FN:Željko Petrović'));
assert.ok(text.includes('ORG:Studio\\, Inc.'));
assert.ok(text.includes('contact@example.org'));
assert.ok(!text.includes('guest@example.net'));
assert.ok(svg.includes('<path d="M'));
if (process.argv.includes('--qr')) process.stdout.write(JSON.stringify({text,svg}));
else console.log('PASS 60 + 60 default, filters, gestures, navigation boundaries and exhibitor vCard.');
