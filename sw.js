// 保存分ですぐ開き、新しい版は裏で取りこむ（sw.js が変わると install で全部取り直して画面を読みなおす）
const VERSION = '2.63.3', PREFIX = 'geitygeity-', CACHE = PREFIX + VERSION;
const FILES = ['./', 'index.html', 'style.css', 'chars.js', 'judge.js', 'hints.js', 'kuchi.js', 'sound.js', 'rec.js', 'voices.bin?v=53', 'bgm.bin?v=1', 'chase.bin?v=1', 'lib/three.js?v=187d', 'skin.js', 'view3d.js', 'net.js', 'online.js', 'lib/peer.js?v=156', 'lib/qr.js?v=204', 'app.js', 'manifest.json', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];
// 更新を速く：大きくて ?v= で版が決まるもの（声・3Dの部品）は、前の版の保存分をそのまま移す。ダウンロードするのは変わった小さいファイルだけ
const BIG = /voices\.bin|bgm\.bin|\/lib\//;
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(async f => {
  if (BIG.test(f)) { const old = await caches.match(new URL(f, self.registration.scope).href); if (old) return c.put(f, old); }
  const res = await fetch(new Request(f, { cache: 'reload' })); if (!res.ok) throw new Error(f); return c.put(f, res);
}))).then(() => self.skipWaiting())); });
// 同じドメインに他のアプリもあるので、自分の保存分だけ消す
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith(PREFIX) && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    // 速く開く：この版の保存分があればすぐそれを使う（新しい版は sw.js の更新で裏で取りこみ、終わったら画面を読みなおす）
    const h = await c.match(r.url) || (r.mode === 'navigate' && await c.match('./')) || (!BIG.test(r.url) && await c.match(r, { ignoreSearch: true }));
    if (h) return h;
    try { const f = await fetch(r.url); if (f.ok) e.waitUntil(c.put(r.url, f.clone())); return f; }
    catch (_) { return (r.mode === 'navigate' && (await c.match('index.html'))) || Response.error(); }
  })());
});
