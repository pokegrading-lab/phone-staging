/* Research only: transactional provider contract; not loaded by application. */
'use strict';
(function(g){
const need=(x,m)=>{if(!x)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),gen=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x),eq=(a,b)=>PG.canonical(a)===PG.canonical(b),digest=x=>PG.sha(new Blob([PG.canonical(x)])),ticket=r=>({generation:r.generation,sha256:r.sha256});
// Only exact, bounded JSON heads are eligible for a destructive repair ticket.
// Unsupported structured-clone values and orphan-only slots fail closed.
function headSnapshot(r){
 let nodes=0;function check(x,depth=0){need(++nodes<=20000&&depth<=40,'Unsupported corrupt head');if(x===null||typeof x==='boolean'||typeof x==='string'||typeof x==='number'&&Number.isFinite(x))return;need(x&&typeof x==='object'&&(Array.isArray(x)||Object.getPrototypeOf(x)===Object.prototype),'Unsupported corrupt head');for(const v of Object.values(x))check(v,depth+1);}
 check(r);const raw=PG.canonical(r);need(typeof raw==='string'&&raw.length<=1024*1024,'Unsupported corrupt head');return raw;
}
function create(provider){
 async function scope(account,p){need(typeof account==='string'&&account.length>0,'Confirmed account required');await PG.verifyExchange(p);return digest({purpose:'per-original-research-v1',account,parent:await digest(p)});}
 async function validateSnapshot(p,s){if(!s)return null;const {record,blobs}=s;need(!s.overflow,'Too many original records');need(record&&gen(record.generation)&&hex(record.sha256)&&record.sha256===await digest(record.manifest),'Corrupt manifest');need(blobs instanceof Map&&blobs.size===record.manifest?.assets?.length,'Unexpected or missing original records');await PGRecapture.validate(p,record.manifest,h=>blobs.get(h),{allowEmpty:true});return {draft:{manifest:record.manifest,blobs},ticket:ticket(record)};}
 async function load(account,p){return validateSnapshot(p,await provider.read(await scope(account,p)));}
 async function inspect(account,p){const key=await scope(account,p),s=await provider.read(key);if(!s)return {status:'missing'};try{const v=await validateSnapshot(p,s);return {status:'valid',ticket:v.ticket};}catch(e){if(s.record===undefined)return {status:'corrupt',repairable:false,reason:'Orphan-only slot; manual research required'};try{return {status:'corrupt',repairable:true,reason:String(e.message),ticket:{scope:key,head:headSnapshot(s.record)}}}catch{return {status:'corrupt',repairable:false,reason:'Unsupported corrupt head; manual research required'}}}}
 async function purgeCorrupt(account,p,confirmation){const key=await scope(account,p);need(confirmation?.scope===key&&typeof confirmation.head==='string','Exact scoped corruption confirmation required');const now=await inspect(account,p);need(now.status==='corrupt'&&now.repairable&&eq(now.ticket,confirmation),'Corrupt slot changed; inspect again');await provider.purge(key,confirmation.head);}
 async function save(account,p,draft,expected){const key=await scope(account,p);need(expected===null||expected&&gen(expected.generation)&&hex(expected.sha256),'Exact generation required');const old=await load(account,p);need(expected===null?old===null:old&&eq(old.ticket,expected),'Stale save generation');const m=structuredClone(draft.manifest),blobs=new Map(draft.blobs);await PGRecapture.validate(p,m,h=>blobs.get(h),{allowEmpty:true});need(blobs.size===m.assets.length,'Unexpected original records');if(old)await PGChildCheckpoint.reconcile(p,old.draft,{manifest:m,blobs});const additions=new Map([...blobs].filter(([h])=>!old?.draft.blobs.has(h)));const record={manifest:m,sha256:await digest(m),generation:crypto.randomUUID().replaceAll('-','')};await provider.commit(key,expected,record,additions);const result=await load(account,p);need(result&&eq(result.ticket,ticket(record)),'Save readback failed or changed');return result;}
 async function remove(account,p,expected){const key=await scope(account,p),old=await load(account,p);need(old&&expected&&eq(old.ticket,expected),'Stale removal generation');await provider.remove(key,expected);}
 return Object.freeze({scope,load,save,remove,inspect,purgeCorrupt});
}
// Separate database; atomic transaction across heads and originals. Native testing pending.
function indexedProvider(){
 function open(){return new Promise((ok,fail)=>{let blocked=false;const r=indexedDB.open('pokegrading-per-original-research-v1-test-only',1);r.onupgradeneeded=()=>{r.result.createObjectStore('heads');r.result.createObjectStore('originals')};r.onsuccess=()=>{if(blocked)r.result.close();else ok(r.result)};r.onerror=()=>fail(r.error);r.onblocked=()=>{blocked=true;fail(Error('Storage blocked'))}})}
 async function tx(mode,fn){const db=await open();try{return await new Promise((ok,reject)=>{const t=db.transaction(['heads','originals'],mode);let result,reason;t.oncomplete=()=>ok(result);t.onabort=()=>reject(reason||t.error||Error('Transaction aborted'));const fail=e=>{reason=e;try{t.abort()}catch{reject(e)}};try{fn(t.objectStore('heads'),t.objectStore('originals'),x=>{result=x},fail)}catch(e){fail(e)}})}finally{db.close()}}
 // All adapter-written media keys are [scope, string digest]. No global sweep.
 const range=key=>IDBKeyRange.bound([key,''],[key,[]],false,true);
 function read(key){return tx('readonly',(heads,media,done,fail)=>{const a=heads.get(key);a.onsuccess=()=>{try{const record=a.result,blobs=new Map(),c=media.openCursor(range(key));c.onsuccess=()=>{try{const cur=c.result;if(!cur){done(record===undefined&&!blobs.size?null:{record,blobs});return;}if(blobs.size>=16){done({record,blobs,overflow:true});return;}need(Array.isArray(cur.key)&&cur.key.length===2&&cur.key[0]===key,'Unexpected scoped key');blobs.set(cur.key[1],cur.value);cur.continue();}catch(e){fail(e)}}}catch(e){fail(e)}}})}
 function change(key,expected,record,additions,repairHead){return tx('readwrite',(heads,media,done,fail)=>{const r=heads.get(key);r.onsuccess=()=>{try{const old=r.result;if(repairHead!==undefined){need(old!==undefined&&headSnapshot(old)===repairHead,'Corrupt slot changed; inspect again');}else{need(expected===null?old===undefined:old&&eq(ticket(old),expected),'Stale transaction generation');}if(record){for(const [h,b] of additions)media.add(b,[key,h]);heads.put(record,key)}else{media.delete(range(key));heads.delete(key)}done(true)}catch(e){fail(e)}}})}

 return {read,commit:(k,e,r,a)=>change(k,e,r,a),remove:(k,e)=>change(k,e,null,new Map()),purge:(k,head)=>change(k,null,null,new Map(),head)};
}
g.PGPerOriginalResearch=Object.freeze({create,indexedProvider});
})(globalThis);
