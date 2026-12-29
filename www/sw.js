// Zapamiętuje to, co już obejrzano, żeby działało bez zasięgu.
const C='szlaki-v6';
const HOSTS=['unpkg.com','tile.openstreetmap.org','tile.waymarkedtrails.org','s3.amazonaws.com','brouter.de'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll([
 './','config.js','account.js','https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css','https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js'
])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 const own=u.origin===location.origin;
 if(!own&&!HOSTS.includes(u.hostname))return;
 e.respondWith(caches.open(C).then(async c=>{
  const hit=await c.match(e.request);
  if(hit&&!own)return hit;
  try{const r=await fetch(e.request);if(r.ok)c.put(e.request,r.clone());return r}
  catch(err){if(hit)return hit;throw err}
 }));
});
