const CACHE='canela-static-v7';
const assets=['/offline.html','/offline-retry.js','/station.js','/style.css','/icon.svg','/manifest.webmanifest','/icons/icon-192.png','/icons/icon-512.png','/icons/icon-180.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('canela-static-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url);
 if(event.request.method!=='GET'||u.origin!==location.origin)return;
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).then(r=>r.status>=500?caches.match('/offline.html').then(fallback=>fallback||r):r).catch(()=>caches.match('/offline.html')));return;}
 if(assets.includes(u.pathname))event.respondWith(fetch(event.request).catch(()=>caches.match(u.pathname)));
});
const pushTitles={movimiento_detectado:'Movimiento detectado',sonido_detectado:'Sonido fuerte detectado',camara_disponible:'Cámara conectada',camara_desconectada:'Cámara desconectada',test:'Notificación de prueba'};
self.addEventListener('push',event=>{
 let type;try{type=event.data?.json()?.type;}catch{}
 if(!Object.hasOwn(pushTitles,type))return;
 event.waitUntil(self.registration.showNotification('Vigilancia Canela',{body:pushTitles[type]+'. Abre la aplicación para consultar.',icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',tag:'vc-'+type,renotify:false,data:{url:'/'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows)if(new URL(client.url).origin===self.location.origin){await client.focus();return;}
  await self.clients.openWindow('/');
 })());
});
