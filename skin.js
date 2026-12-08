// スキン。中身は全部、マイクラと同じ並びの 64×64 の絵1枚（選ぶ・組む・描く・読みこむ、どれもこの形になる）
(function () {
  'use strict';
  // 体の部分：[左上x, 左上y, 幅, 高さ, 奥行き, 上に重ねる層のx, y]
  const BOX = { head: [0, 0, 8, 8, 8, 32, 0], body: [16, 16, 8, 12, 4, 16, 32], armR: [40, 16, 4, 12, 4, 40, 32], armL: [32, 48, 4, 12, 4, 48, 48], legR: [0, 16, 4, 12, 4, 0, 32], legL: [16, 48, 4, 12, 4, 0, 48] };
  // 1つの箱の6面の場所。right/left は本人から見た右・左
  const faces = (x, y, w, h, d) => ({ top: [x + d, y, w, d], bottom: [x + d + w, y, w, d], right: [x, y + d, d, h], front: [x + d, y + d, w, h], left: [x + d + w, y + d, d, h], back: [x + 2 * d + w, y + d, w, h] });
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = 64; return c; };
  const ctxOf = c => { const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; return x; };

  /* 組み立て */
  const OPT = {
    hair: ['なし', '短い', '長い', 'ツンツン', 'おだんご'], eye: ['点', '大きい', 'ねむい', '怒り', 'サングラス'], mouth: ['ふつう', 'にっこり', 'への字', 'ヒゲ'],
    hat: ['なし', 'キャップ', 'ニット', '王冠', 'ヘルメット', 'ヘッドホン'], top: ['無地', 'しましま', 'パーカー', 'スーツ', 'ハート', '虹色']
  };
  const COL = { skin: ['#ffd9b8', '#f0b98d', '#d9996a', '#a86b42', '#6b4128', '#a8dfff', '#9be08a', '#c9a6f5'], any: ['#f4f5f8', '#9aa0ab', '#2a2d38', '#e8322b', '#ff8a1f', '#ffd60a', '#34c759', '#1f8f86', '#2f9bd6', '#2f4bd0', '#8b3fd0', '#ff7ab8', '#7a4a26'] };
  const PART = [['skin', '肌', 'skin'], ['hair', '髪'], ['hairC', '髪の色', 'any'], ['eye', '目'], ['mouth', '口'], ['hat', '帽子'], ['hatC', '帽子の色', 'any'], ['top', '服'], ['topC', '服の色', 'any'], ['topC2', '服の2つ目の色', 'any'], ['legC', 'ズボンの色', 'any'], ['shoeC', 'くつの色', 'any']];
  const DEF = { skin: '#f0b98d', hair: 1, hairC: '#7a4a26', eye: 0, mouth: 0, hat: 0, hatC: '#1f8f86', top: 0, topC: '#ff8a1f', topC2: '#ffd60a', legC: '#2f4bd0', shoeC: '#2a2d38' };
  const P = (name, o) => ({ name, p: { ...DEF, ...o } });
  const PRESETS = [
    P('オレンジ', { hat: 2, hatC: '#1f8f86', legC: '#8b3fd0' }),
    P('出題者', { skin: '#e8ae86', hat: 1, hatC: '#8b3fd0', topC: '#2f9bd6', legC: '#2a2d38' }),
    P('ゲイティ推し', { hair: 3, hairC: '#ff7ab8', top: 5, legC: '#f4f5f8', mouth: 1 }),
    P('警備の人', { hat: 1, hatC: '#2f4bd0', mouth: 3, topC: '#2f4bd0', top: 3, topC2: '#ffd60a', hair: 1, hairC: '#2a2d38', legC: '#2a2d38' }),
    P('王さま', { hat: 3, hatC: '#ffd60a', topC: '#e8322b', topC2: '#f4f5f8', top: 2, mouth: 3, hairC: '#f4f5f8', legC: '#8b3fd0' }),
    P('会社員', { top: 3, topC: '#9aa0ab', topC2: '#e8322b', eye: 2, mouth: 2, hairC: '#2a2d38', legC: '#9aa0ab' }),
    P('ハート好き', { skin: '#ffd9b8', hair: 2, hairC: '#7a4a26', top: 4, topC: '#ff7ab8', topC2: '#f4f5f8', mouth: 1, eye: 1, legC: '#f4f5f8', shoeC: '#e8322b' }),
    P('宇宙', { hat: 4, hatC: '#f4f5f8', topC: '#f4f5f8', topC2: '#ff8a1f', top: 1, legC: '#f4f5f8', shoeC: '#9aa0ab' }),
    P('ラジオ', { hat: 5, hatC: '#e8322b', hair: 3, hairC: '#2a2d38', top: 2, topC: '#2a2d38', topC2: '#34c759', eye: 1, legC: '#9aa0ab' }),
    P('セレブ', { eye: 4, hair: 4, hairC: '#ffd60a', top: 3, topC: '#2a2d38', topC2: '#ffd60a', mouth: 1, legC: '#2a2d38' }),
    P('青い人', { skin: '#a8dfff', hair: 3, hairC: '#2f9bd6', topC: '#2f4bd0', topC2: '#f4f5f8', top: 1, eye: 1, legC: '#1f8f86' }),
    P('カエルっぽい人', { skin: '#9be08a', hair: 0, eye: 1, mouth: 1, hat: 2, hatC: '#34c759', top: 2, topC: '#34c759', topC2: '#ffd60a', legC: '#f4f5f8', shoeC: '#ff8a1f' })
  ];
  const shade = (h, k) => { const n = parseInt(h.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };
  function paint(p) {
    p = { ...DEF, ...p }; const c = make(), x = ctxOf(c), R = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    const F = (k, up) => { const b = BOX[k]; return up ? faces(b[5], b[6], b[2], b[3], b[4]) : faces(b[0], b[1], b[2], b[3], b[4]); };
    const all = (k, col, up) => { const f = F(k, up); for (const n in f) R(n === 'top' ? shade(col, 1.06) : n === 'bottom' ? shade(col, .8) : n === 'back' ? shade(col, .94) : col, ...f[n]); };
    const K = '#1a1a26', h = F('head'), u = F('head', 1), fr = h.front;
    // 頭
    all('head', p.skin); const px = (col, a, b, w = 1, hh = 1) => R(col, fr[0] + a, fr[1] + b, w, hh);
    if (p.eye === 0) { px(K, 2, 4, 1, 2); px(K, 5, 4, 1, 2); } if (p.eye === 1) { px('#fff', 1, 4, 2, 2); px('#fff', 5, 4, 2, 2); px(K, 2, 4, 1, 2); px(K, 5, 4, 1, 2); }
    if (p.eye === 2) { px(shade(p.skin, .7), 1, 4, 2); px(shade(p.skin, .7), 5, 4, 2); px(K, 1, 5, 2); px(K, 5, 5, 2); } if (p.eye === 3) { px(K, 1, 3); px(K, 2, 4); px(K, 6, 3); px(K, 5, 4); px('#e8322b', 2, 5); px('#e8322b', 5, 5); }
    if (p.eye === 4) { px(K, 0, 4, 8); px(K, 1, 5, 2); px(K, 5, 5, 2); px('#8fd8ff', 1, 4); px('#8fd8ff', 5, 4); }
    const mc = shade(p.skin, .5); if (p.mouth === 0) px(mc, 3, 7, 2); if (p.mouth === 1) { px(mc, 2, 6); px(mc, 5, 6); px(mc, 3, 7, 2); } if (p.mouth === 2) { px(mc, 3, 6, 2); px(mc, 2, 7); px(mc, 5, 7); } if (p.mouth === 3) { px(p.hairC, 2, 6, 4); px(p.hairC, 1, 7, 2); px(p.hairC, 5, 7, 2); px(mc, 3, 7, 2); }
    if (p.hair) {
      const H = p.hairC, D = shade(H, .84); R(H, ...h.top); R(H, fr[0], fr[1], 8, 2); R(H, h.right[0], h.right[1], 8, 3); R(H, h.left[0], h.left[1], 8, 3); R(D, h.back[0], h.back[1], 8, p.hair === 2 ? 8 : 5); R(H, h.right[0], h.right[1], 4, 5); R(H, h.left[0] + 4, h.left[1], 4, 5); px(H, 0, 2); px(H, 7, 2);
      if (p.hair === 2) { R(H, h.right[0], h.right[1], 6, 8); R(H, h.left[0] + 2, h.left[1], 6, 8); const b = F('body', 1).back; R(D, b[0] + 1, b[1], 6, 4); }
      if (p.hair === 3) { [0, 2, 4, 6].forEach(i => { R(H, u.front[0] + i, u.front[1], 1, 2); R(H, u.back[0] + i, u.back[1], 1, 4); R(H, u.right[0] + i, u.right[1], 1, 2); R(H, u.left[0] + i + 1, u.left[1], 1, 2); for (let j = 0; j < 8; j += 2) R(H, u.top[0] + i, u.top[1] + j, 1, 1); }); }
      if (p.hair === 4) { R(H, u.top[0] + 2, u.top[1] + 1, 4, 4); R(D, u.back[0] + 2, u.back[1], 4, 2); }
    }
    if (p.hat) {
      const H = p.hatC, D = shade(H, .8), ring = (y, n, col) => ['front', 'right', 'left', 'back'].forEach(k => R(col, u[k][0], u[k][1] + y, 8, n));
      if (p.hat === 1) { R(H, ...u.top); ring(0, 2, H); R(D, u.front[0], u.front[1] + 2, 8, 1); } if (p.hat === 2) { R(H, ...u.top); ring(0, 2, H); ring(2, 1, D); R('#fff', u.top[0] + 3, u.top[1] + 3, 2, 2); }
      if (p.hat === 3) ['front', 'right', 'left', 'back'].forEach(k => { R(H, u[k][0], u[k][1] + 1, 8, 2); [0, 3, 4, 7].forEach(i => R(H, u[k][0] + i, u[k][1], 1, 1)); R('#e8322b', u[k][0] + 3, u[k][1] + 2, 2, 1); });
      if (p.hat === 4) { R(H, ...u.top); ring(0, 2, H); ['right', 'left', 'back'].forEach(k => R(H, ...u[k])); R(H, u.front[0], u.front[1], 1, 8); R(H, u.front[0] + 7, u.front[1], 1, 8); R(H, u.front[0], u.front[1] + 7, 8, 1); x.fillStyle = '#8fd8ff'; R('#8fd8ff', u.front[0] + 1, u.front[1] + 2, 2, 1); }
      if (p.hat === 5) { R(H, u.top[0], u.top[1] + 3, 8, 2); R(H, u.right[0] + 3, u.right[1], 2, 3); R(H, u.left[0] + 3, u.left[1], 2, 3); R(D, u.right[0] + 2, u.right[1] + 3, 4, 3); R(D, u.left[0] + 2, u.left[1] + 3, 4, 3); }
    }
    // 服
    const A = p.topC, B = p.topC2, b = F('body'), bf = b.front; all('body', A);
    ['armR', 'armL'].forEach(k => { all(k, p.skin); const f = F(k), n = p.top === 2 || p.top === 3 ? 10 : 5; R(A, ...f.top); ['front', 'right', 'left', 'back'].forEach(s => { R(s === 'back' ? shade(A, .94) : A, f[s][0], f[s][1], 4, n); if (p.top === 1) for (let i = 2; i < n; i += 4) R(B, f[s][0], f[s][1] + i, 4, 2); if (p.top === 5) ['#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#0a84ff'].forEach((q, i) => R(q, f[s][0], f[s][1] + i, 4, 1)); }); });
    const side = ['front', 'right', 'left', 'back'];
    if (p.top === 1) side.forEach(s => { for (let i = 2; i < 12; i += 4) R(B, b[s][0], b[s][1] + i, b[s][2], 2); });
    if (p.top === 2) { R(shade(A, .8), bf[0] + 1, bf[1] + 7, 6, 3); R(B, bf[0] + 3, bf[1], 1, 4); R(B, bf[0] + 4, bf[1], 1, 4); R(shade(A, .85), b.back[0] + 1, b.back[1], 6, 4); }
    if (p.top === 3) { R('#fff', bf[0] + 2, bf[1], 4, 2); R('#fff', bf[0] + 3, bf[1] + 2, 2, 4); R(B, bf[0] + 3, bf[1], 2, 1); R(B, bf[0] + 3, bf[1] + 1, 1, 5); R(K, bf[0] + 4, bf[1] + 8, 1, 1); R(K, bf[0] + 4, bf[1] + 10, 1, 1); }
    if (p.top === 4) ['.11.11.', '1111111', '1111111', '.11111.', '..111..', '...1...'].forEach((r, j) => [...r].forEach((q, i) => { if (q === '1') R(B, bf[0] + i + (i > 3 ? 0 : 0), bf[1] + 3 + j, 1, 1); }));
    if (p.top === 5) side.forEach(s => ['#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#0a84ff', '#bf5af2'].forEach((q, i) => R(q, b[s][0], b[s][1] + i * 2, b[s][2], 2)));
    ['legR', 'legL'].forEach(k => { all(k, p.legC); const f = F(k); side.forEach(s => R(p.shoeC, f[s][0], f[s][1] + 9, 4, 3)); R(p.shoeC, ...f.bottom); });
    return c;
  }

  /* 読みこみ：64×64、古い64×32、その整数倍の大きさ */
  function fromImage(im) {
    const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = w / 64;
    if (k < 1 || k % 1 || k > 16 || !(h === 64 * k || h === 32 * k)) throw new Error('size');
    const c = make(), x = ctxOf(c); x.drawImage(im, 0, 0, w, h, 0, 0, 64, h / k);
    if (h === 32 * k) {   // 古い形は左の手足がないので、右をうらがえして作る
      const mir = (from, to) => { const a = faces(...BOX[from].slice(0, 5)), b = faces(...BOX[to].slice(0, 5)), sw = { right: 'left', left: 'right' }; for (const n in a) { const s = a[sw[n] || n], d = b[n]; x.save(); x.translate(d[0] + d[2], d[1]); x.scale(-1, 1); x.drawImage(c, ...s, 0, 0, d[2], d[3]); x.restore(); } };
      mir('armR', 'armL'); mir('legR', 'legL');
    }
    // 土台の層にすき間があると体が透けるので、うめる
    const d = x.getImageData(0, 0, 64, 64); let solid = 0;
    for (const n in BOX) { const f = faces(...BOX[n].slice(0, 5)); for (const s in f) { const [a, b, fw, fh] = f[s]; for (let j = b; j < b + fh; j++) for (let i = a; i < a + fw; i++) { const q = (j * 64 + i) * 4; if (d.data[q + 3] > 127) { solid++; d.data[q + 3] = 255; } else if (!(n[0] === 'a')) { d.data[q] = d.data[q + 1] = d.data[q + 2] = 40; d.data[q + 3] = 255; } } } }
    if (solid < 400) throw new Error('empty');
    x.putImageData(d, 0, 0); return c;
  }
  // 腕が3マス幅の形か
  const slim = c => ctxOf(c).getImageData(54, 20, 1, 1).data[3] < 128;
  // 上の層を土台に重ねて1枚にする（描くとき用）
  function flat(c) { const o = make(), x = ctxOf(o); x.drawImage(c, 0, 0); for (const n in BOX) { const b = BOX[n], s = faces(b[5], b[6], b[2], b[3], b[4]), d = faces(...b.slice(0, 5)); for (const k in s) x.drawImage(c, ...s[k], ...d[k]); for (const k in s) x.clearRect(...s[k]); } return o; }

  // 前（後ろ）から見た平らな絵
  function draw(to, c, back) {
    const x = to.getContext('2d'), s = to.width / 18; x.imageSmoothingEnabled = false; x.clearRect(0, 0, to.width, to.height);
    const w = slim(c) ? 3 : 4, f = back ? 'back' : 'front', put = (k, dx, dy, dw) => { const b = BOX[k]; [0, 1].forEach(u => { const r = faces(b[u ? 5 : 0], b[u ? 6 : 1], dw || b[2], b[3], b[4])[f], e = u ? .35 : 0; x.drawImage(c, ...r, (dx - e) * s, (dy - e) * s, (r[2] + 2 * e) * s, (r[3] + 2 * e) * s); }); };
    const L = back ? ['armL', 'legL', 'legR', 'armR'] : ['armR', 'legR', 'legL', 'armL'];
    put(L[1], 5, 21); put(L[2], 9, 21); put('body', 5, 9); put(L[0], 5 - w, 9, w); put(L[3], 13, 9, w); put('head', 5, 1);
  }

  /* 保存する形：{ kind:'set', n } / { kind:'parts', p } / { kind:'data', d:PNG } */
  const cache = {};
  function get(s, role) {
    const key = JSON.stringify(s || 0) + role; if (cache[key]) return cache[key];
    if (s && s.kind === 'parts') return cache[key] = paint(s.p);
    if (s && s.kind === 'data') { const c = paint(PRESETS[role === 'q' ? 1 : 0].p); cache[key] = c; c.ready = new Promise(ok => { const im = new Image(); im.onload = () => { const x = ctxOf(c); x.clearRect(0, 0, 64, 64); x.drawImage(im, 0, 0, 64, 64); ok(); if (window.Skin.onload) window.Skin.onload(c); }; im.onerror = () => ok(); im.src = s.d; }); return c; }
    const n = s && s.kind === 'set' && PRESETS[s.n] ? s.n : role === 'q' ? 1 : 0; return cache[key] = paint(PRESETS[n].p);
  }
  const valid = s => !!s && (s.kind === 'set' && !!PRESETS[s.n] || s.kind === 'parts' && s.p && typeof s.p === 'object' && PART.every(([k, , c]) => c ? /^#[0-9a-f]{6}$/i.test(s.p[k]) : Number.isInteger(s.p[k]) && s.p[k] >= 0 && s.p[k] < OPT[k].length) || s.kind === 'data' && typeof s.d === 'string' && /^data:image\/png;base64,[\w+/=]+$/.test(s.d) && s.d.length < 60000);

  // 描く場所：[名前, その部分のどの面に塗るか]
  const EDIT = [['顔', [['head', 'front']]], ['頭の横', [['head', 'right'], ['head', 'left', 1]]], ['頭の後ろ', [['head', 'back']]], ['頭の上', [['head', 'top']]], ['体の前', [['body', 'front']]], ['体の後ろ', [['body', 'back']]], ['うで', ['armR', 'armL'].flatMap(a => ['front', 'right', 'left', 'back'].map(f => [a, f]))], ['あし', ['legR', 'legL'].flatMap(a => ['front', 'right', 'left', 'back'].map(f => [a, f]))]];
  const rect = (k, f) => faces(...BOX[k].slice(0, 5))[f];
  window.Skin = { BOX, OPT, COL, PART, DEF, PRESETS, EDIT, faces, rect, paint, fromImage, slim, flat, draw, get, valid, ctxOf, copy: c => { const o = make(); ctxOf(o).drawImage(c, 0, 0); return o; }, onload: null };
})();
