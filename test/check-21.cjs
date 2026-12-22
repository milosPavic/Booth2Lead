const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const context={visitorNav:{register(){}},preview:false,page:'games',previewData:{}};
for(let file of ['games','twenty-one','jigsaw']) vm.runInNewContext(fs.readFileSync(__dirname+'/../code/pages/'+file+'.js','utf8'),context);
const {handValue,deal21,freshDeck,gameOptions,gameDeck,jigsawPaths}=context;
const cards=xs=>xs.split(' ').map(rank=>({rank,suit:'♠'}));
const deal=xs=>deal21(cards(xs).reverse());
assert.equal(handValue(cards('A A 9')),21);
assert.equal(handValue(cards('A K A 4')),16);
assert.equal(handValue(cards('Q 7')),17);
assert.equal(new Set(freshDeck().map(c=>c.suit+c.rank)).size,52);
assert.equal(deal('A K Q A').result,'Both have 21. Tie game.');
assert.equal(deal('A 3 K K').result,'21! You win!');
let g=deal('Q A 8 6');g.stand();assert.equal(g.result,'You win!');assert.equal(g.dealer.length,2);
g=deal('K K 6 7 8');g.hit();assert.equal(g.result,'Over 21. Dealer wins.');g.hit();assert.equal(g.player.length,3);
g=deal('10 4 7 8 K');g.stand();assert.equal(g.result,'Dealer went over. You win!');
for(let i=0;i<3000;i++){
 let t=deal21();while(!t.result&&handValue(t.player)<17)t.hit();t.stand();
 assert(t.result);assert(t.player.length+t.dealer.length<=52);
}
const items=Array.from({length:4},(_,i)=>({type:'image',id:'p'+i,title:'test'+i}));
let games={puzzle:true,match:true,twentyOne:true,sources:{puzzle:{mode:'choose',items:['p3']},match:{mode:'choose',items:['p0','p1']},twentyOne:{mode:'random',items:[]}}};
let opt=gameOptions({games},items);
assert.equal(opt.cards.length,3);
assert.equal(opt.cards[0].images[0].id,'p3');
assert.equal(opt.cards[1].images.length,2);
assert.equal(opt.cards[2].images.length,4);
assert.equal(gameOptions({games},[]).cards.length,1);
assert.equal(gameOptions({games},items.slice(0,1)).cards[0].id,'twentyOne');
assert.equal(new Set(gameDeck(items.slice(0,2),18).map(card=>card.title)).size,18);
const source = Array.from({length:18},(_,i)=>({id:'f'+i,src:'photo-'+i,title:'photo '+i}));
for (const pairs of [8,10,12,15,18]) {
  for (let n=2;n<=18;n++) {
    const deck = gameDeck(source.slice(0,n),pairs);
    assert.equal(deck.length,pairs);
    assert.equal(new Set(deck.map(card=>card.title)).size,pairs);
    assert.equal(deck.filter(card=>card.path).length,Math.max(0,pairs-3*n));
    assert.ok(deck.every(c=>!!c.path !== !!c.src));
    assert.equal(deck.filter(card=>card.look===0).length,Math.min(n,pairs));
  }
}
assert.equal(gameDeck(source.slice(0,6),12).filter(card=>card.look===1).length,6);
for (const n of [4,5,6,12]) {
  const deck = gameDeck(source.slice(0,n),12);
  assert.equal(deck.filter(card=>card.look===2).length,Math.max(0,12-2*n));
  assert.ok(deck.every(card=>card.look!==2 || card.title.includes('diagonal')));
}
assert.equal(jigsawPaths().length,36);
console.log('PASS 21 scoring, 3000 hands, soft ace, ties, game filtering, 36 distinct cards in pairs, 36 jigsaw cuts');

const {roundPoints}=context;
assert.equal(roundPoints('match',{moves:16,pairs:8}),50);
assert.equal(roundPoints('puzzle',{seconds:33}),100);
assert.equal(roundPoints('puzzle',{seconds:240}),50);
assert.equal(roundPoints('puzzle',{seconds:5000}),10);
assert.equal(roundPoints('twentyOne',{wins:3,hands:5}),60);
assert.equal(roundPoints('twentyOne',{wins:2,hands:3}),67);
assert.equal(deal('A K Q A').won,false);
assert.equal(deal('A 3 K K').won,true);
assert.equal(deal('9 Q 8 A').won,false);
