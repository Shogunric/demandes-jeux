/* Demandes de jeux : fonctionne hors ligne. Ce fichier ne voit jamais votre clé GitHub ni vos données. */
const CACHE='demandes-jeux-1.5.1';
const FILES=['./','./index.html','./app.js','./vendor/qrcode.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/maskable-512.png','./icons/apple-touch-icon.png','./base.css','./ui.js','./fonts/dm-sans-latin-400-normal.woff2','./fonts/dm-sans-latin-500-normal.woff2','./fonts/dm-sans-latin-700-normal.woff2','./fonts/jetbrains-mono-latin-500-normal.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('demandes-jeux-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==self.location.origin)return;
  e.respondWith(caches.open(CACHE).then(async c=>{
    const hit=await c.match(r,{ignoreSearch:true});
    const net=fetch(r).then(res=>{if(res&&res.ok)c.put(r,res.clone());return res}).catch(()=>hit);
    return hit||net;
  }));
});
