import {verify_rollout} from './rollout.mjs';

function dense(xs,max,label) {
 if(!Array.isArray(xs)||xs.length===0||xs.length>max||Object.keys(xs).length!==xs.length)throw Error('invalid '+label);
 for(let i=0;i<xs.length;i++)if(!Object.hasOwn(xs,i))throw Error('sparse '+label);
}
function catalog(xs) {
 dense(xs,32,'catalog');
 const map=new Map();
 for(const v of xs){
  if(!v||typeof v.artifact!=='string'||!/^[a-f0-9]{64}$(?![\s\S])/.test(v.artifact)||map.has(v.artifact))throw Error('invalid or duplicate artifact');
  map.set(v.artifact,v);
 }
 return map;
}
function cohort(ids,map) {
 dense(ids,16,'cohort');
 const set=new Set(ids);
 if(set.size!==ids.length||ids.some(id=>!map.has(id)))throw Error('unknown or duplicate cohort artifact');
 return set;
}
function distance(a,b) {
 return [...a].filter(x=>!b.has(x)).length+[...b].filter(x=>!a.has(x)).length;
}
// One stage means one activation or retirement of an artifact version.
// This does not certify per-replica availability, in-flight drains or actual execution.
export function verify_rollout_sequence(clients,servers,stages) {
 const left=catalog(clients),right=catalog(servers);
 dense(stages,64,'stages');
 let previous=null;
 const seen_left=new Set(),seen_right=new Set(),results=[];
 for(const [index,stage] of stages.entries()){
  if(!stage||typeof stage!=='object'||Array.isArray(stage)||Object.keys(stage).length!==2||!Object.hasOwn(stage,'clients')||!Object.hasOwn(stage,'servers'))throw Error('invalid stage');
  const c=cohort(stage.clients,left),s=cohort(stage.servers,right);
  if(previous&&distance(previous.c,c)+distance(previous.s,s)!==1)throw Error('transition must change exactly one artifact membership');
  previous={c,s};
  for(const id of c)seen_left.add(id);
  for(const id of s)seen_right.add(id);
  const result=verify_rollout([...c].map(id=>left.get(id)),[...s].map(id=>right.get(id)));
  results.push({index,...result});
 }
 if(seen_left.size!==left.size||seen_right.size!==right.size)throw Error('unused catalog artifact');
 return {compatible:results.every(r=>r.compatible),stages:results,deployment_authorized:false,evidence:'HOST_REFERENCE_ONLY'};
}
