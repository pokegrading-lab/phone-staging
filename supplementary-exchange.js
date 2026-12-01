/* M1.5d.3: private file-based staging exchange. No native owner import or adjudication. */
'use strict';
(function(g){
const need=(x,m)=>{if(!x)throw Error(m)}, eq=(a,b)=>PG.canonical(a)===PG.canonical(b), digest=x=>PG.sha(new Blob([PG.canonical(x)])), keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&eq(Object.keys(x).sort(),k.split(' ').sort()), hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const limits=Object.freeze({snapshots:16,proposals:32,proposal:65536,manifest:2*1024*1024,archive:260*1024*1024});
const FORMAT='pokegrading.phone-supplementary-exchange.proposed.v1';
async function validate(p,m,blobs,{readParent,inspect=PGVideoFinding.probe}={}){
 await PG.verifyExchange(p);
 need(keys(m,'format base snapshots proposals state ownerDecision adequacy gradeEffect confirmedForScoring')&&m.format===FORMAT&&m.state==='staged-not-owner-accepted'&&m.ownerDecision===null&&m.adequacy===null&&m.gradeEffect===null&&m.confirmedForScoring===false,'Unsupported exchange or authority');
 need(blobs instanceof Map&&Array.isArray(m.snapshots)&&m.snapshots.length>0&&m.snapshots.length<=limits.snapshots&&Array.isArray(m.proposals)&&m.proposals.length<=limits.proposals,'Exchange count limit');
 let previous=null;const byHash=new Map(), used=new Set(), eventIds=new Set(), children=[];
 for(const s of m.snapshots){
  need(keys(s,'manifest manifestSha256')&&hash(s.manifestSha256)&&s.manifestSha256===await digest(s.manifest)&&!byHash.has(s.manifestSha256),'Invalid or duplicate snapshot digest');
  const d={manifest:s.manifest,blobs:new Map()};for(const a of s.manifest?.assets||[]){d.blobs.set(a.sha256,blobs.get(a.sha256));used.add(a.sha256);}
  await PGRecapture.validate(p,d.manifest,h=>d.blobs.get(h));
  need(eq(m.base,d.manifest.requestPacket.request.base),'Wrong parent base');
  if(previous)need(await PGRecapture.successor(p,previous,d)==='append-only','Snapshots must form a strictly advancing append-only history');
  previous=d;byHash.set(s.manifestSha256,d);children.push(d);
 }
 // The owner must have the exact parent reference; it is not duplicated into the child exchange.
 const ref=previous.manifest.requestPacket.request.source;
 need(typeof readParent==='function','Exact parent reference reader required');const original=await readParent(ref.sha256);
 need(original instanceof Blob&&original.size===ref.bytes&&await PG.sha(original)===ref.sha256,'Parent reference missing or altered');
 for(const row of m.proposals){
  need(keys(row,'eventId rawSha256 bytes proposalSha256 snapshotSha256')&&hash(row.rawSha256)&&hash(row.proposalSha256)&&hash(row.snapshotSha256)&&Number.isSafeInteger(row.bytes)&&row.bytes>0&&row.bytes<=limits.proposal&&!eventIds.has(row.eventId),'Invalid or duplicate proposal record');
  const raw=blobs.get(row.rawSha256);need(raw instanceof Blob&&raw.size===row.bytes&&await PG.sha(raw)===row.rawSha256&&!used.has(row.rawSha256),'Missing, altered or duplicate proposal bytes');
  const q=JSON.parse(await raw.text()),v=q?.proposal;need(v?.eventId===row.eventId&&q.proposalSha256===row.proposalSha256&&v.source?.scope==='child'&&v.source.childBinding?.manifestSha256===row.snapshotSha256,'Proposal does not bind the named child snapshot');
  const child=byHash.get(row.snapshotSha256);need(child,'Exact historical child snapshot required');
  const h=await PGVideoFinding.prepare(p,{scope:'child',assetId:v.source.assetId,child});await PGVideoFinding.validate(p,h,q,{inspect});
  used.add(row.rawSha256);eventIds.add(row.eventId);
 }
 need(blobs.size===used.size&&[...used].every(h=>blobs.has(h)),'Unexpected payload');
 return {children,latest:previous};
}
async function assemble(p,childZips,proposalFiles,options){
 need(Array.isArray(childZips)&&childZips.length>0&&childZips.length<=limits.snapshots&&Array.isArray(proposalFiles)&&proposalFiles.length<=limits.proposals,'Exchange count limit');
 const snapshots=[],blobs=new Map(),proposals=[],eventIds=new Map();
 for(const z of childZips){const d=await PGRecapture.restore(p,z),manifestSha256=await digest(d.manifest);if(!snapshots.some(s=>s.manifestSha256===manifestSha256))snapshots.push({manifest:d.manifest,manifestSha256});for(const [h,b] of d.blobs)blobs.set(h,b);}
 snapshots.sort((a,b)=>a.manifest.revision-b.manifest.revision);
 for(const raw of proposalFiles){need(raw instanceof Blob&&raw.size>0&&raw.size<=limits.proposal,'Proposal file limit');const q=JSON.parse(await raw.text()),v=q?.proposal;need(v?.source?.scope==='child','Only child video proposals supported');const h=await PG.sha(raw);if(eventIds.has(v.eventId)){need(eventIds.get(v.eventId)===h,'Same event ID with different exact bytes');continue;}eventIds.set(v.eventId,h);need(!blobs.has(h),'Proposal payload collision');blobs.set(h,raw);proposals.push({eventId:v.eventId,rawSha256:h,bytes:raw.size,proposalSha256:q.proposalSha256,snapshotSha256:v.source.childBinding?.manifestSha256});}
 const manifest={format:FORMAT,base:structuredClone(snapshots[0].manifest.requestPacket.request.base),snapshots,proposals,state:'staged-not-owner-accepted',ownerDecision:null,adequacy:null,gradeEffect:null,confirmedForScoring:false};
 const manifestSha256=await digest(manifest);await validate(p,manifest,blobs,options);return {manifest,manifestSha256,blobs};
}
async function exportBundle(p,d,options){need(d.manifestSha256===await digest(d.manifest),'Changed exchange digest');await validate(p,d.manifest,d.blobs,options);const b=new Blob([JSON.stringify({manifest:d.manifest,manifestSha256:d.manifestSha256})]);need(b.size<=limits.manifest,'Exchange manifest limit');const z=await PG.pack([['manifest.json',b],...[...d.blobs].sort(([a],[b])=>a.localeCompare(b)).map(([h,b])=>['media/'+h,b])]);need(z.size<=limits.archive,'Exchange archive limit');return z;}
async function restore(p,z,options){need(z instanceof Blob&&z.size<=limits.archive,'Exchange archive limit');const e=await PG.unpack(z),b=e.get('manifest.json');need(b&&b.size<=limits.manifest,'Missing or oversized exchange manifest');const w=JSON.parse(await b.text());need(keys(w,'manifest manifestSha256')&&hash(w.manifestSha256)&&w.manifestSha256===await digest(w.manifest),'Exchange digest mismatch');e.delete('manifest.json');const blobs=new Map([...e].map(([k,v])=>[k.slice(6),v]));await validate(p,w.manifest,blobs,options);return {...w,blobs};}
async function successor(p,old,next,options){for(const d of [old,next]){need(d.manifestSha256===await digest(d.manifest),'Changed exchange digest');await validate(p,d.manifest,d.blobs,options);}const a=old.manifest,b=next.manifest;need(eq(a.base,b.base)&&a.snapshots.every((s,i)=>eq(s,b.snapshots[i]))&&a.proposals.every((s,i)=>eq(s,b.proposals[i])),'Stale, rewritten or conflicting exchange history');return eq(a,b)?'duplicate':'append-only';}
async function stagingReceipt(p,d,options){need(d.manifestSha256===await digest(d.manifest),'Changed exchange digest');const {latest}=await validate(p,d.manifest,d.blobs,options);const receipt={format:'pokegrading.phone-supplementary-staging-receipt.proposed.v1',exchangeSha256:d.manifestSha256,base:structuredClone(d.manifest.base),childSessionId:latest.manifest.childSession.sessionId,latestSnapshotSha256:d.manifest.snapshots.at(-1).manifestSha256,proposalEventIds:d.manifest.proposals.map(x=>x.eventId),disposition:'validated-for-staging-only',ownerDecision:null,adequacy:null,outputReportRevision:null,gradeEffect:null};return {receipt,receiptSha256:await digest(receipt)};}
async function verifyStagingReceipt(p,d,packet,options){need(eq(packet,await stagingReceipt(p,d,options)),'Invalid staging receipt; no owner acceptance');return true;}
g.PGSupplementaryExchange=Object.freeze({limits,assemble,validate,exportBundle,restore,successor,stagingReceipt,verifyStagingReceipt});
})(globalThis);
