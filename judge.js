// 判定と出題の計算だけ（画面には触らない）。test.html から単体テストする
(function (root) {
  'use strict';
  const LEVELS = {
    easy: { name: 'かんたん', n: 4, pool: 6, turns: 10 },
    normal: { name: 'ふつう', n: 5, pool: 8, turns: 10 },
    hard: { name: 'むずい', n: 6, pool: 12, turns: 12 },
    hell: { name: '地獄', n: 8, pool: Infinity, turns: 15 }
  };
  const MUST = ['gaiety', 'subscribity'];   // どの難しさでも必ず入れるキャラ
  // 出やすさの重み（ふつうは1）。サブスクライビティは、全キャラのときだけ特に上げる
  const weight = (id, size) => id === 'rarity' ? 0.2 : id === 'subscribity' ? (size > 12 ? 8 : 2) : 1;

  // サブスクライビティは「未登録（赤）」と「登録ずみ（白）」の2つの状態があり、答えでは別もの
  const SUB = 'subscribity', SUBON = 'subscribed';
  const base = id => id === SUBON ? SUB : id, other = id => id === SUB ? SUBON : SUB;

  // hit=位置も正解、semi=キャラと位置は合っているが登録が逆、near=別のマスにいる、miss=いない。同じキャラが重なっても数えすぎない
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
  const TALK = { not: '〇じゃない', there: '〇はそこじゃない', right: '全部正解してるじゃん！' };
  function reply(answer, guess, before) {
    const r = judge(answer, guess), put = guess.map((x, i) => i).filter(i => guess[i] && !(before && before[i]));
    const hit = put.filter(i => r.marks[i] === 'hit').length, kinds = [...new Set(put.map(i => base(guess[i])))];
    if (r.win) return { key: 'all' };
    if (put.some(i => r.marks[i] === 'semi')) return { key: 'semi' };
    if (!hit) return kinds.length !== 1 ? { key: 'zero' } : { key: put.some(i => r.marks[i] === 'near') ? 'there' : 'not', id: kinds[0] };
    if (r.hit === answer.length - 1) return { key: 'almost' };
    return { key: hit === 1 ? 'one' : hit === put.length ? 'right' : 'some' };
  }
  const talk = (t, name) => (TALK[t.key] || LINES[t.key]).replace('〇', name || '');

  // 先頭から size 体。必ず入れるキャラがいなければ後ろから入れ替える
  function pool(ids, size) {
    const a = ids.slice(0, Math.min(size, ids.length));
    const add = MUST.filter(x => ids.includes(x) && !a.includes(x));
    for (let i = a.length - 1; i >= 0 && add.length; i--) if (!MUST.includes(a[i])) a[i] = add.pop();
    return a;
  }
  function makeAnswer(ids, n, rnd) {
    rnd = rnd || Math.random;
    const w = ids.map(x => weight(x, ids.length)), sum = w.reduce((a, b) => a + b, 0);
    return Array.from({ length: n }, () => { let t = rnd() * sum; for (let i = 0; i < ids.length; i++) { t -= w[i]; if (t < 0) return ids[i]; } return ids[ids.length - 1]; }).map(x => x === SUB && rnd() < .5 ? SUBON : x);
  }
  // サブスクライビティのヒント。open＝まだ当てていないマス、known＝いるとわかっているキャラ、asked＝聞いたことのあるキャラ
  // まだ知らないキャラがいれば「〇〇がいる」、なければ「iマス目は〇〇」
  function hint(answer, open, known, asked, rnd) {
    rnd = rnd || Math.random; const pick = a => a[Math.floor(rnd() * a.length)];
    const ids = [...new Set(open.map(i => base(answer[i])))].filter(x => !known.includes(x)), fresh = ids.filter(x => !asked.includes(x));
    if (ids.length) return { id: pick(fresh.length ? fresh : ids) };
    const i = pick(open); return { id: base(answer[i]), at: i };
  }
  // 2人用：手数の少ない方が勝ち。0=引き分け
  const versus = (a, b) => a === b ? 0 : a < b ? 1 : 2;

  root.Judge = { base, other, LEVELS, LINES, judge, reply, talk, line, lineKey, pool, makeAnswer, hint, versus };
  if (typeof module !== 'undefined') module.exports = root.Judge;
})(typeof globalThis !== 'undefined' ? globalThis : this);
