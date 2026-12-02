/* M1.5i.3: isolated verified report view. No provider write API. */
'use strict';
(function(g){
 async function open(base,correction,expectedSha256,readBase,assertCurrent=async()=>{},guardSession=()=>{}){
  await assertCurrent();const r=await PGOwnerR4.prepare(base,correction,expectedSha256),p=r.project;
  await assertCurrent();const refs=new Map(PG.payloads(p).map(a=>[a.sha256,a]));
  async function checked(h){guardSession();const a=refs.get(h);if(!a)throw Error('Source not in preview');const b=r.blobs.get(h)||await readBase(h);if(!(b instanceof Blob)||b.size!==a.bytes||await PG.sha(b)!==h)throw Error('Preview evidence missing or changed: '+a.name);guardSession();return {asset:{...a},blob:b};}
  async function read(h){await assertCurrent();const result=await checked(h);await assertCurrent();return result;}
  async function verify(progress=()=>{}){await assertCurrent();let n=0;for(const h of refs.keys()){await checked(h);progress(++n,refs.size);}await assertCurrent();return {verified:n,total:refs.size,reportRevision:p.exchange.ownerReport.revision,projectSha256:await PGRemote.digest(p),scope:'local read-only successor preview; no publication or physical defect confirmation'};}
  return Object.freeze({project:()=>{guardSession();return structuredClone(p)},read,verify});
 }
 g.PGOwnerReadOnly={open};
})(globalThis);
