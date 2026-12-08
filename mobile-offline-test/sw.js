'use strict';
const VERSION='M1.5l.72-prep',PIN='12ab2e18fbbbc02053f8980dbe3ff0267e118b8d250d3c87c3b1d825c9a908e4',PATH='/phone-staging/mobile-offline-test/';
const URL_PAGE=new URL(PATH,self.location.origin).href,CACHE='pokegrading-test-only-r1-mobile-offline-m72-'+PIN;
const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
async function exact(r){if(!r||!r.ok||await hash(await r.clone().arrayBuffer())!==PIN)throw Error('Page integrity mismatch');return r}
async function read(){return exact(await (await caches.open(CACHE)).match(URL_PAGE))}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const r=await exact(await fetch(URL_PAGE,{cache:'reload',credentials:'omit',redirect:'error'}));
 await (await caches.open(CACHE)).put(URL_PAGE,r);
 await read();await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||e.request.url!==URL_PAGE||e.request.mode!=='navigate')return;
 e.respondWith(read().catch(()=>new Response('HOLD: offline test page not verified',{status:503,headers:{'Content-Type':'text/plain'}})));
});
self.addEventListener('message',e=>{
 if(e.data?.type!=='PG_M72_CACHE_CHECK'||e.source?.url!==URL_PAGE||!e.ports?.[0])return;
 e.waitUntil((async()=>{try{await read();e.ports[0].postMessage({version:VERSION,valid:true,pageSha256:PIN,scope:PATH})}catch{e.ports[0].postMessage({version:VERSION,valid:false})}})());
});
