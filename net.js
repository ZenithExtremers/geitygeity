// 2台のスマホを直接つなぐ（PeerJS / WebRTC）。ゲームの中身は知らない。切れたら自動でつなぎ直す
(function () {
  'use strict';
  const PRE = 'geitygeity-a1-', BEAT = 2000, LOST = 9000;   // BEAT：生きている合図の間隔、LOST：これだけ何も来なければ切れたとみなす
  let peer = null, conn = null, host = false, code = '', key = '', mate = '', up = false, met = false, heard = 0, tick = 0, again = 0, since = 0, tries = 0, dead = true, gen = 0;
  const N = window.Net = { on: {}, get up() { return up; }, get code() { return code; }, get host() { return host; }, get active() { return !dead; } };
  const emit = (k, x) => { if (N.on[k]) N.on[k](x); };
  const script = src => new Promise((ok, ng) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); ng(); }; document.head.append(s); });
  let libs = null;
  const load = () => libs || (libs = Promise.all([window.Peer || script('lib/peer.js?v=155'), window.qrcode || script('lib/qr.js?v=204')]).catch(e => { libs = null; throw e; }));
  const opt = () => Object.assign({ debug: 0 }, window.PEER_OPT || {});

  function start(isHost, c) {
    stop(); dead = false; gen++; host = isHost; code = c; key = Math.random().toString(36).slice(2) + Date.now().toString(36); mate = ''; met = false; since = Date.now(); tries = 0;
    const g = gen; tick = setInterval(beat, BEAT);
    return load().then(() => { if (g === gen && !dead) open(); }).catch(() => { if (g === gen && !dead) fail('net'); });
  }
  N.make = () => start(true, String(1000 + Math.floor(Math.random() * 9000)));
  N.join = c => start(false, c);
  N.send = o => { if (!up || !conn || !conn.open) return false; try { conn.send(o); return true; } catch (_) { return false; } };
  function stop() { dead = true; up = false; clearInterval(tick); clearTimeout(again); again = 0; const c = conn, p = peer; conn = peer = null; try { if (c) c.close(); } catch (_) { } try { if (p) p.destroy(); } catch (_) { } }
  N.close = () => { const c = conn; if (up && c) { try { c.send({ t: 'bye' }); } catch (_) { } const p = peer; conn = peer = null; setTimeout(() => { try { p.destroy(); } catch (_) { } }, 400); } stop(); };
  const fail = why => { stop(); emit('fail', why); };
  const retry = (f, ms) => { if (again || dead) return; again = setTimeout(() => { again = 0; if (!dead) f(); }, ms); };

  // 呼び出し役のサーバーに名前を出す（部屋を作った側は、番号がそのまま名前）
  function open() {
    if (peer) { const p = peer; peer = null; try { p.destroy(); } catch (_) { } }
    const p = peer = host ? new window.Peer(PRE + code, opt()) : new window.Peer(opt());
    p.on('open', () => { if (p !== peer) return; tries = 0; if (host) { if (!met) emit('room', code); } else dial(); });
    p.on('connection', c => { if (p === peer && host) answer(c); });
    p.on('disconnected', () => { if (p === peer && !dead) retry(() => { if (peer && peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch (_) { open(); } }, 1200); });
    p.on('error', e => {
      if (p !== peer || dead) return;
      if (e.type === 'unavailable-id') { if (!met) code = String(1000 + Math.floor(Math.random() * 9000)); return retry(open, met ? 3000 : 100); }
      if (e.type === 'peer-unavailable') { if (!met && Date.now() - since > 20000) return fail('none'); return retry(dial, 2500); }   // 相手がまだ画面を開いていないこともあるので、少し待つ
      if (e.type === 'browser-incompatible') return fail('old');
      if (!met && ++tries > 4) return fail('net');
      if (!up) retry(open, 2500);
    });
  }
  function dial() {
    if (dead || host || up || !peer || peer.destroyed) return; if (peer.disconnected) return retry(open, 500);
    const c = peer.connect(PRE + code, { reliable: true, serialization: 'json', metadata: { k: key } }); wire(c);
    setTimeout(() => { if (!dead && !up && !c.open && !again) { try { c.close(); } catch (_) { } if (!met && Date.now() - since > 45000) return fail('path'); dial(); } }, 12000);
  }
  function answer(c) {
    const k = c.metadata && String(c.metadata.k).slice(0, 60);
    if (!k || mate && k !== mate) { c.on('open', () => { try { c.send({ t: 'full' }); } catch (_) { } setTimeout(() => c.close(), 500); }); return; }
    wire(c, () => { mate = k; });
  }
  function wire(c, first) {
    const here = () => {
      if (dead || up && conn === c) return; if (first) { if (mate && mate !== String(c.metadata.k).slice(0, 60)) return c.close(); first(); }
      const old = conn; conn = c; up = true; heard = Date.now(); if (old && old !== c) try { old.close(); } catch (_) { }
      const back = met; met = true; emit('up', back);
    };
    c.on('open', here); if (c.open) here();
    c.on('data', d => {
      if (dead || !d || typeof d !== 'object') return; if (d.t === 'full') return fail('full'); if (c !== conn) return; heard = Date.now();
      if (d.t === 'beat') return; if (d.t === 'bye') { stop(); return emit('bye'); } try { emit('data', d); } catch (e) { console.warn(e); }
    });
    c.on('close', () => { if (c === conn) lost(); }); c.on('error', () => { if (c === conn) lost(); });
  }
  function lost() { if (!up || dead) return; up = false; const c = conn; conn = null; since = Date.now(); try { if (c) c.close(); } catch (_) { } emit('lost'); if (!host) retry(dial, 800); }
  function beat() {
    if (dead) return; if (up) { N.send({ t: 'beat' }); if (Date.now() - heard > LOST && !document.hidden) lost(); return; }
    if (met && !host && !again) retry(dial, 3000); if (host && peer && (peer.destroyed || peer.disconnected) && !again) retry(open, 500);
  }
  document.addEventListener('visibilitychange', () => {   // ほかのアプリから戻ってきたとき
    if (document.hidden || dead) return; heard = Math.max(heard, Date.now() - LOST + 4000); if (!met) since = Date.now(); if (peer && (peer.destroyed || peer.disconnected)) retry(open, 100);
  });
  // QRコードを1枚の絵（SVG）にする
  N.qr = text => { if (!window.qrcode) return ''; const q = window.qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges" role="img" aria-label="部屋に入るQRコード"><path d="M-3-3h${n + 6}v${n + 6}h-${n + 6}z" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; };
  N.drop = () => lost();   // テスト用
})();
