import assert from 'node:assert/strict';
import {verify_rollout_sequence} from '../src/sequence.mjs';
const schema=(fields=[])=>({version:1,fields});
const field=(name,required)=>({name,type:'i64',required});
const v=(i,request,reader_policy='ignore')=>({artifact:i.toString(16).padStart(64,'0'),request,reply:schema(),reader_policy});
const old=schema([field('x',true)]),next=schema([field('x',true),field('tag',true)]),bridge=schema([field('x',true),field('tag',false)]);
const c=[v(1,old),v(2,next)],s=[v(3,old,'reject'),v(4,next),v(5,bridge)];
const stage=(cs,ss)=>({clients:cs.map(i=>c[i].artifact),servers:ss.map(i=>s[i].artifact)});
const safe=[stage([0],[0]),stage([0],[0,2]),stage([0],[2]),stage([0,1],[2]),stage([1],[2]),stage([1],[1,2]),stage([1],[1])];
let count=0;
const check=(ok,msg)=>{assert.ok(ok,msg);count++};
const result=verify_rollout_sequence(c,s,safe);
check(result.compatible&&!result.deployment_authorized,'bridge sequence');
check(result.stages.length===7,'every stage evaluated');
check(JSON.stringify(verify_rollout_sequence([...c].reverse(),[...s].reverse(),safe))===JSON.stringify(result),'catalog ordering');
const unsafe=[stage([0],[0]),stage([0],[0,1]),stage([0,1],[0,1]),stage([1],[0,1]),stage([1],[1])];
const bad=verify_rollout_sequence(c,s.slice(0,2),unsafe);
check(!bad.compatible&&bad.stages[0].compatible&&bad.stages.at(-1).compatible,'endpoint-only mutant');
check(bad.stages[1].failures.some(f=>f.direction==='request'),'intermediate failure reported');
for(const steps of [[safe[0],safe.at(-1)],[safe[0],safe[0]],[{clients:[],servers:safe[0].servers}],[{...safe[0],clients:['unknown']}],[{...safe[0],clients:[c[0].artifact,c[0].artifact]}],new Array(2),[safe[0]]]){assert.throws(()=>verify_rollout_sequence(c,s,steps));count++}
assert.throws(()=>verify_rollout_sequence([c[0],c[0]],s,safe));count++;
// Exhaustive transition shape check over the nine nonempty two-slot cohort states.
const neutral_c=[v(6,old),v(7,old)],neutral_s=[v(8,old),v(9,old)];
const pick=(xs,mask)=>xs.filter((_,i)=>mask&(1<<i));
const bitcount=x=>(x&1)+((x>>1)&1);
for(let a=1;a<4;a++)for(let b=1;b<4;b++)for(let d=1;d<4;d++)for(let e=1;e<4;e++){
 const state=(x,y)=>({clients:pick(neutral_c,x).map(v=>v.artifact),servers:pick(neutral_s,y).map(v=>v.artifact)});
 const should=bitcount(a^d)+bitcount(b^e)===1;
 let accepted=false;
 try{accepted=verify_rollout_sequence(pick(neutral_c,a|d),pick(neutral_s,b|e),[state(a,b),state(d,e)]).compatible}catch{}
 check(accepted===should,'transition oracle');
}
console.log('Sequence assertions passed:',count);
