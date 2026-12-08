'use strict';
const VERSION='M1.5l.74-prep',PIN='2a9b878a4d73b890d702462b13be849dd49be349d877de789e4c96993abb0b8d',PATH='/phone-staging/mobile-offline-cache-test/';
const URL_PAGE=new URL(PATH,self.location.origin).href,CACHE='pokegrading-test-only-r1-mobile-offline-m74-'+PIN;
const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
async function exact(r){if(!r)throw Error('Exact cached page missing');if(!r.ok||await hash(await r.clone().arrayBuffer())!==PIN)throw Error('Page integrity mismatch');return r}
async function read(){return exact(await (await caches.open(CACHE)).match(URL_PAGE))}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const r=await exact(await fetch(URL_PAGE,{cache:'reload',credentials:'omit',redirect:'error'}));
 await (await caches.open(CACHE)).put(URL_PAGE,r);
 await read();await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||e.request.url!==URL_PAGE||e.request.mode!=='navigate')return;
 e.respondWith(read().catch(e=>new Response('HOLD [offline page cache]: '+e.message,{status:503,headers:{'Content-Type':'text/plain'}})));
});
