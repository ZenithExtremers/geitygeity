// ショート動画で保存：試合を縦長（720×1280）の動画に録って、結果画面から保存・共有する
// 録るのは3D画面・字幕・お題・流れるコメントと、効果音と声だけ（BGMは権利の都合で録らない）
(() => {
  const W = 720, H = 1280, SEG = 170000;   // 1本の長さの上限：約3分。2本を半分ずらして回し、終わったとき長いほうを使う
  let cv = null, x = null, last = null, lx = null, stream = null, tap = null, recs = [], tick = 0, blob = null, mime = '', on = false, t0 = 0, info = () => ({});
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
      Rec.stop(); blob = null; if (!ok() || Rec.off && Rec.off()) return;
      try {
        mime = pickMime(); cv = document.createElement('canvas'); cv.width = W; cv.height = H; x = cv.getContext('2d'); stream = cv.captureStream(30);
        tap = window.SndTap && window.SndTap(); if (tap) tap.stream.getAudioTracks().forEach(t => stream.addTrack(t));
        on = true; t0 = Date.now(); draw(); recs = [rec()]; tick = setInterval(() => { draw(); rotate(); }, 33);
      } catch (e) { Rec.stop(); }
    },
    frame,
    finish(cb) {   // 試合が終わったら呼ぶ。いちばん長く録れているものを動画にする
      if (!on || !recs.length) return; on = false; clearInterval(tick); const best = recs.reduce((a, b) => (a.t < b.t ? a : b)), others = recs.filter(r => r !== best); recs = [];
      others.forEach(r => { try { r.mr.stop(); } catch (e) { } });
      best.mr.onstop = () => { blob = best.chunks.length ? new Blob(best.chunks, { type: mime.split(';')[0] }) : null; stream && stream.getTracks().forEach(t => t.stop()); if (cb) cb(!!blob); };
      try { best.mr.stop(); } catch (e) { if (cb) cb(false); }
    },
    stop() { on = false; clearInterval(tick); recs.forEach(r => { try { r.mr.stop(); } catch (e) { } }); recs = []; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; },
    has: () => !!blob,
    async save() {   // 共有できる端末は共有シート（写真に保存・そのまま投稿）、できなければダウンロード
      if (!blob) return false; const d = new Date(), p = n => String(n).padStart(2, '0'), ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const name = `geitygeity_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.${ext}`, f = new File([blob], name, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'ゲイティゲイティ' }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; } }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return true;
    },
    get blob() { return blob; },
  };
})();
