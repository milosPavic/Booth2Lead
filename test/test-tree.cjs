'use strict';
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const ctx = vm.createContext({
  structuredClone, crypto: require('node:crypto'), window: {addEventListener(){}}, assert,
});
const run = (script) => vm.runInContext(script, ctx);
for (const name of ['collection-tree', 'import', 'collections-editor']) {
  run(fs.readFileSync(__dirname + '/../code/' + name + '.js','utf8'));
}
const imports = run('Imports');
function importCSV(type, csv) {
  const data = imports.parse(csv);
  return imports.read(type, data, imports.autoMap(type, data.headings));
}
const media = importCSV('media','Filename,Media title,Collection\nchair.jpg,Chair,Furniture > Seating > Chairs|Featured');
const products = importCSV('products','Product name,Image,Collection\nChair,chair.jpg,Furniture > Seating > Chairs');
const catalog = {home:'collections', collections:[], media:[], products:[]};
const image = {id:'photo',filename:'chair.jpg',type:'image',visible:true};
const lookup = new Map([['chair.jpg', image]]);
const s = imports.apply(catalog, [...media, ...products], lookup);
assert.equal(s.collections.length, 4);
assert.equal(s.products.length, 1);
const [root, parent, leaf, other] = s.collections;
const tree = ctx.collectionTree(s.collections);
assert.equal(tree.label(leaf.id), 'Furniture › Seating › Chairs');
assert.equal(tree.parents(root.id).length, 0);
assert(!tree.parents(parent.id).includes(leaf));
assert(tree.parents(parent.id).includes(other));
assert(!tree.parents('new').includes(leaf));
assert.equal(root.items.length, 0);
assert.equal(leaf.products[0], s.products[0].id);
root.items.push(image.id);
const visible = ctx.visibleCollections(s.collections);
assert.equal(visible[0].items.length, 1);
assert.equal(visible[0].products.length, 1);
root.visible = false;
assert.equal(ctx.visibleCollections(s.collections).length, 1);
assert.equal(ctx.visibleCollections(s.collections)[0].id, other.id);
assert.throws(() => importCSV('media', 'Filename,Collection\nchair.jpg,A > B > C > D'), /levels/);
const extra = importCSV('media', 'Filename,Collection\nchair.jpg,Outdoor > Chairs');
const combined = imports.apply(s, extra, lookup);
assert.equal(combined.collections.length, 6);
assert.throws(() => imports.apply(combined, importCSV('media','Filename,Collection\nchair.jpg,Chairs'), lookup), /full collection path/);

const move = ctx.planCollectionMove;
const moved = move(s.collections, parent.id, other.id, 'inside').collections;
assert.equal(ctx.collectionTree(moved).label(leaf.id), 'Featured › Seating › Chairs');
assert.equal(moved.find((row) => row.id === leaf.id).items[0], 'photo');
assert.equal(moved.filter((row) => row.id === parent.id).length, 1);
assert.equal(parent.parentId, root.id);
assert(move(s.collections, root.id, leaf.id, 'inside').error);
assert(move(s.collections, other.id, leaf.id, 'inside').error);
const raised = move(moved, parent.id, root.id, 'before').collections;
assert.equal(raised[0].id, parent.id);
assert.equal(raised[0].parentId, '');
assert.equal(raised[1].id, leaf.id);
const lowered = move(raised, parent.id, root.id, 'after').collections;
assert.equal(lowered[0].id, root.id);
assert.equal(lowered[1].id, parent.id);
assert.equal(lowered[2].id, leaf.id);
assert.equal(move(lowered, parent.id, root.id, 'after').collections, null);
assert(move(lowered, parent.id, leaf.id, 'before').error);
console.log('PASS move, before, after, hierarchy preservation and cycle/depth guards');

// Delay the first response, change a different branch, then deselect an item.
run(`
let show = {version:1,slug:'local',collections:[{id:'a',items:[]},{id:'b',items:[]}]}, shows=[show], selectedCollection='a';
let stages = [], accepted = [];
function post(op, data) {
  return new Promise((done) => stages.push(() => {
    accepted.push(data.version);
    done({...data, version:data.version+1});
  }));
}
function $(name) { return {childElementCount:1}; }
function collectionRows() {}
function assignmentCounts() {}
function tap(id) {toggleAssignment({dataset:{assign:id},setAttribute(){}})}
tap('1');tap('2');tap('1');
selectedCollection='b';tap('3');
assert.equal(stages.length,1);
stages.shift()();
`);
(async () => {
  await Promise.resolve();
  run("assert.equal(stages.length,1);stages.shift()()");
  await run('collectionWrite');
  run(`
    assert.equal(accepted.join(','),'1,2');
    assert.equal(show.collections[0].items.join(','),'2');
    assert.equal(show.collections[1].items.join(','),'3');
    assert.equal(show.version,3);
    assert.equal(pendingCollections,null);
  `);
  console.log('PASS nested import, parent choices, hidden folders, deduplication and fast changes across branches');
})().catch((err) => { console.error(err); process.exitCode = 1; });
