const CACHE_NAME = 'ayanfx-cache-v1';
const PRECACHE = ['/', '/index.html', '/styles.css', '/app.js', '/manifest.json', '/icon-192.png', '/icon-512.png', 'https://cdn.jsdelivr.net/npm/chart.js', 'https://cdn.jsdelivr.net/npm/chartjs-chart-financial@3.3.0/dist/chartjs-chart-financial.min.js'];

self.addEventListener('install', (e)=>{ e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(PRECACHE))); self.skipWaiting(); });
self.addEventListener('activate', (e)=>{ e.waitUntil(caches.keys().then(keys=>Promise.all(keys.map(k=>{ if(k!==CACHE_NAME) return caches.delete(k); })))); self.clients.claim(); });

self.addEventListener('fetch', (e)=>{
  const url = new URL(e.request.url);
  if(url.pathname.startsWith('/analyze') || url.pathname.startsWith('/push')){
    e.respondWith(fetch(e.request).catch(()=>caches.match('/index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then(cached=>cached||fetch(e.request).then(res=>{ return caches.open(CACHE_NAME).then(cache=>{ cache.put(e.request, res.clone()); return res; }); }).catch(()=>caches.match('/index.html'))));
});

self.addEventListener('push', function(event){ let payload={title:'AyanFX Bot', body:'New signal', url:'/'}; try{ if(event.data) payload = JSON.parse(event.data.text()); }catch(e){} const options={ body: payload.body, data:{url:payload.url}, icon:'/icon-192.png', badge:'/icon-192.png' }; event.waitUntil(self.registration.showNotification(payload.title, options)); });

self.addEventListener('notificationclick', function(event){ event.notification.close(); const url = event.notification.data && event.notification.data.url ? event.notification.data.url : '/'; event.waitUntil(clients.matchAll({ type:'window' }).then(windowClients=>{ for(let client of windowClients){ if(client.url === url && 'focus' in client) return client.focus(); } if(clients.openWindow) return clients.openWindow(url); })); });
