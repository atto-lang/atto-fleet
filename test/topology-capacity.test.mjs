import assert from 'node:assert/strict';
import {plan_topology} from '../src/topology-plan.mjs';
const h=i=>i.toString(16).padStart(64,'0');
const components=[{id:'A',artifacts:[h(1),h(2)]},{id:'B',artifacts:[h(3),h(4)]}];
const pairs=[[true,true],[true,true]];
const seams=[{id:'New',from:'A',to:'B',pairs},{id:'Old',from:'A',to:'B',pairs}];
const decode=k=>({cohorts:components.map((c,i)=>({id:c.id,artifacts:c.artifacts.filter((_,j)=>k&(1<<(2*i+j)))})),active_seams:seams.filter((_,i)=>k&(1<<(4+i))).map(s=>s.id)});
const start=1|4|32,goal=2|8|16;
const input={components,seams,start:decode(start),goal:decode(goal)};
const groups=[['New','Old']];
const policy=(costs,limit)=>({limit,artifacts:components.flatMap((c,i)=>c.artifacts.map((artifact,j)=>({component:c.id,artifact,cost:costs[2*i+j]}))),seams:seams.map((s,i)=>({id:s.id,cost:costs[4+i]}))});
let count=0;
const check=(ok,m)=>{assert.ok(ok,m);count++};
const total=(k,costs)=>costs.reduce((s,c,i)=>s+((k&(1<<i))?c:0),0);
// Independent explicit-state relaxation; no use of planner internals.
for(let mask=0;mask<64;mask++){
 const costs=Array.from({length:6},(_,i)=>1+((mask>>i)&1));
 for(let limit=0;limit<=12;limit++){
  const states=Array.from({length:64},(_,i)=>i).filter(k=>(k&3)&&(k&12)&&(k&48)&&total(k,costs)<=limit);
  const allowed=new Set(states),dist=new Map([[start,0]]);
  if(allowed.has(start)&&allowed.has(goal))for(let pass=0;pass<64;pass++)for(const a of states)for(const b of states){
   const d=a^b;
   if(!d||(d&(d-1))||((a&16)&&!(b&16))||(!(a&32)&&(b&32))||!dist.has(a))continue;
   const n=dist.get(a)+1;if(n<(dist.get(b)??Infinity))dist.set(b,n);
  }
  const expected=!allowed.has(start)||!allowed.has(goal)?'INCOMPATIBLE_ENDPOINT':dist.has(goal)?'FOUND':'NO_ROUTE';
  const r=plan_topology(input,4096,groups,policy(costs,limit));
  check(r.status===expected&&r.deployment_authorized===false,'status oracle');
  if(expected==='FOUND'){
   check(r.stages.length===dist.get(goal)+1,'shortest route');
   check(r.stages.every(s=>states.some(k=>JSON.stringify(decode(k))===JSON.stringify(s))),'capacity and continuity');
  }
 }
}
const unit=policy(Array(6).fill(1),3);
check(plan_topology(input,4096,groups,unit).status==='NO_ROUTE','steady state fits, overlap does not');
check(plan_topology(input,4096,[],unit).status==='FOUND','without continuity a gap can fit');
const enough={...unit,limit:4};
check(plan_topology(input,4096,groups,enough).status==='FOUND','overlap capacity');
check(plan_topology(input,1,groups,enough).status==='BUDGET_EXHAUSTED','budget inconclusive');
check(plan_topology(input,4096,groups,policy(Array(6).fill(0),0)).status==='FOUND','explicit zero costs');
for(const bad of [{...unit,limit:-1},{...unit,limit:NaN},{...unit,limit:1.5},{...unit,limit:Number.MAX_SAFE_INTEGER},{...unit,artifacts:unit.artifacts.slice(1)},{...unit,seams:[]},{...unit,artifacts:[...unit.artifacts.slice(0,3),unit.artifacts[0]]},{...unit,seams:[{id:'Unknown',cost:1},unit.seams[1]]},{...unit,artifacts:[{...unit.artifacts[0],cost:-1},...unit.artifacts.slice(1)]},{...unit,seams:[{...unit.seams[0],cost:1000000001},unit.seams[1]]},{...unit,artifacts:Array(4)}]){assert.throws(()=>plan_topology(input,4096,groups,bad));count++}
console.log('Topology capacity assertions:',count);
