export function plan_topology(input,budget=4096,continuity=[],capacity=null){
 const fail=m=>{throw Error(m)};
 const record=(v,ks)=>{if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==ks.length||ks.some(k=>!Object.hasOwn(v,k)))fail("invalid record")};
 const dense=(xs,max)=>{if(!Array.isArray(xs)||xs.length>max||Object.keys(xs).length!==xs.length)fail("invalid array");for(let i=0;i<xs.length;i++)if(!Object.hasOwn(xs,i))fail("sparse array")};
 const name=x=>typeof x==="string"&&/^[A-Za-z][A-Za-z0-9_.-]{0,127}$(?![\s\S])/.test(x);
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$(?![\s\S])/.test(x);
 record(input,["components","seams","start","goal"]);
 if(!Number.isInteger(budget)||budget<1||budget>4096)fail("invalid budget");
 dense(input.components,12);dense(input.seams,12);
 if(!input.components.length)fail("empty application catalog");
 let width=0;const cs=[],by_id=new Map();
 for(const c of input.components){
  record(c,["id","artifacts"]);dense(c.artifacts,6);
  if(!name(c.id)||by_id.has(c.id)||!c.artifacts.length||c.artifacts.some((a,i)=>!hash(a)||(i>0&&a<=c.artifacts[i-1]))||(cs.length&&c.id<=cs.at(-1).id))fail("unsorted or invalid catalog");
  const v={id:c.id,artifacts:c.artifacts,offset:width,mask:((1<<c.artifacts.length)-1)<<width};
  width+=c.artifacts.length;if(width>12)fail("state width");cs.push(v);by_id.set(c.id,v);
 }
 const seams=[],by_seam=new Map();
 for(const s of input.seams){
  record(s,["id","from","to","pairs"]);
  const a=by_id.get(s.from),b=by_id.get(s.to);
  if(!name(s.id)||by_seam.has(s.id)||!a||!b||a===b||(seams.length&&s.id<=seams.at(-1).id))fail("invalid seam catalog");
  dense(s.pairs,a.artifacts.length);if(s.pairs.length!==a.artifacts.length)fail("missing pair row");
  for(const r of s.pairs){dense(r,b.artifacts.length);if(r.length!==b.artifacts.length||r.some(v=>typeof v!=="boolean"))fail("invalid pair row")}
  const v={id:s.id,a,b,pairs:s.pairs,bit:1<<width};
  if(++width>12)fail("state width");seams.push(v);by_seam.set(s.id,v);
 }
 const encode=state=>{
  record(state,["cohorts","active_seams"]);dense(state.cohorts,cs.length);dense(state.active_seams,seams.length);
  if(state.cohorts.length!==cs.length)fail("missing cohort");
  const seen=new Set();let bits=0;
  for(const x of state.cohorts){
   record(x,["id","artifacts"]);const c=by_id.get(x.id);if(!c||seen.has(x.id))fail("unknown or duplicate cohort");seen.add(x.id);
   dense(x.artifacts,c.artifacts.length);
   for(const a of x.artifacts){const i=c.artifacts.indexOf(a);if(i<0||(bits&(1<<(c.offset+i))))fail("invalid cohort artifact");bits|=1<<(c.offset+i)}
  }
  for(const id of state.active_seams){const s=by_seam.get(id);if(!s||(bits&s.bit))fail("unknown or duplicate seam");bits|=s.bit}
  return bits;
 };
 const start=encode(input.start),goal=encode(input.goal),either=start|goal,both=start&goal;
 let persistent=0,add_only=0,remove_only=0;
 for(const c of cs){
  const a=start&c.mask,b=goal&c.mask;
  if(!a&&!b)fail("temporary components unsupported");
  if(a&&b)persistent|=c.mask;
  else if((a|b)!==c.mask)fail("unused artifact on nonpersistent component");
  else if(a)remove_only|=c.mask;else add_only|=c.mask;
 }
 let fixed_seams=0;
 for(const s of seams){
  if(!(either&s.bit))fail("temporary seam unsupported");
  if(both&s.bit)fixed_seams|=s.bit;
  else if(start&s.bit)remove_only|=s.bit;else add_only|=s.bit;
 }
 dense(continuity,12);
 const groups=[],group_keys=new Set();
 for(const group of continuity){
  dense(group,seams.length);if(!group.length)fail("empty continuity group");
  let mask=0;
  for(const id of group){const s=by_seam.get(id);if(!s||(mask&s.bit))fail("unknown or duplicate continuity seam");mask|=s.bit}
  if(group_keys.has(mask))fail("duplicate continuity group");group_keys.add(mask);groups.push(mask);
 }
 // Explicit aggregate cost of each active artifact membership and seam.
 // A missing cost is not a zero-cost assertion.
 const costs=Array(width).fill(0);let limit=null;
 if(capacity!==null){
  record(capacity,["limit","artifacts","seams"]);
  const valid_cost=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000000;
  if(!Number.isSafeInteger(capacity.limit)||capacity.limit<0||capacity.limit>12000000000)fail("invalid capacity limit");
  limit=capacity.limit;
  dense(capacity.artifacts,width);dense(capacity.seams,seams.length);
  const seen=new Set();
  for(const a of capacity.artifacts){
   record(a,["component","artifact","cost"]);
   const c=by_id.get(a.component),i=c?.artifacts.indexOf(a.artifact)??-1;
   if(i<0||!valid_cost(a.cost)||seen.has(c.offset+i))fail("invalid artifact cost");
   seen.add(c.offset+i);costs[c.offset+i]=a.cost;
  }
  for(const e of capacity.seams){
   record(e,["id","cost"]);
   const seam=by_seam.get(e.id),i=seam?Math.log2(seam.bit):-1;
   if(i<0||!valid_cost(e.cost)||seen.has(i))fail("invalid seam cost");
   seen.add(i);costs[i]=e.cost;
  }
  if(seen.size!==width)fail("incomplete capacity inventory");
 }
 const total=k=>costs.reduce((sum,cost,i)=>sum+((k&(1<<i))?cost:0),0);
 const safe=k=>{
  if(limit!==null&&total(k)>limit)return false;
  if(groups.some(mask=>!(k&mask)))return false;
  if((k&fixed_seams)!==fixed_seams)return false;
  for(const c of cs)if((persistent&c.mask)&&!(k&c.mask))return false;
  for(const s of seams)if(k&s.bit){
   const {a,b,pairs}=s;if(!(k&a.mask)||!(k&b.mask))return false;
   for(let i=0;i<a.artifacts.length;i++)if(k&(1<<(a.offset+i)))for(let j=0;j<b.artifacts.length;j++)if((k&(1<<(b.offset+j)))&&!pairs[i][j])return false;
  }return true;
 };
 const decode=k=>({cohorts:cs.map(c=>({id:c.id,artifacts:c.artifacts.filter((_,i)=>k&(1<<(c.offset+i)))})),active_seams:seams.filter(s=>k&s.bit).map(s=>s.id)});
 const result=(status,stages,visited)=>({status,stages,visited,deployment_authorized:false,evidence:limit===null?"MONOTONE_TOPOLOGY_ABSTRACT_ONLY":"MONOTONE_TOPOLOGY_CAPACITY_ABSTRACT_ONLY"});
 if(!safe(start)||!safe(goal))return result("INCOMPATIBLE_ENDPOINT",[],0);
 const parents=new Map([[start,null]]),queue=[start];
 for(let i=0;i<queue.length;i++){
  const k=queue[i];
  if(k===goal){const stages=[];for(let p=k;p!==null;p=parents.get(p))stages.push(decode(p));return result("FOUND",stages.reverse(),parents.size)}
  for(let b=0;b<width;b++){
   const bit=1<<b;
   if((bit&fixed_seams)||((bit&add_only)&&(k&bit))||((bit&remove_only)&&!(k&bit)))continue;
   const next=k^bit;
   if(parents.has(next)||!safe(next))continue;
   if(parents.size>=budget)return result("BUDGET_EXHAUSTED",[],parents.size);
   parents.set(next,k);queue.push(next);
  }
 }
 return result("NO_ROUTE",[],parents.size);
}
