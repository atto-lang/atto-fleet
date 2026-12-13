export function plan_cohorts(input, max_states=4096) {
 const fail=m=>{throw Error(m)};
 const record=(x,ks)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).length!==ks.length||ks.some(k=>!Object.hasOwn(x,k)))fail("invalid record")};
 const dense=(x,n)=>{if(!Array.isArray(x)||x.length>n||Object.keys(x).length!==x.length)fail("invalid array");for(let i=0;i<x.length;i++)if(!Object.hasOwn(x,i))fail("sparse array")};
 record(input,["clients","servers","pairs","start","goal"]);
 if(!Number.isInteger(max_states)||max_states<1||max_states>4096)fail("invalid state budget");
 const ids=x=>{dense(x,6);if(!x.length||x.some((s,i)=>typeof s!=="string"||!/^[a-f0-9]{64}$(?![\s\S])/.test(s)||(i>0&&x[i-1]>=s)))fail("artifact catalog must be sorted and unique");return x};
 const c=ids(input.clients),s=ids(input.servers);
 dense(input.pairs,c.length);if(input.pairs.length!==c.length)fail("incomplete compatibility matrix");
 for(const row of input.pairs){dense(row,s.length);if(row.length!==s.length||row.some(v=>typeof v!=="boolean"))fail("invalid compatibility row")}
 const mask=(xs,all)=>{dense(xs,all.length);let m=0;for(const id of xs){const i=all.indexOf(id);if(i<0||(m&(1<<i)))fail("unknown or duplicate cohort member");m|=1<<i}if(!m)fail("empty cohort");return m};
 const key=(a,b)=>a|(b<<c.length),cm=(1<<c.length)-1;
 const state=x=>{record(x,["clients","servers"]);return key(mask(x.clients,c),mask(x.servers,s))};
 const start=state(input.start),goal=state(input.goal);
 const safe=k=>{const a=k&cm,b=k>>c.length;if(!a||!b)return false;for(let i=0;i<c.length;i++)if(a&(1<<i))for(let j=0;j<s.length;j++)if((b&(1<<j))&&!input.pairs[i][j])return false;return true};
 const result=(status,stages,visited)=>({status,stages,visited,deployment_authorized:false,evidence:"ABSTRACT_COHORT_PLAN_ONLY"});
 if(!safe(start)||!safe(goal))return result("INCOMPATIBLE_ENDPOINT",[],0);
 const decode=k=>({clients:c.filter((_,i)=>k&(1<<i)),servers:s.filter((_,i)=>k&(1<<(i+c.length)))});
 const parents=new Map([[start,null]]),queue=[start];
 for(let i=0;i<queue.length;i++){
  const k=queue[i];
  if(k===goal){const stages=[];for(let p=k;p!==null;p=parents.get(p))stages.push(decode(p));return result("FOUND",stages.reverse(),parents.size)}
  for(let j=0;j<c.length+s.length;j++){
   const next=k^(1<<j);
   if(parents.has(next)||!safe(next))continue;
   if(parents.size>=max_states)return result("BUDGET_EXHAUSTED",[],parents.size);
   parents.set(next,k);queue.push(next);
  }
 }
 return result("NO_ROUTE",[],parents.size);
}
