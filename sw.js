// Kemet service worker: network first for pages and data, cached shell for offline.
const V="kemet-v3",SHELL=["/index.html","/offline.html","/favicon.svg","/img/icon-192.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);if(u.origin!==location.origin)return;
 if(r.mode==="navigate"){e.respondWith(fetch(r).then(res=>{if(res.ok&&/\/(ticket|app|account|howto)\.html$/.test(u.pathname)){const c=res.clone();caches.open(V).then(x=>x.put(r,c))}return res}).catch(()=>caches.match(r).then(m=>m||caches.match("/offline.html"))));return}
 e.respondWith(fetch(r).then(res=>{if(res.ok&&/\.(css|js|webp|png|svg|woff2)$/.test(u.pathname)){const c=res.clone();caches.open(V).then(x=>x.put(r,c))}return res}).catch(()=>caches.match(r)))});
self.addEventListener("notificationclick",e=>{e.notification.close();const l=(e.notification.data&&e.notification.data.link)||"app.html";e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(cs=>{for(const c of cs){if("focus" in c){c.navigate(l).catch(()=>{});return c.focus()}}return self.clients.openWindow(l)}))});
