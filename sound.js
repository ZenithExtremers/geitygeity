// 効果音（その場で合成）と、セリフの声（voices.bin）
(function () {
  'use strict';
  let ctx = null, on = true;
  function ac() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); } if (ctx.state !== 'running') ctx.resume().catch(() => {}); return ctx; }
  function tone(fr, at, len, type, vol, to) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(fr, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || .08, t + .008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + .03);
  }
  const S = {
    tap: () => tone(520, 0, .05, 'triangle', .09),
    put: () => tone(300, 0, .09, 'triangle', .2, 620),
    go: () => { tone(220, 0, .08, 'square', .06); tone(330, .08, .1, 'square', .06); },
    zero: () => { tone(220, 0, .16, 'sawtooth', .07, 160); tone(165, .17, .28, 'sawtooth', .07, 100); },
    one: () => { tone(440, 0, .1, 'square', .06); tone(554, .11, .16, 'square', .06); },
    some: () => { tone(392, 0, .1, 'square', .06); tone(392, .13, .16, 'square', .06); },
    almost: () => [440, 554, 659].forEach((f, i) => tone(f, i * .09, .14, 'square', .06)),
    win: () => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * .11, i === 6 ? .5 : .13, 'square', .07)); [262, 330, 392].forEach(f => tone(f, .66, .6, 'triangle', .1)); },
    lose: () => [392, 370, 349, 262].forEach((f, i) => tone(f, i * .18, i === 3 ? .6 : .18, 'triangle', .15))
  };
  // 声：1つのファイルから必要な分だけ取り出して鳴らす。出題者(q)・回答者(a)・ヒント役(h)は別々に重ねられる
  let von = true, pack = null, toc = null, loading = null, seq = { q: 0, a: 0, h: 0, o: 0 }; const bufs = {}, cur = {};
  function load() {
    if (!loading) loading = fetch('voices.bin?v=7').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => {
      const n = new DataView(b).getUint32(0, true);
      toc = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); pack = b.slice(4 + n);
    }).catch(() => { loading = null; });
    return loading;
  }
  function buf(k) {
    if (bufs[k]) return bufs[k];
    const [s, n] = toc[k];
    return bufs[k] = new Promise((ok, ng) => ctx.decodeAudioData(pack.slice(s, s + n), ok, ng)).catch(() => { delete bufs[k]; });
  }
  const hush = w => { seq[w]++; if (cur[w]) { try { cur[w].stop(); } catch (_) { } cur[w] = null; } };
  const Voice = {
    log: [], load, set(v) { von = v; if (v) load(); else Voice.stop(); },
    stop() { hush('q'); hush('a'); hush('h'); hush('o'); },
    async say(k, rate) {
      if (!von) return;
      const w = k[0]; hush(w); const id = seq[w], at = Date.now();
      try {
        if (!ac()) return; await load(); if (!toc || !toc[k]) return;
        const b = await buf(k);
        if (!b || id !== seq[w] || Date.now() - at > 1500) return;   // 読み込みが遅れたら、今さら言わない
        const s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = w === 'q' ? 1 : .8;
        s.buffer = b; if (rate) s.playbackRate.value = rate; s.connect(g).connect(ctx.destination); s.start(); cur[w] = s; Voice.log.push(k); if (Voice.log.length > 50) Voice.log.shift();
      } catch (_) { }
    }
  };
  window.Voice = Voice;
  window.Sound = { set(v) { on = v; }, play(k) { if (!on || !S[k]) return; try { if (ac()) S[k](); } catch (_) { } } };
})();
