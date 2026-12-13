import {plan_topology} from '../src/topology-plan.mjs';
function test_topology(plan){
 const h=i=>i.toString(16).padStart(64,"0");
 const components=[{id:"A",artifacts:[h(1),h(2)]},{id:"B",artifacts:[h(3),h(4)]}];
 const state=(a,b,e)=>({cohorts:components.map((c,i)=>({id:c.id,artifacts:c.artifacts.filter((_,j)=>(i?b:a)&(1<<j))})),active_seams:["New","Old"].filter((_,i)=>e&(1<<i))});
 const states=[];for(let a=1;a<4;a++)for(let b=1;b<4;b++)for(let e=0;e<4;e++)states.push([a,b,e]);
 const bits=x=>(x&1)+((x>>1)&1);
 let n=0;const check=(ok,m)=>{if(!ok)throw Error(m);n++};
 for(let matrix=0;matrix<256;matrix++){
  const pair=offset=>[0,1].map(i=>[0,1].map(j=>!!(matrix&(1<<(offset+2*i+j)))));
  const newer=pair(0),older=pair(4),seams=[{id:"New",from:"A",to:"B",pairs:newer},{id:"Old",from:"A",to:"B",pairs:older}];
  const compatible=(a,b,p)=>[0,1].every(i=>!(a&(1<<i))||[0,1].every(j=>!(b&(1<<j))||p[i][j]));
  const good=states.filter(([a,b,e])=>(!(e&1)||compatible(a,b,newer))&&(!(e&2)||compatible(a,b,older)));
  const edge=(a,b)=>bits(a[0]^b[0])+bits(a[1]^b[1])+bits(a[2]^b[2])===1&&(!(a[2]&1)||(b[2]&1))&&(!(b[2]&2)||(a[2]&2));
  const dist=good.map((a,i)=>good.map((b,j)=>i===j?0:edge(a,b)?1:Infinity));
  for(let k=0;k<good.length;k++)for(let i=0;i<good.length;i++)for(let j=0;j<good.length;j++)dist[i][j]=Math.min(dist[i][j],dist[i][k]+dist[k][j]);
  for(const a of states.filter(s=>s[2]===2))for(const b of states.filter(s=>s[2]===1)){
   const start=state(...a),goal=state(...b),r=plan({components,seams,start,goal});
   const i=good.indexOf(a),j=good.indexOf(b),expected=i<0||j<0?"INCOMPATIBLE_ENDPOINT":Number.isFinite(dist[i][j])?"FOUND":"NO_ROUTE";
   check(r.status===expected&&!r.deployment_authorized,"status oracle");
   if(expected==="FOUND"){
    check(r.stages.length===dist[i][j]+1,"shortest");
    check(JSON.stringify(r.stages[0])===JSON.stringify(start)&&JSON.stringify(r.stages.at(-1))===JSON.stringify(goal),"endpoints");
    const decoded=r.stages.map(s=>[...s.cohorts.map((c,i)=>c.artifacts.reduce((m,x)=>m|(1<<components[i].artifacts.indexOf(x)),0)),s.active_seams.reduce((m,x)=>m|(x==="New"?1:2),0)]);
    check(decoded.every(x=>good.some(y=>x.join()===y.join()))&&decoded.slice(1).every((x,k)=>edge(decoded[k],x)),"valid directed path");
   }
  }
 }
 const c=[{id:"A",artifacts:[h(1)]},{id:"B",artifacts:[h(2)]},{id:"C",artifacts:[h(3)]}];
 const seams=[{id:"New",from:"A",to:"C",pairs:[[true]]},{id:"Old",from:"A",to:"B",pairs:[[true]]}];
 const cohort=(ids,active_seams)=>({cohorts:c.map(x=>({id:x.id,artifacts:ids.includes(x.id)?x.artifacts:[]})),active_seams});
 const x={components:c,seams,start:cohort(["A","B"],["Old"]),goal:cohort(["A","C"],["New"])};
 const r=plan(x);check(r.status==="FOUND"&&r.stages.length===5,"add/remove component");
 check(r.stages.every(s=>s.cohorts[0].artifacts.length===1&&s.active_seams.every(id=>s.cohorts[id==="Old"?1:2].artifacts.length===1)),"edge endpoint availability");
 check(plan(x,1).status==="BUDGET_EXHAUSTED","budget");
 check(plan({...x,start:cohort(["A","B"],["New","Old"])}).status==="INCOMPATIBLE_ENDPOINT","missing active endpoint");
 const persistent={components,seams:[{id:"Keep",from:"A",to:"B",pairs:[[true,false],[false,true]]}],start:{...state(1,1,0),active_seams:["Keep"]},goal:{...state(2,2,0),active_seams:["Keep"]}};
 check(plan(persistent).status==="NO_ROUTE","persistent seam cannot be disabled");
 for(const bad of [{...x,seams:[...seams,{id:"Z",from:"B",to:"C",pairs:[[true]]}]},{...x,start:{...x.start,active_seams:["Old","Old"]}},{...x,seams:[{...seams[0],to:"A"},seams[1]]},{...x,components:[...c,{id:"D",artifacts:[h(4)]}]}]){
  let rejected=false;try{plan(bad)}catch{rejected=true}check(rejected,"malformed topology accepted");
 }
 return n;
}
console.log('Topology plan assertions:',test_topology(plan_topology));
