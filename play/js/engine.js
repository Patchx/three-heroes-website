/* Three Heroes — independent browser rules engine. All moves validated against legal actions. */
(function (global) {
'use strict';
const C=global.TH_CARDS, ids=Object.keys(C), normals=ids.filter(k=>C[k].type==='hero'&&k!=='Yue');
const isHero=k=>C[k]?.type==='hero', isWeapon=k=>C[k]?.type==='weapon';
const uniq=a=>[...new Set(a)], remove=(a,k)=>{let i=a.indexOf(k);if(i<0)throw Error('Missing card '+k);a.splice(i,1);};
const copy=x=>JSON.parse(JSON.stringify(x));
function rand(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
function shuffle(s,a){for(let i=a.length-1;i>0;i--){let j=Math.floor(rand(s)*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const defaultDeck=()=>Object.fromEntries(ids.map(k=>[k,k==='Yue'?1:isHero(k)?2:3]));
function deckError(counts,line){let n=0;for(let k of ids){let q=counts[k]||0;if(!Number.isInteger(q)||q<0||q>(k==='Yue'?1:3))return 'Invalid copy count: '+k;n+=q;}if(n<40||n>45)return 'Deck must contain 40–45 cards (currently '+n+').';if(line.length!==3||uniq(line).length!==3||line.some(k=>!normals.includes(k)||!counts[k]))return 'Choose three different non-Mythic heroes present in the deck.';return '';}
const hero=(n,lp)=>({n,lp,w:null,e:[],tap:false,protect:false,buff:0,nerf:0,stopped:false,afreetHit:false});
const live=h=>!!h&&h.lp.length>0, hs=(s,i)=>s.p[i].h, slots=(s,i,pred=live)=>hs(s,i).map((h,j)=>pred(h)?j:-1).filter(j=>j>=0), get=(s,i,j)=>hs(s,i)[j];
const has=(s,i,k)=>hs(s,i).some(h=>h&&h.n===k), ready=(s,i,k)=>slots(s,i,h=>live(h)&&!h.tap&&h.n===k)[0];
const gear=h=>h?[...(h.w?[h.w]:[]),...h.e]:[];
const activeGear=h=>gear(h).filter(g=>!g.hidden);
const targets=(s,i)=>{let a=slots(s,1-i),y=a.find(j=>get(s,1-i,j).n==='Yosele');return y===undefined?a:[y];};
function stats(h){if(!h)return [0,0];let {atk:a,def:d,element:e}=C[h.n];for(let g of activeGear(h)){switch(g.k){case 'Sword':a++;d++;break;case 'Axe':a+=2;break;case 'Lance':a++;if(['Air','Water','Ice'].includes(e)){a++;d++;}break;case 'Knife':a++;break;case 'Shield':d+=2;break;case 'Battery':if(['Celestial','Shadow','Lightning'].includes(e)){a++;d++;}break;case 'Core':if(['Fire','Earth'].includes(e))a+=2;break;}}return [Math.max(0,a+h.buff-h.nerf),Math.max(0,d-h.nerf)];}
function log(s,t){s.log.push({turn:s.turnNo,text:t});if(s.log.length>1000)s.log.shift();}
const who=i=>i===0?'You':'AI';
function makeGame({lines=[['Yosele','Chiharu','Afreet'],['Raine','Joggur','Aetrus']],decks=[defaultDeck(),defaultDeck()],first=0,seed=Date.now()}={}){let s={version:1,seed:seed>>>0,uid:0,turn:first,turnNo:0,phase:'main',priority:first,passes:0,stack:[],choice:null,endRequested:false,swapped:false,winner:null,log:[],p:[],initial:decks.map(d=>ids.reduce((n,k)=>n+(d[k]||0),0))};for(let i=0;i<2;i++){let error=deckError(decks[i],lines[i]);if(error)throw Error(error);let deck=ids.flatMap(k=>Array(decks[i][k]||0).fill(k));for(let k of lines[i])remove(deck,k);shuffle(s,deck);s.p.push({deck,hand:[],grave:[],ban:[],h:lines[i].map(k=>hero(k,[deck.pop(),deck.pop(),deck.pop()]))});}startTurn(s);return s;}
function destroy(s,i,j,id,recycle=false){let h=get(s,i,j);if(!h)return false;let g=gear(h).find(g=>g.id===id);if(!g)return false;if(h.w===g)h.w=null;else h.e.splice(h.e.indexOf(g),1);let p=s.p[i];if(recycle){p.deck.push(g.k);shuffle(s,p.deck);}else p.grave.push(g.k);log(s,`${who(i)}: ${C[g.k].name} ${recycle?'shuffled into deck':'discarded'}.`);return true;}
function heal(s,i,j){let h=get(s,i,j),p=s.p[i];if(h&&h.lp.length<3&&p.deck.length){h.lp.push(p.deck.pop());log(s,`${who(i)}: ${h.n} restored to ${h.lp.length} LP.`);return true;}return false;}
function winCheck(s){let a=slots(s,0).length,b=slots(s,1).length;if(!a||!b){s.winner=!a&&!b?'draw':a?0:1;s.phase='over';s.priority=-1;log(s,s.winner==='draw'?'Draw.':`${who(s.winner)} win${s.winner===1?'s':''}!`);return true;}return false;}
function open(s,i){s.phase='window';s.priority=i;s.passes=0;}
function push(s,e){e.id=++s.uid;s.stack.push(e);open(s,1-e.i);}
function resume(s){if(s.phase==='over')return;s.choice=null;if(s.stack.length){open(s,s.turn);return;}if(s.endRequested){finishTurn(s);return;}s.phase='main';s.priority=s.turn;}

function startTurn(s) {
    s.turnNo++;
    s.fatigue_remaining = 2;
    s.upkeepPaid=false;
    s.swapped=false;
    s.endRequested=false;
    s.stack=[];
    s.choice=null;
    
    for (let p of s.p) for (let h of p.h) if (h) {
        h.buff=0;
        h.nerf=0;
        h.stopped=false;
        h.afreetHit=false;
    } for (let h of hs(s,s.turn)) if (h) {
        h.tap=false;
        
        for (let g of gear(h)) g.tap=false;
    } log (s,`${who(s.turn)} — turn ${s.turnNo}.`);
    
    let p=s.p[s.turn];

    if (p.deck.length) {
        const draw_count = Math.min(2, p.deck.length);

        for(let n = 0; n < draw_count; n++){
            p.hand.push(p.deck.pop());
        }

        log(s, `${who(s.turn)} draws ${draw_count} ${draw_count === 1 ? 'card' : 'cards'}.`);
        upkeep(s);
    } else {
        let js=slots(s,s.turn);
        
        if (!js.length) {
            winCheck(s);
            return;
        }
        
        s.choice={kind:'fatigue',i:s.turn};
        s.phase='choice';
        s.priority=s.turn;
    }
}

function upkeep(s){if(s.phase==='over')return;s.choice=null;open(s,1-s.turn);}
function finishTurn(s){if(s.phase==='over')return;let p=s.p[s.turn],i=s.turn,j=slots(s,i,h=>live(h)&&h.n==='Afreet'&&!h.afreetHit)[0];if(!s.upkeepPaid){s.upkeepPaid=true;if(j!==undefined){s.choice={kind:'upkeep',i,j};s.phase='choice';s.priority=i;return;}}if(p.hand.length>5){s.choice={kind:'handLimit',i:s.turn};s.phase='choice';s.priority=s.turn;return;}s.turn=1-s.turn;startTurn(s);}
function lose(s,i,j,why,attacker=null,after='resume',prevent=true){let h=get(s,i,j);if(!live(h)){after==='upkeep'?upkeep(s):resume(s);return;}if(prevent&&h.protect){h.protect=false;log(s,`${h.n} prevented the damage.`);after==='upkeep'?upkeep(s):resume(s);return;}s.choice={kind:'life',i,j,why,attacker,after};s.phase='choice';s.priority=i;}

function completeLoss (s,c,deny=false) {
    s.choice = null;
    let p = s.p[c.i];
    (deny?p.grave:p.hand).push(c.card);
    if (deny) {
        log(s,'Raine denies the life-card draw.');
    } else {
        log(s,`${who(c.i)} receives a life card.`);
    }
    
    if (c.koYue) {
        let h=get(s,c.i,c.j);
        
        for (let g of gear(h).slice()) destroy(s,c.i,c.j,g.id);
        
        p.deck.push('Yue');
        shuffle(s,p.deck);
        p.h[c.j]=null;
        log(s,'Yue returns to the deck.');
    }
    
    if (winCheck(s)) return;
    
    if (c.attacker && p.hand.includes('Knife') && live(get(s,c.attacker.i,c.attacker.j))){
        s.choice={...c,kind:'knife'};
        s.phase='choice';
        s.priority=c.i;
        return;
    }
    
    if (c.why === 'empty deck') {
        s.fatigue_remaining--;

        if (s.fatigue_remaining > 0) {
            s.choice = {
                kind: 'fatigue',
                i: c.i
            };

            s.phase = 'choice';
            s.priority = c.i;
            return;
        }
    }

    c.after === 'upkeep' ? upkeep(s) : open(s, 1 - c.i);
}

function chooseLife(s,a){let c=s.choice,h=get(s,c.i,c.j);let card=h.lp.splice(a.index,1)[0];if(c.why==='attack'&&c.attacker){let source=get(s,c.attacker.i,c.attacker.j);if(source?.n==='Afreet')source.afreetHit=true;}if(!h.lp.length)h.protect=false;log(s,`${who(c.i)}: ${h.n} loses 1 LP (${h.lp.length} remain) — ${c.why}.`);let r=ready(s,1-c.i,'Raine');let n={...c,card,koYue:h.n==='Yue'&&!h.lp.length};if(r!==undefined){s.choice={...n,kind:'raine',r};s.priority=1-c.i;}else completeLoss(s,n);}
function spellTargets(s,i,k){let a=s.p[i],b=s.p[1-i],own=slots(s,i),opp=slots(s,1-i),out=[];let add=(j,t,extra={})=>out.push({j,t,...extra});switch(k){case 'Yosele':for(let j of own)if(!get(s,i,j).protect)add(j,i);for(let j of opp)if(!get(s,1-i,j).protect)add(j,1-i);break;case 'Afreet':case 'Vassago':for(let j of own)add(j,i);for(let j of opp)add(j,1-i);break;case 'Joggur':for(let j of own)add(j,i);for(let j of opp)add(j,1-i);break;case 'Chiharu':if([...a.grave,...b.grave].some(isHero))out.push({});break;case 'Drake':for(let t of [i,1-i])for(let j of slots(s,t,h=>!!h))for(let g of get(s,t,j).e)out.push({j,t,g:g.id});break;case 'Raine':for(let x of uniq(a.grave.filter(isWeapon)))for(let y of uniq(a.grave.filter(isWeapon)))if(x!==y||a.grave.filter(c=>c===x).length>=2)out.push({ban:x,take:y});break;case 'Aetrus':{let e=s.stack.at(-1);if(e?.kind==='spell'&&!e.canceled)out.push({event:e.id});break;}case 'Yue':if(s.turn===i&&!has(s,i,'Yue')&&!s.endRequested&&s.phase==='main')for(let j of own)if(get(s,i,j).lp.length===1)add(j,i);break;}return out;}
function spellLabel(k,t){if(k==='Raine')return `recover ${t.take}, remove ${t.ban}`;if(k==='Aetrus')return 'negate pending spell';if(k==='Chiharu')return 'purge hero cards from graveyards';return '';}
function actions(s){if(s.phase==='over')return [];let i=s.priority,p=s.p[i],out=[],add=(type,label,data={})=>out.push({type,label,...data});if(s.phase==='choice'){let c=s.choice,h=get(s,c.i,c.j);switch(c.kind){case 'fatigue':for(let j of slots(s,c.i))add('fatigue',`Draw LP from ${get(s,c.i,j).n}`,{j});break;case 'upkeep':for(let g of gear(h))add('upkeepGear',`Destroy ${C[g.k].name} for Afreet`,{g:g.id});add('upkeepLP','Afreet loses 1 LP');break;case 'life':for(let n=0;n<h.lp.length;n++)add('life',`Take life card ${n+1}`,{index:n,j:c.j});break;case 'raine':add('deny','Tap Raine to deny life card',{j:c.r});add('allow','Allow life card');break;case 'knife':add('knife','Discard Throwing Knife to retaliate',{k:'Knife'});add('allow','Do not retaliate');break;case 'handLimit':for(let k of uniq(p.hand))add('discard',`Discard ${C[k].name}`,{k});break;}return out;}
let main=s.phase==='main',attack=[...s.stack].reverse().find(e=>e.kind==='attack'&&!e.canceled),own=slots(s,i),opp=slots(s,1-i),labelTarget=t=>t.j===undefined?'':` → ${who(t.t)} ${get(s,t.t,t.j)?.n||'slot'}`;
if(main){add('end','End turn');if(s.turnNo>1)for(let j of own){let h=get(s,i,j);if(h.tap||h.stopped)continue;for(let t of targets(s,i)){let z=get(s,1-i,t);for(let weapon of [true,false]){if(weapon&&(!h.w||h.w.tap))continue;add('attack',`${h.n} ${weapon?'weapon attacks':'attacks'} ${z.n}`,{j,t,weapon});if(h.n==='Joggur')for(let g of activeGear(z))add('attack',`Joggur ${weapon?'weapon':'basic'} destroys ${C[g.k].name} on ${z.n}`,{j,t,weapon,g:g.id});}}}
for(let k of uniq(p.hand)){if(isWeapon(k)){for(let j of slots(s,i,h=>!!h)){let h=get(s,i,j);if(!live(h)||h.w&&!h.w.tap)continue;add('equip',`Equip ${C[k].name} → ${h.n}`,{k,j});}}else if(C[k].type==='equipment'){for(let j of own){let h=get(s,i,j);if(h.e.length>=2||k==='Shield'&&h.e.some(g=>g.k===k))continue;for(let hidden of [false,true])add('equip',`Equip ${C[k].name} ${hidden?'face down':'face up'} → ${h.n}`,{k,j,hidden});}}else if(k!=='Yue'&&!has(s,i,k)){if(!s.swapped&&p.hand.length>=2)for(let j of own){let h=get(s,i,j);if(h.tap||h.n==='Yue')continue;let rest=p.hand.slice();remove(rest,k);for(let cost of uniq(rest))add('swap',`Retreat ${h.n} → ${k} (discard ${cost})`,{k,j,cost});}for(let j=0;j<3;j++)if(!get(s,i,j)&&p.hand.length>=2){let rest=p.hand.slice();remove(rest,k); // specific life cards chosen via follow-up, not random
for(let n=1;n<=Math.min(3,rest.length);n++)add('fill',`Summon ${k} in slot ${j+1} with ${n} LP`,{k,j,n});}}}
for(let j of slots(s,i,h=>!!h)){let h=get(s,i,j);if(h.w?.tap)add('drop',`Discard tapped ${C[h.w.k].name} on ${h.n}`,{j,g:h.w.id});}
}else add('pass','Pass response');
// Locket revival is a hand effect, available on either turn.
if(p.hand.includes('Locket')&&p.deck.length)for(let j of slots(s,i,h=>!!h&&!live(h)))add('revive',`Discard Heart-Shaped Locket to revive ${get(s,i,j).n}`,{k:'Locket',j});
// Spells are available on both turns. Costs are paid at declaration.
for(let k of uniq(p.hand.filter(isHero))){if(has(s,i,k))continue;for(let t of spellTargets(s,i,k))add('spell',`${k} spell${labelTarget(t)} ${spellLabel(k,t)}${k==='Drake'?' · '+(get(s,t.t,t.j).e.find(g=>g.id===t.g)?.hidden?'face-down equipment':C[get(s,t.t,t.j).e.find(g=>g.id===t.g)?.k]?.name||'equipment'):''}`.trim(),{k,target:t});}
for(let j of own){let h=get(s,i,j);if(!h.tap){if(h.n==='Yosele'&&i===s.turn&&h.lp.length===1&&p.deck.length&&!s.endRequested)add('heal',`Yosele heals himself`,{j,t:j});if(h.n==='Chiharu'&&p.deck.length&&p.hand.length)for(let t of own.filter(t=>get(s,i,t).lp.length<3))for(let cost of uniq(p.hand))add('heal',`Chiharu heals ${get(s,i,t).n} (discard ${cost})`,{j,t,cost});if(attack&&h.n==='Drake'&&attack.i===i&&!attack.drake&&(attack.weapon||attack.j!==j))add('boost',`Tap Drake: +2 ATK to ${get(s,i,attack.j)?.n}`,{j,event:attack.id});if(attack&&h.n==='Aetrus'&&attack.i!==i&&!attack.aetrus)add('guard',`Tap Aetrus: +2 DEF to ${get(s,i,attack.t)?.n}`,{j,event:attack.id});
for(let k of uniq(p.grave.filter(k=>normals.includes(k)&&!has(s,i,k))))for(let t of spellTargets(s,i,k)){if(h.n==='Vassago'&&p.hand.length)for(let cost of uniq(p.hand))add('copy',`Vassago copies ${k}${labelTarget(t)} (discard ${cost})`,{j,k,cost,target:t});for(let g of h.e)if(!g.hidden&&g.k==='Vision'&&['Air','Celestial','Shadow'].includes(C[h.n].element))add('copy',`Apoth’s Vision copies ${k}${labelTarget(t)}`,{j,k,g:g.id,target:t});}}
for(let g of h.e){if(g.hidden){add('reveal',`Reveal ${C[g.k].name} on ${h.n}`,{j,g:g.id,k:g.k});continue;}if(g.k==='Core'&&!g.tap)for(let t of [i,1-i])for(let z of slots(s,t,x=>!!x))if(t!==i||z!==j)for(let q of gear(get(s,t,z)))add('core',`Molten Core destroys ${q.hidden?'face-down equipment':C[q.k].name} on ${get(s,t,z).n}`,{j,g:g.id,t,z,q:q.id});if(g.k==='Battery'&&!h.tap)for(let z of opp.filter(z=>!get(s,1-i,z).stopped))add('battery',`Arcane Battery stops ${get(s,1-i,z).n}`,{j,g:g.id,z});}}
return out;}
function resolve(s,e){if(e.kind==='attack'){let h=get(s,e.i,e.j),z=get(s,1-e.i,e.t);if(!live(h)||!live(z)||h.stopped||e.canceled){log(s,'Attack canceled.');resume(s);return;}if(e.g!==undefined){let g=activeGear(z).find(x=>x.id===e.g);if(g)destroy(s,1-e.i,e.t,g.id);else log(s,'Joggur’s target is no longer available.');resume(s);return;}let at=stats(h)[0]+(e.drake?2:0),df=stats(z)[1]+(e.aetrus?2:0);log(s,`${h.n} attacks ${z.n}: ${at} ATK vs ${df} DEF.`);if(at>df)lose(s,1-e.i,e.t,'attack',{i:e.i,j:e.j});else{log(s,'Attack blocked — no LP lost.');resume(s);}return;}
if(e.kind==='spell'){let p=s.p[e.i],t=e.target,h=t.j===undefined?null:get(s,t.t,t.j),success=!e.canceled;let moved=false;if(success){switch(e.k){case 'Yosele':if(live(h)){h.protect=true;log(s,`${h.n} is protected from the next damaging attack or card effect.`);}break;case 'Afreet':break;case 'Chiharu':for(let x of s.p){for(let k of x.grave.slice())if(isHero(k)){remove(x.grave,k);x.ban.push(k);}}break;case 'Drake':if(h&&h.e.some(g=>g.id===t.g))destroy(s,t.t,t.j,t.g,true);break;case 'Raine':if(p.grave.includes(t.ban)&&p.grave.filter(k=>k===t.take).length>=(t.ban===t.take?2:1)){remove(p.grave,t.ban);p.ban.push(t.ban);remove(p.grave,t.take);p.hand.push(t.take);}break;case 'Joggur':if(live(h))h.buff+=2;break;case 'Vassago':if(live(h))h.nerf++;break;case 'Aetrus':{let q=s.stack.find(q=>q.id===t.event);if(q)q.canceled=true;break;}case 'Yue':if(live(h)&&h.lp.length===1&&!has(s,e.i,'Yue')){for(let g of gear(h).slice())destroy(s,e.i,t.j,g.id);h.lp.push(h.n);h.n='Yue';h.tap=false;h.buff=0;h.nerf=0;h.protect=false;h.stopped=false;moved=true;log(s,'Yue enters with 2 LP.');}break;}}
if(!moved)(e.source==='grave'?p.ban:p.grave).push(e.k);log(s,`${e.k} spell ${success?'resolves':'negated'}.`);if(success&&e.k==='Afreet'&&live(h)){lose(s,t.t,t.j,'Afreet spell');return;}resume(s);return;}}
function step(s,a,validate=true){if(validate&&!actions(s).some(x=>JSON.stringify(x)===JSON.stringify(a)))throw Error('Illegal action: '+a.type);let i=s.priority,p=s.p[i],h=get(s,i,a.j),c=s.choice;switch(a.type){case 'fatigue':lose(s,i,a.j,'empty deck',null,'upkeep',false);return s;case 'upkeepGear':destroy(s,i,c.j,a.g);s.choice=null;finishTurn(s);return s;case 'upkeepLP':lose(s,i,c.j,'Afreet upkeep',null,'resume',true);return s;case 'life':chooseLife(s,a);return s;case 'deny':get(s,i,c.r).tap=true;completeLoss(s,c,true);return s;case 'allow':if(c.kind==='raine')completeLoss(s,c);else c.after==='upkeep'?upkeep(s):open(s,1-c.i);return s;case 'knife':remove(p.hand,'Knife');p.grave.push('Knife');log(s,'Throwing Knife retaliates.');lose(s,c.attacker.i,c.attacker.j,'Throwing Knife');return s;case 'discard':remove(p.hand,a.k);p.grave.push(a.k);log(s,`${who(i)} discards ${a.k}.`);finishTurn(s);return s;case 'pass':if(++s.passes<2){s.priority=1-i;return s;}if(s.stack.length)resolve(s,s.stack.pop());else resume(s);return s;case 'end':s.endRequested=true;open(s,1-i);return s;case 'attack':if(a.weapon)h.w.tap=true;else{h.tap=true;s.endRequested=true;}log(s,`${who(i)} declares ${a.label}.`);push(s,{kind:'attack',i,j:a.j,t:a.t,g:a.g,weapon:a.weapon,weaponId:a.weapon?h.w.id:null});open(s,i);return s;case 'revive':remove(p.hand,'Locket');p.grave.push('Locket');heal(s,i,a.j);log(s,`${who(i)} discards Heart-Shaped Locket to revive ${h.n}.`);break;case 'equip':{remove(p.hand,a.k);let g={id:++s.uid,k:a.k,tap:false,hidden:!!a.hidden};if(isWeapon(a.k)){if(h.w)destroy(s,i,a.j,h.w.id);h.w=g;if(a.k==='Locket')heal(s,i,a.j);}else h.e.push(g);log(s,`${who(i)} equips ${g.hidden?'face-down equipment':C[a.k].name} on ${h.n}.`);break;}case 'drop':destroy(s,i,a.j,a.g);break;case 'swap':remove(p.hand,a.k);remove(p.hand,a.cost);p.grave.push(a.cost);p.hand.push(h.n);log(s,`${who(i)} retreats ${h.n} into ${a.k}.`);h.n=a.k;h.afreetHit=false;h.protect=false;s.swapped=true;break;case 'fill':{remove(p.hand,a.k);s.choice={kind:'fill',i,j:a.j,n:a.n,k:a.k,lp:[]};s.phase='choice';s.priority=i;return s;}case 'fillLP':{remove(p.hand,a.k);c.lp.push(a.k);if(c.lp.length===c.n){p.h[c.j]=hero(c.k,c.lp);log(s,`${who(i)} summons ${c.k} with ${c.n} LP.`);s.choice=null;open(s,1-i);}return s;}case 'spell':remove(p.hand,a.k);log(s,`${who(i)} casts ${a.k}.`);push(s,{kind:'spell',i,k:a.k,target:a.target,source:'hand'});return s;case 'copy':{h.tap=true;if(a.g)destroy(s,i,a.j,a.g);else{remove(p.hand,a.cost);p.grave.push(a.cost);}remove(p.grave,a.k);log(s,`${who(i)} copies ${a.k} spell.`);push(s,{kind:'spell',i,k:a.k,target:a.target,source:'grave'});return s;}case 'heal':if(a.cost){remove(p.hand,a.cost);p.grave.push(a.cost);}h.tap=true;heal(s,i,a.t);break;case 'boost':case 'guard':{h.tap=true;let e=s.stack.find(e=>e.id===a.event);e[a.type==='boost'?'drake':'aetrus']=true;log(s,`${h.n} grants ${a.type==='boost'?'+2 ATK':'+2 DEF'}.`);break;}case 'reveal':h.e.find(g=>g.id===a.g).hidden=false;log(s,`${who(i)} reveals ${a.k}.`);break;case 'core':destroy(s,i,a.j,a.g);destroy(s,a.t,a.z,a.q);break;case 'battery':h.tap=true;destroy(s,i,a.j,a.g);get(s,1-i,a.z).stopped=true;log(s,`${get(s,1-i,a.z).n} cannot attack this turn.`);break;default:throw Error('Unhandled action '+a.type);}
open(s,1-i);return s;}
// Empty-slot life card selection, kept explicit rather than randomly allocating hand cards.
const baseActions=actions;actions=function(s){if(s.phase==='choice'&&s.choice.kind==='fill')return uniq(s.p[s.priority].hand).map(k=>({type:'fillLP',label:`Use ${C[k].name} as life card (${s.choice.lp.length+1}/${s.choice.n})`,k}));return baseActions(s);};
function audit(s){for(let i=0;i<2;i++){let p=s.p[i],pending=s.stack.filter(e=>e.kind==='spell'&&e.i===i).map(e=>e.k),choice=s.choice,extra=[];if(choice?.i===i){if(choice.kind==='raine')extra.push(choice.card);if(choice.kind==='fill')extra.push(choice.k,...choice.lp);}let all=[...p.deck,...p.hand,...p.grave,...p.ban,...pending,...extra];for(let h of p.h)if(h){all.push(h.n,...h.lp,...gear(h).map(g=>g.k));if(h.lp.length>3||h.e.length>2||h.e.filter(g=>g.k==='Shield').length>1)throw Error('Slot limit');}if(all.length!==s.initial[i])throw Error(`Card conservation P${i}: ${all.length} != ${s.initial[i]} (${s.phase}/${choice?.kind})`);if(uniq(p.h.filter(Boolean).map(h=>h.n)).length!==p.h.filter(Boolean).length)throw Error('Duplicate heroes');}return true;}
// The AI receives a redacted view, never the opponent's hand, deck or unrevealed gear identities.
function view(s,i){let v=copy(s);for(let t of [0,1]){v.p[t].deck=v.p[t].deck.map(()=>null);for(let h of v.p[t].h)if(h){h.lp=h.lp.map(()=>null);if(t!==i)for(let g of h.e)if(g.hidden)g.k=null;}if(t!==i)v.p[t].hand=v.p[t].hand.map(()=>null);}if(v.choice?.card)v.choice.card=null;return v;}
global.TH={C,ids,normals,defaultDeck,deckError,makeGame,actions,step,stats,live,slots,get,gear,activeGear,targets,ready,has,audit,view,copy};
})(globalThis);
