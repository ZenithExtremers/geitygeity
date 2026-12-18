# セリフ音声 voices.bin を作る。変わったセリフだけ声を作り、ほかは今の voices.bin から使い回す（数秒で終わる）
# 使い方: python3 tools/make_voices.py <出題者> <回答者> <助っ人> <オベシティ>（どれも .htsvoice。オベシティは mei_angry）
# 必要なもの: pip install pyopenjtalk pyworld numpy、ffmpeg、node
# 中身: 先頭4バイト=目次の長さ、目次(JSON: {名前:[開始,長さ]})、そのあとにmp3をつなげたもの
import sys, os, json, struct, subprocess
import numpy as np, pyopenjtalk, pyworld
from pyopenjtalk.htsengine import HTSEngine
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
chars = json.loads(subprocess.check_output(['node', '-e', 'const C=require(process.argv[1]);console.log(JSON.stringify(C.CHARS.map(c=>[c.id,c.name,c.cat])))', os.path.join(ROOT, 'chars.js')]))
eng = {'q': HTSEngine(sys.argv[1].encode()), 'a': HTSEngine(sys.argv[2].encode()), 'h': HTSEngine(sys.argv[3].encode()), 'o': HTSEngine(sys.argv[4].encode())}

# 変えたセリフだけ作る：セリフは注文（Lazy）として集め、最後に、前と同じ注文のものは今の voices.bin から取り出し、変わったものだけ声を作る
# 前の注文は voices.json（名前→注文のハッシュ）に残す。--trust：今の voices.bin を正しいとみなして voices.json だけ作る
class Lazy:
    def __init__(self, *a): self.a = a
    def key(self): return __import__('hashlib').md5(json.dumps(self.a, ensure_ascii=False).encode()).hexdigest()[:12]
    def make(self): return _fast1(*self.a[1:4]) if self.a[0] == 'fast' else _scream(*self.a[1:5]) if self.a[0] == 'scream' else _say(*self.a[1:7])
def say(who, text, speed=1.15, tone=0.0, ask=False, fixed=False):
    global LAST; LAST = (who, text, speed, ask, fixed, tone); return Lazy('say', who, text, speed, tone, ask, fixed) if not tone else Lazy('say', who, text, speed, tone, ask, fixed, 'tone')   # 'tone'：声の高さが効いていなかった分を作り直す印
def _say(who, text, speed=1.15, tone=0.0, ask=False, fixed=False):
    # オベシティ（o）：元ネタ（Pie日本語）に合わせて、中心230〜260Hzの高くて明るい声。速め、抑揚を広げ、叫ぶと上がり、「？」は語尾上げ
    if who == 'o': speed, tone, ask = speed if fixed else 1.3, OB, ask or '？' in text or '?' in text
    e = eng['a' if who == 'b' else who]; e.set_speed(speed); e.add_half_tone(tone)   # b：回答者2人の2人目（回答者の声を高く）
    x = np.asarray(e.synthesize(pyopenjtalk.extract_fullcontext(text)), dtype=np.float64) / 32768
    sr = e.get_sampling_frequency()
    loud = np.where(np.abs(x) > .012)[0]
    x = x[max(0, loud[0] - int(sr * .02)):loud[-1] + int(sr * .06)]
    if who == 'o':
        f0, t = pyworld.harvest(x, sr); sp = pyworld.cheaptrick(x, f0, t, sr); ap = pyworld.d4c(x, f0, t, sr); v = f0 > 0
        if v.any(): m = np.median(f0[v]); f0[v] = m * (f0[v] / m) ** 1.3 * (1.12 if '！' in text or '!' in text else 1)
        x = pyworld.synthesize(f0, sp, ap, sr)
    if ask:   # 「？」は最後を上げる（Open JTalkは語尾が上がらないため）
        f0, t = pyworld.harvest(x, sr); sp = pyworld.cheaptrick(x, f0, t, sr); ap = pyworld.d4c(x, f0, t, sr)
        v = np.where(f0 > 0)[0]; end = v[-1]; s = max(0, end - 40); w = np.linspace(0, 1, end + 1 - s) ** 1.3
        top = np.median(f0[v]) * 1.4; seg = f0[s:end + 1]
        f0[s:end + 1] = np.where(seg > 0, np.maximum(seg, 1) ** (1 - w) * top ** w, 0)
        x = pyworld.synthesize(f0, sp, ap, sr)
    x = x / np.sqrt(np.mean(x ** 2)) * .16
    x = np.tanh(x * 1.1) / 1.1
    k = int(sr * .012); x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k)
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(sr), '-ac', '1', '-i', '-', '-ar', '24000', '-b:a', '40k', '-map_metadata', '-1', '-f', 'mp3', '-'],
                          input=(np.clip(x, -1, 1) * 32000).astype('<i2').tobytes(), stdout=subprocess.PIPE, check=True).stdout, len(x) / sr

def _scream(text, top, seed, who='a'):
    # ティの悲鳴：高い声で「ぎゃああ」と伸ばし、ふるえながら上がって最後に落ちる。息まじりにしてかすれさせる
    rng = np.random.default_rng(seed); e = eng[who]; e.set_speed(.5 if who == 'a' else .6); e.add_half_tone(6 if who == 'a' else 0)   # o：オベシティ（低めの太い声で叫ぶ）
    x = np.asarray(e.synthesize(pyopenjtalk.extract_fullcontext(text)), dtype=np.float64) / 32768
    sr = e.get_sampling_frequency(); loud = np.where(np.abs(x) > .012)[0]; x = x[max(0, loud[0] - int(sr * .01)):loud[-1] + int(sr * .03)]
    f0, t = pyworld.harvest(x, sr, f0_floor=120, f0_ceil=900); sp = pyworld.cheaptrick(x, f0, t, sr); ap = pyworld.d4c(x, f0, t, sr)
    v = np.where(f0 > 0)[0]
    if len(v):
        a, b = v[0], v[-1]; f0[a:b + 1] = np.where(f0[a:b + 1] > 0, f0[a:b + 1], 1)   # 声のとぎれをつなぐ
        u = np.linspace(0, 1, b + 1 - a); tt = t[a:b + 1]
        shape = np.where(u < .15, .75 + u / .15 * .25, np.where(u < .8, 1 + (u - .15) * .25, 1.16 - (u - .8) / .2 * .5))
        vib = 1 + .06 * np.sin(2 * np.pi * (7 + rng.random() * 2) * tt) + .025 * rng.standard_normal(len(u))
        f0[a:b + 1] = top * shape * vib
        ap[a:b + 1] = np.minimum(1, ap[a:b + 1] + .25)   # かすれ
    x = pyworld.synthesize(f0, sp, ap, sr)
    x = x / np.sqrt(np.mean(x ** 2)) * .2; x = np.tanh(x * 1.6) / 1.6
    k = int(sr * .015); x[:k] *= np.linspace(0, 1, k); x[-int(sr * .12):] *= np.linspace(1, 0, int(sr * .12))
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(sr), '-ac', '1', '-i', '-', '-ar', '24000', '-b:a', '40k', '-map_metadata', '-1', '-f', 'mp3', '-'],
                          input=(np.clip(x, -1, 1) * 32000).astype('<i2').tobytes(), stdout=subprocess.PIPE, check=True).stdout, len(x) / sr

UP = 4   # 出題者の声を全体に上げる量（半音）。回答者と聞き分けられるように4（2026-12-12）
HE, OB = -3, -4   # 助っ人を低くする量、オベシティ（mei_angry）を下げる量（半音）
# 回答者（a.）の声は、ダイエット回でオベシティの声に替えるため、同じ言葉をオベシティの声（ao.）でも作る
LAST = None
CID = {c for c, n, cat in chars}; FOOD = {c for c, n, cat in chars if cat == 'food'}
SMALL = set('ァィゥェォャュョヮぁぃぅぇぉゃゅょゎ')
def chantLen(name):
    # 置くときの1体の長さ：文字数で 0.4／0.6／0.8秒（小さいィ・ュなどは数えない、ッとーは1文字）。app.js の chantLen と同じ
    m = sum(1 for c in name if c not in SMALL)
    return .4 if m <= 4 else .6 if m <= 6 else .8
def fast(who, text, goal):
    global LAST; r = Lazy('fast', who, text, goal, 'tone') if who in ('o', 'b') else Lazy('fast', who, text, goal); LAST = (who, text, 0, False, goal, 0); return r   # ao.（オベシティ版）も同じ長さで作る
def _fast1(who, text, goal):
    # 早口：声の高さは変えずに話す速さだけ上げて、goal秒に収める（ちょうどgoal秒に近い長さ）
    sp = 1.0; r = _say(who, text, sp, OB if who == 'o' else 5.0 if who == 'b' else 0.0, fixed=sp)
    if r[1] <= goal: return r
    sp = sp * r[1] / goal
    while True:
        r = _say(who, text, sp, OB if who == 'o' else 5.0 if who == 'b' else 0.0, fixed=sp)
        if r[1] <= goal or sp >= 3.4: return r
        sp = min(3.4, sp * 1.04)

class Clips(dict):
    def __setitem__(self, k, v):
        super().__setitem__(k, v)
        L0 = LAST; p = k.split('.')
        if k.startswith('a.') and L0 and L0[0] == 'a' and (len(p) == 3 and p[1] in CID and p[2] in ('f', 'of', 'zd', 'z', '0', '1', '2', 'c') or p[1] in ('r', 't', 'em') or k in ('a.dokkan', 'a.kachii', 'a.zenbu', 'a.sub', 'a.unsub')):   # 回答者2人の2人目の声（高い女声）
            w, t, sp, ask, fx, tn = L0; super().__setitem__('b.' + k[2:], fast('b', t, fx) if fx else say('b', t, sp, tn + 5, ask))
        globals()['LAST'] = L0
        p = k.split('.'); cid = p[3] if p[1] == 'rep' and len(p) > 3 else p[1]
        if cid in CID and cid not in FOOD: return   # ダイエット回は食べ物しか出ないので、ほかのキャラの名前のセリフはオベシティ版を作らない
        if k.startswith('a.') and LAST and LAST[0] == 'a':
            w, t, sp, ask, fx, tn = LAST; super().__setitem__('ao.' + k[2:], fast('o', t, fx) if fx else say('o', t, sp * .92, OB, ask))
clips = Clips()
for k, t, sp, tn in [('start', 'さあ、当ててみて。', 1.1, 0), ('zero', 'そこじゃない。', 1.1, 0), ('one', '一個だけ正解。', 1.1, 0), ('some', 'まだ。', .95, 0), ('almost', 'ほぼ正解！', 1.1, 1.5), ('all', '全部！正解！', 1.1, 2.5), ('end', 'そこまで！', 1.1, 1), ('win', 'きみの勝ち、完全勝利だ！', 1.6, 2), ('win2', 'きみの勝ち完全勝利だおめでとう！', 1.75, 2),
                    ('right', '全部正解してるじゃん！', 1.1, 1), ('semi', '惜しい！ほぼ正解だね。', 1.1, 1), ('ok', '正解だよ！', 1.1, 1), ('eat', 'それ食えないって！', 1.1, 2), ('but', 'でも、勝ちじゃないんだよ。', 1.5, 0), ('more', 'この先、まだまだあるからな。', 1.5, 0), ('sugoi', 'すごい！', 1.3, 2), ('sugoi2', 'すごいけど、まだ終わってないんだよ。', 1.4, 0), ('owari', 'でも、まだ終わりじゃないんだよ。', 1.5, 0), ('come', 'こっちに来てみな！', 1.1, 1), ('dan', '全部正解でも、まだ勝ってないよ。', 1.15, .5), ('dan3', '2段目があるんだよ。', 1.15, .5)]:
    clips['q.' + k] = say('q', t, sp, tn + UP)
clips['q.dare'] = say('q', 'これは、だれだ？', 1.1, 1 + UP, True)
clips['q.cheat'] = say('q', 'おい、カンニングすんな！', 1.05, 1 + UP, True)   # カンニング（動画1982）
clips['q.iima'] = say('q', 'あ、言いまちがえた！', 1.1, UP)   # おバカ出題者回
for k, t in [('lovity', 'きょうはラビティが出題するよ。'), ('cruelty', 'クルエルティ様が出題してやる。'), ('verity', 'ヴェリティが正直に出題します。'), ('falsity', 'フォルシティが出題、するかもね。'), ('stupidity', 'スチュピディティが、しゅつだい、する！'), ('obesity', 'オベシティが出題するぞ。もぐもぐ。')]:
    clips['q.host.' + k] = say('q', t, 1.1, UP)   # ティが出題者のあいさつ
clips['q.h.cruel'] = say('q', '自分で考えな、バーカ。', 1.1, UP)
clips['q.h.obe'] = say('q', 'おなかすいて、考えられない。', 1.1, UP)
clips['q.zurunai'] = say('q', 'ズルなんかしてないよ。', 1.15, UP)
clips['a.t.zuru'] = say('a', 'ズルだろ！', 1.2)   # 隣の部屋で
# オンラインで出題者がえらぶ、あおり（z）とリアクション（r）
for k, t, tn, up in [('z1', '本当にそれでいいの。', 0, 1), ('z2', '全然ちがうよ。', 0, 0), ('z3', 'まだわからないの。', 0, 1), ('z4', '残念でした！', 1.5, 0), ('z5', '簡単すぎたかな。', 0, 1), ('z6', 'もうあきらめる。', 0, 1), ('z7', 'それはないでしょ。', 0, 0), ('z8', 'ヒントはあげないよ。', 0, 0),
                     ('r1', 'おっ！', 2, 0), ('r2', 'いいね！', 2, 0), ('r3', 'ええっ。', 2, 1), ('r4', 'するどい！', 2, 0), ('r5', 'やばい！', 2, 0), ('r6', 'あははは！', 2, 0), ('r7', '頑張れ！', 2, 0), ('r8', 'ちょっと待って。', 1, 0)]:
    clips['q.' + k] = say('q', t, 1.1, tn + UP, ask=bool(up))
clips['a.help'] = say('a', 'サブスクライビティ。ヒントくれよ。')
clips['a.help.verity'] = say('a', 'ヴェリティ。ちょっと助けて。')
clips['a.help.obesity'] = say('a', 'オベシティ。教えてくれよ。')
clips['a.like'] = say('a', 'ライク。', ask=True)
clips['a.unlike'] = say('a', 'ライク取り消し。', ask=True)
for k, t in [('ok', '腹へったなあ。'), ('smell', '食べ物のにおいがする！'), ('none', '食べ物はないなあ。'), ('cut', 'こいつらはちがうなあ。'), ('genre', 'なんとなく、においでわかる。')]:
    clips['o.' + k] = say('o', t, .92, OB)
# ダイエット回（動画）：残り手数の柱を壊すときの出題者と、オベシティのひとこと
for k, t in [('burn', 'ランチ燃やすからな。'), ('yaru', '今からやるからな。'), ('how', 'どうやってんだよ。'), ('eat', 'オベシティ、それ食えないだろ！')]:
    clips['q.d.' + k] = say('q', t, 1.1, UP)
for k, t in [('stop', 'やめろやめろやめろ！'), ('yoyu', 'あっ、余裕じゃん！')]:
    clips['o.d.' + k] = say('o', t, .92, OB)
# ティの悲鳴（三色の柱が崩れたとき）。3通りから選び、ティごとに速さ（高さ）を変えて鳴らす
for i, (t, top) in enumerate([('ぎゃああああああああ！', 560), ('いやあああああああああ！', 620), ('ぎゃあああああああっ！', 520)]):
    clips[f't.scream.{i}'] = Lazy('scream', t, top, i)
# オベシティの悲鳴（ダイエット回で柱が崩れ、ランチが燃えるとき）
for i, (t, top) in enumerate([('やめろおおおおおお！', 360), ('やめろおおおおっ！', 400)]):
    clips[f'o.d.scream.{i}'] = Lazy('scream', t, top, 10 + i, 'o')
clips['a.sub'] = say('a', '登録。', ask=True)
clips['a.zenbu'] = say('a', '全部。', 1.2)
for k, t in [('iya', 'いや。'), ('dan2', '2段目だよ。'), ('congrats', 'おめでとう！！')]:
    clips['q.' + k] = say('q', t, 1.1, (1.5 if k == 'congrats' else 0) + UP)
# 回答者のひとこと
for k, t, q in [('e', 'え。', 1), ('chigau', 'ちがう！', 0), ('maji', 'マジか。', 0), ('yoshi', 'よし！', 0), ('kita', 'きた！', 0), ('ato', 'あとちょっと！', 0), ('oshii', '惜しい！', 0), ('yossha', 'よっしゃ！', 0), ('doko', 'どこだ。', 1), ('uso', 'うそだろ。', 0), ('ban', 'バーン！', 0)]:
    clips['a.r.' + k] = say('a', t, 1.2, 0, ask=bool(q))
clips['a.unsub'] = say('a', '登録解除。', ask=True)
for k, t in [('if', '登録してくれたらな。'), ('ok', 'おっけー！'), ('flip', 'タップして切りかえてみて。'), ('ban', 'バーン！'), ('at', 'ここだよ。'), ('cut', 'これはちがうよ。'), ('dan', '2段目があるぞ。')]:
    clips['h.' + k] = say('h', t, 1.15, HE)
def garble(n):   # app.js の garble と同じ
    m = []
    for c in n:
        if m and c in 'ァィゥェォャュョッー': m[-1] += c
        else: m.append(c)
    if len(m) < 2: return n + n
    k = len(m) // 2 if len(m) >= 4 else len(m) - 1
    return ''.join(m[k:] + m[:k])
for cid, name, cat in chars:
    if cat == 'food' and cid != 'hamster': clips[f'o.x.{cid}'] = say('o', name + 'だ！', .92, OB)
    clips[f'h.in.{cid}'] = say('h', name + 'がいるよ。', 1.2, HE)
    clips[f'a.{cid}.0'] = say('a', name + '。', ask=True)
    clips[f'a.{cid}.1'] = say('a', name + 'か。', ask=True)
    clips[f'a.{cid}.2'] = say('a', name + 'だろ。')
    clips[f'a.{cid}.c'] = say('a', name, 1.7)   # 1つずつ置きながら言う
    clips[f'a.{cid}.o'] = say('a', 'おれは' + name, 1.5)   # 最初にまとめて置くとき「俺は〇〇」
    clips[f'a.{cid}.f'] = fast('a', name, chantLen(name) - .02)   # 早口版（文字数で1体0.4／0.6／0.8秒）
    clips[f'a.{cid}.of'] = fast('a', 'おれは' + name, chantLen(name) + .25)
    clips[f'a.{cid}.zd'] = say('a', '全部' + name + 'だ！', 1.35)   # たまに「全部〇〇だ！」で一気に置く
    clips[f'a.{cid}.z'] = say('a', '全部' + name + '。', 1.25, ask=True)   # 少しだけまとめて置くとき
    clips[f'q.not.{cid}'] = say('q', name + 'じゃない。', 1.2, UP)
    clips[f'q.there.{cid}'] = say('q', name + 'は、あるけど、そこじゃない。', 1.2, UP)
    gb = garble(name)   # おバカ出題者回：言い間違えた名前
    clips[f'q.notb.{cid}'] = say('q', gb + 'じゃない。', 1.2, UP)
    clips[f'q.thereb.{cid}'] = say('q', gb + 'は、あるけど、そこじゃない。', 1.2, UP)
# あおり：自分（回答者の声）と相手（CPU・もう1人。少し高くした別の声）
for k, t in [('dama', '黙れ！'), ('baka', 'バカ！'), ('doke', 'どけ！'), ('osoi', 'おっそ！'), ('heta', 'へたくそ！'), ('zama', 'ざまあ！')]:
    clips['a.t.' + k] = say('a', t, 1.2)
    clips['c.t.' + k] = say('a', t, 1.2, 4)
# 「〇個正解！」、登録の「ドッカーン！」、サブスクライビティの「登録忘れてるよ」、答え教えてよ と断り
for n in range(2, 9): clips[f'q.cnt.{n}'] = say('q', f'{n}個正解！', 1.15, UP)
clips['h.forgot'] = say('h', '登録、忘れてるよ！', 1.15, HE)
clips['a.dokkan'] = say('a', 'ドッカーン！', 1.1)
for k, t in [('ask', '答え教えてよ。'), ('rich', 'めっちゃ金持ちだよ。')]:
    clips['a.t.' + k] = say('a', t, 1.2); clips['c.t.' + k] = say('a', t, 1.2, 4)
for k, t in [('hint', 'ヒントちょうだい。'), ('wait', 'ちょっと待って。'), ('nice', 'ナイス！'), ('hard', 'むずすぎ！'), ('got', 'わかったかも。'), ('uso', 'うそだろ！？'), ('give', '降参。')]:
    clips['a.t.' + k] = say('a', t, 1.2); clips['c.t.' + k] = say('a', t, 1.2, 4)
# 対面：聞かれた自分が返す（回答者の声）。CPUの登録とヒントの返事。決着の「〇〇の勝ち！」
for k, t in [('zero', 'そこじゃない。'), ('one', '一個だけ正解。'), ('some', 'まだ。'), ('almost', 'ほぼ正解！'), ('all', '全部、正解！'), ('semi', '惜しい！ほぼ正解だね。'), ('right', '全部正解してるじゃん！'), ('eat', 'それ食えねぇって！')]:
    clips['a.rep.' + k] = say('a', t, 1.15)
for n in range(2, 9): clips[f'a.rep.cnt.{n}'] = say('a', f'{n}個正解！', 1.15)
for cid, name, cat in chars: clips[f'a.rep.not.{cid}'] = say('a', name + 'じゃない。', 1.2); clips[f'a.rep.there.{cid}'] = say('a', name + 'は、あるけど、そこじゃない。', 1.2)
for k, t in [('zero', 'そこじゃない。'), ('one', '一個だけ正解。'), ('some', 'まだ。'), ('almost', 'ほぼ正解！'), ('all', '全部、正解！'), ('semi', '惜しい！ほぼ正解だね。'), ('right', '全部正解してるじゃん！'), ('eat', 'それ食えねぇって！')]:
    clips['c.rep.' + k] = say('a', t, 1.15, 4)
for n in range(2, 9): clips[f'c.rep.cnt.{n}'] = say('a', f'{n}個正解！', 1.15, 4)
for cid, name, cat in chars: clips[f'c.rep.not.{cid}'] = say('a', name + 'じゃない。', 1.2, 4); clips[f'c.rep.there.{cid}'] = say('a', name + 'は、あるけど、そこじゃない。', 1.2, 4)
for k, t in [('yoshi', 'よし！'), ('kita', 'きた！'), ('maji', 'マジか。'), ('e', 'え？'), ('nande', 'なんで！？')]: clips['c.r.' + k] = say('a', t, 1.2, 4)
clips['c.ok'] = say('a', '正解だよ！', 1.15, 4)
for k, t in [('thatok', 'それ正解だよ。'), ('chigau', '違う！')]:
    clips['q.' + k] = say('q', t, 1.15, UP); clips['a.rep.' + k] = say('a', t, 1.15); clips['c.rep.' + k] = say('a', t, 1.15, 4)
clips['q.zuru1'] = say('q', 'ズルしてるからだ。', 1.15, UP); clips['q.zuru2'] = say('q', 'ズルしたじゃん！', 1.15, UP)
clips['c.zuru1'] = say('a', 'ズルしてるからだ。', 1.15, 4); clips['c.zuru2'] = say('a', 'ズルしたじゃん！', 1.15, 4)
# ヒントの型：2（お前みたいな〜）、4（違うけど、〇〇だね）、5（ズルすんな）、7（カンニング手伝うな）
SELF = {'stupidity': 'お前みたいなバカだよ', 'kawaiity': 'お前みたいにかわいいやつだよ', 'obesity': 'お前見りゃわかんだろ', 'nerdity': 'お前みたいなオタクだよ', 'speedity': 'お前みたいにせっかちなやつだよ',
    'cruelty': 'お前みたいに怒りっぽいやつだよ', 'falsity': 'お前みたいなうそつきだよ', 'verity': 'お前とちがって正直なやつだよ', 'curiosity': 'お前みたいな知りたがりだよ', 'lovity': 'お前のことが大好きなやつだよ',
    'gaiety': 'お前みたいに陽気なやつだよ', 'gymity': 'お前とちがって強いやつだよ', 'moggity': 'お前とちがってあごがすごいやつだよ', 'timidity': 'お前みたいにビビりなやつだよ', 'anxiety': 'お前みたいに心配性なやつだよ',
    'vanity': 'お前みたいなナルシストだよ', 'celebrity': 'お前とちがって有名なやつだよ', 'maturity': 'お前とちがって大人なやつだよ', 'hilarity': 'お前みたいにうるさいやつだよ', 'likity': 'お前が好きだ', 'copity': 'お前をつかまえるやつだよ', 'sussity': 'お前みたいにあやしいやつだよ'}
for k, t in SELF.items(): clips['q.self.' + k] = say('q', t + '。', 1.15, UP); clips['c.self.' + k] = say('a', t + '。', 1.15, 4)
CLOSE = {'rich': '金持ちだね', 'cute': 'かわいいね', 'scary': 'こわいやつだね', 'truth': 'うそとほんとのやつだね', 'fast': '速いね', 'shiny': '光ってるね', 'strong': '体がすごいね',
    'base': '定番だね', 'tok': 'ティックトックっぽいね', 'movie': '動画に出てたね', 'orig': '限定のやつだね', 'mind': '性格のやつだね', 'body': '体のやつだね', 'sci': '理科っぽいね', 'soc': '社会のやつだね', 'play': '遊びのやつだね', 'food': '食べ物だね', 'hallo': 'ハロウィンっぽいね', 'besity': '太ってるね', 'shape': '形のやつだね', 'spooky': 'こわいね', 'baby': 'ちっちゃいね'}
for k, t in CLOSE.items():
    w = '違うけど、' + t + '。'; clips['q.ckc.' + k] = say('q', w, 1.15, UP); clips['a.rep.ckc.' + k] = say('a', w, 1.15); clips['c.rep.ckc.' + k] = say('a', w, 1.15, 4)
# 部分一致の言い回し、特別ルールとロングの始まり、勝ちの締め
for k, t in [('hantai', '反対だね！'), ('chikai', '近い！'), ('niteru', '似てるけど、違う。'), ('chotto', 'ちょっと正解！')]:
    clips['q.' + k] = say('q', t, 1.15, UP); clips['a.rep.' + k] = say('a', t, 1.15); clips['c.rep.' + k] = say('a', t, 1.15, 4)
clips['q.diet'] = say('q', 'ダイエットの時間だ。当ててみな。', 1.15, UP)
clips['q.opp'] = say('q', '上のお題の、反対のやつを並べてね。', 1.15, UP)
clips['q.long'] = say('q', '長いぞ。途中でジャンルが変わるからな。', 1.15, UP)
clips['q.long2'] = say('q', '長いぞ。全部当てられるかな？', 1.15, UP)
clips['a.kachii'] = say('a', '勝ちいいいい！', 1.0)
clips['q.zurusuna'] = say('q', 'ズルすんな！', 1.1, UP); clips['c.zurusuna'] = say('a', 'ズルすんな！', 1.1, 4)
clips['q.shikata'] = say('q', 'しかたないなあ。', 1.2, UP)
for k, t in [('ham', 'オベシティ！'), ('tabe', '食べ物じゃないだろ！'), ('nan', 'なんだそれ！'), ('tei', 'ティじゃないだろ！'), ('dare', 'だれだよ！')]:
    clips['q.jk.' + k] = say('q', t, 1.15, 1 + UP)
# 23 キャラの口ぐせ（kuchi.js）：置いたとき k.<id>、壊されるとき k.<id>.x。キャラの声は高くてかわいい声（出題者の声をもっと上げる）
KUCHI = json.loads(subprocess.check_output(['node', '-e', 'console.log(JSON.stringify(require(process.argv[1])))', os.path.join(ROOT, 'kuchi.js')]))
for cid, (t1, t2) in KUCHI.items():
    clips[f'k.{cid}'] = say('q', t1, 1.2, 9, '？' in t1)
    clips[f'k.{cid}.x'] = say('q', t2, 1.25, 10, '？' in t2)
# 9 答えの部屋で会話：隠れている最後の1体の声（だれかわからないように、同じ声）
for k, t in [('yes', 'はい。'), ('no', 'いいえ。'), ('saa', 'さあね。'), ('himitsu', 'ヒミツだよ。'), ('fufu', 'ふふふ。'), ('shiran', '知らないなあ。'), ('hm', 'うーん、そうだなあ。')]:
    clips['z.' + k] = say('h', t, 1.1, 2)
# エモートの声（回答者。2人目の高い声・オベシティの声も自動で作る）
for k, t in [('dance', 'フゥー！'), ('disco', 'イェーイ！'), ('taunt', 'ほれほれ～！'), ('lol', 'あはははは！'), ('cry', 'うえーん！'), ('cheer', 'よっしゃー！'), ('skel', 'カタカタカタ！'), ('spin', 'ぐるぐる～！')]:
    clips['a.em.' + k] = say('a', t, 1.15, 1)
# 5 ヴェリティから逃げる：ヴェリティ（助っ人の低い男の声）と出題者
for k, t in [('chotto', 'ちょっと。'), ('tetsu', '手伝うよ。'), ('matte', '待って。'), ('nige', 'なんで逃げるの？'), ('oide', 'おいで～。'), ('tsukamaeta', 'つかまえた。')]:
    clips['h.ch.' + k] = say('h', t, 1.0, 0, '？' in t)
clips['q.batsu'] = say('q', '罰ゲームだ！ヴェリティから逃げろ！', 1.15, 1 + UP)
clips['q.dokkiri'] = say('q', 'ドッキリ大成功！全部同じでした！', 1.15, 1 + UP)
clips['q.kanning'] = say('q', 'カンニング手伝うな！', 1.15, UP)
clips['q.duelgo'] = say('q', 'さあ、勝負！', 1.1, UP)
clips['c.duel'] = say('a', '勝負だ！', 1.1, 4)
clips['c.ban'] = say('a', 'バーン！', 1.1, 4); clips['c.dokkan'] = say('a', 'ドッカーン！', 1.1, 4)
clips['c.t.nope'] = say('a', 'やだね！', 1.2, 4); clips['c.t.hintok'] = say('a', 'しかたないなあ。', 1.2, 4)
for k, t in [('you', 'あなたの勝ち！'), ('cpu', 'シーピーユーの勝ち！'), ('opp', '相手の勝ち！')]: clips['q.winby.' + k] = say('q', t, 1.15, UP)
for cid, name, cat in chars: clips[f'c.n.{cid}'] = say('a', name, 1.5, 4)   # 対面のCPUが置きながら言う
# ヒントのセリフ（hints.js）：出題者（q）とCPU（c）
HINTS = json.loads(open(os.path.join(ROOT, 'hints.js'), encoding='utf-8').read().split('=', 1)[1].strip().rstrip(';'))
for cid, L in HINTS.items():
    for n, (col, t) in enumerate(L): clips[f'q.hint.{cid}.{n}'] = say('q', t, 1.1, 1 + UP); clips[f'c.hint.{cid}.{n}'] = say('a', t, 1.2, 4)
clips['q.noans'] = say('q', '教えるわけないでしょ。', 1.15, UP)
clips['q.norich'] = say('q', 'お金じゃ教えないよ。', 1.15, UP)
# 動画2125：キャピティ（助っ人）・キャップ没収・段がたくさん・返事の追加・ズルしたのに負け
clips['a.help.capity'] = say('a', 'キャピティ。ヒントちょうだい？', ask=True)
for k, t in [('ok', 'もちろん！'), ('b1', '絵文字だよ。'), ('b2', 'えーと、ティだよ。'), ('b3', 'たぶん、丸いやつだよ。'), ('b4', 'なんか、いるよ。'), ('why', 'なんで？'), ('e', 'えー！？'), ('thx', 'ありがと！')]:
    clips['h.cp.' + k] = say('h', t, 1.15, HE, '？' in t)
clips['a.capoff'] = say('a', 'バカだから。キャップ没収！', 1.15)
clips['a.capback'] = say('a', 'キャップ、返すよ。', 1.15)
clips['q.tsuzuki'] = say('q', 'まだ続きがあるんだよ。', 1.15, UP)
clips['a.r.aru'] = say('a', 'あるんだ！？', 1.15, 0, True)
clips['q.nobore'] = say('q', '登ってきな！', 1.15, UP)
clips['q.hanbun'] = say('q', '半分しか合ってないじゃん。', 1.15, UP)
clips['q.nani'] = say('q', '何を当ててんの？', 1.15, UP, True)
clips['q.zurumake'] = say('q', 'ズルしたのに、勝ってないじゃん！', 1.15, UP)
for cid, name, cat in chars: clips[f'q.igai.{cid}'] = say('q', 'うん、' + name + '以外は合ってるよ。', 1.2, UP)
# 動画のセリフの洗い出し（12/19）：出題者の返事・つっこみ・勝利宣言、カンニングの図解
for k, t, ask in [('fusei', 'それ不正解だよ。', 0), ('attenai', '合ってない、それ。', 0), ('ikkomo', '一個も合ってないじゃん！', 0), ('futatsu', '二つ正解。', 0), ('kokoja', 'そう、ここじゃない。', 0), ('magyaku', 'それ、真逆だよ。', 0),
                  ('iwarete', 'おい！！それ、あいつに言われて置いたのかよ。', 1), ('hanande', 'はぁ、なんで？', 1), ('muri', 'これ全部当てるとか、絶対無理だろ、マジで。', 0), ('arienai', 'ありえないって。', 0), ('ippen', 'いっぺんに当ててみなよ。', 0),
                  ('shichimatta', '正解しちまったけど、まだ終わりじゃねぇからな。', 0), ('mottoaru', 'でも、まだもっとあるよ！！', 0), ('kachida', '勝ちだ！', 0), ('omaekachi', 'お前の勝ちだ！', 0), ('omaemake', 'お前の負け！', 0), ('zurudaro', 'ズルしてるだろ！', 0),
                  ('d.potato', 'ポテト好きなんだよね。', 0), ('d.oosugi', 'もうやめろ、多すぎだろ。', 0), ('d.hashi', '橋、渡れないだろ。', 0)]:
    clips['q.' + k] = say('q', t, 1.15, UP, bool(ask))
for n in range(4, 9): clips[f'q.yamero.{n}'] = say('q', f'やめろって！{n}個も正解してんのに。', 1.2, UP)
clips['q.zurumada'] = say('q', 'ズルしたのに、まだ勝ってないじゃん！！', 1.15, UP)
clips['a.orekachi'] = say('a', 'オレの勝ち！！', 1.15)
for cid, name, cat in chars: clips[f'a.wakaru.{cid}'] = say('a', 'わかる、' + name + 'だ！！', 1.15)
VB, VJ = os.path.join(ROOT, 'voices.bin'), os.path.join(ROOT, 'voices.json')
old, otoc, man = b'', {}, {}
if os.path.exists(VB):
    raw = open(VB, 'rb').read(); n = struct.unpack('<I', raw[:4])[0]; otoc = json.loads(raw[4:4 + n]); old = raw[4 + n:]
if os.path.exists(VJ): man = json.load(open(VJ))
trust = '--trust' in sys.argv
toc, body, pos, newman, made, ds = {}, b'', 0, {}, 0, []
for k, lz in clips.items():
    h = lz.key(); m = man.get(k)
    if k in otoc and (trust or m and m[0] == h):
        s0, l0 = otoc[k]; b = old[s0:s0 + l0]; d = m[1] if m else 0
    else:
        b, d = lz.make(); made += 1
    newman[k] = [h, round(d, 3)]; toc[k] = [pos, len(b)]; body += b; pos += len(b); ds.append(d)
j = json.dumps(toc, separators=(',', ':')).encode()
open(VB, 'wb').write(struct.pack('<I', len(j)) + j + body)
json.dump(newman, open(VJ, 'w'), separators=(',', ':'))
print('made', made)
ds = [d for d in ds if d] or [0]
print(len(clips), 'clips', pos // 1024, 'KB', 'sec min/avg/max', round(min(ds), 2), round(sum(ds) / len(ds), 2), round(max(ds), 2))
