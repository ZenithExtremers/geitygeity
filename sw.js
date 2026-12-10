// 毎回サーバーの新しい版を確かめ、つながらないときだけ保存分を使う
const VERSION = '2.11.0', PREFIX = 'geitygeity-', CACHE = PREFIX + VERSION;
const FILES = ['./', 'index.html', 'style.css', 'chars.js', 'judge.js', 'sound.js', 'voices.bin?v=21', 'lib/three.js?v=187b', 'skin.js', 'view3d.js', 'net.js', 'online.js', 'lib/peer.js?v=155', 'lib/qr.js?v=204', 'app.js', 'manifest.json', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
// 同じドメインに他のアプリもあるので、自分の保存分だけ消す
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith(PREFIX) && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    // 声と3Dの部品は大きくて中身が変わらない（変えるときは ?v= を上げる）ので、保存分を先に使う
    if (/voices\.bin|\/lib\//.test(r.url)) { const h = await c.match(r.url); if (h) return h; const f = await fetch(r.url); if (f.ok) e.waitUntil(c.put(r.url, f.clone())); return f; }
    try {
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), 5000);
      const res = await fetch(r.url, { cache: 'no-store', signal: ac.signal }); clearTimeout(t);
      if (res.ok) { e.waitUntil(c.put(r.url, res.clone())); return res; }
      return (await c.match(r, { ignoreSearch: true })) || res;
    } catch (_) { return (await c.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' && (await c.match('index.html'))) || Response.error(); }
  })());
});
