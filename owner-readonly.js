/* M1.5j.1: isolated verified report view and collector proposal session. No provider write API. */
'use strict';
(function(g){
 async function open(base,correction,expectedSha256,readBase,assertCurrent=async()=>{},guardSession=()=>{}){
  await assertCurrent();const r=await PGOwnerR4.prepare(base,correction,expectedSha256),p=r.project;
  await assertCurrent();const refs=new Map(PG.payloads(p).map(a=>[a.sha256,a]));
  let closed=false;
  function guard(){if(closed)throw Error('Correction preview closed');guardSession();}
  async function current(){guard();await assertCurrent();guard();}
  function close(){closed=true;r.blobs.clear();}
  async function checked(h){guard();const a=refs.get(h);if(!a)throw Error('Source not in preview');const b=r.blobs.get(h)||await readBase(h);if(!(b instanceof Blob)||b.size!==a.bytes||await PG.sha(b)!==h)throw Error('Preview evidence missing or changed: '+a.name);guard();return {asset:{...a},blob:b};}
  async function read(h){await current();const result=await checked(h);await current();return result;}
  async function verify(progress=()=>{}){await current();let n=0;for(const h of refs.keys()){await checked(h);progress(++n,refs.size);}await current();return {verified:n,total:refs.size,reportRevision:p.exchange.ownerReport.revision,projectSha256:await PGRemote.digest(p),scope:'local read-only successor preview; no publication or physical defect confirmation'};}
  // A review session can cite only evidence retrieved through this exact preview.
  // It creates the existing proposal format; no owner adjudication or storage.
  async function review(id){
   await current();const context=await PGPhoneReview.context(p,id);await current();
   const retrieved=new Set();let ended=false;
   function live(){guard();if(ended)throw Error('Review session closed');}
   async function retrieve(h){live();if(!context.sources.some(s=>s.sha256===h))throw Error('Source not cited by this observation');const item=await read(h);live();retrieved.add(h);return item;}
   async function propose(input,identity){
    live();await current();live();
    const inspected=input.inspected;
    if(!Array.isArray(inspected)||!inspected.length||inspected.some(h=>!retrieved.has(h)))throw Error('Retrieve each cited original in this review session first');
    const packet=await PGPhoneReview.create(p,id,input,identity);await PGPhoneReview.validate(p,packet);await current();live();return packet;
   }
   return Object.freeze({context:()=>{live();return structuredClone(context)},retrieved:()=>{live();return [...retrieved]},retrieve,propose,close:()=>{ended=true;retrieved.clear();}});
  }
  return Object.freeze({project:()=>{guard();return structuredClone(p)},read,verify,review,close});
 }
 g.PGOwnerReadOnly={open};
})(globalThis);
