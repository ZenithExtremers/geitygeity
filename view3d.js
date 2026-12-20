// 回答者の目で見る3D画面（オンラインでは出題者の目にもなる：st.role が 'q'）。ゲームの中身は持たず、app.js から渡された状態を描くだけ
// 置くマスと助っ人は、3Dの位置に重ねた透明なボタン（.slot / .helper）でタップを受ける
(function () {
  'use strict';
  const T = window.THREE, EYE = 1.62, FOV = 72, RAD = Math.PI / 180;
  let R = null, dead = false, scene, cam, world, canvas, stage = null, raf = 0, last = 0, awake = 0;
  let sink = null, gi = null, emo = null, remo = null;   /* gi：勝ったとき最後の1体が巨大化、emo：自分のエモート、remo：相手のエモート */
  const orb = { yaw: 0, pitch: 0, zoom: 1 };   // 結果画面で回す   // 負けたときのオチ：足もとがマグマになって沈む
  let cfg = null, items = [], bossItem = null, door = [], self = null, ghost = null, glow = null, aim = -1, jobs = [], bits = [], setter = null, help = null, hand = null, st = null, talkT = 0, swing = 0, jumpT = 0, clock = 0;
  // オンライン：rem＝相手のいる所、dash＝殴りに行く予定、base＝出題者が溝の上で浮く高さ
  // 回答者2人：riv＝もう1人の回答者、kn＝殴られて飛ぶ勢い、flatT＝ハンマーでぺちゃんこの間、punchT＝殴った時刻、ham＝落ちてくるハンマー
  let okPos = null, side = 0, remFlat = -9, remSw = -9;   // side：回答者2人のときの立ち位置（-1 左・1 右）。remFlat／remSw：出題者から見た番の回答者がつぶれた・殴った時刻
  let riv = null, kn = { x: 0, z: 0 }, flatT = -9, punchT = -9, ham = null;
  // CPUのライバル回答者（1人用）。体はこの中で動かし、見た目は riv を使う
  let bot = null;
  function botStep(dt, now) {
    const b = bot; if (!b || !cfg || !world || isQ() || win || rv) return;
    if (!riv || riv.c !== b.c) { if (riv) drop(riv.o); riv = { o: person(b.c), c: b.c, flatT: -9, punch: -9 }; world.add(riv.o); riv.o.position.set(b.x, 0, b.z); riv.p = [b.x, 0, b.z, b.yaw, 0]; }
    if (cfg.inBoss && b.x < cfg.bx0) { b.far = false; b.x = cfg.bx + 1; b.z = 3; riv.o.position.set(b.x, 0, b.z); }   // 隣の部屋にいっしょに入る
    const fl = clock < riv.flatT;
    if (Math.abs(b.kn.x) + Math.abs(b.kn.z) > .05) { const nx = b.x + b.kn.x * dt, nz = b.z + b.kn.z * dt; if (free(nx, b.z, b.far)) b.x = nx; else b.kn.x = 0; if (free(b.x, nz, b.far)) b.z = nz; else b.kn.z = 0; const q = Math.exp(-dt * 4.5); b.kn.x *= q; b.kn.z *= q; }
    if (b.vy || b.y) { b.vy -= 16 * dt; b.y += b.vy * dt; if (b.y <= 0) b.y = b.vy = 0; }
    if (!fl) {
      if (cfg.run && cfg.pad) { if (!b.atPad) { b.x = cfg.pad.x + cfg.pad.rx - .35; b.z = cfg.pad.z; b.atPad = true; } b.goal = [b.x, b.z]; } else if (b.atPad) { b.atPad = false; b.goal = null; }   /* マグマ渡りの間、CPUは先にタワーの足場で待つ（視界をふさがない） */
      const g = b.goal, tx = g ? g[0] : b.aggro ? me.x : me.x + 1.5, tz = g ? g[1] : b.far && !cfg.inBoss ? Math.min(-2.2, b.aggro ? me.z : -2.4) : b.aggro ? me.z : me.z + .2, dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz), stop = g ? .05 : b.aggro ? .85 : .5;
      if (d > stop) { const st = Math.min(d - stop, (g ? 3.2 : 2.5) * dt), nx = b.x + dx / d * st, nz = b.z + dz / d * st; if (free(nx, b.z, b.far)) b.x = nx; if (free(b.x, nz, b.far)) b.z = nz; }
      const fy = g && d < .15 ? (b.far && !cfg.inBoss ? Math.PI : 0) : Math.atan2(-dx, -dz); let a = fy - b.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); b.yaw += a * (1 - Math.exp(-dt * 10));
      const md = Math.hypot(me.x - b.x, me.z - b.z);
      if (b.aggro && !g && !cfg.run && md < 1.25 && clock > b.cool) {   // マグマ渡りの間は殴らない。殴る（マイクラのように飛ばす）
        b.cool = clock + 1.9 + Math.random() * 1.8; riv.punch = clock; const l = md || 1; kn.x = (me.x - b.x) / l * 7.5; kn.z = (me.z - b.z) / l * 7.5; if (!me.y) { me.vy = 4.2; me.y = .001; } bang('brk'); if (V.onBotPunch) V.onBotPunch();
      }
    }
    const lift = b.far && b.z > cfg.z - 1.1 && b.z < -.7 ? 1.05 : 0;   // 棚の向こうの段に立つ
    riv.p = [b.x, b.y + lift, b.z, b.yaw, 0]; awake = Math.max(awake, now + 200);
  }
  let cut = null, close = null, rv = null, rem = null, dash = [], base = 0, cheerT = -9, sent = 0, pose = '';
  const isQ = () => !!st && st.role === 'q', live = () => !!st && !!st.live;
  const MIR = true; globalThis.MIRROR3D = MIR;   // 画面を左右反転して描く：隣の部屋は出題者から見て右（回答者から見て左）。棚は左から1マス目のまま
  const me = { x: 0, z: 1.4, yaw: 0, pitch: -.36, bob: 0, y: 0, vy: 0, step: 0 }, stick = { x: 0, y: 0, id: null }, keys = {};
  const tex = {}, v = T ? new T.Vector3() : null;
  const bang = (k, x) => { if (V.onSound) V.onSound(k, x); };
  const still = () => window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;

  function ok() {
    if (dead || !T || /[?&]view=2d/.test(location.search)) return false;
    if (R) return true;
    try {
      canvas = document.createElement('canvas'); canvas.className = 'gl'; canvas.setAttribute('aria-hidden', 'true');
      R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); R.setClearColor(0, 0); canvas.style.background = 'linear-gradient(#6f9bf0, #b3d0fa 60%, #c6dcfb)';   // 空は CSS（左右反転で描くと背景テクスチャが消えるため）
      R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      scene = new T.Scene(); cam = new T.PerspectiveCamera(FOV, 1, .05, 120); cam.rotation.order = 'YXZ'; scene.add(cam);
      const sky = document.createElement('canvas'); sky.width = 4; sky.height = 128; const c = sky.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, '#6f9bf0'); g.addColorStop(.6, '#b3d0fa'); g.addColorStop(1, '#c6dcfb'); c.fillStyle = g; c.fillRect(0, 0, 4, 128);
      
      scene.add(new T.HemisphereLight(0xffffff, 0x8a94a8, 2.3)); const d = new T.DirectionalLight(0xffffff, 1.5); d.position.set(3, 8, 5); scene.add(d);
      canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => wake(500));
      Skin.onload = c => { const t = skinTex.get(c); if (t) { t.needsUpdate = true; wake(200); } }; return true;
    } catch (_) { dead = true; R = null; return false; }
  }
  const wake = (ms = 400) => { awake = Math.max(awake, performance.now() + ms); if (!raf && stage) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  const mat = c => new T.MeshLambertMaterial({ color: c });
  const box = (w, h, d, m, x, y, z, p) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), typeof m === 'number' ? mat(m) : m); o.position.set(x, y, z); (p || world).add(o); return o; };

  // キャラの絵（SVG）を3D用の画像にする
  function texture(id, va, block) {
    const k = id + '.' + (id === 'randomity' ? va || 0 : 0) + (block ? '.b' : '');
    if (tex[k]) return tex[k];
    const c = document.createElement('canvas'); c.width = c.height = 256; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (MIR) { t.repeat.x = -1; t.offset.x = 1; }
    const x = c.getContext('2d'); if (block) { x.fillStyle = '#322b45'; x.fillRect(0, 0, 256, 256); }
    const im = new Image(); im.onload = () => { if (block) x.drawImage(im, 14, 14, 228, 228); else x.drawImage(im, 0, 0, 256, 256); t.needsUpdate = true; wake(200); };
    const sv = id === 'verity_nc' ? Chars.alone('verity', va).replace(/<circle[^>]*#34c759[^>]*>(<\/circle>)?/, '').replace(/<path[^>]*M70,81l4\.5,5l8,-9[^>]*>(<\/path>)?/, '') : Chars.alone(id, va);   /* verity_nc：胸のチェックなし（逃げるモード） */
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sv); return tex[k] = t;
  }
  const isBlock = id => !!Chars.BY[id] && Chars.BY[id].cat === 'food' && !['juicity', 'donutity', 'hamster'].includes(id);
  function figure(id, va, size) {
    const g = new T.Group();
    if (isBlock(id)) { const m = new T.Mesh(new T.BoxGeometry(size * .9, size * .9, size * .9), new T.MeshLambertMaterial({ map: texture(id, va, true) })); m.position.y = size * .45; g.add(m); }
    else { const s = new T.Sprite(new T.SpriteMaterial({ map: texture(id, va), alphaTest: .04 })); s.center.set(.5, .04); s.scale.setScalar(size * 1.12); g.add(s); }
    const sh = new T.Mesh(new T.CircleGeometry(size * .42, 24), new T.MeshBasicMaterial({ color: 0x1c2230, transparent: true, opacity: .32, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = .012; g.add(sh);
    return g;
  }
  const skinTex = new Map();
  function skinMap(c) { let t = skinTex.get(c); if (!t) { t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; t.colorSpace = T.SRGBColorSpace; skinTex.set(c, t); } return t; }
  // 1つの箱。up＝上に重ねる層
  function limb(c, part, up, w) {
    const b = Skin.BOX[part], [pw, h, d] = [w || b[2], b[3], b[4]], u = 1 / 16, e = up ? .03 : 0, geo = new T.BoxGeometry(pw * u + e, h * u + e, d * u + e), f = Skin.faces(b[up ? 5 : 0], b[up ? 6 : 1], pw, h, d), uv = geo.attributes.uv;
    ['left', 'right', 'top', 'bottom', 'front', 'back'].forEach((n, i) => { const [x, y, fw, fh] = f[n]; for (let k = 0; k < 4; k++) { const q = i * 4 + k; uv.setXY(q, (x + uv.getX(q) * fw) / 64, 1 - (y + (1 - uv.getY(q)) * fh) / 64); } });
    return new T.Mesh(geo, new T.MeshLambertMaterial({ map: skinMap(c), alphaTest: up ? .5 : 0 }));
  }
  function person(c) {
    if (c && c.sprite) { const g = figure(c.sprite, 0, 1.5), d = () => { const j = new T.Group(); g.add(j); return j; }; g.spr = g.children[0]; g.legs = [d(), d()]; g.arms = [d(), d()]; g.head = d(); g.skin = c; return g; }   // ダイエット回：図鑑と同じ絵
    const g = new T.Group(), w = Skin.slim(c) ? 3 : 4, u = 1 / 16;
    const part = (k, x, y, len, pw) => { const j = new T.Group(); j.position.set(x * u, y * u, 0); [0, 1].forEach(up => { const m = limb(c, k, up, pw); m.position.y = -len * u; j.add(m); }); g.add(j); return j; };
    g.legs = [part('legR', -2, 12, 6), part('legL', 2, 12, 6)]; part('body', 0, 24, 6); g.arms = [part('armR', -4 - w / 2, 23.5, 5.5, w), part('armL', 4 + w / 2, 23.5, 5.5, w)]; g.head = part('head', 0, 24, -4); g.skin = c; return g;
  }
  function makeHand(c) {
    const old = hand; hand = new T.Group(); const w = Skin.slim(c) ? 3 : 4, arm = new T.Group();
    [0, 1].forEach(up => { const m = limb(c, 'armR', up, w); m.material.depthTest = false; m.renderOrder = 10 + up; arm.add(m); });
    arm.scale.setScalar(.78); arm.position.set(.13, -.2, .22); arm.rotation.set(-1.15, .12, -.35); hand.arm = arm;
    const s = new T.Sprite(new T.SpriteMaterial({ depthTest: false })); s.scale.setScalar(.29); s.renderOrder = 12; hand.held = s; hand.add(arm, s); hand.skin = c; cam.add(hand);
    if (old) { if (old.held.material.map) { s.material.map = old.held.material.map; hand.k = old.k; } drop(old); }
  }
  // 材質は dispose しない：最後の1つを捨てるとシェーダーが消え、次に作るときスマホで作り直しになって一瞬止まる（隣の部屋に入るときのカクつきの原因）
  const drop = o => { o.traverse(x => { if (x.geometry && x.type !== 'Sprite') x.geometry.dispose(); }); if (o.parent) o.parent.remove(o); };

  // 文字の札（ジャンルの区切り）
  function label(t, x, y, z) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 72; const g = c.getContext('2d');
    g.fillStyle = '#16131f'; g.beginPath(); if (g.roundRect) g.roundRect(4, 4, 248, 64, 14); else g.rect(4, 4, 248, 64); g.fill(); g.fillStyle = '#ffe14d'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 128, 38);
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; if (MIR) { tx.repeat.x = -1; tx.offset.x = 1; } const sp = new T.Sprite(new T.SpriteMaterial({ map: tx })); sp.scale.set(1.5, .42, 1); sp.position.set(x, y, z); if (world) world.add(sp); return sp;
  }
  /* 部屋：左が並びの部屋、右の壁の向こうが「最後の1体」の部屋。向こうに出題者の足場 */
  const BRZ = -10, BRY = 1.3, BRW = 1;   // オンラインの出題者が立つ橋（奥行き・高さ・幅）
  const gnd = () => { if (VX && cfg && !isQ() && !cfg.far && !cfg.duel) { const g = vxGround(me.x, me.z, me.y); if (g != null) return g; } return cfg && cfg.fy && cfg.room && Math.abs(me.x) < cfg.room.half - .25 && me.z > cfg.room.z0 && me.z < cfg.room.back + .2 ? cfg.fy : 0; };   // 立っている所の床の高さ（ブロックの世界ならブロックの上）
  const DZ = 1, DW = 3, DH = 2, UP = 1.02, LEDGE_Z = -.55, LEDGE_H = .3;   // LEDGE：2段目をのせる段差の台（回答者の前）   // UP：2段目の高さ   // 壊れる壁の手前・幅・高さ
  // 6 マグマ渡り（動画2081の前半）：マグマに浮かぶティの顔のブロック（2×2のかたまり）を跳んで渡る。毎回2つのうち片方はダミーで、乗ると沈んでスタートに戻される
  const RUN_IDS = ['gaiety', 'verity', 'falsity', 'lovity', 'cruelty', 'curiosity', 'calamity', 'stupidity', 'kawaiity', 'subscribity', 'sussity', 'bombity'], FT = {};
  const faceMat = id => FT[id] || (FT[id] = new T.MeshLambertMaterial({ map: texture(id, 0, true) }));   // ティの顔の立方体
  function faceBlock(k, x, z) {   // ティの顔の小さい立方体を2×2に並べたかたまり（上の面が足場）
    const g = new T.Group(), q = .43, geo = new T.BoxGeometry(q, q, q), m = faceMat(k); for (let i = 0; i < 4; i++) { const b = new T.Mesh(geo, m); b.position.set((i % 2 - .5) * q, 0, ((i >> 1) - .5) * q); g.add(b); }
    g.position.set(x, .08 - q / 2, z); world.add(g); return g;
  }
  function runCourse(half, back, PX, PZ) {
    const L = -half + .9, S = { x: L, z: back - .9 }, steps = [], R = .43, OFF = .62, pool = RUN_IDS.slice().sort(() => Math.random() - .5); let fi = 0;
    const pair = (x, z, ux, nuz) => { const ok = Math.random() < .5 ? 0 : 1, kinds = [pool[fi++ % pool.length], pool[fi++ % pool.length]]; steps.push([0, 1].map(i => { const sg = i ? 1 : -1, bx = x + nuz * OFF * sg, bz = z + ux * OFF * sg; return { x: bx, z: bz, real: i === ok, g: faceBlock(kinds[i], bx, bz) }; })); };
    // 道すじ：奥を右へ→ななめにタワーの足場へ。1.45ごとに2択を置く（2つは道の左右）。ほかのかたまりや壁に重なるところは飛ばす
    const Rr = half - 1.2, line = [[L, back - 1.85], [Rr, back - 1.85], [PX, PZ]], segs = [];
    for (let i = 0; i < line.length - 1; i++) { const [x0, z0] = line[i], [x1, z1] = line[i + 1]; segs.push({ x0, z0, dx: x1 - x0, dz: z1 - z0, l: Math.hypot(x1 - x0, z1 - z0) }); }
    const tot = segs.reduce((a, g) => a + g.l, 0), fits = (x, z) => Math.abs(x) < half - .45 && z < back - .45 && z > -.8 && !(Math.abs(x - S.x) < 1.35 && Math.abs(z - S.z) < 1.35) && !steps.flat().some(b => Math.abs(b.x - x) < .9 && Math.abs(b.z - z) < .9);
    for (let d = 1.45; d < tot - .85; d += 1.3) {
      let r = d, g = segs[0]; for (const q of segs) { g = q; if (r <= q.l) break; r -= q.l; }
      const x = g.x0 + g.dx * r / g.l, z = g.z0 + g.dz * r / g.l, ux = g.dx / g.l, uz = g.dz / g.l;
      if (fits(x - uz * OFF, z + ux * OFF) && fits(x + uz * OFF, z - ux * OFF)) pair(x, z, ux, -uz);
    }
    for (let i = steps.length - 2; i >= 0; i--) { const n = steps[i + 1].find(b => b.real), dd = b => Math.hypot(b.x - n.x, b.z - n.z), r = steps[i].find(b => b.real), o = steps[i].find(b => !b.real); if (dd(r) > 2.05 && dd(o) <= 2.05) { r.real = false; o.real = true; } }
    for (let i = 1; i < steps.length; i++) { const p = steps[i - 1].find(b => b.real), dd = b => Math.hypot(b.x - p.x, b.z - p.z), r = steps[i].find(b => b.real), o = steps[i].find(b => !b.real); if (dd(r) > 2.05 && dd(o) <= 2.05) { r.real = false; o.real = true; } }   // 跳んで届かない並びにならないように
    box(1.7, .5, 1.7, 0xd3d8dc, S.x, -.21, S.z);   // スタート
    cfg.run = { S, steps, blocks: steps.flat() };
    cfg.run.R = R;
  }
  function runOn(x, z) {
    const r = cfg.run; if (!r) return 'pad'; if (cfg.pad && Math.abs(x - cfg.pad.x) < cfg.pad.rx && Math.abs(z - cfg.pad.z) < cfg.pad.rz) return 'pad';
    if (Math.abs(x - r.S.x) < .85 && Math.abs(z - r.S.z) < .85) return 'start';
    const b = r.blocks.find(b => !b.sunk && Math.abs(x - b.x) < r.R + .04 && Math.abs(z - b.z) < r.R + .04); if (!b) return null;
    if (!b.real) { b.sunk = clock; return null; }   // ダミー：沈む
    return 'block';
  }

  /* ---------- 5 ヴェリティから逃げる（動画1981）：毎回ランダムな空中アスレチック。巨大ヴェリティが追ってくる ---------- */
  let CH = null;
  const CH_WORDS = ['にげろ', 'たすけて', 'はしれ', 'まって', 'こわい', 'いそげ', 'あぶない', 'さよなら'], CH_ALL = CH_WORDS.join('');
  // エンドレスの言葉の効果（言葉の意味どおり、5秒くらい）：はしれ＝速く、まって＝ヴェリティが止まる、たすけて＝押し戻す、あぶない＝危ない床が光る、さよなら＝大きく引き離す、にげろ＝つかまらない、こわい＝ヴェリティが見えない、いそげ＝加速の床が増える
  function chFx(c, w) {
    c.made++; const t = clock + 5; c.fx[w] = t;
    if (w === 'たすけて') c.vz = Math.min(me.z + 14, c.vz + 8);
    if (w === 'さよなら') c.vz = me.z + 14;
    if (w === 'いそげ') { let k = 0; c.P.filter(p => p.kind === 'norm' && p.z < me.z - 2 && p.z > me.z - 40).forEach(p => { if (k++ > 5) return; p.kind = 'dash'; p.m.material.color.setHex(0xfff1a8); const ar = new T.Group(); [-1, 1].forEach(q => { const b = new T.Mesh(new T.BoxGeometry(.62, .06, .16), new T.MeshLambertMaterial({ color: 0xff9500 })); b.position.set(q * .2, 0, 0); b.rotation.y = -q * .7; ar.add(b); }); ar.position.set(p.x, p.y + .04, p.z); c.g.add(ar); p.deco = ar; }); }
    c.on('fx', w);
  }
  const CH_TALK = [['ちょっと', 'h.ch.chotto'], ['手伝うよ', 'h.ch.tetsu'], ['待って', 'h.ch.matte'], ['なんで逃げるの？', 'h.ch.nige'], ['おいで～', 'h.ch.oide']];
  function chaseBuild(o) {
    if (world) world.visible = false; const g = new T.Group(); scene.add(g); const P = [], rnd = (a, b) => a + Math.random() * (b - a), JK = ['jk_ham', 'jk_tofu', 'jk_oji'];
    const plat = (x, y, z, w, d, col, kind, id) => { const m = new T.Mesh(new T.BoxGeometry(w, .4, d), new T.MeshLambertMaterial({ color: col })); m.position.set(x, y - .2, z); g.add(m); const p = { x, y, z, w, d, m, kind, id }; P.push(p);
      if (id) { const f = new T.Mesh(new T.PlaneGeometry(Math.min(w, d) * .9, Math.min(w, d) * .9), new T.MeshLambertMaterial({ map: texture(id, 0, true) })); f.rotation.x = -Math.PI / 2; f.position.set(x, y + .005, z); g.add(f); p.face = f; } return p; };
    plat(0, 0, 0, 3.2, 3.2, 0x9ad17a, 'start');
    let x = 0, y = 0, z = -1.6, n = 0; const walls = [], talks = []; const N = 30;
    // 1こぶんの足場を置く（x・y・z を進める）。lane：分かれ道の中（横にずれない・幅の広いものは置かない）
    const piece = (kind, lane) => {
      const gap = rnd(.7, kind === 'fall' ? 1 : 1.6), w = kind === 'wide' ? 4 : rnd(1.3, lane ? 2 : 2.3), d = kind === 'wall' ? 4.2 : kind === 'fall' ? 1.3 : rnd(1.4, 2.6);
      if (!lane) x = Math.max(-4, Math.min(4, x + rnd(-1.6, 1.6))); y = Math.max(-1.5, Math.min(2.5, y + rnd(lane ? -.3 : -.45, lane ? .3 : .45))); z -= gap + d / 2;
      if (kind === 'fall') { for (let k = 0; k < 3; k++) { plat(x, y, z, 1.3, 1.3, 0xe8c27a, 'fall', JK[k % 3]); z -= 1.3 + rnd(.6, .9); } z += 1.3 / 2; return; }   /* ネタ絵の床：乗ると少しして落ちる */
      const ww = kind === 'sweep' ? 3.6 : kind === 'move' ? 1.6 : kind === 'push' ? 2.2 : w, dd = kind === 'sweep' ? 3.4 : kind === 'conv' ? Math.max(d, 2.4) : d, col = { wide: 0xc7e3ff, move: 0x9fd8ff, spring: 0xffa6c9, dash: 0xfff1a8, sweep: 0xd9ccff, blink: 0xa8f0e2, elev: 0xffc98a, push: 0xe6e6e6, conv: 0x55606e }[kind] || (n % 2 ? 0xf2f2f2 : 0xdedede);
      if (kind === 'sweep') z -= (3.4 - d) / 2;
      const p = plat(x, y, z, ww, dd, col, kind); z -= dd / 2;
      if (kind === 'move') { p.x0 = p.x; p.ph = Math.random() * 6; p.amp = lane ? .7 : 1.7; }   /* 左右に動く床：乗ると一緒に運ばれる */
      if (kind === 'spring') { const sp = new T.Mesh(new T.BoxGeometry(.85, .18, .85), new T.MeshLambertMaterial({ color: 0xff2d70 })); sp.position.set(p.x, p.y + .09, p.z); g.add(sp); p.deco = sp; y = Math.min(3.6, y + 1.1); z -= 1.6; }   /* ジャンプ台：大きく跳ぶ。次の床は遠くて高い */
      if (kind === 'dash') { const ar = new T.Group(); [-1, 1].forEach(k => { const b = new T.Mesh(new T.BoxGeometry(.62, .06, .16), new T.MeshLambertMaterial({ color: 0xff9500 })); b.position.set(k * .2, 0, 0); b.rotation.y = -k * .7; ar.add(b); }); ar.position.set(p.x, p.y + .04, p.z); g.add(ar); p.deco = ar; }   /* 加速の床：少しの間速く走れる */
      if (kind === 'sweep') { const bar = new T.Mesh(new T.BoxGeometry(3.4, .22, .22), new T.MeshLambertMaterial({ color: 0xff3b30 })), hub = new T.Mesh(new T.BoxGeometry(.3, .9, .3), new T.MeshLambertMaterial({ color: 0x333333 })); bar.position.set(p.x, p.y + .45, p.z); hub.position.set(p.x, p.y + .45, p.z); g.add(bar); g.add(hub); p.bar = bar; p.deco = hub; }   /* 回る棒：当たると横に吹き飛ばされる */
      if (kind === 'wall') { const id = JK[n % 3], wm = new T.Mesh(new T.BoxGeometry(w, .62, .25), new T.MeshLambertMaterial({ map: texture(id, 0, true) })); wm.position.set(p.x, p.y + .31, p.z); g.add(wm); walls.push({ x: p.x, y: p.y, z: p.z, w, h: .62, m: wm }); }   /* ネタ絵の壁：跳びこえる */
      if (kind === 'blink') p.ph = Math.random() * 3;   /* 消えては現れる床：3秒ごとに1秒消える（消える前に点滅） */
      if (kind === 'elev') { p.y0 = p.y; p.ph = Math.random() * 6; }   /* 上下に動く床：乗ると一緒に上下する */
      if (kind === 'push') { const sd = Math.random() < .5 ? -1 : 1, pm = new T.Mesh(new T.BoxGeometry(ww, .8, .9), new T.MeshLambertMaterial({ color: 0x7a5cff })); g.add(pm); p.pu = { m: pm, sd, ph: Math.random() * 6, w: ww }; }   /* 押し出してくる壁：横から出てきて床から押し落とす */
      if (kind === 'conv') { const ar = new T.Group(); for (let k = 0; k < 4; k++) [-1, 1].forEach(q => { const b = new T.Mesh(new T.BoxGeometry(.5, .05, .12), new T.MeshBasicMaterial({ color: 0xffd60a })); b.position.set(q * .16, 0, k * .6); b.rotation.y = q * .7; ar.add(b); }); ar.position.set(p.x, p.y + .03, p.z - .9); g.add(ar); p.deco = ar; p.cv = ar; }   /* 後ろ向きのベルトコンベア：ヴェリティの方へ運ばれる */
    };
    const NEW = ['elev', 'push', 'conv'];   /* 消えては現れる床（blink）はナギの指示でなし */
    const pickKind = lane => { const gr = Math.random(); if (lane) return gr < .12 ? 'fall' : gr < .2 ? 'wall' : gr < .3 ? 'dash' : gr < .38 ? 'move' : gr < .62 ? NEW[Math.floor(Math.random() * NEW.length)] : 'norm';
      return n % 7 === 3 ? 'wall' : n % 7 === 5 ? 'fall' : n % 9 === 0 ? 'wide' : n < 3 ? 'norm' : gr < .1 ? 'move' : gr < .17 ? 'spring' : gr < .24 ? 'dash' : gr < .31 ? 'sweep' : gr < .5 ? NEW[Math.floor(Math.random() * NEW.length)] : 'norm'; };   /* ギミックの床は、ふつうの床の半分ほどに */
    // 分かれ道：2本か3本にわかれて、少し先の広い床で合流する。道ごとの中身はランダム
    const branch = () => {
      const L = Math.random() < .5 ? 2 : 3, sep = L === 3 ? 3.3 : 3.6, cx = Math.max(-1, Math.min(1, x)), y0 = y, z0 = z, len = rnd(11, 16), ends = [];
      { const pz = z - rnd(.7, 1.1) - 1.4; plat(cx, y0, pz, L * sep + .6, 2.8, 0xc7e3ff, 'wide'); z = pz - 1.4; }   /* 分かれる前の広い床 */
      const zs = z;
      for (let li = 0; li < L; li++) { x = cx + (li - (L - 1) / 2) * sep; y = y0; z = zs; while (z > zs - len) piece(pickKind(true), true); ends.push({ x, y, z }); }
      const zm = Math.min(...ends.map(e => e.z)) - rnd(.8, 1.2);
      ends.forEach(e => { x = e.x; y = e.y; z = e.z; while (z - zm > 2.4) { const d = 1.4; z -= .8 + d / 2; plat(x, y + (y0 - y) * .5, z, 1.6, d, 0xe8e8e8, 'norm'); y += (y0 - y) * .5; z -= d / 2; } });   /* 短かった道は、合流の手前まで床をつなぐ */
      x = cx; y = y0; z = zm - 1.5; plat(cx, y0, z, L * sep + .6, 3, 0xc7e3ff, 'wide'); z -= 1.5;   /* 合流の広い床 */
    };
    const more = k => { const end = n + k; while (n < end) {   // コースを k こぶん先へのばす（エンドレスは走るたびに足していく）
      n++; if (n > 5 && n % 10 === 7) branch(); else piece(pickKind(false), false);
      if (n % 6 === 2) talks.push(z);
    } return z; };
    more(o.endless ? 24 : N);
    const tile = (p, ch, bg) => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = bg || '#fff7d6'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.lineWidth = 8; x.strokeStyle = '#15151f'; x.stroke(); x.fillStyle = '#15151f'; x.font = 'bold 78px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 64, 68);
      const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; if (MIR) { t.repeat.x = -1; t.offset.x = 1; } const m = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true }));
      m.scale.setScalar(.75); m.position.set(p.x, p.y + 1, p.z); g.add(m); p.ch = ch; p.tile = m; };   /* 床の上に浮かぶ文字（スプライトなのでいつもこちらを向く） */
    if (o.endless) { const ver = figure('verity_nc', 0, 1); ver.scale.setScalar(7); g.add(ver); let pl = null; if (o.skin) { pl = person(o.skin); g.add(pl); }
      /* 文字：前の床に完全ランダムに浮かべる。取った字は手もちにたまり、順番に関係なく、どれかの言葉の字がそろったら完成（使った字は消える） */
      CH = { endless: true, more, zEnd: () => z, hand: [], words: [], tile, fx: {}, made: 0, g, P, walls, talks, goal: null, ver, pl, on: o.on || (() => { }), vz: 9, vx: 0, sp: 3.2, cp: P[0], gr: true, t0: clock, state: 'count', said: 0, dist: 0, best: 0 };
      Object.assign(me, { x: 0, y: 0, z: .6, vy: 0, yaw: 0, pitch: 0 }); wake(1000); return; }
    const goal = plat(x, y, z - 2.2, 4, 3, 0xffd60a, 'goal'); { const pole = new T.Mesh(new T.BoxGeometry(.12, 2.6, .12), new T.MeshLambertMaterial({ color: 0x333333 })); pole.position.set(goal.x + 1.3, goal.y + 1.3, goal.z); g.add(pole); const fl = new T.Mesh(new T.BoxGeometry(.9, .55, .04), new T.MeshLambertMaterial({ color: 0xff3b30 })); fl.position.set(goal.x + 1.3 + .45, goal.y + 2.3, goal.z); g.add(fl); g.add(label('ゴール', goal.x, goal.y + 1.9, goal.z)); }
    const ver = figure('verity_nc', 0, 1); ver.scale.setScalar(7); g.add(ver);
    let pl = null; if (o.skin) { pl = person(o.skin); g.add(pl); }
    CH = { hand: [], words: [], tile, fx: {}, made: 0, g, P, walls, talks, goal, ver, pl, on: o.on || (() => { }), vz: 9, vx: 0, sp: 3.2, cp: P[0], gr: true, t0: clock, state: 'count', said: 0, dist: 0 };
    Object.assign(me, { x: 0, y: 0, z: .6, vy: 0, yaw: 0, pitch: 0 }); wake(1000);
  }
  function chaseStep(dt, now) {
    const c = CH; if (c.state === 'count') {   // 始まる前の 3・2・1
      const k = 3 - Math.floor(clock - c.t0); if (k !== c.cnt) { c.cnt = k; c.on('count', k > 0 ? k : 0); }
      if (k <= 0) { c.state = 'run'; c.t0 = clock; }
      c.ver.position.set(0, -1.2, c.vz); if (c.pl) { c.pl.position.set(me.x, me.y, me.z); c.pl.rotation.y = Math.PI; }
      if (c.cnt >= 3) { cam.position.set(me.x, me.y + 1.5, me.z - 3.2); cam.lookAt(me.x, me.y + 1.05, me.z); }   /* 3：少し離れて正面から自分 */
      else if (c.cnt === 2) { cam.position.set(me.x + 1.3, me.y + 2.2, me.z - 2.4); cam.lookAt(c.vx, 3.2, c.vz); }   /* 2：うしろのヴェリティ */
      else { cam.position.set(me.x, me.y + 1.45, me.z + .85); cam.lookAt(me.x, me.y + .1, me.z - 2.9); }   /* 1：ふつうの視点 */
    }
    const a = clock - c.t0;
    if (c.state === 'run') {
      let mx = (MIR ? -1 : 1) * (stick.x + (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0)), my = stick.y + (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0); const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
      const sp = 4.3 * (clock < (c.boost || 0) ? 1.65 : 1) * (c.fx && clock < (c.fx['はしれ'] || 0) ? 1.45 : 1); c.kx = (c.kx || 0) * Math.pow(.04, dt); c.kz = (c.kz || 0) * Math.pow(.04, dt); const nx = me.x + mx * sp * dt + c.kx * dt, nz = me.z + my * sp * dt + c.kz * dt;
      const blocked = c.walls.some(w => Math.abs(nx - w.x) < w.w / 2 + .2 && Math.abs(nz - w.z) < .35 && me.y < w.y + w.h - .05);   // 壁は跳びこえないと通れない
      if (!blocked) { me.x = nx; me.z = nz; } if (l > .1) me.bob += dt * 11;
      c.P.forEach(p => {
        if (p.kind === 'blink') { const t = (a + p.ph) % 3; p.off = t > 2; p.m.visible = !p.off && !(t > 1.5 && Math.floor(t * 10) % 2); }   /* 消える床：消える前の0.5秒は点滅 */
        if (p.kind === 'elev') { const ny = p.y0 + Math.sin(a * 1.2 + p.ph) * 1.1, dy = ny - p.y; p.y = ny; p.m.position.y = ny - .2; if (c.cp === p && c.gr) me.y += dy; }
        if (p.pu) { const u = p.pu, ext = Math.max(0, Math.sin(a * 1.4 + u.ph)) * u.w * .85, px = p.x + u.sd * (u.w / 2 + .45 - ext); u.m.position.set(px, p.y + .4, p.z);   /* 押し出す壁：横から床の上へ出てくる */
          const inner = px - u.sd * .45; if (Math.abs(me.z - p.z) < .7 && me.y < p.y + .8 && me.y > p.y - .4 && (u.sd > 0 ? me.x > inner - .2 : me.x < inner + .2)) { me.x = inner - u.sd * .2; c.kx = -u.sd * 6; } }
        if (p.cv) { p.cv.position.z = p.z - .9 + ((a * 1.6) % .6); if (c.cp === p && c.gr && Math.abs(me.x - p.x) < p.w / 2 + .05 && Math.abs(me.z - p.z) < p.d / 2 + .05) me.z += 2.6 * dt; }   /* うしろ向きに運ぶ */
        if (p.kind === 'move') { const nx2 = p.x0 + Math.sin(a * 1.15 + p.ph) * p.amp, dx = nx2 - p.x; p.x = nx2; p.m.position.x = nx2; if (p.tile) p.tile.position.x = nx2; if (c.cp === p && c.gr) me.x += dx; }   /* 動く床 */
        if (p.bar) { p.bar.rotation.y = a * 1.7 + p.z; const ang = p.bar.rotation.y, dxp = me.x - p.x, dzp = me.z - p.z, along = dxp * Math.cos(ang) - dzp * Math.sin(ang), perp = dxp * Math.sin(ang) + dzp * Math.cos(ang);
          const crossed = p.pp != null && Math.sign(p.pp) !== Math.sign(perp) && Math.abs(p.pp - perp) < 1.2; p.pp = perp;   /* 前のフレームから棒が体を通りすぎたかも見る（すり抜け防止） */
          if (Math.abs(along) < 1.75 && (Math.abs(perp) < .3 || crossed) && me.y < p.y + .62 && me.y > p.y - .3 && clock > (c.hitT || 0)) { c.hitT = clock + .6; const sg = along > 0 ? -1 : 1, nxv = Math.sin(ang), nzv = Math.cos(ang); c.kx = sg * nxv * 8; c.kz = sg * nzv * 8; me.vy = 4.2; bang('brk'); c.on('hit'); } }   /* 回る棒に当たった：棒が回る向きへ飛ばされる */
        if (p.tile) { p.tile.position.y = p.y + 1 + Math.sin(a * 2.4 + p.z) * .12;
          if (!p.got && Math.hypot(me.x - p.tile.position.x, me.z - p.z) < .8 && Math.abs(me.y + .8 - p.tile.position.y) < 1.1) { p.got = clock; p.tile.material.color.setHex(0xffd60a); p.tile.scale.setScalar(.95); c.hand.push(p.ch); if (c.hand.length > 8) c.hand.shift();   /* 文字に体がふれたら取る（手もちは8字まで、あふれたら古い字から消える） */
            const has = w => { const h = c.hand.slice(); return [...w].every(ch => { const k = h.indexOf(ch); if (k < 0) return false; h.splice(k, 1); return true; }); }, done = CH_WORDS.filter(has).sort((a, b) => b.length - a.length)[0];
            if (done) { [...done].forEach(ch => c.hand.splice(c.hand.indexOf(ch), 1)); c.words.push(done); } c.on('letter', { hand: c.hand.slice(), done }); if (done && c.endless) chFx(c, done); }
          if (p.got && clock - p.got > .5 && p.tile.visible) p.tile.visible = false;
        } });
      // 足もとの床
      const under = c.P.find(p => !p.gone && !p.off && Math.abs(me.x - p.x) < p.w / 2 + .05 && Math.abs(me.z - p.z) < p.d / 2 + .05 && me.y >= p.y - .45);
      me.vy -= 16 * dt; const ny = me.y + me.vy * dt;
      if (under && me.vy <= 0 && ny <= under.y && me.y >= under.y - .3) { me.y = under.y; me.vy = 0; if (!c.gr) bang('land'); c.gr = true; if (under.kind === 'spring') { me.vy = 12.5; c.gr = false; bang('jump'); c.on('spring'); } if (under.kind === 'dash' && clock > (c.boost || 0)) { c.boost = clock + 1.3; c.on('dash'); } if (under.kind !== 'fall') c.cp = under; if (under.kind === 'fall' && !under.t) under.t = clock; if (under.kind === 'goal' && c.state === 'run') { c.state = 'win'; c.tw = clock; c.ver.visible = false; c.on('escape'); } }
      else { me.y = ny; c.gr = false; }
      c.P.forEach(p => { if (p.kind === 'fall' && p.t && !p.gone && clock - p.t > .55) { p.vy = (p.vy || 0) - 14 * dt; p.m.position.y += p.vy * dt; if (p.face) p.face.position.y += p.vy * dt; if (clock - p.t > .7) p.gone = true; } else if (p.gone && p.m.position.y > -30) { p.vy -= 14 * dt; p.m.position.y += p.vy * dt; if (p.face) p.face.position.y += p.vy * dt; } });
      if (me.y < -7) { const p = c.cp; me.x = p.x; me.z = p.z; me.y = p.y + .2; me.vy = 0; bang('brk'); c.on('fall');   // 落ちたら最後に立った床から（その間にヴェリティが近づく）
        c.P.forEach(q => { if (q.kind === 'fall' && q.z < p.z && q.z > p.z - 20) { q.gone = false; q.t = 0; q.vy = 0; q.m.position.y = q.y - .2; if (q.face) q.face.position.y = q.y + .005; } }); }   /* 先の落ちる床は元に戻す（戻らないと向こうへ渡れず、必ずつかまっていた） */   // 落ちたら最後に立った床から（その間にヴェリティが近づく）
      // ヴェリティ：後ろから追ってくる。だんだん速く
      c.sp = c.endless ? Math.min(5.3, 3.2 + a * .018) : Math.min(4.05, 3.2 + a * .02); if (!(c.fx && clock < (c.fx['まって'] || 0))) c.vz -= c.sp * dt; c.vx += (me.x - c.vx) * Math.min(1, dt * 1.5); const near = c.vz - me.z;
      if (near > 14) c.vz = me.z + 14;   // 離れすぎない
      c.ver.position.set(c.vx, (c.cp ? c.cp.y : 0) - 1.2 + Math.abs(Math.sin(a * 5)) * .25, c.vz); c.ver.rotation.y = 0;
      if (c.talks.length && me.z < c.talks[0]) { c.talks.shift(); c.on('talk', CH_TALK[c.said++ % CH_TALK.length]); }
      if (near < 1.3 && c.fx && clock < (c.fx['にげろ'] || 0)) c.vz = me.z + 1.4;   // にげろ：つかまらない
      else if (near < 1.3) { c.state = 'caught'; c.tc = clock; c.on('caught'); }
      for (const p of c.P) if (!p.lc && p.z < me.z - 6 && p.z > me.z - 30) { p.lc = 1; if ((p.kind === 'norm' || p.kind === 'wide' || p.kind === 'dash' || p.kind === 'elev' || p.kind === 'conv') && !p.tile && Math.random() < .42) c.tile(p, CH_ALL[Math.floor(Math.random() * CH_ALL.length)]); }   // 前の床に、言葉の字をランダムに浮かべる
      if (c.endless) {
        const on = k => clock < (c.fx[k] || 0); c.ver.visible = !on('こわい');
        const hot = on('あぶない'); if (hot !== !!c.hot) { c.hot = hot; c.P.forEach(p => { if (p.kind === 'fall' || p.kind === 'sweep' || p.kind === 'blink' || p.kind === 'conv') p.m.material.emissive.setHex(hot ? 0x7a1010 : 0); if (p.pu) p.pu.m.material.emissive.setHex(hot ? 0x7a1010 : 0); if (p.bar) p.bar.material.emissive.setHex(hot ? 0x7a1010 : 0); }); c.walls.forEach(w => w.m.material.emissive.setHex(hot ? 0x7a1010 : 0)); }
        if (hot) { const k = .5 + .5 * Math.sin(clock * 10); c.P.forEach(p => { if (p.kind === 'fall' || p.kind === 'sweep' || p.kind === 'blink' || p.kind === 'conv') p.m.material.emissive.setRGB(.5 * k, .05, .05); }); } }
      if (c.endless) { if (me.z < c.zEnd() + 40) c.more(8);   // エンドレス：先をのばし、うしろの床は片づける
        for (let i = c.P.length - 1; i >= 1; i--) { const p = c.P[i]; if (p.z > me.z + 30 && p !== c.cp) { c.g.remove(p.m); if (p.face) c.g.remove(p.face); if (p.tile) c.g.remove(p.tile); if (p.deco) c.g.remove(p.deco); if (p.bar) c.g.remove(p.bar); if (p.pu) c.g.remove(p.pu.m); c.P.splice(i, 1); } }
        for (let i = c.walls.length - 1; i >= 0; i--) if (c.walls[i].z > me.z + 30) { c.g.remove(c.walls[i].m); c.walls.splice(i, 1); }
        c.best = Math.max(c.best, -me.z); c.on('prog', { p: 0, m: Math.floor(c.best), d: c.fx && clock < (c.fx['こわい'] || 0) ? 99 : Math.max(0, near) }); }
      else c.on('prog', { p: Math.max(0, Math.min(1, -me.z / -c.goal.z)), d: Math.max(0, near) });
      if (c.pl) { c.pl.position.set(me.x, me.y, me.z); c.pl.rotation.y = Math.PI + (l > .1 ? Math.atan2(mx, -my) : 0) * 0; const sw = l > .1 && c.gr ? Math.sin(me.bob) * .7 : c.gr ? 0 : -.6; c.pl.arms.forEach((m, i) => { m.rotation.x = i ? sw : -sw; m.rotation.z = 0; }); if (c.pl.legs) c.pl.legs.forEach((m, i) => { m.rotation.x = i ? -sw : sw; }); }
      cam.position.set(me.x, me.y + 1.45, me.z + .85); cam.lookAt(me.x, me.y + .1, me.z - 2.9);   // 一人称視点：少し下を向いて足もとの床が見えるように（うしろの様子は右上の小窓）
      { const f = c.foot || (c.foot = (() => { const m = new T.Mesh(new T.CircleGeometry(.2, 20), new T.MeshBasicMaterial({ color: 0x101418, transparent: true, opacity: .45, depthWrite: false })); m.rotation.x = -Math.PI / 2; c.g.add(m); return m; })());   // 足もとの影：どこに立つか・どこに降りるかがわかる
        const gp = c.P.filter(p => !p.gone && !p.off && Math.abs(me.x - p.x) < p.w / 2 + .05 && Math.abs(me.z - p.z) < p.d / 2 + .05 && p.y <= me.y + .05).sort((a, b) => b.y - a.y)[0];
        f.visible = !!gp; if (gp) f.position.set(me.x, gp.m.position.y + .21, me.z); }
    } else if (c.state === 'win') {
      const t = clock - c.tw; if (c.pl) { c.pl.position.y = me.y + Math.abs(Math.sin(t * 7)) * .35; c.pl.arms.forEach((m, i) => { m.rotation.x = -2.9; m.rotation.z = (i ? 1 : -1) * .3; }); } c.vz += 2 * dt; c.ver.position.z = c.vz;
      cam.position.set(me.x + Math.sin(t * .6) * 4, me.y + 2.4, me.z + Math.cos(t * .6) * 4); cam.lookAt(me.x, me.y + 1, me.z);
    } else if (c.state === 'caught') {   // つかまった：暗い空間で骸骨が踊る
      const t = clock - c.tc;
      if (t < 1) { c.ver.position.z += (me.z + .2 - c.ver.position.z) * Math.min(1, dt * 6); cam.position.set(me.x, me.y + 2, me.z + 3.5); cam.lookAt(c.ver.position.x, me.y + 2.5, c.ver.position.z); }
      else { if (!c.dark) { c.dark = new T.Group(); scene.add(c.dark); R.setClearColor(0x07060b, 1); c.g.visible = false; c.on('dark'); const fl = new T.Mesh(new T.CircleGeometry(6, 40), new T.MeshBasicMaterial({ color: 0x15121c })); fl.rotation.x = -Math.PI / 2; c.dark.add(fl); const sp = new T.Mesh(new T.CircleGeometry(2.6, 40), new T.MeshBasicMaterial({ color: 0x3b3550, transparent: true, opacity: .8 })); sp.rotation.x = -Math.PI / 2; sp.position.y = .01; c.dark.add(sp);
          c.sk = []; for (let k = 0; k < 6; k++) { const f = person(boneSkin()); const an = k / 6 * Math.PI * 2; f.position.set(Math.cos(an) * 2.4, 0, Math.sin(an) * 2.4); f.userData.an = an; c.dark.add(f); c.sk.push(f); }
          const me1 = person(o0skin() || boneSkin());   // 真ん中はプレイヤーのスキンのまま
          me1.position.set(0, 0, 0); me1.userData.an = 0; c.dark.add(me1); c.sk.push(me1); }
        c.sk.forEach((f, i) => { const an = f.userData.an + t * .6; if (i < 6) f.position.set(Math.cos(an) * 2.4, 0, Math.sin(an) * 2.4); emoAnim(f, 'skel', t + i * .13, 0, -an + Math.PI / 2 * (i < 6 ? 1 : 0)); });
        cam.position.set(Math.sin(t * .25) * 7.8, 3.2, Math.cos(t * .25) * 7.8); cam.lookAt(0, .8, 0);
      }
    }
    const fp = (c.state === 'run' || c.state === 'count' && c.cnt <= 1) && c.pl; if (fp) c.pl.visible = false;
    cam.updateMatrixWorld(); R.render(scene, cam); if (V.onFrame) V.onFrame(R.domElement);
    const bx = document.querySelector('#stage .chrear'); if (bx) bx.style.display = fp ? '' : 'none'; const box = fp && bx;
    if (box) {   // 右上の小窓：前に回ったカメラから、うしろ（ヴェリティ）を見る
      c.pl.visible = true; const rc = c.rc || (c.rc = new T.PerspectiveCamera(72, 4 / 3, .05, 300)), cv = R.domElement.getBoundingClientRect(), b = box.getBoundingClientRect();
      rc.position.set(me.x, me.y + 2.4, me.z - 3.6); rc.lookAt(me.x, me.y + 1.6, me.z + 6); rc.aspect = b.width / b.height; rc.updateProjectionMatrix(); if (MIR) { rc.projectionMatrix.elements[0] *= -1; rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert(); }   /* 本画面と同じく左右反転（しないとスプライトが裏向きで消える） */ rc.updateMatrixWorld();
      const pr = R.getPixelRatio(), sz = { x: R.domElement.width / pr, y: R.domElement.height / pr }, kx = sz.x / cv.width, ky = sz.y / cv.height, x = (b.left - cv.left) * kx, y = (cv.bottom - b.bottom) * ky, w = b.width * kx, h = b.height * ky; R.setScissorTest(true); R.setScissor(x, y, w, h); R.setViewport(x, y, w, h); R.render(scene, rc);
      R.setScissorTest(false); R.setViewport(0, 0, sz.x, sz.y);
    }
    if (!raf && CH) raf = requestAnimationFrame(loop);
  }
  const o0skin = () => CH && CH.skin;
  let BONE = null;
  function boneSkin() {   // 骸骨のスキン（自作）：白い骨と黒いすき間
    if (BONE) return BONE; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), W = '#e4e1d4', K = '#16141a';
    const R = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    Object.entries(Skin.BOX).forEach(([k, b]) => { const f = Skin.faces(b[0], b[1], b[2], b[3], b[4]);
      Object.entries(f).forEach(([n, [x, y, w, h]]) => {
        if (k === 'head') { R(W, x, y, w, h); if (n === 'front') { R(K, x + 1, y + 3, 2, 2); R(K, x + 5, y + 3, 2, 2); R(K, x + 3, y + 5, 2, 1); R(K, x + 1, y + 6, 6, 1); [2, 4].forEach(d => R(W, x + d, y + 6, 1, 1)); } return; }
        R(K, x, y, w, h);
        if (k === 'body') { if (n === 'front' || n === 'back') { R(W, x + w / 2 - 1, y, 2, h); [1, 3, 5].forEach(r => R(W, x + 1, y + r, w - 2, 1)); R(W, x + 1, y + h - 3, w - 2, 2); } else if (n === 'left' || n === 'right') [1, 3, 5].forEach(r => R(W, x, y + r, w, 1)); else R(W, x + w / 2 - 1, y + 1, 2, h - 2); return; }
        R(W, x + Math.floor(w / 2) - 1, y, 2, h); if (n !== 'top' && n !== 'bottom') { R(W, x, y + Math.floor(h / 2), w, 1); R(W, x, y + h - 1, w, 1); }   // 手足は細い骨
      }); });
    return (BONE = c);
  }
  function chaseEnd() { if (R) R.setClearColor(0, 0); if (!CH) return; drop(CH.g); if (CH.dark) drop(CH.dark); CH = null; if (world) world.visible = true; }
  // ===== ブロックの世界（v2.69、マイクラ式）=====
  // 回答者の部屋の床・左の壁・奥の壁を1マスのブロックにする。長押しでヒビが入って壊れ、落ちたブロックは拾って置ける。
  // 座標：ブロック (i, j, k) の中心は (ox+i+.5, j-.5, oz+k+.5)。j=0 が床（上面 y=0）、j<0 は壊せない岩盤（部屋の中だけ）。
  let VX = null, peekH = null, peekCr = null, peekM = null, peekAte = 0;
  const VXT = {   // 種類：色（ドット絵の元）・固さ（秒）
    grass: { top: '#6cbf3f', side: '#8b5a2b', hard: .45 }, dirt: { top: '#8b5a2b', side: '#8b5a2b', hard: .45 },
    stone: { top: '#9aa0a6', side: '#9aa0a6', hard: 1 }, plank: { top: '#c8a165', side: '#c8a165', hard: .7 }, brick: { top: '#b4553f', side: '#b4553f', hard: .9 }
  };
  function vxTex(kind, part) {   // 16×16 のドット絵（自作）
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'), t = VXT[kind], base = part === 'top' ? t.top : t.side;
    let s = (kind.length * 97 + (part === 'top' ? 13 : 7)) | 0; const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    g.fillStyle = base; g.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = r(); if (v < .22) { g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(x, y, 1, 1); } else if (v > .86) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y, 1, 1); } }
    if (kind === 'grass' && part === 'side') { g.fillStyle = t.top; g.fillRect(0, 0, 16, 4); for (let x = 0; x < 16; x++) if (r() < .5) g.fillRect(x, 4, 1, 1 + (r() < .4 ? 1 : 0)); }
    if (kind === 'plank') { g.fillStyle = 'rgba(80,50,20,.45)'; [3, 7, 11, 15].forEach(y => g.fillRect(0, y, 16, 1)); [[5, 0], [12, 4], [2, 8], [9, 12]].forEach(([x, y]) => g.fillRect(x, y, 1, 3)); }
    if (kind === 'brick') { g.fillStyle = 'rgba(230,220,210,.7)'; [3, 7, 11, 15].forEach(y => g.fillRect(0, y, 16, 1)); [[3, 0], [11, 0], [7, 4], [15, 4], [3, 8], [11, 8], [7, 12], [15, 12]].forEach(([x, y]) => g.fillRect(x, y, 1, 3)); }
    if (kind === 'stone') { g.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 0; k < 6; k++) { const x = Math.floor(r() * 14), y = Math.floor(r() * 14); g.fillRect(x, y, 2, 1); g.fillRect(x + 1, y + 1, 1, 1); } }
    const tx = new T.CanvasTexture(c); tx.magFilter = T.NearestFilter; tx.minFilter = T.NearestFilter; return tx;
  }
  function vxMats() {   // 種類ごとの材質（作った部屋のあいだは使い回す）
    const m = {}; for (const k in VXT) { const side = new T.MeshLambertMaterial({ map: vxTex(k, 'side') }), top = k === 'grass' || k === 'dirt' ? new T.MeshLambertMaterial({ map: vxTex(k, 'top') }) : side, bot = k === 'grass' ? new T.MeshLambertMaterial({ map: vxTex('dirt', 'side') }) : side; m[k] = [side, side, top, bot, side, side]; }
    const cc = document.createElement('canvas'); cc.width = cc.height = 16; const ct = new T.CanvasTexture(cc); ct.magFilter = ct.minFilter = T.NearestFilter;
    m.crack = new T.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false }); m.crackCv = cc; m.crackTx = ct; return m;
  }
  const VK = (i, j, k) => i + ',' + j + ',' + k;
  function vxInit(half, z0) {
    if (VX && VX.mats) VX.old = VX.mats;
    const mats = (VX && VX.mats) || vxMats(), geo = new T.BoxGeometry(1, 1, 1), nx = Math.round(half * 2), nk = 7;
    VX = { ox: -half, oz: z0, nx, nk, map: new Map(), mats, geo, inv: [], drops: [], hold: null, crack: null, ate: 0 };
    const crack = new T.Mesh(new T.BoxGeometry(1.004, 1.004, 1.004), mats.crack); crack.visible = false; crack.renderOrder = 3; world.add(crack); VX.crack = crack;
    for (let i = -1; i < nx; i++) for (let k = 0; k < nk; k++) vxSet(i, 0, k, k === nk - 1 || i < 0 ? 'stone' : 'grass');   // 床（壁の下は石）
    for (let j = 1; j <= 3; j++) { for (let k = 0; k < nk; k++) vxSet(-1, j, k, j === 3 ? 'plank' : 'brick'); for (let i = 0; i < nx; i++) vxSet(i, j, nk - 1, j === 3 ? 'plank' : 'brick'); }   // 左の壁・奥の壁
  }
  function vxSet(i, j, k, kind) {
    const key = VK(i, j, k); vxDel(i, j, k, true); if (!kind) return;
    const m = new T.Mesh(VX.geo, VX.mats[kind]); m.position.set(VX.ox + i + .5, j - .5, VX.oz + k + .5); world.add(m); VX.map.set(key, { kind, m });
  }
  function vxDel(i, j, k, quiet) { const key = VK(i, j, k), b = VX && VX.map.get(key); if (!b) return null; if (b.m.parent) b.m.parent.remove(b.m); VX.map.delete(key); return b; }
  const vxIn = (i, k) => VX && i >= -1 && i < VX.nx && k >= 0 && k < VX.nk;
  function vxSolid(i, j, k) { if (!VX) return false; if (VX.map.has(VK(i, j, k))) return true; return j <= -1 && vxIn(i, k); }
  function vxFoot(x, z, f) {   // 足もとのマス（体の幅 .28）
    const r = .28, out = []; for (const dx of [-r, r]) for (const dz of [-r, r]) { const i = Math.floor(x + dx - VX.ox), k = Math.floor(z + dz - VX.oz), key = i + ',' + k; if (!out.some(o => o.key === key)) out.push({ i, k, key }); } return out;
  }
  function vxGround(x, z, y) {   // 立っている所の高さ（ブロックの世界の外なら null）
    if (!VX) return null; const fs = vxFoot(x, z); if (!fs.some(f => vxIn(f.i, f.k))) return null; let g = -9;
    for (const f of fs) { if (!vxIn(f.i, f.k)) { g = Math.max(g, 0); continue; } for (let j = Math.floor(y + .05); j >= -1; j--) if (vxSolid(f.i, j, f.k)) { g = Math.max(g, j); break; } }
    return g;
  }
  function vxBlocked(x, z, y) {
    if (!VX) return false; const y0 = y + .05, y1 = y + 1.7;
    for (const f of vxFoot(x, z)) { if (!vxIn(f.i, f.k)) continue; for (let j = Math.floor(y0) + 1; j - 1 < y1; j++) if (vxSolid(f.i, j, f.k) && j > y0) return true; }
    return false;
  }
  function vxRay(cx, cy) {   // 画面の点から、目の先のブロックをたどる（ラスタ走査）。返り値：当たったブロックと、当たった面の向き
    if (!VX || !canvas) return null; const r = canvas.getBoundingClientRect(); let nx = ((cx - r.left) / r.width) * 2 - 1; const ny = -(((cy - r.top) / r.height) * 2 - 1); if (MIR) nx = -nx;
    cam.updateMatrixWorld(); const e = cam.matrixWorld.elements, th = Math.tan(cam.fov * Math.PI / 360), as = cam.aspect;
    const o = [e[12], e[13], e[14]]; let d = [-e[8] + e[0] * nx * th * as + e[4] * ny * th, -e[9] + e[1] * nx * th * as + e[5] * ny * th, -e[10] + e[2] * nx * th * as + e[6] * ny * th]; const L = Math.hypot(...d); d = d.map(v => v / L);
    const p = [o[0] - VX.ox, o[1] + 1, o[2] - VX.oz]; let c = p.map(Math.floor); const st = d.map(v => v > 0 ? 1 : -1), tD = d.map(v => Math.abs(1 / (v || 1e-9))), tM = p.map((v, a) => ((st[a] > 0 ? c[a] + 1 - v : v - c[a])) * tD[a]); let n = [0, 0, 0], t = 0;
    for (let s = 0; s < 40 && t < 6.5; s++) {
      const [i, j, k] = [c[0], c[1], c[2]]; if (s && vxSolid(i, j, k)) { if (j <= -1) return null; return { i, j, k, n: n.slice() }; }
      if (s && k < 0) return null;   // 棚のほう（ブロックの世界の外）で止まる
      const a = tM[0] < tM[1] ? (tM[0] < tM[2] ? 0 : 2) : (tM[1] < tM[2] ? 1 : 2); t = tM[a]; c[a] += st[a]; tM[a] += tD[a]; n = [0, 0, 0]; n[a] = -st[a];
    }
    return null;
  }
  function vxCrack(stage) {   // ヒビ（0〜1）
    const cv = VX.mats.crackCv, g = cv.getContext('2d'); g.clearRect(0, 0, 16, 16); g.fillStyle = 'rgba(0,0,0,.75)';
    const L = [[8, 8, 3, 2], [8, 8, 13, 4], [8, 8, 6, 14], [3, 2, 1, 6], [13, 4, 15, 9], [6, 14, 2, 12], [8, 8, 12, 13], [13, 4, 11, 0], [1, 6, 4, 9], [12, 13, 15, 15]], n = Math.ceil(stage * L.length);
    for (let q = 0; q < n; q++) { const [a, b, c2, d] = L[q], m = Math.max(Math.abs(c2 - a), Math.abs(d - b)); for (let s = 0; s <= m; s++) g.fillRect(Math.round(a + (c2 - a) * s / m), Math.round(b + (d - b) * s / m), 1, 1); }
    VX.mats.crackTx.needsUpdate = true;
  }
  function vxDrop(kind, x, y, z) { const m = new T.Mesh(VX.geo, VX.mats[kind]); m.scale.setScalar(.28); m.position.set(x, y, z); world.add(m); VX.drops.push({ kind, m, vy: 2.2, vx: (Math.random() - .5) * 1.4, vz: (Math.random() - .5) * 1.4, t: 0 }); }
  function vxBreak(h) {
    const b = vxDel(h.i, h.j, h.k); if (!b) return; const x = VX.ox + h.i + .5, y = h.j - .5, z = VX.oz + h.k + .5; burst(x, y, z, 1); bang('brk'); vxDrop(b.kind, x, y, z); VX.ate = performance.now();
    if (V.onBlock) V.onBlock('break', b.kind);
  }
  function vxStep(dt) {   // 長押しで壊す・落ちたブロックを拾う
    if (!VX) return false; let busy = false; const h = VX.hold;
    if (h && h.live && performance.now() - h.t0 > 160 && !(look && look.on)) {
      const hit = vxRay(h.x, h.y); if (!hit) { h.cur = null; VX.crack.visible = false; }
      else { if (!h.cur || h.cur.i !== hit.i || h.cur.j !== hit.j || h.cur.k !== hit.k) { h.cur = hit; h.p = 0; } const b = VX.map.get(VK(hit.i, hit.j, hit.k)); h.p += dt / VXT[b.kind].hard;
        VX.crack.position.set(VX.ox + hit.i + .5, hit.j - .5, VX.oz + hit.k + .5); VX.crack.visible = true; vxCrack(Math.min(1, h.p)); if (clock - (h.tk || 0) > .22) { h.tk = clock; bang('step'); swing = clock; }
        if (h.p >= 1) { vxBreak(hit); h.cur = null; h.p = 0; VX.crack.visible = false; } }
      VX.ate = performance.now(); busy = true;
    } else if (VX.crack.visible && !(h && h.live)) VX.crack.visible = false;
    for (let q = VX.drops.length - 1; q >= 0; q--) { const d = VX.drops[q]; d.t += dt; const m = d.m.position; const g = vxGround(m.x, m.z, m.y - .14); d.vy -= 14 * dt; m.x += d.vx * dt; m.z += d.vz * dt; m.y += d.vy * dt; d.vx *= Math.exp(-dt * 3); d.vz *= Math.exp(-dt * 3);
      const gy = (g == null ? 0 : g) + .14; if (m.y < gy) { m.y = gy; d.vy = 0; } d.m.rotation.y += dt * 2; busy = true;
      if (d.t > .5 && Math.hypot(m.x - me.x, m.z - me.z) < 1.3 && Math.abs(m.y - (me.y + .4)) < 1.6) { if (d.m.parent) d.m.parent.remove(d.m); VX.drops.splice(q, 1); VX.inv.push(d.kind); bang('put'); if (V.onBlock) V.onBlock('pick', d.kind, VX.inv.length); } }
    return busy;
  }
  function vxPlace(cx, cy) {   // タップした面に、拾ったブロックを置く
    if (!VX || !VX.inv.length) return false; const hit = vxRay(cx, cy); if (!hit) return false; const i = hit.i + hit.n[0], j = hit.j + hit.n[1], k = hit.k + hit.n[2];
    if (!vxIn(i, k) || j < 0 || j > 5 || vxSolid(i, j, k)) return false;
    const px = VX.ox + i + .5, pz = VX.oz + k + .5; if (Math.abs(px - me.x) < .78 && Math.abs(pz - me.z) < .78 && j > me.y && j - 1 < me.y + 1.7) return false;   // 自分の体の中には置けない
    const kind = VX.inv.pop(); vxSet(i, j, k, kind); bang('put'); burst(px, j - .5, pz, .4); if (V.onBlock) V.onBlock('place', kind, VX.inv.length); return true;
  }
  function build(n, shape, segs) {
    const keepR = riv && riv.p && live() ? [riv.p, riv.c] : null;   // オンラインのもう1人の回答者は、作り直しても残す（止まっていると位置が来ないので）
    if (world) drop(world); world = new T.Group(); scene.add(world); items = []; bits = []; jobs = []; door = []; help = null; setter = null; self = null; ghost = null; glow = null; aim = -1; rem = null; dash = []; base = 0; cheerT = -9; jumpT = 0; cut = null; faces = []; sink = null; emo = remo = null; if (gi) { gi = null; } pose = ''; rv = null; close = null; win = null; riv = null; ham = null; kn = { x: 0, z: 0 }; flatT = -9;
    const half = n / 2 + 1.5, z0 = -.95, back = 4.6, A = 0xd3d8dc, B = 0xaeb4ba, C = 0xbfc5ca, bx0 = half + .3, bw = 6.4, bx = bx0 + bw / 2;
    mItems = []; mAns = []; oAns = []; qAns = []; wideS = null; fallS = null; cfg = { shape: shape || 'line', segs: segs || null, top: false, n, half, back, bx, bx0, bx1: bx0 + bw, open: false, inBoss: false, s: 1, floor: -.36, z: z0 - .55, home: [0, 1.3, -9.9] };
    // 溝の手前の壁の下に、出題者側から掘った空間（答えのティが座る）。nw：幅、nh：高さ
    const room = (cx, w, s, floor, nw, nh) => {
      const z1 = z0 - s - .1, fl = box(w, 3, back - z0, A, cx, -1.5, (back + z0) / 2);   // 立つ足場
      const bk = box(w + .6, 6, .3, B, cx, 0, back + .15);
      const top = floor - .14, bot = top - nh, zf = z1 - .24, dep = Math.min(z0 - zf - .15, 1.25), zk = zf + dep, side = (w - nw) / 2;
      const col = (x0, x1, y0, y1, z0_, z1_, m) => { if (x1 - x0 > .001 && y1 - y0 > .001 && z1_ - z0_ > .001) box(x1 - x0, y1 - y0, z1_ - z0_, m, (x0 + x1) / 2, (y0 + y1) / 2, (z0_ + z1_) / 2); };
      const L = cx - w / 2, Rr = cx + w / 2, nl = cx - nw / 2, nr = cx + nw / 2;
      col(L, Rr, top, floor, z1, z0, C); col(L, Rr, Math.min(-3, bot - 2), bot, zf, z0, C);            // 溝の底の板・掘った空間より下
      col(L, nl, bot, top, zf, z0, B); col(nr, Rr, bot, top, zf, z0, B);             // 左右（内壁）
      col(nl, nr, bot, top, zk, z0, B);                                               // 奥の壁
      col(L, Rr, top, floor + .14, zf, z1, B);                                        // 手前の壁のふち（棚の前）
      box(nw, .04, dep, 0x9aa1a8, cx, top - .02, zf + dep / 2); box(nw, .03, dep, 0xc9ced3, cx, bot + .015, zf + dep / 2);   // 天井の陰と床
      box(nw, nh, .03, 0xb9bfc5, cx, (top + bot) / 2, zk - .015);
      return { z: z1 - .24, bot, mid: zf + dep * .55, nw, zf, fl, bk };
    };
    const ra = room(0, half * 2, 1, -.36, n + .3, 2.3), rb = room(bx, bw, 2.3, -.7, 2.6, 2.3), za = ra.z, zb = rb.z; cfg.nA = ra; cfg.nB = rb;
    const wall = (x, a, b, y0, y1) => box(.3, y1 - y0, b - a, B, x, (y0 + y1) / 2, (a + b) / 2);
    const lw = wall(-half - .15, za, back, -3, 3); wall(cfg.bx1 + .15, zb, back, -3, 3);
    VX = null;
    if (cfg.shape !== 'stack' && cfg.shape !== 'tower') {   // ブロックの世界：回答者の部屋の床・左の壁・奥の壁をブロックに（下は岩盤）
      ra.fl.scale.y = 2 / 3; ra.fl.position.y = -2; ra.bk.visible = false; lw.scale.z = (z0 - za) / (back - za); lw.position.z = (za + z0) / 2; vxInit(half, z0);
    }
    const wx = half + .15; wall(wx, zb, DZ, -3, 3); wall(wx, DZ + DW, back, -3, 3); wall(wx, DZ, DZ + DW, -3, 0); wall(wx, DZ, DZ + DW, DH, 3);
    for (let y = DH - 1; y >= 0; y--) for (let k = 0; k < DW; k++) { const o = box(.3, 1, 1, B, wx, y + .5, DZ + k + .5); o.n = door.length; const e = new T.LineSegments(new T.EdgesGeometry(o.geometry), new T.LineBasicMaterial({ color: 0x9aa0a6 })); o.add(e); door.push(o); }
    if (live()) {   // オンラインの出題者は、溝の向こうの床を歩く
      const x0 = -half - .3, w = cfg.bx1 + .3 - x0; box(w, .7, BRW, C, x0 + w / 2, BRY - .35, BRZ); cfg.zb = zb; cfg.home = isQ() ? [0, 0, 2.6] : [0, BRY, BRZ];   // 出題者は1人用と同じ距離の、棚と平行な幅1マスの橋に立つ
    } else box(half + bw + 12, .7, 1.8, C, (half + bw) / 2, .95, -10);   // 出題者の足場
    const up = 0;
    const cloud = new T.MeshBasicMaterial({ color: 0xffffff }); [[-9, 8, -22], [7, 10, -26], [16, 8, -14], [-17, 9, -8], [3, 11, -34], [-6, 9, 18], [13, 10, 16]].forEach(([x, y, z]) => { box(5, .6, 2.4, cloud, x, y, z); box(3, .6, 2, cloud, x + 2.2, y, z + 1.6); });
    box(2.6, 2.6, .1, new T.MeshBasicMaterial({ color: 0xfffbe6 }), 15, 19, -42);
    const cell = cellAt = (x, s, floor, z) => { const g = new T.Group(), e = new T.BoxGeometry(s * .94, s * .94, s * .94), f = new T.LineSegments(new T.EdgesGeometry(e), new T.LineBasicMaterial({ color: 0x23262c })); e.dispose(); g.position.set(x, floor, z); f.position.y = s * .48; g.add(f); world.add(g); return { g, f, o: null, k: '', pop: 0, s }; };
    // 長い棚の形：line＝まっすぐ、stairs＝階段（右へ上がる）、tower＝2列の縦タワー（下から積む）
    const sx = x => MIR ? -x : x, at = i => cfg.shape === 'stairs' ? [sx(i - (n - 1) / 2), -.36 + i * .34] : cfg.shape === 'tower' ? [sx((i % 2) - .5), -.36 + Math.floor(i / 2) * 1.02] : cfg.shape === 'stack' ? [0, -.36 + i * 1.02] : [sx(i - (n - 1) / 2), -.36 + up];
    for (let i = 0; i < n; i++) { const [x, y] = at(i); items.push(cell(x, 1, y, z0 - .55)); if (cfg.shape === 'stairs' && i) box(1, i * .34, 1, i % 2 ? B : C, x, -.36 + i * .17, z0 - .55); }
    cfg.pil = null; cfg.pad = null; cfg.room = { half, z0, back };
    if (cfg.shape === 'stack') {   // ダイエット回：縦1列の細い棚に下から積む（動画どおり）。背面は回答者がわ、出題者がわが開いている
      const h = n * 1.02; box(2.8, h + .2, .12, B, -.75, -.36 + h / 2, z0 + .02);   // 背面（回答者がわ）。答えのタワーの後ろまで
      box(.1, h + .2, 1.1, B, -.7, -.36 + h / 2, z0 - .55); box(.1, h + .2, 1.1, B, -2.05, -.36 + h / 2, z0 - .55);   // 答えのタワーの左右の壁（回答者から見えない）
      cfg.acol = { x: -1.37, z: z0 - .55 };
      // 立てるのはタワーの真横の足場だけ。ほかはマグマ（乗ったら足場に戻される）
      cfg.pilX = half - .55; const xa = .72, xb = cfg.pilX - .5, PX = (xa + xb) / 2, PZ = z0 - .55; box(half * 2, .02, back - z0, new T.MeshBasicMaterial({ color: 0xff5a14 }), 0, .012, (back + z0) / 2);
      box(xb - xa, .42, 1, A, PX, -.15, PZ); cfg.pad = { x: PX, z: PZ, rx: (xb - xa) / 2 - .05, rz: .42 };   // 幅1マスの足場を横に（縦の棚と三色の柱の間）   // 溝の中、タワーと三色の柱の間の足場
      cfg.run = null; if (st && st.run) runCourse(half, back, PX, PZ);   // 6 ダイエット回の前半：マグマ渡り
    }
    if (cfg.shape === 'tower') { const h = Math.ceil(n / 2) * 1.02; box(2.3, h + .2, .12, B, 0, -.36 + h / 2, z0 - 1.12); for (let k = 1; k < Math.ceil(n / 2); k++) box(2.3, .06, 1, C, 0, -.36 + k * 1.02 - .03, z0 - .55); }
    if (false && cfg.segs) cfg.segs.forEach(sg => { const p = items[sg.from].g.position, tw = cfg.shape === 'tower'; label(sg.name, tw ? -2.2 : p.x + (Math.min(sg.to, n - 1) - sg.from) / 2, tw ? p.y + .5 : p.y + 1.5, z0 - .55); });   // ジャンルが変わるところに札
    bossItem = cell(bx, 2.3, -.7, z0 - 1.2);
    // 先にシェーダーを作っておく（あとで初めて出る半透明の見本・箱のキャラで止まらないように）。床の下に置く
    { const w = new T.Group(); w.position.set(0, -40, 0); ['gaiety', 'potato'].forEach(id => { if (!Chars.BY[id]) return; const a = figure(id, 0, 1), b = figure(id, 0, 1); b.traverse(m => { if (m.material) { m.material.transparent = true; m.material.opacity *= .42; m.material.alphaTest = .02; m.material.depthWrite = false; } }); w.add(a, b); }); world.add(w); }
    // はじめは、全部のマスが入るところまで下がって立つ（多いときは歩いて見る）
    const far = (n / 2 + .15) / (Math.tan(FOV * RAD / 2) * cam.aspect) + cfg.z;
    okPos = null; Object.assign(me, { x: (MIR ? -side : side) * Math.min(1.1, half - 1.2), y: 0, vy: 0, z: Math.max(1.3, Math.min(back - .5, far)), yaw: 0, pitch: -.24 });
    if (cfg.shape === 'tower') Object.assign(me, { z: back - .5, pitch: .12 }); else if (cfg.run) { const b = cfg.run.blocks[0], S = cfg.run.S; Object.assign(me, { x: S.x, z: S.z, yaw: Math.atan2(-(b.x - S.x), -(b.z - S.z)), pitch: -.3, y: 0 }); } else if (cfg.pad) Object.assign(me, { x: cfg.pad.x - cfg.pad.rx + .55, z: cfg.pad.z, yaw: -Math.atan2(-1, 0), pitch: .12, y: 0 }); else if (cfg.shape === 'stairs') me.pitch = -.08;
    if (isQ()) Object.assign(me, { x: 0, z: live() ? BRZ : Math.max(-8.2, Math.min(-5, 2 * cfg.z - far)), yaw: Math.PI, pitch: live() ? -.34 : -.2 }); proj();
    if (keepR) { riv = { o: person(keepR[1]), c: keepR[1], flatT: -9, punch: -9, p: keepR[0] }; world.add(riv.o); riv.o.position.set(keepR[0][0], 0, keepR[0][2]); }
  }
  const list = () => cfg.inBoss ? [bossItem] : cfg.duel ? (cfg.dv ? items : mItems) : items;   // 対面：ふだんは手前の棚に置く。聞かれたら向こうの棚を壊す
  // 対面：自分の陣地の棚（相手の予想が来る）と、その足もとの自分の答え。相手は向こうの陣地にいて、こちらには来られない
  // 動画のように：2人とも自分の台の上に立ち、向かい合う。台の前の上の棚に相手が予想を置き、下の段にその台の人の答えが並ぶ
  const MZ = .55, DH0 = .7;   // MZ：自分の台の上の棚、DH0：台の高さ
  let mItems = [], mAns = [], oAns = [], qAns = [];
  function duelBuild(n) {
    const half = cfg.half, w = half * 2, A = 0xd3d8dc, B = 0xc4c9ce, C = 0xaeb4ba;
    items.forEach(it => { it.g.position.y += UP; });   // 相手の台：上の棚に自分の予想、下の段（溝）に相手の答え
    box(w, .22, .5, C, 0, -.36 + UP - .11, cfg.z - .25);   // 相手の台の上の棚（奥にずらして、下の段の答えが見えるように）
    box(w, DH0, 2.4, B, 0, DH0 / 2, -3.25);   // 相手が立つ台
    box(w + .6, 3.4, .3, A, 0, 1.7, -4.6); box(.3, 3.4, 2.9, A, -half - .15, 1.7, -3.2); box(.3, 3.4, 2.9, A, half + .15, 1.7, -3.2);   // 相手の台をかこむ壁
    box(w, .66, .9, C, 0, .33, MZ); box(w, DH0, 3.5, B, 0, DH0 / 2, 2.75);   // 自分の台と、その前の棚
    box(w + .6, 3.4, .3, A, 0, 1.7, 4.65); box(.3, 3.4, 3.8, A, -half - .15, 1.7, 2.75); box(.3, 3.4, 3.8, A, half + .15, 1.7, 2.75);
    mItems = []; for (let i = 0; i < n; i++) mItems.push(cellAt((MIR ? -1 : 1) * (i - (n - 1) / 2), .86, .66, MZ));
    cfg.duel = true; cfg.home = [0, DH0, -3.3]; Object.assign(me, { x: 0, z: 2.3, yaw: 0, pitch: -.42 });
  }
  let cellAt = null;

  /* state: { row:[{id,v,semi}], boss:null|{id,v,semi}, hold, helper, skins:{a,q}, canPut } */
  function sync(s) {
    if (!ok()) return; st = s;
    if (!cfg || cfg.n !== s.row.length || cfg.shape !== (s.shape || 'line') || s.fresh || (cfg.inBoss && !s.boss)) { build(s.row.length, s.shape, s.segs); try { R.compile(scene, cam); } catch (_) { } }   // 作り直したら、シェーダーを先にまとめて用意
    if (s.far && !cfg.far && !cfg.inBoss) { cfg.far = true; Object.assign(me, { x: 0, z: -2.4, yaw: Math.PI, pitch: -.3 }); }   // 回答者どうし向かい合う：棚の向こう側に立つ
    if (s.boss && !cfg.inBoss) { open1(); cfg.inBoss = true; cfg.far = false; if (isQ()) { dash = [{ x: cfg.bx, z: -8, yaw: Math.PI, pitch: -.12 }]; } else if (me.x < cfg.bx0) Object.assign(me, { x: cfg.bx, z: 3, yaw: 0, pitch: -.16 }); else { const p = bossItem.g.position; turn = { yaw: -Math.atan2(p.x - me.x, me.z - p.z), pitch: -.16, t: clock + 1.4 }; }   // 歩いて入ったら、マスの方を向く
      cfg.home = live() ? (isQ() ? [cfg.bx, 0, 3] : [cfg.bx, 0, -7]) : [cfg.bx, 1.3, -9.9]; if (help) { drop(help.o); help = null; } }
    const set = (it, x, quiet) => {
      const k = x.id ? x.id + '.' + (x.id === 'randomity' ? x.v : 0) : '';
      if (k !== it.k) { if (it.o) drop(it.o); it.o = null; it.k = k; if (x.id) { it.o = figure(x.id, x.v, it.s * .92); it.g.add(it.o); it.pop = clock; if (!quiet) { if (isQ()) hitT = clock; else swing = clock; } kill(it); } }
      it.off = !!x.off; it.g.visible = !x.off; if (x.off) return; it.bad = !!x.bad; it.f.visible = !x.id || x.semi || x.bad || x.good; it.f.material.color.set(x.bad ? 0xff2020 : x.good ? 0x12b347 : x.semi ? 0xff8a1f : 0x23262c);
    };
    if (s.top && (cfg.tierN || 1) < (s.tierN || 2)) {   // 2段目：作り直さずに（視点もそのまま）、当てた1段目はその場に残し、マスだけ真上へ上げる
      cfg.top = true; cfg.tierN = s.tierN || 2;
      if (cfg.tierN > 2 && VX) { const j = cfg.tierN - 2; for (let i = 0; i < VX.nx; i++) for (let k = 0; k < VX.nk - 1; k++) if (!vxSolid(i, j, k)) vxSet(i, j, k, 'plank'); if (me.y < j) { me.y = j; me.vy = 3; } }   /* ブロックの世界：床に1段ぶん板を積んで登る */
      else if (cfg.tierN > 2 && cfg.room) { const R = cfg.room, h = UP * (cfg.tierN - 2), d = R.back - R.z0 + .2;   /* 3段目から：床が1段ぶん上がり、回答者は登る（動画2125：答えを積んで登る） */
        if (!cfg.slab) { cfg.slab = new T.Mesh(new T.BoxGeometry(R.half * 2 - .4, 1, d), new T.MeshLambertMaterial({ color: 0xc9ccd0 })); cfg.slab.position.set(0, 0, (R.z0 + R.back) / 2 + .1); world.add(cfg.slab); }
        cfg.slab.scale.y = h; cfg.slab.position.y = h / 2; cfg.fy = h; if (gnd() > me.y) me.vy = 6.4; } items.forEach((it, i) => { const x = s.top[i]; if (it.o) { drop(it.o); it.o = null; it.k = ''; } if (!x || !x.id || !Chars.BY[x.id]) { it.g.position.y += UP; return; } const o = figure(x.id, x.v, .92); o.position.set(it.g.position.x, it.g.position.y, it.g.position.z); world.add(o); it.g.position.y += UP; });   /* 2段目は1段目の真上（間に棚・台なし） */
    }
    if (s.duel && !cfg.duel) duelBuild(s.row.length);
    if (s.duel) {
      cfg.dv = !!s.duel.view; s.duel.row.forEach((x, i) => set(items[i], x || {}, s.first));
      const k = s.duel.ans.map(x => x.id + x.v).join();
      if (k !== cfg.ansK) { cfg.ansK = k; mAns.forEach(drop); mAns = [].map((x, i) => { const o = figure(x.id, x.v, .8); o.position.set((MIR ? -1 : 1) * (i - (s.row.length - 1) / 2), 0, MZ - .8); o.rotation.y = Math.PI; world.add(o); return o; }); }   // 自分の答え：台の下の段（相手から見える）
      const k2 = (s.duel.opp || []).map(x => x.id + x.v).join();
      if (k2 !== cfg.oppK) { cfg.oppK = k2; oAns.forEach(drop); oAns = (s.duel.opp || []).map((x, i) => { const p = items[i].g.position, o = figure(x.id, x.v, .92); o.position.set(p.x, p.y - UP, p.z); world.add(o); return o; }); }   // 相手の答え：相手の台の下の段
    }
    if (s.tries && cfg.shape === 'stack') pillar(s.tries.left, s.tries.max, s.tries.top);
    if (cfg.acol && s.acol) { const k4 = s.acol.map(x => x.id + x.v).join(); if (k4 !== cfg.acol.k) { cfg.acol.k = k4; (cfg.acol.o || []).forEach(drop); cfg.acol.o = s.acol.map((x, i) => { const o = figure(x.id, x.v, .92); o.position.set(cfg.acol.x, -.36 + i * 1.02 + .02, cfg.acol.z); world.add(o); return o; }); } }   // 答えのタワー（出題者がわから見える）
    if (isQ()) {   // 出題者：答えは棚の下（溝の手前の壁）に並べて見せる
      const qr = s.qans && Array.isArray(s.qans[0]) ? s.qans : [s.qans || []], k3 = qr.map(r => r.map(x => x ? x.id + x.v : '-').join()).join('/') + '|' + (s.qlast ? s.qlast.id + s.qlast.v : '') + (cfg.top ? 't' : '');
      if (k3 !== cfg.qaK) { cfg.qaK = k3; qAns.forEach(drop); qAns = [];
        const two = qr.length > 1, nb = cfg.nA;   // 2段あるときは、掘った空間に板を渡して上に2段目（上の段差の棚）、下に1段目
        // 2段あるときは、1段目の答えの上に2段目の答えをそのまま積む（間に棚はなし。原作どおりギチギチ）
        qr.forEach((row, k) => row.forEach((x, i) => { const it = items[i]; if (!it || !x || !x.id) return; const o = figure(x.id, x.v, 1.06); o.position.set(it.g.position.x, two && k === 1 ? nb.bot + 1.05 : nb.bot + .02, nb.zf + .5); world.add(o); qAns.push(o); }));
        if (s.qlast && s.qlast.id) { const o = figure(s.qlast.id, s.qlast.v || 0, 2.1); o.position.set(cfg.bx, cfg.nB.bot + .03, cfg.nB.mid); world.add(o); qAns.push(o); } wake(200); }
    }
    s.row.forEach((x, i) => set((s.duel ? mItems : items)[i], x, s.first)); if (s.boss) set(bossItem, s.boss, s.first);
    { const k = (s.odai || []).join(); if (k !== cfg.odaiK) { cfg.odaiK = k; (cfg.odaiO || []).forEach(drop); cfg.odaiO = (s.odai || []).map((id, i) => { if (!id || !items[i]) return null; const p = items[i].g.position, o = figure(id, 0, .62); o.position.set(p.x, p.y + 1.15, p.z); world.add(o); return o; }).filter(Boolean); } }   // 反対ギミック：マスの上にお題を小さく
    const mine = isQ() ? s.skins.q : s.skins.a, yours = isQ() ? s.skins.a : s.skins.q;   // setter：向こうに見える相手（1人用では出題者）
    if (!hand || hand.skin !== mine) makeHand(mine);
    if (!setter || setter.skin !== yours || setter.hostK !== (s.host || null)) { const p = setter ? setter.position.toArray() : cfg.home; if (setter) drop(setter); setter = person(yours); setter.position.set(...p); world.add(setter); setter.hostK = s.host || null;
      if (s.host && !isQ()) { setter.children.forEach(c => { c.visible = false; }); const f = figure(s.host, 0, 1.5); f.position.y = .05; setter.add(f); } }   /* ティが出題者：人の体を隠して、そのティが立つ */
    if (isQ()) { if (s.hold && setter.k !== s.hold) { if (!setter.held) { setter.held = new T.Sprite(new T.SpriteMaterial({ alphaTest: .04 })); setter.held.scale.setScalar(.5); setter.held.position.set(-.38, 1, .62); setter.add(setter.held); } setter.k = s.hold; setter.held.material.map = texture(s.hold, 0); setter.held.material.needsUpdate = true; } }
    hand.held.visible = !isQ();
    if (!isQ() && hand.k !== s.hold) { hand.k = s.hold; if (s.hold === '_blk' || !s.hold) hand.held.visible = false; else { hand.held.visible = true; hand.held.material.map = texture(s.hold, 0); hand.held.material.needsUpdate = true; } }   // ブロックを選んでいるときは、手にキャラを持たない
    if (!s.helper) { if (help) { drop(help.o); help = null; } } else if (!help || help.k !== s.helper) { if (help) drop(help.o); help = { k: s.helper, o: figure(s.helper, 0, s.helper === 'obesity' ? 1.25 : .85) }; help.o.position.set(cfg.inBoss ? cfg.bx + 2.1 : Math.min(cfg.half - .7, cfg.n / 2 + .55), 0, -.35); world.add(help.o); }
    wake(700);
  }
  // こわされる前に同じマスへ置いたら、残っている古いキャラはすぐ消す
  function kill(it) { for (let i = bits.length - 1; i >= 0; i--) if (bits[i].it === it) { drop(bits[i].o); bits.splice(i, 1); } jobs = jobs.filter(j => j.it !== it); }
  const open1 = () => { door.forEach(drop); door = []; cfg.open = true; };
  // 出題者の仕事：近くまで飛んできて、1つずつこわし、もどる
  const work = (pos, at, run, it) => jobs.push({ pos, at, run, it });
  // エモートの動き（a：始まってからの秒）
  let skelMat = null;
  function skel(fig, on) { fig.traverse(m => { if (!m.isMesh) return; if (on) { if (!m.userData.mat0) m.userData.mat0 = m.material; m.material = skelMat = skelMat || new T.MeshLambertMaterial({ color: 0xf2f2ea }); } else if (m.userData.mat0) { m.material = m.userData.mat0; delete m.userData.mat0; } }); }
  function emoAnim(f, k, a, y0, yaw) {
    if (!f || !f.arms) return; const s = Math.sin(a * 8), A = f.arms, Lg = f.legs; let y = 0, rz = 0, ry = yaw;
    A.forEach(m => { m.rotation.set(0, 0, 0); }); Lg.forEach(m => { m.rotation.set(0, 0, 0); }); if (f.head) f.head.rotation.set(0, 0, 0);
    if (k === 'dance') { rz = s * .15; y = Math.abs(s) * .12; A[0].rotation.x = -2.6 + s * .5; A[1].rotation.x = -2.6 - s * .5; Lg[0].rotation.x = s * .4; Lg[1].rotation.x = -s * .4; }
    else if (k === 'disco') { const up = Math.sin(a * 5) > 0; A[0].rotation.set(up ? -2.8 : -.4, 0, up ? -.5 : 0); A[1].rotation.set(up ? -.4 : -2.8, 0, up ? 0 : .5); rz = Math.sin(a * 5) * .12; y = Math.abs(Math.sin(a * 10)) * .06; }
    else if (k === 'taunt') { ry += Math.PI; y = Math.abs(Math.sin(a * 12)) * .1; rz = Math.sin(a * 12) * .1; A[0].rotation.x = A[1].rotation.x = .6; }
    else if (k === 'lol') { A[0].rotation.x = -1.57; A[1].rotation.set(-.6, 0, .6); y = Math.abs(Math.sin(a * 22)) * .04; if (f.head) f.head.rotation.x = -.35; rz = Math.sin(a * 22) * .04; }
    else if (k === 'cry') { A[0].rotation.set(-2.1, 0, .5); A[1].rotation.set(-2.1, 0, -.5); if (f.head) f.head.rotation.x = .35; rz = Math.sin(a * 30) * .03; }
    else if (k === 'cheer') { A[0].rotation.x = -2.6 - Math.max(0, Math.sin(a * 9)) * .5; A[1].rotation.set(-.3, 0, .3); y = a < .5 ? Math.sin(a / .5 * Math.PI) * .5 : 0; }
    else if (k === 'skel') { const st = Math.floor(a * 7); A[0].rotation.set(-1.5 - (st % 3) * .6, 0, -(st % 2) * .8); A[1].rotation.set(-.5 - ((st + 1) % 3) * .7, 0, (st % 2) * .8); Lg[st % 2].rotation.x = -.8; if (f.head) f.head.rotation.z = (st % 2 ? .3 : -.3); y = st % 2 ? .08 : 0; }
    else if (k === 'spin') { ry += a * 12; A[0].rotation.z = -1.5; A[1].rotation.z = 1.5; y = .05; }
    f.position.y = y0 + y; f.rotation.set(0, ry, rz);
  }
  // 20 リアクション顔：キャラの頭の上に出す表情（自作の絵）。smile=当たり、trouble=はずれ、scared=壊される直前、smug=最後の1体
  const FACE = {};
  function faceTex(k) {
    if (FACE[k]) return FACE[k];
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), L = (w, col) => { x.lineWidth = w; x.strokeStyle = col || '#222'; x.lineCap = 'round'; };
    x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.arc(64, 60, 52, 0, 7); x.fill(); x.beginPath(); x.moveTo(52, 108); x.lineTo(64, 126); x.lineTo(76, 108); x.fill();   // 吹き出し
    x.fillStyle = k === 'scared' ? '#bfe1ff' : k === 'trouble' ? '#ffe39a' : '#ffd60a'; x.beginPath(); x.arc(64, 60, 40, 0, 7); x.fill(); L(4); x.stroke();
    if (k === 'smile') { L(5); x.beginPath(); x.arc(48, 56, 7, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); x.beginPath(); x.arc(80, 56, 7, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); x.fillStyle = '#c2185b'; x.beginPath(); x.arc(64, 68, 18, 0, Math.PI); x.fill(); x.stroke(); x.fillStyle = 'rgba(255,90,120,.5)'; x.beginPath(); x.arc(38, 72, 7, 0, 7); x.arc(90, 72, 7, 0, 7); x.fill(); }
    if (k === 'trouble') { L(4); x.beginPath(); x.moveTo(38, 42); x.lineTo(54, 48); x.moveTo(90, 42); x.lineTo(74, 48); x.stroke(); x.fillStyle = '#222'; x.beginPath(); x.arc(48, 58, 5, 0, 7); x.arc(80, 58, 5, 0, 7); x.fill(); L(4); x.beginPath(); x.moveTo(46, 82); x.quadraticCurveTo(55, 74, 64, 82); x.quadraticCurveTo(73, 90, 82, 82); x.stroke(); x.fillStyle = '#4fc3f7'; x.beginPath(); x.moveTo(98, 34); x.quadraticCurveTo(108, 52, 98, 56); x.quadraticCurveTo(88, 52, 98, 34); x.fill(); }
    if (k === 'scared') { x.fillStyle = '#fff'; x.beginPath(); x.arc(48, 54, 11, 0, 7); x.arc(80, 54, 11, 0, 7); x.fill(); L(3); x.beginPath(); x.arc(48, 54, 11, 0, 7); x.stroke(); x.beginPath(); x.arc(80, 54, 11, 0, 7); x.stroke(); x.fillStyle = '#222'; x.beginPath(); x.arc(48, 55, 4, 0, 7); x.arc(80, 55, 4, 0, 7); x.fill(); x.beginPath(); x.ellipse(64, 84, 9, 12, 0, 0, 7); x.fill(); L(3, '#3a6ea5'); for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(40 + i * 14, 22); x.lineTo(40 + i * 14, 34); x.stroke(); } }
    if (k === 'smug') { L(5); x.beginPath(); x.moveTo(38, 56); x.lineTo(58, 56); x.moveTo(70, 56); x.lineTo(90, 56); x.stroke(); L(3); x.beginPath(); x.moveTo(36, 44); x.lineTo(58, 40); x.moveTo(70, 40); x.lineTo(92, 44); x.stroke(); L(5); x.beginPath(); x.moveTo(46, 76); x.quadraticCurveTo(70, 88, 86, 70); x.stroke(); x.fillStyle = '#ffd60a'; [[104, 22], [18, 30]].forEach(([a, b]) => { x.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 4 : 11, t = i / 8 * Math.PI * 2; x.lineTo(a + Math.cos(t) * r, b + Math.sin(t) * r); } x.fill(); }); }
    return FACE[k] = new T.CanvasTexture(c);
  }
  let faces = [];
  function react(obj, k, dur, s, shake) {
    if (!obj || still()) return; faces = faces.filter(f => { if (f.obj === obj) { obj.remove(f.sp); f.sp.material.dispose(); return false; } return true; });
    const sp = new T.Sprite(new T.SpriteMaterial({ map: faceTex(k), depthTest: false, transparent: true })); sp.renderOrder = 9; sp.scale.set(.62, .62, 1); const y0 = s + .3; sp.position.set(0, y0, 0); obj.add(sp);
    faces.push({ sp, obj, k, t0: clock, t1: clock + dur, y0, shake }); wake(dur * 1000 + 200);
  }
  function faceLoop() {
    faces = faces.filter(f => {
      const a = clock - f.t0; if (clock > f.t1 || !f.obj.parent) { f.obj.remove(f.sp); f.sp.material.dispose(); if (f.shake) f.obj.position.x = f.x0 || 0; return false; }
      const pop = Math.min(1, a / .18); f.sp.scale.set(.62 * pop, .62 * pop, 1);
      if (f.k === 'smile') f.sp.position.y = f.y0 + Math.abs(Math.sin(a * 9)) * .1;
      else if (f.k === 'trouble') f.sp.material.rotation = Math.sin(a * 6) * .18;
      else if (f.k === 'scared') { f.sp.position.x = Math.sin(a * 55) * .025; if (f.shake) { if (f.x0 == null) f.x0 = f.obj.position.x; f.obj.position.x = f.x0 + Math.sin(a * 60) * .03; } }
      else if (f.k === 'smug') f.sp.scale.set(.66 + Math.sin(a * 4) * .05, .66 + Math.sin(a * 4) * .05, 1);
      return true;
    });
    if (faces.length) awake = Math.max(awake, performance.now() + 100);
  }
  function breaks(a) {
    if (!ok() || !a.length) return;
    const gap = Math.min(.36, 2.6 / a.length), L = list(); let t = Math.max(clock, ...jobs.map(j => j.at)) + (still() ? .1 : .55);
    a.forEach(({ i, id, v: va }, k) => {
      const it = L[i]; if (!it) return; const o = figure(id, va, it.s * .92), p = it.g.position; it.g.add(o); const b = { o, it, ghost: true }; bits.push(b); react(o, 'scared', t + k * gap - clock + .2, it.s * .92, true);   // 壊される直前はおびえる
      work([p.x, p.y + .25, p.z - it.s * .5 - .75], t + k * gap, () => { const n = bits.indexOf(b); if (n >= 0) { bits.splice(n, 1); drop(o); } burst(p.x, p.y, p.z, it.s); bang('brk'); if (V.onBroke) V.onBroke(id); }, it);
    });
    wake((t - clock + a.length * gap + 1.6) * 1000);
  }
  const lookDoor = () => { if (cfg && !isQ()) { turn = { yaw: -Math.atan2(cfg.half - me.x, -(DZ + DW / 2 - me.z)), pitch: -.06, t: clock + 1.4 }; wake(1800); } };
  // 隣の部屋との壁を、出題者がこわす
  function wall(done) {
    if (!ok() || !cfg || cfg.open) return done();
    lookDoor(); const t = clock + .9;
    door.slice().forEach((o, k) => { const p = o.position.clone(); work([cfg.half - .95, Math.max(0, p.y - 1), p.z], t + k * .3, () => { door = door.filter(x => x !== o); drop(o); burst(p.x, p.y - .5, p.z, 1); bang('brk'); }); });
    const end = t + door.length * .3 + .1; work([cfg.half - .95, .2, DZ + .5], end, () => { cfg.open = true; if (!live()) cfg.home = [cfg.bx, 1.3, -9.9]; done(); }); wake((end - clock + 2.5) * 1000);
  }
  /* オンライン：1つずつこわす */
  function crack(i) { const it = cfg && list()[i]; if (!it) return; const p = it.g.position; burst(p.x, p.y, p.z, it.s); bang('brk'); if (cfg.duel) swing = clock; else if (!isQ()) hitT = clock; wake(1200); }
  function chip(n) { const o = door.find(x => x.n === n); if (!o) return; const p = o.position.clone(); door = door.filter(x => x !== o); drop(o); burst(p.x, p.y - .5, p.z, 1); bang('brk'); if (!isQ()) hitT = clock; if (!door.length) cfg.open = true; wake(1200); }
  // 出題者が近づいて殴る。着いたら run を呼ぶ
  const toward = (x, y, z, f) => ({ yaw: -Math.atan2(x - f.x, f.z - z), pitch: Math.max(-.9, Math.atan2(y - EYE - base, Math.hypot(x - f.x, z - f.z))) });
  function strike(i, run) {
    const it = cfg && list()[i]; if (!it || dash.some(d => d.it === it)) return; const p = it.g.position, reach = it.s * .5 + 1.4, side = me.z > p.z ? 1 : -1, near1 = Math.hypot(me.x - p.x, me.z - p.z) < reach + 1.1, to = isQ() && live() ? { x: Math.max(-cfg.half + .4, Math.min(cfg.bx1 - .4, p.x)), z: me.z } : near1 && !dash.length ? { x: me.x, z: me.z } : { x: p.x, z: p.z + side * reach };   // オンラインの出題者は橋の上から届く（横に動くだけ）
    dash.push({ it, ...to, ...toward(p.x, p.y + it.s * .4, p.z, to), hit: true, run }); wake(2500);
  }
  function strikeDoor(run) {
    const o = door.find(x => !dash.some(d => d.it === x)); if (!o) return; const p = o.position, to = isQ() && live() ? { x: cfg.half - .5, z: me.z } : { x: cfg.half - 1.9, z: Math.max(1.4, Math.min(3.6, p.z)) };
    dash.push({ it: o, ...to, ...toward(p.x, p.y, p.z, to), hit: true, run: () => run(o.n) }); wake(2500);
  }
  // 登録で「ドッカーン！」：赤と黄色の破片を大きく飛ばす
  const FIRE = [0xff3b1f, 0xffc21a, 0xff7a00, 0xffffff].map(c => new T.MeshBasicMaterial({ color: c }));
  function boomAt(x, y, z) { if (still()) return; for (let k = 0; k < 22; k++) { const q = .08 + Math.random() * .14, m = box(q, q, q, FIRE[k % 4], x + (Math.random() - .5) * .6, y, z + (Math.random() - .5) * .6); bits.push({ o: m, t: clock + .9, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 3 }); } wake(1000); }   // マグマに落ちて燃える
  function boom(i) {
    if (!cfg || still()) return; const it = i === 'boss' ? bossItem : list()[i]; if (!it) return; const p = it.g.position, s = it.s, y = p.y + s * .5;
    for (let k = 0; k < 26; k++) { const q = (.08 + Math.random() * .14) * s, m = box(q, q, q, FIRE[k % 4], p.x + (Math.random() - .5) * s * .5, y + (Math.random() - .5) * s * .5, p.z + .2); bits.push({ o: m, t: clock + 1, vx: (Math.random() - .5) * 6, vy: 1.5 + Math.random() * 4, vz: (Math.random() - .2) * 5 }); }
    it.pop = clock; wake(1200);
  }
  // 残り手数の三色の柱（ダイエット回）：上から緑・黄・赤。手を使うと上から壊れ、てっぺんのハンバーガーが下がる
  function pillar(left, max, topId) {
    const X = cfg.pilX || 2.65, Z = -.95 - .55, H = 3.2;
    if (!cfg.pil || cfg.pil.max !== max || cfg.pil.id !== topId) {
      if (cfg.pil) cfg.pil.b.forEach(drop), drop(cfg.pil.top);
      const h = H / max, b = [];
      for (let k = 0; k < max; k++) { const f = (k + .5) / max; b.push(box(.8, h - .01, .8, f > 2 / 3 ? 0x3aa640 : f > 1 / 3 ? 0xe2a91c : 0x9b1b2a, X, -.36 + h * k + h / 2, Z)); }
      const top = figure(topId || 'burger', 0, .8); world.add(top); cfg.pil = { max, b, top, h, left: max, id: topId, X, Z, ember: 0 };
      box(1.6, .05, 1.6, new T.MeshBasicMaterial({ color: 0xff5a14 }), X, -.34, Z);   // 柱の下はマグマ
      cfg.pil.fl = [0, 1, 2, 3, 4, 5, 6, 7].map(k => { const a = k / 8 * Math.PI * 2, o = box(.22, .5, .22, FIRE[k % 3], X + Math.cos(a) * .58, -.1, Z + Math.sin(a) * .58); o.userData.ph = k * 1.7; return o; });   // 燃える炎
    }
    const P = cfg.pil, L = Math.max(0, Math.min(max, left));
    const shatter = o => {   /* 段を弾けさせる：段の色のかけらが四方に飛び散り、白い光がはじける */
      const c = o.material.color.getHex(), p = o.position, h = P.h;
      for (let k = 0; k < 44; k++) { const q = .06 + Math.random() * .16, ax = (Math.random() - .5) * .8, ay = (Math.random() - .5) * h, az = (Math.random() - .5) * .8, r = Math.hypot(ax, az) || .1, sp = 3 + Math.random() * 4.5;
        const m = box(q, q, q, k % 7 ? c : 0xffffff, p.x + ax, p.y + ay, p.z + az); m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        bits.push({ o: m, t: clock + .9 + Math.random() * .5, vx: ax / r * sp, vy: 1.5 + Math.random() * 4 + ay * 4, vz: az / r * sp, burn: k === 0 }); }
      for (let k = 0; k < 14; k++) { const q = .05 + Math.random() * .08, m = box(q, q, q, FIRE[k % 4], p.x, p.y, p.z); bits.push({ o: m, t: clock + .45, vx: (Math.random() - .5) * 9, vy: (Math.random() - .3) * 7, vz: (Math.random() - .5) * 9 }); }
      const fl = box(1.1, h * 1.1, 1.1, new T.MeshBasicMaterial({ color: 0xfff3c0, transparent: true, opacity: .85 }), p.x, p.y, p.z); bits.push({ o: fl, t: clock + .12, vx: 0, vy: 9, vz: 0 });
      if (typeof bang === 'function') bang('brk');
    };
    let hit = false; P.b.forEach((o, k) => { const on = k < L; if (o.visible && !on && P.left > L) { hit = true; shatter(o); } o.visible = on; });   // 崩れた段は弾けて砕け、かけらがマグマで燃える
    if (hit) { cut = { t: clock, dur: L === 0 ? 5 : 2, fin: L === 0, X, Z, y0: P.top.position.y }; wake(5500); }   // 燃える専用ムービー（1段ずつは短く、全部崩れたら長め）
    if (hit && V.onPillar) V.onPillar(topId, L);
    P.left = L; if (!(cut && cut.fin)) P.top.position.set(X, -.36 + P.h * L, Z); wake(400);
  }
  function burst(x, y, z, s) {
    if (still()) return;
    for (let k = 0; k < 12; k++) { const q = (.07 + Math.random() * .1) * s, m = box(q, q, q, new T.MeshBasicMaterial({ color: k % 3 ? 0x17171f : 0x6b707a }), x + (Math.random() - .5) * s * .7, y + Math.random() * s * .9, z + (Math.random() - .5) * s * .7); bits.push({ o: m, t: clock + .8, vx: (Math.random() - .5) * 2.4, vy: 1 + Math.random() * 2.4, vz: (Math.random() - .5) * 2.4 }); }
  }

  /* 画面に取りつける。app.js が作り直すたびに呼ぶ */
  function mount(el) {
    if (!ok()) return; stage = el; el.prepend(canvas); stick.x = stick.y = 0; stick.id = null; fit(); wake(700);
  }
  let W = 0, H = 0;
  function fit() { if (!stage) return; const w = stage.clientWidth, h = stage.clientHeight; if (w && h && (w !== W || h !== H)) { W = w; H = h; R.setSize(w, h, false); cam.aspect = w / h; proj(); } }
  // オンラインの出題者は棚と答えが主役になるまで寄せる（画角をせまく）。左右反転もここで
  function proj() { if (!cam) return; let f = FOV; if (cfg && isQ() && live()) { const d = Math.abs(BRZ - cfg.z), hh = Math.atan((cfg.n / 2 + .9) / d); f = Math.min(FOV, Math.max(48, 2 * Math.atan(Math.tan(hh) / Math.max(cam.aspect, .3)) / RAD)); } cam.fov = f; cam.updateProjectionMatrix(); if (MIR) { cam.projectionMatrix.elements[0] *= -1; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); } }
  const place = (el, x, y, w, z, h = w) => { el.style.width = w + 'px'; el.style.height = h + 'px'; el.style.transform = `translate(${(x - w / 2).toFixed(1)}px,${(y - h / 2).toFixed(1)}px)`; el.style.zIndex = z; };
  function project(x, y, z) { v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); const d = -v.z; v.applyMatrix4(cam.projectionMatrix); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, d, px: d > 0 ? H / (2 * Math.tan(FOV * RAD / 2) * d) : 0 }; }
  function overlay() {
    if (stage.scrollLeft || stage.scrollTop) stage.scrollLeft = stage.scrollTop = 0;   // はみ出たボタンで画面がずれないように
    // マスのボタンは、となりとの間いっぱいまで広く、上下にも余裕をもたせる
    const L = list(); let best = 1e9, pick = -1;
    stage.querySelectorAll('.slot').forEach((el, i) => {
      const it = L[i]; if (!it) return; const p = it.g.position, q = project(p.x, p.y + it.s * .48, p.z), on = q.d > .2 && !it.off; el.style.visibility = on ? 'visible' : 'hidden'; if (!on) return;
      const w = Math.max(30, q.px * it.s), hh = Math.max(96, w * 1.7); place(el, q.x, q.y, w, Math.round(60 - q.d * 4), Math.min(hh, w + 110)); it.sx = q.x; it.sy = q.y; it.sw = w;
      const d = cfg.shape === 'line' ? Math.abs(q.x - W / 2) : Math.hypot(q.x - W / 2, q.y - H * .5); if ((!isQ() || it.bad) && d < best && q.x > -w / 2 && q.x < W + w / 2) { best = d; pick = i; }
    });
    target(pick);
    { const cb = stage.querySelectorAll('.capb'); if (cb.length !== L.length) { cb.forEach(e => e.remove()); L.forEach((_, i) => { const e = document.createElement('button'); e.className = 'capb'; e.dataset.a = 'cheat'; e.dataset.i = i; e.setAttribute('aria-label', '下のブロックを壊してのぞく'); stage.appendChild(e); }); }
      stage.querySelectorAll('.capb').forEach((el, i) => { const it = L[i], ok = it && st && st.cheat && !it.o && !(st.kept && st.kept[i]) && cfg.peek == null && !isQ(); if (!ok) { el.style.display = 'none'; return; } const p = it.g.position, q = project(p.x, p.y + .5, p.z); if (q.d < .2) { el.style.display = 'none'; return; } el.style.display = ''; const w = Math.max(26, q.px * .9); place(el, q.x, q.y, w, 61, Math.max(18, q.px * .22)); }); }   // 中身が入ったマスの上のブロックだけ、タップで壊せる
    { let rt = stage.querySelector('.rivtag'); const on = riv && riv.p && !isQ() && !cfg.duel;   // もう1人の回答者：見えるときは頭の上に札、見えないときは画面のはしに矢印（タップでそっちを向く）
      if (on && !rt) { rt = document.createElement('button'); rt.className = 'rivtag'; rt.type = 'button'; rt.onclick = e => { e.stopPropagation(); if (!riv) return; const p = riv.o.position; me.yaw = Math.atan2(-(p.x - me.x), -(p.z - me.z)); wake(300); }; stage.appendChild(rt); }
      if (rt) { rt.hidden = !on; if (on) { const p = riv.o.position, q = project(p.x, 2.05, p.z), out = q.d < .3 || q.x < 30 || q.x > W - 30 || q.y < 10 || q.y > H - 10;
        if (!out) { rt.textContent = clock < riv.flatT ? '相手（ぺちゃんこ）' : '相手'; rt.style.left = q.x + 'px'; rt.style.top = q.y + 'px'; rt.dataset.side = ''; }
        else { const a = Math.atan2(p.x - me.x, -(p.z - me.z)) + me.yaw, r = (Math.sin(a) >= 0) !== MIR; rt.textContent = r ? '相手 ▶' : '◀ 相手'; rt.style.left = (r ? W - 40 : 40) + 'px'; rt.style.top = H * .22 + 'px'; rt.dataset.side = r ? 'r' : 'l'; } } } }
    const h = stage.querySelector('.helper');
    if (h && help) {   // 見えないときは、画面のはしに小さく出す
      const p = help.o.position, hi = st.helper === 'obesity' ? 1.3 : .95, q = project(p.x, hi / 2, p.z), out = q.d < .3 || q.x < 24 || q.x > W - 24 || q.y < 10 || q.y > H - 10;
      h.classList.toggle('edge', out);
      if (!out) place(h, q.x, q.y, Math.max(48, q.px * hi), 61);
      else { const a = Math.atan2(p.x - me.x, -(p.z - me.z)) + me.yaw, r = (Math.sin(a) >= 0) !== MIR; place(h, r ? W - 32 : 32, H * .36, 54, 61); h.dataset.side = r ? 'r' : 'l'; }
    }
    const g = stage.querySelector('.goto'); if (g) { const on = isQ() ? !!st.wall && !!door.length : cfg.open && !cfg.inBoss, nm = isQ() ? 'この壁を壊す' : 'となりの部屋'; g.hidden = !on; if (on) { const q = project(cfg.half + .3, 1.2, DZ + DW / 2), out = q.d < .3 || q.x < 50 || q.x > W - 50, a = Math.atan2(cfg.half - me.x, -(DZ + DW / 2 - me.z)) + me.yaw, r = (Math.sin(a) >= 0) !== MIR; g.textContent = out ? (r ? nm + ' ▶' : '◀ ' + nm) : nm; g.style.transform = `translate(${out ? (r ? W - 62 : 62) : q.x.toFixed(0)}px,${out ? H * .5 : q.y.toFixed(0)}px) translate(-50%,-50%)`; } }
    const t = stage.querySelector('.tag'); if (t) { const p = setter.position, q = project(p.x, p.y + 2.2, p.z), on = !close && q.d > 0 && q.x > -40 && q.x < W + 40; t.style.visibility = on ? 'visible' : 'hidden'; t.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%)`; }
    if (isQ() && st && st.tags) {   // 出題者：回答者2人の頭の上に、名前と色の札
      const tg = st.tags; if (t && tg.r) { if (t.textContent !== tg.r[0]) t.textContent = tg.r[0]; t.style.background = tg.r[1]; }
      let t2 = stage.querySelector('.tag2'); if (!t2) { t2 = document.createElement('span'); t2.className = 'tag tag2'; stage.appendChild(t2); }
      const ro = riv && riv.o && riv.o.visible ? riv.o.position : null, q2 = ro && tg.v ? project(ro.x, ro.y + 2.2, ro.z) : null, on2 = !!q2 && !close && q2.d > 0 && q2.x > -40 && q2.x < W + 40;
      t2.style.visibility = on2 ? 'visible' : 'hidden'; if (on2) { if (t2.textContent !== tg.v[0]) t2.textContent = tg.v[0]; t2.style.background = tg.v[1];
        let y2 = q2.y; const p1 = setter.position, q1 = project(p1.x, p1.y + 2.2, p1.z), w = (t.offsetWidth + t2.offsetWidth) / 2 + 4, h = t2.offsetHeight + 3;   // 2枚が重なるときは、奥の人の札を上にずらす
        if (t.style.visibility === 'visible' && Math.abs(q1.x - q2.x) < w && Math.abs(q1.y - y2) < h) { if (q2.d >= q1.d) y2 = q1.y - h; else t.style.transform = `translate(${q1.x.toFixed(1)}px,${(y2 - h).toFixed(1)}px) translate(-50%,-100%)`; }
        t2.style.transform = `translate(${q2.x.toFixed(1)}px,${y2.toFixed(1)}px) translate(-50%,-100%)`; }
    }
  }
  // お知らせ枠：見ているマスを光らせ、持っているキャラを半透明で見せる
  function target(i) {
    const it = list()[i], ok1 = it && st.canPut && !it.k && !bits.some(b => b.it === it) && !cfg.inBoss; aim = it ? i : -1;   // 最後の1体のケースには見本を出さない（答えのシルエットに見えるので）
    if (!glow) { const e = new T.BoxGeometry(1, 1, 1); glow = new T.LineSegments(new T.EdgesGeometry(e), new T.LineBasicMaterial({ color: 0xffe600 })); e.dispose(); world.add(glow); }
    glow.visible = !!(it && (st.canPut || isQ() && it.bad)); if (isQ()) glow.material.color.set(0xff2020); else glow.material.color.set(0xffe600); if (it) { const p = it.g.position; glow.position.set(p.x, p.y + it.s * .48, p.z); glow.scale.setScalar(it.s * .98); }
    const key = ok1 ? st.hold + '.' + it.s : ''; if (ghost && ghost.k !== key) { drop(ghost.o); ghost = null; }
    if (ok1) { if (!ghost) { ghost = { k: key, o: figure(st.hold, 0, it.s * .92) }; ghost.o.traverse(m => { if (m.material) { m.material.transparent = true; m.material.opacity *= .42; m.material.alphaTest = .02; m.material.depthWrite = false; } }); world.add(ghost.o); wake(60); } ghost.o.position.copy(it.g.position); }
  }
  // 歩ける場所
  function free(x, z, q = isQ() || !!(cfg && cfg.far)) {   // q：出題者の側も歩ける（向かい合う回答者も）
    if (isQ() && live()) return z > BRZ - BRW / 2 + .15 && z < BRZ + BRW / 2 - .15 && x > -cfg.half && x < cfg.bx1;   // オンラインの出題者：橋の上だけ
    if (q) {   // 出題者は溝もこえられる
      if (z < -8.4 || z > cfg.back - .4) return false;   // 奥の出題者の足場（z=-10）には入らない（中に入ると画面が灰色になる）
      if (z < cfg.zb - .4) return x > -cfg.half && x < cfg.bx1;
      return x > -cfg.half + .35 && x < cfg.half - .35 || x > cfg.bx0 + .35 && x < cfg.bx1 - .35 || cfg.open && x > 0 && x < cfg.bx1 - .35 && z > DZ + .25 && z < DZ + DW - .25;
    }
    if (cfg.pad && Math.abs(x - cfg.pad.x) < cfg.pad.rx && Math.abs(z - cfg.pad.z) < cfg.pad.rz) return true;   // タワーの横の足場
    if (cfg.run) return x > -cfg.half + .3 && x < cfg.half - .3 && z < cfg.back - .4 && (z > -.75 || cfg.pad && Math.abs(x - cfg.pad.x) < cfg.pad.rx && z > cfg.pad.z - cfg.pad.rz);   // マグマ渡りの間は、跳んで渡れるようにマグマの上も動ける（落ちたらスタートへ）
    if (cfg.duel && !cfg.inBoss) return z > MZ + .6 && z < cfg.back - .4 && x > -cfg.half + .35 && x < cfg.half - .35;   // 対面：自分の陣地から出られない
    if (VX && vxBlocked(x, z, me.y)) return false;   // ブロックにはぶつかる（1段なら跳んで登る）
    if (z < (cfg.top && cfg.shape === 'line' ? .1 : -.6) || z > cfg.back - .4) return false; const r = .35;
    if (x > -cfg.half + r && x < cfg.half - r) return !cfg.inBoss || x > cfg.half - 1.5; if (x > cfg.bx0 + r && x < cfg.bx1 - r) return cfg.open;
    return cfg.open && x > 0 && x < cfg.bx1 - r && z > DZ + .25 && z < DZ + DW - .25;
  }
  // 隣の部屋へ行くとき：マグマはそのまま。足場から壁の穴まで石の通路が出る（通路と足場のほかは、乗ると足場に戻される）
  function walkway() {
    const p = cfg.pad, xb = p.x + p.rx, zc = DZ + DW / 2, A = [xb - .9, xb, p.z + p.rz - .1, zc + .45], B = [xb - .9, cfg.half + .1, zc - .45, zc + .45];
    if (cfg.runB) cfg.runB.forEach(b => { if (!b.sunk) b.sunk = clock; });   /* 渡りのブロックは沈めて片づける */
    cfg.walk = [A, B]; [A, B].forEach(([x0, x1, z0, z1]) => { const o = box(x1 - x0, .42, z1 - z0, 0xd3d8dc, (x0 + x1) / 2, -.15, (z0 + z1) / 2); o.position.y = -.15; }); wake(300);
  }
  const padSafe = (x, z) => { const p = cfg.pad; if (Math.abs(x - p.x) <= p.rx && Math.abs(z - p.z) <= p.rz) return true; if (x > cfg.half - .05) return cfg.open; return !!(cfg.open && cfg.walk && cfg.walk.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)); };
  let turn = null, win = null;
  let wideS = null, fallS = null;
  function loop(now) {
    raf = 0; if (!stage || !canvas.isConnected) { stage = null; return; }
    const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt; fit();
    if (CH) return chaseStep(dt, now);   // ヴェリティから逃げる
    const flat = clock < flatT;   // ぺちゃんこの間は動けない
    let mx = flat ? 0 : (MIR ? -1 : 1) * (stick.x + (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0)), my = flat ? 0 : stick.y + (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
    if (Math.abs(kn.x) + Math.abs(kn.z) > .05) { const nx = me.x + kn.x * dt, nz = me.z + kn.z * dt; if (free(nx, me.z)) me.x = nx; else kn.x = 0; if (free(me.x, nz)) me.z = nz; else kn.z = 0; const q = Math.exp(-dt * 4.5); kn.x *= q; kn.z *= q; awake = now + 200; }   // 殴られて飛ぶ（マイクラのノックバック）
    const l = Math.hypot(mx, my), move = l > .08;
    if (move && dash.length) dash = dash.filter(d => d.hit && Math.hypot(d.x - me.x, d.z - me.z) < .1);   // 自分で動いたら、殴りに行くのをやめる
    if (dash.length) {
      const d = dash[0], dx = d.x - me.x, dz = d.z - me.z, l2 = Math.hypot(dx, dz), k = Math.min(1, (d.sp || 9) * dt / Math.max(l2, .001)); me.x += dx * k; me.z += dz * k; let a = d.yaw - me.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); const q = 1 - Math.exp(-dt * (d.sp ? 6 : 14)); me.yaw += a * q; me.pitch += (d.pitch - me.pitch) * q; turn = null;
      if (d.sp && k < 1) me.bob += dt * 10;
      if (k >= 1 && Math.abs(a) < .25 && clock > swing + .24) { dash.shift(); if (d.hit) swing = clock; if (d.run) d.run(); if (!stage) return; } awake = now + 400;
    }
    if (cfg.duel) base = DH0; else if (isQ() && live()) base = BRY; else if (isQ() || cfg.far) { const h = me.z > cfg.z - (me.x > cfg.bx0 ? 2 : 1.1) && me.z < -.7 ? (me.x > cfg.bx0 ? 1.9 : 1.05) : 0; if (Math.abs(h - base) > .003) { base += (h - base) * (1 - Math.exp(-dt * 12)); awake = Math.max(awake, now + 100); } else base = h; }
    if (move) {
      const k = 3.4 * dt / Math.max(1, l), s = Math.sin(me.yaw), c = Math.cos(me.yaw);
      const nx = me.x + (mx * c + my * s) * k, nz = me.z + (my * c - mx * s) * k; if (free(nx, me.z)) me.x = nx; if (free(me.x, nz)) me.z = nz; me.bob += dt * 10 * Math.min(1, l);
      const n = Math.floor(me.bob / Math.PI); if (n !== me.step) { me.step = n; if (!me.y) bang('step'); } awake = now + 400;
    }
    if (!dash.length) { if (free(me.x, me.z)) okPos = [me.x, me.z]; else if (okPos && Math.hypot(okPos[0] - me.x, okPos[1] - me.z) < 4) { me.x = okPos[0]; me.z = okPos[1]; kn.x = kn.z = 0; } }   // 壁の中に入ってしまったら、最後に立てた場所へ戻す
    if (VX && vxStep(dt)) awake = Math.max(awake, now + 250);
    if (peekH && peekH.live && performance.now() - peekH.t0 > 160 && !(look && look.on) && items[peekH.i]) {   // カンニングの長押し：1秒でマスの下のブロックが割れる
      const p = items[peekH.i].g.position; if (!peekCr || !peekCr.parent) { if (!VX) { const cc = document.createElement('canvas'); cc.width = cc.height = 16; const ct = new T.CanvasTexture(cc); ct.magFilter = ct.minFilter = T.NearestFilter; VX = null; peekM = { crack: new T.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false }), crackCv: cc, crackTx: ct }; } peekCr = new T.Mesh(new T.BoxGeometry(.98, .3, .98), (VX ? VX.mats : peekM).crack); peekCr.renderOrder = 3; world.add(peekCr); }
      peekCr.position.set(p.x, p.y - .13, p.z); peekCr.visible = true; peekH.p += dt / .9; const VM = VX ? VX.mats : peekM; { const sv = VX; VX = VX || { mats: VM }; vxCrack(Math.min(1, peekH.p)); VX = sv; }
      if (clock - (peekH.tk || 0) > .22) { peekH.tk = clock; bang('step'); swing = clock; } peekAte = performance.now(); awake = Math.max(awake, now + 250);
      if (peekH.p >= 1) { peekH.live = false; peekCr.visible = false; if (V.onCheat) V.onCheat(peekH.i); }
    }
    { const g0 = gnd(); if (!g0) { if (me.vy || me.y) { me.vy -= 16 * dt; me.y += me.vy * dt; if (me.y <= 0) { me.y = me.vy = 0; bang('land'); } awake = Math.max(awake, now + 300); } }   /* ふつうの床（前と同じ） */
      else if (me.vy || me.y > g0 + .001) { me.vy -= 16 * dt; me.y += me.vy * dt; if (me.y <= g0 && me.vy <= 0) { me.y = g0; me.vy = 0; bang('land'); } awake = Math.max(awake, now + 300); } else if (me.y < g0) me.y = g0; }   // 床（段がたくさんのときは上がった床）
    if (cfg && (cfg.run || cfg.runB)) (cfg.run ? cfg.run.blocks : cfg.runB).forEach(b => { if (b.sunk && b.g.position.y > -1.2) { b.g.position.y -= dt * 1.6; b.g.rotation.z = (clock - b.sunk) * .5; awake = Math.max(awake, now + 200); } });   // ダミーはマグマに沈んでいく
    if (cfg && cfg.run && !me.y && !isQ()) { const on = runOn(me.x, me.z); if (on === 'pad') { cfg.runB = cfg.run.blocks; cfg.run = null; Object.assign(me, { x: Math.min(me.x, cfg.pad.x - cfg.pad.rx + .55), z: cfg.pad.z, yaw: -Math.atan2(-1, 0), pitch: .12 }); kn.x = kn.z = 0; okPos = [me.x, me.z]; if (V.onRunDone) V.onRunDone(); }   /* 足場に着いたら、ふつうと同じ立ち位置でタワーのほうを向く */ else if (!on) { burst(me.x, .1, me.z, 1); me.x = cfg.run.S.x; me.z = cfg.run.S.z; kn.x = kn.z = 0; okPos = [me.x, me.z]; bang('brk'); if (V.onLava) V.onLava(); } }   // マグマに落ちたらスタートへ
    else if (cfg && cfg.pad && cfg.open && !cfg.walk && !cfg.inBoss) walkway();
    if (cfg && cfg.pad && !cfg.run && !me.y && !isQ() && !cfg.inBoss && !padSafe(me.x, me.z)) { burst(me.x, .1, me.z, 1); me.x = cfg.pad.x; me.z = cfg.pad.z; kn.x = kn.z = 0; okPos = [me.x, me.z]; if (V.onLava) V.onLava(); }   // マグマ：足場に戻す
    if (!isQ() && cfg.open && !cfg.inBoss && !cfg.came && me.x > cfg.bx0 + .5) { cfg.came = true; if (V.onEnter) V.onEnter(); if (!stage) return; }
    if (turn && move) turn = null;   // 自分で歩いているときは、勝手に向きを変えない
    if (turn) { const k = 1 - Math.exp(-dt * 6); let d = turn.yaw - me.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); me.yaw += d * k; me.pitch += (turn.pitch - me.pitch) * k; if (clock > turn.t) turn = null; }
    const bob = move && !still() && !me.y ? Math.sin(me.bob) * .035 : 0;
    let skY = 0, skP = 0;
    if (sink) { const a = clock - sink.t, r = Math.min(1.6, a * 2.4); sink.m.scale.set(r, r, 1); const f = Math.max(0, Math.min(1, (a - .55) / 1.3)); skY = f * f * 2.2; skP = f * .7; if (a > .4 && clock > sink.fx && !still()) { sink.fx = clock + .14; boomAt(me.x + (Math.random() - .5) * 1.4, base, me.z + (Math.random() - .5) * 1.4); } awake = Math.max(awake, now + 120); }   // マグマに沈む（見上げながら）
    cam.position.set(me.x, EYE + me.y + base + bob - (flat ? 1.15 : 0) - skY, me.z); cam.rotation.set(me.pitch + skP, me.yaw, 0);
    const tp = V.tps && stage && !isQ() && !win && !close && !rv && !cut && !gi && !sink && !wideS;   // 15 三人称：自分の後ろ少し上から見る
    if (tp) { if (!self && st) { self = person(st.skins.a); world.add(self); } if (self) { self.visible = true; self.position.set(me.x, base + me.y, me.z); self.rotation.y = me.yaw + Math.PI; self.arms.forEach(m => { m.rotation.x = move ? Math.sin(me.bob) * .6 : 0; m.rotation.z = 0; }); } let d = 2.4; while (d > .35 && !free(me.x + Math.sin(me.yaw) * d, me.z + Math.cos(me.yaw) * d, true)) d -= .25;   /* 壁にめりこまないように近づける */ const up = (2.4 - d) * .85, sx = Math.cos(me.yaw) * .3, sz = -Math.sin(me.yaw) * .3; cam.position.set(me.x + Math.sin(me.yaw) * d + sx, EYE + base + me.y + .45 + up, me.z + Math.cos(me.yaw) * d + sz); cam.rotation.set(me.pitch - .16 - up * .3, me.yaw, 0); }   /* 下がれないときは、肩ごしに上から見下ろす */
    else if (self && !win && !rv && stage && !isQ()) self.visible = false; if (flat) awake = Math.max(awake, now + 120);
    if (hand.arm) { const a = clock - punchT; hand.arm.position.z = a < .22 ? .22 - Math.sin(a / .22 * Math.PI) * .3 : .22; if (a < .22) awake = Math.max(awake, now + 60); }
    botStep(dt, now);
    if (riv && riv.p) {   // もう1人の回答者
      const o = riv.o, p = riv.p, k = 1 - Math.exp(-dt * 12), dx = p[0] - o.position.x, dz = p[2] - o.position.z, mv = Math.hypot(dx, dz);
      o.position.x += dx * k; o.position.z += dz * k; o.position.y += (Math.max(0, p[1]) - o.position.y) * k; o.rotation.y = p[3] + Math.PI; o.head.rotation.x = -p[4] * .8;
      riv.ph = (riv.ph || 0) + Math.min(mv * 9, 1) * dt * 10; const sw = mv > .01 ? Math.sin(riv.ph) * .7 : 0; o.legs[0].rotation.x = sw; o.legs[1].rotation.x = -sw; if (clock - riv.punch > .25) { o.arms[0].rotation.x = -sw; o.arms[1].rotation.x = sw; } else o.arms[0].rotation.x = -1.5;
      o.scale.y = clock < riv.flatT ? .2 : 1; if (mv > .01) awake = Math.max(awake, now + 100);
    }
    if (ham) { const a = clock - ham.t, y = a < .22 ? 3.2 - a / .22 * 3 : .2; ham.o.position.y = y; ham.o.rotation.z = a < .22 ? -.6 + a / .22 * .6 : 0; if (a > .9) { drop(ham.o); ham = null; } else awake = Math.max(awake, now + 60); if (ham && riv) { ham.o.position.x = riv.o.position.x; ham.o.position.z = riv.o.position.z; } }
    // 勝ったとき：自分の姿を前から見る
    hand.visible = !win && !close && !rv && !cut && !gi && !V.tps;
    if (close) {   // 最後の1体の顔に寄る
      const p = bossItem.g.position, s = bossItem.s, k = Math.min(1, (clock - close.t) / 1.1), e = still() ? 1 : k * k * (3 - 2 * k); cam.position.set(close.f[0] + (p.x - close.f[0]) * e, close.f[1] + (p.y + s * .5 + .35 - close.f[1]) * e, close.f[2] + (p.z + 3.1 - close.f[2]) * e); cam.lookAt(p.x, p.y + s * .5, p.z);   // 寄りすぎないように半歩引く
    }
    if (win) { const a = clock - win.t, d = 2.7, s = Math.sin(me.yaw), c = Math.cos(me.yaw), fz = Math.max(-5, me.z - c * d); cam.position.set(me.x - s * d, 1.5, fz); cam.rotation.set(-.12, me.yaw + Math.PI, 0); self.position.set(me.x, still() ? 0 : Math.abs(Math.sin(a * 6)) * .45, me.z); self.rotation.y = me.yaw + Math.PI; self.arms.forEach((m, i) => { m.rotation.x = -2.9; m.rotation.z = (i ? 1 : -1) * (.25 + Math.sin(a * 12) * .2); }); }
    if (emo) {   // 自分のエモート：一人称のときは前から自分を映す
      const a = clock - emo.t; if (a > 2.8 || !stage) { if (self) { skel(self, false); if (!V.tps) self.visible = false; } emo = null; }
      else { if (!self && st) { self = person(st.skins.a); world.add(self); } if (self) { self.visible = true; if (emo.k === 'skel' && !emo.sk) { emo.sk = 1; skel(self, true); } self.position.x = me.x; self.position.z = me.z; emoAnim(self, emo.k, a, base + me.y, me.yaw + Math.PI); }
        if (!V.tps) { const sn = Math.sin(me.yaw), cs = Math.cos(me.yaw), k = 3.1; cam.position.set(me.x - sn * k, EYE + base + .2 + me.y, me.z - cs * k); cam.rotation.set(-.2, me.yaw + Math.PI, 0); hand.visible = false; }   /* 前（棚のがわ）から全身を映す */
        awake = Math.max(awake, now + 120); }
    }
    if (remo && riv) { const a = clock - remo.t; if (a > 2.8) { skel(riv.o, false); remo = null; } else { if (remo.k === 'skel' && !remo.sk) { remo.sk = 1; skel(riv.o, true); } if (remo.y0 == null) { remo.y0 = riv.o.position.y; remo.yaw = riv.o.rotation.y; } emoAnim(riv.o, remo.k, a, remo.y0, remo.yaw); awake = Math.max(awake, now + 120); } }
    if (gi && setter) {   // 巨大化：大きくなって、出題者に飛びかかって踏みつぶす
      const a = clock - gi.t, G1 = gi.g, sp = setter.position, gr = Math.min(1, a / 1.3), sc = .9 + 4.6 * gr * gr * (3 - 2 * gr);
      G1.scale.setScalar(sc); const jump = Math.max(0, Math.min(1, (a - 1.5) / .55)), back = Math.max(0, Math.min(1, (a - 2.6) / .5));   // 飛びかかって踏みつぶし、そのあと横へどいて、つぶれた出題者を見せる
      const tx = jump < 1 ? sp.x : sp.x + (gi.x - sp.x) * back, tz = jump < 1 ? sp.z : sp.z + (gi.z - sp.z) * back, f = jump < 1 ? jump : 1;
      const x = gi.x + (tx - gi.x) * f, z = gi.z + (tz - gi.z) * f, y = base + Math.sin(jump * Math.PI) * 2.6 + Math.sin(back * Math.PI) * 1.2 + (a < 1.3 ? Math.abs(Math.sin(a * 14)) * .05 * sc : 0);
      G1.position.set(x, y, z); G1.rotation.y = Math.atan2(me.x - x, me.z - z);
      if (jump >= 1 && !gi.hit) { gi.hit = true; setter.scale.set(1.3, .12, 1.3); for (let k = 0; k < 3; k++) burst(sp.x + (k - 1) * .5, base + .2, sp.z, 1.4); bang('brk'); if (V.onGiant) V.onGiant(); }
      const sh = a > 2 && a < 2.5 ? (Math.random() - .5) * .3 : 0, lx = (gi.x + sp.x) / 2, lz = (gi.z + sp.z) / 2, cx = sp.x + gi.ux * 9, cz = sp.z + gi.uz * 9;   // 出題者から離れた所から、出題者と巨大なキャラの両方を見る
      cam.position.set(cx + sh, base + 2.6, cz + sh); cam.lookAt(lx, base + 2.1, lz); awake = Math.max(awake, now + 120);
    }
    // 結果：出題者の位置から、棚と回答者を見る
    if (cut) {   // 燃える専用ムービー
      const a = clock - cut.t, P = cfg && cfg.pil;
      if (a > cut.dur || !P) { cut = null; if (P && P.top) P.top.visible = !P.gone; }
      else {
        const k = Math.min(1, a / cut.dur), ang = -.25 - k * (cut.fin ? 1.1 : .5), r = cut.fin ? 3.2 - k * .6 : 2.6;
        cam.position.set(cut.X + Math.sin(ang) * r, cut.fin ? 1.6 - k * .5 : 1.3, cut.Z - Math.cos(ang) * r); cam.lookAt(cut.X, cut.fin ? Math.max(-.2, P.top.position.y + .3) : .6, cut.Z);
        if (cut.fin) {
          const ch = P.top.children[0];
          if (a > .9) { const f = Math.min(1, (a - .9) / 1.1); P.top.position.y = cut.y0 + (-.75 - cut.y0) * f * f; }   // てっぺんのティがマグマへ落ちる
          if (a > 2 && ch && ch.material) { const d = Math.min(1, (a - 2) / 2); ch.material.color.setRGB(1 - d * .8, 1 - d * .9, 1 - d * .95); P.top.scale.setScalar(1 - d * .7); }   // 焦げて小さくなる
          if (a > 1.9 && clock > (cut.fx || 0)) { cut.fx = clock + .22; boomAt(cut.X, -.2, cut.Z); }
          if (a > 4.7) P.gone = true;
        } else if (clock > (cut.fx || 0) && a > .7) { cut.fx = clock + .35; boomAt(cut.X, -.2, cut.Z); }
        awake = Math.max(awake, now + 200);
      }
    } else if (rv) {
      const hw = cfg.n / 2 + .8, d = Math.max(3.8, hw / (Math.tan(FOV * RAD / 2) * cam.aspect)), zc = cfg.z - .2, a = clock - rv.t, j = rv.w && !still() && a < 3.2;
      if (cfg.shape === 'stack') { const h = cfg.n * 1.02, d2 = Math.max(4.5, (h / 2 + 1.2) / Math.tan(FOV * RAD / 2)); cam.position.set(-.5, h / 2 + .4, zc - d2); cam.lookAt(-.5, h / 2 - .36, zc); } else {
      cam.position.set(0, .7 + d * .34, zc - d); cam.lookAt(0, .05, zc + .35); }
      if (orb.yaw || orb.pitch || orb.zoom !== 1) { const tx = cfg.shape === 'stack' ? -.5 : 0, ty = cfg.shape === 'stack' ? cfg.n * .5 : .05, tz = zc + (cfg.shape === 'stack' ? 0 : .35), vx = cam.position.x - tx, vy = cam.position.y - ty, vz = cam.position.z - tz, r = Math.hypot(vx, vy, vz) * orb.zoom, th = Math.atan2(vx, vz) + orb.yaw, ph = Math.max(.02, Math.min(1.35, Math.asin(vy / Math.hypot(vx, vy, vz)) + orb.pitch));   // 15 結果画面：ドラッグで回す
        cam.position.set(tx + r * Math.cos(ph) * Math.sin(th), ty + r * Math.sin(ph), tz + r * Math.cos(ph) * Math.cos(th)); cam.lookAt(tx, ty, tz); }
      self.position.set(0, j ? Math.abs(Math.sin(a * 6)) * .45 : 0, -.45); self.rotation.y = Math.PI; self.arms.forEach((m, i) => { m.rotation.x = rv.w ? -2.9 : 0; m.rotation.z = rv.w ? (i ? 1 : -1) * (.25 + (j ? Math.sin(a * 12) * .2 : 0)) : 0; });
    }
    if (wideS) {   // 完成ショット：棚の全体を、出題者がわから引きで見る
      const xs = items.map(i => i.g.position.x), ys = items.map(i => i.g.position.y), x0 = Math.min(...xs) - .7, x1 = Math.max(...xs) + .7, y0 = Math.min(...ys), y1 = Math.max(...ys) + 1.2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const d = Math.max((x1 - x0) / 2 / (Math.tan(FOV * RAD / 2) * cam.aspect), (y1 - y0) / 2 / Math.tan(FOV * RAD / 2)) * 1.15 + 1.5, k = Math.min(1, (clock - wideS.t) / 1.6), e = still() ? 1 : k * k * (3 - 2 * k), f = wideS.f;
      const tz = Math.max(cfg.z - d * .83, -10.6), tx = cx, ty = cy + Math.max(d * .55, (cfg.z - tz) * .66);; cam.position.set(f[0] + (tx - f[0]) * e, f[1] + (ty - f[1]) * e, f[2] + (tz - f[2]) * e); cam.lookAt(cx, cy, cfg.z); hand.visible = false; if (k < 1) awake = Math.max(awake, now + 60);
    }
    if (fallS) { const a = Math.min(clock - fallS.t, 1.7), h = Math.max(0, 8 * a - 4.7 * a * a); cam.position.y += h; cam.rotation.set(Math.min(1.1, me.pitch + a * .9) - (a > .85 ? (a - .85) * 1.6 : 0), me.yaw + a * 1.4, Math.sin(a * 5) * .25); hand.visible = false; if (clock - fallS.t < 2) awake = Math.max(awake, now + 60); }   // 飛び上がって、くるくる落ちてくる   // 勝ちの締め：落ちながら「勝ちぃぃ！」
    // 手
    const hx = Math.min(.42, cam.aspect * .46), sw = Math.max(0, 1 - (clock - swing) / .25); hand.scale.x = MIR ? -1 : 1; hand.position.set(MIR ? -hx : hx, -.5 + bob * .4 - Math.sin(sw * Math.PI) * .06, -.95 - Math.sin(sw * Math.PI) * .22); if (hand.held) hand.held.position.set(-.17, .02, -.08);
    // マスのキャラ
    list().concat(cfg.inBoss ? items : []).forEach((it, i) => {
      if (!it.o) return; const p = Math.min(1, (clock - it.pop) / .22); it.o.scale.setScalar(still() ? 1 : p < 1 ? .5 + p * .5 + Math.sin(p * Math.PI) * .22 : 1);
      const j = clock - jumpT - i * .12; it.o.position.y = jumpT && j > 0 && j < 1.5 && !still() ? Math.abs(Math.sin(j * Math.PI * 2)) * .5 * it.s * (1 - j / 1.5) : 0;
    });
    if (cfg && cfg.pil && cfg.pil.fl && !still()) cfg.pil.fl.forEach(o => { const t = clock * 9 + o.userData.ph; o.scale.set(1, .6 + Math.abs(Math.sin(t)) * 1.1, 1); o.position.y = -.33 + o.scale.y * .25; });
    if (cfg && cfg.pil && !still() && clock > cfg.pil.ember) { const P = cfg.pil; P.ember = clock + .09; const q = .06 + Math.random() * .1, m = box(q, q, q, FIRE[(Math.random() * 3) | 0], P.X + (Math.random() - .5) * 1.2, -.3, P.Z + (Math.random() - .5) * 1.2); bits.push({ o: m, t: clock + .6 + Math.random() * .5, vx: (Math.random() - .5) * .4, vy: 3 + Math.random() * 2.5, vz: (Math.random() - .5) * .4 }); awake = Math.max(awake, now + 200); }   // マグマで燃える火の粉
    if (faces.length) faceLoop();
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]; if (b.ghost) continue; if (clock > b.t) { if (b.burn && cfg && cfg.pil) boomAt(cfg.pil.X, -.2, cfg.pil.Z); bits.splice(i, 1); drop(b.o); continue; }
      b.vy -= 9 * dt; b.o.position.x += b.vx * dt; b.o.position.y += b.vy * dt; b.o.position.z += b.vz * dt; b.o.rotation.x += dt * 6;
    }
    // 出題者：仕事があれば飛んでいってこわす。なければ自分の足場でこちらを見て、話すと手をふる
    jobs.sort((a, b) => a.at - b.at); while (jobs.length && clock >= jobs[0].at) { const j = jobs.shift(); hitT = clock; restT = clock + .5; j.run(); if (!stage) return; }
    const fly = !isQ() && !cfg.duel && (jobs.length || clock < restT), px = setter.position.x, pz = setter.position.z;
    const go = fly && jobs.length && jobs[0].at - clock < 1.2 ? jobs[0].pos : fly && clock < restT ? null : live() && rem ? rem : cfg.home, sp = setter.position;
    if (go) { const k = 1 - Math.exp(-dt * (jobs.length || live() ? 11 : 4)); sp.x += (go[0] - sp.x) * k; sp.y += (go[1] - sp.y) * k; sp.z += (go[2] - sp.z) * k; if (Math.hypot(go[0] - sp.x, go[2] - sp.z) > .05) awake = Math.max(awake, now + 100); }
    const busy1 = fly, atWall = busy1 && Math.abs(sp.x - cfg.half + .95) < .5 && sp.z > .2; setter.rotation.y = atWall ? Math.PI / 2 : Math.atan2(me.x - sp.x, me.z - sp.z);
    const tk = clock - talkT, ht = clock - hitT; setter.arms[0].rotation.x = ht < .22 ? -1.6 - Math.sin(ht / .22 * Math.PI) * .9 : busy1 ? -1.2 : tk < 1.2 ? -2.3 - Math.sin(tk * 12) * .4 : 0; setter.arms[1].rotation.x = busy1 ? .4 : 0; setter.legs[0].rotation.x = busy1 ? .5 : 0; setter.legs[1].rotation.x = busy1 ? -.2 : 0;
    if (live()) {   // 相手の向き・足・うで
      if (!busy1 && rem) { let a = rem[3] + Math.PI - (setter.ry == null ? rem[3] + Math.PI : setter.ry); a = Math.atan2(Math.sin(a), Math.cos(a)); setter.ry = (setter.ry == null ? rem[3] + Math.PI : setter.ry) + a * (1 - Math.exp(-dt * 12)); setter.rotation.y = setter.ry; setter.head.rotation.x = -rem[4] * .8; if (Math.abs(a) > .02) awake = Math.max(awake, now + 100); }
      const sp1 = Math.hypot(sp.x - px, sp.z - pz) / Math.max(dt, .001), w = sp1 > .4 ? Math.sin(clock * 11) * .7 : 0; if (!busy1) { setter.legs[0].rotation.x = w; setter.legs[1].rotation.x = -w; setter.arms[1].rotation.x = -w * .7; }
      if (isQ() && ht >= .22 && setter.held) setter.arms[0].rotation.x = -1.15;
      { const sw = clock - remSw; if (sw < .25) setter.arms[0].rotation.x = -1.6 - Math.sin(sw / .25 * Math.PI) * .9; setter.scale.y = clock < remFlat ? .2 : 1; }   if (sp1 > .4) awake = Math.max(awake, now + 100);   // 回答者どうしの殴り合い（出題者から見た番の人）
      const ch = clock - cheerT; if (ch < 3.2) { setter.arms.forEach((m, i) => { m.rotation.x = -2.9; m.rotation.z = (i ? 1 : -1) * (.25 + Math.sin(ch * 12) * .2); }); if (!still()) sp.y = Math.abs(Math.sin(ch * 6)) * .45; } else setter.arms.forEach(m => { m.rotation.z = 0; });
      const key = [me.x, me.y + base, me.z, me.yaw, me.pitch].map(x => +x.toFixed(2)); if (key.join() !== pose) { if (now - sent > 80) { sent = now; pose = key.join(); if (V.onPose) V.onPose(key); } awake = Math.max(awake, now + 120); }
    }
    else if (V.poseOn && V.poseOn()) { const key = [me.x, me.y + base, me.z, me.yaw, me.pitch].map(x => +x.toFixed(2)); if (key.join() !== pose) { if (now - sent > 80) { sent = now; pose = key.join(); if (V.onPose) V.onPose(key); } awake = Math.max(awake, now + 120); } }   // 出題者がCPUでも、もう1人の回答者には自分の動きを送る
    if (help) help.o.position.y = jumpT && clock - jumpT < 1.6 && !still() ? Math.abs(Math.sin((clock - jumpT) * 7)) * .3 : 0;
    { const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw); [setter, riv && riv.o].forEach(o => { if (!o || !o.visible) return; const dx = o.position.x - cam.position.x, dz = o.position.z - cam.position.z, f = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx), op = f > 0 && lat < .55 ? Math.max(.2, Math.min(1, (f - .7) / 1.2)) : 1; if (o.fadeOp === op) return; o.fadeOp = op; o.traverse(m => { if (m.material && !m.material.isLineBasicMaterial) { m.material.transparent = op < 1 || !!m.material.map && m.isSprite; m.material.opacity = op; } }); }); }   // 目の前をふさいでいる人だけ透ける（となりに立つ相手は透けない）
    cam.updateMatrixWorld(); R.render(scene, cam); if (V.onFrame) V.onFrame(R.domElement); overlay();
    if (!raf && (now < awake || bits.length || jobs.length || dash.length || move || win || rv && clock - rv.t < 3.4 || close && clock - close.t < 1.4)) raf = requestAnimationFrame(loop);
  }

  /* 操作：左下のスティックで歩く、ほかの所をなぞって見回す */
  let hitT = -9, restT = -9, look = null;
  function hop() { if (CH) { if (CH.state === 'run' && CH.gr) { me.vy = 6.3; CH.gr = false; bang('jump'); } return; } if (!stage || win || me.vy || Math.abs(me.y - gnd()) > .01) return; me.vy = VX ? 6.6 : 5.4; me.y += .001; bang('jump'); wake(900); }   // ブロックの世界は1段登れる高さまで跳ぶ
  document.addEventListener('pointerdown', e => {
    if (!stage || !stage.contains(e.target)) return;
    if (e.target.closest('.jump1')) { hop(); return; }
    const zb = e.target.closest('.zb button'); if (zb) { orb.zoom = Math.max(.45, Math.min(2.2, orb.zoom * (+zb.dataset.z > 0 ? 1.2 : 1 / 1.2))); wake(300); return; }
    if (e.target.closest('.cam1,.emo1,.emoRing')) return;
    if (e.target.closest('.put1,.goto,.pun1,.ham1,.tau1,.taunts,.hbar')) return;
    const s = e.target.closest('.stick');
    if (s) { if (stick.id == null) { stick.id = e.pointerId; stick.el = s; tilt(e); } return; }
    { const sl = e.target.closest('.slot'); if (sl && st && st.cheat && cfg && cfg.peek == null && !isQ()) { const i = +sl.dataset.i, it = items[i]; if (it && !it.o && !(st.kept && st.kept[i])) { peekH = { id: e.pointerId, i, t0: performance.now(), p: 0, live: true }; wake(600); } } }   // カンニング：空いたマスを長押しで、下のブロックを壊す
    if (VX && !isQ() && !rv && !e.target.closest('.slot,button,.capb') && (!VX.hold || !VX.hold.live)) { VX.hold = { id: e.pointerId, x: e.clientX, y: e.clientY, t0: performance.now(), live: true }; wake(600); }   // 長押しで壊す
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
    if (rv) { look.on = true; orb.yaw -= (MIR ? -1 : 1) * (e.clientX - look.x) * .008; orb.pitch += (e.clientY - look.y) * .006; look.x = e.clientX; look.y = e.clientY; wake(300); return; }
    look.on = true; turn = null; dash = dash.filter(d => d.hit); me.yaw -= (MIR ? -1 : 1) * (e.clientX - look.x) * .0062; me.pitch = Math.max(-1.25, Math.min(.9, me.pitch - (e.clientY - look.y) * .0055)); look.x = e.clientX; look.y = e.clientY; wake(300);
  });
  const end = e => {
    if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; if (stick.el && stick.el.firstElementChild) stick.el.firstElementChild.style.transform = ''; wake(200); }
    if (look && e.pointerId === look.id) { if (look.on && V.onDrag) V.onDrag(); look = null; }
    if (VX && VX.hold && VX.hold.id === e.pointerId) VX.hold.live = false;
    if (peekH && peekH.id === e.pointerId) { peekH.live = false; if (peekCr) peekCr.visible = false; }
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('keydown', e => { if (!stage || /INPUT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === ' ' && !/BUTTON/.test(e.target.tagName)) { e.preventDefault(); return hop(); } if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys[k] = 1; e.preventDefault(); wake(); } });
  document.addEventListener('keyup', e => { delete keys[e.key.toLowerCase()]; }); window.addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
  document.addEventListener('wheel', e => { if (!rv || !stage || !stage.contains(e.target)) return; e.preventDefault(); orb.zoom = Math.max(.45, Math.min(2.2, orb.zoom * (1 + e.deltaY * .0012))); wake(300); }, { passive: false });
  window.addEventListener('resize', () => wake(400)); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(400); });

  // 何もない所をタップしたとき、近くのマスを返す
  // タップした所にもう1人の回答者がいたら、殴る向きを返す（近いときだけ）
  function tapRival(x, y) {
    if (!stage || !riv || !riv.p || win || rv || isQ()) return null; const r = canvas.getBoundingClientRect(), o = riv.o.position, d = Math.hypot(o.x - me.x, o.z - me.z); if (d > 2.6 || d < .01) return null;
    const v = new T.Vector3(o.x, o.y + .9, o.z).project(cam); if (v.z > 1) return null;
    const sx = (v.x + 1) / 2 * r.width + r.left, sy = (1 - v.y) / 2 * r.height + r.top, h = r.height * .55 / Math.max(d, .6);
    if (Math.abs(x - sx) > h * .55 || Math.abs(y - sy) > h) return null;
    punchT = clock; wake(300); return [(o.x - me.x) / d, (o.z - me.z) / d];
  }
  function near(x, y) { if (!stage || !cfg) return -1; const r = canvas.getBoundingClientRect(); x -= r.left; y -= r.top; let b = -1, m = 1e9; list().forEach((it, i) => { if (it.sx == null || it.off) return; const dx = Math.max(0, Math.abs(x - it.sx) - it.sw / 2), dy = Math.max(0, Math.abs(y - it.sy) - it.sw / 2), d = Math.hypot(dx, dy * .6); if (d < m) { m = d; b = i; } }); return m < 80 ? b : -1; }
  const V = window.View3D = {
    _vx() { return VX; }, _vxRay(x, y) { return vxRay(x, y); },
    ate() { return (!!VX && performance.now() - VX.ate < 380) || performance.now() - peekAte < 380; }, slotBurst(i) { const it = items[i]; if (!it) return; const p = it.g.position; burst(p.x, p.y + .45, p.z, .8); bang('brk'); wake(600); }, vxPlace(x, y) { return vxPlace(x, y); }, blocks() { return VX ? VX.inv.length : 0; }, vxOn() { return !!VX; },
    ok, mount, sync, breaks, wall, near, crack, chip, lookDoor, strike, strikeDoor, remote(p) { rem = p; if (cfg && setter && !setter.met) { setter.met = true; setter.position.set(p[0], p[1], p[2]); } wake(400); },
    talk() { if (isQ()) return; talkT = clock; wake(1500); }, jump() { jumpT = clock || .001; if (isQ()) { cheerT = clock; return wake(3400); } if (st && !win) { self = person(st.skins.a); world.add(self); win = { t: clock }; } wake(3200); },
    giant(id, va) { if (!stage || !cfg || !setter || !id) return false; const g = figure(id, va || 0, .9); world.add(g); const sp = setter.position, dx = me.x - sp.x, dz = me.z - sp.z, l = Math.hypot(dx, dz) || 1; gi = { t: clock, g, x: sp.x + dx / l * .8 + dz / l * 3.2, z: sp.z + dz / l * .8 - dx / l * 3.2, ux: dx / l, uz: dz / l }; setter.scale.set(1, 1, 1); win = null; close = null; wake(4500); return true; },
    sink() { if (!stage || !cfg || win) return; const m = new T.Mesh(new T.CircleGeometry(1, 28), new T.MeshBasicMaterial({ color: 0xff5a14 })); m.rotation.x = -Math.PI / 2; m.position.set(me.x, base + .02, me.z); m.scale.set(.01, .01, 1); world.add(m); sink = { t: clock, m, fx: 0 }; close = null; wake(4500); },
    wide() { if (!cfg) return; wideS = { t: clock, f: cam.position.toArray() }; win = null; close = null; wake(2400); },
    fall() { if (!cfg) return; fallS = { t: clock }; win = null; wake(3200); },
    chase(o) { if (!ok() || !stage) return false; chaseEnd(); chaseBuild(o); CH.skin = o.skin; return true; },
    chaseEnd() { chaseEnd(); }, chasePush() { if (CH && CH.state === 'run') CH.vz = me.z + 14; }, chaseRunT() { return CH && CH.state === 'run' ? clock - CH.t0 : 0; }, chasing() { return !!CH; }, chaseWord() { return CH && (CH.ws || CH.word); }, chaseMade() { return CH ? CH.made || 0 : 0; },
    wake(ms) { wake(ms || 400); }, get _me() { return me; }, get _ch() { return CH; }, get _run() { return cfg && cfg.run; }, get _pad() { return cfg && cfg.pad; }, get _cfg() { return cfg; },   // テスト用
    emote(k) { if (!stage || win || rv || cut || gi || sink) return false; if (emo && self) skel(self, false); emo = { k, t: clock }; wake(3000); return true; },
    emoteBy(k) { if (!riv) return; if (remo) skel(riv.o, false); remo = { k, t: clock }; wake(3000); },
    closeup() { if (!cfg || !bossItem) return; close = { t: clock, f: cam.position.toArray() }; win = null; react(bossItem.g, 'smug', 6, bossItem.s); wake(1600); },
    joke(i, id) { if (!cfg) return; const it = list()[i]; if (!it) return; const o = figure(id, 0, it.s * .92); o.position.y = it.g.children.length > 2 ? it.s * .9 : 0; it.g.add(o); bang('put'); react(o, 'trouble', 2.2, it.s * .92); setTimeout(() => { if (o.parent) { const p = it.g.position; o.parent.remove(o); burst(p.x, p.y + o.position.y, p.z, it.s * .7); } }, 2300); wake(2600); },   // ネタ絵：少しだけ現れて消える
    react(i, k, dur) { if (!cfg) return; const it = list()[i]; if (it) react(it.g, k, dur || 1.8, it.s); },
    calm() { cut = null; close = null; win = null; rv = null; turn = null; wideS = null; fallS = null; if (self) { drop(self); self = null; } },
    // 回答者2人：もう1人の位置（p＝[x, y, z, 向き, 上下]）とスキン
    // CPUのライバル：c＝スキン（null で消す）、goal＝[x, z] か マスの番号 か 'boss'、aggro＝じゃまをしに来る
    bot(c, far) { if (!c) { bot = null; if (riv) { drop(riv.o); riv = null; } return; } if (!bot) bot = { c, far: !!far, x: far ? 1.5 : me.x + 1.3, z: far ? -2.4 : me.z, y: 0, vy: 0, yaw: 0, kn: { x: 0, z: 0 }, goal: null, aggro: false, cool: 0, hitT: -9 }; bot.c = c; wake(300); },
    botGo(i) { if (!bot || !cfg) return; bot.goal = i == null ? null : i === 'boss' ? [cfg.bx + .7, 1] : [(MIR ? -1 : 1) * (i - (cfg.n - 1) / 2), bot.far && !cfg.inBoss ? -2.3 : .25]; wake(300); },
    set botAggro(x) { if (bot) { if (x && !bot.aggro) bot.cool = clock + 1.2; bot.aggro = !!x; wake(300); } },
    botKnock(d) { if (!bot) return; bot.kn = { x: d[0] * 7.5, z: d[1] * 7.5 }; if (!bot.y) { bot.vy = 4.2; bot.y = .001; } bot.hitT = clock; wake(900); },
    get botHit() { return bot ? clock - bot.hitT : 99; },
    tapRival, boom, oppHit() { hitT = clock; wake(600); },   // 対面：相手の手を動かす
    get botP() { return bot && [bot.x, bot.z, bot.y]; },
    get botFlat() { return !!(riv && clock < riv.flatT); },
    rival(p, c) { if (!cfg || !world) return; if (!riv || riv.c !== c) { if (riv) drop(riv.o); riv = { o: person(c), c, flatT: -9, punch: -9 }; world.add(riv.o); riv.o.position.set(p[0], 0, p[2]); } riv.p = p; wake(300); },
    rivalPunch() { if (riv) riv.punch = clock; wake(300); },
    breakCap(i, id) { const it = items[i]; if (!it || it.o || cfg.peek != null) return; const p = it.g.position, y0 = p.y, nb = cfg.nA, yb = nb ? nb.bot + .02 : y0 - 1.2; cfg.peek = i;   // カンニング（動画2125・図解）：空いたマスの下のブロックを壊すと、下の答えの列が直接見える
      burst(p.x, y0, p.z, 1); bang('brk'); const dk = new T.MeshBasicMaterial({ color: 0x15171c, depthTest: false }), wl = new T.MeshBasicMaterial({ color: 0x3a3f47, depthTest: false }), pit = new T.Group(), h = y0 - yb + .1;
      const add = (w, hh, d, m, x, y, z) => { const b = new T.Mesh(new T.BoxGeometry(w, hh, d), m); b.position.set(x, y, z); b.renderOrder = 8; pit.add(b); };
      add(.92, .02, .92, dk, 0, -h, 0); add(.04, h, .92, wl, -.46, -h / 2, 0); add(.04, h, .92, wl, .46, -h / 2, 0); add(.92, h, .04, wl, 0, -h / 2, -.46); add(.92, h, .04, dk, 0, -h / 2, .46);
      pit.position.set(p.x, y0 + .01, p.z); world.add(pit); const f = figure(id, 0, .9); f.position.set(p.x, yb, p.z); f.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.depthTest = false; } o.renderOrder = 9; }); world.add(f); cfg.pit = [pit, f];   /* 壊した穴から、下に並んでいる本物の答えが見える（床の下なので手前に描く） */
      me.pitch = Math.min(me.pitch, -.75); wake(1500); },
    peekClose() { if (cfg && cfg.pit) { cfg.pit.forEach(drop); cfg.pit = null; wake(100); } },
    // 殴る：前にいて近ければ、飛ばす向きを返す
    punch() { punchT = clock; wake(300); if (!riv || !riv.p || isQ()) return null; const dx = riv.p[0] - me.x, dz = riv.p[2] - me.z, d = Math.hypot(dx, dz); if (d > 1.8 || d < .01) return null; const f = (dx * -Math.sin(me.yaw) + dz * -Math.cos(me.yaw)) / d; return f > .45 ? [dx / d, dz / d] : null; },
    knock(dx, dz) { kn.x = dx * 7.5; kn.z = dz * 7.5; if (!me.y) { me.vy = 4.2; me.y = .001; } wake(900); },
    side(v) { side = v || 0; },
    remoteSwing() { remSw = clock; wake(300); },
    remoteHam(ms) { remFlat = clock + .22 + ms / 1000; wake(ms + 400); },
    squash(ms) { flatT = clock + ms / 1000; kn = { x: 0, z: 0 }; wake(ms + 200); },
    get flat() { return clock < flatT; },
    hammer(ms) { if (!riv) return false; riv.flatT = clock + .22 + ms / 1000; if (ham) drop(ham.o); const o = new T.Group(), wood = new T.MeshLambertMaterial({ color: 0x8a5a2b }), head = new T.MeshLambertMaterial({ color: 0x6b4423 }); const h = new T.Mesh(new T.BoxGeometry(.12, 1.1, .12), wood); h.position.y = 1.05; const b = new T.Mesh(new T.BoxGeometry(.9, .5, .5), head); b.position.y = .25; o.add(h, b); o.scale.setScalar(1.1); world.add(o); ham = { o, t: clock }; wake(1200); return true; },
    preload(ids) { if (ok()) ids.forEach(id => texture(id, 0)); },   // 隣の部屋の候補の絵を先に読みこむ（入ったときに空白にならないように）
    result(w) { if (!cfg || !st) return; close = null; win = null; rv = { t: clock, w: !!w }; orb.yaw = orb.pitch = 0; orb.zoom = 1; if (stage && !stage.querySelector('.zb')) stage.insertAdjacentHTML('beforeend', '<div class="zb"><button data-z="-1" aria-label="寄る">＋</button><button data-z="1" aria-label="引く">－</button></div>'); if (!self) { self = person(st.skins.a); world.add(self); } if (setter) setter.visible = false; if (help) { drop(help.o); help = null; } wake(w ? 3600 : 900); }, enter() {   // 「となりの部屋へ」：一瞬で移らず、穴を通って歩いて入り、最後の1体の方を向く
      if (!cfg || !cfg.open || cfg.inBoss || dash.length) return; const zc = DZ + DW / 2; let p = { x: me.x, z: me.z };
      dash = [[cfg.half - .7, zc], [cfg.bx0 + 1.2, zc], [cfg.bx, 2.8]].map(([x, z], k) => { const d = { x, z, yaw: k === 2 ? 0 : -Math.atan2(x - p.x, -(z - p.z)), pitch: k === 2 ? -.16 : -.08, sp: 4.2 }; p = d; return d; });
      turn = null; wake(6000);
    },
    get aim() { return aim; }, get busy() { return jobs.length; }, get open() { return !!cfg && cfg.open; }, get door() { return door.map(x => x.n); }, onPose: null, onDrag: null, onSound: null, onEnter: null, me
  };
})();
