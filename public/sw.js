// AN Studio: cache offline. App shell = network-first; motores e assets com hash = cache-first.
const V = 'an-studio-v2'
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(['./', './index.html']))) })
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  const immutable = /\/(assets|ffmpeg|imgly)\//.test(u.pathname)
  e.respondWith(immutable
    ? caches.match(e.request).then(r => r || fetch(e.request).then(res => { if (res.ok) caches.open(V).then(c => c.put(e.request, res.clone())); return res }))
    : fetch(e.request).then(res => { if (res.ok) { const cl = res.clone(); caches.open(V).then(c => c.put(e.request, cl)) } return res }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))))
})
