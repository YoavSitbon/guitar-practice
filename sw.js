const CACHE='guitar-practice-shell-v7';
const SHELL=['./','./index.html','./manifest.webmanifest?v=3','./icon-192.png','./icon-512.png','./metronome-worklet.js?v=1','./tempo-worker.js?v=2','./scale-major.svg','./scale-pentatonic.svg'];
const ENTRY=new URL('index.html',self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 // Do not activate a new shell until its main page has been fetched successfully.
 const response=await fetch(ENTRY,{cache:'no-store'});
 if(!response.ok)throw Error('App update unavailable');
 await cache.put(ENTRY,response.clone());
 await cache.put(new URL('./',self.registration.scope).href,response.clone());
 await Promise.allSettled(SHELL.slice(2).map(path=>cache.add(new Request(path,{cache:'reload'}))));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('guitar-practice-shell-')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin||!request.url.startsWith(self.registration.scope))return;
 const url=new URL(request.url),isEntry=request.mode==='navigate'||url.pathname===new URL(ENTRY).pathname||url.pathname===new URL('./',self.registration.scope).pathname;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  try{
   const response=await fetch(request,isEntry?{cache:'no-store'}:{cache:'no-cache'});
   if(response.ok){
    if(isEntry){await cache.put(ENTRY,response.clone());await cache.put(new URL('./',self.registration.scope).href,response.clone());}
    else await cache.put(request,response.clone());
    return response;
   }
   if(response.status<500)return response;
  }catch(e){}
  const saved=isEntry?await cache.match(ENTRY):await cache.match(request);
  return saved||new Response('Offline resource unavailable',{status:503});
 })());
});
