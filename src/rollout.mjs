// Advisory reference: all potentially live pairs, never deployment authority.
import { compatibility } from '../../atto-protocol-registry/src/compatibility.mjs';
const limit = 16;
function versions(xs) {
  if (!Array.isArray(xs) || xs.length === 0 || xs.length > limit || Object.keys(xs).length !== xs.length) throw Error('invalid version cohort');
  const ids = new Set();
  for (let i=0;i<xs.length;i++) {
    if (!Object.hasOwn(xs,i)) throw Error('sparse cohort');
    const v=xs[i];
    if (!v || typeof v!=='object' || Array.isArray(v) || Object.keys(v).length!==4 || !['artifact','request','reply','reader_policy'].every(k=>Object.hasOwn(v,k))) throw Error('invalid version');
    if (typeof v.artifact!=='string' || !/^[a-f0-9]{64}$(?![\s\S])/.test(v.artifact) || ids.has(v.artifact)) throw Error('invalid or duplicate artifact');
    if (!['ignore','reject'].includes(v.reader_policy)) throw Error('invalid reader policy');
    ids.add(v.artifact);
  }
  return [...xs].sort((a,b)=>a.artifact<b.artifact?-1:a.artifact>b.artifact?1:0);
}
export function verify_rollout(clients,servers) {
  const left=versions(clients),right=versions(servers), failures=[];
  for (const c of left) for (const s of right) {
    const request=compatibility(c.request,s.request,s.reader_policy);
    const reply=compatibility(s.reply,c.reply,c.reader_policy);
    for(const [direction,result] of [['request',request],['reply',reply]]) {
      if (!result.compatible) failures.push({client:c.artifact,server:s.artifact,direction,reasons:result.reasons});
    }
  }
  return {compatible:failures.length===0,pairs:left.length*right.length,failures,deployment_authorized:false,evidence:'HOST_REFERENCE_ONLY'};
}
