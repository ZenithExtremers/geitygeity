// 回答者の目で見る3D画面。ゲームの中身は持たず、app.js から渡された状態を描くだけ
// 置くマスと助っ人は、3Dの位置に重ねた透明なボタン（.slot / .helper）でタップを受ける
(function () {
  'use strict';
  const T = window.THREE, EYE = 1.62, FOV = 72, RAD = Math.PI / 180;
  let R = null, dead = false, scene, cam, world, canvas, stage = null, raf = 0, last = 0, awake = 0;
  let cfg = null, items = [], bits = [], setter = null, help = null, hand = null, st = null, talkT = 0, swing = 0, jumpT = 0, clock = 0;
  const me = { x: 0, z: 1.4, yaw: 0, pitch: -.36, bob: 0 }, stick = { x: 0, y: 0, id: null }, keys = {};
  const tex = {}, v = T ? new T.Vector3() : null;
  const still = () => window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;

  function ok() {
    if (dead || !T || /[?&]view=2d/.test(location.search)) return false;
    if (R) return true;
    try {
      canvas = document.createElement('canvas'); canvas.className = 'gl'; canvas.setAttribute('aria-hidden', 'true');
      R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
      R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      scene = new T.Scene(); cam = new T.PerspectiveCamera(FOV, 1, .05, 120); cam.rotation.order = 'YXZ'; scene.add(cam);
      const sky = document.createElement('canvas'); sky.width = 4; sky.height = 128; const c = sky.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, '#6f9bf0'); g.addColorStop(.6, '#b3d0fa'); g.addColorStop(1, '#c6dcfb'); c.fillStyle = g; c.fillRect(0, 0, 4, 128);
      const bg = new T.CanvasTexture(sky); bg.colorSpace = T.SRGBColorSpace; scene.background = bg;
      scene.add(new T.HemisphereLight(0xffffff, 0x8a94a8, 2.3)); const d = new T.DirectionalLight(0xffffff, 1.5); d.position.set(3, 8, 5); scene.add(d);
      canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => wake(500));
      makeHand(); return true;
    } catch (_) { dead = true; R = null; return false; }
  }
  const wake = (ms = 400) => { awake = Math.max(awake, performance.now() + ms); if (!raf && stage) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  const mat = c => new T.MeshLambertMaterial({ color: c });
  const box = (w, h, d, m, x, y, z, p) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), typeof m === 'number' ? mat(m) : m); o.position.set(x, y, z); (p || world).add(o); return o; };

  // キャラの絵（SVG）を3D用の画像にする
  function texture(id, va, block) {
    const k = id + '.' + (id === 'randomity' ? va || 0 : 0) + (block ? '.b' : '');
    if (tex[k]) return tex[k];
    const c = document.createElement('canvas'); c.width = c.height = 256; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const x = c.getContext('2d'); if (block) { x.fillStyle = '#322b45'; x.fillRect(0, 0, 256, 256); }
    const im = new Image(); im.onload = () => { if (block) x.drawImage(im, 14, 14, 228, 228); else x.drawImage(im, 0, 0, 256, 256); t.needsUpdate = true; wake(200); };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Chars.alone(id, va)); return tex[k] = t;
  }
  const isBlock = id => Chars.BY[id].cat === 'food' && !['juicity', 'donutity', 'hamster'].includes(id);
  function figure(id, va, size) {
    const g = new T.Group();
    if (isBlock(id)) { const m = new T.Mesh(new T.BoxGeometry(size * .9, size * .9, size * .9), new T.MeshLambertMaterial({ map: texture(id, va, true) })); m.position.y = size * .45; g.add(m); }
    else { const s = new T.Sprite(new T.SpriteMaterial({ map: texture(id, va), alphaTest: .04 })); s.center.set(.5, .04); s.scale.setScalar(size * 1.12); g.add(s); }
    const sh = new T.Mesh(new T.CircleGeometry(size * .42, 24), new T.MeshBasicMaterial({ color: 0x1c2230, transparent: true, opacity: .32, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = .012; g.add(sh);
    return g;
  }
  function person(shirt, hat) {
    const g = new T.Group(), skin = 0xe0a07c;
    box(.26, .75, .26, 0x3b4a78, -.14, .375, 0, g); box(.26, .75, .26, 0x3b4a78, .14, .375, 0, g); box(.56, .72, .3, shirt, 0, 1.11, 0, g);
    box(.5, .5, .5, skin, 0, 1.73, 0, g); box(.56, .16, .56, hat, 0, 1.98, 0, g); box(.56, .06, .2, hat, 0, 1.92, .34, g);
    box(.07, .11, .02, 0x141428, -.11, 1.75, .255, g); box(.07, .11, .02, 0x141428, .11, 1.75, .255, g); box(.18, .04, .02, 0x7a3a2c, 0, 1.6, .255, g);
    g.arms = [-.4, .4].map(x => { const a = new T.Group(); a.position.set(x, 1.42, 0); box(.2, .3, .24, shirt, 0, -.12, 0, a); box(.19, .42, .22, skin, 0, -.46, 0, a); g.add(a); return a; });
    return g;
  }
  function makeHand() {
    hand = new T.Group(); const top = m => { m.depthTest = false; m.depthWrite = false; return m; };
    const arm = new T.Mesh(new T.BoxGeometry(.17, .17, .6), top(mat(0xe8a27c))); arm.position.set(.1, -.16, .2); arm.rotation.set(.5, .25, 0); arm.renderOrder = 10;
    const sl = new T.Mesh(new T.BoxGeometry(.21, .21, .25), top(mat(0xff8a1f))); sl.position.set(.16, -.28, .42); sl.rotation.set(.5, .25, 0); sl.renderOrder = 11;
    const s = new T.Sprite(new T.SpriteMaterial({ depthTest: false })); s.scale.setScalar(.29); s.renderOrder = 12; hand.held = s; hand.add(arm, sl, s); cam.add(hand);
  }
  const drop = o => { o.traverse(x => { if (x.geometry && x.type !== 'Sprite') x.geometry.dispose(); if (x.material) x.material.dispose(); }); if (o.parent) o.parent.remove(o); };

  /* 足場・溝・向こうの出題者 */
  function build(n, boss) {
    if (world) drop(world); world = new T.Group(); scene.add(world); items = []; bits = []; help = null;
    const s = boss ? 2.3 : 1, half = boss ? 3 : n / 2 + 1.5, floor = boss ? -.7 : -.36, z0 = -.95, z1 = z0 - s - .1, back = 4.6;
    cfg = { n, boss, s, half, floor, z: (z0 + z1) / 2, back };
    const A = 0xd3d8dc, B = 0xaeb4ba, C = 0xbfc5ca, W = half * 2;
    box(W, 3, back - z0, A, 0, -1.5, (back + z0) / 2);            // 立つ足場
    box(W, 3 + floor, z0 - z1, C, 0, floor - (3 + floor) / 2, cfg.z);   // 溝の底
    box(W, 3 + floor + .14, .24, B, 0, floor + .14 - (3 + floor + .14) / 2, z1 - .12);   // 溝の向こうのふち
    box(W + .6, 6, .3, B, 0, 0, back + .15); [-1, 1].forEach(k => box(.3, 6, back - z1 + .24, B, k * (half + .15), 0, (back + z1 - .24) / 2));
    box(11, .7, 1.8, C, 0, .95, -10);                             // 出題者の足場
    setter = person(0x2f9bd6, 0x8b3fd0); setter.position.set(0, 1.3, -9.9); world.add(setter);
    const cloud = new T.MeshBasicMaterial({ color: 0xffffff }); [[-9, 8, -22], [7, 10, -26], [16, 8, -14], [-17, 9, -8], [3, 11, -34], [-6, 9, 18], [13, 10, 16]].forEach(([x, y, z]) => { box(5, .6, 2.4, cloud, x, y, z); box(3, .6, 2, cloud, x + 2.2, y, z + 1.6); });
    box(2.6, 2.6, .1, new T.MeshBasicMaterial({ color: 0xfffbe6 }), 15, 19, -42);
    const line = c => new T.LineBasicMaterial({ color: c });
    for (let i = 0; i < n; i++) {
      const g = new T.Group(), e = new T.BoxGeometry(s * .94, s * .94, s * .94), f = new T.LineSegments(new T.EdgesGeometry(e), line(0x23262c)); e.dispose();
      g.position.set((i - (n - 1) / 2) * s, floor, cfg.z); f.position.y = s * .48; g.add(f); world.add(g); items.push({ g, f, o: null, k: '', pop: 0 });
    }
    // はじめは、全部のマスが入るところまで下がって立つ（多いときは歩いて見る）
    const far = (n * s / 2 + .15) / (Math.tan(FOV * RAD / 2) * cam.aspect) + cfg.z;
    Object.assign(me, { x: 0, z: Math.max(boss ? 2.2 : 1.3, Math.min(back - .5, far)), yaw: 0, pitch: boss ? -.16 : -.24 });
  }

  /* state: { n, boss, slots:[{id,v,semi}], hold, helper, setterName } */
  function sync(s) {
    if (!ok()) return; st = s;
    if (!cfg || cfg.n !== s.n || cfg.boss !== s.boss || s.fresh) build(s.n, s.boss);
    s.slots.forEach((x, i) => {
      const it = items[i], k = x.id ? x.id + '.' + (x.id === 'randomity' ? x.v : 0) : '';
      if (k !== it.k) { if (it.o) drop(it.o); it.o = null; it.k = k; if (x.id) { it.o = figure(x.id, x.v, cfg.s * .92); it.g.add(it.o); it.pop = clock; if (!s.first) swing = clock; } }
      it.f.visible = !x.id || x.semi; it.f.material.color.set(x.semi ? 0xff8a1f : 0x23262c);
    });
    if (hand.k !== s.hold) { hand.k = s.hold; hand.held.material.map = texture(s.hold, 0); hand.held.material.needsUpdate = true; }
    if (!help || help.k !== s.helper) { if (help) drop(help.o); help = { k: s.helper, o: figure(s.helper, 0, s.helper === 'obesity' ? 1.25 : .85) }; help.o.position.set(cfg.boss ? 2.1 : Math.min(cfg.half - .7, cfg.n / 2 + .55), 0, -.35); world.add(help.o); }
    wake(700);
  }
  // ちがったキャラが砕ける
  function breaks(list) {
    if (!ok() || !list.length) return;
    list.forEach(({ i, id, v: va }) => { const o = figure(id, va, cfg.s * .92); items[i].g.add(o); bits.push({ o, t: clock + .55, i, ghost: true }); });
    wake(2200);
  }
  function burst(i) {
    const p = items[i].g.position; if (still()) return;
    for (let k = 0; k < 14; k++) { const q = .07 + Math.random() * .1, m = box(q * cfg.s, q * cfg.s, q * cfg.s, new T.MeshBasicMaterial({ color: k % 3 ? 0x17171f : 0x5b5f6b }), p.x + (Math.random() - .5) * cfg.s * .7, p.y + Math.random() * cfg.s * .9, p.z + (Math.random() - .5) * cfg.s * .7); bits.push({ o: m, t: clock + .9, vx: (Math.random() - .5) * 2.4, vy: 1 + Math.random() * 2.4, vz: (Math.random() - .5) * 2.4 }); }
  }

  /* 画面に取りつける。app.js が作り直すたびに呼ぶ */
  function mount(el) {
    if (!ok()) return; stage = el; el.prepend(canvas); stick.x = stick.y = 0; stick.id = null; fit(); wake(700);
  }
  let W = 0, H = 0;
  function fit() { if (!stage) return; const w = stage.clientWidth, h = stage.clientHeight; if (w && h && (w !== W || h !== H)) { W = w; H = h; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } }
  const place = (el, x, y, size, z) => { el.style.width = el.style.height = size + 'px'; el.style.transform = `translate(${(x - size / 2).toFixed(1)}px,${(y - size / 2).toFixed(1)}px)`; el.style.zIndex = z; };
  function project(x, y, z) { v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); const d = -v.z; v.applyMatrix4(cam.projectionMatrix); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, d, px: d > 0 ? H / (2 * Math.tan(FOV * RAD / 2) * d) : 0 }; }
  function overlay() {
    if (stage.scrollLeft || stage.scrollTop) stage.scrollLeft = stage.scrollTop = 0;   // はみ出たボタンで画面がずれないように
    stage.querySelectorAll('.slot').forEach((el, i) => {
      const it = items[i]; if (!it) return; const p = it.g.position, q = project(p.x, p.y + cfg.s * .48, p.z);
      const on = q.d > .2; el.style.visibility = on ? 'visible' : 'hidden'; if (on) place(el, q.x, q.y, Math.max(30, q.px * cfg.s * .96), Math.round(60 - q.d * 4));
    });
    const h = stage.querySelector('.helper');
    if (h && help) {   // 見えないときは、画面のはしに小さく出す
      const p = help.o.position, hi = st.helper === 'obesity' ? 1.3 : .95, q = project(p.x, hi / 2, p.z), out = q.d < .3 || q.x < 24 || q.x > W - 24 || q.y < 10 || q.y > H - 10;
      h.classList.toggle('edge', out);
      if (!out) place(h, q.x, q.y, Math.max(48, q.px * hi), 61);
      else { const a = Math.atan2(p.x - me.x, -(p.z - me.z)) + me.yaw, r = Math.sin(a) >= 0; place(h, r ? W - 32 : 32, H * .36, 54, 61); h.dataset.side = r ? 'r' : 'l'; }
    }
    const t = stage.querySelector('.tag'); if (t) { const p = setter.position, q = project(p.x, p.y + 2.35, p.z), on = q.d > 0 && q.x > -40 && q.x < W + 40; t.style.visibility = on ? 'visible' : 'hidden'; t.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%)`; }
  }
  function loop(now) {
    raf = 0; if (!stage || !canvas.isConnected) { stage = null; return; }
    const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt; fit();
    let mx = stick.x + (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), my = stick.y + (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
    const l = Math.hypot(mx, my), move = l > .08;
    if (move) {
      const k = 3.4 * dt / Math.max(1, l), s = Math.sin(me.yaw), c = Math.cos(me.yaw);
      me.x += (mx * c + my * s) * k; me.z += (my * c - mx * s) * k; me.bob += dt * 10 * Math.min(1, l);
      me.x = Math.max(-cfg.half + .35, Math.min(cfg.half - .35, me.x)); me.z = Math.max(-.6, Math.min(cfg.back - .4, me.z)); awake = now + 400;
    }
    const bob = move && !still() ? Math.sin(me.bob) * .035 : 0;
    cam.position.set(me.x, EYE + bob, me.z); cam.rotation.set(me.pitch, me.yaw, 0);
    // 手
    const hx = Math.min(.42, cam.aspect * .46), sw = Math.max(0, 1 - (clock - swing) / .25); hand.position.set(hx, -.5 + bob * .4 - Math.sin(sw * Math.PI) * .06, -.95 - Math.sin(sw * Math.PI) * .22); hand.held.position.set(-.04, .04, -.08);
    // マスのキャラ
    items.forEach((it, i) => {
      if (!it.o) return; const p = Math.min(1, (clock - it.pop) / .22); it.o.scale.setScalar(still() ? 1 : p < 1 ? .5 + p * .5 + Math.sin(p * Math.PI) * .22 : 1);
      const j = clock - jumpT - i * .12; it.o.position.y = jumpT && j > 0 && j < 1.5 && !still() ? Math.abs(Math.sin(j * Math.PI * 2)) * .5 * cfg.s * (1 - j / 1.5) : 0;
    });
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]; if (clock > b.t) { bits.splice(i, 1); drop(b.o); if (b.ghost) burst(b.i); continue; }
      if (!b.ghost) { b.vy -= 9 * dt; b.o.position.x += b.vx * dt; b.o.position.y += b.vy * dt; b.o.position.z += b.vz * dt; b.o.rotation.x += dt * 6; }
    }
    // 出題者はこちらを見て、話すと手をふる
    setter.rotation.y = Math.atan2(me.x - setter.position.x, me.z - setter.position.z); const tk = clock - talkT; setter.arms[1].rotation.x = tk < 1.2 ? -1.9 - Math.sin(tk * 12) * .4 : 0; setter.arms[0].rotation.x = tk < 1.2 ? -.3 : 0;
    if (help) help.o.position.y = jumpT && clock - jumpT < 1.6 && !still() ? Math.abs(Math.sin((clock - jumpT) * 7)) * .3 : 0;
    cam.updateMatrixWorld(); R.render(scene, cam); overlay();
    if (now < awake || bits.length || move) raf = requestAnimationFrame(loop);
  }

  /* 操作：左下のスティックで歩く、ほかの所をなぞって見回す */
  let look = null;
  document.addEventListener('pointerdown', e => {
    if (!stage || !stage.contains(e.target)) return;
    const s = e.target.closest('.stick');
    if (s) { if (stick.id == null) { stick.id = e.pointerId; stick.el = s; tilt(e); } return; }
    if (!look && !e.button) look = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, on: false };
  });
  function tilt(e) {
    const r = stick.el.getBoundingClientRect(), m = r.width * .36; let x = (e.clientX - r.left - r.width / 2) / m, y = (e.clientY - r.top - r.height / 2) / m; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    stick.x = x; stick.y = y; stick.el.firstElementChild.style.transform = `translate(${x * m}px,${y * m}px)`; wake(400);
  }
  document.addEventListener('pointermove', e => {
    if (e.pointerId === stick.id) return tilt(e);
    if (!look || e.pointerId !== look.id) return;
    if (!look.on && Math.hypot(e.clientX - look.sx, e.clientY - look.sy) < 9) return;
    look.on = true; me.yaw -= (e.clientX - look.x) * .0062; me.pitch = Math.max(-1.25, Math.min(.9, me.pitch - (e.clientY - look.y) * .0055)); look.x = e.clientX; look.y = e.clientY; wake(300);
  });
  const end = e => {
    if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; if (stick.el && stick.el.firstElementChild) stick.el.firstElementChild.style.transform = ''; wake(200); }
    if (look && e.pointerId === look.id) { if (look.on && V.onDrag) V.onDrag(); look = null; }
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('keydown', e => { if (!stage || /INPUT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys[k] = 1; e.preventDefault(); wake(); } });
  document.addEventListener('keyup', e => { delete keys[e.key.toLowerCase()]; }); window.addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
  window.addEventListener('resize', () => wake(400)); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(400); });

  const V = window.View3D = { ok, mount, sync, breaks, talk() { talkT = clock; wake(1500); }, jump() { jumpT = clock || .001; wake(2600); }, onDrag: null, me };
})();
