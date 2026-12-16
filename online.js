// オンライン対戦。回答者（持ち主＝owner）の端末がゲームの中身を持ち、ほかの端末は写しを見る
// 1対1：出題者は写しを見て「こわす・話す」を送る
// 回答者2人（trio）：もう1人の回答者は写しを見て、自分の番に並べたもの（bs）と「聞く」（bt）を送る。出題者は人かCPU。手数は無制限で、最後のマスを当てた人の勝ち
window.Online = function (X) {
  'use strict';
  const { $, show, head, seg, svg, later, stop, open, close, snd, BY, VARIANTS, LEVELS, LINES, judge, reply, talk, base, rand } = X;
  const PROTO = 4, LIM = [[30, '30秒'], [60, '60秒'], [0, '制限なし']];
  // M：対戦 { host, me:自分の id, n:人数, cfg:{lv,genre,limit,mode:'duel'|'trio',cpu}, round, wins:{id:勝ち数}, next:Set, skins:{id:スキン},
  //        role:'q'出題者|'a'持ち主の回答者|'b'もう1人の回答者, setter:出題者の id（CPUは −1）, ans:[回答者の id…], owner, over }
  let M = null;
  let Q = null;      // 出題者が見ている写し
  let sentAns = null, mute = false, clockId = 0, until = 0, tabL = 'r', lastSay = 0, wl = null, endMsg = null, pingT = 0;
  const S = () => X.S, G = () => X.G, isA = () => !!(M && M.role === 'a' && G() && G().mode === 3 && G().ans && !G().mirror);
  const tx = (o, to) => Net.send(o, to);
  const need = c => c.mode === 'trio' && !c.cpu ? 3 : 2;
  const who = id => id < 0 ? 'CPU' : !M || id === M.me ? 'あなた' : M.skins && M.skins[id] && M.skins[id].nm || (M.n === 2 && Object.keys(M.skins || {}).length <= 2 ? '相手' : id >= M.n && !(M.seat || []).includes(id) ? `観戦者${id - M.n + 1}` : `プレイヤー${id + 1}`);   // 観戦者がいるときは番号で呼ぶ
  // その回の役：1対1は交互に出題。回答者2人（人）は3人で順に出題。CPUのときは先に聞く人が交互
  function roles0(r) {
    if (M.cfg.mode !== 'trio') { const s = r % 2 === 1 ? 0 : 1; return { s, a: [1 - s] }; }
    if (M.cfg.cpu) return { s: -1, a: r % 2 === 1 ? [0, 1] : [1, 0] };
    const s = (r - 1) % 3; return { s, a: [(s + 1) % 3, (s + 2) % 3] };
  }
  // 29 観戦：席（遊ぶ人の番号）。観戦者が勝ち抜きで入ると、席の番号が入れかわる
  const seat = () => M.seat && M.seat.length === M.n ? M.seat : Array.from({ length: M.n }, (_, i) => i);
  function roles(r) { const o = roles0(r), m = seat(); return { s: o.s < 0 ? -1 : m[o.s], a: o.a.map(i => m[i]) }; }
  const myTurn = () => { const g = G(); return !g || !g.trio || g.trio.ids[g.trio.turn] === M.me && (!g.phase || g.phase === 'play' || g.phase === 'go') && !g.asking; };
  const turnId = () => { const g = G(); return g && g.trio ? g.trio.ids[g.trio.turn] : M ? M.ans[0] : 0; };
  const url = c => location.origin + location.pathname + '?room=' + c;
  const ok = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(BY, id);
  // 回答者2人のとき、もう1人の回答者の id（ほかは −1）
  const rival = () => M && M.cfg && M.cfg.mode === 'trio' && M.ans && M.ans.includes(M.me) ? M.ans.find(x => x !== M.me) : -1;
  let hamUse = { k: '', n: 0 }; const hamKey = g => `${M.round}:${g.rows.length}:${g.top ? g.top.rows.length : 0}:${g.fin ? g.fin.out.length : 0}:${g.trio.turn}`;
  const HAM = 2500;   // ハンマーでぺちゃんこになっている時間（ミリ秒）

  /* ---------- 部屋 ---------- */
  function menu(code) {
    stop(); end();
    if (!X.on3()) return X.open('<h2>オンライン対戦</h2><p>この端末では3D画面が使えないので、オンライン対戦はできません。</p><button class="b" data-a="close">とじる</button>');
    show('on0', head('オンライン対戦') + `<div class="scroll"><div class="opt panel"><h3>部屋を作る</h3><p class="note">難しさや返事の時間を決めて、友達を呼ぶ。1対1か、回答者2人で最後のマスを当てた人の勝ちかを選べる。</p><button class="b main" data-a="onNew">部屋を作る</button></div>
      <div class="opt panel"><h3>部屋に入る</h3><p class="note">友達の画面に出ている4けたの番号を入れる。QRコードは、スマホのカメラで読めばそのまま入れる。</p><div class="join"><input id="code" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="部屋番号" placeholder="1234" value="${code || ''}"><button class="b main" data-a="onJoin">入る</button></div></div>
      <p class="note">スマホどうしを直接つなぐので、知っている人とだけ遊んでね。</p></div>`);
  }
  const fresh = host => ({ host, me: host ? 0 : -1, n: 2, cfg: null, round: 1, wins: {}, next: new Set(), skins: {}, started: false });
  function make(lv) {
    rjClear();
    M = fresh(true); M.cfg = { lv, genre: S().lvc && S().lvc.g ? S().genre.slice() : [], limit: S().limit, mode: S().onmode, cpu: S().onmode === 'trio' && S().oncpu, face: false, rule: S().onrule === 'diet' && S().onmode !== 'face' ? 'diet' : '' }; /* 特別ルール：オンライン用の設定（S.onrule）。1人用のダイエット回は持ちこまない */ M.n = need(M.cfg); M.skins[0] = skinOf(mine());
    room(null); Net.make(M.n - 1 + 3);   /* 観戦者3人まで */
  }
  const kind = c => c.mode === 'trio' ? `回答者2人・出題者は${c.cpu ? 'CPU' : '人'}・手数無制限` : '1対1';
  function room(c) {
    const L = LEVELS[M.cfg.lv];
    const k = Net.ids.length + 1, left = M.n - k;
    show('onroom', head('部屋') + `<div class="mid">${c ? `<p>部屋番号</p><p class="num">${c}</p><div class="qr">${Net.qr(url(c))}</div><p class="note">番号・リンク・QRコードで入れるよ</p>` : '<p class="big">部屋を作っています…</p>'}<p class="note">${kind(M.cfg)}<br>${L.name}${M.cfg.cpu ? '' : '・返事の時間 ' + LIM.find(x => x[0] === M.cfg.limit)[1]}</p></div>${c ? '<button class="b main" data-a="onShare">リンクを送る</button>' : ''}<p class="note wait1" role="status">${c ? `${k}/${M.n}人。あと${left}人を待っています…` : ''}</p>`);
  }
  function share() {
    const u = url(Net.code), t = `ゲイティゲイティで勝負！ 部屋番号は ${Net.code}`, done = () => { const w = $('.wait1'); if (w) w.textContent = 'リンクをコピーしました。相手を待っています…'; };
    const copy = () => { if (navigator.clipboard) navigator.clipboard.writeText(u).then(done, () => prompt('このリンクを送ってね', u)); else prompt('このリンクを送ってね', u); };
    if (navigator.share) navigator.share({ title: 'ゲイティゲイティ', text: t, url: u }).catch(e => { if (e && e.name !== 'AbortError') copy(); }); else copy();
  }
  // 読み込み直し・アプリが落ちたとき：同じ部屋の同じ席に戻る（10分以内。2人目の回答者だけ途中から戻れる）
  const RJ = 'geitygeity.rejoin';
  // 戻る合言葉：このタブ（sessionStorage）を先に使う。同じブラウザの別の窓の合言葉と混ざらないように。アプリが落ちたときのために localStorage にも置く
  const ss = { get: k => { try { return sessionStorage.getItem(k) || localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (_) { } try { localStorage.setItem(k, v); } catch (_) { } }, del: k => { try { sessionStorage.removeItem(k); } catch (_) { } try { localStorage.removeItem(k); } catch (_) { } } };
  const rjSave = () => { if (M && !M.host && M.started && Net.active && Net.code) ss.set(RJ, JSON.stringify({ c: Net.code, k: Net.key, t: Date.now() })); };
  const rjClear = () => { ss.del(RJ); ss.del(RJ + '.g'); };
  const rjInfo = () => { try { const o = JSON.parse(ss.get(RJ) || 'null'); return o && Date.now() - o.t < 600000 && /^\d{4}$/.test(o.c) && typeof o.k === 'string' ? o : null; } catch (_) { return null; } };
  function rejoin() {
    const o = rjInfo(); if (!o) return; M = fresh(false); M.rejoin = true;
    show('onroom', head('部屋') + `<div class="mid"><p>部屋番号</p><p class="num">${o.c}</p><p class="big">試合に戻っています…</p></div>`); Net.join(o.c, o.k);
  }
  function join(c) {
    c = String(c == null ? ($('#code') || {}).value || '' : c).normalize('NFKC').replace(/\D/g, '');
    if (c.length !== 4) { const i = $('#code'); if (i) i.focus(); return; }
    { const o = rjInfo(); if (o && o.c !== c) rjClear(); } M = fresh(false);   // ちがう部屋に入るときは、前の部屋の合言葉を消す
    show('onroom', head('部屋') + `<div class="mid"><p>部屋番号</p><p class="num">${c}</p><p class="big">つないでいます…</p><p class="note">相手が部屋の画面を開いていると、すぐに入れます</p></div>`); Net.join(c);
  }
  const WHY = { none: 'その番号の部屋が見つかりませんでした。番号と、相手が部屋の画面を開いているかを確かめてね。', full: 'その部屋は、もう満員です。', net: 'つなぐためのサーバーに届きませんでした。電波のいい所で、もう一度ためしてね。', path: '2台を直接つなげませんでした。Wi-Fiとモバイル通信を切りかえると、つながることがあります。', old: 'このブラウザではオンライン対戦ができません。SafariかChromeの新しい版で開いてね。', ver: 'アプリの版がちがいます。みんなアプリを開き直してね。' };
  function bad(why) { rjClear(); stop(); end(); X.title(); open(`<h2>オンライン対戦</h2><p>${WHY[why]}</p><button class="b" data-a="close">とじる</button>`); }
  function end() { if (Net.active) Net.close(); M = Q = sentAns = endMsg = null; until = 0; clearInterval(clockId); clockId = 0; clearInterval(pingT); net(''); X.genre(null); try { if (wl) wl.release(); } catch (_) { } wl = null; }
  function net(t) { let n = $('#net'); if (!n) { n = document.createElement('div'); n.id = 'net'; n.setAttribute('role', 'status'); document.body.append(n); } n.innerHTML = t; n.hidden = !t; }
  const awake = () => { try { if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').then(w => { if (M) wl = w; else w.release(); }, () => { }); } catch (_) { } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && M && M.role) awake(); });

  const whole = () => !M.host || Net.ids.length >= M.n - 1;
  Net.on = {
    room: c => { if (M && !M.started) room(c); },
    fail: bad,
    bye(id) { rjClear(); const g = !!(M && M.role), host = M && M.host, w = M && M.quitBy != null ? who(M.quitBy) : M && id ? who(id) : '相手'; if (M && M.host && !M.started) { if (M.skins) delete M.skins[id]; return; } if (host && g && Net.ids.length) tx({ t: 'quitby', id }); end(); stop(); X.title(); if (g) open(`<h2>おしまい</h2><p>${w}が対戦をやめました。</p><button class="b" data-a="close">とじる</button>`); else if (M === null && !host) open('<h2>オンライン対戦</h2><p>部屋を作った人が部屋を閉じました。</p><button class="b" data-a="close">とじる</button>'); },   // quitby：3人のとき、だれがやめたかをほかの人にも伝える
    lost() { if (!M) return; M.lostT = Date.now(); if (!M.started) { if (M.host) room(Net.code); return; } if (until) M.pause = until - Date.now(); until = 0; net('つなぎ直しています…<button data-a="onQuit">やめる</button>'); },
    up(id) { if (!M) return Net.close(); if (whole()) net(''); if (M.pause && whole()) { until = Date.now() + Math.max(8000, M.pause); M.pause = 0; } if (M.host) { hiTo(id); if (M.started) setTimeout(() => { if (!M) return; if (isA()) push(); else tx({ t: 'need', r: M.round }); }, 600); } else tx({ t: 'hi', p: PROTO, skin: mine() }, 0); },
    data: got
  };
  // 部屋を作った人から：あなたの id・決まりごと・みんなのスキン・今の回
  /* 切れたまま戻らない人：回答者2人なら番を飛ばす。それ以外は45秒で試合を終える */
  const lostAt = {}; let shownAt = 0; document.addEventListener('visibilitychange', () => { shownAt = Date.now(); });
  function qAway() { const g = G(); if (!isA() || M.over || !g) return; if (g.phase === 'ask') auto(); else if (g.phase === 'wall') View3D.door.forEach(k => doorBy(k)); }   // 出題者が戻らない：返事はアプリが代わりにする
  function awayTurn() {
    if (M && (M.away || []).length && M.started && !M.over) { net(''); if (M.pause) { until = Date.now() + Math.max(8000, M.pause); M.pause = 0; } }   // 戻らない人を待たずに続ける
    const g = G(); if (!isA() || M.over || !g || !g.trio) return; const a = M.away || [], t = g.trio;
    if (a.includes(t.ids[t.turn]) && !a.includes(t.ids[t.turn ^ 1]) && (!g.phase || g.phase === 'play' || g.phase === 'go') && !g.asking && !X.busy) { t.turn ^= 1; X.toast(`${who(t.ids[t.turn ^ 1])}が戻らないので、番を飛ばします`); X.game(); push(); }
  }
  setInterval(() => {
    const g0 = G(); if (M && M.role === 'b' && g0 && g0.mirror && g0.asking && g0.phase === 'play' && Date.now() - (M.askAt || 0) > 5000 && Net.up) { M.askAt = Date.now(); bSend(g0); }   // 聞いたのが届いていないかもしれない：返事待ちのまま、もう一度送る
    if (!M || !M.started || M.over || !Net.active || document.hidden || Date.now() - shownAt < 15000) { for (const k in lostAt) delete lostAt[k]; return; }   // 自分が裏にいた間・戻った直後は数えない（自分の切断を相手の切断とまちがえない）
    const now = Date.now(), here = M.host ? [M.me, ...Net.ids] : Net.up ? null : [M.me];
    const miss = here ? [...Array(M.n).keys()].filter(i => !here.includes(i)) : [];
    for (const k in lostAt) if (!miss.includes(+k)) delete lostAt[k];
    miss.forEach(i => { if (!lostAt[i]) lostAt[i] = now; });
    const long = miss.filter(i => now - lostAt[i] > 20000);
    if (M.host && M.setter >= 0 && long.includes(M.setter) && !M.qAuto) { M.qAuto = now; if (M.owner === M.me) qAway(); else tx({ t: 'qaway', r: M.round }, M.owner); } else if (!long.includes(M.setter)) M.qAuto = 0;
    if (M.host && M.qAuto && now - M.qAuto > 15000 && long.includes(M.setter)) { M.qAuto = now; if (M.owner === M.me) qAway(); else tx({ t: 'qaway', r: M.round }, M.owner); }
    if (M.host) { const a = long.filter(i => M.cfg.mode === 'trio' && M.ans.includes(i) && i !== M.owner); if (JSON.stringify(a) !== JSON.stringify(M.away || [])) { M.away = a; tx({ t: 'away', r: M.round, a }); awayTurn(); } else if (a.length) awayTurn(); }
    const dead = miss.filter(i => now - lostAt[i] > (M.host ? 45000 : 90000) && !(M.away || []).includes(i) && !(M.host && i === M.setter));   // 出題者がいなくても、返事はアプリが代わりにするので続ける。部屋を作った人が戻らないときは90秒で終える（部屋を作った人は戻れないため）
    if (dead.length) { const w = M.host ? who(dead[0]) : '部屋を作った人'; rjClear(); end(); stop(); X.title(); open(`<h2>おしまい</h2><p>${w}との接続が戻らないので、試合を終えました。</p>${dead[0] === 0 ? '<p class="note">部屋を作った人は、読み込み直すと同じ部屋に戻れません。もう一度部屋を作ってください。</p>' : ''}<button class="b" data-a="close">OK</button>`); }
  }, 2000);
  const hiTo = id => tx({ t: 'hi', p: PROTO, you: id, cfg: M.cfg, n: M.n, skins: M.skins, round: M.round, wins: M.wins, started: M.started, seat: M.seat || null }, id);
  const skinOf = k => { k = k || {}; return { a: Skin.valid(k.a) ? k.a : { kind: 'set', n: 0 }, q: Skin.valid(k.q) ? k.q : { kind: 'set', n: 1 }, nm: X.nmOf(k.nm) }; };   // nm：設定の名前（相手に見せる）
  const mine = () => ({ ...S().skin, nm: X.nmOf(S().name) });

  /* ---------- 届いたもの。相手の端末から来るので、形を確かめてから使う ---------- */
  function got(d, fr) {
    if (!M) return;
    if (d.t === 'hi') return hi(d, fr);
    if (d.t === 'roster') { if (fr === 0) { roster(d.skins); if (!M.started && M.me >= 0) wait0(); } return; }
    if (d.t === 'begin') { if (fr === 0 && !M.started && M.me >= 0) { roster(d.skins); M.started = true; awake(); snd('go'); start(); } return; }
    if (d.t === 'quitby') { if (fr === 0 && [0, 1, 2].includes(d.id)) M.quitBy = d.id; return; }
    if (d.t === 'lobby') { if (M.started) lobby(); return; }
    if (d.t === 'cfg') { if (fr === 0 && !M.host) { const n = cfgOf(d.cfg); if (n) { M.cfg = n; M.n = need(n); if (M.lobby) lobby(); } } return; }
    if (d.t === 'lgo') { if (fr === 0 && !M.host && M.lobby) { const n = cfgOf(d.cfg); if (!n || !Number.isInteger(d.round)) return; M.cfg = n; M.n = need(n); M.round = d.round; M.lobby = false; snd('go'); start(); } return; }
    if (d.t === 'stp') { if (typeof d.k === 'string') stamp(d.k, who(fr)); return; }   // 29 スタンプ（だれでも）
    if (d.t === 'wch') { if (typeof d.x === 'string') stamp(null, who(fr), d.x.slice(0, 30)); return; }   // 観戦者のチャット
    if (d.t === 'wq') { if (M.host && !seat().includes(fr) && !(M.q = M.q || []).includes(fr)) { M.q.push(fr); X.toast(`${who(fr)}が次の試合に参加したがっています`); } return; }
    if (d.t === 'seat') { if (fr === 0 && Array.isArray(d.seat) && d.seat.length === M.n && d.seat.every(i => Number.isInteger(i) && i >= 0 && i < 6)) { M.seatNext = d.seat; if (M.role === 'x' && M.over) watchEndView(); else if (M.over && M.role !== 'x') board(); } return; }
    if (d.t === 'skq') { if (M.skins[fr]) skAsked(fr); return; }
    if (d.t === 'ska') { M.skAt = 0; if (d.k === 'give' || d.k === 'swap') keepSkin(fr); else X.toast(`${who(fr)}はスキンをくれませんでした`); return; }
    if (!M.role) return;
    if (d.t === 'pos') {   // 回答者は出題者の動き、出題者は今の番の回答者の動きを見る。回答者2人なら、もう1人の回答者も見える
      const good = Array.isArray(d.p) && d.p.length === 5 && d.p.every(x => Number.isFinite(x) && Math.abs(x) < 1e4); if (!good) return;
      if (M.role === 'd') return View3D.remote([-d.p[0], d.p[1], -2.1 - Math.max(0, Math.min(3.05, d.p[2] - 1.15)) * .72, d.p[3] + Math.PI, d.p[4]]);   // 対面：相手は棚の向こう。相手の陣地（1.15〜4.2）を向こうの台（-2.1〜-4.3）に合わせる（前は奥に下がると壁の向こうに消えていた）
      (M.lp = M.lp || {})[fr] = d.p;   // 最後の位置（出題者：番が変わったら入れかえて出す）
      if (fr === rival()) return View3D.rival(d.p, X.dietSkin() || Skin.get((M.skins[fr] || skinOf()).a, 'a'));
      if (M.role === 'q' && M.cfg.mode === 'trio' && M.ans.includes(fr) && fr !== (Q && Q.who != null ? Q.who : M.owner)) return View3D.rival(d.p, X.dietSkin() || Skin.get((M.skins[fr] || skinOf()).a, 'a'));   // 出題者：番でないほうの回答者も見える
      if (fr !== (M.role === 'q' ? (Q && Q.who != null ? Q.who : M.owner) : M.setter)) return;
      View3D.remote(d.p); return;
    }
    if (d.t === 'tau') {   // あおり（だれでも送れる。決まったセリフだけ）
      if (d.r !== M.round || !Object.prototype.hasOwnProperty.call(X.TAUNT, d.k)) return; const c = $('#cap');
      if (c) { c.innerHTML = ''; const sp = document.createElement('span'); sp.className = 'c'; sp.textContent = `${who(fr)}「${X.TAUNT[d.k]}」`; c.append(sp); X.capOff(); } Voice.say('c.t.' + d.k);
      if (d.k === 'hint' && Q && !M.over) hintAskQ(fr); else if ((d.k === 'hint' || d.k === 'ask') && M.cfg.cpu && isA()) X.soloHint(d.k);   // ヒントを頼まれた：人の出題者は選んで教える、CPUの出題者は持ち主の画面で答える
      return;
    }
    if (d.t === 'emo') { if (d.r === M.round && fr !== M.me && typeof d.k === 'string') { X.emoteBy(d.k, who(fr)); Voice.say('b.em.' + d.k, 0, true); } return; }   // 相手のエモート
    if (d.t === 'qh') {   // 出題者のヒント（または「教えないよ」）
      if (d.r !== M.round || fr !== M.setter) return; const c = $('#cap'), no = !!d.no, id = typeof d.id === 'string' && BY[d.id] ? d.id : null, n = Number.isInteger(d.n) ? d.n : -1;
      if (!no && !id) return; const t = no ? '教えないよ' : X.hintText(id, n); if (!t) return;
      if (c) { c.innerHTML = ''; const sp = document.createElement('span'); sp.className = 'q'; sp.textContent = t; c.append(sp); X.capOff(); }
      if (!no) { if (n >= 0) Voice.say(`q.hint.${id}.${n}`, 0, true); const m = $('#mut'); if (m) m.textContent = 'ヒント：' + t; } return;
    }
    if (d.t === 'vo2') {   // もう1人の回答者・対面の相手が置きながら言う名前
      if (d.r !== M.round || fr === M.me || typeof d.k !== 'string' || !/^[ab]\.[\w.]+$/.test(d.k)) return;
      const r1 = d.k.slice(2), m1 = /^([a-z0-9]+)\.[012c]$/.exec(r1), k = M.role !== 'd' || !d.k.startsWith('a.') ? d.k : m1 && Voice.has('c.n.' + m1[1]) ? 'c.n.' + m1[1] : Voice.has('c.' + r1) ? 'c.' + r1 : Voice.has('b.' + r1) ? 'b.' + r1 : d.k;   /* 対面：相手の声はCPU対面と同じ c の声にそろえる（置くときの名前・ひとこと・登録） */   /* 回答者2人は送った側の声のまま（番で高い声に替わっている） */
      Voice.say(k, d.v && Number.isFinite(d.v.fit) ? { fit: Math.max(.2, Math.min(2, d.v.fit)) } : Number.isFinite(d.v) && d.v > 0 ? Math.max(.5, Math.min(2, d.v)) : 0, true); return;
    }
    if (M.role === 'd') {   // 対面のやりとり
      if (d.t === 'next' && d.r === M.round && M.skins[fr]) { M.next.add(fr); return go2(); }
      if (d.r !== M.round) return; const n = LEVELS[M.cfg.lv].n, arr = a => Array.isArray(a) && a.length === n;
      if (d.t === 'dset') { if (arr(d.a) && d.a.every(ok)) X.duelSetBy(d.a.slice(), arr(d.v) ? d.v.map(x => Number.isInteger(x) ? Math.abs(x) % VARIANTS : 0) : Array(n).fill(0)); return; }
      if (d.t === 'dq') { if (arr(d.g) && d.g.every(x => x === null || ok(x))) X.duelAskBy(d.g, arr(d.v) ? d.v : null); return; }
      if (d.t === 'dlive') { if (arr(d.s) && d.s.every(x => x === null || ok(x))) X.duelLive(d.s, arr(d.v) ? d.v.map(x => Number.isInteger(x) ? Math.abs(x) % VARIANTS : 0) : null); return; }   // 相手が置いている途中
      if (d.t === 'dr') return X.duelReplyBy();
      if (d.t === 'dpass') return X.duelPass(d.i);
      if (d.t === 'dh') return X.duelHintBy();
      if (d.t === 'dht') return X.duelHintGot(typeof d.x === 'string' ? d.x.slice(0, 60) : '');
      if (d.t === 'next') { if (M.skins[fr]) { M.next.add(fr); go2(); } return; }
      return;
    }
    if ((d.t === 'pun' || d.t === 'ham') && M.role === 'q') {   // 出題者：回答者どうしの殴り合いが見える
      if (d.r !== M.round || !M.ans.includes(fr)) return; const cur = Q && Q.who != null ? Q.who : M.owner;
      if (d.t === 'pun') { if (fr === cur) View3D.remoteSwing(); else View3D.rivalPunch(); snd('tap'); }
      else { if (fr === cur) View3D.hammer(HAM); else View3D.remoteHam(HAM); snd('brk'); }
      return;
    }
    if (d.t === 'pun' || d.t === 'ham') {   // もう1人の回答者に殴られた／ハンマーでつぶされた
      if (fr !== rival() || d.r !== M.round || !G() || M.over) return;
      if (d.t === 'pun') { View3D.rivalPunch(); if (Array.isArray(d.d) && d.d.length === 2 && d.d.every(Number.isFinite)) { const l = Math.hypot(d.d[0], d.d[1]) || 1; View3D.knock(d.d[0] / l, d.d[1] / l); snd('brk'); } }
      else { View3D.squash(HAM); snd('brk'); X.caption('a', 'ぺちゃんこ…'); }
      return;
    }
    if (d.t === 'next') { if (d.r === M.round && M.skins[fr]) { M.next.add(fr); go2(); } return; }
    if (d.r !== M.round) return;
    if (d.t === 'qaway' && fr === 0) return qAway();
    if (d.t === 'need' && fr === 0) { if (isA()) push(); return; }   // 戻ってきた人のために今の様子を送り直す
    if (d.t === 'away' && fr === 0) { M.away = Array.isArray(d.a) ? d.a.filter(Number.isInteger) : []; return awayTurn(); }
    if (M.role === 'a') {
      if (d.t === 'ans') return fr === M.setter ? begin(d) : undefined;
      if (!isA() || M.over) return;
      if (fr === M.setter) { if (d.t === 'brk') return hitBy(d.i); if (d.t === 'door') return doorBy(d.k); if (d.t === 'say') return saidBy(d); if (d.t === 'auto') return auto(); }
      if (G().trio && fr === G().trio.ids[G().trio.turn]) { if (d.t === 'bs') return slotsBy(d); if (d.t === 'bt') { const g = G(); if (g.fin && !document.querySelector('.stage.boss')) { if (g.phase === 'wall') { View3D.door.forEach(k => View3D.chip(k)); opened(); } if (View3D.onEnter) View3D.onEnter(); return setTimeout(() => { if (G() === g && !M.over) X.submit(true); }, 600); } const g0 = G(); return setTimeout(() => { if (G() === g0 && !M.over) X.submit(true); }, Math.min(2500, Voice.left())); } }   /* 2人目の名前の声が言い終わってから（すぐ答え合わせすると、声が途中で切れていた） */   // 2人目が先に隣の部屋で聞いた（壁をハンマーで壊した等）：持ち主も隣の部屋へ移ってから聞く
      if (G().trio && fr === rival() && d.t === 'ent') return X.enterToo();   // もう1人が隣の部屋に入った：自分も入る
    } else {
      if (fr !== M.owner) return;
      if (d.t === 'st') return M.role === 'b' ? mirror(d) : M.role === 'x' ? watchSt(d) : snap(d);
      if (d.t === 'crk') { if (M.role === 'b' && Number.isInteger(d.i)) View3D.crack(d.i); return; }
      if (d.t === 'cap') { if ((Q || M.role === 'b' || M.role === 'x') && $('#cap') && typeof d.x === 'string') { const c = $('#cap'), s = document.createElement('span'); s.className = ['a', 'q', 'h'].includes(d.w) ? d.w : 'a'; d.x.slice(0, 80).split('<br>').forEach((x, i) => { if (i) s.append(document.createElement('br')); s.append(x); }); c.replaceChildren(s); X.capOff(); } return; }
      if (d.t === 'vo') { if ((Q || M.role === 'b' || M.role === 'x') && /^[aqhobk]\.[\w.]+$/.test(d.k)) Voice.say(d.k, d.v && Number.isFinite(d.v.fit) ? { fit: Math.max(.2, Math.min(2, d.v.fit)) } : Number.isFinite(d.v) && d.v > 0 ? Math.max(.5, Math.min(2, d.v)) : 0, true); return; }   // 0は「そのまま」（前は0.5倍速になって声が低くなっていた）。届いた声は送り返さない
      if (d.t === 'snd') { if ((Q || M.role === 'b' || M.role === 'x') && ['win', 'lose', 'go', 'almost', 'zero', 'swell', 'pinpon', 'chiin'].includes(d.k)) { snd(d.k); if (d.k === 'win' && (M.role === 'q' || d.by === M.me)) { View3D.jump(); X.confetti(); } } return; }
      if (d.t === 'gone') { if (Q && Array.isArray(d.a)) View3D.breaks(d.a.filter(x => x && Number.isInteger(x.i) && ok(x.id))); return; }
      if (d.t === 'wall') { if (Q) { Q.walling = true; q3(false); View3D.wall(() => { }); } else if (M.role === 'b') View3D.wall(() => { }); return; }
      if (d.t === 'ent') { if (M.role === 'b') X.enterToo(); return; }
      if (d.t === 'chp') { if (M.role === 'b' && typeof d.k === 'string') View3D.chip(d.k); return; }
      if (d.t === 'end') return finishQ(d);
    }
  }
  // 決まりごとをそのまま信じず、使える値だけにする
  const cfgOf = c => !c || !LEVELS[c.lv] || LEVELS[c.lv].long ? null : { lv: c.lv, genre: (Array.isArray(c.genre) ? c.genre : []).filter(g => X.CATS.some(x => x[0] === g)), limit: LIM.some(x => x[0] === c.limit) ? c.limit : 0, mode: ['trio', 'face'].includes(c.mode) ? c.mode : 'duel', cpu: !!c.cpu, face: false, rule: c.rule === 'diet' && c.mode !== 'face' ? 'diet' : '' };
  /* ---------- 待機場所：部屋を抜けずに、決まりを変えてまた対戦 ---------- */
  const MODES = [['duel', '1対1'], ['face', '対面'], ['cpu', '回答者2人・出題CPU'], ['trio', '回答者2人・出題は人（3人）']];
  const modeOf = c => c.mode === 'trio' ? (c.cpu ? 'cpu' : 'trio') : c.mode;
  function lobby() {
    if (!M) return; M.lobby = true; M.over = null; M.role = null; stop(); close(); X.setG(null); clearInterval(clockId); clockId = 0;
    const c = M.cfg, h = M.host, players = Net.ids.length + 1, ids = seat();
    const opt = (k, v, list) => `<div class="seg${list.length > 3 ? " wrap" : ""}">${list.map(([x, t]) => `<button aria-pressed="${String(v) === String(x)}" ${h ? `data-a="onCfg" data-k="${k}" data-v="${x}"` : 'disabled'}>${t}</button>`).join('')}</div>`;
    const modes = MODES.filter(([m]) => m === 'trio' ? players >= 3 : players === 2 || M.n === 2);
    show('onlobby', head('待機場所') + `<div class="scroll"><div class="mid"><p>部屋番号 <b>${Net.code}</b></p><div class="vs">${ids.map(i => `<div class="panel">${who(i)}<b>${M.wins[i] || 0}勝</b>${i !== M.me && M.skins[i] ? `<canvas class="sk1" width="63" height="119" data-sk="${i}"></canvas><button class="b mini" data-a="onSkReq" data-i="${i}">このスキンをもらう</button>` : ''}</div>`).join('')}</div></div>
      <div class="opt panel"><h3>遊び方</h3>${opt('mode', modeOf(c), modes)}</div>
      <div class="opt panel"><h3>難しさ</h3>${(() => { const v = Judge.lvOf(c.lv), O = Judge.LVOPT; return `<h4>長さ（マス）</h4>${opt('ln', v.n, O.n.filter(([x]) => x < 10))}<h4>種類</h4>${opt('lp', v.p, O.p)}<h4>手数</h4>${opt('lt', v.t, O.t)}<p class="note">${LEVELS[c.lv].name}</p>`; })()}</div>
      <div class="opt panel"><h3>返事の時間</h3>${opt('limit', c.limit, LIM)}</div>
      ${c.mode !== 'face' ? `<div class="opt panel"><h3>特別ルール</h3>${opt('rule', c.rule || '', [['', 'なし'], ['diet', 'ダイエット回']])}</div>` : ''}
      <p class="note">${h ? '決まりを変えたら「この決まりで始める」。' : '部屋を作った人が決まりを変えて始めるのを待っています…'}</p></div>
      <div class="col">${h ? `<button class="b main" data-a="onLobbyGo" ${modeOf(c) === 'trio' && players < 3 ? 'disabled' : ''}>この決まりで始める</button>` : ''}<button class="b" data-a="onQuit">部屋を出る</button></div>`);
    document.querySelectorAll('canvas[data-sk]').forEach(cv => { const k = M.skins[+cv.dataset.sk]; if (!k) return; const sk = Skin.get(k.a, 'a'), d = () => Skin.draw(cv, sk); d(); if (sk.ready) sk.ready.then(d); });   // 31 スキンの交換：相手のスキンを見せる
  }
  /* ---------- 29 観戦 ---------- */
  const STAMPS = ['👏', '😂', '😱', '🔥', '💯', '🤔', '🎉', '😭'];
  function stamp(k, from, text) {
    if (k && !STAMPS.includes(k)) return; let L = document.getElementById('stp'); if (!L) { L = document.createElement('div'); L.id = 'stp'; document.body.append(L); }
    const e = document.createElement('div'); e.className = 'stp1'; e.style.top = (12 + Math.random() * 55) + '%'; const b = document.createElement('b'); b.textContent = k || ''; const t = document.createElement('span'); t.textContent = text ? `${from}：${text}` : from; e.append(b, t); L.append(e); setTimeout(() => e.remove(), 5200);
  }
  function watchScreen() {
    const ids = seat(), r = roles(M.round);
    show('onwatch', head('観戦中', `${M.round}回戦`) + `<div class="scroll"><div class="mid"><p id="wst" class="big">${r.s >= 0 ? who(r.s) + 'が出題' : 'CPUが出題'}</p><div class="rv" id="wrv"></div><p class="note rvh">ドラッグで回す・＋－で寄る</p><div class="ans" id="wsl"></div><p class="note" id="wrow"></p><div class="cap" id="cap" aria-live="polite"></div></div>
      ${M.cfg.mode === 'face' ? '<p class="note">対面は、2人の答えが見えないように棚は映しません。</p>' : ''}
      <div class="opt panel"><h3>どっちが勝つ？（予想）</h3><div class="seg">${ids.filter(i => i !== r.s || M.cfg.mode !== 'trio').map(i => `<button data-a="onPred" data-i="${i}" aria-pressed="${M.pred === i}">${who(i)}</button>`).join('')}</div></div>
      <div class="opt panel"><h3>スタンプ・チャット</h3><div class="stamps">${STAMPS.map(k => `<button data-a="onStp" data-k="${k}">${k}</button>`).join('')}</div><div class="wchat"><input id="wcIn" maxlength="30" placeholder="ひとこと（30文字）" autocomplete="off"><button class="b mini" data-a="onWch">送る</button></div></div>
      <div class="col"><button class="b" data-a="onWq">次の試合に参加する（勝ち抜き）</button><button class="b" data-a="onQuit">部屋を出る</button></div></div>`);
    M.w3 = false; if (M.cfg.mode !== 'face') { const n = LEVELS[M.cfg.lv].n; watchSt({ slots: Array(n).fill(null), v: Array(n).fill(0), kept: [], rows: 0 }); }   // まず空の棚を出す
  }
  function watchSt(d) {
    if (!$('#wsl')) return; const n = LEVELS[M.cfg.lv].n, arr = a => Array.isArray(a) && a.length === n; if (!arr(d.slots) || !d.slots.every(x => x === null || ok(x)) || !arr(d.v)) return;
    const kept = Array.isArray(d.kept) ? d.kept : []; $('#wsl').innerHTML = d.slots.map((x, i) => `<div class="${kept[i] ? 'hit' : ''}">${x ? svg(x, d.v[i]) : ''}</div>`).join('');
    $('#wrow').textContent = `${d.rows || 0}手目${d.two ? '・2段目' : ''}${d.fin ? '・隣の部屋' : ''}`;
    const el = $('#wrv'); if (el && window.View3D) { const first = !M.w3; if (first) { View3D.calm(); View3D.mount(el); M.w3 = true; }   // 観戦者も自由カメラで棚を見る
      View3D.sync({ shape: 'line', row: d.slots.map((id, i) => ({ id, v: d.v[i], off: !id })), boss: null, hold: 'gaiety', helper: null, skins: { a: Skin.get((M.skins[M.owner] || skinOf()).a, 'a'), q: Skin.get((M.skins[M.setter] || skinOf()).q, 'q') }, top: null, role: 'a', live: false, canPut: false, first, fresh: first }); if (first) View3D.result(false); }
  }
  function watchEnd(d) {
    if (M.over || d.r !== M.round) return; const by = [0, 1, 2, 3, 4, 5].includes(d.by) ? d.by : M.owner, w = d.win ? by : M.setter; M.wins[w] = (M.wins[w] || 0) + 1;
    M.over = { win: !!d.win, n: +d.n || 0, by, w, mine: false }; until = 0; watchEndView();
  }
  function watchEndView() {
    const o = M.over; if (!o) return; const hit = M.pred != null ? M.pred === o.w : null, inNext = M.seatNext && M.seatNext.includes(M.me);
    show('onres', `<div class="mid"><p class="big">${who(o.w)}の勝ち！</p>${hit == null ? '' : `<p class="${hit ? 'ok' : ''}">${hit ? '予想的中！' : '予想はずれ…'}</p>`}<div class="vs">${seat().map(i => `<div class="panel">${who(i)}<b>${M.wins[i] || 0}勝</b></div>`).join('')}</div></div>
      <div class="col">${inNext ? '<p class="note">次の試合に出られます！</p><button class="b main" data-a="onNext">次の試合に出る</button>' : '<p class="note">次の試合を待っています…</p><button class="b" data-a="onWq">次の試合に参加する（勝ち抜き）</button>'}<button class="b" data-a="onQuit">部屋を出る</button></div>`);
  }
  // 部屋を作った人：参加待ちの観戦者がいたら、負けた人（勝ち数が少ない人）と入れかえる
  function swapSeat(w) {
    if (!M.q || !M.q.length) return; M.q = M.q.filter(i => Net.ids.includes(i) && !seat().includes(i)); if (!M.q.length) return;
    const cur = seat().slice(), cand = cur.filter(i => i !== w).sort((a, b) => (M.wins[a] || 0) - (M.wins[b] || 0)); if (!cand.length) return;
    const lose = cand[0], k = cur.indexOf(lose), inn = M.q.shift(); cur[k] = inn; M.seatNext = cur; tx({ t: 'seat', seat: cur, r: M.round }); X.toast(`次は${who(inn)}が${who(lose)}と交代`);
  }
  // 31 スキンの交換：「もらう」を頼む→相手が「あげる／交換する／あげない」を選ぶ→もらえたら保存枠（12こ）に入れる
  function skReq(i) { i = +i; if (!M || !M.skins[i] || i === M.me) return; if (Date.now() - (M.skAt || 0) < 4000) return X.toast('返事を待っています'); M.skAt = Date.now(); tx({ t: 'skq' }, i); X.toast(`${who(i)}に頼みました`); }
  function skAsked(fr) {
    if (!M.skins[fr]) return; M.skFrom = fr;
    open(`<h2>${who(fr)}があなたのスキンをほしがっています</h2><p class="note">あげると、相手の保存枠にあなたのスキン（回答者の見た目）が入ります</p><div class="col"><button class="b main" data-a="onSkAns" data-k="swap">交換する（相手のももらう）</button><button class="b" data-a="onSkAns" data-k="give">あげる</button><button class="b warn" data-a="onSkAns" data-k="no">あげない</button></div>`);
  }
  function skAns(k) { close(); const fr = M && M.skFrom; if (fr == null) return; M.skFrom = null; tx({ t: 'ska', k }, fr); if (k === 'swap') keepSkin(fr); }
  function keepSkin(i) { const k = M.skins[i] && M.skins[i].a; if (!k) return; const S = X.S, j = JSON.stringify(k); if (S.mine.some(m => JSON.stringify(m) === j)) return X.toast('そのスキンはもう保存してあります'); if (S.mine.length >= 12) return X.toast('保存枠がいっぱいです（スキン画面で消してね）'); S.mine.push(k); X.save(); X.toast(`${who(i)}のスキンを保存しました`); }
  function toLobby() { if (!M || M.lobby) return; tx({ t: 'lobby', r: M.round }); lobby(); }
  function setCfg(k, v) {
    if (!M || !M.host || !M.lobby) return; const c = Object.assign({}, M.cfg);
    if (k === 'rule') c.rule = v === 'diet' ? 'diet' : ''; else if (k === 'mode') { c.mode = v === 'cpu' || v === 'trio' ? 'trio' : v; c.cpu = v === 'cpu'; } else if (k === 'lv') c.lv = v; else if (['ln', 'lp', 'lt'].includes(k)) { const o = Judge.lvOf(c.lv); o[k[1]] = +v; c.lv = Judge.lvKey(o.n, o.p, o.t); } else if (k === 'limit') c.limit = +v;
    const n = cfgOf(c); if (!n) return; M.cfg = n; tx({ t: 'cfg', cfg: n }); lobby();
  }
  function lobbyGo() { if (!M || !M.host || !M.lobby) return; const n = need(M.cfg); if (Net.ids.length + 1 < n) return; M.n = n; M.lobby = false; M.round++; tx({ t: 'lgo', cfg: M.cfg, round: M.round }); snd('go'); start(); }
  function roster(k) { if (!k || typeof k !== 'object') return; for (let id = 0; id < 3; id++) if (k[id]) M.skins[id] = skinOf(k[id]); }
  function hi(d, fr) {
    if (d.p !== PROTO) { Net.close(); return bad('ver'); }
    if (M.host) {   // 入ってきた人から
      M.skins[fr] = skinOf(d.skin); hiTo(fr); tx({ t: 'roster', skins: M.skins }); if (M.lobby) { tx({ t: 'cfg', cfg: M.cfg }, fr); tx({ t: 'lobby' }, fr); }
      if (!M.started) { room(Net.code); if (seat().every(i => i === 0 || Net.ids.includes(i))) { M.started = true; tx({ t: 'begin', skins: M.skins }); awake(); snd('go'); start(); } return; }
    } else {
      if (fr !== 0) return; const c = d.cfg || {};
      if (!M.cfg) { if (!cfgOf(c) || ![0, 1, 2, 3, 4, 5].includes(d.you)) return bad('ver'); M.me = d.you; M.cfg = cfgOf(c); M.n = need(M.cfg); }
      roster(d.skins); if (Array.isArray(d.seat) && d.seat.length === M.n && d.seat.every(i => Number.isInteger(i) && i >= 0 && i < 6)) M.seat = d.seat;
      if (!M.started && !M.rejoin && d.started && !seat().includes(M.me)) { M.started = true; M.round = +d.round || 1; M.wins = d.wins && typeof d.wins === 'object' ? d.wins : {}; start(); return; }   // 29 試合中に観戦者として入った
      if (!M.started && M.rejoin && d.started) { M.started = true; M.round = +d.round || 1; M.wins = d.wins && typeof d.wins === 'object' ? d.wins : {}; start(); if (M.role !== 'b' && !M.rjOk) { rjClear(); end(); open('<p>この役では途中から戻れませんでした。</p><button class="b" data-a="close">OK</button>'); X.title(); return; } }
      if (!M.started) return wait0();
      if (M.role === 'x') return watchScreen();   // 始まっている部屋に入った観戦者
    }
    // つなぎ直したとき：足りないものを送り合う
    if (!M.role) return;
    if (M.next.has(M.me)) tx({ t: 'next', r: M.round });
    if (M.role === 'q' && sentAns && !M.over) tx(sentAns, M.owner);
    if (isA()) { push(true); if (endMsg) tx(endMsg); } if (M.over) board();
  }
  // 入った人：みんなそろうのを待つ
  function wait0() { show('onroom', head('部屋') + `<div class="mid"><p>部屋番号</p><p class="num">${Net.code}</p><p class="big">入れた！</p><p class="note">${kind(M.cfg)}<br>${M.me >= M.n ? '観戦者として入りました。' : `あなたはプレイヤー${M.me + 1}。`}${M.n > 2 ? 'みんながそろうのを待っています…' : ''}</p></div>`); }

  /* ---------- 1回戦の始まり ---------- */
  function start() {
    stop(); close(); const r = roles(M.round); M.setter = r.s; M.ans = r.a; M.owner = r.a[0];
    if (M.seatNext) { M.seat = M.seatNext; M.seatNext = null; const r2 = roles(M.round); M.setter = r2.s; M.ans = r2.a; M.owner = r2.a[0]; }
    M.role = M.me === M.setter ? 'q' : M.me === M.owner ? 'a' : M.ans.includes(M.me) ? 'b' : 'x'; M.next = new Set(); M.over = null; Q = sentAns = endMsg = null; until = 0; X.genre(M.cfg.genre); X.setG(null); View3D.side(M.cfg.mode === 'trio' ? (M.role === 'a' ? -1 : M.role === 'b' ? 1 : 0) : 0);   // 回答者2人：棚の前に左右に並んで立つ
    X.setT({ lv: M.cfg.lv, on: true, round: M.round, moves: [0, 0], manual: false });
    clearInterval(clockId); clockId = setInterval(count, 500);
    if (M.role === 'x' || !seat().includes(M.me)) { M.role = 'x'; M.pred = null; return watchScreen(); }   // 29 観戦者
    if (M.cfg.mode === 'face') { M.role = 'd'; X.duelSet(M.cfg.lv, true); return; }   // 対面：2人とも出題者で回答者
    if (M.rejoin && M.role === 'a') { let o = null; try { o = JSON.parse(ss.get(RJ + '.g') || 'null'); } catch (_) { } if (o && o.r === M.round && o.c === Net.code && o.g && Array.isArray(o.g.slots)) { M.rjOk = true; M.rejoin = false; X.setG(o.g); X.game(); push(true); if (o.g.phase === 'wall') later(() => { const g = G(); if (g && g.phase === 'wall') { View3D.door.forEach(k => View3D.chip(k)); opened(); } }, 800); else if (o.g.fin) later(() => View3D.door.forEach(k => View3D.chip(k)), 800); return; } /* 壁の途中で戻ったら、壁は開けておく */ }   // 読み込み直した持ち主：保存した続きから
    if (M.role === 'q') X.setRound();
    else if (M.cfg.cpu && M.role === 'a') cpuBegin();
    else show('onwait', head('回答者', tally()) + `<div class="mid"><div class="pic">${svg('gaiety')}</div><p class="big">${M.cfg.cpu ? 'CPUが答えを<br>並べています' : `${who(M.setter)}が答えを<br>並べています`}</p><p>${M.ans.length > 1 ? `最初に聞くのは${who(M.ans[0])}` : 'ちょっと待ってね'}</p></div>`);
  }
  const tally = () => `${M.round}回戦<br>${M.wins[M.me] || 0}勝`;
  // 出題者：答えを決めた
  function ready(ans, av, last, ans2, av2) {
    sentAns = { t: 'ans', r: M.round, ans, av, last, ans2, av2 }; tx(sentAns, M.owner);
    Q = { ans, av, last, ans2, av2, top: null, who: M.owner, n: ans.length, ph: 'play', slots: ans.map(() => null), v: ans.map(() => 0), kept: [], semi: [], bad: [], fin: null, hold: 'gaiety', helper: 'subscribity', said: false, left: 0, rows: 0, asked: [] };
    X.setG(null); qScreen(true);
  }
  // 回答者：答えが届いた（画面には出さない）
  function begin(d) {
    const n = LEVELS[M.cfg.lv].n; if (G() && G().ans || M.over) return;
    const trio = M.cfg.mode === 'trio';
    if (!Array.isArray(d.ans) || d.ans.length !== n || !d.ans.every(ok) || (d.last != null && !ok(d.last))) return;
    const av = d.ans.map((_, i) => Number.isInteger(d.av && d.av[i]) ? Math.abs(d.av[i]) % VARIANTS : 0), g = X.newGame(3, M.cfg.lv, d.ans.slice(), av); g.rule = M.cfg.rule || undefined;
    if (ok(d.last)) g.last = d.last; if (Array.isArray(d.ans2) && d.ans2.length === n && d.ans2.every(x => x === null || ok(x)) && d.ans2.some(Boolean)) { g.ans2 = d.ans2.slice(); g.av2 = d.ans2.map((_, i) => Number.isInteger(d.av2 && d.av2[i]) ? Math.abs(d.av2[i]) % VARIANTS : 0); }
    setup(g);
  }
  // CPUが出題：持ち主の端末で答えを作る
  function cpuBegin() { const n = LEVELS[M.cfg.lv].n, g = X.newGame(3, M.cfg.lv, null); g.rule = M.cfg.rule || undefined; g.ans = X.makeAnswer(g.pool, n); g.ans2 = X.short(X.makeAnswer(g.pool, n)); g.av2 = g.av.slice(); g.cpu = true; if (!g.rule) X.hostify(g); const c = g.pool.filter(x => x !== 'hamster'); g.last = X.makeAnswer(c, 1)[0]; setup(g); }   // CPUも隣の部屋の1体を決める
  function setup(g) {
    g.judge = 'movie'; g.phase = 'play';
    if (M.cfg.mode === 'trio') { g.trio = { ids: M.ans.slice(), turn: 0 }; g.free = true; }   // 回答者2人：手数は無制限、助っ人はなし
    X.setG(g); X.opening(); X.game(); push();
  }

  /* ---------- 回答者の側 ---------- */
  function push(all) {
    const g = G(); if (M && M.role === 'b' && g && g.mirror && myTurn()) { tx(g.fin && document.querySelector('.stage.boss') ? { t: 'bs', r: M.round, fin: { cur: g.fin.cur } } : { t: 'bs', r: M.round, slots: g.slots, v: g.v }, M.owner); return; }
    if (!isA()) return;
    if (!M.host && g && Date.now() - (M.rjG || 0) > 800) { M.rjG = Date.now(); ss.set(RJ + '.g', JSON.stringify({ r: M.round, c: Net.code, g })); }   // 持ち主（回答者1人目）：読み込み直しても続きから戻れるように
    const f = g.fin && document.querySelector('.stage.boss') ? g.fin : null;
    const tr = g.trio ? { fb: g.fin ? { cand: g.fin.cand, out: g.fin.out, cur: g.fin.cur, v: g.fin.v, semi: !!g.fin.semi, hint: X.hint() } : null, trio: g.trio, by: g.lastBy, say: g.say, rowsA: g.rows.map(r => ({ g: r.g, v: r.v, m: r.r.marks, s: r.say || r.txt || '', d: !!r.done })), top: g.top ? g.top.ans : null, topv: g.top ? g.top.av : null, topn: g.top ? g.top.rows.length : 0 } : {};
    tx({ ...tr, t: 'st', r: M.round, ph: g.phase, slots: g.slots, v: g.v, kept: g.kept || [], semi: g.semi || [], bad: g.phase === 'ask' ? g.bad : [], asked: g.phase === 'ask' ? g.asked : [], hold: X.sel, helper: X.face(), said: !!g.said, rows: g.rows.length, left: until ? Math.max(0, until - Date.now()) : 0, fin: f ? { cur: f.cur, v: f.v, semi: !!f.semi, out: f.out.length, cand: f.cand } : null, door: View3D.door, two: !!g.top, all: !!all });
  }
  const timer = () => { until = M.cfg.limit && M.setter >= 0 ? Date.now() + M.cfg.limit * 1000 : 0; if (until && !Net.up) { M.pause = M.cfg.limit * 1000; until = 0; } };
  const sec = () => until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0;
  // ボタンの文字。オンラインの待ち時間はここで出す
  function btn(b) {
    const g = G(), s = until ? `（${sec()}）` : '';
    if (g.trio && (g.asking || g.phase === 'ask' || g.phase === 'set') && M.role === 'b') { b.disabled = true; b.textContent = '返事を待っています'; return true; }
    if (g.trio && !myTurn() && g.phase !== 'ask') { b.disabled = true; b.textContent = `${who(turnId())}の番`; return true; }
    if (g.phase === 'ask') { b.disabled = true; b.textContent = '返事を待っています' + s; return true; }
    if (g.phase === 'wall') { b.disabled = true; b.textContent = '壁が壊れるのを待とう' + s; return true; }
    if (g.phase === 'go') { b.disabled = false; b.textContent = 'となりの部屋へ'; return true; }
    return false;
  }
  // 聞いた：出題者の返事を待つ
  function ask(row) {
    const g = G(), fin = g.fin; g.phase = 'ask'; g.row = row; g.said = ''; g.broken = []; X.busy = true;
    if (fin) { g.bad = [0]; g.asked = [base(fin.cur)]; } else { const put = row.g.map((x, i) => i).filter(i => row.g[i] && !(g.kept && g.kept[i]) && !(g.semi && g.semi[i])); g.bad = put.filter(i => row.r.marks[i] !== 'hit' && row.r.marks[i] !== 'semi'); g.asked = [...new Set(put.map(i => base(row.g[i])))]; }
    snd('go'); tx({ t: 'snd', r: M.round, k: 'go' }); timer(); X.goBtn(); push();
  }
  function hitBy(i) {
    const g = G(); if (g.phase !== 'ask' || !g.bad.includes(i)) return;
    g.bad = g.bad.filter(x => x !== i); g.broken.push(i); View3D.crack(i); if (g.trio) tx({ t: 'crk', r: M.round, i }, g.trio.ids.find(x => x !== M.me)); if (g.fin) g.fin.cur = null; else g.slots[i] = null;
    const el = document.querySelector(`.slot[data-i="${i}"]`); if (el) { el.innerHTML = ''; el.classList.add('empty'); } X.v3(); push(); settle();
  }
  function saidBy(d) {
    const l = text(d.k, d.id); if (!l) return; const g = G(); if (g.done) return;
    mute = true; X.caption('q', l[0]); Voice.say(l[1]); mute = false; M.ans.filter(i => i !== M.me && i !== M.setter).forEach(i => tx({ t: 'vo', r: M.round, k: l[1], v: 0 }, i));   /* 出題者の返事の声を、もう1人の回答者にも（出題者には送り返さない） */ g.say = l[0]; if (g.phase === 'ask') { g.said = l[0]; push(); settle(); }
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
      g.phase = 'play'; until = 0; X.busy = false; Voice.stop(); tx({ t: 'gone', r: M.round, a: gone }, M.setter);
      let l = null; try { const h = f ? { k: g.asked[0] === 'hamster' ? 'eat' : 'not', id: g.asked[0] } : (x => ({ k: x.key, id: x.id || x.n }))(reply(g.ans, r.g, g.ans.map((_, i) => !!((g.kept || [])[i] || (g.semi || [])[i])))); l = text(h.k, h.id); } catch (_) { }   // 時間切れでも、正しい返事を言う（外れ扱いにはしない）
      if (l) { X.caption('q', '時間切れ！<br>' + l[0]); Voice.say(l[1]); r.say = l[0]; }
      if (f) X.bossMiss(g.asked[0], l ? l[0] : '', gone.length > 0); else { g.rows.push(r); X.answer(r); } push();
    } else if (g.phase === 'wall' && !g.walling) { g.walling = true; until = 0; tx({ t: 'wall', r: M.round }); View3D.wall(opened); X.goBtn(); push(); }
  }
  // 並びを全部当てた：出題者が壁をこわすのを待つ
  function wall() { const g = G(); g.phase = 'wall'; g.walling = false; X.busy = true; timer(); View3D.lookDoor(); document.querySelectorAll('.comp button').forEach(b => { b.disabled = true; }); X.goBtn(); push(); if (M.setter < 0) later(() => { if (G() === g && g.phase === 'wall') auto(); }, 1200); }   // CPUの出題者は自分で壁をこわす
  function doorBy(k) { const g = G(); if (g.phase !== 'wall' || g.walling) return; View3D.chip(k); if (g.trio) tx({ t: 'chp', r: M.round, k }, rival()); push(); if (View3D.open) opened(); }
  function opened() { const g = G(); if (!isA() || g.phase !== 'wall') return; g.phase = 'go'; until = 0; X.busy = false; X.goBtn(); push(); }
  function entered() { const g = G(); if (!g || g.mode !== 3) return; if (g.trio && rival() >= 0) tx({ t: 'ent', r: M.round }, rival() === M.owner || M.role === 'b' ? M.owner : rival()); if (g.mirror) return; g.phase = 'play'; X.goBtn(); push(); }
  function result() {   // 持ち主の端末で決着
    if (!isA()) return;   // 2人目の回答者の端末では決着させない（持ち主の知らせを待つ）
    const g = G(), by = g.trio ? g.lastBy : M.owner; endMsg = { t: 'end', r: M.round, win: !!g.win, n: X.moves(), by }; tx(endMsg); over(g.win, X.moves(), by);
  }
  // もう1人の回答者が並べたもの
  function slotsBy(d) {
    const g = G(), n = g.slots.length;
    if (d.fin && g.fin && !g.done) { if (!ok(d.fin.cur) || !g.fin.cand.includes(base(d.fin.cur))) return; g.fin.cur = d.fin.cur; if (g.phase === 'go') { g.phase = 'play'; } push(); return; }   // 隣の部屋の1体
    if (g.phase !== 'play' || !Array.isArray(d.slots) || d.slots.length !== n || !d.slots.every(x => x === null || ok(x))) return;
    if (d.slots.some((x, i) => g.semi && g.semi[i] && g.slots[i] && x === X.other(g.slots[i]))) { const i = d.slots.findIndex((x, i) => g.semi && g.semi[i] && g.slots[i] && x === X.other(g.slots[i])); X.fixAt(i); return; }   // もう1人が登録した（切りかえた）
    d.slots.forEach((x, i) => { if (g.kept && g.kept[i] || g.semi && g.semi[i]) return; g.slots[i] = x; g.v[i] = Number.isInteger(d.v && d.v[i]) ? Math.abs(d.v[i]) % VARIANTS : 0; });
    X.paint(); push();
  }
  // もう1人の回答者：持ち主の写しを、自分の画面のゲームにする
  function mirror(d) {
    const n = LEVELS[M.cfg.lv].n, id0 = x => x === null || ok(x), arr = a => Array.isArray(a) && a.length === n;
    if (!arr(d.slots) || !d.slots.every(id0) || !arr(d.v) || !Array.isArray(d.rowsA) || !d.trio || !Array.isArray(d.trio.ids) || M.over) return;
    let g = G(); const first = !(g && g.mirror === M.round);
    if (first) { g = X.newGame(3, M.cfg.lv, Array(n).fill('gaiety')); Object.assign(g, { mirror: M.round, judge: 'movie', free: true, rule: M.cfg.rule || undefined }); X.setG(g); }
    const rows = d.rowsA.filter(r => r && arr(r.g) && r.g.every(id0) && arr(r.m)).map(r => ({ g: r.g, v: arr(r.v) ? r.v : Array(n).fill(0), r: { marks: r.m, hit: r.m.filter(m => m === 'hit').length }, say: typeof r.s === 'string' ? r.s.slice(0, 80) : '', done: !!r.d }));
    const two = !!d.top && !g.top, grew = rows.length !== g.rows.length || two, was = myTurn();
    if ((d.ph === 'go' || d.fin || d.fb) && !View3D.open) View3D.door.forEach(k => View3D.chip(k));   // 壁のかけらの知らせを取りこぼしても、持ち主が開いたなら開ける
    g.trio = { ids: d.trio.ids.filter(x => [0, 1, 2].includes(x)).slice(0, 2), turn: d.trio.turn ? 1 : 0 }; g.phase = ['play', 'ask', 'set'].includes(d.ph) ? d.ph : 'play'; g.lastBy = d.by; if (g.trio.ids[g.trio.turn] !== M.me) g.asking = false;   // 番が移ったら「返事を待っています」を解く
    g.kept = arr(d.kept) ? d.kept.map(Boolean) : []; g.semi = arr(d.semi) ? d.semi.map(Boolean) : []; g.rows = rows; g.say = typeof d.say === 'string' ? d.say.slice(0, 80) : '';
    if (d.top && arr(d.top) && d.top.every(ok)) g.top = { ans: d.top, av: arr(d.topv) ? d.topv : Array(n).fill(0), rows: Array(+d.topn || 0).fill(0) };
    if (first || grew || !was) { g.slots = d.slots.slice(); g.v = d.v.slice(); g.asking = false; } else d.slots.forEach((x, i) => { if (g.kept[i] || g.semi[i]) { g.slots[i] = x; g.v[i] = d.v[i]; } });
    g.ans = g.slots.map((x, i) => (g.kept[i] || g.semi[i]) && x ? x : 'gaiety');
    if (d.fb && Array.isArray(d.fb.cand) && d.fb.cand.every(ok) && Array.isArray(d.fb.out)) {   // 隣の部屋：持ち主の端末で判定する。ここは見た目だけ
      const fb = d.fb, had = !!g.fin, n0 = had ? g.fin.out.length : -1, s0 = had && g.fin.semi;
      if (!had) g.fin = { id: fb.cand[0], cand: fb.cand.slice(0, 6), out: [], cur: null, v: 0 };
      const f = g.fin; f.out = fb.out.filter(ok); f.semi = !!fb.semi; f.v = Number.isInteger(fb.v) ? Math.abs(fb.v) % VARIANTS : 0; f.hint = typeof fb.hint === 'string' ? fb.hint.slice(0, 80) : '';
      if (!was || f.semi || f.out.length !== n0) f.cur = ok(fb.cur) ? fb.cur : null;
      if (!had) { X.goBtn(); return; }
      if (d.ph === 'play' || f.out.length !== n0 || f.semi !== s0) g.asking = false;
      return X.bossRe();
    }
    if (two) X.rebuild(); if (first || grew) X.game(grew && !two); else X.paint();
  }
  // もう1人の回答者が「聞く」
  function bSend(g) { const fb = g.fin && document.querySelector('.stage.boss'); tx(fb ? { t: 'bs', r: M.round, fin: { cur: g.fin.cur } } : { t: 'bs', r: M.round, slots: g.slots, v: g.v }, M.owner); tx({ t: 'bt', r: M.round }, M.owner); }
  function bTry() { const g = G(), fb = g.fin && document.querySelector('.stage.boss'); if (!myTurn() || (fb ? !g.fin.cur : !g.slots.some((x, i) => x && !(g.kept[i] || g.semi[i])))) return; g.asking = true; M.askAt = Date.now(); snd('go'); bSend(g); X.goBtn(); }

  /* ---------- 出題者の側 ---------- */
  const N = { z1: '本当にそれでいいの？', z2: '全然ちがうよ', z3: 'まだわからないの？', z4: '残念でした！', z5: '簡単すぎたかな？', z6: 'もうあきらめる？', z7: 'それはないでしょ', z8: 'ヒントはあげないよ', r1: 'おっ！', r2: 'いいね！', r3: 'えっ！？', r4: 'するどい！', r5: 'やばい！', r6: 'あはは！', r7: 'がんばれ！', r8: 'ちょっと待って' };
  const EXTRA = { iya: 'いや', dan2: '2段目だよ', ok: '正解だよ！', but: 'でも、勝ちじゃないんだよ', more: 'もっとあるからな', come: 'こっちに来てみな！' };
  // セリフの名前 → [字幕, 声の名前]。決まったものだけを使うので、相手から変な文字は届かない
  function text(k, id) {
    if (typeof k !== 'string') return null; const has = o => Object.prototype.hasOwnProperty.call(o, k);
    if (k === 'not' || k === 'there') return ok(id) ? [talk({ key: k }, BY[base(id)].name), `q.${k}.${base(id)}`] : null;
    if (k === 'cnt') return Number.isInteger(id) && id > 1 && id < 9 ? [`${id}個正解！`, 'q.cnt.' + id] : null;
    if (k === 'right' || k === 'eat' || k === 'thatok' || k === 'chigau') return [talk({ key: k }), 'q.' + k];
    return has(N) ? [N[k], 'q.' + k] : has(EXTRA) ? [EXTRA[k], 'q.' + k] : has(LINES) ? [LINES[k], 'q.' + k] : null;
  }
  const TAB = [['r', '返事'], ['z', 'あおり'], ['e', 'リアクション']];
  // 今の状況で、うそのない返事
  function honest() {
    if (Q.ph === 'wall') return { k: 'but' }; if (Q.ph !== 'ask') return null;
    if (Q.fin) return { k: Q.asked[0] === 'hamster' ? 'eat' : 'not', id: Q.asked[0] };
    const r = reply(Q.ans, Q.ask, Q.ans.map((_, i) => !!(Q.kept[i] || Q.semi[i]))); return { k: r.key, id: r.id || r.n };
  }
  function lines() {
    const h = honest(), a = []; const add = (k, id) => { if (!a.some(x => x.k === k && x.id === id)) a.push({ k, id }); };
    if (tabL === 'r') { if (h) add(h.k, h.id); Q.asked.slice(0, 3).forEach(id => { add('not', id); add('there', id); }); ['zero', 'one', 'some', 'almost', 'chigau', 'right', 'semi', 'all', 'ok', 'eat', 'but', 'more', 'come', 'iya', 'dan2'].forEach(k => add(k)); } else Object.keys(N).filter(k => k[0] === (tabL === 'z' ? 'z' : 'r')).forEach(k => add(k));
    return a.filter(x => text(x.k, x.id)).map(x => `<button class="b ${h && h.k === x.k && h.id === x.id ? 'main' : ''}" data-a="onSay" data-k="${x.k}" ${x.id ? `data-id="${x.id}"` : ''}>${text(x.k, x.id)[0]}</button>`).join('');
  }
  const slotQ = i => `<button class="slot" data-a="onHit" data-i="${i}" aria-label="${i + 1}マス目"></button>`;
  function qScreen(fresh) {
    const n = Q.fin ? 1 : Q.n;
    show('qgame', head('出題者', `<button class="log" data-a="onAns">答え</button><span id="qn"></span>`) + `<div class="stage fp q ${Q.fin ? 'boss' : ''}" id="stage" style="--n:${n}"><span class="tag">相手</span>${Array.from({ length: n }, (_, i) => slotQ(i)).join('')}<button class="goto" data-a="onWall" hidden></button><div class="stick" aria-hidden="true"><i></i></div><button class="round jump1" aria-label="ジャンプ">ジャンプ</button><div class="cross"></div><div class="cap" id="cap" aria-live="polite"></div></div>
      <div class="comp qp"><p class="now1" id="qs" role="status"></p><div class="act"><button class="b" data-a="onAuto">おまかせ</button><button class="b main" data-a="onHit" id="qb"></button></div><div class="seg">${TAB.map(([k, t]) => `<button data-a="onTab" data-k="${k}" aria-pressed="${k === tabL}">${t}</button>`).join('')}</div><div class="say1" id="sy"></div></div>`, 'game mv');
    View3D.calm(); View3D.mount($('#stage')); q3(true, fresh); panel(true);
  }
  function q3(first, fresh) {
    const f = Q.fin, mark = i => ({ bad: Q.bad.includes(i), good: Q.ph === 'ask' && !!Q.slots[i] && !Q.bad.includes(i) });
    const tc = id => M.ans.indexOf(id) === 1 ? '#1d9e57' : '#2563eb', ot = M.ans.find(x => x !== Q.who);
    View3D.sync({ tags: { r: [who(Q.who), tc(Q.who)], v: Q.trio && ot != null ? [who(ot), tc(ot)] : null }, qans: (Q.top ? [[Q.top.ans, Q.top.av], [Q.ans, Q.av]] : Q.ans2 ? [[Q.ans, Q.av], [Q.ans2, Q.av2]] : [[Q.ans, Q.av]]).map(([r, v]) => r.map((id, i) => id ? { id, v: v && v[i] || 0 } : null)), qlast: Q.last ? { id: Q.last, v: Q.fin ? Q.fin.v : 0 } : null, top: Q.top ? Q.top.ans.map((id, i) => ({ id, v: Q.top.av[i] })) : null, role: 'q', live: true, row: Q.slots.map((id, i) => ({ id, v: Q.v[i], semi: !!Q.semi[i], off: !id && !!Q.kept[i], ...(f ? {} : mark(i)) })), boss: f ? { id: f.cur, v: f.v, semi: f.semi, bad: Q.bad.includes(0) } : null, hold: Q.hold, helper: Q.trio ? null : Q.helper, skins: { a: Skin.get((M.skins[Q.who] || skinOf()).a, 'a'), q: Skin.get(S().skin.q, 'q') }, canPut: false, wall: Q.ph === 'wall' && !Q.walling, first, fresh });
  }
  function panel(all) {
    if (!Q || !$('#qs')) return; const n = Q.bad.length, s = until ? `（${sec()}）` : '', b = $('#qb'), a = $('[data-a=onAuto]');
    $('#qs').textContent = Q.ph === 'ask' ? (n ? `ちがうのを壊そう！あと${n}個${s}` : Q.said ? '返事した！' : `セリフをえらんで返事しよう${s}`) : Q.ph === 'wall' ? `隣の部屋の壁を壊そう！${s}` : Q.ph === 'go' ? `${who(Q.who)}が隣の部屋へ向かっています` : Q.ph === 'set' ? '返事した！' : Q.fin ? `${who(Q.who)}が最後の1体を考えています` : `${who(Q.who)}が考えています`;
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
    if (d.trio && Array.isArray(d.trio.ids)) { Q.trio = true; const w = d.trio.ids[d.trio.turn ? 1 : 0]; if ([0, 1, 2].includes(w) && w !== Q.who) { Q.who = w; q3(false); const lp = M.lp || {}, o = M.ans.find(x => x !== w); if (lp[w]) View3D.remote(lp[w]); if (o != null && lp[o]) View3D.rival(lp[o], X.dietSkin() || Skin.get((M.skins[o] || skinOf()).a, 'a')); } }
    if (Q.ph === 'ask' && was !== 'ask') Q.ask = d.slots.slice(); if (Q.ph !== 'wall') Q.walling = false;
    until = d.left > 0 && (Q.ph === 'ask' || Q.ph === 'wall') ? Date.now() + Math.min(d.left, 6e4) : 0;
    if (d.all && Array.isArray(d.door)) View3D.door.filter(k => !d.door.includes(k)).forEach(k => View3D.chip(k));
    if (boss) { qScreen(false); return; } q3(false); panel(key !== Q.ph + Q.asked + Q.bad.length || was !== Q.ph);
  }
  // 殴る
  function hit(d) {
    if (!Q || M.over) return;
    if (Q.ph === 'wall') return hitWall();
    if (Q.ph !== 'ask' || !Q.bad.length) return; let i = d && d.i != null ? +d.i : View3D.aim; if (!Q.bad.includes(i)) { if (d && d.i != null) { const c = $('#cap'); if (c) { c.innerHTML = '<span class="h">それは正解だから壊せない</span>'; X.capOff(); } return; } i = Q.bad[0]; }
    View3D.strike(i, () => { if (!Q || !Q.bad.includes(i) || !tx({ t: 'brk', r: M.round, i }, M.owner)) return; View3D.crack(i); Q.bad = Q.bad.filter(x => x !== i); if (Q.fin) Q.fin.cur = null; else Q.slots[i] = null; q3(false); panel(); });
  }
  function hitWall() { if (Q && Q.ph === 'wall' && !Q.walling) View3D.strikeDoor(k => { if (tx({ t: 'door', r: M.round, k }, M.owner)) View3D.chip(k); q3(false); }); }
  function say(d) {
    const l = Q && !M.over && text(d.k, d.id); if (!l || Date.now() - lastSay < 350) return; if (!tx({ t: 'say', r: M.round, k: d.k, id: d.id }, M.owner)) return;
    lastSay = Date.now(); const c = $('#cap'); if (c) { c.innerHTML = `<span class="q">${l[0]}</span>`; X.capOff(); } Voice.say(l[1]); if (Q.ph === 'ask') { Q.said = true; panel(); }
  }
  function finishQ(d) { if (M.role === 'x') return watchEnd(d); if ((!Q && M.role !== 'b') || M.over) return; over(!!d.win, Math.max(0, Math.min(999, +d.n || 0)), [0, 1, 2].includes(d.by) ? d.by : M.owner); }

  /* ---------- 結果と交代 ---------- */
  // by：当てた人（1対1で当てられなかったら出題者の勝ち）
  function over(win, n, by) {
    rjClear();   // 決着したら「試合に戻る」は出さない（戻っても続きがないので）
    const w = win ? by : M.setter, g = G(), a = M.role === 'a', mine = w === M.me; M.wins[w] = (M.wins[w] || 0) + 1;
    const rows = a ? (g.top ? [[g.top.ans, g.top.av], [g.ans, g.av]] : [[g.ans, g.av]]) : Q ? (Q.top ? [[Q.top.ans, Q.top.av], [Q.ans, Q.av]] : [[Q.ans, Q.av]]) : g && g.top ? [[g.top.ans, g.top.av], [g.slots, g.v]] : [[g ? g.slots : [], g ? g.v : []]];
    M.over = { win, n, by, w, mine, rows, last: a ? g.last : Q ? Q.last : null, v: g && g.fin ? g.fin.v : 0, fresh: g && g.fresh ? g.fresh.length : 0 }; until = 0; stop(); board(); if (mine) X.confetti();
    if (M.host) swapSeat(w);
  }
  function board() {
    const o = M.over, ids = seat(), top = Math.max(...ids.map(i => M.wins[i] || 0)), nx = roles(M.round + 1), trio = M.cfg.mode === 'trio';
    const line1 = trio ? `${who(o.by)}が${o.n}手目で最後のマスを当てた` : `${who(M.owner)}が${o.win ? `${o.n}手で全部当てた` : '当てられなかった'}`, mine = M.next.has(M.me), left = M.n - M.next.size;
    show('onres', `<div class="mid"><p class="big">${o.mine ? 'あなたの勝ち！' : `${who(o.w)}の勝ち！`}</p><p>${line1}</p><div class="vs">${ids.map(i => `<div class="panel ${(M.wins[i] || 0) === top && top ? 'w' : ''}">${who(i)}<b>${M.wins[i] || 0}勝</b></div>`).join('')}</div>
      <div><p>答え</p>${o.rows.map(([r, v], k) => `${o.rows.length > 1 ? `<p class="note">${k + 1}段目</p>` : ''}<div class="ans">${r.map((x, i) => `<div>${x ? svg(x, v[i]) : ''}</div>`).join('')}</div>`).join('')}</div>${o.last ? `<div><p>最後の1体</p><div class="last">${svg(o.last, o.v)}</div><p class="note">${BY[o.last].name}</p></div>` : ''}${o.fresh ? `<p class="note">図鑑に${o.fresh}体ふえた</p>` : ''}</div>
      <div class="col"><p class="note" role="status">${mine ? `あと${left}人が押すのを待っています…` : M.next.size ? 'ほかの人は続ける気まんまん！' : nx.s < 0 ? `次は${who(nx.a[0])}から聞く` : `次は${who(nx.s)}が出題`}</p><button class="b main" data-a="onNext" ${mine ? 'disabled' : ''}>${trio && M.cfg.cpu ? '続ける' : '交代して続ける'}</button><button class="b" data-a="onLobby">待機場所へ（決まりを変える）</button><button class="b" data-a="onQuit">やめる</button></div>`);
  }
  function next() { if (!M || !M.over || M.next.has(M.me)) return; M.next.add(M.me); tx({ t: 'next', r: M.round }); go2(); }
  function go2() { if (!M.over) return; if ((M.seatNext || seat()).every(i => M.next.has(i))) { M.round++; start(); } else if (M.role === 'd') { const p = $('#dnote'); if (p) p.textContent = M.next.has(M.me) ? '相手を待っています…' : '相手はもう一回やる気まんまん！'; } else board(); }

  function count() {
    if (M && !M.host && M.started && !M.over && M.role && Date.now() - (M.rjT || 0) > 4000) { M.rjT = Date.now(); rjSave(); }
    if (!M || !until) return;
    if (M.role === 'a') { if (!isA()) return; if (Date.now() >= until) { until = 0; return auto(); } const b = $('[data-a=go]'); if (b) btn(b); } else panel();
  }
  View3D.poseOn = () => rival() >= 0;
  View3D.onPose = p => { if (M && M.role && !M.over) tx({ t: 'pos', p }); };
  Voice.onSay = (k, v) => { if (mute || !M || M.over) return; if (isA()) { if (!/^[ab]\.(t|em)\./.test(k)) tx({ t: 'vo', r: M.round, k, v: v || 0 }); }   /* あおり・「ヒントちょうだい」は 'tau' で届くので、声は送らない（二重に聞こえていた） */ else if ((M.role === 'b' || M.role === 'd') && CHANT.test(k)) tx({ t: 'vo2', r: M.round, k, v: v || 0 }); };   // もう1人の回答者・対面の相手が置くときの名前も、ほかの人に聞こえるように
  const CHANT = /^[ab]\.([a-z0-9]+\.(c|f|o|of|z|zd|0|1|2)|r\.[a-z]+|zenbu|dokkan|sub|unsub)$/;
  // 出題者（人）：回答者に「ヒントちょうだい」と頼まれた。答えから選んで教えるか、教えない
  function hintAskQ(fr) {
    const ans = Q.fin ? [Q.last] : Q.ans, hs = X.hintsFor(ans, Q.fin ? null : Q.ans.map((_, i) => !!((Q.kept || [])[i] || (Q.semi || [])[i]))); if (!hs.length) return; Q.hs = hs;
    open(`<h2>${who(fr)}がヒントをほしがっています</h2><p class="note">あなたの答えのヒント。教えるかどうか選んでね</p><div class="col">${hs.map((h, i) => `<button class="b" data-a="onHintQ" data-k="${i}">${h.t}</button>`).join('')}<button class="b warn" data-a="onHintQ" data-k="no">教えない</button></div>`);
  }
  function hintQ(d) {
    close(); if (!Q || M.over) return; const h = d.k === 'no' ? null : Q.hs && Q.hs[+d.k]; const c = $('#cap'), t = h ? h.t : '教えないよ';
    tx(h ? { t: 'qh', r: M.round, id: h.id, n: h.n } : { t: 'qh', r: M.round, no: 1 });
    if (c) { c.innerHTML = ''; const sp = document.createElement('span'); sp.className = 'q'; sp.textContent = 'あなた「' + t + '」'; c.append(sp); X.capOff(); } if (h && h.n >= 0) Voice.say(`q.hint.${h.id}.${h.n}`);
  }

  return {
    rejoinInfo: () => rjInfo(), rejoin: () => rejoin(), forget: () => rjClear(),
    menu, join, make, end, ask, wall, btn, push, entered, result, ready, hit, bTry, myTurn, LIM,
    get rival() { return rival() >= 0; },
    duelSend(o) { if (M && M.role === 'd') tx({ ...o, r: M.round }); },
    duelFirst: () => !!M && (M.me + M.round) % 2 === 1,   // 先に聞く人は回ごとに交代（1回目はホストから）
    duelEnd(win) { if (!M) return; M.over = { win }; if (win) M.wins[M.me] = (M.wins[M.me] || 0) + 1; else { const o = M.me ? 0 : 1; M.wins[o] = (M.wins[o] || 0) + 1; } },
    duelScore: () => M ? `あなた ${M.wins[M.me] || 0}勝 / 相手 ${M.wins[M.me ? 0 : 1] || 0}勝` : '',
    oppSkin: () => Skin.get((M && M.skins[M.me ? 0 : 1] || skinOf()).a, 'a'), get face() { return !!(M && M.cfg && M.cfg.face); },
    emote(k) { if (M && !M.over) tx({ t: 'emo', r: M.round, k }); },
    cpuOwner: () => !!(M && M.cfg && M.cfg.cpu && isA()),
    taunt(k) { if (M && !M.over) tx({ t: 'tau', r: M.round, k }); },
    // 殴る：近くて前にいたら、相手を飛ばす（体力はないので死なない）
    punch(d) { const g = G(); if (rival() < 0 || !g || g.done || View3D.flat || !d) return; snd('tap'); tx({ t: 'pun', r: M.round, d }, rival()); if (M.setter >= 0) tx({ t: 'pun', r: M.round, d }, M.setter); },
    // ハンマー：今の番の回答者だけ、1回の番に2回まで。もう1人をぺちゃんこにする
    away() { return M && M.away || []; },
    hamLeft() { const g = G(); if (rival() < 0 || !g || !g.trio || g.trio.ids[g.trio.turn] !== M.me) return 0;   // ハンマーは今の番の回答者だけ（パンチはいつでも）
      const k = hamKey(g); return hamUse.k === k ? 2 - hamUse.n : 2; },
    hammer() { const g = G(); if (!this.hamLeft() || g.done || View3D.flat) return false; const k = hamKey(g); if (hamUse.k !== k) hamUse = { k, n: 0 }; if (!View3D.hammer(HAM)) return false; hamUse.n++; snd('brk'); tx({ t: 'ham', r: M.round }, rival()); if (M.setter >= 0) tx({ t: 'ham', r: M.round }, M.setter); X.caption('a', '黙れ！'); return true; },
    get me() { return M ? M.me : 0; }, setterName: () => M ? who(M.setter) : '相手', get live() { return !!M && M.setter >= 0; }, turnName: () => who(turnId()), winName: () => who(G() ? G().lastBy : 0), iWon: () => { const g = G(); return !g || !g.trio || g.lastBy === M.me; },
    get on() { return !!M; }, get playing() { return !!(M && M.role); }, get M() { return M; }, get Q() { return Q; },
    skins: () => ({ a: Skin.get(S().skin.a, 'a'), q: Skin.get(M.setter >= 0 ? (M.skins[M.setter] || skinOf()).q : S().skin.q, 'q') }),
    cap(w, t) { if (!mute && isA() && !M.over) tx({ t: 'cap', r: M.round, w, x: t }); },
    snd(k) { if (isA()) tx({ t: 'snd', r: M.round, k, by: G().lastBy }); },
    A: {
      on: () => menu(), onNew: () => X.levels('on'), onMake: d => make(d.lv), onJoin: () => join(), onGo() { close(); join(); }, onShare: share, onNext: next, onLobby: toLobby, onLobbyGo: lobbyGo, onCfg: d => setCfg(d.k, d.v), onSay: say, onHintQ: hintQ, onPred: d => { M.pred = +d.i; document.querySelectorAll('[data-a=onPred]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.i === M.pred))); }, onStp: d => { if (Date.now() - (M.stpAt || 0) < 700) return; M.stpAt = Date.now(); tx({ t: 'stp', k: d.k }); stamp(d.k, 'あなた'); }, onWch: () => { const i = $('#wcIn'), x = i && i.value.trim().slice(0, 30); if (!x) return; i.value = ''; tx({ t: 'wch', x }); stamp(null, 'あなた', x); }, onWq: () => { if (!M || seat().includes(M.me)) return; tx({ t: 'wq' }, 0); X.toast('次の試合に参加したいと伝えました'); }, onSkReq: d => skReq(d.i), onSkAns: d => skAns(d.k), onHit: hit, onWall: hitWall,
      onRejoin() { rejoin(); },
      onQuit() { open('<p>オンライン対戦をやめますか？</p><div class="two"><button class="b" data-a="close">もどる</button><button class="b warn" data-a="quit">やめる</button></div>'); },
      onAuto() { if (Q && !M.over && tx({ t: 'auto', r: M.round }, M.owner) && Q.ph === 'wall') Q.walling = true; },
      onTab(d) { tabL = d.k; document.querySelectorAll('[data-a=onTab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === tabL)); $('#sy').innerHTML = lines(); $('#sy').scrollTop = 0; },
      onAns() { const a = (x, v) => `<div>${svg(x, v)}</div>`; const rows = Q.top ? [[Q.top.ans, Q.top.av], [Q.ans, Q.av]] : Q.ans2 ? [[Q.ans, Q.av], [Q.ans2, Q.av2]] : [[Q.ans, Q.av]]; open(`<h2>答え</h2>${rows.map(([r, v], k) => `${rows.length > 1 ? `<p class="note">${k + 1}段目${Q.top ? (k ? '（いまここ）' : '') : k ? '' : '（いまここ）'}</p>` : ''}<div class="ans">${r.map((x, i) => a(x, v[i])).join('')}</div><p class="note">${r.map(x => `<span class="nb">${BY[x].name}</span>`).join('・')}</p>`).join('')}${Q.last ? `<p>最後の1体</p><div class="last">${svg(Q.last)}</div><p class="note">${BY[Q.last].name}</p>` : ''}<p class="note">出題者からは、左右が逆に見えます。</p><button class="b" data-a="close">とじる</button>`); },
      limit(d) { S().limit = +d.k; X.save(); X.levels('on'); }, onmode(d) { S().onmode = ['trio', 'face'].includes(d.k) ? d.k : 'duel'; X.save(); X.levels('on'); }, onrule(d) { S().onrule = d.k === 'diet' ? 'diet' : ''; X.save(); X.levels('on'); }, oncpu(d) { S().oncpu = d.k === '1'; X.save(); X.levels('on'); }, onface(d) { S().onface = d.k === '1'; X.save(); X.levels('on'); }
    }
  };
};
