(() => {
  'use strict';
  const VERSION = '3.0.0', KEY = 'geitygeity.v1';
  const { CHARS, BY, CATS, VARIANTS, sprite, svg, JOKES } = Chars;
  const R = id => id === 'subscribity' ? 'subscribed' : id;   // 答えのサブスクライビティは登録ずみ（白）だけ。置くと未登録なので、登録するまでが仕掛け
  const { lvKey, lvOf, LVOPT, base, other, isPair, genrePool, foodHint, LEVELS, LINES, judge, reply, talk, line, lineKey, pool, makeAnswer, hint: makeHint, versus } = Judge;
  const IDS = CHARS.map(c => c.id), STAR = 'gaiety';
  const JN = { movie: '動画', easy: 'やさしい', normal: 'ふつう' };
  const JD = { easy: 'マスごとに色で教える。緑✓＝正解、黄↔＝別のマスにいる、灰×＝いない。', normal: '●＝位置も正解の数、○＝いるけど位置ちがいの数。どのマスかは教えない。', movie: '好きなマスに置いて聞くと、出題者がセリフで返す。正解は残り、ちがうのは消える。' };
  const MARK = { hit: ['✓', '正解'], near: ['↔', '別のマスにいる'], miss: ['×', 'いない'], semi: ['△', '惜しい。登録やライクが逆'] };
  const $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
  const rand = n => Math.floor(Math.random() * n), pick = a => a[rand(a.length)];
  const SHELF = '<svg class="ch" viewBox="0 0 48 48" aria-hidden="true"><path d="M3 5h42v40H3z" fill="#9a9fa8" stroke="#141428" stroke-width="3"/><path d="M5 7h38v5H5z" fill="#c4c8cf"/><path d="M5 38h38v5H5zM9 15h8v4H9zM31 31h8v4h-8z" fill="#777c86"/><path d="M14 20h5v8h-5zM29 20h5v8h-5zM15 32h18v3H15z" fill="#141428"/></svg>';

  /* ---------- 保存 ---------- */
  const fresh = () => ({ menuBgm: 'idk', m2: 1, judge: 'movie', sound: true, voice: true, bgm: true, skin: { a: { kind: 'set', n: 0 }, q: { kind: 'set', n: 1 } }, manual: false, mine: [], limit: 60, onmode: 'duel', oncpu: false, genre: [], dex: {}, stat: {}, game: null });
  function load() {
    const d = fresh();
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') Object.assign(d, s); } catch (_) { }
    if (!JN[d.judge]) d.judge = 'movie'; if (![0, 30, 60].includes(d.limit)) d.limit = 60; if (!['trio', 'face'].includes(d.onmode)) d.onmode = 'duel'; d.oncpu = !!d.oncpu; d.mine = Array.isArray(d.mine) ? d.mine.filter(x => Skin.valid(x)).slice(0, 12) : [];
    if (!['own', 'idk'].includes(d.menuBgm) || !d.m2) { d.menuBgm = 'idk'; d.m2 = 1; }   /* 初期は「I Don't Know」 */ if (!['', 'diet', 'opp'].includes(d.rule)) d.rule = ''; if (!['', 'line', 'stairs', 'tower', 'stack'].includes(d.shape)) d.shape = ''; if (![1, 2, 3, 4, 5].includes(d.bgmVol)) d.bgmVol = 3;
    { const v = d.lvc || {}, ok = (k, x) => LVOPT[k].some(o => o[0] === x); d.lvc = { n: ok('n', v.n) ? v.n : 5, p: ok('p', v.p) ? v.p : 8, t: ok('t', v.t) ? v.t : 10, g: v.g === undefined ? Array.isArray(d.genre) && d.genre.length > 0 : !!v.g }; }
    d.genre = Array.isArray(d.genre) ? d.genre.filter(g => CATS.some(c => c[0] === g)) : [];
    { const f = fresh().skin, k = d.skin || {}; d.skin = { a: Skin.valid(k.a) ? k.a : f.a, q: Skin.valid(k.q) ? k.q : f.q }; }
    if (!d.dex || typeof d.dex !== 'object') d.dex = {};
    if (!d.stat || typeof d.stat !== 'object') d.stat = {};
    const g = d.game, ok = a => Array.isArray(a) && a.every(x => BY[x]), ok0 = a => Array.isArray(a) && a.every(x => x === null || BY[x]);
    if (g && !(LEVELS[g.lv] && JN[g.judge] && ok0(g.ans) && g.ans.some(Boolean) && ok0(g.slots) && Array.isArray(g.v) && Array.isArray(g.av) && Array.isArray(g.rows) && (!g.fin || BY[g.fin.id] && ok(g.fin.cand) && ok(g.fin.out)) && g.rows.every(r => ok0(r.g) && Array.isArray(r.v) && r.r))) d.game = null;
    // v1.4までの途中データは、そのときのキャラの範囲で続ける
    if (d.game && !ok(d.game.pool)) { const p = IDS.slice(0, LEVELS[d.game.lv].pool); if (!p.includes(STAR)) p[p.length - 1] = STAR; d.game.pool = p; }
    return d;
  }
  let S = load();
  // ゼニス共和国（国家運営ゲーム）の「国営放送」として呼ばれたとき：動画の判定・ふつうで1回だけ。ふだんのセーブには触らない
  const REP = parent !== window && /[?&]republic=1/.test(location.search), tell = o => parent.postMessage(Object.assign({ game: 'geitygeity' }, o), '*'); let repSent = false;
  const save = () => { if (REP) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { } };
  const drawSprite = () => { $('#sprite').innerHTML = sprite(); };

  /* ---------- 状態 ---------- */
  let scr = 'title', G = null, T = null, sel = STAR, tab = 'all', word = '', busy = false, pending = false, timers = [];
  const later = (f, ms) => timers.push(setTimeout(f, ms));
  const stop = () => { Voice.stop(); hintHold = null; timers.forEach(clearTimeout); timers = []; busy = false; $('#sub').textContent = ''; $('#fx').textContent = ''; };
  const snd = k => Sound.play(k);
  let gen1 = null;   // オンラインでは、部屋を作った人のジャンルを使う
  const genre = () => gen1 || (S.lvc && S.lvc.g ? S.genre : []);   // ジャンルは「種類：ジャンル」を選んだときだけ使う
  // 反対ギミック：答えは、マスの上に出る「お題」の反対
  const OPP = {}; [['verity', 'falsity'], ['humility', 'vanity'], ['felicity', 'anxiety'], ['timidity', 'brutality'], ['solidity', 'fluidity'], ['visibility', 'invisibility'], ['minority', 'majority'], ['reality', 'virtuality'], ['density', 'porosity'], ['cruelty', 'lovity'], ['obesity', 'salad'], ['maturity', 'babyty'], ['zombity', 'vitality'], ['nerdity', 'gymity'], ['brevity', 'infinity'], ['civility', 'atrocity'], ['popularity', 'notoriety']].forEach(([a, b]) => { if (BY[a] && BY[b]) { OPP[a] = b; OPP[b] = a; } });
  // ダイエット回は、回答者が強制でオベシティ（黄色い体に赤いしましまのナプキン）
  const OBES = { kind: 'parts', p: { skin: '#ffd60a', hair: 0, hairC: '#ffd60a', eye: 0, mouth: 1, hat: 0, hatC: '#ffd60a', top: 1, topC: '#f4f5f8', topC2: '#e8322b', legC: '#ffd60a', shoeC: '#e8a800' } };
  const diet = () => !!(G && G.rule === 'diet');
  let obesC = null; const obesSkin = () => { if (obesC) return obesC; const c = Skin.get(OBES, 'a'); c.sprite = 'obesity'; return obesC = c; };   // 同じものを使い回す（作り直すと3Dの人を毎回作り直してしまう）   // ダイエット回：みんな図鑑と同じオベシティの絵（キューブではない）。手だけはこの色のキューブ
  const askin = () => diet() ? obesSkin() : Skin.get(S.skin.a, 'a');
  const qskin = () => Skin.get(S.skin.q, 'q');   // ダイエット回でも出題者はいつもの見た目
  const rule1 = () => window.Net && Net.active ? (() => { try { return On.M && On.M.cfg && On.M.cfg.rule || ''; } catch (_) { return ''; } })() : !T && (!G || G.mode === 1) && S.judge === 'movie' && S.rival !== 'duel' ? S.rule : '';   // オンラインは部屋の決まり（両方そろう）   // 特別ルール（1人用・動画。対面のときはなし）
  const rulePool = r => r === 'diet' ? CHARS.filter(c => c.cat === 'food').map(c => c.id) : Object.keys(OPP);
  const poolOf = (lv, ru = rule1()) => ru ? rulePool(ru) : genre().length ? genrePool(CHARS, genre()) : pool(IDS, LEVELS[lv].pool);
  const statKey = (lv, j, g) => lv + '.' + j + (g ? '.g' : '');
  const MATCH = ['game', 'qgame'];   // 試合中の画面
  const PLAY = ['game', 'set', 'pass', 'judge', 'round', 'qgame', 'chase'], HOLD = [...PLAY, 'on0', 'onroom', 'onwait', 'onres', 'onwatch'];   // PLAY：BGMを鳴らす画面、HOLD：更新を待つ画面
  function show(name, html, cls) {
    if (name !== 'chase' && View3D.chasing && View3D.chasing()) { View3D.chaseEnd(); CHg = null; }   /* 逃げるモードを戻るボタンなどでぬけたとき、骸骨の部屋が次の試合に残らないように */
    scr = name; document.body.dataset.s = name; if (name !== 'game') $('#sub').textContent = '';
    app.innerHTML = `<section class="scr ${cls || ''}">${html}</section>`;
    Music.play(name === 'chase' ? 'chase' : MATCH.includes(name) ? 'game' : 'menu');   // 試合中は自作曲、逃げるモードは「悪魔の囁き」、それ以外はずっと「I Don't Know」
    if (pending && !HOLD.includes(name)) location.reload();
  }
  const head = (t, r) => `<div class="hd"><button class="back" data-a="back" aria-label="もどる">◀</button><h2>${t}</h2>${r ? `<span class="r">${r}</span>` : ''}</div>`;
  const seg = (a, cur, list) => `<div class="seg">${list.map(([k, n]) => `<button data-a="${a}" data-k="${k}" aria-pressed="${k === cur}">${n}</button>`).join('')}</div>`;
  const nm = c => c.name.replace(/(ティ)$/, '<wbr>$1');   // 「テ／ィ」で折れないように
  const dexN = () => IDS.filter(x => S.dex[x]).length;

  /* ---------- タイトル・設定・図鑑 ---------- */
  const APPURL = 'https://zenithextremers.github.io/geitygeity/';   // 共有用（設定に QR とリンク）
  function appQr() {
    const fill = () => { const el = $('#appqr'); if (el && window.qrcode) el.innerHTML = Net.qr(APPURL); };
    if (window.qrcode) return fill(); const sc = document.createElement('script'); sc.src = 'lib/qr.js?v=204'; sc.onload = fill; document.head.appendChild(sc);
  }
  function appShare() {
    const u = APPURL, ok = () => toast('リンクをコピーしました'), copy = () => { if (navigator.clipboard) navigator.clipboard.writeText(u).then(ok, () => prompt('このリンクを送ってね', u)); else prompt('このリンクを送ってね', u); };
    if (navigator.share) navigator.share({ title: 'ゲイティゲイティ', text: 'ゲイティゲイティで遊ぼう！', url: u }).catch(e => { if (e && e.name !== 'AbortError') copy(); }); else copy();
  }
  function title() {
    Rec.stop();
    if (REP) {
      Voice.obes = false; stop(); On.end(); G = T = null; S.judge = 'movie'; S.rival = false; S.rule = ''; S.game = null;
      show('title', `<div class="cloud c1"></div><div class="cloud c2"></div><div class="cloud c3"></div><h1 class="logo" aria-label="ゲイティゲイティ"><span>国営</span><span>放送</span></h1>
        <div class="bubble" style="margin-top:18px"><div class="bh"><span class="bn">クイズ番組「ゲイティゲイティ」生放送</span></div><p class="bl">大統領が回答者として出演します。ふつう（5マス・8体・10手）の棚を当て、2段目と最後の1体まで当てれば勝ち。少ない手数ほど国民が沸きます。</p></div>
        <nav class="menu"><button class="b main wide" data-a="force" data-lv="normal">本番スタート</button><button class="b" data-a="help">遊び方</button></nav>`, 'title');
      tell({ type: 'zenith-ready' }); return;
    }
    Voice.obes = false;
    stop(); On.end(); G = T = null;
    const g = S.game;
    show('title', `<div class="cloud c1"></div><div class="cloud c2"></div><div class="cloud c3"></div>
      <h1 class="logo" aria-label="ゲイティゲイティ"><span>ゲイティ</span><span>ゲイティ</span></h1>
      <div class="kv" id="kv"><div class="burst"></div><div class="burst b2"></div><div class="glow"></div>${KV_FX}<div class="kshelf"></div>
        ${KV.map(([x, y, sz, rot], k) => { const id = KV_IDS[k], big = id === 'obesity' ? 1.14 : 1; return `<button class="kc" data-a="kvPick" data-k="${id}" aria-label="${BY[id].name}" style="left:${x}%;top:${y}%;--sz:${Math.round(sz * big)}px;--rot:${rot}deg;z-index:${sz >= 76 ? 33 : y > 60 ? (sz <= 52 ? 31 : 28) : 12 + Math.round(y / 8)};--amp:${Math.round(3 + sz / 16)}px;--tilt:${(1.4 + ((k * 37) % 18) / 10).toFixed(1)}deg;--bobdur:${2900 + (k * 137) % 1700}ms;--bobdelay:${-(k * 173) % 2900}ms" data-x="${x}" data-y="${y}" data-i="${k}"><span class="pop"><span class="cshadow"></span><span class="bob">${svg(id)}</span></span></button>`; }).join('')}
        <button class="kg" data-a="kvBurst" aria-label="ゲイティ（タップでみんな飛び出す）"><span class="cshadow"></span><span class="gbob">${svg(STAR)}</span></button><div class="flash"></div></div>
      <div class="bubble" id="bubble" aria-live="polite"><div class="bh"><span class="bn">気になるティをタップ！</span></div><p class="bl">ゲイティをタップすると、もう一度みんなが飛び出すよ。</p></div>
      <nav class="menu">${On.rejoinInfo() ? `<button class="b main wide" data-a="onRejoin">オンラインの試合に戻る（部屋${On.rejoinInfo().c}）</button>` : ''}${g ? `<button class="b main wide" data-a="resume">つづきから（${LEVELS[g.lv].name}・${g.rows.length + 1}手目）</button>` : ''}
      <button class="b main wide" data-a="solo">1人で遊ぶ</button><button class="b main m3" data-a="duo">2人で遊ぶ</button><button class="b main m3" data-a="on">オンライン</button><button class="b main m3 chase1" data-a="chaseGo" aria-label="ヴェリティから逃げろ！">逃げろ！</button>
      <button class="b m4" data-a="dex">図鑑<small>${dexN()}/${IDS.length}</small></button><button class="b m4" data-a="skin">スキン</button><button class="b m4" data-a="conf">設定</button><button class="b m4" data-a="help">遊び方</button></nav><p class="ver">v${VERSION}</p>`, 'title');
    kvSub = false; kvPlay();
  }
  // ホームの飛び出す絵：ゲイティのまわりに定番・TikTok系・動画の25体（奥は小さく、手前は大きく）
  const KV = [[9, 11, 42, -14], [21, 6, 46, 9], [33, 9, 40, -7], [42, 15, 50, -10], [58, 15, 50, 10], [67, 9, 40, 7], [79, 6, 46, -9], [91, 11, 42, 14], [10, 27, 64, -11], [24, 22, 54, 8], [76, 22, 56, -8], [90, 28, 66, 12], [7, 47, 72, 10], [19, 42, 52, -13], [81, 42, 54, 13], [93, 48, 74, -9], [13, 65, 68, -8], [25, 74, 50, 11], [75, 74, 52, -12], [87, 65, 70, 9], [16, 86, 88, -10], [36, 91, 78, 6], [50, 84, 56, 0], [64, 91, 80, -6], [84, 86, 90, 11]];
  const KV_IDS = (() => { const o = CHARS.slice(0, 26).map(c => c.id).filter(x => x !== 'gaiety'); return [4, 13, 11, 7, 12, 17, 5, 6, 1, 19, 22, 10, 14, 9, 23, 16, 8, 24, 20, 21, 2, 0, 18, 15, 3].map(i => o[i]); })();
  const KV_FX = [[4, 24, 36, 8.5, -2], [14, 58, 22, 6.8, -4], [24, 14, 18, 7.6, -1], [33, 80, 28, 9.2, -5], [44, 6, 16, 6.4, -3], [57, 88, 20, 7.9, -.5], [66, 12, 26, 8.8, -6], [76, 64, 17, 6.6, -2.5], [85, 30, 34, 9.6, -4.5], [92, 82, 21, 7.3, -1.5]].map(([x, y, w, d, dl]) => `<span class="puff" style="left:${x}%;top:${y}%;width:${w}px;height:${w}px;--pd:${d}s;animation-delay:${dl}s"></span>`).join('')
    + [[6, 16, 17, 0], [17, 33, 12, -.5], [29, 10, 14, -1], [71, 9, 16, -.3], [85, 21, 13, -.8], [93, 39, 18, -1.2], [3, 57, 13, -.6], [22, 53, 11, -.2], [77, 55, 12, -1.1], [94, 71, 14, -.4], [9, 77, 15, -.9], [39, 19, 10, -.7], [61, 21, 11, -.1]].map(([x, y, w, dl]) => `<span class="spark" style="left:${x}%;top:${y}%;width:${w}px;height:${w}px;animation-delay:${dl}s"></span>`).join('');
  const KV_TAG = { base: ['定番', 'teiban'], tok: ['TikTok系', 'tiktok'], movie: ['動画', 'douga'] };
  function kvPlay() {
    const kv = $('#kv'); if (!kv) return; const r = kv.getBoundingClientRect();
    kv.querySelectorAll('.kc').forEach(el => { const p = el.querySelector('.pop'), i = +el.dataset.i; p.style.setProperty('--dx', (50 - el.dataset.x) / 100 * r.width + 'px'); p.style.setProperty('--dy', (47 - el.dataset.y) / 100 * r.height + 'px'); p.style.setProperty('--delay', ((i * 7) % 25) * 18 + 'ms'); p.style.setProperty('--spin', (i % 2 ? 130 : -130) + 'deg'); });
    kv.classList.remove('playing'); void kv.offsetWidth; kv.classList.add('playing');
  }
  let kvSub = false;   // ホームのサブスクライビティ：タッチで登録（白）と切りかえ
  function kvPick(id) {
    if (id === 'subscribity') { kvSub = !kvSub; const el = document.querySelector('.kc[data-k="subscribity"] .bob'); if (el) el.innerHTML = svg(kvSub ? 'subscribed' : 'subscribity'); }
    const c = BY[id === 'subscribity' && kvSub ? 'subscribed' : id], t = KV_TAG[c.cat] || [CATS.find(x => x[0] === c.cat)[1], 'etc'], b = $('#bubble'); if (!b) return;
    document.querySelectorAll('.kc,.kg').forEach(el => el.classList.toggle('on', el.dataset.k === id || (id === STAR && el.classList.contains('kg'))));
    const el = id === STAR ? $('.kg') : document.querySelector(`.kc[data-k="${id}"]`); if (el) { el.classList.remove('squish'); void el.offsetWidth; el.classList.add('squish'); }
    b.innerHTML = `<div class="bh"><span class="bn">${c.name}</span><span class="btag ${t[1]}">${t[0]}</span></div><span class="bm">意味：${c.mean}</span><p class="bl">${c.desc}</p>`;
    b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); Voice.say(id === 'subscribity' ? (kvSub ? (Math.random() < .5 ? 'a.r.ban' : 'a.dokkan') : `a.${id}.c`) : `a.${id}.c`);   // 名前はふつうの速さで
  }
  // duo：false＝1人用、true＝1台で2人、'on'＝オンラインの部屋
  function levels(duo) {
    const net = duo === 'on';
    const sc = $('.scroll'), y = sc && /^lv/.test(scr) ? sc.scrollTop : 0, ch = (k, n) => `<button data-a="genre" data-k="${k}" aria-pressed="${k ? S.genre.includes(k) : !S.genre.length}">${n}</button>`;
    show(net ? 'lv3' : duo ? 'lv2' : 'lv1', head(net ? '部屋を作る' : duo ? '2人で遊ぶ' : '1人で遊ぶ') + `<div class="scroll">${net ? `<div class="opt"><h3>対戦の形</h3>${seg('onmode', S.onmode, [['duel', '1対1'], ['face', '対面'], ['trio', '回答者2人']])}<p class="note">${S.onmode === 'trio' ? '回答者2人が同じ棚に交代で置く。手数は無制限で、最後のマスを当てた人の勝ち。' : S.onmode === 'face' ? 'お互いに答えを並べて、交代で相手の答えを当て合う。聞かれたら、ちがうのを自分で壊して返す。先に全部当てたほうの勝ち。' : '出題者と回答者が交代で戦う。'}</p></div>
      ${S.onmode === 'trio' ? `<div class="opt"><h3>出題者</h3>${seg('oncpu', S.oncpu ? '1' : '0', [['0', '人（3人で遊ぶ）'], ['1', 'CPU（2人で遊ぶ）']])}</div>` : ''}
      ${S.onmode !== 'face' ? `<div class="opt"><h3>特別ルール</h3>${seg('onrule', S.onrule === 'diet' ? 'diet' : '', [['', 'なし'], ['diet', 'ダイエット回']])}<p class="note">1人用の設定とは別です</p></div>` : ''}
      ${S.onmode === 'trio' && S.oncpu ? '' : `<div class="opt"><h3>出題者の返事の時間</h3>${seg('limit', String(S.limit), On.LIM.map(([k, n]) => [String(k), n]))}<p class="note">${S.limit ? '時間が過ぎたら、アプリが代わりに壊して返事する。' : 'いつまでも待つ。'}</p></div>`}` : `<div class="opt"><h3>判定のしかた</h3>${seg('judge', S.judge, Object.entries(JN))}<p class="note">${JD[S.judge]}</p></div>`}
      ${!duo && S.judge === 'movie' ? `<div class="opt"><h3>ライバル</h3>${seg('rival', S.rival === 'duel' ? 'duel' : S.rival ? '1' : '0', [['0', 'なし'], ['1', 'CPUと同じ棚'], ['duel', 'CPUと対面']])}<p class="note">${S.rival === 'duel' ? 'お互いに答えを並べて、交代で相手の答えを当て合う。CPUが聞いてきたら、ちがうのを自分で壊す。先に全部当てたほうの勝ち。' : S.rival ? 'CPUと交代で同じ棚に置く。手数は無制限で、最後に当てたほうの勝ち。相手をタップで殴れる。' : '1人で当てる。'}</p></div>${S.rival === true ? `<div class="opt"><h3>CPUが殴ってくる</h3>${seg('botHit', S.botHit === false ? '0' : '1', [['1', 'あり'], ['0', 'なし']])}</div>` : ''}` : ''}
      ${duo && !net ? `<div class="opt"><h3>だれが判定する？</h3>${seg('manual', S.manual ? '1' : '0', [['0', '自動'], ['1', '出題者が返す']])}<p class="note">${S.manual ? '1手ごとに出題者へ渡して、セリフを選んで返してもらう。上の判定は使わない。' : 'アプリがすぐに判定する。'}</p></div>` : ''}
      ${!duo && S.judge === 'movie' && S.rival !== 'duel' ? `<div class="opt"><h3>棚の形</h3>${seg('shape', S.shape === 'stack' ? 'stack' : '', [['', '横一列'], ['stack', '縦タワー']])}<p class="note">${S.shape === 'stack' ? '縦1列の棚に下から積む。立てるのはタワーの横の足場だけ（ほかはマグマ）。横の三色の柱が残り手数。2段目はなし。' : '横に並んだ棚。'}</p></div>${S.shape !== 'stack' ? `<div class="opt"><h3>段の数</h3>${seg('tiers', S.tiers === 'many' ? 'many' : '', [['', '2段'], ['many', 'たくさん']])}<p class="note">${S.tiers === 'many' ? '3〜5段。当てるたびに答えが積まれて、登って次の段へ。' : '1段目を当てたら2段目。'}</p></div>` : ''}` : ''}
      ${!duo && S.judge === 'movie' && S.rival !== 'duel' ? `<div class="opt"><h3>特別ルール</h3>${seg('rule', S.rule, [['', 'なし'], ['diet', 'ダイエット回'], ['opp', '反対ギミック']])}<p class="note">${S.rule === 'diet' ? 'あなたは強制でオベシティになる。食べ物だけを当てる（ジャンルは使わない）。' : S.rule === 'opp' ? 'マスの上にお題が出る。答えは、お題の「反対」のキャラ。' : 'ふつうのルール。'}</p></div>` : ''}
      ${lvUI(duo, net)}</div>`);
    $('.scroll').scrollTop = y;
  }
  // 難しさ：おすすめから選ぶか、長さ・種類・手数を別々に選ぶ
  function lvUI(duo, net) {
    const longOk = !duo && S.judge === 'movie' && S.rival !== 'duel', c = S.lvc, rl = duo || net ? '' : rule1(); if (c.n === 12 && !longOk) c.n = 8;   // 対面のときは特別ルールなし
    const k = lvKey(c.n, c.p, c.t), L = LEVELS[k], free = net && S.onmode === 'trio' || !duo && S.judge === 'movie' && S.rival === true, st = S.stat[statKey(k, S.judge, genre().length)];
    const row = (a, h, list, cur, note) => `<div class="lvrow"><h4>${h}</h4>${seg(a, String(cur), list.map(([x, t]) => [String(x), t]))}${note ? `<p class="note">${note}</p>` : ''}</div>`;
    return `<div class="opt lvbox"><h3>難しさ</h3><h4>おすすめ</h4>${seg('lvPre', k, Object.entries(LEVELS).filter(([, l]) => !l.long || longOk).map(([x, l]) => [x, l.name]))}
      ${row('lvN', '長さ（マス）', LVOPT.n.filter(([x]) => x < 10 || longOk), c.n, L.long ? '横に長い1段。4マスごとにジャンルが変わる。' : '')}
      ${row('lvP', '種類（出てくるキャラ）', [...LVOPT.p, ['g', 'ジャンル']], c.g ? 'g' : c.p, rl ? `今は特別ルールで決まる（${poolOf(k, rl).length}体）。` : c.g ? '' : `${poolOf(k, rl).length}体から出る。`)}${c.g && !rl ? `<div class="chips gen">${CATS.map(x => `<button data-a="genre" data-k="${x[0]}" aria-pressed="${S.genre.includes(x[0])}">${x[1]}</button>`).join('')}</div><p class="note">${S.genre.length ? `選んだジャンルの全員が出る（${poolOf(k, rl).length}体）。ゲイティとサブスクライビティはいつも入る。` : 'ジャンルを選んでね（いくつでも）。選ぶまでは上の数で出る。'}</p>` : ''}
      ${row('lvT', '手数', LVOPT.t, c.t, free ? 'この遊び方は手数無制限。' : '')}</div>
      <button class="b main lv lvgo" data-a="${net ? 'onMake' : duo ? 'start2' : 'start1'}" data-lv="${k}"><b>${L.name}ではじめる</b><span>${L.n}マス・${poolOf(k, rl).length}体・${free || L.turns === Infinity ? '手数無制限' : L.turns + '手まで'}</span>${duo ? '' : `<em>${st ? `${st.w}勝 / ${st.p}回${st.b ? `・最短 ${st.b}手` : ''}` : '未プレイ'}</em>`}</button>`;
  }
  const nmOf = v => typeof v === 'string' ? [...v.replace(/[<>&"'`\\\s]/g, '')].slice(0, 8).join('') : '';   // 名前：記号と空白を除いて8文字まで
  function conf() {
    show('conf', head('設定') + `<div class="scroll"><div class="opt panel"><h3>名前</h3><input id="nm" class="nm" maxlength="8" placeholder="プレイヤー" value="${nmOf(S.name)}" autocomplete="off"><p class="note">オンライン対戦で相手に表示されます（8文字まで）。</p></div><div class="opt panel"><h3>判定のしかた</h3>${seg('judge', S.judge, Object.entries(JN))}<p class="note">${JD[S.judge]}</p></div>
      <div class="opt panel"><h3>効果音</h3>${seg('sound', S.sound ? '1' : '0', [['1', 'オン'], ['0', 'オフ']])}</div>
      <div class="opt panel"><h3>BGM</h3>${seg('bgm', S.bgm ? '1' : '0', [['1', 'オン'], ['0', 'オフ']])}<h4>試合中以外の曲</h4>${seg('menuBgm', S.menuBgm, [['own', '自作の曲'], ['idk', 'I Don’t Know']])}<h4>BGMの音量</h4>${seg('bgmVol', String(S.bgmVol), [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']])}<p class="note">試合中の曲は自作。「I Don’t Know」・逃げるモードの「悪魔の囁き」作曲 スエノブ（OpenTracks）。このゲームの音源をぬき出して、ゲームの外で使うことは禁止します。</p></div>
      <div class="opt panel"><h3>ショート動画の記録</h3>${seg('rec', S.rec === false ? '0' : '1', [['1', 'する'], ['0', 'しない']])}<p class="note">試合を縦長の動画に録り、結果画面の「ショート動画で保存」で保存・共有できます。音は効果音と声だけ（BGMは入りません）。${Rec.ok() ? '' : 'この端末では録れません。'}</p></div>
      <div class="opt panel"><h3>コメントが流れる</h3>${seg('cmt', S.cmt === false ? '0' : '1', [['1', 'あり'], ['0', 'なし']])}<p class="note">試合中、動画のように視聴者コメント風の文字が右から左へ流れます。</p></div>
      <div class="opt panel"><h3>ダイエット回のマグマ渡り</h3>${seg('lavaRun', S.lavaRun === false ? '0' : '1', [['1', 'あり'], ['0', 'なし']])}<p class="note">ダイエット回の最初に、マグマに浮かぶティの顔のブロックを渡ってからタワーへ行きます（1人用・縦タワーのとき）。</p></div>
      <div class="opt panel"><h3>セリフの声</h3>${seg('voice', S.voice ? '1' : '0', [['1', 'オン'], ['0', 'オフ']])}<p class="note">声：HTS Voice “Mei”（MMDAgent Project）・“NIT ATR503 M001”（HTS Working Group）© Nagoya Institute of Technology、<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>。Open JTalk で作成し、音量と語尾を調整。</p></div>
      <div class="opt panel"><h3>友だちに教える</h3><div class="qr" id="appqr"></div><p class="note url1">${APPURL}</p><button class="b main" data-a="appShare">リンクを送る</button><p class="note">QRコードを読みこむか、リンクを送るとこのゲームを遊べます。</p></div>
      <div class="opt panel"><h3>データ</h3><button class="b warn" data-a="wipe">データを消す</button><p class="note">戦績・図鑑・つづき・設定を全部消します。</p></div></div>`);
    appQr(); { const i = $('#nm'); if (i) i.onchange = () => { S.name = nmOf(i.value); i.value = S.name; save(); toast(S.name ? `名前を「${S.name}」にしました` : '名前を消しました'); }; }
  }
  function dex() {
    show('dex', head('図鑑', `${dexN()} / ${IDS.length}`) + `<div class="scroll"><p class="note">答えに出てきた「〜ティ」がここに並びます。</p>${CATS.map(([k, n]) => `<h3>${n}</h3><div class="dex">${CHARS.filter(c => c.cat === k).map(c => S.dex[c.id]
      ? `<button data-a="card" data-id="${c.id}">${svg(c.id, rand(VARIANTS))}<span>${nm(c)}</span></button>`
      : `<button class="lock" data-a="lock" aria-label="No.${c.no} まだ会っていない">${svg(c.id)}<span>？？？</span></button>`).join('')}</div>`).join('')}</div>`);
  }
  function open(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
  const close = () => { if (dlg.open) dlg.close(); };
  function card(id) {
    const c = BY[id];
    open(`<button class="pic" data-a="poke" data-id="${id}" aria-label="${c.name}をつつく">${svg(id, rand(VARIANTS))}</button><h2>${c.name}</h2><p class="mean">No.${c.no}　意味：${c.mean}</p><p>${c.desc}</p><button class="b" data-a="close">とじる</button>`);
  }
  function help() {
    open(`<h2>遊び方</h2><ul><li>棚にかくれた「〜ティ」の並び順を当てるゲーム。同じキャラが何体いることもある。</li><li>下のキャラをタップしてからマスをタップ。指で引っぱって置いてもいい。</li><li>全部のマスを決めたら「これで！」。出題者の返事をヒントにしぼりこむ。</li><li>「動画」の判定では、1マスだけ置いて聞いてもいい。正解は残り、ちがうのは消える。全部当てたあとは、隣の部屋で最後の1体が待っている（2人用は出題者がえらぶ）。</li><li>「動画」の画面は、左下のスティックで歩いて、なぞって見回す。キャラをえらんでマスをタップするか、黄色く光ったマスに「置く」ボタンで置く。全部当てると出題者が壁をこわすので、隣の部屋へ歩いていこう。</li><li>困ったら横にいる助っ人をタップ。1ゲームに1回だけヒントをくれる。サブスクライビティはもう一度タップして「登録」。オベシティは食べ物にくわしい。</li><li>サブスクライビティ（登録）とライクは、切りかえる前と後のどちらも答えになる。置いたあと、もう一度タップすると切りかわる。そこだけ逆なら「惜しい！ほぼ正解だね」（△）。</li><li>決まった手数以内に全部当てたら勝ち。</li><li>「オンライン」の「回答者2人」は、2人が同じ棚に交代で置いて、最後のマスを当てた人の勝ち。出題者は人かCPU。</li><li>「オンライン」は2台で対戦。出題者も歩きまわり、聞かれたら、ちがうキャラを殴って壊してセリフで返事する。セリフはうそでもいい。全部当てられたら、隣の部屋の壁も壊そう。</li></ul><button class="b" data-a="close">とじる</button>`);
  }
  const ask = (t, yes, act) => open(`<p>${t}</p><div class="two"><button class="b" data-a="close">やめる</button><button class="b warn" data-a="${act}">${yes}</button></div>`);

  /* ---------- キャラを置くところ（出題と予想で共通） ---------- */
  // 動画モード：正解のマス(G.kept)は動かせない。ちがったマスは null（空き）になる
  const kept = i => !!(G.kept && G.kept[i]), semi = i => !!(G.semi && G.semi[i]), movie = () => G.mode === 2 && T.manual || G.judge === 'movie';
  const label = i => `${i + 1}マス目：${G.slots[i] ? BY[G.slots[i]].name : '空き'}${kept(i) ? '（正解）' : semi(i) ? '（惜しい。タップで切りかえ）' : ''}`;
  const slotHtml = (id, v, i, old) => `<button class="slot ${G.duel && G.duel.view && G.duel.swap && G.duel.bad.includes(i) ? 'bad' : ''} ${kept(i) && !id ? 'off' : kept(i) ? 'kept' : semi(i) ? 'semi' : id ? '' : 'empty'}" data-a="slot" data-i="${i}" style="--i:${i}" aria-label="${label(i)}">${id ? svg(id, v) : old && old.g[i] ? `<span class="gone">${svg(old.g[i], old.v[i])}</span>` : ''}${kept(i) ? '<i>✓</i>' : ''}</button>`;
  function goBtn() { v3(); hamBtn(); const b = $('[data-a=go]'); if (!b) return; if (G.chant) { b.disabled = true; return; } if (G.mode === 3 && G.ans && On.btn(b)) return; if (G.bot && G.bot.turn && !G.done) { b.disabled = true; b.textContent = 'CPUの番'; return; } if (G.duel && !G.done && (G.duel.turn || G.duel.view)) { b.disabled = true; b.textContent = G.duel.view ? `ちがうのを壊そう あと${G.duel.bad.length}個` : G.duel.on ? '相手の番' : 'CPUが考えています'; return; } if (G.duel && G.duel.wait) { b.disabled = true; b.textContent = '相手が壊しています'; return; } if (G.fin || movie()) return askBtn(b); const n = G.slots.filter(x => !x).length; b.disabled = n > 0 || busy; b.textContent = n ? `あと${n}マス` : 'これで！'; }
  // ひらがなでも、ヴとバ行のちがいがあっても見つかるように
  const norm = s => s.normalize('NFKC').replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96)).replace(/ヴァ/g, 'バ').replace(/ヴィ/g, 'ビ').replace(/ヴェ/g, 'ベ').replace(/ヴォ/g, 'ボ').replace(/ヴ/g, 'ブ').replace(/\s/g, '').toLowerCase();
  const pair = isPair;
  function palItems() {
    let a = curPool().map(x => BY[x]);
    const out = outs();
    if (a.length > 12) { const w = norm(word); if (w) a = a.filter(c => norm(c.name).includes(w) || norm(c.mean).includes(w)); else if (tab !== 'all') a = a.filter(c => c.cat === tab); }
    if (movie() && !G.fin && G.mode === 1 && !G.duel && on3() && !word) a = a.concat(JOKES);   // ネタ絵（答えには出ない）
    const nb = movie() && on3() && View3D.blocks ? View3D.blocks() : 0, blk = nb || sel === '_blk' ? `<button class="pc blk" data-a="pal" data-id="_blk" aria-pressed="${sel === '_blk'}" aria-label="ブロック ${nb}こ"><i class="blkI"></i><span>ブロック<br>×${nb}</span></button>` : '';   // 拾ったブロック（マイクラ式）
    return blk + a.map(c => `<button class="pc ${c.joke ? 'joke' : ''} ${out.has(c.id) ? 'out' : ''} ${!busy && G.hint && G.hint.id === c.id && !G.fin ? 'tip' : ''}" data-a="pal" data-id="${c.id}" aria-pressed="${c.id === sel}" aria-label="${c.name}${out.has(c.id) ? '（もういない）' : ''}">${svg(c.id, rand(VARIANTS))}<span>${nm(c)}</span></button>`).join('') || '<p class="none">見つかりません。ひらがなでも探せます。</p>';
  }
  const curPool = () => G.fin ? G.fin.cand : G.pool;
  // 動画モードで「〇〇じゃない」とわかったキャラ
  function outs() {
    if (!movie()) return new Set();
    if (G.fin) return new Set([...G.fin.out, ...(G.fin.cut || [])]);
    const s = new Set();
    G.rows.forEach(r => new Set(r.g.map(x => base(x))).forEach(id => { const m = r.r.marks.filter((_, i) => base(r.g[i]) === id); if (id && m.includes('miss') && !m.includes('near')) s.add(id); }));
    return s;
  }
  function comp(btn, act, sub, subAct, old, bare) {
    const n = curPool().length, long = n > 12, hot = bare && on3();   // hot：3D画面では1列の持ち物欄
    return `<div class="comp ${bare ? 'bare' : ''} ${hot ? 'hotbar' : ''}"><div class="mut"><span id="mut">${!busy && G.hint && !G.fin ? 'ヒント：' + G.hint.text : ''}</span><span id="now">${nowText()}</span></div>${bare ? '' : `<div class="slots">${G.slots.map((x, i) => slotHtml(x, G.v[i], i, old)).join('')}</div>`}
      <div class="act"><button class="b" data-a="${subAct}">${sub}</button><button class="b main" data-a="${act}">${btn}</button></div>
      ${long ? `<div class="find"><input id="word" type="search" placeholder="名前検索" aria-label="名前で探す" autocomplete="off" value=""><div class="tabs">${[['all', '全部'], ...CATS.filter(c => G.pool.some(x => BY[x].cat === c[0]))].map(([k, t]) => `<button data-a="tab" data-k="${k}" aria-pressed="${k === tab}">${t}</button>`).join('')}</div></div>` : ''}
      <div class="pal ${hot ? 'long hot' : long ? 'long' : n === 8 ? 'few4' : ''}" id="pal">${palItems()}</div></div>`;
  }
  // 画面の下の持ち物バー（マイクラのホットバー）。使ったキャラが9マスに入り、場所は変わらない
  function hotAdd(id) {
    if (!G) return; const h = G.hot = Array.isArray(G.hot) ? G.hot : [], t = G.hotT = G.hotT || {}; t[id] = Date.now();
    if (h.includes(id)) return; if (h.length < 9) h.push(id); else { let k = 0; h.forEach((x, i) => { if ((t[x] || 0) < (t[h[k]] || 0)) k = i; }); h[k] = id; }
  }
  const hotHtml = () => { const h = (G && G.hot) || []; return Array.from({ length: 9 }, (_, i) => h[i] ? `<button data-a="pal" data-id="${h[i]}" aria-pressed="${h[i] === sel}" aria-label="${BY[h[i]].name}">${svg(h[i], 0)}</button>` : '<i></i>').join(''); };
  const hotPaint = () => { const b = $('.hbar'); if (b) b.innerHTML = hotHtml(); };
  let lastSel = null; const Game_cheat = i => A.cheat({ i });
  function choose(id) {
    sel = id; if (id !== '_blk') lastSel = id;
    document.querySelectorAll('.pc').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id));
    const n = $('#now'); if (n) n.textContent = nowText();
    tried(); const h = $('#hand'); if (h) h.innerHTML = id === '_blk' ? '<i class="blkI"></i>' : svg(id, 0); v3(); if (G.mode === 3) On.push();
  }
  // 10 ミーム画像ブロック：置くと少しだけ現れて、出題者がツッコむ。手数は使わない
  const JK = { jk_ham: [['オベシティ！', 'q.jk.ham'], ['食べ物じゃないだろ！', 'q.jk.tabe']], jk_tofu: [['なんだそれ！', 'q.jk.nan'], ['ティじゃないだろ！', 'q.jk.tei']], jk_oji: [['だれだよ！', 'q.jk.dare'], ['なんだそれ！', 'q.jk.nan']] };
  let jkAt = 0;
  function jokePut(i, id) {
    if (Date.now() - jkAt < 2600 || G.done) return; jkAt = Date.now(); snd('put'); View3D.joke(i, id);
    const l = pick(JK[id] || JK.jk_tofu), g = G; later(() => { if (G === g) { caption('q', l[0]); Voice.say(l[1]); } }, 450);
  }
  /* コメントが流れる（動画のような視聴者コメント）：置いたティ・当たり／はずれ・勝ち負け・何もしていないときに、右から左へ流れる。自動で作る */
  const CMT = { put: ['〇きた', 'また〇かよ', '〇すこ', '〇は草', 'そこに〇？', '〇推し', '〇でいけ'], hit: ['うまい', '天才か', 'ナイス', 'その調子', 'わかってる', '神'], miss: ['www', 'なんでそうなる', '草', 'ちがうだろw', '見てられない', 'おしい？', 'どんまい'],
    win: ['88888888', 'おめでとう！', '神回', 'GG', 'うおおおお', 'すげえ', '天才', '888'], lose: ['草', 'おつかれ', 'どんまい', '次がんばれ', 'あーあ', 'これは負け', '乗り越えろ'], idle: ['はよ置け', '初見です', '寝た？', '考えすぎ', 'ヒントもらえ', 'まだ？', '〇じゃね？'], joke: ['なにそれw', '草', 'ネタ枠きた', 'www'] };
  let cmtT = Date.now(), cmtLane = 0;
  function cmt(kind, name, n) {
    if (S.cmt === false || !G || scr === 'chase') return; const L = CMT[kind]; if (!L) return; const st = $('#stage') || document.body;
    let box = st.querySelector('.nico'); if (!box) { box = document.createElement('div'); box.className = st === document.body ? 'nico fix' : 'nico'; box.setAttribute('aria-hidden', 'true'); st.appendChild(box); }
    for (let k = 0; k < (n || 1); k++) setTimeout(() => { const e = document.createElement('span'); e.textContent = pick(L).replace('〇', name || pick(G.pool.map(x => BY[base(x)] && BY[base(x)].name).filter(Boolean)) || 'ゲイティ');
      cmtLane = (cmtLane + 1 + Math.floor(Math.random() * 3)) % 6; e.style.top = (6 + cmtLane * 11) + '%'; e.style.animationDuration = (4.2 + Math.random() * 1.8) + 's'; box.appendChild(e); setTimeout(() => e.remove(), 6500); }, k * (220 + Math.random() * 380));
  }
  setInterval(() => { if (G && scr === 'game' && !G.done && Date.now() - cmtT > 9000) { cmtT = Date.now(); cmt('idle'); } }, 1500);
  function put(i, id, v) {
    if (id === '_blk') return;   // ブロックはマスには置かない
    if (busy || !G || !(i in G.slots) || toNext() || !myT() || !botNow && View3D.busy) return;   // 出題者が壊し終わるまで次の番は置けない
    if (G.run && on3()) { if (Date.now() - (G.runMsg || 0) > 2500) { G.runMsg = Date.now(); caption('q', 'まずマグマを渡って<br>タワーまで来な！<br>片方はニセモノだぞ'); } return; }   // マグマ渡りの途中は置けない
    if (BY[id] && BY[id].joke) { Rec.mark('ネタ', 1, 3); cmtT = Date.now(); if (Math.random() < .6) cmt('joke'); return jokePut(i, id); }
    if (G.fin) return bossPut(id, v == null);
    if (kept(i)) { const m = $('#mut'); if (m) m.textContent = 'そこはもう正解'; return; }
    const st = scr === 'game' && movie(), cur = G.slots[i];
    if (st && semi(i) && G.mirror) { G.slots[i] = other(G.slots[i]); repaint(i, G.slots[i]); if (base(G.slots[i]) === 'subscribity') dokkan(i); else subCall(G.slots[i]); snd('put'); On.push(); return; }   // 2人目の回答者：登録は持ち主に知らせるだけ（勝ち負けは持ち主が決める）
    if (st && semi(i)) return fix(i);
    if (st) walk(i);
    if (v == null && pair(id) && cur && base(cur) === base(id) && (cur === base(id) || !st)) return flip(i);
    if (st && v == null && cur) { if (View3D.slotBurst) View3D.slotBurst(i); return unput(i); }   // 置いたティをタップ＝1回で壊れる（マイクラ式。置き直すときはもう一度タップ）
    G.slots[i] = id; G.v[i] = v == null ? rand(VARIANTS) : v; cmtT = Date.now(); if (Math.random() < .3) cmt('put', BY[base(id)] && BY[base(id)].name);
    const el = document.querySelector(`.slot[data-i="${i}"]`);
    el.innerHTML = svg(id, G.v[i]); el.setAttribute('aria-label', label(i));
    el.classList.remove('pop', 'empty'); void el.offsetWidth; el.classList.add('pop');
    const n = BY[id].name, m = $('#mut');
    if (G.peek && !G.peek.said && i === G.peek.i && base(id) === G.peek.id && scr === 'game') { G.peek.said = 1; View3D.peekClose && View3D.peekClose(); const g = G; talks([['a', `わかる、<br>${n}だ！！`, 'a.wakaru.' + base(id)]], g); }   // のぞいた答えを、知ったかぶりで置く
    else if (m && scr === 'game') mutter(id);
    snd('put'); goBtn(); keep(); if (st && !botNow) { kSeq++; if (Math.random() < .25) kuchi(id, false); }
  }
  // 23 キャラの口ぐせ：置いたときにたまに、壊されるときに言う。だれも話していないときだけ（声が重ならないように）
  const kRate = id => { let h = 0; for (const c of id) h = h * 31 + c.charCodeAt(0) & 255; return .9 + h / 255 * .25; };
  function kuchi(id, x) {
    return;   /* ティのセリフはなし（v3.0.0） */
    id = base(id); const L = (window.KUCHI || {})[id]; if (!L || !G) return; const g = G;
    const t0 = Date.now(), my = ++kSeq, go = () => { if (G !== g || my !== kSeq && !x) return; if (!Voice.quiet(500) || busy) { if (Date.now() - t0 < 3000) later(go, 250); return; }   /* だれかが話している間・返事の流れの途中には割りこまない */   /* 出題者の返事（「いや…」のためや続きのセリフ）の合間に割りこまないように、話し終わって0.9秒静かになってから */ cap1('c', `${BY[id].name}「${L[x ? 1 : 0]}」`); Voice.say('k.' + id + (x ? '.x' : ''), kRate(id)); };   // だれも話していない瞬間まで少し待つ（次のキャラを置いたら前の口ぐせはやめる）
    later(go, x ? 0 : 700);
  }
  let kSeq = 0;
  View3D.onBroke = id => { return; if (!G || !movie()) return; const k = G.rows.length + (G.top ? 100 : 0); if (G.kx === k || Math.random() < .4) return; G.kx = k; G.kxp = id; later(() => kxFlush(G), 2600); };   // 壊されるときは1回の返事で1体まで。言うのは返事のあと
  function kxFlush(g) { if (!g || G !== g || !g.kxp) return; if (Math.random() < .3) Rec.mark('断末魔', 1, 3); const id = base(g.kxp), L = (window.KUCHI || {})[id]; g.kxp = null; if (!L) return; const go = () => { if (G !== g) return; cap1('c', `${BY[id].name}「${L[1]}」`); Voice.say('k.' + id + '.x', kRate(id)); }; Voice.left() > 80 ? later(go, Voice.left() + 150) : go(); }
  const nowText = () => sel === '_blk' ? 'ブロック：タップした面に置く・長押しで壊す' : pair(sel) ? '置いてもう一度タップ→' + (sel === 'likity' ? 'ライク' : '登録') : (BY[sel] ? 'えらび中：' + BY[sel].name : '');
  let mutT = 0, mutId = '';
  function mutter(id) {
    id = base(id); if (botNow) { cap1('c', `CPU「${BY[id].name}」`); Voice.say('c.n.' + id); return; }   // CPUが置いたときはCPUの字幕と声
    if (id === mutId && Date.now() - mutT < 3000) return; mutId = id; mutT = Date.now();   // 同じ名前を続けて言わない（くどくならないように）
    const k = G && G.fin ? 1 : rand(3), t = BY[id].name + ['？', 'か？', 'だろ'][k];
    if ($('#cap')) caption('a', t); else $('#mut').textContent = '「' + t + '」';
    Voice.say(`a.${id}.${k}`);
  }
  // 動画のように「ゲイティ、ゲイティ…」と言いながら、空いているマスに1つずつ置く
  const CHANT = .4;   // 元ネタ動画の「ゲイティゲイティ…」は1体あたり約0.4秒
  const SMALL = 'ァィゥェォャュョヮぁぃぅぇぉゃゅょゎ', chantLen = n => { const m = [...n].filter(c => !SMALL.includes(c)).length; return m <= 4 ? .4 : m <= 6 ? .6 : .8; };   // make_voices.py の chantLen と同じ
  function chant(id) {
    const g = G, name = BY[base(id)].name, said = [], left = () => g.slots.filter((x, k) => !x && !kept(k)).length;
    const few = left() <= 2, first = !g.swelled; g.swelled = true;   // few：少しだけなら最後に「全部〇〇？」。first：「しぃ～」は最初の1回だけ
    g.chant = true; goBtn(); let up = !first || few;
    const T = chantLen(name) + (Voice.obes ? .2 : 0);   // 1体の長さ：文字数で0.4／0.6／0.8秒（オベシティの声はこれ以上縮まないので少し長め）
    if (!first && !few && (left() >= 6 || chantLen(name) >= .8 || left() >= 3 && Math.random() < .3)) {   // 「全部〇〇だ！」で一気に置く：6マス以上・名前が長いときは毎回、ほかはたまに（最初の「俺は〇〇」は別）
      caption('a', `全部${name}だ！`); Voice.say(`a.${base(id)}.zd`);
      const rush = () => { if (G !== g || !g.chant) return; const i = g.slots.findIndex((x, k) => !x && !kept(k)); if (i < 0 || busy) { g.chant = false; if (G === g) goBtn(); return; } fill(g.slots.map((x, k) => k === i ? id : null)); later(rush, 90); };
      later(rush, 650); return;
    }
    const step = async () => {
      if (G !== g || !g.chant) return;
      const i = g.slots.findIndex((x, k) => !x && !kept(k));
      if (i < 0 || busy) { g.chant = false; if (G === g) { goBtn(); if (few && i < 0) { caption('a', `全部${name}？`); Voice.say(`a.${base(id)}.z`); } } return; }
      const o = first && !said.length; fill(g.slots.map((x, k) => k === i ? id : null)); said.push(name); caption('a', o ? '俺は' + name : said.slice(-2).join(''));
      if (!up && left() * T <= Sound.SWELL) { up = true; snd('swell'); }   // 最後の方で「しぃ～」
      Voice.say(`a.${base(id)}.${o ? 'of' : 'f'}`); later(step, (o ? T + .28 : T) * 1000);   // 声は高さそのままの早口版
    };
    step();
  }
  function fill(list) {
    list.forEach((id, i) => {
      if (!id || kept(i) || scr === 'game' && movie() && G.slots[i]) return;
      G.slots[i] = id; G.v[i] = rand(VARIANTS);
      const el = document.querySelector(`.slot[data-i="${i}"]`); el.innerHTML = svg(id, G.v[i]); el.classList.remove('empty'); el.setAttribute('aria-label', label(i));
    });
    snd('put'); goBtn(); keep();
  }
  let liveT = 0;
  const keep = () => { if (G && (G.mode === 1 || G.mode === 2 && T && !T.on) && !G.done) { S.game = G; S.gameT = G.mode === 2 ? { lv: T.lv, round: T.round, moves: T.moves, manual: T.manual } : null; save(); } if (G && G.mode === 3) On.push(); if (G && G.duel && G.duel.on && !G.duel.view) { clearTimeout(liveT); const g = G; liveT = setTimeout(() => { if (G === g && G.duel) On.duelSend({ t: 'dlive', s: G.slots.map((x, i) => G.kept && G.kept[i] ? null : x), v: G.v.slice() }); }, 120); } };   // 対面（オンライン）：置いている途中を相手に見せる

  /* ---------- ゲーム ---------- */
  const stars = n => Array(n).fill(STAR), zeros = n => Array(n).fill(0);
  // 2段目はマスが少ない（左から 2〜n−1 マス、残りは null＝マスなし）
  const short = a => { const m = 2 + rand(Math.max(1, a.length - 2)); return a.map((x, i) => i < m ? x : null); };
  const pack = a => { const p = a.filter(Boolean); return a.map((_, i) => p[i] || null); };
  function newGame(mode, lv, ans, av) {
    const n = LEVELS[lv].n;
    sel = STAR; tab = 'all'; word = '';
    // av：答えの中のランダミティの見た目。ここで1つに決めて変えない
    const rv = rand(VARIANTS);
    const p = poolOf(lv); fresh3 = true;
    return { mode, lv, pool: p, genre: genre().length, helper: p.some(isFood) ? 'obesity' : pick(Object.keys(HELP)), judge: mode === 3 ? 'movie' : S.judge, ans, av: av || zeros(n).map(() => rv), slots: Array(n).fill(null), v: zeros(n), rows: [], say: '' }   // 最初の「さあ、当ててみて」は出さない;
  }
  // ロング（長い棚）と特別ルールの準備
  // お題のタイトル：答えのキャラやジャンルから作る。ジャンルのお題・推しのお題は答えも作り直す
  function odai(g, ru, L) {
    if (ru === 'diet') return 'オベシティに自分の食生活を当てさせてみた！';
    if (ru === 'opp') return '反対のティを当てさせてみた！';
    const nm = x => BY[base(x)].name, n = g.ans.length;
    if (g.shape === 'stack') return `${nm(g.topCh)}を燃やさずに当てさせてみた！`;
    if (L.long) return `${n}マスの長い棚を当てさせてみた！`;
    if (g.dokkiri) return `${n}体の並び順、当てられる？`;   // ドッキリ回は答えをいじらない
    const r = Math.random(), cats = [...new Set(g.pool.map(x => BY[x].cat))].filter(c => g.pool.filter(x => BY[x].cat === c && x !== 'hamster').length >= 3);
    if (r < .4 && cats.length >= 2) { const c = pick(cats), name = CATS.find(x => x[0] === c)[1]; g.ans = makeAnswer(g.pool.filter(x => BY[x].cat === c && x !== 'hamster'), n); g.theme = c; return pick([`${name}だけの棚を当てさせてみた！`, `${name}のティだけで当てさせてみた！`]); }
    if (r < .75 && n >= 4) { const id = pick(g.ans.filter(x => base(x) !== 'hamster')) || g.ans[0], k = n >= 6 ? 3 : 2, idx = g.ans.map((_, i) => i).sort(() => Math.random() - .5); g.ans = g.ans.map(x => x === id ? pick(g.ans.filter(y => y !== id)) || x : x); idx.slice(0, k).forEach(i => { g.ans[i] = id; }); g.ans = g.ans.map(x => x); return pick([`${nm(id)}が${k}体まぎれこんでる！`, `${nm(id)}推しの棚を当てさせてみた！（${k}体）`]); }
    return pick([`${nm(g.ans[0])}から始まる並びを当てさせてみた！`, `${n}体の並び順、当てられる？`]);
  }
  /* ティが出題者（動画2002「ラブティVSレス・ヴェリティ」）：たまに出題者がティになる。口調（字幕）・声の高さ・答えの作り方・意地悪さがキャラごとに違う */
  const HOSTS = {
    lovity: { r: 1.16, tone: t => /♡$/.test(t) ? t : t.replace(/[。！]?$/, '♡'), fav: ['lovity', 'kawaiity', 'angelity', 'felicity', 'joviality', 'charity', 'babyty'], hint: 'kind', hi: 'きょうはラビティが出題するよ♡' },
    cruelty: { r: .9, tone: t => /バーカ$/.test(t) || t.length > 16 ? t : t.replace(/[。！？]?$/, '、バーカ'), fav: ['cruelty', 'brutality', 'atrocity', 'calamity', 'toxicity', 'cruelbesity', 'babycruelbesity'], hint: 'no', hi: 'クルエルティ様が出題してやる' },
    verity: { r: 1, tone: t => t, fav: ['verity', 'sincerity', 'reality', 'security', 'authority', 'humility'], hint: 'kind', hi: 'ヴェリティが正直に出題します' },
    falsity: { r: 1.06, tone: t => /たぶんね$/.test(t) ? t : t + '…たぶんね', fav: ['falsity', 'falsbesity', 'manipulity', 'sussity', 'virtuality', 'invisibility'], hint: 'lie', hi: 'フォルシティが出題…するかもね' },
    stupidity: { r: .94, tone: t => t, fav: ['stupidity', 'nerdity', 'hilarity', 'randomity', 'quackity'], hint: '', hi: 'スチュピディティが、しゅつだい、する！' },
    obesity: { r: .84, tone: t => /もぐもぐ$/.test(t) ? t : t + '…もぐもぐ', fav: ['obesity', 'robesity', 'mrbesity', 'burger', 'pizza', 'donut', 'cake', 'potato', 'icecream'], hint: 'hungry', hi: 'オベシティが出題するぞ…もぐもぐ' } };
  function hostify(g) { if (Math.random() >= .2) return; const id = pick(Object.keys(HOSTS)), H = HOSTS[id]; g.host = id; if (id === 'stupidity') g.baka = true;
    g.ans = g.ans.map(x => base(x) !== 'hamster' && Math.random() < .4 ? pick(H.fav) : x); }   // 答えに、そのティの仲間や好きなものが入りやすい
  Voice.qRate = () => G && G.host && HOSTS[G.host] ? HOSTS[G.host].r : 0;
  function offerRec() {   // 結果画面に、録った動画のプレビューと「共有」「ダウンロード」「名シーン動画を作る」を出す
    if (scr !== 'result' || $('.recbox')) return; const col = $('.col'); if (!col) return; const hl = Rec.hasHL(), w = hl ? 'hl' : '';
    const box = document.createElement('div'); box.className = 'recbox';
    box.innerHTML = `<p class="rect">${hl ? '名シーン動画' : 'ショート動画'}</p><video class="recv" src="${Rec.url(w)}" controls playsinline muted loop autoplay></video><div class="recb"><button class="b main" data-a="recSave" data-w="${w}">共有・保存</button><button class="b" data-a="recDl" data-w="${w}">ダウンロード</button></div>${!hl && Rec.segs().length ? '<button class="b main" data-a="hlMake">名シーン動画を作る</button>' : ''}${hl ? '<button class="b" data-a="recFull">元のショート動画を見る</button>' : ''}`;
    col.prepend(box);
  }
  Rec.info = () => ({ title: G && G.title || (scr === 'chase' ? 'ヴェリティから逃げろ' : '') }); Rec.off = () => S.rec === false; View3D.onFrame = Rec.frame;
  function special(g) {
    const L = LEVELS[g.lv], ru = rule1();
    if (ru) sel = g.pool.find(x => x !== 'hamster') || STAR;
    if (ru === 'opp') { g.rule = 'opp'; g.odai = makeAnswer(Object.keys(OPP), g.ans.length).map(base).map(x => OPP[x] ? x : 'verity'); g.ans = g.odai.map(x => OPP[x]); }
    else if (ru === 'diet') { g.rule = 'diet'; g.helper = pick(['verity', 'subscribity']); g.ans = g.ans.map(x => x === 'hamster' ? pick(rulePool('diet').filter(y => y !== 'hamster')) : x); }
    if (!ru && movie() && !L.long && g.mode === 1 && !g.bot && S.rival !== 'duel' && g.ans.length >= 3 && Math.random() < .07) { const id = pick(g.ans.filter(x => base(x) !== 'hamster')) || g.ans[0]; g.ans = g.ans.map(() => id); g.dokkiri = base(id); }   // 26 ドッキリ回：たまに答えが全部同じキャラ（1段目だけ）
    if (movie() && g.mode === 1 && !g.bot && S.rival !== 'duel' && !g.dokkiri && Math.random() < .1) g.baka = true;   /* おバカ出題者回（動画2004）：たまに出題者がティの名前を言い間違える */
    if (!ru && g.mode === 1 && S.rival !== 'duel' && !g.dokkiri && !g.baka && !L.long) hostify(g);
    if (movie() && !L.long && g.ans.length <= 8 && S.shape === 'stack' && S.rival !== 'duel') { g.shape = 'stack'; g.helper = null; g.topCh = ru === 'diet' ? 'burger' : pick(['rarity', 'gaiety', 'calamity', 'subscribity', 'verity']); if (ru === 'diet' && S.lavaRun !== false) g.run = true; }   /* 6 マグマ渡り：ダイエット回の前半 */   // 縦1列に下から積む棚（動画どおり）。三色の柱のてっぺん：ダイエット回はハンバーガー、ほかは大事なティ
    if (L.long && movie()) {
      g.shape = 'line';   // 元ネタの長い棚は横一列・1段（階段・縦タワーは別の形式なので使わない）
      if (!ru) {   // 区間ごとにジャンルが変わる（4マスずつ）
        const cats = [...new Set(g.pool.map(x => BY[x].cat))].filter(c => g.pool.filter(x => BY[x].cat === c && x !== 'hamster').length >= 2);
        if (cats.length >= 2) { const cs = cats.sort(() => Math.random() - .5).slice(0, 3), k = Math.ceil(g.ans.length / cs.length); g.segs = cs.map((c, i) => ({ from: i * k, to: Math.min(g.ans.length, (i + 1) * k) - 1, cat: c, name: CATS.find(x => x[0] === c)[1] })); g.segs.forEach(sg => { const a = makeAnswer(g.pool.filter(x => BY[x].cat === sg.cat), sg.to - sg.from + 1); a.forEach((x, j) => { g.ans[sg.from + j] = x; }); }); }
      }
    }
  }
  // はじまり：「しぃ～」と大きくなる音のあとに、声とBGM
  function opening() {
    Rec.start();   // ショート動画：試合を録りはじめる
    const g = G, wait = 0;
    Promise.race([Voice.load(), sleep(2500)]).then(() => G === g && later(() => { if (G === g && scr === 'game' && !busy && !G.rows.length) { if (G.duel) Voice.say('q.duelgo');   // 1人用の「さあ、当ててみて」はなし
 const x = G.rule === 'diet' ? ['ダイエットの時間だ。<br>当ててみな', 'q.diet'] : G.rule === 'opp' ? ['上のお題の、<br>反対のやつを並べてね', 'q.opp'] : G.segs || G.shape ? ['長いぞ。<br>全部当てられるかな？', 'q.long2'] : null; if (x) later(() => { if (G === g && !G.rows.length) { caption('q', x[0]); Voice.say(x[1]); } }, 150); if (g.again && movie()) { g.again = false; later(() => { if (G === g && !busy && !G.rows.length) chant(STAR); }, 1300); } } }, wait * 1000));   // 声を読みこみ終わってから話しはじめる（前は読みこみ中のセリフが消えていた）   // again：勝ったあとの「もう一回」は、動画のように「ゲイティ、ゲイティ…」から
  }
  /* ---------- 動画モードの舞台 ---------- */
  let pos = 0;   // 回答者が立っているマス
  const MAN = '<svg viewBox="0 0 40 72" aria-hidden="true"><g stroke="#141428" stroke-width="1.6"><path d="M11 46h8v25h-8zM21 46h8v25h-8z" fill="#5a3d8a"/><path d="M4 23h7v22H4zM29 23h7v22h-7z" fill="#e8a27c"/><path d="M4 22h7v11H4zM29 22h7v11h-7zM11 22h18v25H11z" fill="#ff8a1f"/><path d="M11 2h18v18H11z" fill="#e8a27c"/><path d="M9 1h22v7H9z" fill="#1f8f86"/><path d="M10 19h20v5H10z" fill="#ffd60a"/></g><path d="M14 11h3v4h-3zM23 11h3v4h-3zM16 34h8v6h-8z" fill="#141428"/></svg>';
  const SCENE = '<svg class="bg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M9 19H91V40H9z" fill="#a9afb2"/><path d="M0 12L9 19V40L0 46z" fill="#868c90"/><path d="M100 12L91 19V40L100 46z" fill="#868c90"/><path d="M9 40H91L100 46H0z" fill="#d6dbdd"/><path d="M0 46H100V64H0z" fill="#b1b7ba"/><path d="M0 46H100V49H0z" fill="#8f9598"/><path d="M0 61H100V64H0z" fill="#d6dbdd"/><path d="M0 64H100V77H0z" fill="#c2c8ca"/><path d="M0 77H100V96H0z" fill="#7b8184"/><path d="M0 77H100V80H0z" fill="#5f6568"/><path d="M0 93H100V96H0z" fill="#a4aaad"/><path d="M0 96H100V100H0z" fill="#c2c8ca"/></svg>';
  // 3Dの回答者視点（view3d.js）。使えない端末では、下の stage の平らな棚を使う
  let fresh3 = false;
  const on3 = () => View3D.ok();
  function v3(first) {
    const el = $('#stage'); if (!el || !el.classList.contains('fp') || !G) return;
    const f = el.classList.contains('boss') && G.fin;
    View3D.sync({ hans: G.mode === 1 && !G.duel && !G.fin && G.ans && G.shape !== 'stack' && G.shape !== 'tower' ? G.ans.map((id, i) => id ? { id, v: G.av[i] || 0 } : null) : null, host: G.host || null, cheat: G.mode === 1 && !G.duel && !G.bot && !G.fin && !G.done && !G.cheat && G.shape !== 'stack' && !G.run, kept: G.kept, run: !!G.run, tries: G.shape === 'stack' && !G.free && !G.fin ? { left: 3 - (G.burnShown || 0), max: 3, top: G.topCh || 'burger' } : null, acol: G.shape === 'stack' && G.ans ? G.ans.map((id, i) => ({ id, v: G.av[i] || 0 })) : null, shape: G.shape, segs: G.segs, odai: G.odai, row: G.slots.map((id, i) => ({ id, v: G.v[i], semi: semi(i), off: !id && kept(i), bad: !!(G.duel && G.duel.view && G.duel.swap && G.duel.bad.includes(i)) })), boss: f ? { id: f.cur, v: f.v, semi: !!f.semi } : null, hold: sel, helper: G.trio || G.mirror || G.bot || G.duel || !G.helper ? null : face(), duel: G.duel ? duel3() : undefined, skins: G.mode === 3 ? On.skins() : G.duel && G.duel.on ? { a: askin(), q: On.oppSkin() } : { a: askin(), q: qskin() }, top: G.top ? G.top.ans.map((id, i) => ({ id, v: G.top.av[i] })) : null, tierN: G.tierN || (G.top ? 2 : 1), role: 'a', far: G.mode === 3 && !!G.mirror && On.face, live: G.mode === 3 && On.live || !!(G.duel && G.duel.on), canPut: !busy && !G.done && !toNext(), first, fresh: fresh3 }); fresh3 = false;
  }
    // 持ち主の端末で、もう1人の回答者が並べたものを描きなおす。もう1人の端末では写しを描きなおす
  function paint() { if (!G || scr !== 'game' || G.fin) return; document.querySelectorAll('.stage .slot').forEach((el, i) => { const x = G.slots[i]; el.innerHTML = x ? svg(x, G.v[i]) : ''; el.classList.toggle('empty', !x); el.setAttribute('aria-label', label(i)); }); tried(); goBtn(); }
  // 回答者2人：殴る・ハンマー
  const sniffBtn = () => G && G.rule === 'diet' && G.mode === 1 && !G.duel && !G.sniffed && !G.fin ? `<button class="round sniff1" data-a="sniff">においを<b>かぐ</b></button>` : '';
  const fight = () => G && (G.trio && On.rival || G.bot) ? `<button class="round ham1" data-a="ham1">ハンマー<b>${hamLeft()}</b></button>` : '';
  // 「話す」：答え教えてよ など。殴り合いのモードでは、あおりも出す
  const talkBtn = () => `<button class="round tau1" data-a="tau1">話す</button><div class="taunts" hidden>${G && G.baka && !G.done ? '<button data-a="zuru" class="fin">ズルだろ！</button>' : ''}${G && G.fin && G.mode !== 3 && !G.duel && !G.fin.talked ? '<button data-a="finTalk" class="fin">答えに話しかける（1回）</button>' : ''}${Object.entries(G && (G.trio || G.bot) ? { ...ASK, ...TAUNT } : ASK).map(([k, t]) => `<button data-a="tau" data-k="${k}"${TAUNT[k] ? ' class="bad"' : ''}>${t}</button>`).join('')}</div>`;
  // 9 答えの部屋で会話：隠れている最後の1体に1回だけ話しかける（ヒント／お前は〇〇か？／何か言って）。うそつきはうそ、あやしいのはとぼける
  const LIAR = ['falsity', 'falsbesity'], DODGE = ['sussity', 'identity', 'invisibility', 'manipulity'];
  function finTalk() {
    const t = $('.taunts'); if (t) t.hidden = true; const f = G && G.fin; if (!f || f.talked || busy || G.done) return;
    const c = f.cand.filter(x => !f.out.includes(x));
    open(`<h2>答えに話しかける</h2><p class="note">隠れている最後の1体に、1回だけ聞ける</p><div class="col"><button class="b" data-a="finAsk" data-k="hint">ヒントちょうだい</button>${c.map(x => `<button class="b" data-a="finAsk" data-k="you" data-id="${x}">お前は${BY[base(x)].name}か？</button>`).join('')}<button class="b" data-a="finAsk" data-k="say">何か言ってよ</button></div>`);
  }
  function finAsk(k, id) {
    close(); const f = G && G.fin; if (!f || f.talked) return; f.talked = 1; keep(); const b0 = $('[data-a=finTalk]'); if (b0) b0.remove(); const me = base(f.id), g = G, liar = LIAR.includes(me), dodge = DODGE.includes(me);
    const q = k === 'hint' ? 'ヒントちょうだい' : k === 'you' ? `お前は${BY[base(id)].name}か？` : '何か言ってよ';
    let a, v;
    if (k === 'you') { const yes = base(id) === me; if (dodge) [a, v] = ['さあね', 'z.saa']; else [a, v] = (yes !== liar) ? ['はい', 'z.yes'] : ['いいえ', 'z.no']; }
    else if (k === 'hint') { if (dodge) [a, v] = ['ヒミツだよ', 'z.himitsu']; else { const others = f.cand.map(base).filter(x => x !== me), who = liar && others.length ? pick(others) : me, h = hintLine(who); a = h.t; v = 'z.hm'; } }
    else [a, v] = pick([['ふふふ…', 'z.fufu'], ['知らないなあ', 'z.shiran'], ['ヒミツだよ', 'z.himitsu']]);
    cap1('a', q); Promise.resolve(Voice.say('a.t.hint')).then(() => sleep(900)).then(() => { if (G !== g) return; cap1('c', `？？？「${a}」`); Voice.say(v, .95); if (k === 'hint' && v === 'z.hm') { const m = $('#mut'); if (m) m.textContent = '？？？：' + a; } });
  }
  const hamBtn = () => { const b = $('.ham1'); if (b) { const n = hamLeft(); b.disabled = !n; b.querySelector('b').textContent = n; } };
  /* ---------- CPUのライバル（1人用：交代で答える。殴る・ハンマー・あおる） ---------- */
  // エモート：長押し（またはタップ）で輪っかのメニュー。ダンス・あおり・リアクション・ネタ
  const EMO = [['dance', 'くねくね<br>ダンス'], ['disco', 'ディスコ'], ['taunt', 'おしり<br>ふりふり'], ['lol', '指さし<br>笑い'], ['cry', '泣く'], ['cheer', 'ガッツ<br>ポーズ'], ['skel', '骸骨<br>ダンス'], ['spin', 'くるくる']];
  const EMO_T = { dance: 'フゥー！', disco: 'イェーイ！', taunt: 'ほれほれ～！', lol: 'あはははは！', cry: 'うえーん！', cheer: 'よっしゃー！', skel: 'カタカタカタ！', spin: 'ぐるぐる～！' };
  let emoAt = 0;
  function emote(k) { const r = $('.emoRing'); if (r) r.hidden = true; if (!EMO_T[k] || Date.now() - emoAt < 2900 || !G) return; if (!View3D.emote(k)) return; emoAt = Date.now(); cap1('a', EMO_T[k]); Voice.say('a.em.' + k); if (G.mode === 3) On.emote(k); }
  function emoteBy(k, who) { if (!EMO_T[k]) return; View3D.emoteBy(k); const c = $('#cap'); if (c) { c.innerHTML = ''; const sp = document.createElement('span'); sp.className = 'c'; sp.textContent = `${who}「${EMO_T[k]}」`; c.append(sp); capOff(); } }
  const ASK = { hint: 'ヒントちょうだい', ask: '答え教えてよ', rich: 'めっちゃ金持ちだよ', wait: 'ちょっと待って', nice: 'ナイス！', hard: 'むずすぎ！', got: 'わかったかも', uso: 'うそだろ！？', give: '降参…' }, NOPE = { ask: ['教えるわけないでしょ', 'q.noans'], rich: ['お金じゃ教えないよ', 'q.norich'] };
  const TAUNT = { dama: '黙れ！', baka: 'バカ！', doke: 'どけ！', osoi: 'おっそ！', heta: 'へたくそ！', zama: 'ざまあ！' };
  const TALKS = { ...ASK, ...TAUNT };
  let botNow = false, botBusy = false, botSkin = null;
  const cap1 = (who, t) => { if (who === 'c' && G && G.duel && $('.stage.fp')) View3D.talk(); const c = $('#cap'); if (c) { c.innerHTML = capHtml(who, t); capOff(); } };   // 自分の画面だけに字幕   // CPUが置いている間だけ true（番のチェックを通す）
  const myT = () => botNow || On.myTurn() && !(G && G.bot && G.bot.turn) && !(G && G.duel && (G.duel.turn || G.duel.view || G.duel.wait));
  const botKey = () => `${G.rows.length}:${G.top ? G.top.rows.length : 0}:${G.fin ? G.fin.out.length : 0}:${G.bot.turn}`;
  const hamLeft = () => !G ? 0 : G.bot ? (G.bot.turn || G.done ? 0 : G.bot.hk === botKey() ? 2 - G.bot.hn : 2) : On.hamLeft();
  const sleep = ms => new Promise(ok => setTimeout(ok, ms));
  function botSays(k) { if (!TAUNT[k]) return; cap1('c', 'CPU「' + TAUNT[k] + '」'); Voice.say('c.t.' + k); }
  function punch(d) {   // タップした相手を殴る（d：飛ばす向き）
    if (!G || !G.bot) return On.punch(d);
    if (G.done || View3D.flat) return; snd('tap');
    View3D.botKnock(d); snd('brk'); if (Math.random() < .3) later(() => botSays(pick(['baka', 'doke'])), 700);
  }
  function hammer() {
    if (!G || !G.bot) return On.hammer();
    if (!hamLeft() || View3D.flat) return; const k = botKey(); if (G.bot.hk !== k) { G.bot.hk = k; G.bot.hn = 0; }
    if (!View3D.hammer(2500)) return; G.bot.hn++; snd('brk'); cap1('a', '＊ハンマー＊<br>黙れ！'); Voice.say('a.t.dama');
  }
  // 前の答えから、マスごとに置くキャラを考える（はずれた場所には置かない。「あるけどそこじゃない」は別のマスへ）
  function botGuess(rows = G.rows, slots = G.slots) {
    const n = slots.length, no = Array.from({ length: n }, () => new Set()), have = new Set(), out = new Set();
    rows.forEach(r => r.g.forEach((x, i) => { if (!x) return; const m = r.r.marks[i], b = base(x); if (m === 'hit' || m === 'semi') return; no[i].add(b); if (m === 'near') have.add(b); }));
    rows.forEach(r => r.g.forEach((x, i) => { if (x && r.r.marks[i] === 'miss' && !have.has(base(x))) out.add(base(x)); }));
    const pool = [...new Set(G.pool.map(base))].filter(x => x !== 'hamster');
    return slots.map((_, i) => {
      const h = [...have].filter(x => !no[i].has(x)), ok = pool.filter(x => !no[i].has(x) && !out.has(x));
      return h.length && Math.random() < .8 ? pick(h) : pick(Math.random() < .25 ? pool.filter(x => !no[i].has(x)) : ok.length ? ok : pool);
    });
  }
  async function botPlay(b) {
    const g = G, alive = () => G === g && !G.done && scr === 'game' && b.turn === 1 && !busy;
    const free = async () => { while (G === g && View3D.botFlat) await sleep(300); };
    await sleep(500 + rand(400)); await free(); while (G === g && (View3D.busy || Voice.left() > 100)) await sleep(200); if (!alive()) return;   // 出題者が壊し終わって、話し終わるまで待つ
    if (View3D.botHit < 4 && !View3D.flat && b.hk2 !== botKey()) { b.hk2 = botKey(); View3D.squash(2500); snd('brk'); botSays('dama'); await sleep(900); }   // じゃまされていたら、ハンマーでつぶし返す
    if (G.fin) {
      const f = G.fin; View3D.botGo('boss'); await sleep(1200); await free(); if (!alive()) return;
      // CPUが当てる理由の一言はなし（いらない）
      if (f.semi || !f.cur) { const c = f.cand.filter(x => !f.out.includes(base(x)) && x !== 'hamster'); botNow = true; put(0, f.semi ? f.cur : pick(c.length ? c : f.cand)); botNow = false; if (G !== g || G.done) return; }
      await sleep(500); if (!alive()) return; if (f.cur) { cap1('c', `CPU「${BY[base(f.cur)].name}だ！」`); Voice.say('c.n.' + base(f.cur)); await sleep(1300); if (!alive()) return; }   // CPUが何と言ったかをはっきり
      botNow = true; submit(true); botNow = false; View3D.botGo(null); return;
    }
    const fs = G.slots.map((x, i) => i).filter(i => semi(i) && base(G.slots[i]) === 'subscribity');   // 登録忘れ：先に全部登録して番を終える
    if (fs.length) { for (const i of fs) { await free(); if (G !== g || G.done) return; View3D.botGo(i); await sleep(700); if (G !== g || G.done) return; botNow = true; put(i, G.slots[i]); botNow = false; await sleep(400); while (busy && G === g) await sleep(200); } View3D.botGo(null); return; }
    const want = botGuess();
    if (G.rule === 'diet' && !b.sniffed && G.rows.length && Math.random() < .55) {   // ダイエット回：CPUも1ゲームに1回、においで当てる
      const left = G.ans.map((x, i) => i).filter(i => G.ans[i] && !kept(i));
      if (left.length) { b.sniffed = true; keep(); const id = base(G.ans[pick(left)]), at = left.filter(i => base(G.ans[i]) === id);
        cap1('c', `CPU「クンクン…<br>${at.map(i => i + 1).join('・')}マス目は${BY[id].name}だ！」`); Voice.say('o.smell'); Voice.say('o.x.' + id); await sleep(2300); if (!alive()) return;
        at.forEach(i => { want[i] = G.ans[i]; }); }
    }
    for (let i = 0; i < G.slots.length; i++) {
      if (kept(i)) continue; await free(); if (!alive()) return;
      View3D.botGo(i); await sleep(380); if (!alive()) return;
      botNow = true; put(i, semi(i) ? G.slots[i] : want[i]); botNow = false; await sleep(110);
    }
    View3D.botGo(null); await sleep(350); while (G === g && Voice.left() > 100) await sleep(150); if (!alive()) return; botNow = true; submit(true); botNow = false;
  }
  /* ---------- 対面（CPUと、お互いに出題して当て合う。交代で聞く。相手の聞いたものは自分で壊して返す） ---------- */
  function duelSet(lv, on) {
    stop(); T = { lv, duel: on ? 'on' : 1, round: 1, moves: [0, 0] }; G = newGame(2, lv, null); G.ans = null; G.slots = stars(G.slots.length);
    const who = on ? '相手' : 'CPU'; show('set', head('あなたの答え', `${who}と対面`) + `<div class="say"><div class="who">${SHELF}</div><p>${who}に当てさせる答えを並べてね</p></div><div class="shelf"><p class="empty">あなたの答えは足もとに置かれる<br>${who}が聞いてきたら、ちがうのを壊して返す</p></div>` + comp('決定', 'hide', 'おまかせ', 'auto'), 'game');
  }
  function duelGo() {
    const lv = T.lv, mine = G.slots.slice(), mv = G.v.slice();
    if (T.duel === 'on') { T.mine = { a: mine, v: mv }; On.duelSend({ t: 'dset', a: mine, v: mv }); if (T.their) return duelStart(); show('onwait', head('あなたの答え', '対面') + `<div class="mid"><div class="pic">${svg('gaiety')}</div><p class="big">相手が答えを<br>並べています</p></div>`); return; }
    T = null; G = newGame(1, lv, makeAnswer(poolOf(lv), LEVELS[lv].n)); G.free = true;
    G.duel = { mine, mv, turn: 0, view: 0, bad: [], op: { kept: [], rows: [] } }; G.say = 'さあ、勝負！'; keep(); opening(); game();
  }
  // オンラインの対面：相手の答えが届いた
  function duelSetBy(a, v) { if (!T || T.duel !== 'on') return; T.their = { a, v }; if (T.mine) duelStart(); }
  function duelStart() {
    const t = T; T = null; G = newGame(1, t.lv, t.their.a, t.their.v); G.free = true;
    G.duel = { on: true, mine: t.mine.a, mv: t.mine.v, turn: On.duelFirst() ? 0 : 1, view: 0, bad: [], op: { kept: [], rows: [] } }; G.say = 'さあ、勝負！'; opening(); game();
  }
  // 相手が聞いてきた（こちらで壊して返す）
  function duelAskBy(g, v) {
    if (G && G.duel) { G.duel.live = null; G.duel.liveV = null; }   // 聞かれたら、置いている途中の表示は消す
    const D = G && G.duel; if (!D || !D.on || D.view || G.done || !Array.isArray(g) || g.length !== D.mine.length) return;
    duelAsk(g.map(x => x && BY[x] ? x : null), v);
  }
  // こちらが聞いたものを、相手が壊して返した
  function duelReplyBy() { const D = G && G.duel; if (!D || !D.on || !D.wait) return; D.wait = false; botNow = true; submit(true); botNow = false; }
  // CPUの番：こちらの答えを当てに来る。上の段にCPUの予想を出し、ちがうのを自分で壊す
  // 3D の自分の陣地：聞かれている間は相手の予想（ちがうのは赤）、ふだんは相手が当てたものだけ
  const duel3 = () => { const D = G.duel, sw = D.view && D.swap; return { view: !!D.view && !sw, opp: D.mine.map((id, i) => ({ id, v: D.mv[i] })), ans: D.mine.map((id, i) => ({ id, v: D.mv[i] })), row: D.view && !sw ? D.ask.map((id, i) => id ? { id, v: D.askV[i], bad: D.bad.includes(i) } : null) : D.mine.map((id, i) => D.op.kept[i] ? { id, v: D.mv[i] } : D.live && D.live[i] ? { id: D.live[i], v: D.liveV ? D.liveV[i] : 0 } : null) }; };   // live：オンラインの相手が置いている途中
  function duelAsk(given, gv) {
    { const D0 = G.duel, o0 = D0.op, l0 = o0.rows[o0.rows.length - 1], si = !given && l0 ? l0.g.findIndex((x, i) => x && l0.r.marks[i] === 'semi' && base(x) === 'subscribity' && !o0.kept[i]) : -1;
      if (si >= 0) { l0.g.forEach((x, i) => { if (x && l0.r.marks[i] === 'semi' && base(x) === 'subscribity') o0.kept[i] = true; }); View3D.oppHit(); D0.turn = 0; const b = Math.random() < .5; cap1('c', `CPU「${b ? 'バーン！！' : 'ドッカーン！！'}」`); Voice.say(b ? 'c.ban' : 'c.dokkan'); snd('brk'); stage(); return; } }   // CPUの登録忘れ：登録したら番が終わる
    const D = G.duel, o = D.op, n = D.mine.length, want = given || botGuess(o.rows, D.mine);
    const last = o.rows[o.rows.length - 1], g = given ? given.slice() : D.mine.map((x, i) => o.kept[i] ? x : last && last.r.marks[i] === 'semi' ? other(last.g[i]) : want[i]), r = judge(D.mine, g);   // 惜しかったら切りかえる
    D.askG = g; D.ask = g.slice(); D.askV = g.map((_, i) => o.kept[i] ? D.mv[i] : gv && Number.isInteger(gv[i]) ? Math.abs(gv[i]) % VARIANTS : rand(VARIANTS)); D.view = 1; D.swap = !on3();
    if (D.swap) D.save = { slots: G.slots, v: G.v, kept: G.kept, semi: G.semi };
    D.bad = g.map((x, i) => i).filter(i => g[i] && !o.kept[i] && r.marks[i] !== 'hit' && r.marks[i] !== 'semi');
    if (D.swap) { G.slots = g.slice(); G.v = D.askV.slice(); G.kept = o.kept.slice(); G.semi = []; }
    const who = D.on ? '相手' : 'CPU', put = g.map((x, i) => x && !o.kept[i] ? i : -1).filter(i => i >= 0);
    if (!D.on) {   // CPU：名前を言いながら1つずつ置く（言い終わるまで壊せない）。前の声が終わってから
      D.ask = g.map((x, i) => o.kept[i] ? x : null); D.lock = true; stage(); const gg = G;
      put.reduce((p, i) => p.then(() => { if (G !== gg) return; D.ask[i] = g[i]; v3(); snd('put'); View3D.oppHit(); cap1('c', `${who}「${BY[base(g[i])].name}」`); return Promise.resolve(Voice.say('c.n.' + base(g[i]))).then(d => sleep(Math.max(380, (d || .4) * 1000))); }), sleep(Voice.left() + 500))
        .then(() => { if (G !== gg) return; D.lock = false; goBtn(); if (!D.bad.length) later(duelDone, 700); });
      return;
    }
    snd('go'); stage(); caption('a', who + '「' + put.map(i => BY[base(g[i])].name).slice(0, 3).join('、') + '…？」');
    if (!D.bad.length) later(duelDone, 900);
    const lim = On.M && On.M.cfg && On.M.cfg.limit, gg = G, row = o.rows.length;   // 対面：返事の時間が過ぎたら代わりに壊す
    if (lim && D.bad.length) later(() => { if (G !== gg || !D.view || o.rows.length !== row || !D.bad.length) return; D.lock = false; busy = false; D.bad.slice().forEach(i => duelHit(i)); }, lim * 1000);
  }
  // ヒント：聞かれた人が「教える／教えない」を選ぶ。CPUは気まぐれ
  // 定番と TikTok系は、言われてすぐ思いうかぶヒント。ほかは説明の最初の文か意味から
  const HINT = {
    verity: ['めっちゃ正直', '黄色くて胸にチェック', 'うそがつけない'], falsity: ['鼻がのびる', 'うそつき', '言うことが全部逆'], cruelty: ['いつも怒ってる', '赤くて頭から湯気', '近づくと危ない'],
    lovity: ['ピンクでリボン', 'だれでも大好き', 'めっちゃかわいい'], curiosity: ['寝ぐせがはてなマーク', '何でも聞いてくる', '知りたがり'], calamity: ['雨雲をつれてる', '通ったあと何も残らない', 'めっちゃ不吉'],
    manipulity: ['人をあやつる', '気づいたらあやつられてる', '黒幕っぽい'], eclipsity: ['太陽をかくす', '昼を夜にする', '日食'], gaiety: ['めっちゃカラフル', '虹色', 'いつも陽気'],
    obesity: ['食べ物にくわしい', 'ナプキンしてる', 'ふくよか'], moggity: ['あごがすごい', '顔の圧が強い', 'あごのラインで勝負'], speedity: ['めっちゃ速い', '止まれない', 'いつも走ってる'],
    nerdity: ['オタク', '語りだすと3時間', 'くわしすぎる'], goddity: ['まぶしい', '神っぽい', '直視できない'], angelity: ['羽がある', '天使っぽい', '小さい羽で飛ぶ'],
    stupidity: ['何も考えてない', 'プロペラの帽子', 'おバカ'], kawaiity: ['めっちゃかわいい', 'キラキラの目', 'ピンクでほっぺが赤い'], subscribity: ['赤い', '登録すると白くなる', '登録してほしがってる']
  };
  // 型2：話し手（出題者）が、回答者自身の特徴にからめて言うヒント（動画「バカだし」「可愛いし」「お前見りゃわかんだろ」）
  const SELF = {
    stupidity: 'お前みたいなバカだよ', kawaiity: 'お前みたいにかわいいやつだよ', obesity: 'お前見りゃわかんだろ', nerdity: 'お前みたいなオタクだよ', speedity: 'お前みたいにせっかちなやつだよ',
    cruelty: 'お前みたいに怒りっぽいやつだよ', falsity: 'お前みたいなうそつきだよ', verity: 'お前とちがって正直なやつだよ', curiosity: 'お前みたいな知りたがりだよ', lovity: 'お前のことが大好きなやつだよ',
    gaiety: 'お前みたいに陽気なやつだよ', gymity: 'お前とちがって強いやつだよ', moggity: 'お前とちがってあごがすごいやつだよ', timidity: 'お前みたいにビビりなやつだよ', anxiety: 'お前みたいに心配性なやつだよ',
    vanity: 'お前みたいなナルシストだよ', celebrity: 'お前とちがって有名なやつだよ', maturity: 'お前とちがって大人なやつだよ', hilarity: 'お前みたいにうるさいやつだよ', likity: 'お前が好きだ', copity: 'お前をつかまえるやつだよ', sussity: 'お前みたいにあやしいやつだよ'
  };
  // 型4：外れを返すとき「違うけど、〇〇だね」。置いたキャラと残りの答えの共通点（なければ同じ分類）
  const TRAIT = { rich: ['金持ちだね', 'celebrity nobility royalty goddity popularity'], cute: ['かわいいね', 'lovity kawaiity likity'], scary: ['こわいやつだね', 'cruelty brutality atrocity calamity notoriety'], truth: ['うそとほんとのやつだね', 'verity falsity sincerity reality'], fast: ['速いね', 'speedity velocity'], shiny: ['光ってるね', 'luminosity goddity angelity eclipsity electricity'], strong: ['体がすごいね', 'gymity vitality obesity density moggity robesity cruelbesity gaybesity falsbesity subbesity babycruelbesity mrbesity'], spooky: ['こわいね', 'pumpkinity zombity ghostity calamity'], baby: ['ちっちゃいね', 'babyty babycruelbesity brevity'] };
  const CATW = { hallo: 'ハロウィンっぽいね', besity: '太ってるね', shape: '形のやつだね', base: '定番だね', tok: 'TikTokっぽいね', movie: '動画に出てたね', orig: '限定のやつだね', mind: '性格のやつだね', body: '体のやつだね', sci: '理科っぽいね', soc: '社会のやつだね', play: '遊びのやつだね', food: '食べ物だね' };
  function closeTo(put, left) {
    for (const [k, [, ids]] of Object.entries(TRAIT)) { const l = ids.split(' '); if (put.some(x => l.includes(x)) && left.some(x => l.includes(x))) return k; }
    const c = put.map(x => BY[x].cat).find(c => left.some(x => BY[x].cat === c)); return c || null;
  }
  const PART = { hantai: '反対だね！', chikai: '近い！', niteru: '似てるけど、違う', chotto: 'ちょっと正解！', hanbun: '半分しか合ってないじゃん', nani: '何を当ててんの？', fusei: 'それ不正解だよ', attenai: '合ってない、それ', ikkomo: '一個も合ってないじゃん！', futatsu: '二つ正解', kokoja: 'そう、ここじゃない', magyaku: 'それ、真逆だよ' };
  const closeText = k => '違うけど、' + (TRAIT[k] ? TRAIT[k][0] : CATW[k]);
  // ヒントのセリフ：半分は色のヒント（色のヒントがないキャラはほかから）。声つき
  function hintLine(id) {
    const L = (window.HINTS || {})[id] || [], col = L.map((x, n) => n).filter(n => L[n][0]), etc = L.map((x, n) => n).filter(n => !L[n][0]);
    if (!L.length) { const c = BY[id]; return { t: Math.random() < .5 ? c.desc.split('。')[0] : `意味は「${c.mean}」`, id, n: -1 }; }
    const n = col.length && (!etc.length || Math.random() < .5) ? pick(col) : pick(etc); return { t: L[n][1], id, n };
  }
  const hintKey = (h, who) => h.n < 0 ? '' : `${who}.hint.${h.id}.${h.n}`;
  function hintsFor(ans, kept) { const ids = [...new Set(ans.filter((x, i) => x && !(kept && kept[i])).map(base))]; return ids.slice(0, 3).map(hintLine); }
  function duelHintAsk() {
    const D = G.duel, g = G; if (D.on) return On.duelSend({ t: 'dh' });
    later(() => { if (G !== g) return; if (Math.random() < .5) { const z = Math.random() < .5; cap1('c', z ? 'CPU「ズルすんな！！」' : 'CPU「やだね！」'); Voice.say(z ? 'c.zurusuna' : 'c.t.nope'); return; } const h = hintPick(G.ans, G.kept, 'c'); if (h.pre) talks([['c', 'CPU「しかたないなあ」', 'c.t.hintok'], ['c', `CPU「${h.t}」`, h.k, 1]], g); else talks([['c', `CPU「${h.t}」`, h.v, 1]], g); }, Voice.left() + 600);
  }
  // ひとり・CPUライバル：出題者にヒントを頼む。型5（素直にはくれない）か、型1・型2のヒント。1段で1回まで
  function hintPick(ans, kept, who) {
    const left = [...new Set(ans.filter((x, i) => x && !(kept && kept[i])).map(base))], self = left.filter(x => SELF[x]);
    if (self.length && Math.random() < .5) { const id = pick(self); return { t: SELF[id], v: who + '.self.' + id }; }
    const hs = hintsFor(ans, kept); if (!hs.length) return { t: 'ズルすんな！！', v: who === 'q' ? 'q.zurusuna' : 'c.zurusuna' };   /* もう当てていて教えることがない */
    const h = pick(hs); return { t: h.t, v: who === 'q' ? 'q.shikata' : 'c.t.hintok', k: hintKey(h, who), pre: true };
  }
  function soloHintAsk(k) {
    const g = G, row = G.rows.length + (G.top ? 100 : 0) + (G.fin ? 1000 + G.fin.out.length : 0), sub = who1() === 'subscribity' && !G.hint && !G.bot;
    const hk = G.host && HOSTS[G.host] && HOSTS[G.host].hint;
    if (hk === 'no' || hk === 'hungry' && Math.random() < .5) { later(() => { if (G === g) talks([['q', hk === 'no' ? '自分で考えな' : 'おなかすいて考えられない', hk === 'no' ? 'q.h.cruel' : 'q.h.obe']], g); }, 1300); return; }   // 意地悪：教えない
    if (hk === 'lie' && !G.fin) { later(() => { if (G !== g) return; const no = pick(G.pool.filter(x => !G.ans.map(base).includes(base(x)) && x !== 'hamster')) || 'verity', h = hintPick([no], null, 'q'); keep(); talks([['q', h.t, h.k || h.v, 1]], g); }, 1300); return; }   // うそのヒント
    const lines = G.hinted === row && hk !== 'kind' || hk !== 'kind' && Math.random() < .35 ? (sub && Math.random() < .5 ? [['q', 'ズルすんな！！', 'q.zurusuna'], ['h', 'サブスクライビティ「登録してくれたらな」', 'h.if']] : [['q', k === 'ask' ? '教えるわけないでしょ' : 'ズルすんな！！', k === 'ask' ? 'q.noans' : 'q.zurusuna']]) : null;
    later(() => {
      if (G !== g) return; if (lines) return talks(lines, g);
      if (G.fin) { G.hinted = row; const h = hintLine(base(G.fin.id)), k1 = hintKey(h, 'q'); return talks([['q', 'しかたないなあ', 'q.shikata'], ['q', h.t, k1, 1]], g); }   /* 隣の部屋：最後の1体のヒント */
      G.hinted = row; const h = hintPick(G.ans, G.kept, 'q'); keep();
      talks(h.pre ? [['q', 'しかたないなあ', 'q.shikata'], ['q', h.t, h.k, 1]] : [['q', h.t, h.v, /ズル/.test(h.t) ? 0 : 1]], g).then(() => { if (G === g && $('#mut')) $('#mut').textContent = 'ヒント：' + h.t; });
    }, Voice.left() + 700);
  }
  // 相手（CPUやオンラインの相手）にヒントを頼まれた：自分の答えから選んで教えるか、教えない
  function duelHintBy() {
    const D = G && G.duel; if (!D) return; const hs = hintsFor(D.mine, D.op.kept);
    open(`<h2>${D.on ? '相手' : 'CPU'}がヒントをほしがっています</h2><p class="note">あなたの答えのヒント。教えるかどうか選んでね</p><div class="col">${hs.map((h, i) => `<button class="b" data-a="hintGive" data-k="${i}">${h.t}</button>`).join('')}<button class="b warn" data-a="hintGive" data-k="no">教えない</button></div>`);
    D.hs = hs;
  }
  function duelHintGive(k) {
    const D = G && G.duel; close(); if (!D) return; const h = k === 'no' ? null : D.hs && D.hs[+k] && D.hs[+k].t;
    cap1('q', h ? `あなた「${h}」` : 'あなた「教えないよ」'); if (D.on) On.duelSend({ t: 'dht', x: h || '' });
  }
  // 決着：「そこまで！〇〇の勝ち！」
  const CR = { yoshi: 'よし！', kita: 'きた！', maji: 'マジか。', e: 'え？', nande: 'なんで！？' };
  function duelEnd(win) {
    if (win && !G.duel.on && !G.zuru && Math.random() < .5) { G.zuru = 1; const g = G; return talks([['c', 'CPU「ズルしてるからだ。」', 'c.zuru1'], ['c', 'CPU「ズルしたじゃん！」', 'c.zuru2']], g).then(() => { if (G === g) duelEnd(true); }); }   // CPUの負けおしみ
    const D = G.duel, g = G, who = win ? 'you' : D.on ? 'opp' : 'cpu'; busy = true; lock(); snd(win ? 'win' : 'lose'); if (win) confetti();
    caption('q', `そこまで！<br>${win ? 'あなた' : D.on ? '相手' : 'CPU'}の勝ち！`);
    Promise.resolve(Voice.say('q.end')).then(d => sleep(Math.max(300, (d || .6) * 1000))).then(() => G === g && Voice.say('q.winby.' + who)).then(d => sleep(Math.max(1400, (d || 1) * 1000 + 900, Voice.left() + 700))).then(() => { if (G === g) result(); });   /* 前の声が残っていても「〇〇の勝ち！」を言い終わってから結果へ */
  }
  function duelHit(i) {
    const D = G.duel; if (!D.view || busy || D.lock) return;
    if (!D.bad.includes(i)) { snd('tap'); return; }
    D.bad = D.bad.filter(x => x !== i); if (D.swap) G.slots[i] = null; else D.ask[i] = null; if (on3()) View3D.crack(i); else snd('brk');
    const el = document.querySelector(`.slot[data-i="${i}"]`); if (el) { el.innerHTML = ''; el.classList.remove('bad'); el.classList.add('empty'); }
    v3(); goBtn(); if (!D.bad.length) later(duelDone, 500);
  }
  function duelDone() {
    const D = G.duel; if (!D || !D.view) return; const o = D.op, g = D.askG || D.ask, r = judge(D.mine, g), rep = reply(D.mine, g, o.kept.map(Boolean));
    const subMiss = g.some((x, i) => x && r.marks[i] === 'semi' && base(x) === 'subscribity');   // 相手の登録忘れ：もう一度相手の番
    o.rows.push({ g, r }); o.kept = r.marks.map((m, i) => m === 'hit'); D.view = 0; D.turn = subMiss ? 1 : 0; if (D.on) On.duelSend({ t: 'dr' });
    const t = talk(rep, rep.id ? BY[rep.id].name : rep.n);
    if (r.win) { D.lost = true; if (D.swap) Object.assign(G, D.save); finish(false); stage(); return duelEnd(false); }
    if (D.swap) Object.assign(G, D.save); D.save = null; stage(); if (subMiss) { caption('h', 'サブスクライビティ「登録、忘れてるよ！」'); const fg = G; Promise.resolve(Voice.say('h.forgot')).then(d => sleep(Math.max(700, (d || 1) * 1000) + 300)).then(() => { if (G !== fg || D.on) return; g.forEach((x, i) => { if (x && r.marks[i] === 'semi' && base(x) === 'subscribity') o.kept[i] = true; }); View3D.oppHit(); const b = Math.random() < .5; cap1('c', `CPU「${b ? 'バーン！！' : 'ドッカーン！！'}」`); Voice.say(b ? 'c.ban' : 'c.dokkan'); snd('brk'); D.turn = 0; stage(); }); } else { cap1('a', `あなた「${t}」`); const rg = G; Promise.resolve(Voice.say('a.rep.' + rep.key + (rep.id ? '.' + rep.id : rep.n ? '.' + rep.n : ''))).then(d => sleep(Math.max(500, (d || .6) * 1000) + 350)).then(() => { if (G !== rg || D.on) return; const rk = pick(r.hit > o.rows.length - 1 && rep.key !== 'zero' ? ['yoshi', 'kita'] : ['maji', 'e', 'nande']); cap1('c', `CPU「${CR[rk]}」`); Voice.say('c.r.' + rk); }); }   // 返事は壊した自分が言う。CPUがひとこと
  }
  setInterval(() => {
    if (G && G.duel && !G.duel.on && scr === 'game' && G.duel.turn === 1 && !G.duel.view && !busy && !botBusy && !G.done) { botBusy = true; const g = G; const go = () => { if (G === g && Voice.left() > 100) return later(go, Voice.left() + 250); botBusy = false; if (G === g && G.duel.turn === 1 && !G.duel.view && !busy && !G.done) { if (G.duel.op.rows.length > 1 && Math.random() < .15 && !G.duel.asked) { G.duel.asked = 1; cap1('c', 'CPU「ヒントちょうだい」'); Voice.say('c.t.hint'); return later(duelHintBy, 900); } G.duel.asked = 0; duelAsk(); } }; later(go, 1400); }   // 相手（出題者）が話し終わってから聞く
  }, 400);
  setInterval(() => {
    if (!G || !G.bot || scr !== 'game') return; const b = G.bot;
    if (on3()) { if (!botSkin) botSkin = Skin.get({ kind: 'set', n: S.skin.a && S.skin.a.kind === 'set' && S.skin.a.n === 3 ? 4 : 3 }, 'a'); View3D.bot(diet() ? obesSkin() : botSkin, b.far); View3D.botAggro = b.hit !== false && !b.turn && !busy && !G.done && !toNext(); }
    hamBtn(); if (b.turn !== 1 || busy || G.done || botBusy || G.chant) return;
    if (toNext()) { if (!b.go) { b.go = 1; later(() => { if (G && G.bot === b && toNext()) View3D.enter(); }, 1500); } return; }   // CPUの番：隣の部屋へ入る
    botBusy = true; botPlay(b).finally(() => { botBusy = false; botNow = false; });
  }, 350);
  View3D.onBotPunch = () => { if (Math.random() < .35) botSays(pick(['doke', 'osoi', 'heta', 'baka'])); };
  const toNext = () => !!(G.fin && scr === 'game' && !$('.stage.boss'));   // 全部当てて、隣の部屋へ向かうところ
  const FP = (n, cls, slots, name0, name = G && G.duel ? (G.duel.on ? '相手' : 'CPU') : name0) => `<div class="stage fp ${cls}" id="stage" style="--n:${n}"><span class="tag">${name}</span>${slots}${helper()}<button class="goto" data-a="next" hidden></button><div class="stick" aria-hidden="true"><i></i></div><button class="round jump1" aria-label="ジャンプ">ジャンプ</button><button class="round emo1" data-a="emo1" aria-label="エモート">エモート</button><div class="emoRing" hidden>${EMO.map(([k, t], i) => `<button data-a="emo" data-k="${k}" style="--a:${i * 45}deg">${t}</button>`).join('')}</div><button class="cam1" data-a="cam1" aria-label="視点の切りかえ">${View3D.tps ? '三人称' : '一人称'}</button>${fight()}${sniffBtn()}${talkBtn()}<div class="cross"></div><div class="cap" id="cap" aria-live="polite"></div></div>`;
  function enter(gone) { const el = $('#stage'); if (!el.classList.contains('fp')) return; View3D.calm(); View3D.mount(el); v3(true); if (gone && gone.length) View3D.breaks(gone); }
  function caption(who, t) { if (who === 'q' && G && G.host && HOSTS[G.host] && typeof t === 'string' && t !== HOSTS[G.host].hi) t = HOSTS[G.host].tone(t); if (G && G.mode === 3) On.cap(who, t); if ($('.stage.fp') && (G && G.duel ? who === 'c' : who === 'q')) View3D.talk(); const c = $('#cap'); if (c) { c.innerHTML = capHtml(who, t); capOff(); } }
  let hintHold = null; const capHtml = (who, t) => (hintHold && Date.now() < hintHold.until ? `<span class="${hintHold.who} hold">ヒント：${hintHold.t.replace(/<br>/g, '')}</span>` : '') + `<span class="${who}">${t}</span>`;   /* ヒントは少しのあいだ字幕に残す（置いたブロックの名前で消えないように） */
  const holdHint = (who, t) => { hintHold = { who, t, until: Date.now() + Math.max(7000, t.length * 300) }; };
  // 字幕はしばらくしたら消す（新しい字幕が出たら、その分だけ延びる）
  let capT = 0; const capOff = () => { clearTimeout(capT); const c = $('#cap'), h = c && c.innerHTML; capT = setTimeout(() => { const d = $('#cap'); if (d && d.innerHTML === h) d.innerHTML = ''; }, Math.max(2600, (c ? c.textContent.length : 0) * 160, hintHold ? hintHold.until - Date.now() : 0)); };
  function walk(i) { pos = i; const hp = $('.stage .helper'); if (hp) hp.classList.toggle('left', !G.fin && i > (G.slots.length - 1) / 2); const m = $('#man'); if (m) { m.style.setProperty('--p', i); m.classList.remove('hop'); void m.offsetWidth; m.classList.add('hop'); } }
  // 助っ人。1ゲームに1回ヒントをくれる。食べ物が出るゲームはオベシティ、ほかは3体のだれか
  const isFood = id => BY[id].cat === 'food' && id !== 'hamster';
  const HELP = {
    subscribity: { call: 'サブスクライビティ<br>ヒントくれよ', v: 'a.help' },   // 2回目のタップで「登録」してからくれる
    verity: { call: 'ヴェリティ<br>ちょっと助けて', v: 'a.help.verity', yes: 'おっけー！', yv: 'h.ok', rate: 1.1 },
    obesity: { call: 'オベシティ<br>教えてくれよ', v: 'a.help.obesity', yes: '腹へったなあ', yv: 'o.ok' },   // 食べ物のヒントが強い
    capity: { call: 'キャピティ<br>ヒントちょうだい？', v: 'a.help.capity', yes: 'もちろん！', yv: 'h.cp.ok' }   // 動画2125：段ごとに1回。たまにバカなヒント→回答者がキャップ没収（その段はヒントなし、次の段で返す）
  };
  const who1 = () => HELP[G.helper] ? G.helper : 'subscribity', face = () => who1() === 'subscribity' && G.hint ? 'subscribed' : who1() === 'capity' && G.capOff ? 'capless' : who1();
  const CP_BAKA = [['絵文字だよ', 'h.cp.b1'], ['えーと、ティだよ', 'h.cp.b2'], ['たぶん、丸いやつだよ', 'h.cp.b3'], ['なんか、いるよ', 'h.cp.b4']];
  const helpTag = () => G.capOff ? '没収中' : G.capDumb ? 'キャップ没収' : G.hint ? (who1() === 'subscribity' ? '登録ずみ' : 'ヒントずみ') : G.ask1 ? '登録する' : 'ヒント';
  const helper = () => G.trio || G.mirror || G.bot || G.duel ? '' : `<button class="helper ${G.ask1 && !G.hint ? 'wait' : ''} ${!G.fin && pos > (G.slots.length - 1) / 2 ? 'left' : ''}" data-a="${G.capDumb && !G.capOff ? 'capoff' : 'help1'}" ${(G.hint && !(G.capDumb && !G.capOff)) || G.capOff || G.done ? 'disabled' : ''} aria-label="${BY[who1()].name}にヒントをもらう"><b>${helpTag()}</b>${svg(face())}</button>`;
  const speak = (who, t) => { if ($('#cap')) caption(who, t); else $('#say').innerHTML = `<span>${t}</span>`; };
  // ヒントを1つ決めて G.hint に入れ、声の名前を返す
  function takeHint() {
    const w = who1(), ob = w === 'obesity', names = c => c.map(x => BY[x].name).join('と');
    if (G.fin) {   // 最後の1体：ちがう候補を消す
      const f = G.fin, me = base(f.id), wrong = f.cand.filter(x => x !== me && !f.out.includes(x)).sort(() => Math.random() - .5);
      if (f.semi) { G.hint = { text: 'タップして切りかえてみて' }; return 'h.flip'; }
      if (!wrong.length) { G.hint = { text: 'もうわかるでしょ' }; return ''; }
      const other1 = wrong.filter(x => isFood(x) !== isFood(me)), smell = ob && isFood(me) && other1.length;
      f.cut = smell ? other1 : ob && isFood(me) ? wrong.slice(0, 3) : wrong.slice(0, ob ? 1 : 2);
      if (f.cut.includes(base(f.cur))) f.cur = null;
      G.hint = { text: smell ? '食べ物のにおいがする！' : f.cut.length > 2 ? 'こいつらはちがうなあ' : names(f.cut) + '<br>はちがうよ' };
      return smell ? 'o.smell' : ob ? 'o.cut' : 'h.cut';
    }
    const seen = G.judge !== 'normal' || movie(), near = [], asked = [], done = [];
    G.rows.forEach(r => r.g.forEach((x, i) => { if (!x) return; const id = base(x), m = r.r.marks[i]; asked.push(id); if (!seen) return; if (m === 'near') near.push(id); if (m === 'hit' || m === 'semi') { done.push(i); if (!movie()) near.push(id); } }));
    const left = G.ans.map((_, i) => i).filter(i => !done.includes(i) && G.ans[i]);
    if (!left.length) { const i = G.semi ? G.semi.indexOf(true) : -1; G.hint = { id: i < 0 ? undefined : base(G.ans[i]), text: 'タップして切りかえてみて' }; return 'h.flip'; }
    if (ob) {
      const f = foodHint(G.ans, left, isFood);
      if (f) { G.hint = { id: f.id, text: `${f.at.map(i => i + 1).join('・')}マス目は${BY[f.id].name}だ！` }; return 'o.x.' + f.id; }
      if (G.pool.some(isFood)) { G.hint = { text: '残りに食べ物はないなあ' }; return 'o.none'; }
      const cat = BY[G.ans[pick(left)]].cat; G.hint = { text: `「${CATS.find(c => c[0] === cat)[1]}」のだれかがいる` }; return 'o.genre';
    }
    const h = makeHint(G.ans, left, near, asked), nm = BY[h.id].name;
    G.hint = { id: h.id, text: h.at == null ? nm + 'がいるよ' : `${h.at + 1}マス目は${nm}だよ` }; return h.at == null ? 'h.in.' + h.id : 'h.at';
  }
  function help1() {
    if (busy || G.hint || G.done || toNext() || G.trio || G.mirror || G.bot || G.duel) return;
    const w = who1(), h = HELP[w], sub = w === 'subscribity';   /* 話している途中の声は切らない（頼む声はそのあとに続く） */
    if (sub && !G.ask1) {   // 1回目：頼むだけ。2回目のタップで登録
      G.ask1 = true; keep(); busy = true; goBtn(); speak('a', h.call);
      Promise.resolve(Voice.say(h.v)).then(d => later(() => { busy = false; goBtn(); $('.helper b').textContent = '登録する'; $('.helper').classList.add('wait'); speak('h', '登録してくれたらな'); Voice.say('h.if'); }, Math.max(1.2, d || 0) * 1000 + 900));   // 間をあけてから
      return;
    }
    let key = takeHint(), t = G.hint.text;
    if (w === 'capity' && !G.fin && Math.random() < .4) { const b = pick(CP_BAKA); t = b[0]; key = b[1]; G.hint = { text: t }; G.capDumb = true; }   // キャピティ：たまにバカなヒント
    G.say = t; keep();   // 先に保存（途中で閉じてもヒントは残る）
    busy = true; goBtn();
    const turn = () => { const b = $('.helper'); b.disabled = !G.capDumb; b.classList.remove('wait'); b.classList.add('ban'); b.innerHTML = `<b>${G.capDumb ? 'ヒントずみ' : helpTag()}</b>${svg(face())}`; };
    const tell = () => {
      busy = false; speak('h', t); if (key) Voice.say(key, key[0] === 'h' ? h.rate : 0); $('#pal').innerHTML = palItems();
      if (G.fin) { const el = document.querySelector('.slot'); if (!G.fin.cur) { el.innerHTML = ''; el.classList.add('empty'); } } else $('#mut').textContent = 'ヒント：' + t;
      goBtn(); if (G.capDumb) { const b = $('.helper'); if (b) { b.dataset.a = 'capoff'; b.disabled = false; b.classList.remove('ban'); b.innerHTML = `<b>${helpTag()}</b>${svg(face())}`; } return; }
      if (Math.random() < .5) { const g = G; later(() => { if (G === g && !G.done) (cap1('q', '＊ズル＊'), sleep(900)).then(() => G === g && talks([Math.random() < .5 ? ['q', 'カンニング手伝うな！', 'q.kanning'] : ['q', 'ズルしてるだろ！', 'q.zurudaro']], g)); }, Math.max(2.2, t.length * .14) * 1000); }   // 型7：ヒント役が教えると、出題者が怒る
    };
    if (sub) { turn(); speak('a', 'ドッカーン！！'); snd('brk'); Voice.say('a.dokkan'); return later(tell, 1000); }
    turn(); speak('a', h.call); const g = G;   // 頼む声→間→「おっけー！」→間→ヒント
    Promise.resolve(Voice.say(h.v)).then(d => wait1(d, 1.6)).then(() => new Promise(ok => later(ok, 900))).then(() => { if (G !== g) return; speak('h', h.yes); return Voice.say(h.yv, h.rate); }).then(d => wait1(d, 1)).then(() => new Promise(ok => later(ok, 1100))).then(() => { if (G === g) tell(); });
  }
  // 状態が2つあるキャラの切りかえ
  const FLIP = { subscribity: ['登録？', '登録解除？', 'a.sub', 'a.unsub'], likity: ['ライク？', 'ライク取り消し？', 'a.like', 'a.unlike'] };
  const subCall = id => { const f = FLIP[base(id)], on = id !== base(id), t = f[on ? 0 : 1]; if ($('#cap')) caption('a', t); else if (scr === 'game') $('#mut').textContent = `「${t}」`; if (scr === 'game') Voice.say(f[on ? 2 : 3]); };
  const repaint = (i, id) => { const el = document.querySelector(`.slot[data-i="${i}"]`); el.innerHTML = svg(id); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); };
  function flip(i) { G.slots[i] = other(G.slots[i]); repaint(i, G.slots[i]); document.querySelector(`.slot[data-i="${i}"]`).setAttribute('aria-label', label(i)); if (G.slots[i] === 'subscribed') dokkan(i); else subCall(G.slots[i]); snd('put'); goBtn(); keep(); }
  // 動画モードで「惜しい」のマスをタップ：登録を切りかえると、その場で正解（手数は使わない）
  // サブスクライビティを登録：「ドッカーン！」と爆発
  function dokkan(i) { const b = Math.random() < .5; caption('a', b ? 'バーン！！' : 'ドッカーン！！'); Voice.say(b ? 'a.r.ban' : 'a.dokkan'); snd('brk'); if (on3()) View3D.boom(i); }
  function fix(i) {
    G.slots[i] = other(G.slots[i]); G.semi[i] = false; G.kept[i] = true;
    const win = G.kept.every(Boolean), two = win && hasUp(), more = win && !two && hasLast(); const rest = G.semi.some(Boolean); G.say = two || more || rest ? '' : win ? LINES.all : '正解だよ！';
    if (two) keep(); else if (more) { makeBoss(); keep(); } else if (win) finish(true); else keep();
    walk(i); repaint(i, G.slots[i]); if (base(G.slots[i]) === 'subscribity') dokkan(i); else subCall(G.slots[i]); snd('put'); busy = true; goBtn();
    if (G.trio && !win && base(G.slots[i]) === 'subscribity' && !G.semi.some((x, j) => x && base(G.slots[j]) === 'subscribity')) tFlip();   // 回答者2人も、全部登録したら交代
    if (G.bot && !win && base(G.slots[i]) === 'subscribity' && !G.semi.some((x, j) => x && base(G.slots[j]) === 'subscribity')) { G.bot.last = G.bot.turn; G.bot.turn ^= 1; }   // 同じ棚：置いた本人がサブスクライビティを全部登録したら交代
    if (G.duel && !win && !G.semi.some((x, j) => x && base(G.slots[j]) === 'subscribity')) { G.duel.turn = 1; if (G.duel.on) On.duelSend({ t: 'dpass', i }); }   // 対面：サブスクライビティを全部登録したら相手の番
    later(() => { busy = false; stage(); if (two || more) return rowDone(two); if (rest && !win) return; snd(win ? 'win' : 'almost'); if (G.duel && !win) { cap1('c', `${G.duel.on ? '相手' : 'CPU'}「正解だよ！」`); Voice.say('c.ok'); } else Voice.say(win ? 'q.all' : 'q.ok'); if (win) wrap(true, false); }, two || more ? Math.max(900, Math.min(3000, Voice.left() + 200)) : 900);   /* 段が終わるときは、今の声（「登録、忘れてるよ！」など）を言い終わってから */
  }
  function unput(i) {
    G.slots[i] = null; const el = document.querySelector(`.slot[data-i="${i}"]`);
    el.innerHTML = ''; el.classList.add('empty'); el.setAttribute('aria-label', label(i)); snd('tap'); goBtn(); tried(); keep();
  }
  // えらんだキャラを前に置いてちがったマスに×を出す
  function tried() { if (G && !G.fin && $('#stage')) document.querySelectorAll('.slot').forEach((el, i) => el.classList.toggle('tried', !G.slots[i] && G.rows.some(r => r.g[i] && base(r.g[i]) === sel && !['hit', 'semi'].includes(r.r.marks[i])))); }
  function askBtn(b) {
    if (G.fin && G.mirror && toNext() && On.myTurn()) { b.disabled = false; b.textContent = 'となりの部屋へ'; return; }
    if (G.fin) { b.disabled = busy || !G.fin.cur; b.textContent = G.fin.semi ? 'タップして切りかえ' : G.fin.cur ? BY[base(G.fin.cur)].name + '？' : 'だれだと思う？'; if (G.fin.semi) b.disabled = true; return; }
    const k = [...new Set(G.slots.filter((x, i) => x && !kept(i) && !semi(i)).map(base))];
    b.disabled = busy || !k.length; b.textContent = k.length > 1 ? 'これで！' : k.length ? BY[k[0]].name + '？' : G.slots.every(Boolean) ? 'タップして切りかえ' : 'マスに置いてね';
  }
  // 「もういない」とわかったキャラは、えらび中から外す（手が進んで描き直すたび）
  function unsel() { try { if (G && G.rule === 'diet' && sel && !isFood(base(sel))) { const f = curPool().find(x => isFood(x)); if (f) sel = f; } if (G && !G.fin && sel && outs().has(sel)) { const o = outs(), c = curPool().find(x => !o.has(x)); if (c) setTimeout(() => { if (G && outs().has(sel)) choose(c); }, 0); } } catch (_) { } }
  const odaiTag = () => { const st = $('#stage'); if (G && G.title && st && !st.querySelector('.odai')) { const d = document.createElement('div'); d.className = 'odai'; d.textContent = G.title; st.append(d); } };
  function stage(isNew) {
    setTimeout(odaiTag, 0);
    unsel();
    const L = LEVELS[G.lv], n = G.slots.length, last = G.rows[G.rows.length - 1], old = isNew && last, was = G.rows.length > 1 ? G.rows[G.rows.length - 2].r.marks : [];
    if (pos >= n) pos = 0;
    const fp = on3(), slots = G.slots.map((x, i) => slotHtml(x, G.v[i], i, old)).join('');
    show('game', head(G.trio ? `${On.turnName()}の番` : G.bot ? `${G.bot.turn ? 'CPU' : 'あなた'}の番` : G.duel ? (G.duel.view ? '聞かれた！ちがうのを壊そう' : `${G.duel.turn ? (G.duel.on ? '相手' : 'CPU') : 'あなた'}の番`) : G.mode === 3 ? '回答者' : G.mode === 2 ? `${guesser()}の番` : L.name, `<button class="log" data-a="log">りれき</button>${G.free ? `${G.rows.length + 1}手目` : `${L.turns === Infinity ? '手数無制限' : `のこり${L.turns - G.rows.length}手`}`}`) +
      (fp ? FP(n, '', slots, G.mode > 1 ? setter() : G.host ? BY[G.host].name : '出題者') : `<div class="stage ${old && last.r.marks.some((m, i) => last.g[i] && m !== 'hit' && m !== 'semi') ? 'swing' : ''}" id="stage" style="--n:${n}">${SCENE}
      <div class="man" id="man" style="--p:${pos}"><b>${G.mode === 2 ? guesser() : 'あなた'}</b>${MAN}<div id="hand">${svg(sel, 0)}</div></div>
      ${helper()}<div class="up">${slots}</div>
      <div class="low">${G.ans.map((x, i) => !x ? '<div class="hole off"></div>' : kept(i) || G.done ? `<div class="hole open ${old && last.r.marks[i] === 'hit' && was[i] !== 'hit' ? 'new' : ''}">${svg(x, G.av[i])}</div>` : '<div class="hole">？</div>').join('')}</div>
      <div class="arm"></div><div class="cap" id="cap" aria-live="polite"></div></div>`) + comp('', 'go', '空きに<br>全部置く', 'reset', null, true), 'game mv');
    enter(old && !last.done ? last.g.map((id, i) => ({ i, id, v: last.v[i] })).filter(x => x.id && !G.slots[x.i] && !(G.broken || []).includes(x.i)) : null);
    if (old && fp) last.r.marks.forEach((m, i) => { if (last.g[i] && !(was[i] === 'hit') && (m === 'hit' || m === 'semi')) View3D.react(i, m === 'hit' ? 'smile' : 'trouble', 2); });   // 20 リアクション顔：当たりは笑顔、登録忘れなど惜しいのは困り顔
    if (G.say) caption('q', G.say); goBtn(); tried();
  }
  function log() { open(`<h2>りれき</h2>${G.rows.length ? `<div class="shelf">${G.rows.map((r, i) => rowHtml(r, i)).join('')}</div>` : '<p>まだ聞いていません。</p>'}<button class="b" data-a="close">とじる</button>`); }

  // 最後の1体：6体の候補から3回以内に当てる。はずすとヒントが増える
  const tFlip = () => { G.trio.turn ^= 1; const a = window.On && On.away ? On.away() : []; if (a.includes(G.trio.ids[G.trio.turn])) G.trio.turn ^= 1; };   // 戻らない人の番は飛ばす
  const TRY = 3, hasLast = () => G.mode === 1 && !G.duel || !!G.last;   // 2人用は、出題者がえらんだ1体（G.last）
  function makeBoss() {
    const all = lastPool(), can = all.filter(x => x !== 'hamster'), rest = can.filter(x => !G.ans.filter(Boolean).map(base).includes(x));
    const id = G.last ? base(G.last) : Math.random() < .2 ? 'subscribity' : pick(rest.length ? rest : can), c = [id];
    if (id !== 'subscribity') c.push('subscribity');
    while (c.length < 6) { const x = pick(all); if (!c.includes(x)) c.push(x); }
    for (let i = 5; i > 0; i--) { const j = rand(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
    G.fin = { id: G.last || (id === 'subscribity' ? R(id) : pair(id) && Math.random() < .5 ? other(id) : id), cand: c, out: [], cur: null, v: rand(VARIANTS) };
  }
  const lastPool = () => G.genre ? G.pool : IDS;
  const hint = () => { const f = G.fin, c = BY[f.id]; if (f.hint) return f.hint; return f.out.length === 0 ? '最後の1体。だれが隠れてる？' : f.out.length === 1 ? `ヒント：${c.desc}` : `ヒント：意味は「${c.mean}」`; };
  function boss(gone, soft) {
    const f = G.fin; if (!f.cand.includes(sel)) sel = f.cand[0];
    const fp = on3(), slot = `<button class="slot ${f.semi ? 'semi' : f.cur ? '' : 'empty'}" data-a="slot" data-i="0" style="--i:0" aria-label="最後の1体">${f.cur ? svg(f.cur, f.v) : gone ? `<span class="gone">${svg(gone, f.v)}</span>` : ''}</button>`;
    const hd = head('最後の1体', `<button class="log" data-a="log">りれき</button>${G.free ? `${f.out.length + 1}回目` : `のこり${TRY - f.out.length}回`}`), el = $('.stage.fp');
    if (soft && fp && el && !el.classList.contains('boss')) {   // 歩いて入ったとき：画面を作り直さず、そのまま続ける（カクつかない）
      const h = el.getBoundingClientRect().height; el.style.flex = `0 0 ${h}px`;   // 大きさを変えない（変えると3Dの画面が作り直したように見える）
      el.querySelectorAll('.sniff1').forEach(b => b.remove());
      el.classList.add('boss'); el.style.setProperty('--n', 1); el.querySelectorAll('.slot').forEach((x, k) => { if (k) x.remove(); else x.outerHTML = slot; });
      el.insertAdjacentHTML('beforeend', `<p class="hint in">${hint()}</p>`);
      $('.hd').outerHTML = hd; while (el.nextSibling) el.nextSibling.remove();
      el.insertAdjacentHTML('afterend', comp('', 'go', 'やめる', 'back', null, true)); v3(); goBtn(); return;
    }
    show('game', hd +
      (fp ? FP(1, 'boss', slot + `<p class="hint in">${hint()}</p>`, G.mode > 1 ? setter() : G.host ? BY[G.host].name : '出題者') : `<div class="stage boss ${gone ? 'swing' : ''}" id="stage" style="--n:1">${SCENE}<div class="man" id="man" style="--p:0"><b>${G.mode === 2 ? guesser() : 'あなた'}</b>${MAN}<div id="hand">${svg(sel, 0)}</div></div>
      ${helper()}<div class="up">${slot}</div>
      <div class="low"><div class="hole ${G.done ? 'open new' : ''}">${G.done ? svg(f.id, f.v) : '？'}</div></div>
      <div class="arm"></div><div class="cap" id="cap" aria-live="polite"></div></div>`) + (fp ? '' : `<p class="hint">${hint()}</p>`) + comp('', 'go', 'やめる', 'back', null, true), 'game mv');
    enter(gone ? [{ i: 0, id: gone, v: f.v }] : null); goBtn();
  }
  function bossPut(id, tap) {
    const f = G.fin; if (busy || G.done) return;
    if (f.semi && !G.mirror) { f.semi = false; f.cur = f.id; finish(true); boss(); busy = true; lock(); if (base(f.id) === 'subscribity') dokkan('boss'); else subCall(f.id); snd('put'); return later(victory, 500); }
    if (tap && pair(id) && f.cur && base(f.cur) === base(id)) { f.cur = other(f.cur); repaint(0, f.cur); subCall(f.cur); snd('put'); goBtn(); return keep(); }
    f.cur = id; const el = document.querySelector('.slot'); el.innerHTML = svg(id, f.v); el.classList.remove('empty', 'pop'); void el.offsetWidth; el.classList.add('pop');
    walk(0); mutter(id); snd('put'); goBtn(); keep();
  }
  function bossAsk() {
    const f = G.fin, id = f.cur; if (busy || !id) return;
    if (G.trio) G.lastBy = G.trio.ids[G.trio.turn];   // 回答者2人：聞いた人
    if (G.bot) G.bot.last = G.bot.turn;
    if (id === f.id) { finish(true); boss(); busy = true; lock(); return victory(); }
    if (G.mode === 3 && !G.cpu && base(id) !== base(f.id)) return On.ask(null);
    if (base(id) === base(f.id)) { f.semi = true; keep(); boss(); snd('almost'); if (base(id) === 'subscribity') { caption('h', 'サブスクライビティ「登録、忘れてるよ！」'); return Voice.say('h.forgot'); } caption('q', LINES.semi); return Voice.say('q.semi'); }   // 回数は減らない
    bossMiss(id);
  }
  // はずれ。said：オンラインで出題者が言ったセリフ（もう言って、こわし終わっている）
  function bossMiss(id, said, fly = !said) {
    const f = G.fin; f.out.push(base(id)); f.cur = null; if (G.trio) tFlip(); if (G.bot) G.bot.turn ^= 1;   // はずれたら番を交代
    const over = !G.free && f.out.length >= TRY; if (over) finish(false); else keep();
    const eat = id === 'hamster'; if (eat) { S.dex.hamster = 1; save(); }
    if (said) { boss(); caption('q', said); if (over) lose(); return; }
    boss(fly ? id : null); caption('q', talk({ key: eat ? 'eat' : 'not' }, BY[base(id)].name)); snd('zero'); Voice.say(eat ? 'q.eat' : 'q.not.' + base(id));
    if (over) lose();
  }
  const lock = () => { document.querySelectorAll('.comp button,.comp input').forEach(b => { b.disabled = true; }); };
  const moves = () => G.rows.length + (G.top ? G.top.rows.length : 0) + (G.fin ? G.fin.out.length + (G.win ? 1 : 0) : 0);
  // 最後の1体が正解：すぐに「完全勝利だ！」
  function victory() { Voice.stop(); cheer(0); }
  // 本家のように「キミの勝ち、完全勝利だ！」→「おめでとう！！」。しぃ～もいっしょに
  function cheer(wait, quick) {
    if (G.duel) return duelEnd(true);
    const g = G, me = G.bot ? !G.bot.last : !G.trio || On.iWon();
    if (G.bot && !me) {   // CPUに先に当てられた：紙吹雪なし。何を当てられたかをはっきり出す
      busy = true; lock(); const nm = G.fin && G.fin.id ? BY[base(G.fin.id)].name : '';
      const w0 = (wait || 300) + Sound.SWELL * 1000 + 100; later(() => { if (G === g) snd('swell'); }, wait || 300);   // CPUが当てたときも「しぃ～」が鳴り終わってから
      later(() => { if (G !== g) return; snd('lose'); if ($('.stage.fp') && G.fin) View3D.closeup(); subtitle(`CPUが先に当てた！${nm ? `<br>答えは${nm}` : ''}`, 1); Voice.say('q.end'); }, w0);
      later(() => { if (G === g) result(); }, w0 + 3600); return;
    }
    const t = me ? 'キミの勝ち<br>完全勝利だ！' : `${G.bot ? 'CPU' : On.winName()}の勝ち<br>完全勝利だ！`;
    later(() => { if (G !== g) return; snd('swell'); if (!wait || quick) On.snd('swell'); }, wait);   // 「しぃ～」が鳴り終わってから「完全勝利だ！」
    later(() => {
      if (G !== g) return; if (!wait) snd('win'); if (!wait || quick) { if (!quick) confetti(); On.snd('win'); }
      if ($('.stage.fp')) { if (G.fin) View3D.closeup(); else if (me) View3D.jump(); } document.querySelectorAll('.slot').forEach(x => x.classList.add('jump'));
      subtitle(G.fin && G.fin.id ? `${BY[base(G.fin.id)].name}！<br>${t}` : t, 1);
      { const s = $('#say'); if (s) s.textContent = t.replace('<br>', ''); }   // 最後の1体：当たった名前も字幕に

      const wv = me && !G.trio && !G.fin && G.mode === 1 ? pick(['q.win2', 'q.win2', 'q.kachida', 'q.omaekachi']) : 'q.win2'; if (wv !== 'q.win2') { subtitle(wv === 'q.kachida' ? '勝ちだ！' : 'お前の勝ちだ！', 1); const s0 = $('#say'); if (s0) s0.textContent = wv === 'q.kachida' ? '勝ちだ！' : 'お前の勝ちだ！'; }   // 動画の勝利宣言（1958・1982・2081・2125）
      Promise.resolve(Voice.say(wv)).then(d => { if (wv === 'q.win2') later(() => { if (G === g) subtitle('おめでとう！！', 1); }, (d || 1.2) * 620); return wait1(d, 1.6); }).then(() => G === g && me && G.mode === 1 && !G.bot && Math.random() < .5 && talks([['q', 'ズルしてるからだ。', 'q.zuru1'], ['q', 'ズルしたじゃん！', 'q.zuru2']], g)).then(() => { if (G !== g || !me || G.mode !== 1 || G.bot || !$('.stage.fp') || Math.random() >= .2) return; const id = G.fin ? G.fin.id : G.ans.filter(Boolean).slice(-1)[0]; if (!(Rec.mark('巨大化！', 2, 7), View3D.giant(id, G.fin ? G.fin.v || 0 : 0))) return; g.gi = 1; cap1('a', `＊${BY[base(id)].name}が巨大化＊`); View3D.onGiant = () => { if (G === g) { snd('scream'); cap1('q', 'ぐえええっ！'); } }; return sleep(3800); })   /* 11 巨大化：たまに最後の1体が大きくなって出題者を踏みつぶす */
      .then(() => G === g && me && $('.stage.fp') && !G.fin && !g.gi && Math.random() < .3 && (View3D.fall(), talks([['a', '勝ちぃぃぃ！', 'a.kachii']], g)).then(() => sleep(700))).then(() => { if (G === g && $('.stage.fp') && !G.fin) { View3D.wide(); return sleep(2300); } if (G === g && G.fin) return sleep(1200); /* 隣の部屋で勝ったときは寄ったまま（遠くの棚へ飛ばない） */ }).then(() => { if (G === g) result(); });   // 落ちながら「勝ちぃぃ！」、最後に棚の全体（完成ショット）   // 負けたCPUの言い訳   // 「キミの勝ち完全勝利だおめでとう」を間なしで1つの声で
    }, wait + Sound.SWELL * 1000 + 100);
  }
  const lose = () => { Rec.mark('負け…', 3, 5); if (G && G.shape === 'stack' && G.burn >= 3) return burnLose(); busy = true; lock(); const zuru = G && (G.cheat || G.hint) && !G.duel && G.mode === 1; later(() => { subtitle('そこまで！', 0); snd('lose'); On.snd('lose'); Promise.resolve(Voice.say('q.end')).then(d => (zuru || G.mode === 1) && wait1(d, .8)).then(() => { if (!zuru && G && G.mode === 1 && !G.duel && Math.random() < .3) { subtitle('お前の負け！', 0); Voice.say('q.omaemake'); } if (zuru) { subtitle('ズルしたのに、<br>勝ってないじゃん！', 0); Voice.say('q.zurumake'); } }); }, 1900);   /* 動画2125：カンニングやヒントを使って負けたら */
    const pun = $('.stage.fp') && G.mode === 1 && !G.duel && !G.bot && !REP && Math.random() < .2;   // 5 罰ゲーム：たまにヴェリティから逃げる（逃げ切れたら逆転勝利）
    if (pun) { const g = G; later(() => { if (G !== g) return; caption('q', '罰ゲームだ！<br>ヴェリティから逃げろ！'); Voice.say('q.batsu'); }, 3200); return later(() => { if (G === g && MATCH.includes(scr)) chase(true); }, 6000); }
    const fall = $('.stage.fp') && !G.duel && !G.trio && !G.mirror && Math.random() < .3;   // 12 負けたときのオチ：たまに足もとがマグマになって落ちる
    if (fall) { later(() => { if (!$('.stage.fp')) return; Rec.mark('マグマ', 2, 5); View3D.sink(); snd('scream'); cap1('a', 'あちちちち！'); $('#fx').innerHTML = '<b class="lava"></b>'; }, 2700); return later(result, 6200); }
    if (Math.random() < .5) later(() => { cap1('a', '＊叫ぶ＊'); snd('scream'); }, 3000); later(() => { if ($('.stage.fp')) View3D.wide(); }, 3200); later(result, 5000); };

  function rowHtml(r, i, isNew) {
    const man = !!r.say, j = man ? 'movie' : G.judge;
    const cells = r.g.map((id, k) => { const m = r.r.marks[k]; if (!id) return '<div class="cell no-put"></div>'; return j === 'easy' ? `<div class="cell ${m}" role="img" aria-label="${BY[id].name}、${MARK[m][1]}">${svg(id, r.v[k])}<i>${MARK[m][0]}</i></div>` : j === 'movie' && (m === 'hit' || m === 'semi') ? `<div class="cell ${m}" role="img" aria-label="${BY[id].name}、${MARK[m][1]}">${svg(id, r.v[k])}<i>${MARK[m][0]}</i></div>` : `<div class="cell" role="img" aria-label="${BY[id].name}">${svg(id, r.v[k])}</div>`; }).join('');
    const res = j === 'easy' ? '' : j === 'normal' ? `<div class="res" aria-label="位置も正解${r.r.hit}、位置ちがい${r.r.near}">●${r.r.hit} ○${r.r.near}</div>` : `<div class="res t">${r.say || r.txt || line(r.r.hit, r.g.length)}</div>`;
    return `<div class="row ${isNew ? 'new' : ''}"><span class="no">${i + 1}</span><div class="cells">${cells}</div>${res}</div>`;
  }
  function game(isNew) {
    Voice.obes = !!(G && G.rule === 'diet');   // ダイエット回は回答者の声もオベシティ
    unsel();
    if (G.fin) return boss();
    if (movie()) return stage(isNew);
    const L = LEVELS[G.lv], left = L.turns - G.rows.length;
    const who = G.mode === 2 ? `${guesser()}の番` : L.name;
    show('game', head(who, `${G.mode === 2 && T.manual ? '出題者判定' : '判定：' + JN[G.judge]}<br>${left === Infinity ? '手数無制限' : `のこり${left}手`}`) +
      `<div class="say"><div class="who">${SHELF}</div><p id="say">${G.say}</p>${helper()}</div>
      <div class="shelf" id="shelf">${G.rows.length ? G.rows.map((r, i) => rowHtml(r, i, isNew && i === G.rows.length - 1)).join('') : `<p class="empty">${L.n}マスの並びを当てよう<br>予想はこの棚にたまっていく</p>`}</div>` + comp('これで！', 'go', '全部<br>ゲイティ', 'reset', isNew && G.rows[G.rows.length - 1]), 'game');
    const s = $('#shelf'); s.scrollTop = s.scrollHeight; goBtn();
  }
  function subtitle(t, stay) { if ($('#cap')) return caption('q', t); $('#sub').innerHTML = `<span class="${stay ? 'stay' : ''}">${t.replace('！ほぼ', '！<br>ほぼ')}</span>`; }
  // 紙吹雪と拍手：少ない手数で勝つほど派手に（3段階）。手数＝聞いた回数（2段目・隣の部屋も入れる）
  const tries = () => !G ? 9 : G.rows.length + (G.top ? G.top.rows.length : 0) + (G.fin ? G.fin.out.length + 1 : 0);
  const glory = () => { const n = tries(), m = G && G.slots ? Math.max(3, G.slots.length) : 4; return n <= Math.ceil(m * .75) ? 3 : n <= m * 1.6 ? 2 : 1; };
  function confetti(lv) {
    lv = lv || glory(); const col = ['#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#0a84ff', '#bf5af2'], N = [0, 70, 140, 240][lv], big = lv === 3;
    $('#fx').innerHTML = Array.from({ length: N }, (_, k) => { const w = big && k % 5 === 0 ? 16 : 10, d = (1.8 + Math.random() * 2) * (big ? 1.25 : 1), wave = lv > 1 && k % 2 ? .9 + Math.random() * (lv === 3 ? 1.6 : .8) : Math.random() * .7; return `<i style="left:${rand(100)}%;width:${w}px;height:${w * 1.4}px;background:${pick(col)};--x:${rand(lv * 90) - lv * 45}px;--r:${rand(1440) - 720}deg;animation-duration:${d}s;animation-delay:${wave}s"></i>`; }).join('');
    snd('clap' + lv);
  }
  // force：回答者2人のとき、もう1人が「聞く」を押した（持ち主の端末で代わりに聞く）
  let waitQ = false;
  let waitAt = 0, subAt = 0;   // 声の終わりを待つのは4秒まで（声が止まらなくても聞けるように）
  function submit(force) {
    if (G.mirror && toNext() && On.myTurn()) return View3D.enter();   // 回答者2人：2人目も自分の番なら隣の部屋へ入る
    if (G.mirror) return On.bTry();
    if (!force && !myT()) return;
    if (toNext()) return View3D.enter();
    if (!force && Date.now() - subAt < 1500) return;   // 連打で同じ答えを何手も使わない（声を待つ予約より先に見る）
    if (!waitQ && !force && Date.now() - waitAt > 6000) waitAt = Date.now();
    if (!force && Voice.left() > 150 && Date.now() - waitAt < 4000) { const g = G, rl = G.rows.length; if (!waitQ) { waitQ = true; later(() => { waitQ = false; if (G === g && G.rows.length === rl) submit(); }, Voice.left() + 200); } return; }   // 出題者が話し終わってから聞く
    if (G.fin) return bossAsk();
    if (G.duel && G.duel.on && !botNow) { if (busy || G.duel.wait || !G.slots.some((x, i) => x && !kept(i) && !semi(i))) return; G.duel.wait = true; On.duelSend({ t: 'dq', g: G.slots, v: G.v }); snd('go'); caption('a', '相手が壊すのを待っています…'); return goBtn(); }
    if (busy || (movie() ? !G.slots.some((x, i) => x && !kept(i) && !semi(i)) : G.slots.includes(null))) return;
    if (!force) subAt = Date.now();
    const r = judge(G.ans, G.slots), row = { g: G.slots.slice(), v: G.v.slice(), r };
    if (G.mode === 2 && T.manual && !r.win) { T.row = row; snd('go'); return pass(setter(), '出題者', '予想が決まりました。判定してもらおう。', 'judge'); }
    if (G.mode === 3 && !G.cpu) return On.ask(row);
    G.rows.push(row); cmtT = Date.now(); later(() => cmt(row.r.hit ? 'hit' : 'miss', null, row.r.hit ? 1 + (Math.random() < .4) : 1 + (Math.random() < .5)), 1500); answer(row);
  }
  function answer(row) {
    if (row.g.includes('hamster')) { S.dex.hamster = 1; save(); }   // 答えに出ないので、聞いたら図鑑に入れる
    const kb = (G.kept || []).filter(Boolean).length;   // この手の前に当たっていた数
    let rep;
    const zeroHit = G.shape === 'stack' && !G.free && !row.r.win && row.r.hit - kb <= 0 && !row.r.semi; if (zeroHit) G.burn = (G.burn || 0) + 1;   // 縦タワー：正解が1つもない手だけ三色の柱が崩れる。3段なくなったら負け
    { const hb = row.r.hit - kb; if (row.r.win) Rec.mark('正解！', 5, 4); else if (hb >= Math.max(2, Math.ceil(G.ans.length / 2))) Rec.mark('大当たり', 4, 3); }   // 名シーンの印
    const n = G.ans.length, win = row.r.win, mv = movie(), over = !win && !G.free && (G.rows.length >= LEVELS[G.lv].turns || G.burn >= 3) && !(mv && row.r.hit + row.r.semi === n),   // あとは切りかえるだけなら、まだ終わらない
      rep0 = mv && !row.say ? reply(G.ans, row.g, G.ans.map((_, i) => kept(i) || semi(i))) : null, _r = (rep = rep0), newSemi = !mv && row.r.semi, two = win && mv && hasUp();   // two：1段目を全部当てた。2段目へ
    if (rep && G.mode !== 3 && !(G.duel && G.duel.on) && !win) {   // 部分一致の言い回し（反対・近い・似てる・ちょっと正解）
      const put = row.g.map((x, i) => x && row.r.marks[i] !== 'hit' ? [base(x), i] : null).filter(Boolean), A = i => G.ans[i] && base(G.ans[i]);
      const op = put.find(([x, i]) => OPP[x] === A(i)), near1 = put.find(([x, i]) => [i - 1, i + 1].some(j => A(j) === x && !kept(j))), sim = put.find(([x, i]) => A(i) && TRAIT[closeTo([x], [A(i)])]);
      if (op && Math.random() < .7) rep = { key: 'hantai' }; else if (near1 && rep.key === 'there' && Math.random() < .5) rep = { key: 'chikai' }; else if (sim && ['not', 'zero', 'chigau'].includes(rep.key) && Math.random() < .5) rep = { key: 'niteru' };
      else if (rep.key === 'one' && row.g.filter(Boolean).length >= 3 && Math.random() < .5) rep = { key: 'chotto' };
      else if (!G.duel && rep.key === 'cnt' && rep.n * 2 === row.g.filter(Boolean).length && rep.n >= 2 && Math.random() < .5) rep = { key: 'hanbun' };   // 動画2125：「半分しか合ってないじゃん」
      else if (!G.duel && ['cnt', 'almost', 'one'].includes(rep.key) && row.g.filter(Boolean).length >= 3 && Math.random() < .45) { const bad = row.g.map((x, i) => x && row.r.marks[i] !== 'hit' ? i : -1).filter(i => i >= 0); if (bad.length === 1) rep = { key: 'igai', id: base(row.g[bad[0]]) }; }   // 「うん、〇〇以外は合ってるよ」
      else if (!G.duel && rep.key === 'zero' && row.g.filter(Boolean).length >= 3 && Math.random() < .3) rep = { key: 'nani' };   // 「何を当ててんの？」
      else if (!G.duel && rep.key === 'zero' && Math.random() < .3) rep = { key: pick(['fusei', 'attenai', 'ikkomo']) };   // 動画のセリフ：「それ不正解だよ」「合ってない、それ」「一個も合ってないじゃん！」
      else if (!G.duel && rep.key === 'cnt' && rep.n === 2 && Math.random() < .3) rep = { key: 'futatsu' };   // 「二つ正解」
      else if (!G.duel && rep.key === 'cnt' && rep.n >= 4 && rep.n <= 8 && Math.random() < .3) rep = { key: 'yamero', n: rep.n };   // 「やめろって！〇個も正解してんのに」
      else if (!G.duel && rep.key === 'there' && Math.random() < .25) rep = { key: 'kokoja' };   // 「そう、ここじゃない」
      if (!G.duel && rep.key === 'hantai' && Math.random() < .4) rep = { key: 'magyaku' };   // 「それ、真逆だよ」
    }
    if (rep && !PART[rep.key] && G.mode !== 3 && !(G.duel && G.duel.on) && !win && ['not', 'zero', 'chigau', 'eat'].includes(rep.key) && Math.random() < .5) {   // 型4：「違うけど、〇〇だね」
      const left = [...new Set(G.ans.filter((x, i) => x && !kept(i)).map(base))], put = [...new Set(row.g.filter((x, i) => x && row.r.marks[i] !== 'hit').map(base))].filter(x => !left.includes(x)), k = put.length && closeTo(put, left);
      if (k) rep = { key: 'ckc', n: k };
    }
    if (rep) row.txt = rep.key === 'ckc' ? closeText(rep.n) : PART[rep.key] || talk(rep, rep.id ? BY[rep.id].name : rep.n);
    const say = row.say || row.txt || (newSemi ? LINES.semi : line(row.r.hit, n)), more = win && mv && hasLast() && !two;   // more：最後の1体へ続く
    G.say = two || more ? '' : say + (!row.say && G.judge === 'normal' && !win ? `（●${row.r.hit} ○${row.r.near}）` : '');   // 段が終わってもまだ最後でないときは、返事を言わない
    if (mv) { G.kept = row.r.marks.map(m => m === 'hit'); G.semi = row.r.marks.map(m => m === 'semi'); G.slots = G.slots.map((x, i) => G.kept[i] || G.semi[i] ? x : null); }
    if (G.trio) { G.lastBy = G.trio.ids[G.trio.turn]; if ((!win || two || more) && !row.g.some((x, i) => x && row.r.marks[i] === 'semi' && base(x) === 'subscribity')) tFlip(); }   // 登録忘れは番を移さない
    if (G.bot) { G.bot.last = G.bot.turn; if ((!win || two || more) && !row.g.some((x, i) => x && row.r.marks[i] === 'semi' && base(x) === 'subscribity')) G.bot.turn ^= 1; }   // CPUのライバル
    const subMiss = row.g.some((x, i) => x && row.r.marks[i] === 'semi' && base(x) === 'subscribity');   // 登録忘れなら番は移らない
    if (G.duel && !win && !subMiss) G.duel.turn = 1;   // 対面：次は相手がこちらの答えを当てに来る   // 回答者2人：聞いた人を覚えて、番を交代
    if (two) keep(); else if (more) { makeBoss(); keep(); } else if (win || over) finish(win); else keep();   // 先に記録してから演出（途中で閉じても結果が残る）
    if (mv) stage(true); else game(true);
    if (zeroHit) { const g = G, go = () => { if (G !== g) return; if (View3D.busy || Voice.left() > 300) return later(go, 200); g.burnShown = g.burn; v3(); }; later(go, 900); }   // 不正解を壊し終わってから柱を壊す
    if (row.done) { if (two) { busy = true; lock(); snd('swell'); return later(row2, 2400); } if (!more) react(row.say, win, 700); if (win || over) wrap(win, more); return; }   // オンライン：出題者がもう話して、こわし終わっている
    if (two || more) return rowDone(two);   // オンライン：出題者がもう話して、こわし終わっている
    subtitle(say, 0);
    const key = rep ? rep.key : row.say ? Object.keys(LINES).find(k => LINES[k] === row.say) : newSemi ? 'semi' : lineKey(row.r.hit, n);
    // 動画のように「いや」とためてから言うことがある。セリフどうしは重ならないように、前の声が終わってから言う
    const subF = key === 'semi' && row.g.some((x, i) => x && row.r.marks[i] === 'semi' && base(x) === 'subscribity');   // 登録忘れは、サブスクライビティ本人が言う
    const D = G.duel, opp = D ? (D.on ? '相手' : 'CPU') : '', vk = key + (rep && rep.id ? '.' + rep.id : rep && rep.n ? '.' + rep.n : '');
    const pre = !D && (key === 'not' || key === 'zero' && Math.random() < .5), g = G, main = () => {
      if (G !== g) return 0;
      if (subF) return sleep(D ? 1200 : 700).then(() => { if (G !== g) return 0; caption('h', 'サブスクライビティ「登録、忘れてるよ！」'); return Voice.say('h.forgot'); });   // 壊し終わってから
      if (D) { cap1('c', `${opp}「${say}」`); return Voice.say('c.rep.' + vk); }   // 対面：返事は壊した相手が言う
      if (G.rule === 'diet' && key === 'eat') { subtitle('オベシティ、それ食えないだろ！', 0); return Voice.say('q.d.eat'); }   // ダイエット回のハムスター
      if (G.baka && (key === 'not' || key === 'there') && rep && rep.id && Math.random() < .6) { const nm = BY[rep.id].name; G.bakaLast = { key, id: rep.id }; subtitle(say.replace(nm, garble(nm)), 0); return Voice.say('q.' + key + 'b.' + rep.id); }   /* おバカ出題者：言い間違える */
      if (G.baka) G.bakaLast = null;
      subtitle(say, 0); return Voice.say('q.' + vk); };
    snd(win ? 'win' : { not: 'zero', there: 'zero', eat: 'zero', right: 'almost', all: 'almost', semi: 'almost', cnt: 'some', thatok: 'almost', chigau: 'zero', ckc: 'zero', hantai: 'zero', chikai: 'zero', niteru: 'zero', chotto: 'some', hanbun: 'some', igai: 'almost', nani: 'zero', fusei: 'zero', attenai: 'zero', ikkomo: 'zero', futatsu: 'some', yamero: 'almost', kokoja: 'zero', magyaku: 'zero' }[key] || key);
    let p = pre ? (subtitle('いや', 0), Voice.say('q.iya')).then(d => wait1(d, .35)).then(main) : main();
    const lol = !win && (key === 'zero' || key === 'eat') && Math.random() < .35;   // 相手が笑う：読み上げず、ト書き字幕と笑い声
    p = Promise.resolve(p).then(d => wait1(d, 1)).then(() => { if (lol && G === g) { cap1(D ? 'c' : 'q', '＊笑う＊'); snd('laugh'); return sleep(1300); } }).then(() => react(key, win)).then(() => dietTalk(g, row, win, kb)).then(() => moreTalk(g, row, key, win)).then(() => kxFlush(g));   /* 壊されたキャラの口ぐせは、出題者の返事が終わってから */
    if (win || over) wrap(win, more);
  }
  View3D.onPillar = (id, left) => { if (!G || !id) return; if (isFood(id)) { if (rule1() === 'diet') { Voice.say('o.d.scream.' + (Math.random() * 2 | 0), 0, true); cap1('a', 'オベシティ「やめろおおお！」'); } return; }   /* ランチが燃えるとオベシティが悲鳴 */ { let h = 0; for (const c of id) h = h * 31 + c.charCodeAt(0) & 255; Voice.say('t.scream.' + (Math.random() * 3 | 0), .9 + h / 255 * .25, true); }   /* ティの悲鳴（声）。ティごとに高さを変える */ cap1('a', `${BY[id].name}「ぎゃああああ！」`); };   // 柱が崩れると、てっぺんのティが悲鳴
    View3D.onRunDone = () => { if (!G || !G.run) return; G.run = false; keep(); snd('pinpon'); caption('q', 'よく来たな。<br>さあ、当ててみな'); };   // マグマ渡りが終わった
  View3D.onLava = () => { if (!G || G.rule !== 'diet') return; snd('zero'); cap1('a', 'オベシティ「あちっ！」'); };   // マグマに乗ったら足場に戻される
  // 縦タワーで三色の柱が全部崩れた：燃えるムービー（約5秒）を見せてから結果へ
  function burnLose() { busy = true; lock(); const g = G, go = () => { if (G !== g) return; if (g.burnShown < 3) return later(go, 300); later(() => { if (G !== g) return; subtitle('そこまで！', 0); snd('lose'); Voice.say('q.end'); }, 5200); later(result, 7600); }; later(go, 300); }
  // ダイエット回（動画）：残り手数の柱を壊すときの出題者、オベシティのひとこと
  // 動画のセリフ（出題者）：たくさん当てられて驚く、ヒント役に言われて置いた、1つずつしか置かない、ダイエット回のポテト・多すぎ
  function moreTalk(g, row, key, win) {
    if (G !== g || win || g.done || g.fin || g.duel || g.mode === 3) return;
    const put = row.g.filter(Boolean), hit = row.g.filter((x, i) => x && row.r.marks[i] === 'hit'), say = (t, k) => talks([['q', t, k]], g);
    if (g.hint && g.hint.id && !g.hintCaught && hit.some(x => base(x) === g.hint.id) && Math.random() < .6) { g.hintCaught = 1; return say('おい！！ それ、あいつに<br>言われて置いたのかよ', 'q.iwarete'); }
    if (key === 'right' && put.length >= 3 && Math.random() < .3) { const x = pick([['はぁ、なんで？', 'q.hanande'], ['これ全部当てるとか<br>絶対無理だろ、マジで', 'q.muri'], ['ありえないって', 'q.arienai']]); return say(x[0], x[1]); }
    if (g.rule === 'diet' && hit.some(x => base(x) === 'potato') && !g.potSaid && Math.random() < .5) { g.potSaid = 1; return say('ポテト好きなんだよね', 'q.d.potato'); }
    if (g.rule === 'diet' && put.length >= 3 && new Set(put.map(base)).size === 1 && Math.random() < .5) return say('もうやめろ、<br>多すぎだろ', 'q.d.oosugi');
    if (put.length === 1 && row.g.length - g.kept.filter(Boolean).length >= 4 && Math.random() < .2) return say('いっぺんに当ててみなよ', 'q.ippen');
  }
  function dietTalk(g, row, win, kb) {
    if (G !== g || g.rule !== 'diet' || g.shape !== 'stack' || win || g.done || g.fin) return;   // セリフはダイエット回だけ
    const n = g.ans.length, hit = row.r.hit, rest = n - hit, two = hit - kb >= 2, say1 = (w, t, k) => { if (G !== g) return 0; w === 'q' ? subtitle(t, 0) : cap1('a', 'オベシティ「' + t + '」'); return Voice.say(k); };
    let p = Promise.resolve();
    if (two && Math.random() < .4) p = p.then(() => say1('q', 'どうやってんだよ。', 'q.d.how')).then(d => wait1(d, .3));
    if (!g.free) {
      const first = !g.burned; if (row.r.hit - kb > 0 || row.r.semi) return p; g.burned = true;
      if (first || Math.random() < .3) p = p.then(() => say1('q', first ? 'ランチ燃やすからな。' : '今からやるからな。', first ? 'q.d.burn' : 'q.d.yaru')).then(d => wait1(d, .2)).then(() => Math.random() < .5 && say1('o', 'やめろやめろやめろ！', 'o.d.stop'));
    }
    if (rest === 1 && Math.random() < .5) p = p.then(d => wait1(d, .3)).then(() => say1('o', 'あっ、余裕じゃん！', 'o.d.yoyu'));
    return p;
  }
  // 回答者のひとこと（返事のすぐあと）
  const REACT = { hantai: ['maji'], chikai: ['doko'], niteru: ['maji'], chotto: ['yoshi', 'kita'], ckc: ['doko'], thatok: ['yoshi', 'kita'], chigau: ['maji'], zero: ['maji', 'maji', 'e'], not: ['maji'], eat: ['maji'], there: ['doko'], one: ['yoshi', 'kita'], some: ['yoshi', 'kita'], almost: ['ato'], semi: ['ato'], right: ['yossha'], all: ['yossha'] };
  const RT = { e: 'え？', chigau: 'ちがう！', maji: 'マジか', yoshi: 'よし！', kita: 'きた！', ato: 'あとちょっと！', oshii: '惜しい！', yossha: 'よっしゃ！', doko: 'どこだ？', uso: 'うそだろ！？' };
  function react(key, win, ms) {
    if (typeof key !== 'string') return; if (!REACT[key]) key = Object.keys(LINES).find(k => LINES[k] === key) || (win ? 'all' : ''); const a = REACT[win ? 'all' : key]; if (!a) return;
    const k = pick(a), g = G, go = () => G === g && !G.done ? talks([['a', RT[k], 'a.r.' + k]], g) : 0;
    return ms ? new Promise(ok => later(() => ok(go()), ms)) : go();
  }
  // 声が出ていればその長さ、出ていなければ min 秒だけ待つ
  const wait1 = (d, min) => new Promise(ok => later(ok, Math.max(min, d || 0) * 1000 + 150));
  // セリフを順に言う（前の声が終わってから次へ）
  function garble(n) {   // 名前の言い間違え：音のかたまりを前後で入れかえる（スチュピディティ→ディティスチュピ）
    const m = []; for (const c of n) { if (m.length && /[ァィゥェォャュョッー]/.test(c)) m[m.length - 1] += c; else m.push(c); }
    if (m.length < 2) return n + n; const k = m.length >= 4 ? m.length >> 1 : m.length - 1; return m.slice(k).join('') + m.slice(0, k).join('');
  }
  function talks(list, g) { return list.reduce((p, [w, t, k, hd]) => p.then(() => { if (G !== g) return; if (hd) hintHold = null; caption(w, t); if (hd) holdHint(w, $('#cap') ? $('#cap').lastChild.innerHTML : t); return Promise.resolve(k ? Voice.say(k) : 0).then(d => wait1(d, t.length * .11)); }), Promise.resolve()); }
  // 2段目：当てた1段目は奥の棚にのこり、手前に新しい段が出る。手数の上限は段ごと
  const hasUp = () => !!G.ans2 && (!G.top || !!(G.more && G.more.length));   // まだ上の段がある
  function row2() {
    if (!G || !hasUp()) return;
    if (G.top) { G.under = (G.under || []).concat([G.top]); G.top = { ans: G.ans, av: G.av, rows: G.rows }; const nx = G.more.shift(); G.ans = nx[0]; G.av = nx[1]; }   /* 3段目から：当てた段の上に次の段 */
    else { G.top = { ans: G.ans, av: G.av, rows: G.rows }; G.ans = G.ans2; G.av = G.av2; }
    G.tierN = (G.tierN || 1) + 1; if (G.helper === 'capity') { const back = G.capOff; G.hint = null; G.capDumb = false; G.capOff = false; if (back) { const g = G; later(() => G === g && talks([['a', 'キャップ、返すよ', 'a.capback'], ['h', 'ありがと！', 'h.cp.thx']], g), 1500); } }   /* キャピティは段ごとにヒント。没収したキャップは次の段で返す */
    G.rows = []; G.kept = G.ans.map(x => x === null); G.semi = []; G.slots = Array(G.ans.length).fill(null); G.v = zeros(G.ans.length); G.say = '';
    busy = false; keep(); game();
  }
  // 段を全部当てたけど、まだ最後じゃない：返事は言わずに「しぃ～」。
  // 2段目：ヒント役がヴェリティなら、しばらく何も起きずに、ヴェリティが「まだ2段目があるぞ」と教える
  // ドッキリ回のネタばらし（1段目を当てたとき1回だけ）
  function dokkiri(g) { if (!g.dokkiri || g.dkSaid || G !== g) return Promise.resolve(); g.dkSaid = 1; Rec.mark('ドッキリ', 1, 6); snd('pinpon'); return talks([['q', `＊ドッキリ＊<br>全部${BY[g.dokkiri].name}でした！`, 'q.dokkiri']], g).then(() => sleep(500)); }
  function rowDone(two) {
    const g = G, sw = two || !G.top; busy = true; lock(); Voice.stop(); if (sw) { snd('swell'); On.snd('swell'); }   // 2段目が終わったときは「しぃ～」なし
    let after = new Promise(ok => later(ok, sw ? Sound.SWELL * 1000 + 300 : 700)).then(() => !G.top && dokkiri(g));
    if (!two) return wrap(true, true, after);
    const g0 = G; if (G.cheat && !G.zuruSaid) { G.zuruSaid = 1; const a0 = after; after = a0.then(() => G === g0 && talks([['q', 'ズルしたのに、<br>まだ勝ってないじゃん！！', 'q.zurumada']], g0)); }   // カンニングしたのに次の段がある（動画2125：出題者が言う）
    else if (!G.top && G.mode === 1 && !G.bot && Math.random() < .25) { const a0 = after; after = a0.then(() => G === g0 && talks([['a', 'オレの勝ち！！', 'a.orekachi']], g0)); }   // 1958：早まって勝ち宣言
    if (!G.top && Math.random() < .3 && G.helper !== 'verity') { after.then(() => G === g0 && talks([['q', '正解しちまったけど、<br>まだ終わりじゃねぇからな', 'q.shichimatta']], g0)).then(() => { if (G === g0) later(row2, 400); }); return; }   // 1982
    const ver = G.helper === 'verity' && !G.trio && !G.mirror && G.mode !== 3;
    if (G.top) { Rec.mark('次の段', 2, 4); after.then(() => G === g && talks([Math.random() < .5 ? ['q', 'でも、まだもっと<br>あるよ！！', 'q.mottoaru'] : ['q', 'まだ続きが<br>あるんだよ', 'q.tsuzuki'], ['a', 'あるんだ！？', 'a.r.aru'], ['q', '登ってきな！', 'q.nobore']], g)).then(() => { if (G === g) later(row2, 300); }); return; }   // 段がたくさん：3段目から（動画2125）
    after.then(() => G === g && talks(ver ? [['q', 'すごいけど、<br>まだ終わってないんだよ', 'q.sugoi2']] : [['q', '全部正解でも、<br>まだ勝ってないよ', 'q.dan'], ['q', '2段目が<br>あるんだよ', 'q.dan3']], g)).then(() => ver && G === g && new Promise(ok => later(ok, 900)).then(() => talks([['h', '2段目があるぞ', 'h.dan']], g))).then(() => { if (G === g) later(row2, 400); });   // ヴェリティ：出題者「すごいけど、まだ終わってないんだよ」→ヴェリティ「2段目があるぞ」
  }
  // 決着したあとの演出
  function wrap(win, more, after) {
    busy = true; lock();
    if (more && G.fin && $('.stage.fp')) View3D.preload(G.fin.cand.concat(G.fin.cand.filter(pair).map(other)));
    if (more && G.mode === 3) return On.wall();
    if (more) {
      const g = G, said = (after || new Promise(ok => later(ok, 1500))).then(() => talks([...(G.top ? [['q', 'すごい！', 'q.sugoi'], ['q', 'でも、まだ終わりじゃないんだよ', 'q.owari']] : [['q', '全部、正解！', 'q.all'], ['q', 'でも、勝ちじゃないんだよ', 'q.but']]), ['q', 'この先まだまだあるからな', 'q.more'], ['a', 'うそだろ！？', 'a.r.uso']], g)).then(() => { if (G === g && Math.random() < .5) { cap1('a', '＊叫ぶ＊'); snd('scream'); return sleep(900); } });   // 2段目を当てたら「すごい！」
      // 3D：出題者が壁をこわし、自分で歩いて隣の部屋へ
      if ($('.stage.fp')) { const walled = (after || Promise.resolve()).then(() => G === g && new Promise(ok => View3D.wall(ok)));   // しゃべっている間に出題者が壁へ向かう（待ち時間をなくす）
        return Promise.all([said, walled]).then(() => { if (G !== g || !toNext()) return; caption('q', 'こっちに来てみな！'); Voice.say('q.come'); busy = false; const b = $('[data-a=go]'); b.disabled = false; b.textContent = 'となりの部屋へ'; }); }
      said.then(() => later(() => { if (G !== g) return; stop(); boss(); caption('q', 'これはだれだ？'); Voice.say('q.dare'); }, 400));
    } else if (win) { confetti(); document.querySelectorAll('.slot').forEach(x => x.classList.add('jump')); cheer(650); const g = G; later(() => dokkiri(g), 2600); }
    else lose();
  }
  function finish(win) {
    G.win = win; G.done = true; const seen = [...G.ans, ...(G.top ? G.top.ans : []), ...(G.fin ? [G.fin.id] : [])].map(base); G.fresh = [...new Set(seen)].filter(x => !S.dex[x]);
    seen.forEach(x => { S.dex[x] = 1; });
    if (G.mode === 1) {
      const k = statKey(G.lv, G.judge, G.genre), s = S.stat[k] || { p: 0, w: 0, b: 0 };
      if (G.bot) win = win && !G.bot.last;   // CPUに先に当てられたら負け
      s.p++; if (win) { s.w++; G.best = !s.b || moves() < s.b; if (G.best) s.b = moves(); }
      S.stat[k] = s; S.game = null;
    } else if (G.mode === 2) T.moves[T.round - 1] = win ? moves() : MISS;
    save();
  }
  const shelves = () => G.top ? [[G.top.ans, G.top.av], [G.ans, G.av]] : G.ans2 ? [[G.ans, G.av], [G.ans2, G.av2]] : [[G.ans, G.av]];
  const ansHtml = (jump) => shelves().map(([a0, av], k, all, a = a0.filter(Boolean)) => `${all.length > 1 ? `<p class="note">${k + 1}段目</p>` : ''}<div class="ans ${jump ? 'jump' : ''}" role="img" aria-label="答え：${a.map(x => BY[x].name).join('、')}">${a.map((x, i) => `<div style="--i:${i}">${svg(x, av[i])}</div>`).join('')}</div><p class="note">${a.map(x => `<span class="nb">${BY[x].name}</span>`).join('・')}</p>`).join('');
  const lastHtml = () => { const x = G.fin ? G.fin.id : G.last; return x ? `<div><p>最後の1体</p><div class="last">${svg(x, G.fin ? G.fin.v : 0)}</div><p class="note">${BY[x].name}</p></div>` : ''; };
  // 結果：3Dのときは、出題者の位置から棚と回答者を見せる
  const seeHtml = t => on3() ? `<div><p>${t}</p><p class="note rvh">ドラッグで回す・＋－で寄る</p><div class="rv" id="rv" role="img" aria-label="答え：${shelves().map(([a]) => a.filter(Boolean).map(x => BY[x].name).join('、')).join('／')}"></div>${shelves().map(([a], k, all) => `<p class="note">${all.length > 1 ? k + 1 + '段目：' : ''}${a.filter(Boolean).map(x => `<span class="nb">${BY[x].name}</span>`).join('・')}</p>`).join('')}</div>` : `<div><p>${t}</p>${ansHtml(G.win)}</div>`;
  function see() {
    const el = $('#rv'); if (!el) return; const sh = shelves(), [lo, hi] = sh.length > 1 ? sh : [null, sh[0]], m = ([a, av]) => a.map((id, i) => ({ id, v: av[i], off: !id }));
    View3D.calm(); View3D.mount(el);
    View3D.sync({ shape: G.shape, segs: G.segs, odai: G.odai, row: m(hi), boss: null, hold: hi[0][0], helper: null, skins: G.mode === 3 ? On.skins() : { a: askin(), q: qskin() }, top: lo && m(lo), role: 'a', live: false, canPut: false, first: true, fresh: true });
    View3D.result(G.win);
  }
  const freshHtml = () => (G.fresh || []).length ? `<p class="note">図鑑に${G.fresh.length}体ふえた（${dexN()}/${IDS.length}）</p>` : '';
  function result() {
    stop(); Rec.finish(ok => { if (ok) offerRec(); }); setTimeout(() => { if (Rec.has()) offerRec(); }, 60); { const w = G && G.win && !(G.bot && G.bot.last); later(() => cmt(w ? 'win' : 'lose', null, w ? 9 : 4), 300); }
    if (REP && G && G.mode === 1) {
      const win = G.win && !(G.bot && G.bot.last), m = moves(), sc = win ? 60 + Math.max(0, 40 - m * 2) : 15;
      if (!repSent) { repSent = true; tell({ type: 'zenith-result', score: sc, text: win ? `${m}手で正解・視聴率うなぎのぼり` : '当てられなかった' }); }
      show('result', `<div class="mid"><p class="big">${win ? `${m}手で正解！` : '当てられなかった…'}</p><p>国営放送・${sc}点</p>${seeHtml('答え')}${lastHtml()}</div><div class="col"><button class="b main" id="repEnd">国へ報告する</button></div>`);
      $('#repEnd').onclick = () => tell({ type: 'zenith-close' }); see(); return;
    }
    if (G.mode === 3) return On.result();
    if (G.duel && G.duel.on) {   // オンラインの対面
      const w = G.win && !G.duel.lost; On.duelEnd(w);
      show('result', `<div class="mid"><p class="big">${w ? 'あなたの勝ち！' : '相手の勝ち！'}</p><p>${On.duelScore()}</p>${seeHtml('相手の答え')}</div><div class="col"><button class="b main" data-a="onNext">もう一回</button><p class="note" id="dnote"></p><button class="b" data-a="onLobby">待機場所へ（決まりを変える）</button><button class="b" data-a="onQuit">やめる</button></div>`); return see();
    }
    if (G.mode === 2) return round();
    const L = LEVELS[G.lv];
    show('result', `<div class="mid"><p class="big">${G.duel && G.duel.lost ? 'CPUに先に当てられた…' : G.bot && G.win && G.bot.last ? 'CPUに先に当てられた…' : G.rev ? '逆転勝利！' : G.win ? `${moves()}手で正解！` : '当てられなかった…'}</p><p>${L.name}・判定：${JN[G.judge]}${G.win && G.best ? '<br>最短記録！' : ''}</p>${G.title ? `<p class="odaiR">${G.title.replace(/[<>&]/g, '')}</p>` : ''}${seeHtml('答え')}${lastHtml()}${freshHtml()}</div>
      <div class="col"><button class="b main" data-a="start1" data-lv="${G.lv}" ${G.win ? 'data-again="1"' : ''}>もう一回</button><div class="two"><button class="b" data-a="solo">難しさを変える</button><button class="b" data-a="home">タイトル</button></div></div>`);
    see();
  }


  /* ---------- 5 ヴェリティから逃げる ---------- */
  let CHg = null;   // { punish: 罰ゲーム, g: 元のゲーム }
  const CH_FX = { 'はしれ': '速くなった！', 'まって': 'ヴェリティが止まった！', 'たすけて': 'ヴェリティを押し戻した！', 'あぶない': '危ない床が光る！', 'さよなら': '大きく引き離した！', 'にげろ': 'つかまらない！', 'こわい': 'ヴェリティが見えない…', 'いそげ': '加速の床が増えた！' };
  function chase(punish, endless) {
    stop(); const g = G; CHg = { punish: !!punish, g, endless: !!endless }; if (!punish) Rec.start();
    show('chase', head(punish ? '罰ゲーム' : 'ヴェリティから逃げろ') + `<div class="stage fp chase${endless ? ' endl' : ''}" id="stage"><div class="chbar"><i id="chp"></i><span>ゴール</span></div><p class="chnear" id="chn"></p><p class="chword" id="chw"></p><p class="chfx" id="chf"></p><p class="chcount" id="chc"></p><div class="chrear" aria-hidden="true"><span>うしろ</span></div><div class="stick" aria-hidden="true"><i></i></div><button class="round jump1" aria-label="ジャンプ">ジャンプ</button><div class="cap" id="cap" aria-live="polite"></div></div><p class="note chhelp">スティックで走る・ジャンプで跳ぶ。ネタの壁は跳びこえ、ネタの床はすぐ落ちる。巨大ヴェリティにつかまる前にゴールへ！</p>`);
    const st = $('#stage'); View3D.calm(); View3D.mount(st);
    View3D.chase({ skin: askin(), endless: !!endless, on: (k, v) => {
      if (k === 'prog' && CHg) { const ml = Music.laps(), lp = ml != null && Music.track === 'chase' ? ml - (CHg.lb != null ? CHg.lb : (CHg.lb = Math.min(ml, CHg.lap || 0))) : Math.floor(View3D.chaseRunT() / 48.04);   // BGMが一周するごとにボーナス（曲が止まっていれば走った時間で数える）
        if (lp > (CHg.lap || 0)) { CHg.lap = lp; View3D.chasePush(); confetti(1); snd('pinpon'); Rec.mark('一周した', 3, 3); const e = $('#chf'); if (e) { e.textContent = lp > 1 ? `${lp}周した！ ヴェリティを引き離した` : '一周した！ ヴェリティを引き離した'; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); clearTimeout(e._t); e._t = setTimeout(() => { e.textContent = ''; }, 3500); } } }
      if (k === 'count') { const e = $('#chc'); if (e) { e.textContent = v > 0 ? v : 'にげろ！'; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); if (!v) later(() => { if (e) e.textContent = ''; }, 900); } snd(v > 0 ? 'tap' : 'go'); return; }
      if (k === 'prog' && v.m != null) { CHg.m = v.m; const b = $('#chp'), sp = $('.chbar span'), n = $('#chn'); if (b) b.style.width = '0'; if (sp) sp.textContent = v.m + 'm'; if (n) { n.textContent = v.d < 4 ? 'うしろ！' : ''; n.classList.toggle('on', v.d < 4); } return; }
      if (k === 'prog') { const b = $('#chp'), n = $('#chn'); if (b) b.style.width = Math.round(v.p * 100) + '%'; if (n) { n.textContent = v.d < 4 ? 'うしろ！' : ''; n.classList.toggle('on', v.d < 4); } return; }
      if (k === 'talk') { cap1('h', `ヴェリティ「${v[0]}」`); Voice.say(v[1]); return; }
      if (k === 'fx') { CHg.made = (CHg.made || 0) + 1; const t = CH_FX[v] || ''; snd(v === 'こわい' ? 'zero' : 'go'); const e = $('#chf'); if (e) { e.textContent = `「${v}」${t}`; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); clearTimeout(e._t); e._t = setTimeout(() => { e.textContent = ''; }, 5000); } return; }
      if (k === 'letter') { const e = $('#chw'); if (e) e.innerHTML = v.hand.map(ch => `<b>${ch}</b>`).join('');   // 取った字（手もち）だけ見せる
        if (v.done) { (CHg.words = CHg.words || []).push(v.done); snd('pinpon'); if (!CHg.endless) { const f = $('#chf'); if (f) { f.textContent = `「${v.done}」ができた！ +${v.done.length * 100}点`; f.classList.remove('pop'); void f.offsetWidth; f.classList.add('pop'); clearTimeout(f._t); f._t = setTimeout(() => { f.textContent = ''; }, 3000); } } } else snd('pon'); return; }
      if (k === 'fall') { snd('zero'); return; }
      if (k === 'escape') { Rec.mark('にげきった', 4, 4); snd('win'); confetti(2); cap1('a', 'にげきった！'); Voice.say('a.r.yossha'); later(() => chaseEnd(true), 4200); return; }
      if (k === 'caught') { Rec.mark('つかまった', 3, 6); snd('scream'); cap1('h', 'ヴェリティ「つかまえた」'); Voice.say('h.ch.tsukamaeta'); return; }
      if (k === 'dark') { st.classList.add('dark'); snd('laugh'); const sk = () => { if (!CHg) return; noTap = Date.now() + 600; chaseEnd(false); }; st.addEventListener('pointerdown', sk, { once: true }); later(sk, 5200); const tip = document.createElement('p'); tip.className = 'chskip'; tip.textContent = 'タップでスキップ'; st.appendChild(tip); return; }   // 骸骨ダンスはタップで飛ばせる
    } });
  }
  function chPts(rows, pt, best) {   // エンドレスの結果：距離の記録を見せてから、点数に直す
    const e = $('#chpts'); if (!e) return; e.innerHTML = rows.filter(Boolean).map(([t, v]) => `<p class="note">${t} … ${v}点</p>`).join('') + `<p class="big2">0点</p><p class="note">${best}</p>`;
    const b = e.querySelector('.big2'), t0 = performance.now(), go = () => { const k = Math.min(1, (performance.now() - t0) / 900); if (!b.isConnected) return; b.textContent = Math.round(pt * k) + '点'; if (k < 1) requestAnimationFrame(go); else snd('pinpon'); }; go();
  }
  function chasePick() {   // 逃げるモード：ゴールまで／エンドレスを選ぶ
    show('result', head('ヴェリティから逃げろ') + `<div class="mid"><p class="big">ヴェリティから逃げろ</p><p class="note">エンドレスの最高記録：${S.chaseBest ? S.chaseBest + 'm' : 'まだなし'}</p></div><div class="col"><button class="b main" data-a="chaseRun">ゴールまで逃げる</button><button class="b main" data-a="chaseEndless">エンドレス（どこまで逃げられるか）</button><button class="b" data-a="home">タイトル</button></div>`);
  }
  function chaseEnd(win) {
    if (!CHg) return; View3D.chaseEnd(); const c = CHg; CHg = null; if (!(c && c.punish)) Rec.finish(ok => { if (ok) offerRec(); });
    if (c && c.punish && c.g) { G = c.g; if (win) { G.win = true; G.rev = true; } return result(); }   // 罰ゲーム：逃げ切れたら逆転勝利
    if (c && c.endless) { const m = c.m || 0, nb = m > (S.chaseBest || 0); if (nb) { S.chaseBest = m; save(); }
      const pt = m * 10 + (c.lap || 0) * 1000 + (c.made || 0) * 200, nbp = pt > (S.chaseBestPt || 0); if (nbp) { S.chaseBestPt = pt; save(); }   // 距離のあとで点数に直す（一周しても距離は増やさない）
      later(() => chPts([[`距離 ${m}m × 10`, m * 10], c.lap ? [`一周ボーナス ×${c.lap}`, c.lap * 1000] : null, c.made ? [`できた言葉 ×${c.made}`, c.made * 200] : null], pt, nbp ? '点数の最高記録！' : `点数の最高記録 ${S.chaseBestPt}点`), 900);
      return show('result', `<div class="mid"><p class="big">${m}m 逃げた</p><p>${nb ? '最高記録！' : `最高記録 ${S.chaseBest || 0}m`}</p><div class="chpts" id="chpts"></div></div><div class="col"><button class="b main" data-a="chaseEndless">もう一回（エンドレス）</button><button class="b" data-a="chaseRun">ゴールまで逃げる</button><button class="b" data-a="home">タイトル</button></div>`); }
    show('result', `<div class="mid"><p class="big">${win ? 'にげきった！' : 'つかまった…'}</p><p>${win ? '巨大ヴェリティから逃げ切った' : '暗い空間で骸骨が踊っている…'}</p>${c && c.words && c.words.length ? `<p class="note">できた言葉：${c.words.map(w => `「${w}」`).join('')} +${c.words.join('').length * 100}点</p>` : ''}${c && c.lap ? `<p class="note">一周ボーナス ×${c.lap}：+${c.lap * 1000}点</p>` : ''}</div><div class="col"><button class="b main" data-a="chaseRun">もう一回</button><button class="b" data-a="chaseEndless">エンドレス</button><button class="b" data-a="home">タイトル</button></div>`);
  }

  /* ---------- 2人 ---------- */
  const P = i => `プレイヤー${i}`, MISS = 99;   // MISS：当てられなかったときの手数
  const setter = () => T.on ? On.setterName() : P(T.round === 1 ? 1 : 2), guesser = () => T.on ? '相手' : P(T.round === 1 ? 2 : 1);
  const setHead = () => T.on ? head('あなたが出題', `${T.round}回戦`) : head(`${setter()}が出題`, `${T.round}回戦 / 2`);
  function start2(lv) { T = { lv, round: 1, moves: [0, 0], manual: S.manual }; setRound(); }
  function setRound() {
    stop(); T.set = T.row1 = null; T.no2 = T.no3 = false; G = newGame(T.on ? 3 : 2, T.lv, null); G.ans = null; G.slots = stars(G.slots.length);
    if (rule1() === 'diet') { const f = rulePool('diet').find(x => x !== 'hamster') || 'burger'; G.slots = G.slots.map(() => f); sel = f; }   // ダイエット回はゲイティを置かない
    show('set', setHead() + `<div class="say"><div class="who">${SHELF}</div><p>${T.on ? '' : guesser() + 'に見えないように、'}答えを並べてね</p></div><div class="shelf"><p class="empty">キャラをえらんでマスに置く<br>同じキャラを何体置いてもいい</p></div>` + comp(movie() ? 'つぎへ' : '隠す', 'hide', 'おまかせ', 'auto'), 'game');
  }
  function setRow2() {
    T.row1 = { a: G.slots.map(x => x && R(x)), v: G.v.slice() }; G.slots = Array(G.slots.length).fill(null); G.v = zeros(G.slots.length);
    show('set', setHead() + `<div class="say"><div class="who">${SHELF}</div><p>2段目の答えを並べてね</p></div><div class="shelf"><p class="empty">1段目を全部当てたら、2段目に挑戦<br>全部うめなくていい（置いた場所のまま。空けたマスは使わない）</p><button class="b" data-a="no2">2段目は作らない</button></div>` + comp('つぎへ', 'hide', 'おまかせ', 'auto'), 'game');
  }
  // 動画モード：隣の部屋にかくす「最後の1体」を、出題者がえらぶ
  function setLast() {
    T.set = { a: G.slots.slice(), v: G.v.slice() }; G = newGame(T.on ? 3 : 2, T.lv, null); G.ans = null; G.pool = lastPool(); G.slots = [null]; G.v = [rand(VARIANTS)];   // 最初は空（えらばずに隠すとゲイティになっていた）
    show('set', setHead() + `<div class="say"><div class="who">${SHELF}</div><p>隣の部屋にかくす、最後の1体をえらんでね</p></div><div class="shelf"><p class="empty">並びを全部当てたら、この1体に挑戦<br>${guesser()}は6体の候補から${TRY}回以内に当てる</p><button class="b" data-a="no3">隣の部屋は作らない</button></div>` + comp('隠す', 'hide', 'おまかせ', 'auto'), 'game');
  }
  function hide() {
    if (T && T.duel) return duelGo();
    if (movie() && !T.row1 && !T.no2) { snd('go'); return setRow2(); }
    if (movie() && T.row1 && !T.set && !G.fin && G.slots.length > 1 && !G.slots.some(Boolean)) return toast('2段目に1体以上置いてね');
    if (movie() && !T.set && !T.nolast && !T.no3) { snd('go'); G.slots = G.slots.map(R); return setLast(); }   // 2段目は詰めない（置いた場所のまま）。サブスクライビティは登録ずみだけ
    if (T.set && !G.slots[0]) return toast('隣の部屋にかくす1体を置いてね');
    const s = T.set, last = s && R(G.slots[0]), a = (s ? s.a : G.slots.slice()).map(x => x && R(x)), v = s ? s.v : G.v.slice();
    const r1 = T.row1, a1 = r1 ? r1.a : a, v1 = r1 ? r1.v : v;
    if (T.on) return On.ready(a1, v1, last, r1 ? a : null, r1 ? v : null);
    G = newGame(2, T.lv, a1, v1); if (r1) { G.ans2 = a; G.av2 = v; } if (last) G.last = last; keep(); snd('go'); pass(guesser(), '回答者', '答えは棚にかくしました。', 'game');   // keep：受け渡し画面で読み込み直しても「つづきから」で戻れる
  }
  function pass(who, role, msg, next) {
    T.next = next;
    show('pass', `<div class="mid"><div class="pic">${SHELF}</div><p class="big">${role}に渡してね</p><p>${msg}</p></div><button class="b main" data-a="took">${who}が受け取った</button>`, 'pass');
  }
  function manual() {
    const r = T.row, t = r.r.marks.some((m, i) => m === 'semi' && !semi(i)) ? LINES.semi : line(r.r.hit, r.g.length);
    show('judge', head(`${setter()}が判定`) + `<div class="mid"><div><p>答え</p>${ansHtml()}</div><div><p>${guesser()}の予想</p><div class="ans">${r.g.map((x, i) => `<div>${x ? svg(x, r.v[i]) : ''}</div>`).join('')}</div></div><p class="note">位置も合っているのは${r.r.hit}個。ふつうに返すなら「${t}」</p></div>
      <div class="two">${['zero', 'one', 'some', 'almost', ...(r.r.semi ? ['semi'] : [])].map(k => `<button class="b ${LINES[k] === t ? 'main' : ''} ${k === 'semi' ? 'wide' : ''}" data-a="reply" data-k="${k}">${LINES[k]}</button>`).join('')}</div>`);
  }
  const mv = i => T.moves[i] === MISS ? '当てられず' : T.moves[i] + '手';
  function round() {
    if (T.round === 1) return show('round', `<div class="mid"><p class="big">${guesser()}<br>${G.win ? mv(0) + 'で正解！' : '当てられず'}</p>${seeHtml('答え')}${lastHtml()}${freshHtml()}<p>次は${guesser()}が出題する番</p></div><button class="b main" data-a="swap">攻守交代</button>`), see();
    // moves[0]=プレイヤー2の手数、moves[1]=プレイヤー1の手数
    const w = versus(T.moves[1], T.moves[0]);
    show('final', `<div class="mid"><p class="big">${w ? P(w) + 'の勝ち！' : '引き分け！'}</p><div class="vs"><div class="panel ${w === 1 ? 'w' : ''}">${P(1)}<b>${mv(1)}</b></div><div class="panel ${w === 2 ? 'w' : ''}">${P(2)}<b>${mv(0)}</b></div></div>${seeHtml('2回戦の答え')}${lastHtml()}${freshHtml()}</div>
      <div class="col"><button class="b main" data-a="start2" data-lv="${T.lv}">もう一回</button><div class="two"><button class="b" data-a="duo">難しさを変える</button><button class="b" data-a="home">タイトル</button></div></div>`);
    see(); if (w) confetti();
  }

  /* ---------- スキン ---------- */
  const K = { role: 'a', tab: 'set', part: 0, col: '#e8322b', tool: 'pen', c: null, undo: [] };
  const toast = t => { const o = document.createElement('div'); o.className = 'toast'; o.setAttribute('role', 'status'); o.textContent = t; document.body.append(o); setTimeout(() => o.remove(), 1900); };
  const RN = { a: '回答者', q: '出題者' }, skinC = () => K.tab === 'draw' && K.c ? K.c : Skin.get(S.skin[K.role], K.role);
  const partsNow = () => { const s = S.skin[K.role]; return s.kind === 'parts' ? s.p : { ...(Skin.PRESETS[s.kind === 'set' ? s.n : 0].p) }; };
  function skinScreen() {
    const sc = $('.scroll'), y = scr === 'skin' && sc ? sc.scrollTop : 0, s = S.skin[K.role]; let body = '';
    if (K.tab === 'draw' && !K.c) { K.c = Skin.flat(Skin.get(s, K.role)); K.undo = []; }
    if (K.tab === 'set') body = (S.mine.length ? `<h3>保存したスキン</h3><div class="skins">${S.mine.map((m, i) => `<div class="mine"><button data-a="skMine" data-n="${i}" aria-pressed="${JSON.stringify(m) === JSON.stringify(s)}"><canvas width="72" height="136" data-m="${i}"></canvas><span>保存${i + 1}</span></button><button class="del" data-a="skDel" data-n="${i}" aria-label="保存${i + 1}を消す">✕</button></div>`).join('')}</div><h3>はじめからあるスキン</h3>` : '') + `<div class="skins">${Skin.PRESETS.map((p, i) => `<button data-a="skSet" data-n="${i}" aria-pressed="${s.kind === 'set' && s.n === i}"><canvas width="72" height="136" data-n="${i}"></canvas><span>${p.name}</span></button>`).join('')}</div>`;
    if (K.tab === 'parts') { const p = partsNow(); body = Skin.PART.map(([k, n, c]) => `<h3>${n}</h3><div class="chips">${c ? Skin.COL[c].map(v => `<button class="sw" style="background:${v}" data-a="skOpt" data-k="${k}" data-v="${v}" aria-label="${n} ${v}" aria-pressed="${p[k] === v}"></button>`).join('') : Skin.OPT[k].map((v, i) => `<button data-a="skOpt" data-k="${k}" data-v="${i}" aria-pressed="${p[k] === i}">${v}</button>`).join('')}</div>`).join(''); }
    if (K.tab === 'draw') body = `<div class="chips">${Skin.EDIT.map(([n], i) => `<button data-a="skPart" data-n="${i}" aria-pressed="${K.part === i}">${n}</button>`).join('')}</div><canvas id="pix" aria-label="マス目に色を塗る"></canvas>
      <div class="chips">${[...new Set([...Skin.COL.skin, ...Skin.COL.any, '#1a1a26'])].map(v => `<button class="sw" style="background:${v}" data-a="skCol" data-v="${v}" aria-label="色 ${v}" aria-pressed="${K.col === v}"></button>`).join('')}<label class="sw any">好きな色<input type="color" id="skany" value="${K.col}"></label></div>
      <div class="chips tools"><button data-a="skTool" data-k="pen" aria-pressed="${K.tool === 'pen'}">ペン</button><button data-a="skTool" data-k="fill" aria-pressed="${K.tool === 'fill'}">全部ぬる</button><button data-a="skTool" data-k="pick" aria-pressed="${K.tool === 'pick'}">色をひろう</button><button data-a="skUndo" ${K.undo.length ? '' : 'disabled'}>もどす</button></div>`;
    if (K.tab === 'file') body = `<div class="panel"><p class="note">マイクラのスキン画像（PNG、64×64 か 64×32）を読みこめます。画像はこの端末に保存し、オンライン対戦のときだけ相手に送ります。</p><label class="b main file">画像をえらぶ<input type="file" id="skfile" accept="image/png"></label><p class="note" id="skmsg" role="status"></p><button class="b" data-a="skSave">今のスキンを画像で保存</button></div>`;
    show('skin', head('スキン') + `${seg('skRole', K.role, Object.entries(RN))}<div class="skview ${K.tab}"><canvas width="126" height="238" id="skf"></canvas><canvas width="126" height="238" id="skb"></canvas></div><button class="b keep" data-a="skKeep">このスキンを保存${S.mine.length ? `（${S.mine.length}/12）` : ''}</button>${seg('skTab', K.tab, [['set', 'えらぶ'], ['parts', '組む'], ['draw', '描く'], ['file', '読みこむ']])}<div class="scroll">${body}</div>`);
    $('.scroll').scrollTop = y; preview(); document.querySelectorAll('.skins canvas[data-n]').forEach(c => Skin.draw(c, Skin.get({ kind: 'set', n: +c.dataset.n }, K.role)));
    document.querySelectorAll('.skins canvas[data-m]').forEach(c => { const k = Skin.get(S.mine[+c.dataset.m], K.role), d = () => Skin.draw(c, k); d(); if (k.ready) k.ready.then(d); }); pix();
  }
  function preview() { const c = skinC(), d = () => { if ($('#skf')) { Skin.draw($('#skf'), c); Skin.draw($('#skb'), c, true); } }; d(); if (c.ready) c.ready.then(d); }
  const zone = () => Skin.EDIT[K.part][1];
  function pix() {
    const el = $('#pix'); if (!el) return; const [a, f] = zone()[0], [x, y, w, h] = Skin.rect(a, f), q = 32; el.width = w * q; el.height = h * q; el.style.aspectRatio = w + '/' + h; el.style.width = `min(100%,${w * 34}px,calc(44vh*${w}/${h}))`;
    const c = el.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(K.c, x, y, w, h, 0, 0, w * q, h * q); c.strokeStyle = '#14142840'; c.lineWidth = 1; for (let i = 0; i <= w; i++) { c.beginPath(); c.moveTo(i * q, 0); c.lineTo(i * q, h * q); c.stroke(); } for (let j = 0; j <= h; j++) { c.beginPath(); c.moveTo(0, j * q); c.lineTo(w * q, j * q); c.stroke(); }
  }
  function dab(e) {
    const el = $('#pix'), r = el.getBoundingClientRect(), [, , w, h] = Skin.rect(...zone()[0]), i = Math.floor((e.clientX - r.left) / r.width * w), j = Math.floor((e.clientY - r.top) / r.height * h); if (i < 0 || j < 0 || i >= w || j >= h) return; const c = Skin.ctxOf(K.c);
    if (K.tool === 'pick') { const z = Skin.rect(...zone()[0]), d = c.getImageData(z[0] + i, z[1] + j, 1, 1).data; K.col = '#' + [0, 1, 2].map(n => d[n].toString(16).padStart(2, '0')).join(''); K.tool = 'pen'; return; }
    c.fillStyle = K.col; zone().forEach(([a, f, flip]) => { const z = Skin.rect(a, f); if (K.tool === 'fill') c.fillRect(...z); else c.fillRect(z[0] + (flip ? w - 1 - i : i), z[1] + j, 1, 1); }); pix();
  }
  let stroke = null;
  const mark = () => { K.undo.push(Skin.copy(K.c)); if (K.undo.length > 30) K.undo.shift(); }, keepC = () => { S.skin[K.role] = { kind: 'data', d: K.c.toDataURL('image/png') }; save(); };
  document.addEventListener('pointerdown', e => { if (e.target.id !== 'pix' || stroke != null) return; stroke = e.pointerId; if (K.tool !== 'pick') mark(); dab(e); });
  document.addEventListener('pointermove', e => { if (e.pointerId === stroke && $('#pix') && K.tool === 'pen') dab(e); });
  // なぞった勢いがブラウザのスクロール扱いになると、次のタップが1回消えるので止める
  document.addEventListener('touchmove', e => { if (e.target.closest && e.target.closest('#pix,.stage.fp') && e.cancelable) e.preventDefault(); }, { passive: false });
  const strokeEnd = e => { if (e.pointerId !== stroke) return; stroke = null; if (scr !== 'skin' || !K.c) return; if (K.undo.length) keepC();
    preview(); const u = $('[data-a=skUndo]'); if (u) u.disabled = !K.undo.length;
    document.querySelectorAll('[data-a=skTool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === K.tool)); document.querySelectorAll('[data-a=skCol]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === K.col)); };
  document.addEventListener('pointerup', strokeEnd); document.addEventListener('pointercancel', strokeEnd);
  document.addEventListener('change', e => {
    if (e.target.id === 'skany') { K.col = e.target.value; skinScreen(); }
    if (e.target.id === 'skfile' && e.target.files[0]) {
      const u = URL.createObjectURL(e.target.files[0]), im = new Image(), msg = t => { const m = $('#skmsg'); if (m) m.textContent = t; }, role = K.role;
      im.onload = () => { try { S.skin[role] = { kind: 'data', d: Skin.fromImage(im).toDataURL('image/png') }; K.c = null; save(); if (scr === 'skin') { skinScreen(); msg('読みこみました。'); } } catch (_) { msg('スキンの画像ではないようです。64×64 か 64×32 のPNGをえらんでください。'); } URL.revokeObjectURL(u); };
      im.onerror = () => { msg('画像を開けませんでした。'); URL.revokeObjectURL(u); }; im.src = u;
    }
  });
  const SK = {
    skRole(d) { K.role = d.k; K.c = null; skinScreen(); }, skTab(d) { K.tab = d.k; K.c = null; skinScreen(); $('.scroll').scrollTop = 0; },
    skSet(d) { S.skin[K.role] = { kind: 'set', n: +d.n }; save(); skinScreen(); },
    skKeep() { const k = JSON.stringify(S.skin[K.role]); if (S.mine.some(m => JSON.stringify(m) === k)) { toast('もう保存してあります'); return; } if (S.mine.length >= 12) { toast('保存できるのは12こまで。いらないのを✕で消してね'); return; } S.mine.push(JSON.parse(k)); save(); toast('保存しました。「えらぶ」の上に出ます'); skinScreen(); },
    skMine(d) { const m = S.mine[+d.n]; if (!m) return; S.skin[K.role] = JSON.parse(JSON.stringify(m)); K.c = null; save(); skinScreen(); },
    skDel(d) { S.mine.splice(+d.n, 1); save(); skinScreen(); },
    skOpt(d) { const p = { ...partsNow() }; p[d.k] = d.v[0] === '#' ? d.v : +d.v; S.skin[K.role] = { kind: 'parts', p }; save(); skinScreen(); },
    skPart(d) { K.part = +d.n; skinScreen(); }, skCol(d) { K.col = d.v; if (K.tool === 'pick') K.tool = 'pen'; skinScreen(); }, skTool(d) { K.tool = d.k; skinScreen(); },
    skUndo() { if (K.undo.length) { K.c = K.undo.pop(); keepC(); skinScreen(); } },
    skSave() { const c = Skin.get(S.skin[K.role], K.role), go = () => { const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'skin.png'; a.click(); }; c.ready ? c.ready.then(go) : go(); }
  };

  /* ---------- オンライン（online.js） ---------- */
  const On = Online({
    hostify, $, show, head, seg, svg, later, stop, open, close, snd, BY, CATS, VARIANTS, LEVELS, LINES, judge, reply, talk, base, rand, on3, title, toast, nmOf, capOff, levels, save, newGame, opening, game, goBtn, v3, caption, confetti, moves, answer, bossMiss, setRound, face, makeAnswer, paint, submit, rebuild() { fresh3 = true; }, duelLive(s, v) { const D = G && G.duel; if (!D || !D.on) return; D.live = s; D.liveV = v; if (!busy) v3(); }, other, fixAt(i) { if (G && !busy && G.semi && G.semi[i]) fix(i); }, hint, short, duelSet, duelSetBy, duelAskBy, duelReplyBy, duelHintBy, duelPass(i) { const D = G && G.duel; if (!D || !D.on) return; if (Number.isInteger(i) && i >= 0 && i < D.mine.length) D.op.kept[i] = true; D.turn = 0; if (!busy) stage(); }, emoteBy, soloHint: k => { if (G && scr === 'game' && !G.done) soloHintAsk(k); }, hintsFor, hintKey, hintText: (id, n) => { const L = (window.HINTS || {})[id]; return n >= 0 && L && L[n] ? L[n][1] : BY[id] ? BY[id].desc.split('。')[0] : ''; }, duelHintGot: x => cap1('c', x ? `相手「${x}」` : '相手「教えないよ」'), duelOver: () => !!(G && G.duel && G.done), bossRe() { if ($('.stage.boss')) boss(); else { v3(); goBtn(); } }, enterToo() { if (toNext()) View3D.enter(); },
    get TAUNT() { return TALKS; }, dietSkin: () => diet() ? obesSkin() : null,   // オンラインのダイエット回：ほかの回答者もオベシティの絵

    get S() { return S; }, get G() { return G; }, get sel() { return sel; }, get busy() { return busy; }, set busy(x) { busy = x; }, setG(g) { G = g; }, setT(t) { T = t; }, genre(g) { gen1 = g; }
  });

  /* ---------- 操作 ---------- */
  const A = {
    ...On.A,
    help1, next: () => View3D.enter(), skin: () => skinScreen(), ...SK, home: title, solo: () => { stop(); levels(false); }, duo: () => { stop(); levels(true); }, dex, conf, help, close,
    back() {
      if (scr === 'game' && G.done) return;
      if (scr === 'game' && G.mode === 1) return title();   // 途中は保存してある
      if (scr === 'lv3') return On.A.on();
      if (On.playing) return On.A.onQuit();
      if (PLAY.includes(scr)) return ask('対戦をやめてタイトルにもどりますか？', 'もどる', 'quit');
      title();
    },
    quit() { On.forget(); close(); title(); },   // 自分でやめたら、戻るボタンは出さない
    resume() { stop(); G = S.game; if (G && G.mode === 2) { T = Object.assign({ lv: G.lv, round: 1, moves: [0, 0], manual: S.manual }, S.gameT || {}); G.chant = null; busy = false; sel = STAR; tab = 'all'; word = ''; return pass(guesser(), '回答者', 'つづきから遊びます。', 'game'); }   /* 2人用：回答者に渡すところから */
    if (G) { G.chant = null; if (G.bot) { G.bot.go = 0; } } busy = false; sel = STAR; tab = 'all'; word = ''; game(); },   // 途中の掛け声・CPUの入室待ちは持ちこさない（つづきから止まらないように）
    start1(d) { if (S.rival === 'duel' && S.judge === 'movie') return duelSet(d.lv); if (S.game && scr === 'lv1') return ask('途中のゲームがあります。新しく始めると消えます。', '始める', 'force" data-lv="' + d.lv); A.force(d); },
    force(d) { close(); stop(); View3D.bot(null); botSkin = null; G = newGame(1, d.lv, makeAnswer(poolOf(d.lv), LEVELS[d.lv].n)); special(G); if (G.host) { const g0 = G; later(() => { if (G === g0) { caption('q', HOSTS[g0.host].hi); Voice.say('q.host.' + g0.host); } }, 2600); } if (movie() && S.rival !== 'duel') G.title = odai(G, rule1(), LEVELS[G.lv]);   /* 8 お題のタイトル（お題に合わせて答えも決める） */ if (movie()) { if (!G.shape && !G.rule) { G.ans2 = short(makeAnswer(G.pool, G.ans.length)); G.av2 = G.av.slice(); if (S.tiers === 'many' && !S.rival) G.more = Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => [short(makeAnswer(G.pool, G.ans.length)), G.av.slice()]); }   /* 段がたくさん：3〜5段 */ if (S.rival === true) { G.bot = { turn: 0, last: 0, hk: '', hn: 0, hit: S.botHit !== false, far: false }; G.free = true; } } if (d.again) G.again = true; keep(); opening(); game(); if (G.run) { const g1 = G; later(() => G === g1 && G.run && talks([['q', '橋、渡れないだろ', 'q.d.hashi']], g1), 7000); }   /* 2081 */ if (G.title) { $('#fx').innerHTML = ''; const b = document.createElement('div'); b.className = 'odaiBig'; b.textContent = G.title; $('#fx').append(b); } },
    start2: d => start2(d.lv), swap() { T.round = 2; setRound(); }, hide,
    auto() { fill(makeAnswer(G.pool, G.slots.length)); },
    reset() { if (!busy && myT()) { if (movie()) { if (G.slots.includes(null) && !G.chant) chant(sel); } else fill(stars(G.slots.length)); } },
    log,
    took() { if (T.next === 'judge') return manual(); const r = T.row; if (!(r && r.say)) { opening(); return game(); } game(); T.row = null; G.rows.push(r); answer(r); },
    reply(d) { T.row.say = LINES[d.k]; pass(guesser(), '回答者', '判定が決まりました。', 'game'); },
    go: () => submit(),
    slot(d) { if (G && G.duel && G.duel.view) return duelHit(+d.i); put(+d.i, sel); },
 ham1() { hammer(); hamBtn(); }, tau1() { const t = $('.taunts'); if (t) t.hidden = !t.hidden; },
    cam1() { View3D.tps = !View3D.tps; const b = $('.cam1'); if (b) b.textContent = View3D.tps ? '三人称' : '一人称'; View3D.wake && View3D.wake(600); },   // 15 自由カメラ：一人称と三人称を切りかえ
    emo1() { const r = $('.emoRing'); if (r) r.hidden = !r.hidden; }, emo(d) { emote(d.k); },
    chaseGo() { chasePick(); },
    chaseRun() { chase(false); },
    chaseEndless() { chase(false, true); },
    finTalk() { finTalk(); }, finAsk(d) { finAsk(d.k, d.id); },
    zuru() {   // おバカ出題者回：言い間違えに「ズルだろ！」。間違えていたら言い直す（判定はそのまま・罰なし）
      const t = $('.taunts'); if (t) t.hidden = true; if (!G || !G.baka) return; cap1('a', 'ズルだろ！'); Voice.say('a.t.zuru'); const g = G, b = G.bakaLast; G.bakaLast = null;
      later(() => { if (G !== g) return; if (b) talks([['q', 'あ、言いまちがえた！', 'q.iima'], ['q', b.key === 'there' ? `${BY[b.id].name}は、あるけど、そこじゃない` : `${BY[b.id].name}じゃない`, `q.${b.key}.${b.id}`]], g); else { caption('q', 'ズルなんかしてないよ'); Voice.say('q.zurunai'); } }, 1100); Rec.mark('ズルだろ', 1, 5);
    },
    tau(d) { const t = $('.taunts'), w = TALKS[d.k]; if (t) t.hidden = true; if (!w) return; cap1('a', w); Voice.say('a.t.' + d.k); if (d.k === 'hint' && G && G.duel) return duelHintAsk(); if (G && G.mode === 3) On.taunt(d.k); if ((d.k === 'hint' || d.k === 'ask') && G && scr === 'game' && !G.done && (G.mode !== 3 || On.cpuOwner())) return soloHintAsk(d.k); if ((d.k === 'hint' || d.k === 'ask') && G && G.mode === 3) return;   /* オンライン：人の出題者が選んで教える／CPUの出題者は持ち主が答える */ if (NOPE[d.k] && !(G && G.mode === 3 && On.live)) { const g = G; later(() => { if (G === g) { caption('q', NOPE[d.k][0]); Voice.say(NOPE[d.k][1]); } }, 1300); } else if (G && G.bot && TAUNT[d.k] && Math.random() < .5) later(() => botSays(pick(Object.keys(TAUNT).filter(k => k !== d.k))), 1100); },
    hintGive(d) { duelHintGive(d.k); },
    rival(d) { S.rival = d.k === 'duel' ? 'duel' : d.k === '1'; save(); levels(false); }, botHit(d) { S.botHit = d.k === '1'; save(); levels(false); }, face(d) { S.face = d.k === '1'; save(); levels(false); },
    cheat(d) {   // カンニング（動画2125の図解）：空いたマスの下のブロックを壊すと、その下に並んだ答えが見える。1試合に1回。オチは次の段で出題者の「ズルしたのに、まだ勝ってないじゃん！！」
      const i = +d.i; if (!G || G.cheat || G.done || G.fin || busy || G.slots[i] || kept(i) || !G.ans[i]) return;
      G.cheat = true; G.peek = { i, id: base(G.ans[i]) }; save(); Rec.mark('カンニング', 1, 4); View3D.breakCap(i, base(G.ans[i])); v3();
    },
    put1() { const i = View3D.aim; if (i < 0 || busy || G.done || !myT()) return; const c = G.fin ? null : G.slots[i]; if (c && base(c) === sel && !pair(sel) && !semi(i)) return; put(G.fin ? 0 : i, sel); },
    pal(d) { if (busy) return; choose(d.id); if (G.fin) bossPut(d.id); },
    tab(d) { tab = d.k; word = ''; $('#word').value = ''; document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === tab)); $('#pal').innerHTML = palItems(); $('#pal').scrollLeft = 0; },
    judge(d) { S.judge = d.k; save(); scr === 'conf' ? conf() : levels(scr === 'lv2'); },
    capoff() { if (!G || !G.capDumb || G.capOff || busy) return; G.capOff = true; G.capDumb = false; keep(); Rec.mark('キャップ没収', 2, 4); const g = G; busy = true; goBtn();   // 回答者がキャピティのキャップを没収
      const b = $('.helper'); if (b) { b.dataset.a = 'help1'; b.disabled = true; b.classList.add('ban'); b.innerHTML = `<b>${helpTag()}</b>${svg(face())}`; } if (on3()) v3();
      talks([['h', 'なんで？', 'h.cp.why'], ['a', 'バカだから。<br>キャップ没収！', 'a.capoff'], ['h', 'えー！？', 'h.cp.e']], g).then(() => { if (G === g) { busy = false; goBtn(); } }); },
    tiers(d) { S.tiers = d.k === 'many' ? 'many' : ''; save(); levels(false); },
    shape(d) { S.shape = ['line', 'stairs', 'tower', 'stack'].includes(d.k) ? d.k : ''; save(); levels(false); },
    lvPre(d) { if (LEVELS[d.k]) { S.lvc = { ...lvOf(d.k), g: S.lvc.g }; save(); levels(scr === 'lv3' ? 'on' : scr === 'lv2'); } },
    lvN(d) { S.lvc.n = +d.k; save(); levels(scr === 'lv3' ? 'on' : scr === 'lv2'); }, lvP(d) { if (d.k === 'g') S.lvc.g = true; else { S.lvc.p = +d.k; S.lvc.g = false; } save(); levels(scr === 'lv3' ? 'on' : scr === 'lv2'); }, lvT(d) { S.lvc.t = +d.k; save(); levels(scr === 'lv3' ? 'on' : scr === 'lv2'); },
    sniff() {   // ダイエット回の能力：1ゲームに1回、においでまだ当てていないマスの食べ物と、同じ食べ物のマスが全部わかる（隣の部屋では使えない）
      if (busy || !G || G.sniffed || G.fin || G.rule !== 'diet' || !myT()) return;
      const left = G.ans.map((x, i) => i).filter(i => G.ans[i] && !kept(i)); if (!left.length) return;
      const id = base(G.ans[pick(left)]), at = left.filter(i => base(G.ans[i]) === id); G.sniffed = { id, at }; keep();
      const t = `クンクン…<br>${at.map(i => i + 1).join('・')}マス目は${BY[id].name}だ！`; caption('a', t); Voice.say('o.smell'); later(() => Voice.say('o.x.' + id), 1300);
      document.querySelectorAll('.sniff1').forEach(b => b.remove()); const m = $('#mut'); if (m) m.textContent = `におい：${at.map(i => i + 1).join('・')}マス目は${BY[id].name}`;
    },
    kvPick(d) { kvPick(d.k); }, kvBurst() { kvPick(STAR); kvPlay(); },
    rule(d) { S.rule = ['diet', 'opp'].includes(d.k) ? d.k : ''; save(); levels(false); },
    genre(d) { S.genre = !d.k ? [] : S.genre.includes(d.k) ? S.genre.filter(x => x !== d.k) : [...S.genre, d.k]; save(); levels(scr === 'lv3' ? 'on' : scr === 'lv2'); },
    manual(d) { S.manual = d.k === '1'; save(); levels(true); },
    no2() { if (!T.row1) return; G.slots = T.row1.a; G.v = T.row1.v; T.row1 = null; T.no2 = true; hide(); },   // 2段目は作らない
    no3() { if (!T.set) return; G.slots = T.set.a; G.v = T.set.v; T.set = null; T.no3 = true; hide(); },   // 隣の部屋は作らない
    sound(d) { S.sound = d.k === '1'; Sound.set(S.sound); save(); conf(); },
    lavaRun(d) { S.lavaRun = d.k === '1'; save(); conf(); },
    cmt(d) { S.cmt = d.k === '1'; save(); conf(); },
    rec(d) { S.rec = d.k === '1'; save(); conf(); },
    async hlMake() { const b = $('[data-a=hlMake]'); if (!b || b.disabled) return; b.disabled = true; b.textContent = '名シーン動画を作成中…';
      const ok = await Rec.highlight((d, t) => { b.textContent = `名シーン動画を作成中… ${Math.round(d)}/${Math.round(t)}秒`; });
      if (ok) { const box = $('.recbox'); if (box) box.remove(); offerRec(); } else { b.disabled = false; b.textContent = '名シーン動画を作れなかった'; } },
    async recSave(d) { const b = $('[data-a=recSave]'); if (b) b.disabled = true; const ok = await Rec.save(d.w || ''); if (b) { b.disabled = false; b.textContent = ok ? '保存した！（もう一度）' : '共有・保存'; } },
    recDl(d) { Rec.download(d.w || ''); },
    recFull() { const v = $('.recv'), t = $('.rect'); if (v) v.src = Rec.url(''); if (t) t.textContent = 'ショート動画'; document.querySelectorAll('[data-a=recSave],[data-a=recDl]').forEach(e => { e.dataset.w = ''; }); const f = $('[data-a=recFull]'); if (f) f.remove(); },
    bgm(d) { S.bgm = d.k === '1'; Music.set(S.bgm); save(); conf(); if (S.bgm) Music.play(); },
    menuBgm(d) { S.menuBgm = d.k === 'idk' ? 'idk' : 'own'; Music.song(S.menuBgm); save(); conf(); },
    bgmVol(d) { S.bgmVol = +d.k || 3; Music.vol(S.bgmVol); save(); conf(); },
    voice(d) { S.voice = d.k === '1'; Voice.set(S.voice); save(); conf(); if (S.voice) Voice.say('q.start'); },
    card: d => card(d.id), lock() { open('<h2>？？？</h2><p>まだ会っていません。答えに出てくると登録されます。</p><button class="b" data-a="close">とじる</button>'); },
    poke(d, el) { if (pair(d.id)) { el.innerHTML = svg(el.dataset.on ? d.id : other(d.id)); el.dataset.on = el.dataset.on ? '' : 1; } else if (d.id === 'randomity') el.innerHTML = svg(d.id, rand(VARIANTS)); if (el.animate) el.animate([{ transform: 'none' }, { transform: 'scale(1.1,.88)' }, { transform: 'translateY(-12px)' }, { transform: 'none' }], 320); snd('put'); },
    appShare: () => appShare(),
    wipe() { ask('戦績・図鑑・つづき・設定を全部消しますか？元にはもどせません。', '消す', 'wipe2'); },
    wipe2() { close(); try { localStorage.removeItem(KEY); } catch (_) { } S = fresh(); Sound.set(S.sound); Voice.set(S.voice); Music.vol(S.bgmVol); Music.song(S.menuBgm); Music.set(S.bgm); drawSprite(); title(); }
  };
  const QUIET = ['ham1', 'tau1', 'tau', 'help1', 'put1', 'slot', 'go', 'reset', 'auto', 'hide', 'poke', 'onHit', 'onWall', 'onSay'];
  let skip = 0;   // 引っぱった直後のタップを無視する
  View3D.onDrag = () => { skip = Date.now() + 80; };
  View3D.onCheat = i => { if (scr === 'game') Game_cheat(i); };
  View3D.onBlock = (k, kind, n) => { if (scr !== 'game') return; const p = $('#pal'); if (p) { const sl = p.scrollLeft; p.innerHTML = palItems(); p.scrollLeft = sl; } if (k === 'pick' && n === 1 && !G.blkTold) { G.blkTold = 1; const m = $('#mut'); if (m) m.textContent = 'ブロックを拾った！ 持ち物から選んで、タップした面に置ける'; } if (k === 'place' && !n && sel === '_blk') choose(lastSel || curPool()[0]); };   // 壊したブロックを拾った・置いた
  Voice.alt = () => !!(G && G.trio && G.trio.turn === 1);   // 回答者2人：2人目の番は高い声
  View3D.onSound = snd; View3D.onEnter = () => { if (G && toNext()) { timers.forEach(clearTimeout); timers = []; busy = false; boss(null, true); On.entered(); const g = G; setTimeout(() => { if (G === g) { caption('q', 'これはだれだ？'); if (!G.mirror) Voice.say('q.dare'); } }, Voice.left());   /* もう1人の回答者には持ち主から声が届くので、自分では言わない（二重になっていた） */ } };   // 声は切らない（言い終わってから「これはだれだ？」）
  let noTap = 0;   // 画面が切りかわった直後のタップを捨てる（スキップのタップが次の画面のボタンに入らないように）
  document.addEventListener('click', e => {
    if (Date.now() < noTap) { e.stopPropagation(); e.preventDefault(); return; }
    const b = e.target.closest('[data-a]');
    if (!b) {
      if (e.target === dlg) close();
      // 3D画面で少しはずれた所をタップしても、近くのマスに置く
      if (e.target.closest('.stage.fp') && !e.target.closest('.stick,.jump1,.pun1,.ham1,.tau1,.taunts,.hbar') && Date.now() >= skip) { if (View3D.ate && View3D.ate()) return; if (sel === '_blk' && scr === 'game') { View3D.vxPlace(e.clientX, e.clientY); return; } const d = scr === 'game' && G && (G.trio || G.bot) ? View3D.tapRival(e.clientX, e.clientY) : null; if (d) { punch(d); return; } const i = View3D.near(e.clientX, e.clientY); if (i >= 0) { if (scr === 'qgame') On.hit({ i }); else if (G && G.duel && G.duel.view) duelHit(i); else put(i, sel); } }
      return;
    }
    if (Date.now() < skip) return;
    if (!QUIET.includes(b.dataset.a)) snd('tap');
    A[b.dataset.a](b.dataset, b);
  });
  document.addEventListener('input', e => {
    if (e.target.id !== 'word') return;
    word = e.target.value; tab = 'all';
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === 'all'));
    $('#pal').innerHTML = palItems(); $('#pal').scrollLeft = 0;
  });
  document.addEventListener('wheel', e => { const p = e.target.closest && e.target.closest('.pal.long'); if (p && !e.deltaX) p.scrollLeft += e.deltaY; }, { passive: true });

  // ドラッグ。パレットが横に長いときは、横＝スクロール、上＝つかむ
  let D = null;
  const over = e => { const t = document.elementFromPoint(e.clientX, e.clientY); return t && t.closest('.slot'); };
  const endDrag = () => { if (D && D.gh) D.gh.remove(); document.querySelectorAll('.slot.over').forEach(x => x.classList.remove('over')); D = null; };
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.pc'); if (!b || busy || e.button || D) return;
    D = { id: b.dataset.id, x: e.clientX, y: e.clientY, pid: e.pointerId, free: e.pointerType === 'mouse' || !b.closest('.long'), v: rand(VARIANTS) };
  });
  document.addEventListener('pointermove', e => {
    if (!D || e.pointerId !== D.pid) return;
    if (!D.gh) {
      const dx = Math.abs(e.clientX - D.x), dy = Math.abs(e.clientY - D.y);
      if (Math.hypot(dx, dy) < 8) return;
      if (!D.free && dx > dy) { D = null; return; }
      D.gh = document.createElement('div'); D.gh.className = 'ghost'; D.gh.innerHTML = svg(D.id, D.v); document.body.append(D.gh); choose(D.id);
    }
    D.gh.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    const s = over(e); document.querySelectorAll('.slot').forEach(x => x.classList.toggle('over', x === s));
  });
  document.addEventListener('pointerup', e => {
    if (!D || e.pointerId !== D.pid) return;
    if (D.gh) { const s = over(e), d = D; skip = Date.now() + 60; endDrag(); if (s) put(+s.dataset.i, d.id, d.v); } else D = null;
  });
  document.addEventListener('pointercancel', endDrag);

  /* ---------- 更新（遊んでいる間は読み込み直さない） ---------- */
  if ('serviceWorker' in navigator && !REP && location.protocol !== 'file:') {
    let had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) { had = true; return; } pending = true; if (!HOLD.includes(scr)) location.reload(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { const f = () => r.update().catch(() => { }); f(); document.addEventListener('visibilitychange', () => { if (!document.hidden) f(); }); }).catch(() => { });
  }
  drawSprite(); Sound.set(S.sound); Voice.set(S.voice); Music.vol(S.bgmVol); Music.song(S.menuBgm); Music.set(S.bgm); title();
  { const r = new URLSearchParams(location.search).get('room'); if (r && /^\d{4}$/.test(r)) { history.replaceState(null, '', location.pathname + location.hash); On.A.on(); $('#code') && ($('#code').value = r); if ($('#code')) open(`<h2>オンライン対戦</h2><p>部屋 ${r} に入りますか？</p><div class="two"><button class="b" data-a="close">やめる</button><button class="b main" data-a="onGo">入る</button></div>`); } }
  window.Game = { get G() { return G; }, get T() { return T; }, get S() { return S; }, get scr() { return scr; }, get busy() { return busy; }, On, _lose: () => lose(), _chaseEnd: w => chaseEnd(w) };
})();
