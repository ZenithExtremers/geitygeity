// 効果音（その場で合成）と、セリフの声（voices.bin）
(function () {
  'use strict';
  let ctx = null, on = true;
  let master = null;   // 効果音と声の出口（BGMは通さない：ショート動画に録るのはここだけ。BGMは録らない）
  const out = () => master || (master = ctx.createGain(), master.connect(ctx.destination), master);
  window.SndTap = () => { const c = ac(); if (!c || !c.createMediaStreamDestination) return null; const d = c.createMediaStreamDestination(); out().connect(d); return d; };
  function ac() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); } if (ctx.state !== 'running') ctx.resume().catch(() => {}); return ctx; }
  function tone(fr, at, len, type, vol, to) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(fr, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || .08, t + .008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out()); o.start(t); o.stop(t + len + .03);
  }
  let nb = null;
  // ざらっとした音（ブロックを置く・こわす・歩く）
  function noise(at, len, freq, vol) {
    if (!nb) { nb = ctx.createBuffer(1, ctx.sampleRate * .3, ctx.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nb; s.playbackRate.value = .8 + Math.random() * .4; f.type = 'bandpass'; f.frequency.value = freq * (.9 + Math.random() * .2); f.Q.value = .8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(f).connect(g).connect(out()); s.start(t, Math.random() * .1, len + .02);
  }
  // 拍手：短いノイズをたくさんの人がばらばらに叩く
  function clap(len, people) { for (let k = 0; k < people; k++) { const r = .32 + Math.random() * .18; for (let t = Math.random() * .3; t < len; t += r * (.9 + Math.random() * .2)) noise(t, .05, 1400 + Math.random() * 900, .05 * Math.min(1, (len - t) / .6 + .2)); } }
  // はじまりの「しぃ～」：シンバルを逆から鳴らしたように、だんだん大きくなって急に止まる音
  const SWELL = 1.6;
  function swell(c, out, t) {
    const len = SWELL, b = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const up = (from, to) => { const g = c.createGain(); g.gain.setValueAtTime(from, t); g.gain.exponentialRampToValueAtTime(to, t + len - .02); g.gain.linearRampToValueAtTime(0, t + len); g.connect(out); return g; };
    const n = c.createBufferSource(), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(); n.buffer = b; hp.type = 'highpass'; hp.frequency.setValueAtTime(5200, t); hp.frequency.exponentialRampToValueAtTime(2600, t + len); lp.type = 'lowpass'; lp.frequency.setValueAtTime(7000, t); lp.frequency.exponentialRampToValueAtTime(15000, t + len); n.connect(hp).connect(lp).connect(up(.004, .42)); n.start(t);
    const m = c.createBiquadFilter(), mg = up(.0015, .035); m.type = 'highpass'; m.frequency.value = 3000; m.connect(mg);   // 金属っぽいひびき
    [2137, 2893, 3371, 4219, 5347, 6173].forEach(f => { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(m); o.start(t); o.stop(t + len); });
  }
  const S = {
    swell: () => swell(ctx, out(), ctx.currentTime),
    // ピンポンピンポン：正解のチャイム（高い音と低い音を2回）
    pinpon: () => [0, .3].forEach(t => { [[1319, 0], [1047, .15]].forEach(([f, d]) => { tone(f, t + d, .5, 'sine', .2); tone(f * 2, t + d, .25, 'sine', .04); }); }),
    // チーン：仏壇のりんのような音。はずれたとき、たまに
    chiin: () => [[2120, 1, 3], [5180, .32, 1.6], [8650, .12, .8], [1310, .18, 2.2]].forEach(([f, v, len]) => { tone(f, 0, len, 'sine', .14 * v); tone(f * 1.004, 0, len, 'sine', .1 * v); }),
    // 笛：オベシティの動画の29秒あたり。780Hzあたりでまっすぐ伸びて、最後に少し下がる
    fween: () => {
      const t = ctx.currentTime, L = 1.45, o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), h = ctx.createOscillator(), hg = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(690, t); o.frequency.exponentialRampToValueAtTime(780, t + .09); o.frequency.setValueAtTime(780, t + L - .35); o.frequency.exponentialRampToValueAtTime(690, t + L);
      h.type = 'sine'; h.frequency.setValueAtTime(1380, t); h.frequency.exponentialRampToValueAtTime(1560, t + .09); h.frequency.setValueAtTime(1560, t + L - .35); h.frequency.exponentialRampToValueAtTime(1380, t + L); hg.gain.value = .25;
      l.frequency.value = 5.5; lg.gain.value = 6; l.connect(lg); lg.connect(o.frequency); lg.connect(h.frequency);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.17, t + .06); g.gain.setValueAtTime(.17, t + L - .3); g.gain.exponentialRampToValueAtTime(.0001, t + L);
      o.connect(g); h.connect(hg).connect(g); g.connect(out()); noise(0, .12, 2600, .04); [o, h, l].forEach(x => { x.start(t); x.stop(t + L + .05); });
    },
    tap: () => tone(520, 0, .05, 'triangle', .09),
    put: () => { noise(0, .05, 900, .3); tone(190, 0, .09, 'sine', .34, 110); tone(520, .012, .05, 'triangle', .07); },
    scream: () => { tone(900, 0, .5, 'sawtooth', .14, 1500); tone(1100, .05, .45, 'square', .06, 1700); noise(0, .5, 3000, .06); },   // 叫び声（「ぎゃー」）
    scream: () => { [0, .07, .14, .21, .28, .35, .42, .5].forEach((t, i) => tone(1100 - i * 40 + (i % 2) * 120, t, .09, 'sawtooth', .1, 900 - i * 45)); noise(0, .55, 3000, .04); },   // 悲鳴（「ぎゃああ」）
    laugh: () => { [0, .16, .3, .43, .55].forEach((t, i) => { tone(520 - i * 45, t, .11, 'sawtooth', .12, 380 - i * 40); noise(t, .08, 2400, .05); }); },   // 笑い声（「ハハハハ」）
    brk: () => { noise(0, .05, 1700, .34); noise(.045, .06, 1000, .3); noise(.1, .09, 620, .22); tone(130, 0, .12, 'triangle', .2, 60); },
    step: () => noise(0, .045, 420, .1), jump: () => { noise(0, .06, 500, .12); tone(260, 0, .1, 'sine', .07, 420); }, land: () => { noise(0, .07, 340, .2); tone(95, 0, .09, 'sine', .18, 55); },
    go: () => { tone(220, 0, .08, 'square', .06); tone(330, .08, .1, 'square', .06); },
    zero: () => { tone(220, 0, .16, 'sawtooth', .07, 160); tone(165, .17, .28, 'sawtooth', .07, 100); },
    one: () => { tone(440, 0, .1, 'square', .06); tone(554, .11, .16, 'square', .06); },
    some: () => { tone(392, 0, .1, 'square', .06); tone(392, .13, .16, 'square', .06); },
    almost: () => [440, 554, 659].forEach((f, i) => tone(f, i * .09, .14, 'square', .06)),
    clap1: () => clap(1.2, 10), clap2: () => clap(2.2, 22), clap3: () => clap(3.4, 40),   // 拍手（少ない手数で勝つほど長く大きく）
    win: () => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * .11, i === 6 ? .5 : .13, 'square', .07)); [262, 330, 392].forEach(f => tone(f, .66, .6, 'triangle', .1)); },
    lose: () => [392, 370, 349, 262].forEach((f, i) => tone(f, i * .18, i === 3 ? .6 : .18, 'triangle', .15))
  };
  // 声：1つのファイルから必要な分だけ取り出して鳴らす。出題者(q)・回答者(a)・ヒント役(h)は別々に重ねられる
  let von = true, pack = null, toc = null, loading = null, seq = { q: 0, a: 0, h: 0, o: 0, c: 0, b: 0 }; const bufs = {}, cur = {};
  function load() {
    if (!loading) loading = fetch('voices.bin?v=53').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => {
      const n = new DataView(b).getUint32(0, true);
      toc = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); pack = b.slice(4 + n);
    }).catch(() => { loading = null; });
    return loading;
  }
  function buf(k) {
    if (bufs[k]) return bufs[k];
    const [s, n] = toc[k];
    const d = new Promise((ok, ng) => ctx.decodeAudioData(pack.slice(s, s + n), ok, ng)), to = new Promise(ok => setTimeout(() => ok(null), 3000));   /* 裏に回ったあと iPhone で読みこみが返ってこないことがある：3秒で見切る */
    return bufs[k] = Promise.race([d, to]).then(b => { if (!b) delete bufs[k]; return b; }, () => { delete bufs[k]; });
  }
  const hush = w => { seq[w]++; (cur[w] || []).forEach(x => { try { x.stop(); } catch (_) { } }); cur[w] = []; };   // 待っている分も止める
  let endAt = 0, chain = Promise.resolve();
  const LOW = /^(a|b|ao|c)\.([a-z]+\.[012]|r\.[a-z]+)$/;   // 回答者の「〇〇か？」やひとこと：声がたまっているときは言わずに飛ばす（前の声を切らない）
  const Voice = {
    quiet: ms => Date.now() - endAt > ms,   // 最後の声が言い終わってから ms ミリ秒以上たったか
    left: () => Math.max(0, endAt - Date.now()),   // 今の声が言い終わるまでのミリ秒
    log: [], load, set(v) { von = v; if (v) load(); else Voice.stop(); },
    stop() { hush('q'); hush('a'); hush('h'); hush('o'); hush('c'); hush('b'); endAt = 0; },
    onSay: null, has: k => !!(toc && toc[k]),
    say(k, rate, raw) { { const t = performance.now(); if (k === Voice._lk && t - Voice._lt < 1200 && /^[qho]\./.test(k)) return Voice._lp; Voice._lk = k; Voice._lt = t; }   /* 同じセリフが続けて頼まれたら1回だけ（二重に聞こえるのを防ぐ） */ if (!raw && Voice.alt && Voice.alt() && k.startsWith('a.') && toc && toc['b.' + k.slice(2)]) k = 'b.' + k.slice(2); if (Voice.onSay && !raw) Voice.onSay(k, rate); const snap = { ...seq }; const p = Voice._lp = chain.then(() => Promise.race([Voice.say1(k, rate, snap), new Promise(ok => setTimeout(() => ok(0), 4000))]));   /* 1つのセリフで止まって、後ろのセリフ・試合が全部止まらないように */   /* onSay は頼まれたときに（あとで呼ぶと、相手のセリフをまた送り返してしまう） */ chain = p.catch(() => { }); return p; },   // 言った順に1つずつ（同時に頼まれても重ならない）
    async say1(k, rate, snap) {
      if (!rate && Voice.qRate && /^q\./.test(k)) rate = Voice.qRate() || rate;   // ティが出題者：キャラごとの声の高さ
      const w = k[0]; if (!von || document.hidden) return; const id = snap ? snap[w] : seq[w], at = Date.now(); if (id !== seq[w]) return;   /* 頼んだあとに止められていたら言わない（止まったあとで前の試合の声が鳴らないように） */   // 前の声は切らずに、言い終わるのを待ってから言う（急いでもセリフが重ならない・消えない）
      try {
        if (!ac()) return; await load(); if (Voice.obes && k.startsWith('a.') && toc && toc['ao.' + k.slice(2)]) k = 'ao.' + k.slice(2);   // ダイエット回：回答者の声をオベシティに
        if (!toc || !toc[k]) return;
        const b = await buf(k);
        if (!b || id !== seq[w] || Date.now() - at > 1500) return;   // 読み込みが遅れたら、今さら言わない
        const s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = w === 'q' ? 1 : .8;
        s.buffer = b; if (rate && rate.fit) rate = Math.max(1, b.duration / rate.fit);   // fit：この秒数に収まるよう早送り
        let wait = Math.max(0, endAt - Date.now()); if (wait > 1500 && LOW.test(k)) return; if (wait > 6000 && !/\.(hint|self)\./.test(k)) return;   /* 声がたまりすぎたときは、今の声を切らずに新しい声を飛ばす（切ると出題者の返事やヒントが途中で消えていた） */   // 待ちが長すぎるときだけ、同じ人の前の声を切る
        if (rate) s.playbackRate.value = rate; s.connect(g).connect(out()); s.start(ctx.currentTime + wait / 1000); Music.duck(b.duration + wait / 1000); (cur[w] = cur[w] || []).push(s); s.onended = () => { cur[w] = (cur[w] || []).filter(x => x !== s); }; endAt = Date.now() + wait + b.duration / (rate || 1) * 1000; Voice.log.push(k); if (Voice.log.length > 50) Voice.log.shift(); return b.duration;
      } catch (_) { }
    }
  };
  window.Voice = Voice;

  /* BGM：自作。120拍/分のとぼけた曲を1回だけ合成して、くり返す。声が出ている間は小さくする */
  const BEAT = .5, hz = n => 440 * 2 ** ((n - 69) / 12);
  //        1小節＝[低い音, 合いの手の和音]。前半8小節・後半8小節
  const BAR = [[48, 64, 67], [45, 61, 67], [50, 65, 69], [43, 62, 65], [48, 64, 67], [52, 62, 68], [53, 60, 69], [43, 59, 65], [45, 60, 64], [45, 60, 64], [50, 62, 65], [43, 62, 65], [48, 64, 67], [49, 61, 67], [50, 65, 69], [43, 59, 65]];
  //        メロディ：[拍, 音, 長さ]
  const TUNE = [[0, 76, .4], [.75, 74, .25], [1.5, 72, .4], [3, 67, .4], [4, 73, .4], [5, 76, .4], [5.5, 79, .3], [7, 76, .3], [8, 77, .4], [8.75, 76, .25], [9.5, 74, .4], [11, 69, .4], [12.5, 71, .3], [13, 74, .3], [13.5, 77, .5], [16, 76, .4], [16.75, 74, .25], [17.5, 72, .4], [19, 79, .4], [20, 80, .4], [21.5, 76, .4], [23, 74, .3], [24, 72, .4], [25, 77, .4], [26, 81, .4], [27.5, 79, .4], [28.5, 74, .3], [29, 71, .3], [29.5, 67, .5],
    [32, 69, .3], [32.5, 72, .3], [33, 76, .6], [35, 74, .3], [35.5, 72, .3], [36, 69, .5], [38, 64, .3], [38.5, 67, .3], [40, 74, .3], [40.5, 77, .3], [41, 81, .6], [43, 79, .3], [44, 77, .3], [44.5, 74, .3], [45, 71, .6], [48, 72, .3], [48.5, 76, .3], [49.5, 79, .5], [51, 76, .3], [52, 73, .3], [52.5, 76, .3], [53.5, 79, .5], [56, 81, .4], [57, 77, .4], [58, 74, .4], [59, 69, .4], [60, 71, .3], [60.5, 74, .3], [61, 79, .3], [62, 67, .5]];
  let mOn = true, want = false, from = 0, song = null, mGain = null, src = null, low = 0;
  function compose() {
    const A = window.OfflineAudioContext || window.webkitOfflineAudioContext, sr = ctx.sampleRate, len = BAR.length * 4 * BEAT, o = new A(1, Math.ceil(len * sr), sr);
    const nz = o.createBuffer(1, sr * .2, sr), nd = nz.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const pl = (n, at, d, v, type, over) => { const t = at * BEAT, g = o.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0001, Math.min(len, t + d)); g.connect(o.destination); [[1, 1], over || [4, .18]].forEach(([k, a]) => { const x = o.createOscillator(), h = o.createGain(); x.type = k === 1 ? type : 'sine'; x.frequency.value = hz(n) * k; h.gain.value = a; x.connect(h).connect(g); x.start(t); x.stop(Math.min(len, t + d + .02)); }); };
    const hit = (at, d, f, v, type) => { const t = at * BEAT, s = o.createBufferSource(), q = o.createBiquadFilter(), g = o.createGain(); s.buffer = nz; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(q).connect(g).connect(o.destination); s.start(t, 0, d + .01); };
    BAR.forEach(([b, c, e], i) => {
      const z = i * 4; pl(b - 12, z, .3, .5, 'triangle', [2, .4]); pl(b - 5, z + 2, .26, .42, 'triangle', [2, .4]); if (i % 4 === 3) pl(b - 8, z + 3, .2, .36, 'triangle', [2, .4]);
      [1, 3].forEach(k => { pl(c, z + k, .16, .15, 'triangle'); pl(e, z + k, .16, .15, 'triangle'); hit(z + k, .07, 1500, .11, 'bandpass'); });
      for (let k = 0; k < 8; k++) hit(z + k / 2 + (k % 2 ? .06 : 0), .03, 7000, k % 2 ? .05 : .08, 'highpass');
      pl(36, z, .12, .5, 'sine', [1.5, .2]); pl(36, z + 2, .12, .4, 'sine', [1.5, .2]);
    });
    TUNE.forEach(([t, n, d]) => { pl(n, t, d * .8 + .12, .26, 'sine', [4, .22]); if (t >= 32) pl(n - 12, t, d * .6 + .1, .1, 'triangle'); });
    return new Promise((ok, ng) => { o.oncomplete = e => ok(e.renderedBuffer); const p = o.startRendering(); if (p && p.then) p.then(ok, ng); });
  }
  // 試合中以外のBGM：「I Don't Know」作曲 スエノブ（OpenTracks）。音源はそのまま取り出せないよう変換して bgm.bin に入れてある
  let menu = null, chaseB = null, track = 'menu';   // chaseB：逃げるモードの曲「悪魔の囁き」作曲 スエノブ（OpenTracks）。同じく取り出せない形で chase.bin
  const unpack = b => { const d = new Uint8Array(b, 4), k = [...'GeityGeity-BGM-77'].map(c => c.charCodeAt(0)), o = new Uint8Array(d.length);
    for (let i = 0; i < d.length; i++) o[i] = d[i] ^ k[i % k.length] ^ ((i * 31) & 255);
    return new Promise((ok, ng) => { const p = ctx.decodeAudioData(o.buffer, ok, ng); if (p && p.then) p.then(ok, ng); }); };
  function loadChase() { return chaseB = chaseB || fetch('chase.bin?v=1').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(unpack).catch(e => { chaseB = null; throw e; }); }
  function loadMenu() {
    return menu = menu || fetch('bgm.bin?v=1').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => {
      const d = new Uint8Array(b, 4), k = [...'GeityGeity-BGM-77'].map(c => c.charCodeAt(0)), o = new Uint8Array(d.length);
      for (let i = 0; i < d.length; i++) o[i] = d[i] ^ k[i % k.length] ^ ((i * 31) & 255);
      return new Promise((ok, ng) => { const p = ctx.decodeAudioData(o.buffer, ok, ng); if (p && p.then) p.then(ok, ng); });
    }).catch(e => { menu = null; throw e; });
  }
  const VOL = { game: .3, menu: .24, chase: .26 }; let pick1 = 'own', vmul = 1;   // pick1：試合中以外の曲（own＝自作の曲、idk＝I Don't Know）。vmul：音量の段階
  const vol = t => (VOL[t === 'menu' && pick1 === 'own' ? 'game' : t] || .25) * vmul;
  let st0 = 0;   // 今の曲を流しはじめた時刻（逃げるモードの一周ボーナス）
  window.Music = {
    set(v) { mOn = v; if (v && want) this.play(); if (!v) this.halt(); },
    // which：'game'＝試合中の自作曲、'menu'＝それ以外（スエノブ「I Don't Know」）。省略すると今の曲
    async play(which) {
      want = true; if (which && which !== track) { track = which; this.halt(); } if (!mOn || src) return;
      const my = track;
      try {
        if (!ac()) return; let b;
        if (my === 'chase') b = await loadChase(); else if (my === 'menu' && pick1 === 'idk') b = await loadMenu(); else { song = song || compose(); b = await song; }
        if (!want || !mOn || src || track !== my) return;
        mGain = ctx.createGain(); mGain.gain.value = 0; src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.connect(mGain).connect(ctx.destination);
        const t = Math.max(ctx.currentTime, from); src.start(t); st0 = t; mGain.gain.setValueAtTime(0, t); mGain.gain.linearRampToValueAtTime(vol(my), t + .6);
      } catch (_) { }
    },
    hold(sec) { from = ac() ? ctx.currentTime + sec : 0; },   // この秒数がたつまで始めない
    halt() { if (src) { const s = src, g = mGain; src = null; try { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + .35); s.stop(t + .4); } catch (_) { try { s.stop(); } catch (_) { } } } }, stop() { want = false; this.halt(); },
    duck(sec) { if (!mGain || !src) return; const t = ctx.currentTime, v = vol(track); low = Math.max(low, t + sec); mGain.gain.cancelScheduledValues(t); mGain.gain.setTargetAtTime(v * .43, t, .04); mGain.gain.setTargetAtTime(v, low, .25); },
    // 試合中以外の曲を切りかえる（いま流れていれば流し直す）
    song(w) { const n = w === 'idk' ? 'idk' : 'own'; if (n === pick1) return; pick1 = n; if (track === 'menu' && src) { this.halt(); if (want) this.play(); } },
    // 音量：1〜5段階（3がふつう）
    vol(n) { vmul = [0, .35, .65, 1, 1.4, 1.85][n] || 1; if (mGain && src && ctx) { const t = ctx.currentTime; mGain.gain.cancelScheduledValues(t); mGain.gain.setTargetAtTime(vol(track), t, .05); } },
    laps() { return src && track === 'chase' && ctx ? Math.floor(Math.max(0, ctx.currentTime - st0) / src.buffer.duration) : null; },   // 逃げるモードの曲が何周したか（流れていなければ null）
    get on() { return !!src; }, get track() { return track; }, get pick() { return pick1; }
  };
  // 音は最初にさわってからしか鳴らせないので、さわったら流しはじめる
  // スマホは「指を離したとき」でないと音を許さないので、pointerdown だけでなく pointerup・touchend・キーでも試す
  { const kick = () => { if (!want || document.hidden) return; if (src) ac(); else Music.play(); }; ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'].forEach(e => addEventListener(e, kick, { capture: true, passive: true })); }
  document.addEventListener('visibilitychange', () => { if (ctx && document.hidden) ctx.suspend().catch(() => { }); else if (ctx) ctx.resume().catch(() => { }); });
  window.Sound = { SWELL, swell, set(v) { on = v; }, play(k) { if (!on || !S[k]) return; try { if (ac()) S[k](); } catch (_) { } } };
})();
