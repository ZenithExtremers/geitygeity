// 効果音。全部その場で合成する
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
  window.Sound = { set(v) { on = v; }, play(k) { if (!on || !S[k]) return; try { if (ac()) S[k](); } catch (_) { } } };
})();
