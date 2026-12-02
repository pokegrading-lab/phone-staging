/* Read-only private correction: exact package digest supplied independently by operator.
   No specimen-specific pins, no owner authority or publication API. */
'use strict';
(function(g){
const FORMAT='pokegrading.private-owner-correction.v1', hex=/^[0-9a-f]{64}$/;
const fail=(ok,msg)=>{if(!ok)throw Error(msg)};
const same=(a,b)=>PG.canonical(a)===PG.canonical(b);
async function prepare(current,blob,expectedSha256){
 fail(typeof expectedSha256==='string'&&hex.test(expectedSha256),'Enter the trusted private correction SHA-256');
 fail(blob instanceof Blob&&blob.size<=512*1024,'Invalid correction size');
 fail(await PG.sha(blob)===expectedSha256,'Private correction digest mismatch');
 await PG.verifyExchange(current);const base=await PGRemote.digest(current);
 const members=await PG.unpack(blob),m=JSON.parse(await members.get('manifest.json')?.text()||'null');
 fail(m&&Object.keys(m).sort().join(',')==='baseProjectSha256,format,nextProject,nextProjectSha256'&&m.format===FORMAT&&hex.test(m.baseProjectSha256)&&hex.test(m.nextProjectSha256),'Invalid correction manifest');
 fail(base===m.baseProjectSha256||base===m.nextProjectSha256,'Not the exact correction parent or successor');
 const next=m.nextProject;await PG.verifyExchange(next);fail(await PGRemote.digest(next)===m.nextProjectSha256,'Altered successor snapshot');
 fail(next.exchange?.ownerReport?.revision===4,'Expected supported R4 report');
 if(base!==m.nextProjectSha256){
  fail(current.exchange?.ownerReport?.revision===3&&next.revision===current.revision+1,'Expected R3 parent revision');
  const omit=(p,keys)=>Object.fromEntries(Object.entries(p).filter(([k])=>!keys.includes(k)));
  fail(same(omit(current,['revision','history','exchange']),omit(next,['revision','history','exchange'])),'Project identity or original evidence changed');
  fail(next.history.length===current.history.length+1&&same(current.history,next.history.slice(0,-1)),'Project history changed');
  const a=current.exchange,b=next.exchange;
  fail(same(omit(a,['attachments','ownerReport','reportHistory','associationCorrection']),omit(b,['attachments','ownerReport','reportHistory','associationCorrection'])),'Unrelated exchange data changed');
  fail(b.attachments.length===a.attachments.length+3&&same(a.attachments,b.attachments.slice(0,-3)),'Prior attachments changed');
  fail(same(b.reportHistory,[...(a.reportHistory||[]),a.ownerReport]),'Prior report history changed');
 }
 const refs=next.exchange.attachments.slice(-3);fail(refs.length===3&&members.size===4,'Expected exactly three new owner records');const blobs=new Map();for(const a of refs){const b=members.get('media/'+a.sha256);fail(b&&b.size===a.bytes&&await PG.sha(b)===a.sha256,'Missing or altered owner record');blobs.set(a.sha256,b);}
 return {project:next,blobs,duplicate:base===m.nextProjectSha256};
}
g.PGOwnerR4=Object.freeze({prepare});})(globalThis);
