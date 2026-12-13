import {plan_cohorts} from '../src/cohort-plan.mjs';
function test_cohorts(plan){
 const id=i=>i.toString(16).padStart(64,"0"),clients=[id(1),id(2)],servers=[id(3),id(4)];
 const stage=(a,b)=>({clients:clients.filter((_,i)=>a&(1<<i)),servers:servers.filter((_,i)=>b&(1<<i))});
 const states=[];for(let a=1;a<4;a++)for(let b=1;b<4;b++)states.push([a,b]);
 let count=0;const check=(ok,m)=>{if(!ok)throw Error(m);count++};
 const bits=x=>(x&1)+((x>>1)&1);
 for(let matrix=0;matrix<16;matrix++){
  const pairs=clients.map((_,i)=>servers.map((_,j)=>!!(matrix&(1<<(i*2+j)))));
  const safe=([a,b])=>clients.every((_,i)=>!(a&(1<<i))||servers.every((_,j)=>!(b&(1<<j))||pairs[i][j]));
  const good=states.filter(safe),dist=good.map((a,i)=>good.map((b,j)=>i===j?0:bits(a[0]^b[0])+bits(a[1]^b[1])===1?1:Infinity));
  for(let k=0;k<good.length;k++)for(let i=0;i<good.length;i++)for(let j=0;j<good.length;j++)dist[i][j]=Math.min(dist[i][j],dist[i][k]+dist[k][j]);
  for(const a of states)for(const b of states){
   const input={clients,servers,pairs,start:stage(...a),goal:stage(...b)};
   const got=plan(input);
   const i=good.indexOf(a),j=good.indexOf(b),expected=i<0||j<0?"INCOMPATIBLE_ENDPOINT":Number.isFinite(dist[i][j])?"FOUND":"NO_ROUTE";
   check(got.status===expected&&!got.deployment_authorized,"status oracle mismatch");
   if(expected==="FOUND"){check(got.stages.length===dist[i][j]+1,"not shortest");check(JSON.stringify(got.stages[0])===JSON.stringify(input.start)&&JSON.stringify(got.stages.at(-1))===JSON.stringify(input.goal),"wrong endpoints")}
  }
 }
 const three=[id(3),id(4),id(5)],bridge={clients,servers:three,pairs:[[true,false,true],[false,true,true]],start:stage(1,1),goal:stage(2,2)};
 const r=plan(bridge);check(r.status==="FOUND"&&r.stages.length===7,"bridge route");
 check(plan(bridge,1).status==="BUDGET_EXHAUSTED","budget distinct");
 check(plan({...bridge,servers:servers,pairs:[[true,false],[false,true]]}).status==="NO_ROUTE","no bridge");
 check(JSON.stringify(plan(bridge))===JSON.stringify(r),"determinism");
 for(const bad of [{...bridge,pairs:[[true],[true]]},{...bridge,clients:[id(2),id(1)]},{...bridge,start:{clients:[],servers:[id(3)]}},{...bridge,goal:{clients:[id(2)],servers:[id(99)]}},{...bridge,pairs:[[true,false,true],[false,"true",true]]}]){let failed=false;try{plan(bad)}catch{failed=true}check(failed,"invalid input accepted")}
 return count;
}
console.log('Cohort plan assertions:',test_cohorts(plan_cohorts));
