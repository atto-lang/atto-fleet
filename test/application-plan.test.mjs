import {plan_application} from '../src/application-plan.mjs';
function test_application(plan) {
 const hash=i=>i.toString(16).padStart(64,"0");
 const components=["A","B","C"].map((id,i)=>({id,artifacts:[hash(i*2+1),hash(i*2+2)]}));
 const stage=(xs,cat=components)=>cat.map((c,i)=>({id:c.id,artifacts:c.artifacts.filter((_,j)=>xs[i]&(1<<j))}));
 const states=[];for(let a=1;a<4;a++)for(let b=1;b<4;b++)for(let c=1;c<4;c++)states.push([a,b,c]);
 const bits=x=>(x&1)+((x>>1)&1);
 let count=0;const check=(ok,m)=>{if(!ok)throw Error(m);count++};
 for(let matrix=0;matrix<256;matrix++){
  const pair=offset=>[0,1].map(i=>[0,1].map(j=>!!(matrix&(1<<(offset+i*2+j)))));
  const ab=pair(0),bc=pair(4),seams=[{from:"A",to:"B",pairs:ab},{from:"B",to:"C",pairs:bc}];
  const compatible=(a,b,p)=>[0,1].every(i=>!(a&(1<<i))||[0,1].every(j=>!(b&(1<<j))||p[i][j]));
  const good=states.filter(([a,b,c])=>compatible(a,b,ab)&&compatible(b,c,bc));
  const dist=good.map((a,i)=>good.map((b,j)=>i===j?0:a.reduce((d,x,k)=>d+bits(x^b[k]),0)===1?1:Infinity));
  for(let k=0;k<good.length;k++)for(let i=0;i<good.length;i++)for(let j=0;j<good.length;j++)dist[i][j]=Math.min(dist[i][j],dist[i][k]+dist[k][j]);
  // All 256 matrices at all 729 endpoint pairs, independent distance oracle.
  for(const a of states)for(const b of states){
   const start=stage(a),goal=stage(b),r=plan({components,seams,start,goal});
   const i=good.indexOf(a),j=good.indexOf(b),expected=i<0||j<0?"INCOMPATIBLE_ENDPOINT":Number.isFinite(dist[i][j])?"FOUND":"NO_ROUTE";
   check(r.status===expected&&!r.deployment_authorized,"status");
   if(expected==="FOUND"){
    check(r.stages.length===dist[i][j]+1,"shortest path");
    check(JSON.stringify(r.stages[0])===JSON.stringify(start)&&JSON.stringify(r.stages.at(-1))===JSON.stringify(goal),"endpoint");
    const path=r.stages.map(s=>s.map((x,k)=>x.artifacts.reduce((m,a)=>m|(1<<components[k].artifacts.indexOf(a)),0)));
    check(path.every(x=>compatible(x[0],x[1],ab)&&compatible(x[1],x[2],bc))&&path.slice(1).every((x,k)=>x.reduce((d,v,j)=>d+bits(v^path[k][j]),0)===1),"safe transitions");
   }
  }
 }
 const cat=[components[0],{id:"B",artifacts:[hash(3),hash(4),hash(7),hash(8),hash(9)]},components[2]];
 const ab={from:"A",to:"B",pairs:[[true,false,true,false,true],[false,true,true,false,true]]};
 const bc={from:"B",to:"C",pairs:[[true,false],[false,true],[false,false],[true,true],[true,true]]};
 const blocked_cat=[cat[0],{...cat[1],artifacts:cat[1].artifacts.slice(0,4)},cat[2]];
 const blocked={components:blocked_cat,seams:[{...ab,pairs:ab.pairs.map(r=>r.slice(0,4))},{...bc,pairs:bc.pairs.slice(0,4)}],start:stage([1,1,1],blocked_cat),goal:stage([2,2,2],blocked_cat)};
 check(plan(blocked).status==="NO_ROUTE","seam-specific bridges cannot compose");
 const bridge={components:cat,seams:[ab,bc],start:stage([1,1,1],cat),goal:stage([2,2,2],cat)};
 const r=plan(bridge);check(r.status==="FOUND"&&r.stages.length===9,"shared bridge route");
 check(plan(bridge,1).status==="BUDGET_EXHAUSTED","budget");
 check(JSON.stringify(r)===JSON.stringify(plan({...bridge,seams:[bc,ab]})),"seam ordering");
 for(const bad of [{...bridge,seams:[ab,ab]},{...bridge,seams:[{...ab,to:"A"}]},{...bridge,seams:[{...ab,pairs:[[true]]}]},{...bridge,start:bridge.start.slice(1)},{...bridge,start:[...bridge.start.slice(0,2),bridge.start[0]]},{...bridge,goal:bridge.goal.map(x=>({...x,artifacts:[]}))}]){
  let rejected=false;try{plan(bad)}catch{rejected=true}check(rejected,"invalid accepted");
 }
 return count;
}
console.log('Application plan assertions:',test_application(plan_application));
