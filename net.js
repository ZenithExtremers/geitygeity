// スマホどうしを直接つなぐ（PeerJS / WebRTC）。ゲームの中身は知らない。切れたら自動でつなぎ直す
// 部屋を作った端末（id 0）が真ん中になり、入ってきた端末（id 1, 2）からの話を、ほかの端末へ取り次ぐ
(function () {
  'use strict';
  const PRE = 'geitygeity-a1-', BEAT = 2000, LOST = 9000;   // BEAT：生きている合図の間隔、LOST：これだけ何も来なければ切れたとみなす
  let peer = null, host = false, code = '', key = '', max = 1, met = false, tick = 0, again = 0, since = 0, tries = 0, dead = true, gen = 0;
  let links = {}, keys = [], seen = {};   // links：id → { c, up, heard }、keys：入ってきた順の合言葉（id − 1 番目）
  const up1 = id => !!(links[id] && links[id].up);
  const N = window.Net = {
    on: {}, get code() { return code; }, get host() { return host; }, get active() { return !dead; },
    get up() { return host ? N.ids.length > 0 : up1(0); }, get ids() { return Object.keys(links).map(Number).filter(up1); }
  };
  const emit = (k, ...x) => { if (N.on[k]) N.on[k](...x); };
  const script = src => new Promise((ok, ng) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); ng(); }; document.head.append(s); });
  let libs = null;
  const load = () => libs || (libs = Promise.all([window.Peer || script('lib/peer.js?v=156'), window.qrcode || script('lib/qr.js?v=204')]).catch(e => { libs = null; throw e; }));
  // スマホの回線どうしは直接つながらないことが多いので、中継（TURN）も用意する
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }];
  const opt = () => Object.assign({ debug: 0, config: { iceServers: ICE } }, window.PEER_OPT || {});

  /* 中継（Firebase）：同じWi-Fiでも、学校やお店のWi-Fiは端末どうしを直接つながせないことがある。
     直接つながらないときは、専用のFirebase（geitygeity）の geity/<部屋番号>/m に手紙を置いて受け渡す。
     手紙は { f:差出人, to:あて先, d:中身(JSON), t:時刻 }。あて先は部屋を作った端末が 'h'、入った端末は自分の合言葉。読んだ手紙は受け取った側が消す */
  const FB = window.GEITY_FB || { apiKey: 'AIzaSyDJZbZIUnVjbJcCBK0Xmd2PB4jV5eFmp1w', authDomain: 'geitygeity.firebaseapp.com', databaseURL: 'https://geitygeity-default-rtdb.asia-southeast1.firebasedatabase.app', projectId: 'geitygeity', storageBucket: 'geitygeity.firebasestorage.app', messagingSenderId: '806142018019', appId: '1:806142018019:web:7e809710d3075762c7a0d6' };   // ゲイティゲイティ専用の Firebase（公開してよい値。守りはルール）
  const FBV = 'https://www.gstatic.com/firebasejs/12.19.0/';
  let fb = null, inbox = null, relayOn = false, rc = {};   // rc：差出人 → 中継のつながり
  const fbInit = () => fb || (fb = (window.RELAY_MOCK ? Promise.resolve(window.RELAY_MOCK) : Promise.all(['app', 'auth', 'database'].map(n => import(FBV + 'firebase-' + n + '.js'))).then(async ([A, Au, D]) => {
    const app = A.getApps().find(a => a.name === 'geity') || A.initializeApp(FB, 'geity'), auth = Au.getAuth(app), db = D.getDatabase(app);
    await auth.authStateReady(); if (!auth.currentUser) await Au.signInAnonymously(auth);
    const ref = path => D.ref(db, 'geity/' + path);
    return {
      push: (c, o) => D.push(ref(c + '/m'), Object.assign(o, { t: D.serverTimestamp() })),
      listen: (c, me, cb) => { const q = D.query(ref(c + '/m'), D.orderByChild('to'), D.equalTo(me)); return D.onChildAdded(q, s => { const v = s.val(); D.remove(s.ref).catch(() => { }); cb(v); }); },
      wipe: c => D.remove(ref(c)).catch(() => { })
    };
  })).catch(e => { fb = null; throw e; }));
  // PeerJS のつながりと同じ形（on / send / close / open）にして、wire() をそのまま使う
  function relayConn(api, me, them, meta) {
    const hs = {}, c = { open: true, metadata: meta, peer: them, on: (k, f) => { (hs[k] = hs[k] || []).push(f); return c; }, fire: (k, x) => (hs[k] || []).forEach(f => f(x)) };
    let last = 0, later1 = 0, keep = null;
    const out = o => { if (c.open) api.push(code, { f: me, to: them, d: JSON.stringify(o) }).catch(() => { }); };
    c.send = o => { if (o && o.t === 'pos') { keep = o; const w = 200 - (Date.now() - last); if (w > 0) { if (!later1) later1 = setTimeout(() => { later1 = 0; last = Date.now(); out(keep); }, w); return; } last = Date.now(); } out(o); };   // 位置は1秒に5回まで
    c.close = () => { if (!c.open) return; c.open = false; delete rc[them]; c.fire('close'); };
    rc[them] = c; setTimeout(() => c.fire('open'), 0); return c;
  }
  function relay() {
    if (relayOn || dead || !code) return; relayOn = true; const g = gen, me = host ? 'h' : key;
    fbInit().then(api => {
      if (g !== gen || dead) return;
      inbox = api.listen(code, me, v => {
        if (g !== gen || dead || !v || typeof v.f !== 'string') return; let d; try { d = JSON.parse(v.d); } catch (_) { return; }
        let c = rc[v.f]; if (host && c && d && d.t === '_relay') { c.close(); c = null; }   // 入り直し
        if (!c) {
          if (host) { if (!d || d.t !== '_relay') return; c = relayConn(api, 'h', v.f, { k: v.f }); answer(c); setTimeout(() => c.send({ t: 'beat' }), 10); return; }
          if (v.f !== 'h') return; c = relayConn(api, key, 'h'); wire(c, 0);
        }
        setTimeout(() => c.fire('data', d), 0);
      });
      if (!host) api.push(code, { f: key, to: 'h', d: JSON.stringify({ t: '_relay' }) }).catch(() => { });
    }).catch(() => { relayOn = false; });
  }
  N.relay = () => relayOn;
  function start(isHost, c, m, k) {
    stop(); dead = false; gen++; host = isHost; code = c; max = m || 1; key = k || Math.random().toString(36).slice(2) + Date.now().toString(36);   // k：読み込み直したあと、同じ合言葉で同じ席に戻る met = false; since = Date.now(); tries = 0;
    const g = gen; tick = setInterval(beat, BEAT);
    if (!isHost) setTimeout(() => { if (g === gen && !dead && !up1(0)) relay(); }, 5000);   // 5秒たっても直接つながらなければ中継も使う
    return load().then(() => { if (g === gen && !dead) open(); }).catch(() => { if (g === gen && !dead && !isHost) relay(); else if (g === gen && !dead) fail('net'); });
  }
  N.make = m => start(true, String(1000 + Math.floor(Math.random() * 9000)), m);   // m：入れる人数（自分のほか）
  N.join = (c, k) => start(false, c, 0, k);
  Object.defineProperty(N, 'key', { get: () => key });
  const put = (id, o) => { const l = links[id]; if (!l || !l.up || !l.c.open) return false; try { l.c.send(o); return true; } catch (_) { return false; } };
  // to：相手の id。省くと全員へ
  N.send = (o, to) => {
    if (dead) return false;
    if (host) return (to == null ? N.ids : [to]).map(id => put(id, o)).some(Boolean);
    if (to != null) o = Object.assign({}, o, { to }); return put(0, o);
  };
  function stop() { dead = true; if (inbox) { try { inbox(); } catch (_) { } inbox = null; } Object.values(rc).forEach(c => { try { c.close(); } catch (_) { } }); rc = {}; relayOn = false; clearInterval(tick); clearTimeout(again); again = 0; const ls = links, p = peer; links = {}; keys = []; seen = {}; peer = null; Object.values(ls).forEach(l => { try { l.c.close(); } catch (_) { } }); try { if (p) p.destroy(); } catch (_) { } }
  N.close = () => { if (host && code && fb) fb.then(a => a.wipe(code)).catch(() => { }); const ls = Object.values(links).filter(l => l.up), p = peer; ls.forEach(l => { try { l.c.send({ t: 'bye' }); } catch (_) { } }); peer = null; links = {}; setTimeout(() => { try { if (p) p.destroy(); } catch (_) { } }, 400); stop(); };
  const fail = why => { stop(); emit('fail', why); };
  const retry = (f, ms) => { if (again || dead) return; again = setTimeout(() => { again = 0; if (!dead) f(); }, ms); };

  // 呼び出し役のサーバーに名前を出す（部屋を作った側は、番号がそのまま名前）
  function open() {
    if (peer) { const p = peer; peer = null; try { p.destroy(); } catch (_) { } }
    const p = peer = host ? new window.Peer(PRE + code, opt()) : new window.Peer(opt());
    p.on('open', () => { if (p !== peer) return; tries = 0; if (host) { if (!met) { emit('room', code); fbInit().then(a => { if (!dead && host) return a.wipe(code); }).then(() => relay()).catch(() => { }); } } else dial(); });
    p.on('connection', c => { if (p === peer && host) answer(c); });
    p.on('disconnected', () => { if (p === peer && !dead) retry(() => { if (peer && peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch (_) { open(); } }, 1200); });
    p.on('error', e => {
      if (p !== peer || dead) return;
      if (e.type === 'unavailable-id') { if (!met) code = String(1000 + Math.floor(Math.random() * 9000)); return retry(open, met ? 3000 : 100); }
      if (e.type === 'peer-unavailable') { if (!met && !relayOn && Date.now() - since > 20000) return fail('none'); return retry(dial, 2500); }   // 相手がまだ画面を開いていないこともあるので、少し待つ
      if (e.type === 'browser-incompatible') return fail('old');
      if (!met && ++tries > 4) return fail('net');
      if (!N.up) retry(open, 2500);
    });
  }
  function dial() {
    if (dead || host || up1(0) || !peer || peer.destroyed) return; if (peer.disconnected) return retry(open, 500);
    const c = peer.connect(PRE + code, { reliable: true, serialization: 'json', metadata: { k: key } }); wire(c, 0);
    setTimeout(() => { if (!dead && !up1(0) && !c.open && !again) { try { c.close(); } catch (_) { } if (!met && !relayOn && Date.now() - since > 45000) return fail('path'); dial(); } }, 12000);
  }
  // 部屋を作った側：同じ合言葉の人は同じ id に戻す。満員ならことわる
  function answer(c) {
    const k = c.metadata && String(c.metadata.k).slice(0, 60); let id = keys.indexOf(k) + 1;
    if (!id && k && keys.length < max) { keys.push(k); id = keys.length; }
    if (!id) { c.on('open', () => { try { c.send({ t: 'full' }); } catch (_) { } setTimeout(() => c.close(), 500); }); return; }
    wire(c, id);
  }
  function wire(c, id) {
    const here = () => {
      if (dead) return; const old = links[id]; if (old && old.c === c && old.up) return;
      links[id] = { c, up: true, heard: Date.now() }; if (old && old.c !== c) try { old.c.close(); } catch (_) { }
      const back = host ? !!seen[id] : met; seen[id] = 1; met = true; emit('up', id, back);
    };
    c.on('open', here); if (c.open) here();
    c.on('data', d => {
      const l = links[id]; if (dead || !d || typeof d !== 'object' || !l || l.c !== c) return; l.heard = Date.now();
      if (d.t === 'beat' || d.t === '_relay') return; if (d.t === 'full') return fail('full');
      if (d.t === 'bye') { if (!host) { stop(); return emit('bye', 0); } l.up = false; try { c.close(); } catch (_) { } return emit('bye', id); }
      if (host) {   // 取り次ぐ。だれから来たかは、ここで書きこむ（相手の言うことは信じない）
        d.fr = id; const to = d.to; delete d.to;
        if (to == null) N.ids.filter(x => x !== id).forEach(x => put(x, d)); else if (to !== 0) { put(+to, d); return; }
      } else if (!Number.isInteger(d.fr)) d.fr = 0;
      try { emit('data', d, d.fr); } catch (e) { console.warn(e && e.stack || e); }
    });
    c.on('close', () => { const l = links[id]; if (l && l.c === c) lost(id); }); c.on('error', () => { const l = links[id]; if (l && l.c === c) lost(id); });
  }
  function lost(id) { const l = links[id]; if (!l || !l.up || dead) return; l.up = false; since = Date.now(); try { l.c.close(); } catch (_) { } emit('lost', id); if (!host) retry(dial, 800); }
  function beat() {
    if (dead) return;
    Object.keys(links).map(Number).forEach(id => { const l = links[id]; if (!l.up) return; put(id, { t: 'beat' }); if (Date.now() - l.heard > LOST && !document.hidden) lost(id); });
    if (!host && relayOn && !up1(0) && fb) fb.then(a => { if (!dead && !up1(0)) a.push(code, { f: key, to: 'h', d: JSON.stringify({ t: '_relay' }) }).catch(() => { }); }).catch(() => { });   // 中継でもう一度あいさつ
    if (met && !host && !up1(0) && !again) retry(dial, 3000); if (host && peer && (peer.destroyed || peer.disconnected) && !again) retry(open, 500);
  }
  document.addEventListener('visibilitychange', () => {   // ほかのアプリから戻ってきたとき
    if (document.hidden || dead) return; Object.values(links).forEach(l => { l.heard = Math.max(l.heard, Date.now() - LOST + 4000); }); if (!met) since = Date.now(); if (peer && (peer.destroyed || peer.disconnected)) retry(open, 100);
  });
  // QRコードを1枚の絵（SVG）にする
  N.qr = text => { if (!window.qrcode) return ''; const q = window.qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges" role="img" aria-label="部屋に入るQRコード"><path d="M-3-3h${n + 6}v${n + 6}h-${n + 6}z" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; };
  N.drop = id => lost(id == null ? (host ? N.ids[0] : 0) : id);   // テスト用
})();
