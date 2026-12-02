/* M1.5j.1: isolated verified report view and collector proposal session. No provider write API. */
'use strict';
(function(g){
 async function open(base,correction,expectedSha256,readBase,assertCurrent=async()=>{},guardSession=()=>{}){
  await assertCurrent();const r=await PGOwnerR4.prepare(base,correction,expectedSha256),p=r.project;
  await assertCurrent();const refs=new Map(PG.payloads(p).map(a=>[a.sha256,a]));
  let closed=false;const childClosers=new Set();
  function guard(){if(closed)throw Error('Correction preview closed');guardSession();}
  async function current(){guard();await assertCurrent();guard();}
  function close(){closed=true;for(const end of childClosers)end();childClosers.clear();r.blobs.clear();}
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
  // Local child session bound to the exact verified R4 view, never the active R3 journal.
  async function recapture(){
   await current();let draft=null,ended=false,busy=false,exported=null;
   function live(){guard();if(ended)throw Error('Supplementary session closed');}
   async function check(){live();await current();live();}
   async function operate(fn){live();if(busy)throw Error('Supplementary operation in progress');busy=true;try{await check();return await fn();}finally{busy=false;}}
   function requireDraft(){if(!draft)throw Error('Start or reopen supplementary session first');return draft;}
   // Do not update the held draft until all asynchronous freshness checks pass.
   async function start(input,meta){return operate(async()=>{if(draft)throw Error('Supplementary draft already open');const packet=await PGRecapture.request(p,input);await read(packet.request.source.sha256);const next=await PGRecapture.start(p,packet,meta);await check();draft=next;return structuredClone(draft.manifest);});}
   async function add(file,meta){return operate(async()=>{const next=await PGRecapture.add(p,requireDraft(),file,meta);await check();draft=next;exported=null;return structuredClone(draft.manifest);});}
   async function checkpoint(){return operate(async()=>{const result=await PGChildCheckpoint.exportFile(p,requireDraft());await check();exported={sha256:result.sha256,snapshotSha256:result.snapshotSha256};return result;});}
   async function reopen(file){return operate(async()=>{const result=await PGChildCheckpoint.readback(p,draft,file,exported);await read(result.draft.manifest.requestPacket.request.source.sha256);await check();draft=result.draft;if(result.disposition!=='duplicate')exported=null;return {manifest:structuredClone(draft.manifest),disposition:result.disposition,sha256:result.sha256,exactExportMatch:result.exactExportMatch};});}
   async function bundle(){return operate(async()=>{const b=await PGRecapture.exportBundle(p,requireDraft());await check();return b;});}
   function end(){ended=true;draft=null;exported=null;childClosers.delete(end);}
   childClosers.add(end);
   return Object.freeze({start,add,checkpoint,reopen,bundle,manifest:()=>{live();return structuredClone(requireDraft().manifest)},close:end});
  }
  return Object.freeze({project:()=>{guard();return structuredClone(p)},read,verify,review,recapture,close});
 }
 g.PGOwnerReadOnly={open};
})(globalThis);
