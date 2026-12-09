// オンライン対戦。回答者の端末がゲームの中身を持ち、出題者の端末は写しを見て「こわす・話す」を送る
window.Online = function (X) {
  'use strict';
  const { $, show, head, seg, svg, later, stop, open, close, snd, BY, VARIANTS, LEVELS, LINES, judge, reply, talk, base, rand } = X;
  const PROTO = 1, LIM = [[30, '30秒'], [60, '60秒'], [0, '制限なし']];
  let M = null;      // 対戦：{ host, cfg:{lv,genre,limit}, round, wins:[部屋主,相手], next:[自分,相手], skin:相手のスキン, role, over }
  let Q = null;      // 出題者が見ている写し
  let sentAns = null, mute = false, clockId = 0, until = 0, tabL = 'r', lastSay = 0, wl = null, endMsg = null, pingT = 0;
  const S = () => X.S, G = () => X.G, isA = () => !!(M && M.role === 'a' && G() && G().mode === 3 && G().ans);
  const url = c => location.origin + location.pathname + '?room=' + c;
  const ok = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(BY, id);

  /* ---------- 部屋 ---------- */
  function menu(code) {
    stop(); end();
    if (!X.on3()) return X.open('<h2>オンライン対戦</h2><p>この端末では3D画面が使えないので、オンライン対戦はできません。</p><button class="b" data-a="close">とじる</button>');
    show('on0', head('オンライン対戦') + `<div class="scroll"><div class="opt panel"><h3>部屋を作る</h3><p class="note">難しさや返事の時間を決めて、友達を呼ぶ。最初は部屋を作った人が出題者。</p><button class="b main" data-a="onNew">部屋を作る</button></div>
      <div class="opt panel"><h3>部屋に入る</h3><p class="note">友達の画面に出ている4けたの番号を入れる。QRコードは、スマホのカメラで読めばそのまま入れる。</p><div class="join"><input id="code" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="部屋番号" placeholder="1234" value="${code || ''}"><button class="b main" data-a="onJoin">入る</button></div></div>
      <p class="note">スマホどうしを直接つなぐので、知っている人とだけ遊んでね。</p></div>`);
  }
  function make(lv) {
    M = { host: true, cfg: { lv, genre: S().genre.slice(), limit: S().limit }, round: 1, wins: [0, 0], next: [false, false], skin: null };
    room(null); Net.make();
  }
  function room(c) {
    const L = LEVELS[M.cfg.lv];
    show('onroom', head('部屋') + `<div class="mid">${c ? `<p>部屋番号</p><p class="num">${c}</p><div class="qr">${Net.qr(url(c))}</div><p class="note">番号・リンク・QRコードで入れるよ</p>` : '<p class="big">部屋を作っています…</p>'}<p class="note">${L.name}・返事の時間 ${LIM.find(x => x[0] === M.cfg.limit)[1]}</p></div>${c ? '<button class="b main" data-a="onShare">リンクを送る</button>' : ''}<p class="note wait1" role="status">${c ? '相手を待っています…' : ''}</p>`);
  }
  function share() {
    const u = url(Net.code), t = `ゲイティゲイティで勝負！ 部屋番号は ${Net.code}`, done = () => { const w = $('.wait1'); if (w) w.textContent = 'リンクをコピーしました。相手を待っています…'; };
    const copy = () => { if (navigator.clipboard) navigator.clipboard.writeText(u).then(done, () => prompt('このリンクを送ってね', u)); else prompt('このリンクを送ってね', u); };
    if (navigator.share) navigator.share({ title: 'ゲイティゲイティ', text: t, url: u }).catch(e => { if (e && e.name !== 'AbortError') copy(); }); else copy();
  }
  function join(c) {
    c = String(c == null ? ($('#code') || {}).value || '' : c).normalize('NFKC').replace(/\D/g, '');
    if (c.length !== 4) { const i = $('#code'); if (i) i.focus(); return; }
    M = { host: false, cfg: null, round: 1, wins: [0, 0], next: [false, false], skin: null };
    show('onroom', head('部屋') + `<div class="mid"><p>部屋番号</p><p class="num">${c}</p><p class="big">つないでいます…</p><p class="note">相手が部屋の画面を開いていると、すぐに入れます</p></div>`); Net.join(c);
  }
  const WHY = { none: 'その番号の部屋が見つかりませんでした。番号と、相手が部屋の画面を開いているかを確かめてね。', full: 'その部屋には、もう2人います。', net: 'つなぐためのサーバーに届きませんでした。電波のいい所で、もう一度ためしてね。', path: '2台を直接つなげませんでした。Wi-Fiとモバイル通信を切りかえると、つながることがあります。', old: 'このブラウザではオンライン対戦ができません。SafariかChromeの新しい版で開いてね。', ver: '2人のアプリの版がちがいます。2人ともアプリを開き直してね。' };
  function bad(why) { stop(); end(); X.title(); open(`<h2>オンライン対戦</h2><p>${WHY[why]}</p><button class="b" data-a="close">とじる</button>`); }
  function end() { if (Net.active) Net.close(); M = Q = sentAns = endMsg = null; until = 0; clearInterval(clockId); clockId = 0; clearInterval(pingT); net(''); X.genre(null); try { if (wl) wl.release(); } catch (_) { } wl = null; }
  function net(t) { let n = $('#net'); if (!n) { n = document.createElement('div'); n.id = 'net'; n.setAttribute('role', 'status'); document.body.append(n); } n.innerHTML = t; n.hidden = !t; }
  const awake = () => { try { if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').then(w => { if (M) wl = w; else w.release(); }, () => { }); } catch (_) { } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && M && M.role) awake(); });

  Net.on = {
    room: c => { if (M && !M.role) room(c); },
    fail: bad, bye() { const g = !!(M && M.role); end(); stop(); X.title(); if (g) open('<h2>おしまい</h2><p>相手が対戦をやめました。</p><button class="b" data-a="close">とじる</button>'); },
    lost() { if (!M) return; if (until) M.pause = until - Date.now(); until = 0; net('つなぎ直しています…<button data-a="onQuit">やめる</button>'); },
    up() { if (!M) return Net.close(); net(''); if (M.pause) { until = Date.now() + Math.max(8000, M.pause); M.pause = 0; } hello(); },
    data: got
  };
  const hello = () => Net.send({ t: 'hi', p: PROTO, skin: S().skin, round: M.round, next: M.next[0], wins: M.wins, cfg: M.host ? M.cfg : null, over: !!M.over });

  /* ---------- 届いたもの。相手の端末から来るので、形を確かめてから使う ---------- */
  function got(d) {
    if (!M) return;
    if (d.t === 'hi') return hi(d);
    if (!M.role) return;
    if (d.t === 'pos') { if (Array.isArray(d.p) && d.p.length === 5 && d.p.every(x => Number.isFinite(x) && Math.abs(x) < 1e4)) View3D.remote(d.p); return; }
    if (d.t === 'next') { if (d.r === M.round) { M.next[1] = true; go2(); } return; }
    if (d.r !== M.round) return;
    if (M.role === 'a') {
      if (d.t === 'ans') return begin(d);
      if (!isA() || M.over) return;
      if (d.t === 'brk') return hitBy(d.i); if (d.t === 'door') return doorBy(d.k); if (d.t === 'say') return saidBy(d); if (d.t === 'auto') return auto();
    } else {
      if (d.t === 'st') return snap(d);
      if (d.t === 'cap') { if (Q && $('#cap') && typeof d.x === 'string') { const c = $('#cap'), s = document.createElement('span'); s.className = ['a', 'q', 'h'].includes(d.w) ? d.w : 'a'; d.x.slice(0, 80).split('<br>').forEach((x, i) => { if (i) s.append(document.createElement('br')); s.append(x); }); c.replaceChildren(s); } return; }
      if (d.t === 'vo') { if (Q && /^[aqho]\.[\w.]+$/.test(d.k)) Voice.say(d.k, Number.isFinite(d.v) ? Math.max(.5, Math.min(2, d.v)) : 0); return; }
      if (d.t === 'snd') { if (Q && ['win', 'lose', 'go', 'almost', 'zero'].includes(d.k)) { snd(d.k); if (d.k === 'win') { View3D.jump(); X.confetti(); } } return; }
      if (d.t === 'gone') { if (Q && Array.isArray(d.a)) View3D.breaks(d.a.filter(x => x && Number.isInteger(x.i) && ok(x.id))); return; }
      if (d.t === 'wall') { if (Q) { Q.walling = true; q3(false); View3D.wall(() => { }); } return; }
      if (d.t === 'end') return finishQ(d);
    }
  }
  function hi(d) {
    if (d.p !== PROTO) { Net.close(); return bad('ver'); }
    const k = d.skin || {}; M.skin = { a: Skin.valid(k.a) ? k.a : { kind: 'set', n: 0 }, q: Skin.valid(k.q) ? k.q : { kind: 'set', n: 1 } };
    if (!M.host && !M.cfg) { const c = d.cfg || {}; if (!Object.prototype.hasOwnProperty.call(LEVELS, c.lv)) return bad('ver'); M.cfg = { lv: c.lv, genre: (Array.isArray(c.genre) ? c.genre : []).filter(g => X.CATS.some(x => x[0] === g)), limit: LIM.some(x => x[0] === c.limit) ? c.limit : 0 }; }
    if (!M.role) { awake(); snd('go'); return start(); }
    // つなぎ直したとき：足りないものを送り合う
    if (d.round === M.round + 1 && M.next[0]) { M.next[1] = true; return go2(); }
    if (d.round === M.round && d.next) { M.next[1] = true; if (M.next[0]) return go2(); }
    if (M.role === 'q' && sentAns && !M.over) Net.send(sentAns);
    if (isA()) { push(true); if (endMsg) Net.send(endMsg); } if (M.over) board();
  }

  /* ---------- 1回戦の始まり ---------- */
  function start() {
    stop(); close(); M.role = (M.round % 2 === 1) === M.host ? 'q' : 'a'; M.next = [false, false]; M.over = null; Q = sentAns = endMsg = null; until = 0; X.genre(M.cfg.genre); X.setG(null);
    X.setT({ lv: M.cfg.lv, on: true, round: M.round, moves: [0, 0], manual: false });
    clearInterval(clockId); clockId = setInterval(count, 500);
    if (M.role === 'q') X.setRound();
    else show('onwait', head('あなたが回答', tally()) + `<div class="mid"><div class="pic">${svg('gaiety')}</div><p class="big">相手が答えを<br>並べています</p><p>ちょっと待ってね</p></div>`);
  }
  const tally = () => `${M.round}回戦<br>${M.wins[M.host ? 0 : 1]}勝${M.wins[M.host ? 1 : 0]}敗`;
  // 出題者：答えを決めた
  function ready(ans, av, last, ans2, av2) {
    sentAns = { t: 'ans', r: M.round, ans, av, last, ans2, av2 }; Net.send(sentAns);
    Q = { ans, av, last, ans2, av2, top: null, n: ans.length, ph: 'play', slots: ans.map(() => null), v: ans.map(() => 0), kept: [], semi: [], bad: [], fin: null, hold: 'gaiety', helper: 'subscribity', said: false, left: 0, rows: 0, asked: [] };
    X.setG(null); swell(); qScreen(true);
  }
  const swell = () => { if (S().sound) { Music.halt(); Music.hold(Sound.SWELL); snd('swell'); } };
  // 回答者：答えが届いた（画面には出さない）
  function begin(d) {
    const n = LEVELS[M.cfg.lv].n; if (G() && G().ans || M.over) return;
    if (!Array.isArray(d.ans) || d.ans.length !== n || !d.ans.every(ok) || !ok(d.last)) return;
    const av = d.ans.map((_, i) => Number.isInteger(d.av && d.av[i]) ? Math.abs(d.av[i]) % VARIANTS : 0), g = X.newGame(3, M.cfg.lv, d.ans.slice(), av);
    g.judge = 'movie'; g.last = d.last; if (Array.isArray(d.ans2) && d.ans2.length === n && d.ans2.every(ok)) { g.ans2 = d.ans2.slice(); g.av2 = d.ans2.map((_, i) => Number.isInteger(d.av2 && d.av2[i]) ? Math.abs(d.av2[i]) % VARIANTS : 0); } g.phase = 'play'; X.setG(g); X.opening(); X.game(); push();
  }

  /* ---------- 回答者の側 ---------- */
  function push(all) {
    const g = G(); if (!isA()) return;
    const f = g.fin && document.querySelector('.stage.boss') ? g.fin : null;
    Net.send({ t: 'st', r: M.round, ph: g.phase, slots: g.slots, v: g.v, kept: g.kept || [], semi: g.semi || [], bad: g.phase === 'ask' ? g.bad : [], asked: g.phase === 'ask' ? g.asked : [], hold: X.sel, helper: X.face(), said: !!g.said, rows: g.rows.length, left: until ? Math.max(0, until - Date.now()) : 0, fin: f ? { cur: f.cur, v: f.v, semi: !!f.semi, out: f.out.length, cand: f.cand } : null, door: View3D.door, two: !!g.top, all: !!all });
  }
  const timer = () => { until = M.cfg.limit ? Date.now() + M.cfg.limit * 1000 : 0; if (until && !Net.up) { M.pause = M.cfg.limit * 1000; until = 0; } };
  const sec = () => until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0;
  // ボタンの文字。オンラインの待ち時間はここで出す
  function btn(b) {
    const g = G(), s = until ? `（${sec()}）` : '';
    if (g.phase === 'ask') { b.disabled = true; b.textContent = '返事を待っています' + s; return true; }
    if (g.phase === 'wall') { b.disabled = true; b.textContent = '壁が壊れるのを待とう' + s; return true; }
    if (g.phase === 'go') { b.disabled = false; b.textContent = 'となりの部屋へ'; return true; }
    return false;
  }
  // 聞いた：出題者の返事を待つ
  function ask(row) {
    const g = G(), fin = g.fin; g.phase = 'ask'; g.row = row; g.said = ''; g.broken = []; X.busy = true;
    if (fin) { g.bad = [0]; g.asked = [base(fin.cur)]; } else { const put = row.g.map((x, i) => i).filter(i => row.g[i] && !(g.kept && g.kept[i]) && !(g.semi && g.semi[i])); g.bad = put.filter(i => row.r.marks[i] !== 'hit' && row.r.marks[i] !== 'semi'); g.asked = [...new Set(put.map(i => base(row.g[i])))]; }
    snd('go'); Net.send({ t: 'snd', r: M.round, k: 'go' }); timer(); X.goBtn(); push();
  }
  function hitBy(i) {
    const g = G(); if (g.phase !== 'ask' || !g.bad.includes(i)) return;
    g.bad = g.bad.filter(x => x !== i); g.broken.push(i); View3D.crack(i); if (g.fin) g.fin.cur = null; else g.slots[i] = null;
    const el = document.querySelector(`.slot[data-i="${i}"]`); if (el) { el.innerHTML = ''; el.classList.add('empty'); } X.v3(); push(); settle();
  }
  function saidBy(d) {
    const l = text(d.k, d.id); if (!l) return; const g = G(); if (g.done) return;
    mute = true; X.caption('q', l[0]); Voice.say(l[1]); mute = false; g.say = l[0]; if (g.phase === 'ask') { g.said = l[0]; push(); settle(); }
  }
  // 全部こわして、何か言ったら、その手はおしまい
  function settle() {
    const g = G(), r = g.row; if (g.phase !== 'ask' || g.bad.length || !g.said) return;
    g.phase = 'set'; until = 0; push();
    later(() => { if (G() !== g) return; g.phase = 'play'; X.busy = false; if (g.fin) X.bossMiss(g.asked[0], g.said); else { r.say = g.said; r.done = true; g.rows.push(r); X.answer(r); } push(); }, 900);
  }
  // 時間切れか「おまかせ」：アプリが正しくこわして返す
  function auto() {
    const g = G();
    if (g.phase === 'ask') {
      const r = g.row, f = g.fin, gone = f ? (g.bad.length ? [{ i: 0, id: f.cur, v: f.v }] : []) : g.bad.map(i => ({ i, id: r.g[i], v: r.v[i] }));
      g.phase = 'play'; until = 0; X.busy = false; Voice.stop(); Net.send({ t: 'gone', r: M.round, a: gone });
      if (f) X.bossMiss(g.asked[0], '', gone.length > 0); else { g.rows.push(r); X.answer(r); } push();
    } else if (g.phase === 'wall' && !g.walling) { g.walling = true; until = 0; Net.send({ t: 'wall', r: M.round }); View3D.wall(opened); X.goBtn(); push(); }
  }
  // 並びを全部当てた：出題者が壁をこわすのを待つ
  function wall() { const g = G(); g.phase = 'wall'; g.walling = false; X.busy = true; timer(); View3D.lookDoor(); document.querySelectorAll('.comp button').forEach(b => { b.disabled = true; }); X.goBtn(); push(); }
  function doorBy(k) { const g = G(); if (g.phase !== 'wall' || g.walling) return; View3D.chip(k); push(); if (View3D.open) opened(); }
  function opened() { const g = G(); if (!isA() || g.phase !== 'wall') return; g.phase = 'go'; until = 0; X.busy = false; X.goBtn(); push(); }
  function entered() { const g = G(); if (g && g.mode === 3) { g.phase = 'play'; X.goBtn(); push(); } }
  function result() {   // 回答者の端末で決着
    const g = G(); endMsg = { t: 'end', r: M.round, win: !!g.win, n: X.moves() }; Net.send(endMsg); over(g.win, X.moves());
  }

  /* ---------- 出題者の側 ---------- */
  const N = { z1: '本当にそれでいいの？', z2: '全然ちがうよ', z3: 'まだわからないの？', z4: '残念でした！', z5: '簡単すぎたかな？', z6: 'もうあきらめる？', z7: 'それはないでしょ', z8: 'ヒントはあげないよ', r1: 'おっ！', r2: 'いいね！', r3: 'えっ！？', r4: 'するどい！', r5: 'やばい！', r6: 'あはは！', r7: 'がんばれ！', r8: 'ちょっと待って' };
  const EXTRA = { iya: 'いや', dan2: '2段目だよ', ok: '正解だよ！', but: 'でも、勝ちじゃないんだよ', more: 'もっとあるからな', come: 'こっちに来てみな！' };
  // セリフの名前 → [字幕, 声の名前]。決まったものだけを使うので、相手から変な文字は届かない
  function text(k, id) {
    if (typeof k !== 'string') return null; const has = o => Object.prototype.hasOwnProperty.call(o, k);
    if (k === 'not' || k === 'there') return ok(id) ? [talk({ key: k }, BY[base(id)].name), `q.${k}.${base(id)}`] : null;
    if (k === 'right' || k === 'eat') return [talk({ key: k }), 'q.' + k];
    return has(N) ? [N[k], 'q.' + k] : has(EXTRA) ? [EXTRA[k], 'q.' + k] : has(LINES) ? [LINES[k], 'q.' + k] : null;
  }
  const TAB = [['r', '返事'], ['z', 'あおり'], ['e', 'リアクション']];
  // 今の状況で、うそのない返事
  function honest() {
    if (Q.ph === 'wall') return { k: 'but' }; if (Q.ph !== 'ask') return null;
    if (Q.fin) return { k: Q.asked[0] === 'hamster' ? 'eat' : 'not', id: Q.asked[0] };
    const r = reply(Q.ans, Q.ask, Q.ans.map((_, i) => !!(Q.kept[i] || Q.semi[i]))); return { k: r.key, id: r.id };
  }
  function lines() {
    const h = honest(), a = []; const add = (k, id) => { if (!a.some(x => x.k === k && x.id === id)) a.push({ k, id }); };
    if (tabL === 'r') { if (h) add(h.k, h.id); Q.asked.slice(0, 3).forEach(id => { add('not', id); add('there', id); }); ['zero', 'one', 'some', 'almost', 'right', 'semi', 'all', 'ok', 'eat', 'but', 'more', 'come', 'iya', 'dan2'].forEach(k => add(k)); } else Object.keys(N).filter(k => k[0] === (tabL === 'z' ? 'z' : 'r')).forEach(k => add(k));
    return a.map(x => `<button class="b ${h && h.k === x.k && h.id === x.id ? 'main' : ''}" data-a="onSay" data-k="${x.k}" ${x.id ? `data-id="${x.id}"` : ''}>${text(x.k, x.id)[0]}</button>`).join('');
  }
  const slotQ = i => `<button class="slot" data-a="onHit" data-i="${i}" aria-label="${i + 1}マス目"></button>`;
  function qScreen(fresh) {
    const n = Q.fin ? 1 : Q.n;
    show('qgame', head('出題者', `<button class="log" data-a="onAns">答え</button><span id="qn"></span>`) + `<div class="stage fp q ${Q.fin ? 'boss' : ''}" id="stage" style="--n:${n}"><span class="tag">相手</span>${Array.from({ length: n }, (_, i) => slotQ(i)).join('')}<button class="goto" data-a="onWall" hidden></button><div class="stick" aria-hidden="true"><i></i></div><button class="round put1" data-a="onHit">殴る</button><button class="round jump1" aria-label="ジャンプ">ジャンプ</button><div class="cross"></div><div class="cap" id="cap" aria-live="polite"></div></div>
      <div class="comp qp"><p class="now1" id="qs" role="status"></p><div class="act"><button class="b" data-a="onAuto">おまかせ</button><button class="b main" data-a="onHit" id="qb"></button></div><div class="seg">${TAB.map(([k, t]) => `<button data-a="onTab" data-k="${k}" aria-pressed="${k === tabL}">${t}</button>`).join('')}</div><div class="say1" id="sy"></div></div>`, 'game mv');
    View3D.calm(); View3D.mount($('#stage')); q3(true, fresh); panel(true);
  }
  function q3(first, fresh) {
    const f = Q.fin, mark = i => ({ bad: Q.bad.includes(i), good: Q.ph === 'ask' && !!Q.slots[i] && !Q.bad.includes(i) });
    View3D.sync({ top: Q.top ? Q.top.ans.map((id, i) => ({ id, v: Q.top.av[i] })) : null, role: 'q', live: true, row: Q.slots.map((id, i) => ({ id, v: Q.v[i], semi: !!Q.semi[i], ...(f ? {} : mark(i)) })), boss: f ? { id: f.cur, v: f.v, semi: f.semi, bad: Q.bad.includes(0) } : null, hold: Q.hold, helper: Q.helper, skins: { a: Skin.get(M.skin.a, 'a'), q: Skin.get(S().skin.q, 'q') }, canPut: false, wall: Q.ph === 'wall' && !Q.walling, first, fresh });
  }
  function panel(all) {
    if (!Q || !$('#qs')) return; const n = Q.bad.length, s = until ? `（${sec()}）` : '', b = $('#qb'), a = $('[data-a=onAuto]');
    $('#qs').textContent = Q.ph === 'ask' ? (n ? `ちがうのを壊そう！あと${n}個${s}` : Q.said ? '返事した！' : `セリフをえらんで返事しよう${s}`) : Q.ph === 'wall' ? `隣の部屋の壁を壊そう！${s}` : Q.ph === 'go' ? '相手が隣の部屋へ向かっています' : Q.ph === 'set' ? '返事した！' : Q.fin ? '相手が最後の1体を考えています' : '相手が考えています';
    $('#qs').classList.toggle('hot1', Q.ph === 'ask' || Q.ph === 'wall');
    b.disabled = !(Q.ph === 'ask' && n || Q.ph === 'wall'); b.textContent = Q.ph === 'wall' ? '壁を壊す' : Q.ph === 'ask' && n ? 'ちがうのを壊す' : Q.ph === 'ask' ? 'セリフで返事' : '待っています'; a.disabled = !(Q.ph === 'ask' || Q.ph === 'wall');
    $('#qn').innerHTML = Q.fin ? `${Q.fin.out}回はずれ` : `${Q.rows + 1}手目`;
    document.querySelectorAll('.stage .slot').forEach((el, i) => el.classList.toggle('bad', Q.bad.includes(i)));
    if (all) { $('#sy').innerHTML = lines(); $('#sy').scrollTop = 0; }
  }
  function snap(d) {
    if (!Q || M.over) return; const n = Q.n, arr = a => Array.isArray(a) && a.length <= n, id0 = x => x === null || ok(x);
    if (!arr(d.slots) || d.slots.length !== n || !d.slots.every(id0) || !arr(d.v) || !arr(d.kept) || !arr(d.semi) || !arr(d.bad) || !Array.isArray(d.asked) || !d.asked.every(ok) || !ok(d.hold) || !ok(d.helper)) return;
    const f = d.fin && typeof d.fin === 'object' && id0(d.fin.cur) ? { cur: d.fin.cur, v: Number.isInteger(d.fin.v) ? Math.abs(d.fin.v) % VARIANTS : 0, semi: !!d.fin.semi, out: +d.fin.out || 0 } : null;
    const was = Q.ph, boss = !!f !== !!Q.fin, key = Q.ph + Q.asked + Q.bad.length;
    Object.assign(Q, { ph: ['play', 'ask', 'set', 'wall', 'go'].includes(d.ph) ? d.ph : 'play', slots: d.slots, v: d.v.map(x => Number.isInteger(x) ? Math.abs(x) % VARIANTS : 0), kept: d.kept, semi: d.semi, bad: d.bad.filter(i => Number.isInteger(i) && i >= 0 && i < n), asked: d.asked, hold: base(d.hold), helper: d.helper, said: !!d.said, rows: +d.rows || 0, fin: f });
    if (d.two && !Q.top && Q.ans2) { Q.top = { ans: Q.ans, av: Q.av }; Q.ans = Q.ans2; Q.av = Q.av2; View3D.calm(); return qScreen(true); }
    if (Q.ph === 'ask' && was !== 'ask') Q.ask = d.slots.slice(); if (Q.ph !== 'wall') Q.walling = false;
    until = d.left > 0 && (Q.ph === 'ask' || Q.ph === 'wall') ? Date.now() + Math.min(d.left, 6e4) : 0;
    if (d.all && Array.isArray(d.door)) View3D.door.filter(k => !d.door.includes(k)).forEach(k => View3D.chip(k));
    if (boss) { qScreen(false); return; } q3(false); panel(key !== Q.ph + Q.asked + Q.bad.length || was !== Q.ph);
  }
  // 殴る
  function hit(d) {
    if (!Q || M.over) return;
    if (Q.ph === 'wall') return hitWall();
    if (Q.ph !== 'ask' || !Q.bad.length) return; let i = d && d.i != null ? +d.i : View3D.aim; if (!Q.bad.includes(i)) { if (d && d.i != null) { const c = $('#cap'); if (c) c.innerHTML = '<span class="h">それは正解だから壊せない</span>'; return; } i = Q.bad[0]; }
    View3D.strike(i, () => { if (!Q || !Q.bad.includes(i) || !Net.send({ t: 'brk', r: M.round, i })) return; View3D.crack(i); Q.bad = Q.bad.filter(x => x !== i); if (Q.fin) Q.fin.cur = null; else Q.slots[i] = null; q3(false); panel(); });
  }
  function hitWall() { if (Q && Q.ph === 'wall' && !Q.walling) View3D.strikeDoor(k => { if (Net.send({ t: 'door', r: M.round, k })) View3D.chip(k); q3(false); }); }
  function say(d) {
    const l = Q && !M.over && text(d.k, d.id); if (!l || Date.now() - lastSay < 350) return; if (!Net.send({ t: 'say', r: M.round, k: d.k, id: d.id })) return;
    lastSay = Date.now(); const c = $('#cap'); if (c) c.innerHTML = `<span class="q">${l[0]}</span>`; Voice.say(l[1]); if (Q.ph === 'ask') { Q.said = true; panel(); }
  }
  function finishQ(d) { if (!Q || M.over) return; over(!!d.win, Math.max(0, Math.min(99, +d.n || 0))); }

  /* ---------- 結果と交代 ---------- */
  function over(win, n) {
    const mine = M.role === 'a' ? win : !win, g = G(); M.wins[(M.host ? 0 : 1) ^ (mine ? 0 : 1)]++;
    M.over = { win, n, mine, ans: M.role === 'a' ? g.ans : Q.ans, av: M.role === 'a' ? g.av : Q.av, last: M.role === 'a' ? g.last : Q.last, v: g && g.fin ? g.fin.v : 0, fresh: g && g.fresh ? g.fresh.length : 0 }; until = 0; stop(); board(); if (mine) X.confetti();
  }
  function board() {
    const o = M.over, me = M.wins[M.host ? 0 : 1], yo = M.wins[M.host ? 1 : 0], a = M.role === 'a';
    show('onres', `<div class="mid"><p class="big">${o.mine ? 'あなたの勝ち！' : '相手の勝ち！'}</p><p>${a ? 'あなた' : '相手'}が${o.win ? `${o.n}手で全部当てた` : '当てられなかった'}</p><div class="vs"><div class="panel ${me > yo ? 'w' : ''}">あなた<b>${me}勝</b></div><div class="panel ${yo > me ? 'w' : ''}">相手<b>${yo}勝</b></div></div>
      <div><p>答え</p><div class="ans">${o.ans.map((x, i) => `<div>${svg(x, o.av[i])}</div>`).join('')}</div></div><div><p>最後の1体</p><div class="last">${svg(o.last, o.v)}</div><p class="note">${BY[o.last].name}</p></div>${o.fresh ? `<p class="note">図鑑に${o.fresh}体ふえた</p>` : ''}</div>
      <div class="col"><p class="note" role="status">${M.next[0] ? '相手が押すのを待っています…' : M.next[1] ? '相手は続ける気まんまん！' : `次は${a ? 'あなた' : '相手'}が出題`}</p><button class="b main" data-a="onNext" ${M.next[0] ? 'disabled' : ''}>交代して続ける</button><button class="b" data-a="onQuit">やめる</button></div>`);
  }
  function next() { if (!M || !M.over || M.next[0]) return; M.next[0] = true; Net.send({ t: 'next', r: M.round }); go2(); }
  function go2() { if (!M.over) return; if (M.next[0] && M.next[1]) { M.round++; start(); } else board(); }

  function count() {
    if (!M || !until) return;
    if (M.role === 'a') { if (!isA()) return; if (Date.now() >= until) { until = 0; return auto(); } const b = $('[data-a=go]'); if (b) btn(b); } else panel();
  }
  View3D.onPose = p => { if (M && M.role && !M.over) Net.send({ t: 'pos', p }); };
  Voice.onSay = (k, v) => { if (!mute && isA() && !M.over) Net.send({ t: 'vo', r: M.round, k, v: v || 0 }); };

  return {
    menu, join, make, end, ask, wall, btn, push, entered, result, ready, hit, LIM,
    get on() { return !!M; }, get playing() { return !!(M && M.role); }, get M() { return M; }, get Q() { return Q; },
    skins: () => ({ a: Skin.get(S().skin.a, 'a'), q: Skin.get(M.skin.q, 'q') }),
    cap(w, t) { if (!mute && isA() && !M.over) Net.send({ t: 'cap', r: M.round, w, x: t }); },
    snd(k) { if (isA()) Net.send({ t: 'snd', r: M.round, k }); },
    A: {
      on: () => menu(), onNew: () => X.levels('on'), onMake: d => make(d.lv), onJoin: () => join(), onGo() { close(); join(); }, onShare: share, onNext: next, onSay: say, onHit: hit, onWall: hitWall,
      onQuit() { open('<p>オンライン対戦をやめますか？</p><div class="two"><button class="b" data-a="close">もどる</button><button class="b warn" data-a="quit">やめる</button></div>'); },
      onAuto() { if (Q && !M.over && Net.send({ t: 'auto', r: M.round }) && Q.ph === 'wall') Q.walling = true; },
      onTab(d) { tabL = d.k; document.querySelectorAll('[data-a=onTab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === tabL)); $('#sy').innerHTML = lines(); $('#sy').scrollTop = 0; },
      onAns() { const a = (x, v) => `<div>${svg(x, v)}</div>`; const rows = Q.top ? [[Q.top.ans, Q.top.av], [Q.ans, Q.av]] : Q.ans2 ? [[Q.ans, Q.av], [Q.ans2, Q.av2]] : [[Q.ans, Q.av]]; open(`<h2>答え</h2>${rows.map(([r, v], k) => `${rows.length > 1 ? `<p class="note">${k + 1}段目${Q.top ? (k ? '（いまここ）' : '') : k ? '' : '（いまここ）'}</p>` : ''}<div class="ans">${r.map((x, i) => a(x, v[i])).join('')}</div><p class="note">${r.map(x => `<span class="nb">${BY[x].name}</span>`).join('・')}</p>`).join('')}<p>最後の1体</p><div class="last">${svg(Q.last)}</div><p class="note">${BY[Q.last].name}</p><p class="note">出題者からは、左右が逆に見えます。</p><button class="b" data-a="close">とじる</button>`); },
      limit(d) { S().limit = +d.k; X.save(); X.levels('on'); }
    }
  };
};
