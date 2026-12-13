import {plan_cohorts} from './cohort-plan.mjs';
import {verify_rollout} from './rollout.mjs';
import {verify_rollout_sequence} from './sequence.mjs';

export function plan_rollout(clients,servers,start,goal,max_states=4096) {
 const catalog=xs=>{
  if(!Array.isArray(xs)||xs.length<1||xs.length>6||Object.keys(xs).length!==xs.length)throw Error('invalid catalog');
  const ids=new Set();
  for(let i=0;i<xs.length;i++){
   if(!Object.hasOwn(xs,i)||!xs[i]||typeof xs[i].artifact!=='string'||ids.has(xs[i].artifact))throw Error('invalid artifact');
   ids.add(xs[i].artifact);
  }
  return [...xs].sort((a,b)=>a.artifact<b.artifact?-1:a.artifact>b.artifact?1:0);
 };
 const c=catalog(clients),s=catalog(servers);
 // Single-pair verification uses the existing directional registry for both directions.
 const pairs=c.map(a=>s.map(b=>verify_rollout([a],[b]).compatible));
 const plan=plan_cohorts({clients:c.map(a=>a.artifact),servers:s.map(b=>b.artifact),pairs,start,goal},max_states);
 if(plan.status!=='FOUND')return plan;
 if(plan.stages.length>64)return {...plan,status:'SEQUENCE_LIMIT',stages:[]};
 const used_c=new Set(plan.stages.flatMap(x=>x.clients)),used_s=new Set(plan.stages.flatMap(x=>x.servers));
 const verified=verify_rollout_sequence(c.filter(x=>used_c.has(x.artifact)),s.filter(x=>used_s.has(x.artifact)),plan.stages);
 if(!verified.compatible||verified.deployment_authorized!==false)throw Error('inconsistent sequence verification');
 return plan;
}
