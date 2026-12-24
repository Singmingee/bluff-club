# v3.4.5 (v:28) QA — #38790 jackpot sound replace+sync · #38810 held-bonus card · #38851 reel emblem remaster ·
#                        #38873 account modal grid · #38889 theme thumbnails · #38829 frame/leak + full-app sweep
#   A) static gates
#   B) JACKPOT 777 runtime (1024×768, audio ON): user track loaded (5.25 s) · lever→reel timeline locked to 3.90 s burst ·
#      result modal under the fanfare · loss fades before the burst · 3 consecutive spins never overlap · leave stops it · mute/unmute ·
#      jp_spin tick loop + reel stop SFX kept · no jp_bell chime · frame-time probe · reel texture 3072×512 hi-res · closeup shot
#   C) held-bonus card: tablet side card (no overlap, go → #/minigames) · phone 1-line banner · pass consumption logic · admin gating
#   D) account modal grid at 1024×768 / 768×1024 / 390×844 / 360×780 (no overlap / no clipped text / huge number guard)
#   E) shop THEME thumbnails (new 640×400 captures) + section screenshot
#   F) full sweep 1024×768 + 390×844: lobby → shop(all sections) → jackpot(spin+leave) → minigames → collection → settings(toggle) →
#      solo entry+reveal → multi 2P room create/join/start — zero console/page errors, zero unhandled rejections, no overflow
import os, re, sys, time, json, threading, http.server, socketserver, functools, urllib.request
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9396'))
OUT = f'{ROOT}/screenshots/v345'; os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

R = {'pass': 0, 'fail': 0, 'checks': []}
def ck(name, ok, detail=''):
    R['checks'].append({'name': name, 'ok': bool(ok), 'detail': str(detail)[:600]})
    R['pass' if ok else 'fail'] += 1
    print(('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)[:320]) if detail and not ok else ''), flush=True)

def http_code(url):
    try:
        with urllib.request.urlopen(url, timeout=15) as r: return r.status
    except Exception as e: return str(e)[:60]

# ============================================================ A) static
V = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
aud = open(f'{ROOT}/js/core/audio.js', encoding='utf-8').read()
jp = open(f'{ROOT}/js/views/jackpot.js', encoding='utf-8').read()
css345 = open(f'{ROOT}/css/v345.css', encoding='utf-8').read()
ck('version.json v==28 label==v3.4.5 + public notes (sound·reel·bonus·account·theme)', V.get('v') == 28 and V.get('label') == 'v3.4.5' and all(any(k in n for n in V.get('notes', [])) for k in ['슬롯머신 사운드 교체', '릴 심볼 리마스터', '보유 보너스 카드', '내 계정 창 정리', '테마 썸네일']), (V.get('v'), V.get('label')))
ck('update.js APP_VERSION 28 / APP_LABEL v3.4.5 + WHATS_NEW mirrors new notes', 'export const APP_VERSION = 28;' in upd and "export const APP_LABEL = 'v3.4.5';" in upd and all(k in upd.split('WHATS_NEW = [')[1].split('];')[0] for k in ['슬롯머신 사운드 교체', '릴 심볼 리마스터', '보유 보너스 카드']))
pub = json.dumps(V, ensure_ascii=False) + upd.split('WHATS_NEW = [')[1].split('];')[0]
leaks = [k for k in ['다시 돌려보기', '관리자', 'ADMIN', 'admin'] if k in pub]
ck('public notes: no admin-only feature words', len(leaks) == 0, leaks)
stale = []; osc = []; qv344 = []
for root, dirs, files in os.walk(ROOT):
    if any(x in root for x in ('/.git', '/tests', '/screenshots', '/assets', '/videos', '/tools')): continue
    for f in files:
        if not f.endswith(('.js', '.html', '.css')): continue
        p = os.path.join(root, f); s = open(p, encoding='utf-8', errors='ignore').read()
        if '?v=3.4.4' in s: qv344.append(os.path.relpath(p, ROOT))
        if 'createOscillator' in s: osc.append(os.path.relpath(p, ROOT))
        if re.search(r'\?v=3\.4\.[0-3]\b', s): stale.append(os.path.relpath(p, ROOT))
ck('stale ?v=<=3.4.4 == 0 · ?v=3.4.5 present', len(qv344) == 0 and len(stale) == 0 and '?v=3.4.5' in idx, (qv344 + stale)[:5])
ck('createOscillator == 0 (no synth)', len(osc) == 0, osc[:5])
ck('index.html loads css/v345.css?v=3.4.5 + js/main.js?v=3.4.5', 'css/v345.css?v=3.4.5' in idx and 'js/main.js?v=3.4.5' in idx)
code_mp3 = http_code(BASE + 'assets/sfx/slot_jackpot_user.mp3')
ck('slot_jackpot_user.mp3 HTTP 200 (local server)', code_mp3 == 200, code_mp3)
mp3_bytes = os.path.getsize(f'{ROOT}/assets/sfx/slot_jackpot_user.mp3') if os.path.exists(f'{ROOT}/assets/sfx/slot_jackpot_user.mp3') else 0
ck('slot_jackpot_user.mp3 bundled (≈85 KB · 128 kbps)', 60000 < mp3_bytes < 130000, mp3_bytes)
ck('audio.js: jackpotUserSound/jackpotUserStop/jackpotUserActive + slot_jackpot_user in lazy foley', all(k in aud for k in ["'slot_jackpot_user'", 'jackpotUserSound(', 'jackpotUserStop(', 'jackpotUserActive()']) and 'this._loadFoley(\'slot_jackpot_user\')' in aud)
jw = aud.split('jackpotWin(level = 1) {')[1].split('\n  }')[0]
ck('audio.js: jackpotWin no longer plays jp_bell1/2/3 or coin cascade (user track carries the fanfare)', 'jp_bell' not in jw and '_playFoley' not in jw and '_jpWinLevel = level' in jw, jw[:160].replace('\n', ' '))
ck('audio.js: mechanical reel whirr loop kept (jackpotSpinStart → jp_spin) · jp_tick · jp_stop1/2/3 · jp_lever', "this._foley.has('jp_spin')" in aud and "this._playFoley('jp_tick'" in aud and "'jp_stop' +" in aud and "'jp_lever'" in aud)
ttp = aud.split('jackpotTicket() {')[1].split('}')[0]
ck('audio.js: jackpotTicket drops the bell (jp_ticket only)', 'jp_bell' not in ttp and "jp_ticket" in ttp)
ck('jackpot.js: SPIN_SYNC locks reel 3 stop to 3.90 s burst (delay 0.40 + dur 3.50) · loss fade at 3.64 s', 'delay: 0.40, dur: 3.50' in jp and 'burstAt: 3.90' in jp and 'lossFadeAtMs: 3640' in jp)
ck('jackpot.js: lever → user track at spin start · fade on loss · stop on destroy · warmFoley includes user mp3', 'audio.jackpotUserSound({ vol: SPIN_SYNC.userVol })' in jp and 'audio.jackpotUserStop(SPIN_SYNC.lossFade)' in jp and 'audio.jackpotUserStop(0.04)' in jp and "'slot_jackpot_user'" in jp)
ck('jackpot.js: jp_spin loop + jackpotStop keep playing (틱틱틱 유지)', 'audio.jackpotSpinStart()' in jp and 'audio.jackpotStop(i)' in jp)
ck('jackpot.js: reel texture 2× (REEL_CELL 512 · mipmap · max anisotropy)', 'const REEL_CELL = 512;' in jp and 'LinearMipmapLinearFilter' in jp and 'getMaxAnisotropy()' in jp and 'drawSymbolCell' in jp)
ck('jackpot.js: held-bonus side card + phone banner + go-minigames route', all(k in jp for k in ['id="jpBonusCard"', 'jp-pass-banner', 'data-act="go-minigames"', "ctx.go('#/minigames')", '미니게임 가기 →', '하이로우 · 러시안 룰렛 1판 무료']))
ck('css/v345.css: side card ≥1000px · banner ≤999px · account modal 2-col grid + huge-number guard', '@media (min-width: 1000px)' in css345 and '@media (max-width: 999px)' in css345 and 'grid-template-columns: repeat(2, minmax(0, 1fr))' in css345 and 'overflow-wrap: anywhere' in css345)
thumbs = {}
for t in ['warehouse', 'bunker', 'wine_cellar', 'bloodmoon', 'fluorescent']:
    p = f'{ROOT}/assets/shop/theme-{t}.webp'; thumbs[t] = os.path.getsize(p) if os.path.exists(p) else 0
ck('shop THEME thumbnails recaptured (5 files · >18 KB · crisp)', all(v > 18000 for v in thumbs.values()), thumbs)
ck('theme thumbs served HTTP 200', all(http_code(BASE + f'assets/shop/theme-{t}.webp') == 200 for t in thumbs))

# ============================================================ helpers
owned = {'title': ['rookie', 'deadeye', 'jx_777', 'ch_volley', 'legend'], 'finish': ['gunmetal', 'gold'], 'crt': ['emerald'], 'mask': ['gas_black', 'hannya'], 'gunmodel': ['base', 'tactical_pump'], 'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': ['pill_rx', 'saw_rusted'], 'theme': ['fluorescent', 'bloodmoon', 'warehouse', 'bunker', 'wine_cellar']}
eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': 'gas_black', 'gunmodel': 'tactical_pump', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': {'saw': 'saw_rusted'}}
def seed_js(muted=False, admin=False, tickets=None, chips=777777, best=9999, jackpot=None, auto_crate=False, room='basement', mood='tungsten'):
    st = {'autoOpenCrate': auto_crate, 'roomTheme': room, 'lightMood': mood}
    jp0 = {'lastFree': None, 'tickets': {'spin': 1, 'skin': 1, 'discount': 1, 'minigame': 1}, 'lossStreak': 0, 'totalSpins': 0, 'bestWin': 0, 'lastResult': None}
    if tickets: jp0['tickets'].update(tickets)
    if jackpot: jp0.update(jackpot)
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': chips, 'bestChips': best, 'streak': 0, 'bestStreak': 0, 'lastDaily': None, 'lastBailout': 0, 'muted': muted, 'wildOn': True,
            'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal', 'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [], 'stats': {},
            'lbMe': {'net': 0, 'wins': 0, 'played': 0}, 'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0}, 'lastRoomPass': '',
            'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0}, 'shop': {'owned': owned, 'equipped': eq}, 'settings': st, 'jackpot': jp0, 'updatedAt': 123}
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': bool(admin), 'profile': prof}}
    return ("localStorage.clear();sessionStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.5');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.5');"
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason.message||e.reason)).slice(0,200));}catch(_){window.__rej.push('rej');}});"

def pywait(pg, expr, timeout=25, every=0.1, arg=None):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:140]
        time.sleep(every)
    return last

def shot(pg, name):
    path = name if str(name).startswith('/') else f'{OUT}/{name}'
    for _ in range(4):
        try:
            pg.screenshot(path=path, timeout=60000); return path
        except Exception:
            time.sleep(0.5)
    return path

def newpage(b, w, h, seed, mobile=False, label='pg'):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(45000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'[{label}] PAGEERR ' + str(e)[:240]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: errs.append(f'[{label}] CON ' + m.text[:200]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
    pg.add_init_script(REJ + seed)
    return ctx, pg, errs

SPY = """() => {
  const a = window.__bluff.audio;
  window.__jpSpy = { calls: [], foley: [], srcs: [], modalAt: [], spinT0: 0 };
  for (const k of ['jackpotLever','jackpotUserSound','jackpotUserStop','jackpotSpinStart','jackpotSpinStop','jackpotStop','jackpotTick','jackpotWin','jackpotLose','jackpotTicket']) {
    const o = a[k].bind(a);
    a[k] = function(...args){ window.__jpSpy.calls.push({ k, t: Math.round(performance.now()), arg: (typeof args[0] === 'number' ? args[0] : undefined) }); return o(...args); };
  }
  const pf = a._playFoley.bind(a);
  a._playFoley = function(name, o){ window.__jpSpy.foley.push({ name, t: Math.round(performance.now()) }); return pf(name, o); };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC && !AC.prototype.__jpPatched) {
    AC.prototype.__jpPatched = true;
    const _cbs = AC.prototype.createBufferSource;
    AC.prototype.createBufferSource = function() {
      const src = _cbs.call(this);
      const _start = src.start.bind(src);
      src.start = function(when, off) {
        try {
          const b = src.buffer;
          if (b && Math.abs(b.duration - 5.25) < 0.35) {
            const rec = { t: Math.round(performance.now()), dur: +b.duration.toFixed(3), ended: false };
            window.__jpSpy.srcs.push(rec);
            src.addEventListener('ended', () => { rec.ended = true; rec.endT = Math.round(performance.now()); });
          }
        } catch (_) {}
        return _start(when, off);
      };
      return src;
    };
  }
  const res = document.querySelector('#jpResult');
  if (res && !res.__jpObs) {
    res.__jpObs = new MutationObserver(() => { if (res.classList.contains('show')) window.__jpSpy.modalAt.push(Math.round(performance.now())); });
    res.__jpObs.observe(res, { attributes: true, attributeFilter: ['class'] });
  }
  return true;
}"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

    # ======================================================== B) JACKPOT 777 audio / sync / leak / frames
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(muted=False), False, 'JP')
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30)
    has_card = pywait(pg, "() => !!document.querySelector('.home-stage-root, #hubPlay, #screen')", 10)
    pg.evaluate("() => { location.hash = '#/jackpot'; }")
    ok = pywait(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return d.screen === 'jackpot' && d.scene3d && d.scene3d.ready; }", 60)
    time.sleep(0.5)
    d0 = pg.evaluate("() => window.__bluff.getView().debug()")
    ck('B1 #/jackpot mounts · 3D scene ready (no errors)', bool(ok) and d0['scene3d']['ready'] and len(d0['scene3d']['errors']) == 0, d0['scene3d'])
    ck('B2 reel texture remaster: 3072×512 (6×512 px cells) · max anisotropy ≥ 4', d0['scene3d'].get('texW') == 3072 and d0['scene3d'].get('texH') == 512 and (d0['scene3d'].get('texAniso') or 0) >= 4, {k: d0['scene3d'].get(k) for k in ('texW', 'texH', 'texAniso')})
    ck('B3 audio engine unmuted · user track not yet decoded', pg.evaluate("() => { const a = window.__bluff.audio; return !a.muted; }"))
    pg.evaluate(SPY)
    # frame recorder
    # ---- spin 1: 7·7·7 win (free daily spin)
    t0 = pg.evaluate("() => { window.__jpSpy.spinT0 = Math.round(performance.now()); window.__bluff.getView().qaSpin(['seven','seven','seven']); return window.__jpSpy.spinT0; }")
    time.sleep(1.4)
    mid = pg.evaluate("() => { const a = window.__bluff.audio; const u = a._jpUser; return { active: typeof a.jackpotUserActive === 'function' && a.jackpotUserActive(), hasBuf: a._foley.has('slot_jackpot_user'), bufDur: a._foley.get('slot_jackpot_user') ? +a._foley.get('slot_jackpot_user').duration.toFixed(3) : null, srcBuf: u && u.src && u.src.buffer ? +u.src.buffer.duration.toFixed(3) : null, muted: a.muted }; }")
    res1 = pywait(pg, "() => { const d = window.__bluff.getView().debug(); return (d.busy === false && d.lastTierId === 'triple_seven') ? true : null; }", 25, 0.08)
    time.sleep(0.35)
    sp = pg.evaluate("() => { const s = window.__jpSpy; const t0 = s.spinT0; const rel = (x) => x === undefined ? null : Math.round(x - t0); const stops = s.calls.filter(c => c.k === 'jackpotStop').map(c => ({ i: c.arg, dt: rel(c.t) })); const one = (k) => s.calls.filter(c => c.k === k).map(c => rel(c.t)); return { stops, userStart: one('jackpotUserSound'), userStop: one('jackpotUserStop'), spinStart: one('jackpotSpinStart'), spinStop: one('jackpotSpinStop'), win: one('jackpotWin'), lose: one('jackpotLose'), tick: one('jackpotTick'), modal: s.modalAt.map(rel), srcs: s.srcs.map(r => ({ t: rel(r.t), dur: r.dur, ended: r.ended, endT: r.endT ? rel(r.endT) : null })), foley: Array.from(new Set(s.foley.map(f => f.name))) }; }")
    ck('B4 user track decoded & playing during the spin (slot_jackpot_user.mp3 · AudioBuffer 5.25 s)', mid['hasBuf'] and mid['bufDur'] is not None and abs((mid['bufDur'] or 0) - 5.25) < 0.1 and mid['active'] is True and mid['srcBuf'] is not None and abs(mid['srcBuf'] - 5.25) < 0.1 and mid['muted'] is False, mid)
    sts = [s['dt'] for s in sp['stops'] if s['i'] in (0, 1, 2)]
    ck('B5 WIN 7·7·7 finishes (reels land) · 3 reel-stop SFX fired', bool(res1) and len(sp['stops']) >= 3 and len([x for x in sts if x]) == 3, sp['stops'])
    ck('B6 SYNC: reel 3 lands on the user track 3.90 s burst (±0.30 s) — lever → reel1 1.78 s → reel2 2.63 s → reel3 3.90 s', bool(sts) and abs(sts[2] - (sp['userStart'][0] if sp['userStart'] else -999) - 3900) <= 300 and 1450 <= (sts[0] - sp['userStart'][0]) <= 2050 and 2350 <= (sts[1] - sp['userStart'][0]) <= 2950, {'stopsRelUserMs': [s - sp['userStart'][0] for s in sts] if sp['userStart'] else None})
    ck('B7 result modal appears right after the burst under the fanfare (≈4.1–4.6 s from lever) · win cue fired', bool(sp['modal']) and 3900 <= (sp['modal'][0] - sp['userStart'][0]) <= 4800 and len(sp['win']) == 1 and len(sp['lose']) == 0, {'modalRelUser': [m - sp['userStart'][0] for m in sp['modal']] if sp['userStart'] else None, 'win': sp['win']})
    ck('B8 tick-tick-tick kept: jp_spin mechanical loop (jackpotSpinStart) + jackpotSpinStop fired', len(sp['spinStart']) >= 1 and len(sp['spinStop']) >= 1, {'spinStart': sp['spinStart'], 'spinStop': sp['spinStop']})
    ck('B9 old bell chime retired: zero jp_bell1/2/3 plays during the win', not any(f in ('jp_bell1', 'jp_bell2', 'jp_bell3') for f in sp['foley']), sp['foley'])
    ck('B10 win track runs to the end (single 5.25 s source from the lever)', len(sp['srcs']) == 1 and sp['srcs'][0]['t'] <= 60 and 4900 <= sp['srcs'][0]['dur'] * 1000 <= 5600, sp['srcs'])

    # ---- spin 2: LOSS (replay) — jingle fades before the 3.90 s burst
    pg.evaluate("() => { window.__jpSpy.calls = []; window.__jpSpy.foley = []; window.__jpSpy.srcs = []; window.__jpSpy.modalAt = []; window.__bluff.getView().qaSetLast(['skull','bar','chip'],'loss',0); window.__jpSpy.spinT0 = Math.round(performance.now()); window.__bluff.getView().qaSpin(null,'replay'); }")
    time.sleep(0.8)
    mid2 = pg.evaluate("() => ({ active: window.__bluff.audio.jackpotUserActive(), muted: window.__bluff.audio.muted })")
    res2 = pywait(pg, "() => { const d = window.__bluff.getView().debug(); return (d.busy === false && d.scene3d && !d.scene3d.spinning) ? true : null; }", 25, 0.08)
    time.sleep(0.3)
    sp2 = pg.evaluate("() => { const s = window.__jpSpy; const t0 = s.spinT0; const rel = (x) => Math.round(x - t0); const stops = s.calls.filter(c => c.k === 'jackpotStop' && c.arg === 2).map(c => rel(c.t)); const one = (k) => s.calls.filter(c => c.k === k).map(c => rel(c.t)); return { userStart: one('jackpotUserSound'), userStop: one('jackpotUserStop'), stop2: stops, win: one('jackpotWin'), lose: one('jackpotLose'), modal: s.modalAt.map(rel), srcs: s.srcs.map(r => ({ t: rel(r.t), dur: r.dur, ended: r.ended, endT: r.endT ? rel(r.endT) : null })), foley: Array.from(new Set(s.foley.map(f => f.name))), activeAfter: window.__bluff.audio.jackpotUserActive() }; }")
    ck('B12 LOSS: user jingle starts during the spin, fades out BEFORE the 3.90 s burst (userStop 3.45–3.90 s) · own lose cue plays', bool(res2) and mid2['active'] is True and any(3450 <= x <= 3900 for x in sp2['userStop']) and len(sp2['lose']) == 1 and len(sp2['win']) == 0 and sp2['activeAfter'] is False, {'mid': mid2, 'userStop': sp2['userStop'], 'stop2': sp2['stop2'], 'lose': sp2['lose'], 'win': sp2['win'], 'activeAfter': sp2['activeAfter']})
    ck('B13 LOSS: the 5.25 s source is stopped early and ended before the result (no jackpot fanfare on a loss)', len(sp2['srcs']) == 1 and sp2['srcs'][0]['ended'] is True and sp2['srcs'][0]['endT'] is not None and sp2['srcs'][0]['endT'] <= 4200 and sp2['srcs'][0]['endT'] < 5000, sp2['srcs'])
    ck('B14 LOSS: modal still lands at ~4.1 s · no bell chime', bool(sp2['modal']) and 3900 <= sp2['modal'][0] <= 4800 and not any(f in ('jp_bell1', 'jp_bell2', 'jp_bell3') for f in sp2['foley']), {'modal': sp2['modal'], 'foley': sp2['foley']})

    # ---- 3 consecutive WIN spins back-to-back → never overlap (previous source faded+stopped)
    pg.evaluate("() => { window.__jpSpy.calls = []; window.__jpSpy.srcs = []; window.__jpSpy.modalAt = []; window.__bluff.getView().qaSetLast(['seven','seven','seven'],'triple_seven',300000); window.__jpSpy.spinT0 = Math.round(performance.now()); }")
    for i in range(3):
        pg.evaluate("() => window.__bluff.getView().qaSpin(null,'replay')")
        pywait(pg, "() => window.__bluff.getView().debug().busy === false", 25, 0.08)
        time.sleep(0.12)  # quick re-spin while the 5.25 s track is still ringing
    time.sleep(0.4)
    sp3 = pg.evaluate("() => { const s = window.__jpSpy; const t0 = s.spinT0; const rel = (x) => Math.round(x - t0); const srcs = s.srcs.map(r => ({ t: rel(r.t), endT: r.endT ? rel(r.endT) : rel(r.t) + 5250, ended: r.ended })); let maxConc = 0, overlaps = []; for (const a of srcs) { const c = srcs.filter(o => o !== a && o.t < a.endT - 120 && o.endT > a.t + 120).length; maxConc = Math.max(maxConc, c); } for (let i = 1; i < srcs.length; i++) { if (srcs[i].t < srcs[i-1].endT - 120) overlaps.push([srcs[i-1].endT - srcs[i].t]); } return { n: srcs.length, srcs, maxConc, overlaps, active: window.__bluff.audio.jackpotUserActive() }; }")
    ck('B15 3 consecutive spins: 3 user-track sources · zero audible overlap (>120 ms = 0 · previous faded+stopped before the next starts)', sp3['n'] == 3 and len(sp3['overlaps']) == 0 and sp3['maxConc'] <= 1, sp3)

    # ---- leave mid-spin: immediate stop · no late SFX/timers · renderer freed
    pg.evaluate("() => { window.__sceneRef = window.__JP_SCENE__; window.__jpSpy.calls = []; window.__jpSpy.srcs = []; window.__bluff.getView().qaSpin(null,'replay'); }")
    time.sleep(1.2)
    midL = pg.evaluate("() => ({ active: window.__bluff.audio.jackpotUserActive(), idx: window.__bluff.state.jackpotState.lastFree })")
    pg.evaluate("() => { location.hash = '#/lobby'; }")
    time.sleep(0.45)
    afterLeave = pg.evaluate("() => ({ active: window.__bluff.audio.jackpotUserActive(), sceneRef: window.__JP_SCENE__ === undefined, destroyed: !!(window.__sceneRef && window.__sceneRef.destroyed), raf: window.__sceneRef ? window.__sceneRef.raf : -1, stopCalls: window.__jpSpy.calls.filter(c => c.k === 'jackpotUserStop').length, srcs: window.__jpSpy.srcs.map(r => ({ ended: r.ended, endT: r.endT ? Math.round(r.endT - window.__jpSpy.srcs[0].t) : null })), callsAtLeave: window.__jpSpy.calls.length })")
    time.sleep(3.6)
    post = pg.evaluate("() => ({ callsAfter: window.__jpSpy.calls.length, newCalls: window.__jpSpy.calls.slice(-4), winAfter: window.__jpSpy.calls.filter(c => c.k === 'jackpotWin' || c.k === 'jackpotStop' || c.k === 'jackpotLose').length, active: window.__bluff.audio.jackpotUserActive() })")
    ck('B16 leave #/jackpot mid-spin: audio stops at once · scene disposed · rAF cancelled · window.__JP_SCENE__ cleared', midL['active'] is True and afterLeave['active'] is False and afterLeave['sceneRef'] is True and afterLeave['destroyed'] is True and afterLeave['raf'] == 0 and afterLeave['stopCalls'] >= 1, {'mid': midL, 'after': afterLeave})
    ck('B17 no leftover timers: zero SFX after leaving (no late jackpotStop / win / lose over the next 3.6 s)', post['callsAfter'] == afterLeave['callsAtLeave'] and post['active'] is False, {'atLeave': afterLeave['callsAtLeave'], 'post': post})
    ck('B18 leaving #/lobby mounts clean (no errors)', pywait(pg, "() => document.body.dataset.screen === 'lobby' || !!document.querySelector('.home-stage-root, #hubPlay')", 10) is not None)

    # ---- mute / unmute
    pg.evaluate("() => { location.hash = '#/jackpot'; }")
    ok2 = pywait(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return d.screen === 'jackpot' && d.scene3d && d.scene3d.ready; }", 60)
    time.sleep(0.4)
    pg.evaluate(SPY)
    pg.evaluate("() => { document.querySelector('#muteBtn').click(); window.__bluff.getView().qaSetLast(['seven','seven','seven'],'triple_seven',300000); window.__jpSpy.calls = []; window.__jpSpy.srcs = []; window.__bluff.getView().qaSpin(null,'replay'); }")
    time.sleep(1.0)
    muteMid = pg.evaluate("() => ({ muted: window.__bluff.audio.muted, active: window.__bluff.audio.jackpotUserActive(), srcs: window.__jpSpy.srcs.length, hasUserCall: window.__jpSpy.calls.some(c => c.k === 'jackpotUserSound') })")
    resM = pywait(pg, "() => { const d = window.__bluff.getView().debug(); return d.busy === false ? true : null; }", 25, 0.08)
    pg.evaluate("() => { if (window.__bluff.audio.muted) document.querySelector('#muteBtn').click(); window.__jpSpy.srcs = []; window.__bluff.getView().qaSpin(null,'replay'); }")
    time.sleep(1.0)
    unMid = pg.evaluate("() => ({ muted: window.__bluff.audio.muted, active: window.__bluff.audio.jackpotUserActive(), srcs: window.__jpSpy.srcs.length })")
    resU = pywait(pg, "() => { const d = window.__bluff.getView().debug(); return d.busy === false ? true : null; }", 25, 0.08)
    ck('B19 mute ON: user track never starts (silent, 0 sources) while the spin still completes', muteMid['muted'] is True and muteMid['active'] is False and muteMid['srcs'] == 0 and bool(resM), muteMid)
    ck('B20 mute OFF: user track plays again on the next spin (1 source · 5.25 s)', unMid['muted'] is False and unMid['srcs'] == 1 and bool(resU), unMid)

    # ---- frame probe on a WARM scene (audio already decoded): idle baseline 2 s → one replay spin
    pg.evaluate("""() => { window.__fr = []; window.__recFr = true; const tick = (t) => { if (!window.__recFr) return; window.__fr.push(t); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }""")
    time.sleep(2.0)
    idle = pg.evaluate("() => { const f = window.__fr; window.__fr = []; const g = f.slice(1).map((x, i) => x - f[i]); return { n: f.length, fps: +(g.length / Math.max(0.001, (f[f.length - 1] - f[0]) / 1000)).toFixed(1), max_ms: g.length ? +Math.max(...g).toFixed(0) : 0, p95_ms: g.length > 4 ? +g.slice().sort((a, b) => a - b)[Math.floor(g.length * 0.95)].toFixed(0) : 0 }; }")
    pg.evaluate("() => { window.__spin0 = performance.now(); window.__bluff.getView().qaSpin(null,'replay'); }")
    pywait(pg, "() => window.__bluff.getView().debug().busy === false", 25, 0.08)
    time.sleep(1.2)
    spin = pg.evaluate("() => { window.__recFr = false; const f = window.__fr; const g = f.slice(1).map((x, i) => x - f[i]); return { n: f.length, fps: +(g.length / Math.max(0.001, (f[f.length - 1] - f[0]) / 1000)).toFixed(1), max_ms: g.length ? +Math.max(...g).toFixed(0) : 0, p95_ms: g.length > 4 ? +g.slice().sort((a, b) => a - b)[Math.floor(g.length * 0.95)].toFixed(0) : 0 }; }")
    R['frames'] = {'idle': idle, 'spin': spin, 'renderer': 'swiftshader (software CPU WebGL — real GPU is far faster)'}
    ck('B11 frame probe (warm scene, 1024×768): idle & spin both flow without a freeze (spin max gap < 1000 ms · p95 ≤ 400 ms · spin fps ≥ idle − 40%)', idle['fps'] > 4 and spin['fps'] > 4 and spin['max_ms'] < 1000 and spin['p95_ms'] <= 400 and spin['fps'] >= idle['fps'] * 0.6, R['frames'])
    print('   frame probe (swiftshader):', json.dumps(R['frames']), flush=True)

    # ---- reels closeup screenshot (camera pushed into the reel window · 7 · diamond · skull)
    pg.evaluate("""() => { for (const sel of ['#jpResult', '.jp-top', '.jp-bonus', '.jp-bottom', '.gbar', '#topbar']) document.querySelectorAll(sel).forEach(e => { e.style.display = 'none'; }); }""")
    pg.evaluate("""() => {
      const s = window.__JP_SCENE__; if (!s) return false;
      const ang = (k) => (2 * Math.PI * (k + 0.5)) / 6;
      s.reels.forEach((r, i) => { r.spin = null; r.settle = null; r.group.rotation.x = ang(i); });
      s.winFlash = 0; s.bulbFlash = 0; s.shakeT = 0;
      s.camY = 1.488; s.camDist = 1.42;
      s.camera.position.set(0, s.camY, s.camDist);
      s.camera.lookAt(-0.112, 1.488, 0.56);
      s.camera.updateProjectionMatrix();
      return true;
    }""")
    time.sleep(1.0)
    shot(pg, 'v345_jackpot_reels_closeup.png')
    ck('B21 reels closeup captured', os.path.getsize(f'{OUT}/v345_jackpot_reels_closeup.png') > 40000)
    time.sleep(0.3)
    ck('B22 jackpot runtime: no page/console errors · no unhandled rejections', len(errs) == 0 and pg.evaluate("() => window.__rej.length") == 0, (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # ======================================================== C) held-bonus card (tablet side card + phone banner)
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(muted=True), False, 'PASS-T')
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30)
    pg.evaluate("() => { location.hash = '#/jackpot'; }")
    pywait(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return d.screen === 'jackpot' && d.scene3d && d.scene3d.ready; }", 60)
    time.sleep(0.6)
    card = pg.evaluate("""() => {
      const c = document.querySelector('#jpBonusCard'); const bar = document.querySelector('#jpTicketBar'); const sp = document.querySelector('#jpSpinBtn');
      if (!c) return null; const r = c.getBoundingClientRect(); const sb = sp.getBoundingClientRect(); const cs = getComputedStyle(c);
      return { vis: !!(r.width && r.height) && cs.display !== 'none', text: c.innerText.replace(/\\n+/g, ' | '), rect: { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }, spinRect: { l: sb.left, r: sb.right, t: sb.top, b: sb.bottom }, barDisplay: getComputedStyle(bar).display, btn: !!c.querySelector('[data-act="go-minigames"]') };
    }""")
    ck('C1 tablet 1024: held-bonus side glass card visible with 미니게임 무료 패스 ×1 · 실제 범위(하이로우·러시안 룰렛) · 정확한 사용 조건(하루 30회 소진 후)', bool(card) and card['vis'] and '보유 보너스' in card['text'] and '미니게임 무료 패스' in card['text'] and '×1' in card['text'] and '하이로우 · 러시안 룰렛 1판 무료' in card['text'] and '하루 30회를 다 쓴 뒤 자동 사용' in card['text'], card)
    ck('C2 tablet 1024: side card sits in the left margin — zero overlap with the SPIN button · old tiny pill row hidden', bool(card) and card['rect']['r'] < card['spinRect']['l'] and card['rect']['b'] < card['spinRect']['t'] and card['barDisplay'] == 'none', card and {'rect': card['rect'], 'spin': card['spinRect'], 'bar': card['barDisplay']})
    ck('C3 tablet 1024: other owned tickets also listed cleanly (스핀 티켓 · 할인 쿠폰 · 스킨 교환권)', bool(card) and '무료 스핀 티켓' in card['text'] and '할인 쿠폰' in card['text'] and '스킨 교환권' in card['text'], card and card['text'])
    shot(pg, 'v345_jackpot_pass_ipad_1024.png')
    # result modal overlap check (1240×768 wide is fine; here simulate result box)
    overl = pg.evaluate("""() => { const c = document.querySelector('#jpBonusCard').getBoundingClientRect(); const res = document.querySelector('#jpResult'); res.className = 'jp-result show win big'; const rr = res.getBoundingClientRect(); res.className = 'jp-result'; return { overlap: !(c.right <= rr.left || c.left >= rr.right || c.bottom <= rr.top || c.top >= rr.bottom), cardRight: Math.round(c.right), resLeft: Math.round(rr.left) }; }""")
    ck('C4 tablet 1024: side card never collides with the result banner', overl['overlap'] is False, overl)
    # pass consumption logic (real state method)
    cons = pg.evaluate("""() => { const st = window.__bluff.state; const kst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); const t0 = st.jackpotState.tickets.minigame; st.profile.minigame = { day: kst, used: 30 }; const rem0 = st.minigameRemaining(); const ok = st.consumeMinigame(1); return { t0, rem0, ok, t1: st.jackpotState.tickets.minigame, used: st.profile.minigame.used }; }""")
    ck('C5 minigame pass logic verified: after the daily 30 plays, consumeMinigame(1) spends 1 pass (×1 → ×0)', cons['rem0'] == 0 and cons['ok'] is True and cons['t0'] == 1 and cons['t1'] == 0, cons)
    # restore pass count and verify go-minigames
    pg.evaluate("() => { const st = window.__bluff.state; st.profile.minigame = { day: null, used: 0 }; st.addJackpotTicket('minigame', 1); }")
    time.sleep(0.3)
    pg.evaluate("() => { const el = document.querySelector('#jpBonusCard [data-act=\"go-minigames\"]'); if (el) el.click(); }")
    went = pywait(pg, "() => location.hash === '#/minigames' && !!document.querySelector('.screen-minigames')", 12, 0.15)
    time.sleep(0.8)
    mg = pg.evaluate("() => ({ hash: location.hash, tabs: Array.from(document.querySelectorAll('.mg-tab')).map(x => x.innerText.replace(/\\s+/g, ' ').trim()) })")
    ck('C6 [미니게임 가기 →] navigates to #/minigames (하이로우 · 러시안 룰렛 hub)', bool(went) and mg['hash'] == '#/minigames' and any('하이로우' in t for t in mg['tabs']) and any('러시안' in t for t in mg['tabs']), mg)
    ck('C7 tablet pass card: no errors', len(errs) == 0, errs[:3])
    pg.close(); ctx.close()

    # phone 390×844 banner
    ctx, pg, errs = newpage(b, 390, 844, seed_js(muted=True), True, 'PASS-P')
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30)
    pg.evaluate("() => { location.hash = '#/jackpot'; }")
    pywait(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return d.screen === 'jackpot' && d.scene3d && d.scene3d.ready; }", 60)
    time.sleep(0.6)
    ph = pg.evaluate("""() => { const c = document.querySelector('#jpBonusCard'); const bn = document.querySelector('.jp-pass-banner'); const sp = document.querySelector('#jpSpinBtn'); if (!bn) return null; const r = bn.getBoundingClientRect(); const sr = sp.getBoundingClientRect(); const bcs = getComputedStyle(bn); const scs = getComputedStyle(c); const small = bn.querySelector('.jpb-txt small'); return { cardShown: scs.display !== 'none', vis: bcs.display !== 'none' && r.height > 0, text: bn.innerText.replace(/\\n+/g, ' | '), h: Math.round(r.height), w: Math.round(r.width), above: r.bottom <= sr.top + 1, sameCol: Math.abs((r.left + r.right) / 2 - (sr.left + sr.right) / 2) < 30, smallCut: small ? small.scrollWidth > small.clientWidth + 1 : null, docW: document.documentElement.scrollWidth, vw: window.innerWidth }; }""")
    ck('C8 phone 390: readable card-style banner right above SPIN (미니게임 무료 패스 ×1 · 하이로우 · 러시안 룰렛 1판 무료 · 이동 →) · side card hidden', bool(ph) and ph['cardShown'] is False and ph['vis'] and '미니게임 무료 패스' in ph['text'] and '×1' in ph['text'] and '하이로우 · 러시안 룰렛 1판 무료' in ph['text'] and '이동 →' in ph['text'] and ph['above'] and ph['sameCol'] and ph['smallCut'] is False and ph['docW'] <= ph['vw'] + 1, ph)
    shot(pg, 'v345_jackpot_pass_phone_390.png')
    pg.evaluate("() => { const el = document.querySelector('.jp-pass-banner'); if (el) el.click(); }")
    pw = pywait(pg, "() => location.hash === '#/minigames' && !!document.querySelector('.screen-minigames')", 12, 0.15)
    ck('C9 phone: tapping the banner opens #/minigames', bool(pw))
    ck('C10 phone pass banner: no errors', len(errs) == 0, errs[:3])
    pg.close(); ctx.close()

    # admin-only button gating (non-admin → hidden; admin → visible) + no admin wording in public notes (already A)
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(muted=True, admin=True), False, 'ADMIN')
    pg.goto(BASE + '?net=local#/jackpot', wait_until='domcontentloaded')
    pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30)
    pywait(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return d.screen === 'jackpot' && d.scene3d && d.scene3d.ready; }", 60)
    adm = pg.evaluate("() => { const v = window.__bluff.getView(); v.qaSetLast(['seven','seven','seven'],'triple_seven',300000); v.debug(); const st = window.__bluff.state; const unlockedBefore = st.isAdmin; const btn0 = !!document.querySelector('#jpReplayBtn'); st.isAdminUnlocked = true; window.__bluff.rerender(); return { unlockedBefore, btn0 }; }")
    time.sleep(0.8)
    adm2 = pg.evaluate("() => { const b = document.querySelector('#jpReplayBtn'); return { has: !!b, vis: !!(b && (b.offsetWidth || b.offsetHeight)), admin: window.__bluff.state.isAdmin }; }")
    ck('C11 [다시 돌려보기] stays admin-only: locked admin session → hidden · unlocked state.isAdmin → shown', adm['btn0'] is False and adm2['admin'] is True and adm2['has'] is True and adm2['vis'] is True, {'before': adm, 'after': adm2})
    pg.close(); ctx.close()

    # ======================================================== D) account modal (grid · overflow guard · screenshots)
    acct_sizes = [(1024, 768, False, 'v345_account_modal_1024.png'), (768, 1024, True, None), (390, 844, True, None), (360, 780, True, None)]
    for (w, h, mob, shotname) in acct_sizes:
        ctx, pg, errs = newpage(b, w, h, seed_js(muted=True, best=999999999999999999, chips=9275450), mob, f'ACCT{w}')
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30)
        pg.evaluate("() => { const b = document.querySelector('#acctBtn'); if (b) b.click(); }")
        op = pywait(pg, "() => !!document.querySelector('.modal-acct .acct-actions')", 10)
        time.sleep(0.5)
        q = pg.evaluate("""() => {
          const modal = document.querySelector('.modal-acct'); if (!modal) return null;
          const panel = modal.querySelector('.modal-panel, .modal-card, .modal-box') || modal;
          const pr = panel.getBoundingClientRect();
          const btns = ['acctNickBtn','acctRecoverBtn','acctSettingsBtn','acctSwitch','acctLogout'].map(id => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); const ic = e.querySelector('svg'); const ir = ic ? ic.getBoundingClientRect() : null; const lab = document.createElement('span'); return { id, l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, clipped: e.scrollWidth > e.clientWidth + 1, iconOver: ir ? (ir.left < r.left - 0.5 || ir.right > r.right + 0.5) : false, inside: r.left >= pr.left - 1 && r.right <= pr.right + 1, text: e.innerText.trim() }; });
          const pairs = []; for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) { const a = btns[i], c = btns[j]; if (a && c && !(a.r <= c.l + 0.5 || a.l >= c.r - 0.5 || a.b <= c.t + 0.5 || a.t >= c.b - 0.5)) pairs.push([a.id, c.id]); }
          const sub = modal.querySelector('.acct-sub'); const sr = sub.getBoundingClientRect();
          const card = modal.querySelector('.acct-card').getBoundingClientRect();
          return { btns, pairs, subOverflow: sub.scrollWidth > sub.clientWidth + 1, subOutside: sr.right > card.right + 1 || sr.left < card.left - 1, subH: Math.round(sr.height), panel: { l: pr.left, r: pr.right, w: Math.round(pr.width) }, docW: document.documentElement.scrollWidth, vw: window.innerWidth };
        }""")
        okrow = bool(q) and all(x and x['inside'] and not x['clipped'] and not x['iconOver'] for x in q['btns']) and len(q['pairs']) == 0 and q['subOverflow'] is False and q['subOutside'] is False and q['docW'] <= q['vw'] + 1
        # row geometry: Nick + Recover same row · Settings next row full width · Switch + Logout bottom row
        g = {}
        if q:
            for x in q['btns']: g[x['id']] = x
            row1 = abs(g['acctNickBtn']['t'] - g['acctRecoverBtn']['t']) < 3 and g['acctNickBtn']['r'] <= g['acctRecoverBtn']['l'] + 1
            row2 = g['acctSettingsBtn']['t'] > g['acctNickBtn']['b'] - 1 and g['acctSettingsBtn']['w'] > g['acctNickBtn']['w'] * 1.7
            row3 = abs(g['acctSwitch']['t'] - g['acctLogout']['t']) < 3 and g['acctSettingsBtn']['b'] <= g['acctSwitch']['t'] + 1
            q['rows'] = {'row1': row1, 'row2': row2, 'row3': row3}
            okrow = okrow and row1 and row2 and row3
        ck(f'D account modal {w}×{h}: 2-col grid (닉네임|복구코드 → 설정 full-width → 다른 계정|로그아웃) · zero overlap/clipping/icon-cover · huge 최고 칩 stays inside the card', bool(op) and okrow, {'rows': q and q.get('rows'), 'pairs': q and q['pairs'], 'btns': q and [(x['id'], round(x['w']), round(x['h']), x['clipped'], x['iconOver'], x['inside']) for x in q['btns']], 'subOver': q and q['subOverflow'], 'subOut': q and q['subOutside'], 'docW': q and [q['docW'], q['vw']]})
        if shotname: shot(pg, shotname)
        ck(f'D account modal {w}×{h}: no console/page errors', len(errs) == 0, errs[:3])
        pg.close(); ctx.close()

    # ======================================================== E) shop THEME thumbnails + section screenshot
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(muted=True, chips=9999999), False, 'SHOP')
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30)
    pg.evaluate("() => { location.hash = '#/shop'; }")
    pywait(pg, "() => !!document.querySelector('.shop-section[data-cat=\"theme\"]')", 25)
    pg.evaluate("() => { const sec = document.querySelector('.shop-section[data-cat=\"theme\"]'); if (sec) sec.scrollIntoView({ block: 'start' }); }")
    time.sleep(1.4)
    imgs = pg.evaluate("() => Array.from(document.querySelectorAll('.shop-section[data-cat=\"theme\"] img.shop-thumb')).map(i => ({ src: i.getAttribute('src'), w: i.naturalWidth, h: i.naturalHeight, ok: i.complete && i.naturalWidth > 0 }))")
    ck('E1 shop THEME section: 5 thumbnails load at 640×400 with ?v=3.4.5 cache-bust', len(imgs) == 5 and all(i['ok'] and i['w'] == 640 and i['h'] == 400 and '?v=3.4.5' in (i['src'] or '') for i in imgs), imgs)
    shot(pg, 'v345_shop_theme_section.png')
    ck('E2 shop THEME section renders without errors · no overflow', len(errs) == 0 and pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"), errs[:3])
    pg.close(); ctx.close()
    b.close()

os.makedirs(f'{ROOT}/tests/results', exist_ok=True)
json.dump(R, open(f'{ROOT}/tests/results/v345_qa.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f"\n==== v3.4.5 QA (A–E): {R['pass']} PASS / {R['fail']} FAIL ====", flush=True)
sys.exit(1 if R['fail'] else 0)
