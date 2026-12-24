'use strict';
const assert=require('node:assert/strict');
require('../js/cards.js');require('../js/engine.js');require('../js/ai.js');
const T=global.TH,A=global.TH_AI;
const tests=[];
function test(name,fn){fn();tests.push(name);console.log('PASS '+name);}
function setup(lines=[['Drake','Afreet','Raine'],['Aetrus','Joggur','Chiharu']]){let s=T.makeGame({lines,first:0,seed:42});s.turnNo=2;s.phase='main';s.priority=0;s.turn=0;return s;}
function hand(s,i,k){let p=s.p[i],piles=[p.deck,...p.h.map(h=>h.lp)];if(p.hand.includes(k))return;for(let pile of piles){let j=pile.indexOf(k);if(j>=0){if(pile!==p.deck){let replacement=p.deck.pop();pile[j]=replacement;}else pile.splice(j,1);p.hand.push(k);return;}}throw Error('Cannot find '+k);}
function lp(s,i,j,n){let p=s.p[i],h=p.h[j];while(h.lp.length>n)p.deck.push(h.lp.pop());while(h.lp.length<n)h.lp.push(p.deck.pop());}
function act(s,type,pred=()=>true){let a=T.actions(s).find(a=>a.type===type&&pred(a));assert(a,`No ${type} action in ${s.phase} for P${s.priority}`);T.step(s,a);T.audit(s);return a;}
function passes(s){act(s,'pass');act(s,'pass');}
function attack(s,j,t,weapon=false){act(s,'attack',a=>a.j===j&&a.t===t&&a.weapon===weapon&&a.g===undefined);}
function equip(s,i,j,k){hand(s,i,k);act(s,'equip',a=>a.j===j&&a.k===k);passes(s);}
function payLoss(s){act(s,'life');if(s.phase==='choice'&&s.choice.kind==='raine')act(s,'allow');if(s.phase==='choice'&&s.choice.kind==='knife')act(s,'allow');}
test('Drake cannot self-boost a basic attack; attacker has immediate response priority',()=>{let s=setup();attack(s,0,0);assert.equal(s.priority,0);assert.equal(s.p[0].h[0].tap,true);assert(!T.actions(s).some(a=>a.type==='boost'));});
test('Drake can boost an allied basic attack in its response window',()=>{let s=setup();attack(s,1,0);act(s,'boost',a=>a.j===0);assert.equal(s.stack[0].drake,true);assert.equal(s.p[0].h[0].tap,true);passes(s);assert.equal(s.choice.kind,'life');});
test('Drake can boost his own weapon attack while initially untapped',()=>{let s=setup();equip(s,0,0,'Sword');attack(s,0,0,true);assert.equal(s.p[0].h[0].tap,false);act(s,'boost',a=>a.j===0);assert.equal(s.stack[0].drake,true);passes(s);assert.equal(s.choice.kind,'life');});
test('Untapped Aetrus can guard himself during an attack',()=>{let s=setup();attack(s,1,0);act(s,'pass');act(s,'guard',a=>a.j===0);assert.equal(s.p[1].h[0].tap,true);passes(s);assert(!s.choice||s.choice.kind!=='life');assert.equal(s.p[1].h[0].lp.length,3);});
test('Already tapped Aetrus cannot guard himself',()=>{let s=setup();s.p[1].h[0].tap=true;attack(s,1,0);act(s,'pass');assert(!T.actions(s).some(a=>a.type==='guard'));});
test('Yosele spell resolves in response to attack and prevents actual LP damage',()=>{let s=setup();hand(s,1,'Yosele');attack(s,1,0);act(s,'pass');act(s,'spell',a=>a.k==='Yosele'&&a.target.t===1&&a.target.j===0);passes(s);assert.equal(s.p[1].h[0].protect,true);passes(s);assert.equal(s.p[1].h[0].lp.length,3);assert.equal(s.p[1].h[0].protect,false);assert.equal(s.p[0].h[1].afreetHit,false);});
test('Yosele spell prevents Afreet spell damage and is consumed once',()=>{let s=setup([['Drake','Joggur','Raine'],['Aetrus','Chiharu','Vassago']]);hand(s,0,'Afreet');hand(s,1,'Yosele');act(s,'spell',a=>a.k==='Afreet'&&a.target.t===1&&a.target.j===0);act(s,'spell',a=>a.k==='Yosele'&&a.target.t===1&&a.target.j===0);passes(s);passes(s);assert.equal(s.p[1].h[0].lp.length,3);assert.equal(s.p[1].h[0].protect,false);});
test('Afreet successful combat damage waives upkeep',()=>{let s=setup();attack(s,1,0);passes(s);payLoss(s);assert(s.p[0].h[1].afreetHit);passes(s);assert.equal(s.turn,1);assert.equal(s.p[0].h[1].lp.length,3);});
test('Blocked Afreet attack requires upkeep at end of turn only',()=>{let s=setup();attack(s,1,0);act(s,'pass');act(s,'guard');passes(s);assert.equal(s.choice.kind,'upkeep');act(s,'upkeepLP');payLoss(s);passes(s);assert.equal(s.turn,1);assert.equal(s.p[0].h[1].lp.length,2);});
test('Afreet can sacrifice a Locket after equipping and healing',()=>{let s=setup();lp(s,0,1,1);equip(s,0,1,'Locket');assert.equal(s.p[0].h[1].lp.length,2);act(s,'end');passes(s);assert.equal(s.choice.kind,'upkeep');act(s,'upkeepGear');assert.equal(s.turn,1);assert.equal(s.p[0].h[1].w,null);assert.equal(s.p[0].h[1].lp.length,2);});
test('Locket heals living hero only; never grants passive DEF',()=>{let s=setup();lp(s,0,1,1);equip(s,0,1,'Locket');assert.equal(s.p[0].h[1].lp.length,2);assert.deepEqual(T.stats(s.p[0].h[1]),[4,1]);});
test('Locket discard revives without replacing weapon',()=>{let s=setup();equip(s,0,1,'Sword');lp(s,0,1,0);hand(s,0,'Locket');assert(!T.actions(s).some(a=>a.type==='equip'&&a.k==='Locket'&&a.j===1));act(s,'revive',a=>a.j===1);assert.equal(s.p[0].h[1].lp.length,1);assert.equal(s.p[0].h[1].w.k,'Sword');assert(s.p[0].grave.includes('Locket'));});
test('Locket revival is available on opponent turn',()=>{let s=setup();lp(s,1,0,0);hand(s,1,'Locket');act(s,'end');act(s,'revive',a=>a.j===0);assert.equal(s.p[1].h[0].lp.length,1);});
console.log(`${tests.length} regression tests passed.`);

// December balance update: targeted tests for each revised card.
test('Chiharu banishes a selected non-hero card and draws one', () => {
    const s = setup([['Drake','Joggur','Raine'],['Aetrus','Yosele','Vassago']]);
    hand(s, 0, 'Chiharu'); hand(s, 1, 'Sword');
    s.p[1].hand.splice(s.p[1].hand.indexOf('Sword'), 1); s.p[1].grave.push('Sword');
    const before = s.p[0].hand.length;
    act(s, 'spell', a => a.k === 'Chiharu' && a.target.graveOwner === 1 && a.target.card === 'Sword');
    passes(s);
    assert(s.p[1].ban.includes('Sword'));
    assert.equal(s.p[0].hand.length, before);
});
test('Vision reveals a life card publicly without moving it', () => {
    const s = setup(); hand(s, 0, 'Vision');
    const before = s.p[1].h[0].lp.slice();
    act(s, 'visionLife', a => a.t === 1 && a.j === 0 && a.index === 1);
    assert.deepEqual(s.p[1].h[0].lp, before);
    assert(s.p[0].grave.includes('Vision'));
    for (const i of [0, 1]) assert.deepEqual(T.view(s, i).p[1].h[0].lp, [null, before[1], null]);
});
test('Joggur gives +2 ATK without a weapon cost, and expires next turn', () => {
    const s = setup([['Drake','Raine','Chiharu'],['Yosele','Aetrus','Vassago']]);
    hand(s, 0, 'Joggur'); hand(s, 0, 'Sword');
    const before = T.stats(s.p[0].h[0]);
    act(s, 'spell', a => a.k === 'Joggur' && a.target.t === 0 && a.target.j === 0);
    passes(s);
    assert.deepEqual(T.stats(s.p[0].h[0]), [before[0] + 2, before[1]]);
    assert(s.p[0].hand.includes('Sword'));
    assert(s.p[0].grave.includes('Joggur'));
    assert.equal(s.p[1].h[0].lp.length, 3);
    act(s, 'end'); passes(s);
    assert.equal(s.turn, 1);
    assert.deepEqual(T.stats(s.p[0].h[0]), before);
});
test('Joggur can target an opponent and leaves equipment and LP intact', () => {
    const s = setup([['Drake','Raine','Chiharu'],['Yosele','Aetrus','Vassago']]);
    equip(s, 0, 0, 'Sword'); hand(s, 0, 'Joggur');
    act(s, 'spell', a => a.k === 'Joggur' && a.target.t === 1 && a.target.j === 0);
    passes(s);
    assert.equal(s.p[0].h[0].w.k, 'Sword');
    assert.deepEqual(T.stats(s.p[1].h[0]), [3,3]);
    assert.equal(s.p[1].h[0].lp.length, 3);
});
test('Joggur can turn a blocked attack into damage during its response window', () => {
    const s = setup([['Drake','Raine','Chiharu'],['Yosele','Aetrus','Vassago']]);
    hand(s, 0, 'Joggur'); attack(s, 0, 0);
    act(s, 'spell', a => a.k === 'Joggur' && a.target.t === 0 && a.target.j === 0);
    passes(s); passes(s); assert.equal(s.choice.kind, 'life'); payLoss(s);
    assert.equal(s.p[1].h[0].lp.length, 2);
});
test('Afreet targets and damages a hero with 4 DEF', () => {
    const s = setup([['Drake','Joggur','Raine'],['Yosele','Aetrus','Vassago']]);
    hand(s, 0, 'Afreet');
    hand(s, 1, 'Sword'); s.p[1].hand.splice(s.p[1].hand.indexOf('Sword'), 1); s.p[1].h[0].w = {id:++s.uid,k:'Sword',tap:false,hidden:false};
    assert.equal(T.stats(s.p[1].h[0])[1], 4);
    act(s, 'spell', a => a.k === 'Afreet' && a.target.t === 1 && a.target.j === 0);
    passes(s); assert.equal(s.choice.kind, 'life'); payLoss(s);
    assert.equal(s.p[1].h[0].lp.length, 2);
});
test('Aetrus can negate Joggur without applying the attack buff', () => {
    const s = setup([['Drake','Raine','Chiharu'],['Yosele','Afreet','Vassago']]);
    hand(s, 0, 'Joggur'); hand(s, 1, 'Aetrus');
    act(s, 'spell', a => a.k === 'Joggur' && a.target.t === 0 && a.target.j === 0);
    act(s, 'spell', a => a.k === 'Aetrus'); passes(s); passes(s);
    assert.equal(s.p[0].h[0].buff, 0);
});
test('AI values Joggur for an allied attack, not direct enemy damage', () => {
    const s = setup([['Drake','Raine','Chiharu'],['Yosele','Aetrus','Vassago']]);
    hand(s, 0, 'Joggur'); attack(s, 0, 0);
    const actions = T.actions(s).filter(a => a.k === 'Joggur');
    const ally = actions.find(a => a.target.t === 0 && a.target.j === 0);
    const enemy = actions.find(a => a.target.t === 1 && a.target.j === 0);
    assert(A.score(T.view(s,0),0,ally,'hard') > 0);
    assert(A.score(T.view(s,0),0,enemy,'hard') < 0);
});
console.log(`${tests.length} total regression tests passed.`);
