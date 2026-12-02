/* Opt-in local-only checkpoint slot. Not encrypted; browser can evict it. */
'use strict';
(function(g){
 const LIMIT=64*1024*1024, DB='pokegrading-r4-child-device-v1', STORE='drafts';
 const need=(v,m)=>{if(!v)throw Error(m)};
 const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const generation=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
 const wellFormed=r=>!!r&&r.blob instanceof Blob&&r.blob.size<=LIMIT&&hex(r.sha256)&&generation(r.generation);
 const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 function create(dbName=DB){
  // Only the acceptance page uses a separate synthetic-only database.
  need(dbName===DB||dbName===DB+'-test-only','Unknown storage namespace');
  async function scope(account,project){need(typeof account==='string'&&account.length>0,'Confirmed account required');return PG.sha(new Blob([PG.canonical({purpose:dbName,account,project:await PGRemote.digest(project)})]));}
  function open(){return new Promise((resolve,reject)=>{let r;try{r=indexedDB.open(dbName,1)}catch(e){reject(e);return;}r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Local draft storage blocked'));});}
  async function transaction(mode,fn){const db=await open();try{return await new Promise((resolve,reject)=>{let result,reason;const tx=db.transaction(STORE,mode),s=tx.objectStore(STORE);tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(reason||tx.error||Error('Local draft transaction aborted'));tx.onerror=()=>{};const fail=e=>{reason=e;tx.abort()};fn(s,x=>result=x,fail);});}finally{db.close();}}
  function get(key){return transaction('readonly',(s,done)=>{const r=s.get(key);r.onsuccess=()=>done(r.result);});}
  async function load(key){const r=await get(key);if(r===undefined)return null;need(wellFormed(r)&&r.sha256===await PG.sha(r.blob),'Stored draft corrupted; portable checkpoint required');return r;}
  async function inspect(key){const r=await get(key);if(r===undefined)return {status:'missing'};if(!wellFormed(r))return {status:'corrupt',malformed:true};const status=r.sha256===await PG.sha(r.blob)?'valid':'corrupt';return {status,malformed:false,generation:r.generation,sha256:r.sha256,bytes:r.blob.size};}
  async function save(key,checkpoint,expected){need(expected===null||expected&&generation(expected.generation)&&hex(expected.sha256),'Expected exact local save generation and digest');const {blob,sha256}=checkpoint;need(blob instanceof Blob&&blob.size<=LIMIT,'Local recovery limit 64 MiB; save a portable checkpoint instead');need(await PG.sha(blob)===sha256,'Checkpoint digest mismatch');const record={blob,sha256,generation:token()};await transaction('readwrite',(s,done,fail)=>{const r=s.get(key);r.onsuccess=()=>{const old=r.result;if(old!==undefined&&!wellFormed(old)){fail(Error('Stored draft corrupted; inspect and remove it first'));return;}if(!(expected===null?old===undefined:wellFormed(old)&&expected&&old.generation===expected.generation&&old.sha256===expected.sha256)){fail(Error('Local draft changed or already exists; resume or remove it before saving'));return;}s.put(record,key);done(true);};});const result=await load(key);need(result?.sha256===sha256&&result?.generation===record.generation,'Local checkpoint readback failed or changed');return result;}
  async function remove(key,ticket){need(ticket&&['valid','corrupt'].includes(ticket.status),'Inspect saved draft before removing');return transaction('readwrite',(s,done,fail)=>{const r=s.get(key);r.onsuccess=()=>{const old=r.result;const match=old!==undefined&&(ticket.malformed===true?ticket.status==='corrupt'&&!wellFormed(old):wellFormed(old)&&old.generation===ticket.generation&&old.sha256===ticket.sha256&&old.blob.size===ticket.bytes);if(!match){fail(Error('Local draft changed; inspect again before removing'));return;}s.delete(key);done(true);};});}
  return Object.freeze({scope,load,save,inspect,remove,LIMIT});
 }
 g.PGOwnerDeviceDraft=create();g.PGOwnerDeviceDraftTest=()=>create(DB+'-test-only');
})(globalThis);
