/* Synthetic provider acceptance, not a card inspection or owner receiver. */
'use strict';
(function(g){
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
g.PG={canonical,sha};
const need=(v,m)=>{if(!v)throw Error(m)}, expectReject=async(fn,re)=>{try{await fn();return false}catch(e){return re.test(e.name+' '+e.message)}},eq=(a,b)=>canonical(a)===canonical(b),ticket=r=>({generation:r.generation,sha256:r.sha256});
const makeRecord=async manifest=>({manifest,sha256:await sha(new Blob([canonical(manifest)])),generation:crypto.randomUUID().replaceAll('-','')});
const SIZE=70598820,HASH='0165a414a791c64c8bc92e87fae344be49ae477d65de10f3083efc0a93f79dc9',marker='TEST-ONLY-l11-restart-v1';
function largeBlob(){const part=new Uint8Array(1048576);for(let i=0;i<part.length;i++)part[i]=i%251;const pieces=Array(Math.floor(SIZE/part.length)).fill(part);pieces.push(part.subarray(0,SIZE%part.length));return new Blob(pieces,{type:'application/octet-stream'});}
const markerManifest={purpose:'TEST ONLY synthetic restart',assets:[{sha256:HASH,bytes:SIZE}]};
async function verifyMarker(p){const s=await p.read(marker);need(s&&!s.overflow&&s.record&&eq(s.record.manifest,markerManifest)&&s.record.sha256===await sha(new Blob([canonical(markerManifest)]))&&/^[a-f0-9]{32}$/.test(s.record.generation)&&s.blobs.size===1,'Missing or altered synthetic restart manifest');const b=s.blobs.get(HASH);need(b instanceof Blob&&b.size===SIZE&&await sha(b)===HASH,'Synthetic restart bytes failed verification');return s;}
async function suite(p,ck){
 const k='TEST-ONLY-l11-'+crypto.randomUUID(),other=k+'-neighbor',overflow=k+'-overflow',race=k+'-race';const keys=[k,other,overflow,race];
 const b1=new Blob(['TEST ONLY original A']),b2=new Blob(['TEST ONLY original B']),b3=new Blob(['TEST ONLY original C']);const [h1,h2,h3]=await Promise.all([b1,b2,b3].map(sha));const r1=await makeRecord({assets:[h1]}),r2=await makeRecord({assets:[h1,h2]}),r3=await makeRecord({assets:[h1,h2,h3]});
 try{
  ck('Empty scoped slots',await p.read(k)===null&&await p.read(other)===null);
  await p.commit(k,null,r1,new Map([[h1,b1]]));let s=await p.read(k);ck('Native original and manifest readback',eq(s.record,r1)&&s.blobs.size===1&&await sha(s.blobs.get(h1))===h1);
  await p.commit(k,ticket(r1),r2,new Map([[h2,b2]]));s=await p.read(k);ck('Append preserves exact first original',eq(s.record,r2)&&s.blobs.size===2&&await sha(s.blobs.get(h1))===h1&&await sha(s.blobs.get(h2))===h2);
  const repeat=await makeRecord(r2.manifest);await p.commit(k,ticket(r2),repeat,new Map());ck('Same-byte save changes generation only',repeat.sha256===r2.sha256&&repeat.generation!==r2.generation&&(await p.read(k)).blobs.size===2);
  ck('Reject stale commit and stale removal',await expectReject(()=>p.commit(k,ticket(r2),r3,new Map([[h3,b3]])),/Stale/)&&await expectReject(()=>p.remove(k,ticket(r2)),/Stale/));
  // A new add is queued before a deliberately duplicate key; native IDB must roll back ALL writes including head.
  ck('Duplicate-key transaction abort reported',await expectReject(()=>p.commit(k,ticket(repeat),r3,new Map([[h3,b3],[h1,b1]])),/ConstraintError|constraint|already exists/i));
  s=await p.read(k);ck('Native rollback preserved old head and both originals',eq(s.record,repeat)&&s.blobs.size===2&&!s.blobs.has(h3)&&await sha(s.blobs.get(h1))===h1&&await sha(s.blobs.get(h2))===h2);
  await p.commit(other,null,r1,new Map([[h1,b1]]));ck('Neighboring scope isolated',eq((await p.read(other)).record,r1)&&(await p.read(k)).blobs.size===2);
  const a=await makeRecord({test:'race A'}),b=await makeRecord({test:'race B'});const rs=await Promise.allSettled([p.commit(race,null,a,new Map()),p.commit(race,null,b,new Map())]);ck('Concurrent writers: exactly one winner',rs.filter(x=>x.status==='fulfilled').length===1&&rs.filter(x=>x.status==='rejected'&&/Stale/.test(x.reason.message)).length===1);
  const many=new Map();for(let i=0;i<17;i++){const blob=new Blob(['TEST ONLY overflow '+i]);many.set(await sha(blob),blob)}const malformed=await makeRecord({broken:true});await p.commit(overflow,null,malformed,many);s=await p.read(overflow);ck('Bounded scoped scan detects overflow',s.overflow===true&&s.blobs.size===16);
  const replacement=await makeRecord({broken:'replacement'});await p.commit(overflow,ticket(malformed),replacement,new Map());ck('Stale corrupt-head purge rejected',await expectReject(()=>p.purge(overflow,canonical(malformed)),/changed/));await p.purge(overflow,canonical(replacement));ck('Scoped purge removes all overflow records',await p.read(overflow)===null&&eq((await p.read(other)).record,r1));
  await p.remove(k,ticket(repeat));ck('Normal scoped removal preserves neighboring slot',await p.read(k)===null&&eq((await p.read(other)).record,r1));
  let saved=await p.read(marker);if(!saved){const blob=largeBlob();need(await sha(blob)===HASH,'Synthetic fixture generator mismatch');await p.commit(marker,null,await makeRecord(markerManifest),new Map([[HASH,blob]]));}await verifyMarker(p);ck('70,598,820 synthetic bytes stored and hash-verified',true);
 }finally{for(const key of keys){const s=await p.read(key);if(s?.record)await p.purge(key,canonical(s.record));}}
}
g.PGPerOriginalNativeTest={suite,verifyMarker,marker,canonical};
if(typeof document==='undefined')return;
const $=id=>document.getElementById(id),out=$('result'),buttons=[...document.querySelectorAll('button')];const run=fn=>async()=>{buttons.forEach(b=>b.disabled=true);out.textContent='';try{need(isSecureContext&&typeof indexedDB!=='undefined'&&crypto.subtle,'Secure native browser storage required');await fn(PGPerOriginalResearch.indexedProvider());}catch(e){out.textContent+='\nBLOCKED / FAIL: '+e.name+': '+e.message;}finally{buttons.forEach(b=>b.disabled=false)}};
$('run').onclick=run(async p=>{let n=0;await suite(p,(s,v)=>{need(v,s);out.textContent+=`PASS ${++n}: ${s}\n`;});out.textContent+=`\n${n}/14 native checks passed. Close and reopen this tab, then run step 2.`});
$('reopen').onclick=run(async p=>{await verifyMarker(p);out.textContent='PASS: large synthetic original (70,598,820 bytes) and manifest recovered byte-exactly.\nIf you closed and reopened the tab, the restart test is complete.'});
$('clear').onclick=run(async p=>{const s=await p.read(marker);if(s){need(s.record,'Unsupported synthetic marker corruption; no removal performed');await p.purge(marker,canonical(s.record));}need(await p.read(marker)===null,'Marker still present');out.textContent='PASS: synthetic marker removed. No private evidence touched.'});
})(globalThis);
