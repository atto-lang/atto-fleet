export function plan_application(input, budget=4096) {
 const fail=m=>{throw Error(m)};
 const record=(v,ks)=>{if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==ks.length||ks.some(k=>!Object.hasOwn(v,k)))fail("invalid record")};
 const dense=(xs,max)=>{if(!Array.isArray(xs)||xs.length>max||Object.keys(xs).length!==xs.length)fail("invalid array");for(let i=0;i<xs.length;i++)if(!Object.hasOwn(xs,i))fail("sparse array")};
 const name=x=>typeof x==="string"&&/^[A-Za-z][A-Za-z0-9_.-]{0,127}$(?![\s\S])/.test(x);
 const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$(?![\s\S])/.test(x);
 record(input,["components","seams","start","goal"]);
 if(!Number.isInteger(budget)||budget<1||budget>4096)fail("invalid budget");
 dense(input.components,12);dense(input.seams,132);
 if(!input.components.length)fail("empty application");
 const cs=[],by_id=new Map();let width=0;
 for(const c of input.components){
  record(c,["id","artifacts"]);dense(c.artifacts,6);
  if(!name(c.id)||by_id.has(c.id)||!c.artifacts.length||c.artifacts.some((a,i)=>!digest(a)||(i>0&&a<=c.artifacts[i-1]))||(cs.length&&c.id<=cs.at(-1).id))fail("catalog must be sorted unique");
  const v={id:c.id,artifacts:c.artifacts,offset:width,mask:((1<<c.artifacts.length)-1)<<width};
  width+=c.artifacts.length;if(width>12)fail("total artifact budget");cs.push(v);by_id.set(c.id,v);
 }
 const seen=new Set(),seams=[];
 for(const s of input.seams){
  record(s,["from","to","pairs"]);
  const a=by_id.get(s.from),b=by_id.get(s.to),k=JSON.stringify([s.from,s.to]);
  if(!a||!b||a===b||seen.has(k))fail("unknown, self or duplicate seam");
  seen.add(k);dense(s.pairs,a.artifacts.length);
  if(s.pairs.length!==a.artifacts.length)fail("missing pair row");
  for(const r of s.pairs){dense(r,b.artifacts.length);if(r.length!==b.artifacts.length||r.some(x=>typeof x!=="boolean"))fail("invalid compatibility matrix")}
  seams.push({a,b,pairs:s.pairs});
 }
 const encode=xs=>{
  dense(xs,cs.length);if(xs.length!==cs.length)fail("missing cohort");
  let mask=0;const seen=new Set();
  for(const x of xs){
   record(x,["id","artifacts"]);const c=by_id.get(x.id);
   if(!c||seen.has(x.id))fail("unknown or duplicate cohort");seen.add(x.id);
   dense(x.artifacts,c.artifacts.length);if(!x.artifacts.length)fail("empty cohort");
   for(const a of x.artifacts){const i=c.artifacts.indexOf(a);if(i<0||(mask&(1<<(c.offset+i))))fail("invalid cohort artifact");mask|=1<<(c.offset+i)}
  }return mask;
 };
 const start=encode(input.start),goal=encode(input.goal);
 const safe=k=>{
  if(cs.some(c=>!(k&c.mask)))return false;
  for(const {a,b,pairs} of seams)for(let i=0;i<a.artifacts.length;i++)if(k&(1<<(a.offset+i)))for(let j=0;j<b.artifacts.length;j++)if((k&(1<<(b.offset+j)))&&!pairs[i][j])return false;
  return true;
 };
 const decode=k=>cs.map(c=>({id:c.id,artifacts:c.artifacts.filter((_,i)=>k&(1<<(c.offset+i)))}));
 const result=(status,stages,visited)=>({status,stages,visited,deployment_authorized:false,evidence:"FIXED_TOPOLOGY_ABSTRACT_APPLICATION_ONLY"});
 if(!safe(start)||!safe(goal))return result("INCOMPATIBLE_ENDPOINT",[],0);
 const parents=new Map([[start,null]]),queue=[start];
 for(let i=0;i<queue.length;i++){
  const k=queue[i];
  if(k===goal){const stages=[];for(let p=k;p!==null;p=parents.get(p))stages.push(decode(p));return result("FOUND",stages.reverse(),parents.size)}
  for(let b=0;b<width;b++){
   const next=k^(1<<b);
   if(parents.has(next)||!safe(next))continue;
   if(parents.size===budget)return result("BUDGET_EXHAUSTED",[],parents.size);
   parents.set(next,k);queue.push(next);
  }
 }
 return result("NO_ROUTE",[],parents.size);
}
