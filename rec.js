// ショート動画で保存：試合を縦長（720×1280）の動画に録って、結果画面から保存・共有する
// 録るのは3D画面・字幕・お題・流れるコメントと、効果音と声だけ（BGMは権利の都合で録らない）
(() => {
  const W = 720, H = 1280, SEG = 170000;   // 1本の長さの上限：約3分。2本を半分ずらして回し、終わったとき長いほうを使う
  let marks = [], bestT = 0, hl = null, cv = null, x = null, last = null, lx = null, stream = null, tap = null, recs = [], tick = 0, blob = null, mime = '', on = false, t0 = 0, info = () => ({});
  const pickMime = () => ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
  const ok = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && pickMime());
  function frame(gl) {   // 3D を描いた直後に呼ばれる：写しを取っておく（WebGL の絵はあとから読めないため）
    if (!on || !gl.width) return; if (!last) { last = document.createElement('canvas'); lx = last.getContext('2d'); }
    if (last.width !== gl.width || last.height !== gl.height) { last.width = gl.width; last.height = gl.height; }
    lx.clearRect(0, 0, last.width, last.height); lx.drawImage(gl, 0, 0);
  }
  function wrap(t, max) { const out = []; let line = ''; for (const ch of t) { if (x.measureText(line + ch).width > max) { out.push(line); line = ch; } else line += ch; } if (line) out.push(line); return out.slice(0, 3); }
  function text(t, y, size, fill, stroke) { x.font = `800 ${size}px sans-serif`; x.textAlign = 'center'; x.lineJoin = 'round'; wrap(t, W - 60).forEach((l, i) => { const yy = y + i * size * 1.25; x.lineWidth = size * .22; x.strokeStyle = stroke; x.strokeText(l, W / 2, yy); x.fillStyle = fill; x.fillText(l, W / 2, yy); }); }
  function draw() {
    if (!on) return; const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5aa9ee'); g.addColorStop(1, '#b8dcfa'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const st = document.querySelector('#stage'), sr = st && st.getBoundingClientRect(), top = 190;
    if (last && last.width) { const k = W / last.width, h = Math.min(H - top - 260, last.height * k); x.drawImage(last, 0, 0, last.width, h / k, 0, top, W, h);
      if (sr) document.querySelectorAll('#stage .nico span').forEach(e => { const r = e.getBoundingClientRect(), kx = W / sr.width; x.font = `800 ${Math.round(17 * kx)}px sans-serif`; x.textAlign = 'left'; x.lineWidth = 6; x.strokeStyle = '#15151f'; const yy = top + (r.top - sr.top + r.height * .8) * kx; x.strokeText(e.textContent, (r.left - sr.left) * kx, yy); x.fillStyle = '#fff'; x.fillText(e.textContent, (r.left - sr.left) * kx, yy); }); }
    const i = info() || {}; if (i.title) text(i.title, 90, 40, '#fff', '#15151f');
    const cap = document.querySelector('#cap'); const ct = cap && !cap.hidden && cap.textContent.trim(); if (ct) text(ct, H - 210, 50, '#ffd60a', '#15151f');
    if (i.left) { x.font = '800 30px sans-serif'; x.textAlign = 'right'; x.fillStyle = '#15151f'; x.fillText(i.left, W - 30, 160); }
    x.font = '800 28px sans-serif'; x.textAlign = 'center'; x.fillStyle = '#15151fb0'; x.fillText('ゲイティゲイティ', W / 2, H - 40);
  }
  function rec() {   // 1本ぶんの録画を始める
    const r = { mr: new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2500000 }), chunks: [], t: Date.now() };
    r.mr.ondataavailable = e => { if (e.data && e.data.size) r.chunks.push(e.data); }; r.mr.start(1000); return r;
  }
  function rotate() { const now = Date.now(); recs = recs.map(r => { if (now - r.t < SEG) return r; try { r.mr.stop(); } catch (e) { } return rec(); }); if (recs.length === 1 && now - t0 > SEG / 2) recs.push(rec()); }
  const Rec = window.Rec = {
    ok,
    set info(f) { info = f; },
    start() {   // 試合の始まりに呼ぶ（設定で「録らない」ならなにもしない）
      Rec.stop(); blob = null; hl = null; marks = []; if (!ok() || Rec.off && Rec.off()) return;
      try {
        mime = pickMime(); cv = document.createElement('canvas'); cv.width = W; cv.height = H; x = cv.getContext('2d'); stream = cv.captureStream(30);
        tap = window.SndTap && window.SndTap(); if (tap) tap.stream.getAudioTracks().forEach(t => stream.addTrack(t));
        on = true; t0 = Date.now(); draw(); recs = [rec()]; tick = setInterval(() => { draw(); rotate(); }, 33);
      } catch (e) { Rec.stop(); }
    },
    frame,
    finish(cb) {   // 試合が終わったら呼ぶ。いちばん長く録れているものを動画にする
      if (!on || !recs.length) return; on = false; clearInterval(tick); const best = recs.reduce((a, b) => (a.t < b.t ? a : b)); bestT = best.t; const others = recs.filter(r => r !== best); recs = [];
      others.forEach(r => { try { r.mr.stop(); } catch (e) { } });
      best.mr.onstop = () => { blob = best.chunks.length ? new Blob(best.chunks, { type: mime.split(';')[0] }) : null; stream && stream.getTracks().forEach(t => t.stop()); if (cb) cb(!!blob); };
      try { best.mr.stop(); } catch (e) { if (cb) cb(false); }
    },
    stop() { on = false; clearInterval(tick); recs.forEach(r => { try { r.mr.stop(); } catch (e) { } }); recs = []; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; },
    has: () => !!blob,
    mark(label, before = 4, after = 3) { if (on) marks.push({ t: Date.now(), b: before, a: after, label }); },   // 名シーンの印
    segs() {   // 印から、つなぐ区間（秒）を作る。重なりはまとめ、合計40秒まで。印がなければ最後の15秒
      const end = (Date.now() - bestT) / 1000; let L = marks.filter(m => m.t + m.a * 1000 > bestT).map(m => ({ s: Math.max(0, (m.t - bestT) / 1000 - m.b), e: (m.t - bestT) / 1000 + m.a, label: m.label })).sort((a, b) => a.s - b.s);
      const out = []; L.forEach(g => { const p = out[out.length - 1]; if (p && g.s <= p.e + .5) { p.e = Math.max(p.e, g.e); if (!p.label.includes(g.label)) p.label += '・' + g.label; } else out.push({ ...g }); });
      if (!out.length) return [];
      let tot = 0; const keep = []; for (const g of out.reverse()) { const d = g.e - g.s; if (tot + d > 40 && keep.length) break; keep.unshift(g); tot += d; } return keep;
    },
    hasHL: () => !!hl,
    async highlight(progress) {   // 録った動画から名シーンだけ再生して、もう一度録る（時間は名シーンの長さぶん）
      if (!blob) return false; const S = Rec.segs(); if (!S.length) return false;
      const v = document.createElement('video'); v.playsInline = true; v.src = URL.createObjectURL(blob); v.preload = 'auto';
      await new Promise(r => { v.onloadedmetadata = r; setTimeout(r, 3000); });
      if (!isFinite(v.duration)) { v.currentTime = 1e101; await new Promise(r => { v.ondurationchange = r; setTimeout(r, 2000); }); }   // MediaRecorder の webm は長さが入っていないので、いちど末尾まで飛ばして求める
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), st = c.captureStream(30);
      let A = null; try { A = new (window.AudioContext || window.webkitAudioContext)(); const src = A.createMediaElementSource(v), d = A.createMediaStreamDestination(); src.connect(d); d.stream.getAudioTracks().forEach(t => st.addTrack(t)); } catch (e) { v.muted = true; }
      const mr = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: 2500000 }), ch = []; mr.ondataavailable = e => { if (e.data && e.data.size) ch.push(e.data); };
      let lab = '', run = true, k = 0; const tot = S.reduce((a, q) => a + q.e - q.s, 0); let done = 0;
      const paint = () => { if (!run) return; g.drawImage(v, 0, 0, W, H); if (lab) { g.font = '800 44px sans-serif'; g.textAlign = 'left'; g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = '#15151f'; g.strokeText('★ ' + lab, 28, 168); g.fillStyle = '#ffd60a'; g.fillText('★ ' + lab, 28, 168); } requestAnimationFrame(paint); };
      paint(); mr.start(500); mr.pause();
      for (const q of S) {
        k++; lab = q.label; v.currentTime = Math.min(q.s, Math.max(0, (v.duration || 999) - .5)); await new Promise(r => { v.onseeked = r; setTimeout(r, 1500); });
        if (A && A.state !== 'running') await A.resume().catch(() => { }); await v.play().catch(() => { }); mr.resume();
        await new Promise(r => { const t = setInterval(() => { if (progress) progress(Math.min(tot, done + Math.max(0, v.currentTime - q.s)), tot); if (v.currentTime >= q.e - .05 || v.ended) { clearInterval(t); r(); } }, 60); });
        mr.pause(); v.pause(); done += q.e - q.s;
      }
      run = false; await new Promise(r => { mr.onstop = r; mr.resume(); mr.stop(); }); URL.revokeObjectURL(v.src); if (A) A.close().catch(() => { });
      hl = ch.length ? new Blob(ch, { type: mime.split(';')[0] }) : null; return !!hl;
    },
    url(which) { const b = which === 'hl' ? hl : blob; if (!b) return ''; return b._u || (b._u = URL.createObjectURL(b)); },   // プレビュー用
    name(which) { const b = which === 'hl' ? hl : blob, d = new Date(), p = n => String(n).padStart(2, '0'); return `geitygeity_${which === 'hl' ? 'meiscene_' : ''}${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.${b && b.type.includes('mp4') ? 'mp4' : 'webm'}`; },
    download(which) { const u = Rec.url(which); if (!u) return false; const a = document.createElement('a'); a.href = u; a.download = Rec.name(which); document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 1000); return true; },
    async save(which) {   // 共有できる端末は共有シート（写真に保存・そのまま投稿）、できなければダウンロード。which='hl' で名シーン
      const blob = which === 'hl' ? hl : this.blob; if (!blob) return false; const d = new Date(), p = n => String(n).padStart(2, '0'), ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const name = `geitygeity_${which === 'hl' ? 'meiscene_' : ''}${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.${ext}`, f = new File([blob], name, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'ゲイティゲイティ' }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; } }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return true;
    },
    get blob() { return blob; },
  };
})();
