'use strict';
const assert=require('node:assert/strict');
require('../js/cards.js');require('../js/engine.js');require('../js/ai.js');
const T=global.TH,A=global.TH_AI;
const lines=[];for(let i=0;i<T.normals.length;i++)for(let j=i+1;j<T.normals.length;j++)for(let k=j+1;k<T.normals.length;k++)lines.push([T.normals[i],T.normals[j],T.normals[k]]);
function rng(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
let completed=0,capped=0,actions=0,maxTurns=0,revivals=0,boosts=0,guards=0,upkeeps=0,protectedHits=0;const count=Number(process.argv[2]||112);
for(let n=0;n<count;n++){
 const random=rng(n+20261214),s=T.makeGame({lines:[lines[n%56],lines[(n*19+7+Math.floor(n/56)*11)%56]],seed:n+1,first:n%2});
 let aCount=0;try{
  for(;s.phase!=='over'&&aCount<4000&&s.turnNo<=120;aCount++){
   const legal=T.actions(s);assert(legal.length,'No legal action');const action=A.choose(T.view(s,s.priority),legal,'hard',random);assert(action,'AI did not choose an action');
   revivals+=+(action.type==='revive');boosts+=+(action.type==='boost');guards+=+(action.type==='guard');upkeeps+=+(['upkeepGear','upkeepLP'].includes(action.type));
   T.step(s,action);T.audit(s);
  }
 }catch(e){console.error('Failed game',n,'turn',s.turnNo,'phase',s.phase,'choice',s.choice,'stack',s.stack,'log',s.log.slice(-15));throw e;}
 if(s.phase==='over')completed++;else capped++;
 maxTurns=Math.max(maxTurns,s.turnNo);actions+=aCount;protectedHits+=s.log.filter(x=>x.text.includes('prevented the damage')).length;
}
console.log(JSON.stringify({games:count,completed,capped,actions,maxTurns,revivals,boosts,guards,upkeeps,protectedHits,allStartingLineups:lines.length},null,2));
assert.equal(capped,0,'One or more games exceeded the smoke test cap');
