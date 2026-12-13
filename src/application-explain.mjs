import {plan_application} from './application-plan.mjs';

// Explain only after the planner validates the input. Diagnostics describe
// the initial/desired states, not an inferred minimal unsatisfiable core.
export function plan_application_explained(input,budget=4096) {
 const result=plan_application(input,budget);
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const catalogs=new Map(input.components.map(c=>[c.id,c.artifacts]));
 const seams=[...input.seams].sort((a,b)=>cmp(a.from,b.from)||cmp(a.to,b.to));
 const active=stage=>new Map(stage.map(c=>[c.id,new Set(c.artifacts)]));
 const violations=state=>{
  const issues=[];
  for(const [id,artifacts] of state)if(!artifacts.size)issues.push({kind:'empty_cohort',component:id});
  for(const s of seams){
   const a=catalogs.get(s.from),b=catalogs.get(s.to);
   for(let i=0;i<a.length;i++)if(state.get(s.from).has(a[i]))
    for(let j=0;j<b.length;j++)if(state.get(s.to).has(b[j])&&!s.pairs[i][j])
     issues.push({kind:'incompatible_pair',from:s.from,to:s.to,client:a[i],server:b[j]});
  }
  return issues;
 };
 const start=active(input.start),goal=active(input.goal);
 const initial_violations=violations(start),desired_violations=violations(goal);
 const initial_moves=[];
 if(!initial_violations.length)for(const [id,artifacts] of catalogs)for(const artifact of artifacts){
  const cohort=start.get(id),retire=cohort.has(artifact);
  if(retire)cohort.delete(artifact);else cohort.add(artifact);
  const reasons=violations(start);
  if(retire)cohort.add(artifact);else cohort.delete(artifact);
  initial_moves.push({component:id,artifact,operation:retire?'retire':'activate',allowed:reasons.length===0,reasons});
 }
 const operations=[];
 if(result.status==='FOUND')for(let i=1;i<result.stages.length;i++){
  const before=active(result.stages[i-1]),after=active(result.stages[i]);
  for(const [id,artifacts] of catalogs)for(const artifact of artifacts){
   if(before.get(id).has(artifact)!==after.get(id).has(artifact))
    operations.push({stage:i,component:id,artifact,operation:after.get(id).has(artifact)?'activate':'retire'});
  }
 }
 const reason=result.status==='INCOMPATIBLE_ENDPOINT'?'ENDPOINT_INCOMPATIBLE':
  result.status==='BUDGET_EXHAUSTED'?'SEARCH_INCONCLUSIVE':
  result.status==='NO_ROUTE'?(initial_moves.some(m=>m.allowed)?'GOAL_UNREACHABLE_IN_MODEL':'NO_SAFE_FIRST_MOVE'):
  'COMPATIBLE_ROUTE_IN_MODEL';
 return {...result,explanation:{reason,initial_violations,desired_violations,initial_moves,operations,scope:'FIXED_TOPOLOGY_MODEL_NOT_MINIMAL_CONFLICT_CORE'}};
}
