// 判定と出題の計算だけ（画面には触らない）。test.html から単体テストする
(function (root) {
  'use strict';
  const PRESET = {
    easy: { name: 'かんたん', n: 4, pool: 6, turns: 10 },
    normal: { name: 'ふつう', n: 5, pool: 8, turns: 10 },
    hard: { name: 'むずい', n: 6, pool: 12, turns: 12 },
    hell: { name: '地獄', n: 8, pool: Infinity, turns: 15 },
    long: { name: 'ロング', n: 12, pool: 24, turns: 20, long: true }   // 長い棚：形（まっすぐ・階段・縦タワー）と、区間ごとにジャンルが変わる
  };
  // 長さ・種類・手数を別々に選んだとき：c<マス>_<種類（0＝全部）>_<手数（0＝無制限）>
  const CUSTOM = /^c(\d{1,2})_(\d{1,3})_(\d{1,2})$/;
  const custom = k => { const m = typeof k === 'string' && CUSTOM.exec(k); if (!m) return; const n = +m[1], p = +m[2], t = +m[3]; if (n < 3 || n > 12 || p && p < 4 || t > 50) return; return { name: 'カスタム', n, pool: p || Infinity, turns: t || Infinity, long: n >= 10, custom: true }; };
  const LEVELS = new Proxy(PRESET, { get: (o, k) => Object.prototype.hasOwnProperty.call(o, k) ? o[k] : custom(k), has: (o, k) => k in o || !!custom(k) });
  const LVOPT = { n: [[3, '3'], [4, '4'], [5, '5'], [6, '6'], [8, '8'], [12, '12']], p: [[6, '6'], [8, '8'], [12, '12'], [24, '24'], [0, '全部']], t: [[5, '5'], [10, '10'], [15, '15'], [20, '20'], [0, '無制限']] };
  const lvOf = k => { const l = LEVELS[k] || PRESET.normal; return { n: l.n, p: l.pool === Infinity ? 0 : l.pool, t: l.turns === Infinity ? 0 : l.turns }; };
  const lvKey = (n, p, t) => Object.keys(PRESET).find(k => { const l = PRESET[k]; return l.n === n && (l.pool === Infinity ? 0 : l.pool) === p && (l.turns === Infinity ? 0 : l.turns) === t; }) || `c${n}_${p}_${t}`;
  const MUST = ['gaiety', 'subscribity'];   // どの難しさでも必ず入れるキャラ
  // 出やすさの重み（ふつうは1）。サブスクライビティは人数が多いほど上げる。ハムスターはハズレ役なので答えには出ない
  const weight = (id, size) => id === 'rarity' ? 0.2 : id === 'hamster' ? 0 : id === 'subscribity' ? Math.max(2, size / 12) : 1;

  // 2つの状態があるキャラ。サブスクライビティ（未登録・登録ずみ）とライク（まだ・ライクずみ）。答えでは別もの
  const PAIR = { subscribity: 'subscribed', likity: 'liked' }, OFF = { subscribed: 'subscribity', liked: 'likity' };
  const base = id => OFF[id] || id, other = id => PAIR[id] || OFF[id], isPair = id => !!(PAIR[id] || OFF[id]);

  // hit=位置も正解、semi=キャラと位置は合っているが状態（登録・ライク）が逆、near=別のマスにいる、miss=いない。同じキャラが重なっても数えすぎない
  // near の数には semi も入れる
  function judge(answer, guess) {
    const n = answer.length, marks = Array(n).fill('miss'), left = {};
    for (let i = 0; i < n; i++) {
      const a = base(answer[i]);
      if (guess[i] === answer[i]) marks[i] = 'hit';
      else if (guess[i] && base(guess[i]) === a) marks[i] = 'semi';
      else left[a] = (left[a] || 0) + 1;
    }
    for (let i = 0; i < n; i++) { const g = base(guess[i]); if (marks[i] === 'miss' && left[g] > 0) { marks[i] = 'near'; left[g]--; } }
    const c = k => marks.filter(x => x === k).length, hit = c('hit'), semi = c('semi');
    return { marks, hit, semi, near: c('near') + semi, win: hit === n };
  }
  const LINES = { zero: 'そこじゃない', one: '一個だけ正解', some: 'まだ', almost: 'ほぼ正解', all: '全部！正解！', semi: '惜しい！ほぼ正解だね' };
  function lineKey(hit, n) { return hit === n ? 'all' : hit === 0 ? 'zero' : hit === 1 ? 'one' : hit === n - 1 ? 'almost' : 'some'; }
  const line = (hit, n) => LINES[lineKey(hit, n)];

  // 動画モードの返事。before＝前から正解して残っているマス。置いていないマス(null)があってもいい
  const TALK = { thatok: 'それ正解だよ。', chigau: '違う！', cnt: '〇個正解！', not: '〇じゃない', there: '〇はあるけど、そこじゃない', right: '全部正解してるじゃん！', eat: 'それ食えねぇって！', igai: 'うん、〇以外は合ってるよ', yamero: 'やめろって！〇個も正解してんのに' };
  function reply(answer, guess, before) {
    const r = judge(answer, guess), put = guess.map((x, i) => i).filter(i => guess[i] && !(before && before[i]));
    const hit = put.filter(i => r.marks[i] === 'hit').length, kinds = [...new Set(put.map(i => base(guess[i])))];
    if (r.win) return { key: 'all' };
    if (put.some(i => r.marks[i] === 'semi')) return { key: 'semi' };
    if (put.length === 1 && hit === 1) return { key: 'thatok' };   // 1つだけ置いて当たり：「それ正解だよ。」
    if (put.length === 1 && !hit && r.marks[put[0]] !== 'near' && Math.random() < .4) return { key: 'chigau' };   // 1つだけ置いてはずれ：「違う！」
    if (!hit) return kinds.length !== 1 ? { key: 'zero' } : kinds[0] === 'hamster' && !answer.includes('hamster') ? { key: 'eat' } : { key: put.some(i => r.marks[i] === 'near') ? 'there' : 'not', id: kinds[0] };
    if (r.hit === answer.length - 1) return { key: 'almost' };
    return hit === 1 ? { key: 'one' } : hit === put.length ? { key: 'right' } : { key: 'cnt', n: hit };   // 動画のように「〇個正解！」
  }
  const talk = (t, name) => (TALK[t.key] || LINES[t.key]).replace('〇', name || '');

  // 先頭から size 体。必ず入れるキャラがいなければ後ろから入れ替える
  function pool(ids, size) {
    const a = ids.slice(0, Math.min(size, ids.length));
    const add = MUST.filter(x => ids.includes(x) && !a.includes(x));
    for (let i = a.length - 1; i >= 0 && add.length; i--) if (!MUST.includes(a[i])) a[i] = add.pop();
    return a;
  }
  // 選んだジャンルの全員＋必ず入れるキャラ
  function genrePool(chars, genres) { const a = chars.filter(c => genres.includes(c.cat)).map(c => c.id); return [...a, ...MUST.filter(x => !a.includes(x))]; }
  function makeAnswer(ids, n, rnd) {
    rnd = rnd || Math.random;
    const w = ids.map(x => weight(x, ids.length)), sum = w.reduce((a, b) => a + b, 0);
    return Array.from({ length: n }, () => { let t = rnd() * sum; for (let i = 0; i < ids.length; i++) { t -= w[i]; if (t < 0) return ids[i]; } return ids[ids.length - 1]; }).map(x => x === 'subscribity' ? 'subscribed' : PAIR[x] && rnd() < .5 ? PAIR[x] : x);   // サブスクライビティは登録ずみだけ
  }
  // サブスクライビティのヒント。open＝まだ当てていないマス、known＝いるとわかっているキャラ、asked＝聞いたことのあるキャラ
  // まだ知らないキャラがいれば「〇〇がいる」、なければ「iマス目は〇〇」
  function hint(answer, open, known, asked, rnd) {
    rnd = rnd || Math.random; const pick = a => a[Math.floor(rnd() * a.length)];
    const ids = [...new Set(open.map(i => base(answer[i])))].filter(x => !known.includes(x)), fresh = ids.filter(x => !asked.includes(x));
    if (ids.length) return { id: pick(fresh.length ? fresh : ids) };
    const i = pick(open); return { id: base(answer[i]), at: i };
  }
  // オベシティのヒント：残りの食べ物を1種類えらび、いるマスを全部教える。なければ null
  function foodHint(answer, open, isFood, rnd) {
    const f = [...new Set(open.map(i => base(answer[i])).filter(isFood))]; if (!f.length) return null;
    const id = f[Math.floor((rnd || Math.random)() * f.length)]; return { id, at: open.filter(i => base(answer[i]) === id) };
  }
  // 2人用：手数の少ない方が勝ち。0=引き分け
  const versus = (a, b) => a === b ? 0 : a < b ? 1 : 2;

  root.Judge = { lvKey, lvOf, LVOPT, PAIR, base, other, isPair, genrePool, foodHint, LEVELS, LINES, judge, reply, talk, line, lineKey, pool, makeAnswer, hint, versus };
  if (typeof module !== 'undefined') module.exports = root.Judge;
})(typeof globalThis !== 'undefined' ? globalThis : this);
