import assert from 'node:assert/strict';
import {test} from 'node:test';
import {verify_rollout} from '../src/rollout.mjs';
const schema=(type,required)=>({version:1,fields:type?[{name:'x',type,required}]:[]});
const versions=[schema(null,false),schema('i64',false),schema('i64',true),schema('bool',false),schema('bool',true)];
const v=(i,request,reply,reader_policy='ignore')=>({artifact:i.toString(16).padStart(64,'0'),request,reply,reader_policy});
function messages(w) {
  const f=w.fields[0];
  if(!f)return [{}];
  return [...(f.required?[]:[{}]),{x:f.type}];
}
function accepts(r,m,policy) {
  const f=r.fields[0];
  if(!f)return policy==='ignore'||!Object.hasOwn(m,'x');
  if(!Object.hasOwn(m,'x'))return !f.required;
  return f.type===m.x;
}
test('all directional record pairs and both reader policies',()=>{
  let count=0;
  for(const cw of versions)for(const sr of versions)for(const sw of versions)for(const cr of versions)for(const cp of ['ignore','reject'])for(const sp of ['ignore','reject']){
    const got=verify_rollout([v(1,cw,cr,cp)],[v(2,sr,sw,sp)]);
    const expected=messages(cw).every(m=>accepts(sr,m,sp))&&messages(sw).every(m=>accepts(cr,m,cp));
    assert.equal(got.compatible,expected);assert.equal(got.pairs,1);assert.equal(got.deployment_authorized,false);count++;
  }
  assert.equal(count,2500);console.log('DIRECTIONAL_CASES',count);
});
test('endpoints alone miss incompatible intermediate versions',()=>{
  const a=schema('i64',true),b=schema('bool',true);
  const c=[v(1,a,a),v(2,b,b)],s=[v(3,a,a),v(4,b,b)];
  assert.equal(verify_rollout([c[0]],[s[0]]).compatible,true);
  assert.equal(verify_rollout([c[1]],[s[1]]).compatible,true);
  const result=verify_rollout(c,s);assert.equal(result.compatible,false);assert.equal(result.pairs,4);assert.equal(result.failures.length,4);
  assert.deepEqual(verify_rollout([...c].reverse(),[...s].reverse()),result);
});
test('reject incomplete or malformed cohorts',()=>{
  const a=schema('i64',true),good=v(1,a,a);
  for(const bad of [[],Array(2),[good,good],[{...good,artifact:'abc'}],[{...good,reader_policy:'unknown'}],[{...good,request:{version:2,fields:[]}}],Array.from({length:17},(_,i)=>v(i,a,a))])assert.throws(()=>verify_rollout(bad,[v(20,a,a)]));
});
