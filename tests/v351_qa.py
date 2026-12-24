# v3.5.1 (v:30) QA —
#   A) static gates (version v30/v3.5.1 · update.js · ?v=3.5.1 stale 0 · createOscillator 0 · code markers · credits)
#   B) CARD SKIN HD fronts (4 themes × 52 · 512×716 · sharpness vs old blurry atlas extracts · upright · theme identity · shop thumbs)
#   C) AVATAR shop (13 items · tiered 40,000~200,000 · buy/equip/reset · ownership gate · upload untouched · migration · sync · daily deal pool)
#   D) profile photo picker locked 3D avatars (lock + price + shop shortcut → #/shop?cat=avatar) desktop + phone
#   E) phone 390×844 solo HUD: ADMIN badge inside button · ROUND line single row · next-chamber hint (not "? · 미확인" on normal)
#   F) phone 390×844 dealer THINKING + long taunt → separate toast layer (0px overlap with ROUND/POT/chamber/dealer card)
#   G) CARD SKIN in-game CardStage (Hi-Low) uses the new 512×716 HD face for all 4 themes (pixel-match + upright) + shop shot
#   H) v3.5 residuals: jackpot skull closeup recaptured bright · warehouse+fluorescent supply crate view fixed (room-aware seated camera)
import os, re, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9451'))
OUT = f'{ROOT}/screenshots/v351'; os.makedirs(OUT, exist_ok=True)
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
_T0 = time.time()
def ck(name, ok, detail=''):
    R['checks'].append({'name': name, 'ok': bool(ok), 'detail': str(detail)[:600]})
    R['pass' if ok else 'fail'] += 1
    print(f'[{time.time() - _T0:6.1f}s] ' + ('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)[:320]) if detail and not ok else ''), flush=True)

def http_code(url):
    import urllib.request
    try:
        with urllib.request.urlopen(url, timeout=15) as r: return r.status
    except Exception as e: return str(e)[:60]

# ============================================================ A) static
V = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
css351 = open(f'{ROOT}/css/v351.css', encoding='utf-8').read()
shopjs = open(f'{ROOT}/js/core/shop.js', encoding='utf-8').read()
shopv = open(f'{ROOT}/js/views/shop.js', encoding='utf-8').read()
profjs = open(f'{ROOT}/js/views/profile.js', encoding='utf-8').read()
statejs = open(f'{ROOT}/js/core/state.js', encoding='utf-8').read()
scenejs = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
buckjs = open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
mpjs = open(f'{ROOT}/js/multi/mp-buckshot.js', encoding='utf-8').read()
credjs = open(f'{ROOT}/js/game3d/credits.js', encoding='utf-8').read()
mini3d = open(f'{ROOT}/js/game3d/mini3d.js', encoding='utf-8').read()

ck('A1 version.json v==30 label==v3.5.1 + new public notes (avatar shop · HD cards · phone HUD · dealer bubble · warehouse crate)',
   V.get('v') == 30 and V.get('label') == 'v3.5.1' and all(any(k in n for n in V.get('notes', [])) for k in ['3D 아바타 상점 해금', '초고해상도 카드 앞면', '휴대폰 HUD 정리', '딜러 말풍선 겹침', '버려진 창고 보급 상자 시야']), (V.get('v'), V.get('label')))
ck('A2 update.js APP_VERSION 30 / APP_LABEL v3.5.1 + WHATS_NEW mirrors new notes',
   'export const APP_VERSION = 30;' in upd and "export const APP_LABEL = 'v3.5.1';" in upd and all(k in upd.split('WHATS_NEW = [')[1].split('];')[0] for k in ['3D 아바타 상점 해금', '초고해상도 카드 앞면', '딜러 말풍선 겹침', '버려진 창고 보급 상자 시야']))
pub = json.dumps(V, ensure_ascii=False) + upd.split('WHATS_NEW = [')[1].split('];')[0][:4000]
leaks = [k for k in ['관리자', 'ADMIN', 'admin', '다시 돌려보기', '운영자'] if k in pub]
ck('A3 public notes: no admin-only words (ADMIN badge fix described without admin wording)', len(leaks) == 0, leaks)
stale = []; osc = []; qv351 = 0
for root, dirs, files in os.walk(ROOT):
    dirs[:] = [d for d in dirs if d not in ('.git', 'tests', 'screenshots', 'assets', 'videos', 'tools')]
    for f in files:
        if not f.endswith(('.js', '.html', '.css')): continue
        p = os.path.join(root, f); s = open(p, encoding='utf-8', errors='ignore').read()
        if '?v=3.5.1' in s: qv351 += 1
        if 'createOscillator' in s: osc.append(os.path.relpath(p, ROOT))
        if re.search(r'\?v=3\.(?!5\.1)\d*(\.\d+)?\b', s): stale.append(os.path.relpath(p, ROOT))
ck('A4 stale ?v=<3.5.1 == 0 · ?v=3.5.1 in all 54 files · createOscillator == 0',
   len(stale) == 0 and qv351 == 54 and len(osc) == 0 and '?v=3.5.1' in idx and '?v=3.5.1' in shopv and '?v=3.5.1' in mini3d, {'stale': stale[:5], 'qv351': qv351, 'osc': osc[:3]})
ck('A5 index.html loads css/v351.css?v=3.5.1 after v35.css + js/main.js?v=3.5.1',
   '<link rel="stylesheet" href="css/v351.css?v=3.5.1">' in idx and 'js/main.js?v=3.5.1' in idx)

# code markers
n_av = len(re.findall(r"\{ id: 'av_[a-z0-9_]+', name: '[^']+', en: '[^']+', price: (\d+), rarity: '(\w+)'", shopjs))
prices = sorted(int(x) for x in re.findall(r"id: 'av_[a-z0-9_]+', name: '[^']+', en: '[^']+', price: (\d+)", shopjs))
rar = re.findall(r"id: 'av_[a-z0-9_]+', name: '[^']+', en: '[^']+', price: (\d+), rarity: '(\w+)'", shopjs)
ck('A6 SHOP.avatar: 13 items · prices within 40,000~200,000 · 4 rarity tiers (common 40k / rare 80k / epic 140k / mythic 200k) · AVATAR in SHOP_CATS',
   n_av == 13 and prices[0] == 40000 and prices[-1] == 200000 and all(40000 <= x <= 200000 for x in prices) and sorted(set(x[1] for x in rar)) == ['common', 'epic', 'mythic', 'rare'] and "SHOP_CATS = ['itemskin', 'gunmodel', 'mask', 'cardskin', 'avatar', 'emote', 'finish', 'crt', 'theme', 'title']" in shopjs and "en: 'AVATAR'" in shopjs,
   {'n': n_av, 'prices': prices, 'rar': sorted(set(x[1] for x in rar))})
ck('A7 state.js: avatar buy/equip/reset + ownership gate + worn-avatar migration + voucher pool + admin grant skip',
   "if (cat === 'avatar')" in statejs and "shop.owned.avatar.includes(id)" in statejs and "_migrateAvatarOwnership()" in statejs and "this.profile.avatar.type === '3d') { this.profile.avatar = null" in statejs and "&& this.avatarOwned(av.id)" in statejs and "['mask', 'gunmodel', 'finish', 'crt', 'cardskin', 'avatar'" in statejs and "cat === 'avatar' || cat === 'theme'" in statejs)
ck('A8 shop view: AVATAR preview (real 512 avatar webp) · equipped = profile.avatar·3d · reset default = no 3D avatar · ?cat= focus scroll',
   "cat === 'avatar'" in shopv and 'assets/avatars/${esc(item.id)}.webp?v=3.5.1' in shopv and 'avatarEquippedId(state.profile) === item.id' in shopv and "sec-focus" in shopv and 'parseHash' in shopv)
ck('A9 profile.js: locked 3D avatar = lock + price + profAvLockNote + #profAvLockGo / #profAvShopBtn → #/shop?cat=avatar',
   'prof-av-opt ${act' in profjs and 'prof-av-lock' in profjs and 'data-locked="1" data-price=' in profjs and 'profAvLockGo' in profjs and 'profAvShopBtn' in profjs and "ctx.go('#/shop?cat=avatar')" in profjs)
ck('A10 buckshot.js: next-chamber plain hint (masked → ? · 미확인) + phone dealer toast layer; mp parity',
   "미확인 · 돋보기로 확인" in buckjs and "masked ? '? · 미확인'" in buckjs and 'bs3d-dealer-toast' in buckjs and "미확인 · 돋보기로 확인" in mpjs and "hideCounts ? '? · 미확인'" in mpjs)
ck('A11 css/v351.css: ADMIN chip tucked inside phone acct button · round text nowrap · dealer toast · g13 grid · profile lock styles',
   all(k in css351 for k in ['html.is-phone #acctBtn .admin-chip', 'white-space: nowrap', '.bs3d-dealer-toast', '.shop-grid.g13', '.prof-av-lock', '.prof-av-shop-btn']))
ck('A12 scene.js: room-aware crate camera (warehouse seated override)',
   "crateCam: { seated: true }" in scenejs and "cc && cc.seated" in scenejs and "ROOM_THEMES[this.roomThemeActive || 'basement']" in scenejs)
ck('A13 credits.js: Vector-Playing-Cards (PD) · Old Parchment Paper (CC0) · Cherry blossom (CC0) · Cethiel Dark Cosmic',
   all(k in credjs for k in ['Vector-Playing-Cards', 'Old Parchment Paper', 'Cherry blossom against blue sky', 'v3.5.1 CARD SKIN']))

# ============================================================ B) CARD SKIN HD assets
import numpy as np
from PIL import Image
HD = f'{ROOT}/assets/cards/hd'; OLD = '/workspace/bluff-club-v351-assets/old_hd_backup'
SUITF = {'Spades': 0, 'Hearts': 1, 'Diamonds': 2, 'Clubs': 3}
FILES = [f'{r}_of_{s}.webp' for r in ['Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'] for s in SUITF]
bad = []
for th in ['classic', 'fantasy', 'anime', 'cyberpunk']:
    for f in FILES:
        p = f'{HD}/{th}/{f}'
        if not os.path.exists(p): bad.append(th + '/' + f); continue
        im = Image.open(p)
        if im.size != (512, 716) or im.format != 'WEBP': bad.append(th + '/' + f + ' ' + str(im.size))
ck('B1 CARD SKIN fronts: 4 themes × 52 = 208 files · every one 512×716 WebP (backs untouched)', len(bad) == 0 and all(os.path.exists(f'{HD}/{th}/back.webp') for th in ['classic', 'fantasy', 'anime', 'cyberpunk']), bad[:5])

def lapvar(path):
    im = Image.open(path).convert('L')
    a = np.asarray(im, dtype=np.float32)
    k = np.array([[0, 1, 0], [1, -4, 1], [0, 1, 0]], np.float32)
    from numpy.lib.stride_tricks import sliding_window_view
    w = sliding_window_view(a, (3, 3))
    r = (w * k).sum(axis=(2, 3))
    return float(r.var())

sharp = {}
ratio_ok = True
for th in ['classic', 'fantasy', 'anime', 'cyberpunk']:
    for f in ['Ace_of_Spades.webp', '7_of_Hearts.webp', 'Queen_of_Diamonds.webp']:
        nv = lapvar(f'{HD}/{th}/{f}'); od = lapvar(f'{OLD}/{th}/{f}')
        sharp[f'{th}/{f}'] = [round(nv, 1), round(od, 1), round(nv / max(1e-6, od), 2)]
        if nv < od * 1.8: ratio_ok = False
ck('B2 razor-sharp: Laplacian variance of every theme front ≥ 1.8× the old blurry atlas extract (classic · fantasy · anime · cyberpunk)', ratio_ok, sharp)

# upright check: top-left rank index ink present, top-right clean (a mirrored card would fail)
def ink_frac(path, x0, x1, y0, y1, thr=120):
    a = np.asarray(Image.open(path).convert('L'), dtype=np.float32)
    h, w = a.shape
    sub = a[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)]
    return float((sub < thr).mean())
up_ok = True; up_detail = {}
for th in ['classic', 'fantasy', 'anime', 'cyberpunk']:
    thr = 120 if th != 'cyberpunk' else 110
    for f in (FILES if th == 'classic' else ['Ace_of_Spades.webp', 'King_of_Hearts.webp', '10_of_Clubs.webp']):
        p = f'{HD}/{th}/{f}'
        a = np.asarray(Image.open(p).convert('RGB'), dtype=np.float32)
        h, w = a.shape[:2]
        def cov(x0, x1, y0, y1):
            sub = a[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)]
            lum = sub.mean(axis=2)
            if th == 'cyberpunk': return float((lum > 110).mean())  # neon ink = bright on dark
            return float((lum < 110).mean())
        tl = cov(0.02, 0.20, 0.02, 0.20); tr = cov(0.80, 0.98, 0.02, 0.20)
        up_detail[f'{th}/{f}'] = [round(tl, 3), round(tr, 3)]
        if not (tl > 0.02 and tl > tr * 1.5): up_ok = False
ck('B3 upright orientation (flip 0): every card carries its rank index in the TOP-LEFT corner and the top-right is clean (52 classic + 12 themed samples)', up_ok, {k: v for k, v in list(up_detail.items())[:8]})

def theme_stats(p):
    a = np.asarray(Image.open(p).convert('RGB').resize((64, 90)), dtype=np.float32)
    return [round(float(a[..., i].mean()), 1) for i in range(3)]
st = {th: theme_stats(f'{HD}/{th}/Ace_of_Spades.webp') for th in ['classic', 'fantasy', 'anime', 'cyberpunk']}
ck('B4 4 themes clearly distinct: classic neutral white · fantasy warm parchment (R>B+12) · anime pastel pink bright · dark cyber obsidian (mean<95)',
   min(st['classic']) > 200 and max(st['classic']) - min(st['classic']) <= 3 and st['fantasy'][0] > st['fantasy'][2] + 12 and 120 < sum(st['fantasy']) / 3 < 215 and sum(st['anime']) / 3 > 170 and st['anime'][0] > st['anime'][1] and st['anime'][2] > st['anime'][1] and sum(st['cyberpunk']) / 3 < 95 and st['cyberpunk'][2] > st['cyberpunk'][0], st)

SH = f'{ROOT}/assets/shop'; OLDSH = '/workspace/bluff-club-v351-assets/old_shop_backup'
th_ok = True; th_detail = {}
for sid in ['classic', 'vintage', 'anime', 'cyberpunk']:
    p = f'{SH}/cardskin-{sid}.png'
    im = Image.open(p); th_detail[sid] = [im.size, os.path.getsize(p)]
    if im.size != (768, 432) or os.path.getsize(p) < 60000: th_ok = False
v_new = lapvar(f'{SH}/cardskin-classic.png'); v_old = lapvar(f'{OLDSH}/cardskin-classic.png')
ck('B5 shop CARD SKIN thumbnails 4종 rebuilt from the new HD fronts (768×432 · classic thumb sharper than the old one)',
   th_ok and v_new >= v_old * 1.3, {'thumbs': th_detail, 'lap_new': round(v_new, 1), 'lap_old': round(v_old, 1)})

# ============================================================ helpers
DEFAULT_OWNED = {'title': ['rookie', 'deadeye', 'legend'], 'finish': ['gunmetal', 'gold'], 'crt': ['emerald', 'amber'], 'mask': ['gas_black'], 'gunmodel': ['base', 'tactical_pump'], 'cardskin': ['classic', 'vintage'], 'emote': ['basic', 'devil'], 'itemskin': ['pill_rx', 'saw_rusted'], 'theme': ['fluorescent', 'warehouse']}
DEFAULT_EQ = {'title': 'deadeye', 'finish': 'gold', 'crt': 'amber', 'mask': 'gas_black', 'gunmodel': 'tactical_pump', 'cardskin': 'vintage', 'emote': 'devil', 'itemskin': {'saw': 'saw_rusted', 'pill': 'pill_rx'}}

def seed_js(owned_avatar=None, avatar=None, is_admin=False, admin_unlocked=False, chips=9276050, room='basement', mood='tungsten', auto=False, speed=1, extra='', owned_extra=None, cardskin=None, label=''):
    owned = dict(DEFAULT_OWNED); owned['avatar'] = list(owned_avatar or [])
    if owned_extra: owned.update(owned_extra)
    eq = dict(DEFAULT_EQ)
    if cardskin: eq['cardskin'] = cardskin
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': chips, 'bestChips': 1000000000, 'streak': 3, 'bestStreak': 7, 'lastDaily': None, 'lastBailout': 0, 'muted': True, 'wildOn': True,
            'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal', 'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [],
            'stats': {'buckshot': {'played': 41, 'wins': 24, 'losses': 17, 'best': 3}}, 'lbMe': {'net': 120000, 'wins': 24, 'played': 41}, 'bank': 0, 'bankLog': [],
            'minigame': {'day': None, 'used': 0}, 'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0},
            'shop': {'owned': owned, 'equipped': eq},
            'settings': {'autoOpenCrate': auto, 'roomTheme': room, 'lightMood': mood},
            'jackpot': {'lastFree': None, 'tickets': {'spin': 1, 'skin': 0, 'discount': 0, 'minigame': 1}, 'lossStreak': 0, 'totalSpins': 23, 'totalBet': 130000, 'totalWin': 185000, 'bestWin': 100000, 'lastResult': None},
            'combat': {'shots': 86, 'hits': 41, 'selfShots': 19, 'selfBlanks': 13, 'itemUses': {'magnifier': 14}},
            'updatedAt': 123}
    if avatar is not None: prof['avatar'] = avatar
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': bool(is_admin), 'profile': prof}}
    unlock = "try{sessionStorage.setItem('bluffclub.adminUnlock.v1','1');}catch(_){}" if admin_unlocked else ''
    return ("(function(){ if(!localStorage.getItem('bluffclub.accounts.v1')){ localStorage.clear();sessionStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.5.1');localStorage.setItem('bluffclub.update.dismissed.v1','v3.5.1');"
            "localStorage.setItem('bluffclub.migration.statsResetV21','1');" + unlock + "} window.__BLUFF_QA__={skippedGlide:true,speed:" + str(speed) + ",dtMax:0.3,noCloudPush:true};" + extra + "})()")
REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason.message||e.reason)).slice(0,200));}catch(_){window.__rej.push('rej');}});"

def pywait(pg, expr, timeout=25, every=0.1):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr)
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

def img_mean(path):
    im = Image.open(path).convert('RGB').resize((96, 72))
    return round(float(np.asarray(im).astype(float).mean()), 1)

def newpage(b, w, h, seed, mobile=False, label='pg'):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(45000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'[{label}] PAGEERR ' + str(e)[:240]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: errs.append(f'[{label}] CON ' + m.text[:200]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
    pg.add_init_script(REJ + seed)
    return ctx, pg, errs

def noerrs(pg, errs):
    return len(errs) == 0 and pg.evaluate("() => window.__rej.length") == 0

def rect_js(sel):
    return f"""() => {{ const e = document.querySelector({json.dumps(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return {{ x: +r.left.toFixed(1), y: +r.top.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), vis: cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0 }}; }}"""

def inter(a, b, tol=0.5):
    if not a or not b: return 0
    dx = min(a['r'], b['r']) - max(a['x'], b['x']); dy = min(a['b'], b['b']) - max(a['y'], b['y'])
    if dx <= tol or dy <= tol: return 0
    return round(dx * dy, 1)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

    # ======================================================== C) AVATAR shop + ownership + sync (1024×768)
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(owned_avatar=['av_kitsune_02'], avatar={'type': '3d', 'id': 'av_kitsune_03'}), False, 'AV-T')
    pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
    okb = pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30, 0.1)
    time.sleep(0.8)
    mig = pg.evaluate("""() => { const s = window.__bluff.state; const p = s.profile; const img = document.querySelector('#topAvatar img'); return { avatar: p.avatar, ownedAv: p.shop.owned.avatar.slice(), topSrc: img ? img.getAttribute('src') : '', avUrl: (window.__bluff && s.avatar) }; }""")
    ck('C1 migration: a profile already wearing a 3D avatar keeps it + the worn avatar is granted into shop.owned.avatar (header avatar renders the same image)',
       mig['avatar'] == {'type': '3d', 'id': 'av_kitsune_03'} and 'av_kitsune_03' in mig['ownedAv'] and 'av_kitsune_02' in mig['ownedAv'] and 'av_kitsune_03' in mig['topSrc'], mig)
    pg.evaluate("""async () => { window.__sync = { save: 0, push: 0 }; const st = await import('./js/core/storage.js?v=3.5.1'); const _sp = st.Storage.saveProfile.bind(st.Storage); st.Storage.saveProfile = function(...a){ window.__sync.save += 1; return _sp(...a); }; const _pu = st.CLOUD_SYNC.schedulePush.bind(st.CLOUD_SYNC); st.CLOUD_SYNC.schedulePush = function(...a){ window.__sync.push += 1; return _pu(...a); }; }""")
    sec = pg.evaluate("""() => { const s = document.querySelector('.shop-section[data-cat="avatar"]'); if (!s) return null; const cards = Array.from(s.querySelectorAll('.shop-card')); return { n: cards.length, count: (s.querySelector('.shop-sec-count') || {}).innerText || '', title: (s.querySelector('.shop-sec-title') || {}).innerText || '', ids: cards.map(c => c.getAttribute('data-card')), rar: cards.map(c => { const r = c.querySelector('.shop-rar'); return r ? r.innerText.trim() : ''; }), prices: cards.map(c => (c.querySelector('.shop-price') || {}).innerText || '').map(t => t.replace(/[^0-9]/g, '')) }; }""")
    ck('C2 shop AVATAR section: 13 cards · header AVATAR 아바타 스킨 · owned count 2/13 · rarity badges 4종 (일반/희귀/초희귀/신화) · prices 40,000 ~ 200,000',
       bool(sec) and sec['n'] == 13 and '2/13' in sec['count'] and 'AVATAR' in sec['title'] and set(sec['rar']) == {'일반', '희귀', '초희귀', '신화'} and '40000' in sec['prices'] and '200000' in sec['prices'] and all(i.startswith('avatar:av_') for i in sec['ids']), sec and {'n': sec['n'], 'count': sec['count'], 'rar': sec['rar'], 'prices': sec['prices']})
    # buy av_kitsune_04 (40,000)
    pg.evaluate("""() => { const s = document.querySelector('.shop-section[data-cat="avatar"]'); s.scrollIntoView({ block: 'center' }); }""")
    time.sleep(0.4)
    before = pg.evaluate("""async () => { const m = await import('./js/core/shop.js?v=3.5.1'); const s = window.__bluff.state; return { chips: s.chips, price: m.effectivePrice('avatar', 'av_kitsune_04') }; }""")
    pg.evaluate("""() => { const b = document.querySelector('[data-card="avatar:av_kitsune_04"] [data-act="buy"]'); if (b) b.click(); }""")
    time.sleep(0.9)
    after = pg.evaluate("""() => { const s = window.__bluff.state; const c = document.querySelector('[data-card="avatar:av_kitsune_04"]'); return { chips: s.chips, owned: s.profile.shop.owned.avatar.slice(), btn: (c.querySelector('[data-act]') || {}).innerText || '', eq: s.profile.avatar, sync: window.__sync, price: null }; }""")
    ck('C3 buy AVATAR av_kitsune_04 from the shop: chips −40,000 (today\'s deal price if any) · owned.avatar gains it · button flips to [장착하기] · Storage.saveProfile + CLOUD_SYNC.schedulePush fired',
       before['chips'] - after['chips'] == before['price'] and 40000 <= before['price'] <= 200000 and 'av_kitsune_04' in after['owned'] and '장착하기' in after['btn'] and after['sync']['save'] >= 1 and after['sync']['push'] >= 1, {'before': before, 'after': after})
    pg.evaluate("""() => { const b = document.querySelector('[data-card="avatar:av_kitsune_04"] [data-act="equip"]'); if (b) b.click(); }""")
    time.sleep(0.8)
    eqd = pg.evaluate("""() => { const s = window.__bluff.state; const c = document.querySelector('[data-card="avatar:av_kitsune_04"]'); const rb = document.querySelector('.shop-reset-btn[data-cat="avatar"]'); return { avatar: s.profile.avatar, equippedCard: c.classList.contains('equipped'), eqTag: (c.querySelector('.shop-eq-tag') || {}).innerText || '', reset: { dis: rb.disabled, txt: rb.innerText.trim() }, top: (document.querySelector('#topAvatar img') || {}).getAttribute ? document.querySelector('#topAvatar img').getAttribute('src') : '', sync: window.__sync }; }""")
    ck('C4 equip AVATAR → profile.avatar = { type:3d, id:av_kitsune_04 } · card EQUIPPED · header avatar shows it · [기본으로 되돌리기] enabled',
       eqd['avatar'] == {'type': '3d', 'id': 'av_kitsune_04'} and eqd['equippedCard'] and 'EQUIPPED' in eqd['eqTag'] and eqd['reset']['dis'] is False and '기본으로 되돌리기' in eqd['reset']['txt'] and 'av_kitsune_04' in eqd['top'], eqd)
    pg.evaluate("""() => { const rb = document.querySelector('.shop-reset-btn[data-cat="avatar"]'); if (rb) rb.click(); }""")
    time.sleep(0.8)
    rst = pg.evaluate("""() => { const s = window.__bluff.state; const rb = document.querySelector('.shop-reset-btn[data-cat="avatar"]'); const av = document.querySelector('#topAvatar'); return { avatar: s.profile.avatar, reset: { dis: rb.disabled, txt: rb.innerText.trim() }, hasImg: !!av.querySelector('img'), initial: (av.querySelector('.av-initial') || {}).innerText || '', sync: window.__sync }; }""")
    ck('C5 [기본으로 되돌리기] (AVATAR) → profile.avatar = null (기본 닉네임 첫 글자) · button disabled [기본 장착 중] · header shows the initial again · synced',
       rst['avatar'] is None and rst['reset']['dis'] is True and '기본 장착 중' in rst['reset']['txt'] and rst['hasImg'] is False and rst['sync']['save'] >= 3 and rst['sync']['push'] >= 3, rst)
    gate = pg.evaluate("""() => { const s = window.__bluff.state; const r1 = s.setAvatar({ type: '3d', id: 'av_mech_droid' }); const r2 = s.equipItem('avatar', 'av_mech_droid'); const r3 = s.setAvatar({ type: '3d', id: 'av_kitsune_04' }); return { r1, r2, r3, avatar: s.profile.avatar }; }""")
    ck('C6 ownership gate: setAvatar/equipItem refuse an unowned 3D avatar (av_mech_droid) and an owned one (av_kitsune_04) equips',
       gate['r1'] is None and gate['r2'] is False and gate['r3'] == {'type': '3d', 'id': 'av_kitsune_04'} and gate['avatar'] == {'type': '3d', 'id': 'av_kitsune_04'}, gate)
    up = pg.evaluate("""() => { const s = window.__bluff.state; const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII='; const r = s.setAvatar({ type: 'upload', img: px }); const rr = s.resetCategoryDefault('avatar'); const keep = s.profile.avatar; s.setAvatar(null); const skull = s.setAvatar({ type: 'skull', id: 'skull_03' }); const rr2 = s.resetCategoryDefault('avatar'); const keep2 = s.profile.avatar; s.setAvatar({ type: '3d', id: 'av_kitsune_04' }); return { up: r, rr, keep, skull, rr2, keep2 }; }""")
    ck('C7 [기본으로 되돌리기] never wipes an uploaded or skull profile photo — it only clears a 3D avatar',
       up['up'] == {'type': 'upload'} and up['rr'] is False and up['keep'] == {'type': 'upload'} and up['skull'] == {'type': 'skull', 'id': 'skull_03'} and up['rr2'] is False and up['keep2'] == {'type': 'skull', 'id': 'skull_03'}, up)
    poor = pg.evaluate("""async () => { const s = window.__bluff.state; const bk = s.profile.chips; s.profile.chips = 100; s.save(); s.emit(); await new Promise(r => setTimeout(r, 120)); const c = document.querySelector('[data-card="avatar:av_mech_droid"] [data-act="buy"]'); const out = { dis: c ? c.disabled : null, txt: c ? c.innerText.trim() : '' }; s.profile.chips = bk; s.save(); s.emit(); return out; }""")
    ck('C8 insufficient chips: unowned AVATAR buy button disabled [칩 부족]', poor['dis'] is True and '칩 부족' in poor['txt'], poor)
    # reload persistence
    pg.reload(wait_until='domcontentloaded')
    pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30, 0.1)
    time.sleep(0.6)
    pers = pg.evaluate("""() => { const s = window.__bluff.state; return { owned: s.profile.shop.owned.avatar.slice().sort(), avatar: s.profile.avatar }; }""")
    ck('C9 after reload: bought avatar stays owned · avatar state persisted (Storage round-trip)', pers['owned'] == ['av_kitsune_02', 'av_kitsune_03', 'av_kitsune_04'] and pers['avatar'] == {'type': '3d', 'id': 'av_kitsune_04'}, pers)
    # daily deals pool includes avatars on some day · voucher pool includes avatar (runtime)
    dd = pg.evaluate("""async () => { const m = await import('./js/core/shop.js?v=3.5.1'); const found = []; let n = 0; for (let d = 0; d < 400 && found.length < 3; d++) { const dt = new Date(Date.UTC(2026, 11, 25 + d)); const k = dt.toISOString().slice(0, 10); const ds = m.getDailyDeals(k); n++; for (const x of ds) if (x.cat === 'avatar') found.push({ day: k, id: x.id, pct: x.percent, price: x.price }); } return { found, n }; }""")
    ck('C10 오늘의 특가 pool includes AVATAR items (deterministic daily rotation finds avatar deals with real discounts)', len(dd['found']) >= 1 and all(0 < d['price'] < 200000 and d['id'].startswith('av_') and 20 <= d['pct'] <= 35 for d in dd['found']), dd)
    ck('C11 avatar shop flow: no errors', noerrs(pg, errs), (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # ---- screenshot: shop AVATAR section (mixed owned/equipped/locked)
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(owned_avatar=['av_kitsune_02', 'av_kitsune_03', 'av_venetian_mask'], avatar={'type': '3d', 'id': 'av_venetian_mask'}), False, 'AV-SHOT')
    pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
    pywait(pg, "() => !!document.querySelector('.shop-section[data-cat=\"avatar\"]')", 30, 0.1)
    time.sleep(0.8)
    pg.evaluate("""() => { const s = document.querySelector('.shop-section[data-cat="avatar"]'); window.scrollTo(0, Math.max(0, s.getBoundingClientRect().top + window.scrollY - 74)); }""")
    time.sleep(0.9)
    shot(pg, 'v351_shop_avatars_1024.png')
    ck('C12 screenshot v351_shop_avatars_1024.png (AVATAR section · 13 cards · EQUIPPED + prices + rarity badges)',
       os.path.getsize(f'{OUT}/v351_shop_avatars_1024.png') > 40000 and noerrs(pg, errs), {'size': os.path.getsize(f'{OUT}/v351_shop_avatars_1024.png'), 'errs': (errs + pg.evaluate("() => window.__rej"))[:3]})
    # CARD SKIN section screenshot (same page)
    pg.evaluate("""() => { const s = document.querySelector('.shop-section[data-cat="cardskin"]'); window.scrollTo(0, Math.max(0, s.getBoundingClientRect().top + window.scrollY - 74)); }""")
    time.sleep(1.0)
    shot(pg, 'v351_shop_cardskin_hd_1024.png')
    cs_ok = pg.evaluate("""() => Array.from(document.querySelectorAll('.shop-section[data-cat="cardskin"] img.shop-thumb')).map(i => ({ src: i.getAttribute('src'), w: i.naturalWidth, h: i.naturalHeight }))""")
    ck('C13 screenshot v351_shop_cardskin_hd_1024.png (4 rebuilt CARD SKIN thumbnails loaded 768×432)',
       os.path.getsize(f'{OUT}/v351_shop_cardskin_hd_1024.png') > 40000 and len(cs_ok) == 4 and all(x['w'] == 768 and x['h'] == 432 for x in cs_ok), cs_ok)
    pg.close(); ctx.close()

    # ======================================================== D) profile picker locks (desktop + phone)
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(owned_avatar=['av_kitsune_02'], avatar=None), False, 'PROF-T')
    pg.goto(BASE + '?net=local#/profile', wait_until='domcontentloaded')
    okp = pywait(pg, "() => !!document.querySelector('#profAv3dGrid .prof-av-opt')", 30, 0.1)
    time.sleep(0.6)
    pk = pg.evaluate("""() => { const g = document.querySelector('#profAv3dGrid'); const btns = Array.from(g.querySelectorAll('.prof-av-opt')); const locked = btns.filter(b => b.getAttribute('data-locked') === '1'); return { n: btns.length, locked: locked.length, lockTxt: locked.map(b => (b.querySelector('.prof-av-lock') || {}).innerText || '').filter((v, i, a) => a.indexOf(v) === i), lockPrice: locked.map(b => b.getAttribute('data-price')).filter(Boolean).map(Number).sort((a, b) => a - b), shopBtn: !!document.querySelector('#profAvShopBtn'), active: btns.filter(b => b.classList.contains('active')).length }; }""")
    ck('D1 profile photo picker: 13 3D avatars · 12 locked (lock + price 40,000~200,000) · 1 owned selectable · [상점에서 해금] button present',
       okp and pk['n'] == 13 and pk['locked'] == 12 and any('40,000' in t for t in pk['lockTxt']) and pk['lockPrice'][0] == 40000 and pk['lockPrice'][-1] == 200000 and pk['shopBtn'] and pk['active'] == 0, pk)
    pg.evaluate("""() => { const b = document.querySelector('#profAv3dGrid [data-av-id="av_mech_droid"]'); b.click(); }""")
    time.sleep(0.3)
    lk = pg.evaluate("""() => { const n = document.querySelector('#profAvLockNote'); const pv = document.querySelector('#profAvPreview'); return { hidden: n.hidden, txt: n.innerText.replace(/\\s+/g, ' ').trim(), previewImg: !!pv.querySelector('img'), go: !!document.querySelector('#profAvLockGo'), active: document.querySelectorAll('#profAv3dGrid .prof-av-opt.active').length }; }""")
    ck('D2 clicking a locked avatar keeps the current photo · shows lock note with name + 200,000 CHIPS + [상점에서 보기] button',
       lk['hidden'] is False and '잠김' in lk['txt'] and '200,000' in lk['txt'] and lk['go'] and lk['previewImg'] is False and lk['active'] == 0, lk)
    pg.evaluate("""() => { document.querySelector('#profAv3dGrid [data-av-id="av_kitsune_02"]').click(); }""")
    time.sleep(0.3)
    own = pg.evaluate("""() => ({ active: document.querySelectorAll('#profAv3dGrid .prof-av-opt.active').length, src: (document.querySelector('#profAvPreview img') || {}).getAttribute ? document.querySelector('#profAvPreview img').getAttribute('src') : '', noteHidden: document.querySelector('#profAvLockNote').hidden })""")
    ck('D3 clicking an OWNED avatar selects it and updates the preview (lock note hides)', own['active'] == 1 and 'av_kitsune_02' in own['src'] and own['noteHidden'] is True, own)
    pg.evaluate("""() => { const b = document.querySelector('#profAv3dGrid [data-av-id="av_mech_droid"]'); b.click(); }""")
    time.sleep(0.2)
    pg.evaluate("""() => { const g = document.querySelector('#profAvLockGo'); if (g) g.click(); }""")
    time.sleep(1.2)
    nav = pg.evaluate("""() => ({ hash: location.hash, shop: !!document.querySelector('.shop'), sec: !!document.querySelector('.shop-section[data-cat="avatar"]'), focus: !!document.querySelector('.shop-section[data-cat="avatar"].sec-focus'), modal: !!document.querySelector('.modal-back') })""")
    ck('D4 [상점에서 보기] closes the profile modal and lands on #/shop?cat=avatar with the AVATAR section focused',
       nav['hash'] == '#/shop?cat=avatar' and nav['shop'] and nav['sec'] and nav['focus'] and nav['modal'] is False, nav)
    ck('D5 profile picker flow: no errors', noerrs(pg, errs), (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # phone profile modal: new lock overlay doesn't overflow
    ctx, pg, errs = newpage(b, 390, 844, seed_js(owned_avatar=['av_kitsune_02'], avatar=None), True, 'PROF-P')
    pg.goto(BASE + '?net=local#/profile', wait_until='domcontentloaded')
    pywait(pg, "() => !!document.querySelector('#profAv3dGrid .prof-av-opt')", 30, 0.1)
    time.sleep(0.6)
    pg.evaluate("""() => { const b = document.querySelector('#profAv3dGrid [data-av-id="av_futuristic_helmet"]'); b.click(); }""")
    time.sleep(0.4)
    ph = pg.evaluate("""() => { const modal = document.querySelector('.modal-profile'); const note = document.querySelector('#profAvLockNote'); const r = modal.getBoundingClientRect(); const nr = note.getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, vw: window.innerWidth, noteIn: nr.left >= r.left - 1 && nr.right <= r.right + 1, txt: note.innerText.slice(0, 60) }; }""")
    ck('D6 phone 390×844 profile modal: lock note fits inside the modal (no horizontal overflow)', ph['sw'] <= ph['vw'] + 1 and ph['noteIn'] and '200,000' in ph['txt'], ph)
    pg.close(); ctx.close()

    # ======================================================== E) phone 390×844 solo HUD (normal difficulty)
    ctx, pg, errs = newpage(b, 390, 844, seed_js(is_admin=True, admin_unlocked=True, speed=1), True, 'PHONE-E')
    pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    ready = pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const d = window.__bluff.getView().debug ? window.__bluff.getView().debug() : null; return (s && s.ready && d && d.phase === 'player') ? true : null; }", 100, 0.15)
    time.sleep(0.8)
    # make sure the normal-difficulty player holds a magnifier so the plain hint shows
    pg.evaluate("() => { const v = window.__bluff.getView(); v.qaItems({ magnifier: 1, drink: 1, cuffs: 1, saw: 1, medkit: 1, invert: 1, phone: 1, steal: 1 }); v.qaState({ peeked: null, diff: 'normal' }); window.__BS_SCENES__.at(-1).showCrateHint && null; }")
    time.sleep(0.3)
    adm = pg.evaluate("""() => { const btn = document.querySelector('#acctBtn'); const chip = btn.querySelector('.admin-chip'); if (!btn || !chip) return { missing: true }; const r = btn.getBoundingClientRect(); const c = chip.getBoundingClientRect(); const cs = getComputedStyle(btn); return { btn: { x: +r.left.toFixed(1), y: +r.top.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1) }, chip: { x: +c.left.toFixed(1), y: +c.top.toFixed(1), r: +c.right.toFixed(1), b: +c.bottom.toFixed(1), w: +c.width.toFixed(1), h: +c.height.toFixed(1) }, inside: c.left >= r.left - 0.5 && c.right <= r.right + 0.5 && c.top >= r.top - 0.5 && c.bottom <= r.bottom + 0.5, overflow: cs.overflow, sw: document.documentElement.scrollWidth, vw: window.innerWidth }; }""")
    ck('E1 phone: ADMIN badge sits INSIDE the 44px round account button (gold corner dot · no overflow outside the border) · topbar no h-scroll',
       adm and not adm.get('missing') and adm['inside'] and adm['sw'] <= adm['vw'] + 1, adm)
    rd = pg.evaluate("""() => { const el = document.querySelector('.bs3d .bs-roundtxt'); if (!el) return null; const rng = document.createRange(); rng.selectNodeContents(el); const rc = Array.from(rng.getClientRects()); const rb = document.querySelector('.bs3d .bs-roundbar').getBoundingClientRect(); return { txt: el.innerText.trim(), lines: rc.length, h: +el.getBoundingClientRect().height.toFixed(1), rbW: +rb.width.toFixed(1), vw: window.innerWidth }; }""")
    ck('E2 phone: "ROUND 1/3 · 보통 ×1" stays on ONE line (×1 no longer drops to a second row)',
       bool(rd) and rd['lines'] == 1 and 'ROUND 1/3 · 보통 ×1' in rd['txt'], rd)
    nx = pg.evaluate("""() => { const el = document.querySelector('.bs3d-chamber .bs-next-txt'); const box = document.querySelector('.bs3d-chamber .bs-next'); const r = box ? box.getBoundingClientRect() : null; return { txt: el ? el.innerText.replace(/\\s+/g, ' ').trim() : '', w: r ? +r.width.toFixed(1) : 0 }; }""")
    ck('E3 phone normal difficulty (counts visible): next chamber is NOT "? · 미확인" — shows a plain hint [🔍 미확인 · 돋보기로 확인] with the magnifier held',
       '미확인 · 돋보기로 확인' in nx['txt'] and '? · 미확인' not in nx['txt'], nx)
    # masked state (hardcore) keeps "? · 미확인"
    pg.evaluate("() => { const v = window.__bluff.getView(); v.qaState({ diff: 'hardcore' }); }")
    time.sleep(0.3)
    nxh = pg.evaluate("() => (document.querySelector('.bs3d-chamber .bs-next-txt') || {}).innerText || ''")
    pg.evaluate("() => { const v = window.__bluff.getView(); v.qaState({ diff: 'normal', peeked: 'L' }); }")
    time.sleep(0.3)
    nxl = pg.evaluate("() => (document.querySelector('.bs3d-chamber .bs-next-txt') || {}).innerText || ''")
    pg.evaluate("() => { const v = window.__bluff.getView(); v.qaState({ peeked: null }); }")
    ck('E4 masked (hardcore) → "? · 미확인" · peeked LIVE → "LIVE · 실탄!" (chamber badge states all meaningful)', '? · 미확인' in nxh and 'LIVE · 실탄!' in nxl, {'hc': nxh, 'live': nxl})
    time.sleep(0.7)
    # geometry: no overlap between left meta column (round/pot/chamber) and dealer card
    rb = pg.evaluate(rect_js('.bs3d .bs-roundbar')); ch = pg.evaluate(rect_js('.bs3d-chamber')); dl = pg.evaluate(rect_js('.bs3d-dealer'))
    ck('E5 phone normal: left ROUND/POT + chamber boxes and the DEALER card never intersect',
       inter(rb, dl) == 0 and inter(ch, dl) == 0, {'round': rb, 'chamber': ch, 'dealer': dl, 'ovRL': inter(rb, dl), 'ovCL': inter(ch, dl)})
    shot(pg, 'v351_phone_solo_390x844.png')
    ck('E6 screenshot v351_phone_solo_390x844.png captured', os.path.getsize(f'{OUT}/v351_phone_solo_390x844.png') > 20000, os.path.getsize(f'{OUT}/v351_phone_solo_390x844.png'))
    ck('E7 phone normal HUD: no errors', noerrs(pg, errs), (errs + pg.evaluate("() => window.__rej"))[:3])

    # ======================================================== F) phone dealer THINKING + long taunt → toast layer
    pg.evaluate("() => { const v = window.__bluff.getView(); v.qaState({ phase: 'dealer', turn: 'dealer', dealerThink: true, taunt: '한 번 더 기회를 줬어야지. 다음 탄은 네 몫이다.', peeked: null, diff: 'normal' }); }")
    time.sleep(0.8)
    tf = pg.evaluate("""() => { const toast = document.querySelector('#bsDealerToast'); const t = toast ? toast.querySelector('.bs-taunt') : null; const th = toast ? toast.querySelector('.bs-think') : null; const inT = document.querySelector('.bs3d-dealer .bs-taunt'); const inK = document.querySelector('.bs3d-dealer .bs-think'); const cs = t ? getComputedStyle(t) : null; return { toast: !!toast, vis: toast ? getComputedStyle(toast).display : '', taunt: t ? t.innerText : '', think: th ? th.innerText.replace(/\\s+/g, '') : '', inCardHidden: (!inT || getComputedStyle(inT).display === 'none') && (!inK || getComputedStyle(inK).display === 'none'), nowrap: cs ? cs.whiteSpace : '', h: t ? +t.getBoundingClientRect().height.toFixed(1) : 0, th: toast ? +toast.getBoundingClientRect().height.toFixed(1) : 0 }; }""")
    ck('F1 phone dealer THINKING + taunt: in-card bubble hidden → shown in the separate 1-line toast layer (taunt text + THINKING… · nowrap · single row ≤ 30px)',
       tf['toast'] and tf['vis'] != 'none' and '한 번 더 기회를 줬어야지' in tf['taunt'] and 'THINKING' in tf['think'] and tf['inCardHidden'] and tf['nowrap'] == 'nowrap' and tf['h'] <= 22 and tf['th'] <= 40, tf)
    pg.screenshot(path=f'{OUT}/v351_phone_dealer_thinking_390x844.png', timeout=60000)
    gt = pg.evaluate("""() => { const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, vis: cs.display !== 'none' }; }; return { toast: q('#bsDealerToast'), round: q('.bs3d .bs-roundbar'), pot: q('.bs3d .bs-potbox'), chamber: q('.bs3d-chamber'), dealer: q('.bs3d-dealer'), player: q('.bs3d-player'), bottom: q('.bs3d-bottom'), meta: q('.bs3d-meta'), vw: window.innerWidth, vh: window.innerHeight }; }""")
    def ov(a, bb):
        if not a or not bb: return 0
        dx = min(a['r'], bb['r']) - max(a['x'], bb['x']); dy = min(a['b'], bb['b']) - max(a['y'], bb['y'])
        return round(dx * dy, 1) if dx > 0.5 and dy > 0.5 else 0
    o = {'toast×roundbar': ov(gt['toast'], gt['round']), 'toast×pot': ov(gt['toast'], gt['pot']), 'toast×chamber': ov(gt['toast'], gt['chamber']), 'toast×dealer': ov(gt['toast'], gt['dealer']), 'toast×player': ov(gt['toast'], gt['player']), 'toast×bottom': ov(gt['toast'], gt['bottom']), 'dealer×roundbar': ov(gt['dealer'], gt['round']), 'dealer×chamber': ov(gt['dealer'], gt['chamber']), 'dealer×meta': ov(gt['dealer'], gt['meta'])}
    ck('F2 overlap 0px: toast vs ROUND/POT/chamber/DEALER card/YOU card/item rail · DEALER card vs ROUND/chamber/meta box (fixed width)',
       all(v == 0 for v in o.values()) and gt['dealer']['w'] <= 390 * 0.46 + 2 and gt['toast']['x'] >= -1 and gt['toast']['r'] <= gt['vw'] + 1, {'ov': o, 'dealerW': round(gt['dealer']['w'], 1), 'toast': gt['toast']})
    ck('F3 screenshot v351_phone_dealer_thinking_390x844.png captured', os.path.getsize(f'{OUT}/v351_phone_dealer_thinking_390x844.png') > 20000, os.path.getsize(f'{OUT}/v351_phone_dealer_thinking_390x844.png'))
    ck('F4 dealer turn phone: no errors', noerrs(pg, errs), (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # landscape phone quick check (844×390)
    ctx, pg, errs = newpage(b, 844, 390, seed_js(speed=1), True, 'PHONE-L')
    pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    okL = pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const d = window.__bluff.getView().debug ? window.__bluff.getView().debug() : null; return (s && s.ready && d && d.phase === 'player') ? true : null; }", 100, 0.15)
    time.sleep(0.5)
    pg.evaluate("() => { window.__bluff.getView().qaState({ phase: 'dealer', turn: 'dealer', dealerThink: true, taunt: '한 번 더 기회를 줬어야지. 다음 탄은 네 몫이다.' }); }")
    time.sleep(0.5)
    lsc = pg.evaluate("""() => { const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom }; }; const t = q('#bsDealerToast'); const b = document.querySelector('#bsDealerToast'); return { t, vis: b ? getComputedStyle(b).display : '', round: q('.bs3d .bs-roundbar'), chamber: q('.bs3d-chamber'), dealer: q('.bs3d-dealer'), bottom: q('.bs3d-bottom'), meta: q('.bs3d-meta') }; }""")
    def ovj(a, bb):
        if not a or not bb: return 0
        dx = min(a['r'], bb['r']) - max(a['x'], bb['x']); dy = min(a['b'], bb['b']) - max(a['y'], bb['y'])
        return round(dx * dy, 1) if dx > 0.5 and dy > 0.5 else 0
    lo = {'t×round': ovj(lsc['t'], lsc['round']), 't×chamber': ovj(lsc['t'], lsc['chamber']), 't×dealer': ovj(lsc['t'], lsc['dealer']), 't×bottom': ovj(lsc['t'], lsc['bottom']), 'dealer×meta': ovj(lsc['dealer'], lsc['meta'])}
    ck('F5 landscape phone 844×390: toast visible and 0px overlap with ROUND/chamber/DEALER card/item rail · DEALER card clear of meta box',
       okL and lsc['vis'] != 'none' and all(v == 0 for v in lo.values()), {'ok': okL, 'ov': lo, 'vis': lsc['vis']})
    pg.close(); ctx.close()

    # ======================================================== G) CARD SKIN in-game CardStage (Hi-Low)
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(owned_extra={'cardskin': ['classic', 'vintage', 'anime', 'cyberpunk']}, cardskin='classic'), False, 'CARD-T')
    pg.goto(BASE + '?net=local#/hilo', wait_until='domcontentloaded')
    okh = pywait(pg, "() => !!window.__CARDSTAGE__ && window.__CARDSTAGE__.ready", 60, 0.15)
    GRAB = """async (theme) => {
      const deadline = performance.now() + 20000;
      while (performance.now() < deadline) {
        const s = window.__CARDSTAGE__; const cur = s && s._slotTex && s._slotTex[0];
        const t = s && s.slotTexInfo ? s.slotTexInfo() : null;
        const sl = t ? t.slots.find(x => x.slot === 0 && x.card && x.texW === 512) : null;
        if (cur && cur.tex && cur.tex.image && sl) {
          const cv = cur.tex.image; const g = cv.getContext('2d');
          const file = sl.card.split('_of_').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join('_of_') + '.webp';
          const dir = ({ classic: 'classic', vintage: 'fantasy', anime: 'anime', cyberpunk: 'cyberpunk' })[theme] || theme;
          const url = 'assets/cards/hd/' + dir + '/' + file + '?v=3.5.1';
          const img = new Image();
          await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('load ' + url)); img.src = url; });
          const c2 = document.createElement('canvas'); c2.width = 512; c2.height = 716; const g2 = c2.getContext('2d'); g2.drawImage(img, 0, 0, 512, 716);
          const a = g.getImageData(0, 0, 512, 716).data; const b = g2.getImageData(0, 0, 512, 716).data;
          let diff = 0, n = 0, ink = 0, tot = 0;
          for (let i = 0; i < a.length; i += 4 * 53) { diff += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); n += 3; const l = (a[i] + a[i + 1] + a[i + 2]) / 3; tot += 1; if (l < 110) ink += 1; }
          return { card: sl.card, w: sl.texW, h: sl.texH, mad: +(diff / n).toFixed(2), url, nw: img.naturalWidth, nh: img.naturalHeight, inkFrac: +(ink / tot).toFixed(3), samples: tot };
        }
        await new Promise(r => setTimeout(r, 150));
      }
      return null;
    }"""
    res = {}
    for theme in ['classic', 'vintage', 'anime', 'cyberpunk']:
        pg.evaluate("(th) => { const s = window.__bluff.state; s.equipItem('cardskin', th); }", theme)
        if res:
            pg.evaluate("() => { window.__CARDSTAGE__ = null; window.__bluff.rerender(); }")
            pywait(pg, "() => !!window.__CARDSTAGE__ && window.__CARDSTAGE__.ready", 45, 0.15)
        pg.evaluate("""() => { const b = document.querySelector('[data-act="hilo-start"]') || document.querySelector('[data-act="start"]'); if (b) b.click(); }""")
        res[theme] = pg.evaluate(GRAB, theme)
    okG = all(res[t] and res[t]['w'] == 512 and res[t]['h'] == 716 and res[t]['mad'] <= 6 and res[t]['nw'] == 512 and res[t]['nh'] == 716 for t in res)
    ck('G1 Hi-Low CardStage: the live card face texture of all 4 CARD SKIN themes is the shipped 512×716 HD webp (mean abs pixel diff ≤ 6 · 512×716)',
       okG, {k: ({'card': v['card'], 'mad': v['mad'], 'url': v['url']} if v else None) for k, v in res.items()})
    ck('G2 in-game Hi-Low card texture: 512×716 canvas · real ink drawing present for every theme', all(res[t] and res[t]['samples'] >= 500 and res[t]['inkFrac'] > 0.02 for t in res), {k: (v and {'inkFrac': v['inkFrac'], 'samples': v['samples']}) for k, v in res.items()})
    ck('G3 Hi-Low card flow: no errors', noerrs(pg, errs), (errs + pg.evaluate("() => window.__rej"))[:3])
    time.sleep(0.6)
    shot(pg, 'v351_hilo_cardscreen_1024.png')
    pg.close(); ctx.close()

    # ======================================================== H) v3.5 residuals
    # H1 — jackpot skull closeup (v3.5 saved a black frame) → wait for real SW frames & re-shoot until bright
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(), False, 'JP')
    pg.goto(BASE + '?net=local#/jackpot', wait_until='domcontentloaded')
    okJP = pywait(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return d.screen === 'jackpot' && d.scene3d && d.scene3d.ready; }", 70, 0.2)
    time.sleep(1.0)
    pg.evaluate("""() => { for (const sel of ['#jpResult', '.jp-top', '.jp-bonus', '.jp-bottom', '.gbar', '#topbar']) document.querySelectorAll(sel).forEach(e => { e.style.display = 'none'; }); }""")
    pg.evaluate("""() => { const s = window.__JP_SCENE__; if (!s) return false; const ang = (k) => (2 * Math.PI * (k + 0.5)) / 6; s.reels.forEach((r, i) => { r.spin = null; r.settle = null; r.group.rotation.x = ang(i); }); s.winFlash = 0; s.bulbFlash = 0; s.shakeT = 0; s.camY = 1.488; s.camDist = 1.42; s.camera.position.set(0, s.camY, s.camDist); s.camera.lookAt(-0.112, 1.488, 0.56); s.camera.updateProjectionMatrix(); return true; }""")
    f0 = pg.evaluate("() => window.__BS_SCENES__ ? 0 : (window.__JP_SCENE__ ? window.__JP_SCENE__.frames || 0 : 0)")
    time.sleep(1.6)
    best = 0; tries = 0; pth = ''
    while tries < 6:
        tries += 1
        time.sleep(0.9)
        pth = shot(pg, 'v351_jackpot_skull_closeup.png')
        best = img_mean(pth)
        if best >= 28: break
    lumH1 = img_mean(pth)
    ck('H1 v351_jackpot_skull_closeup.png recaptured properly bright (v3.5 saved an all-black frame) — 7 · diamond · skull reel closeup',
       okJP and os.path.getsize(pth) > 40000 and lumH1 >= 28, {'mean': lumH1, 'tries': tries, 'size': os.path.getsize(pth)})
    ck('H2 jackpot view: no errors', noerrs(pg, errs), (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # H3 — warehouse + fluorescent supply crate view (was dark: warehouse roof truss blocked the elevated crate camera)
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(room='warehouse', mood='fluorescent', auto=False, speed=1.5), False, 'WH')
    pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && s.ready); }", 90, 0.15)
    rst = pywait(pg, "() => { const s = window.__BS_SCENES__.at(-1); const q = s.qaInfo(); return (q.room.active === 'warehouse' && q.mood === 'fluorescent') ? { room: q.room, mood: q.mood } : null; }", 60, 0.15)
    # QA hook: jump straight into the crate-phase state (drawActive → crateActive → camera branch runs)
    pg.evaluate("() => { const v = window.__bluff.getView(); v.qaCrate(); if (v.qaShowCrateHint) v.qaShowCrateHint(); }")
    wt = pywait(pg, "() => { const s = window.__BS_SCENES__.at(-1); const c = s.qaInfo().crate; return (c && c.phase === 'waiting' && c.L.lidAngle >= 1.88 && c.R.lidE == 0) ? true : null; }", 40, 0.05)
    f0 = pg.evaluate("() => window.__BS_SCENES__.at(-1).renderer.info.render.frame")
    pywait(pg, "() => window.__BS_SCENES__.at(-1).renderer.info.render.frame > " + str(f0 + 2), 20, 0.1)
    time.sleep(1.0)
    camWH = pg.evaluate("() => { const s = window.__BS_SCENES__.at(-1); const q = s.qaInfo(); return { crate: q.crate.phase, crateActive: !!(s.state && s.state.crateActive), room: q.room.active, mood: q.mood, cam: [s.camBase.x, s.camBase.y, s.camBase.z].map(v => +v.toFixed(2)), fov: +s.camera.fov.toFixed(1) }; }")
    shot(pg, 'v351_warehouse_fluorescent_crate_waiting_1024.png')
    lw = img_mean(f'{OUT}/v351_warehouse_fluorescent_crate_waiting_1024.png')
    ck('H3 warehouse + fluorescent supply crate view is bright now (crateActive · room-aware seated camera camBase y 0.92 z 2.62 · warehouse + fluorescent active · mean lum ≥ 24)',
       bool(rst) and bool(wt) and camWH['crateActive'] and camWH['room'] == 'warehouse' and camWH['mood'] == 'fluorescent' and abs(camWH['cam'][1] - 0.92) <= 0.05 and abs(camWH['cam'][2] - 2.62) <= 0.05 and lw >= 24,
       {'state': camWH, 'waiting': wt, 'mean': lw})
    ck('H4 warehouse crate view: no errors', noerrs(pg, errs), (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # H5 — basement/tungsten keeps its elevated v3.5 crate overview camera (room override only touches warehouse)
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(room='basement', mood='tungsten', auto=False, speed=1.5), False, 'BS')
    pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && s.ready); }", 90, 0.15)
    pg.evaluate("() => { const v = window.__bluff.getView(); v.qaCrate(); }")
    pywait(pg, "() => { const s = window.__BS_SCENES__.at(-1); const c = s.qaInfo().crate; return (c && c.phase === 'waiting' && c.L.lidAngle >= 1.88) ? true : null; }", 40, 0.05)
    f0 = pg.evaluate("() => window.__BS_SCENES__.at(-1).renderer.info.render.frame")
    pywait(pg, "() => window.__BS_SCENES__.at(-1).renderer.info.render.frame > " + str(f0 + 2), 20, 0.1)
    camBS = pg.evaluate("() => { const s = window.__BS_SCENES__.at(-1); return { active: !!(s.state && s.state.crateActive), base: [s.camBase.x, s.camBase.y, s.camBase.z].map(v => +v.toFixed(2)) }; }")
    ck('H5 basement + tungsten keeps the elevated v3.5 crate overview camera (camBase y 2.35 z 2.85 · crateActive branch intact)',
       camBS['active'] and abs(camBS['base'][1] - 2.35) <= 0.05 and abs(camBS['base'][2] - 2.85) <= 0.05, camBS)
    pg.close(); ctx.close()

    b.close()

print(f"\n==== v3.5.1 QA: {R['pass']} PASS / {R['fail']} FAIL ====", flush=True)
json.dump(R, open(f'{ROOT}/tests/results/v351_qa.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
sys.exit(1 if R['fail'] else 0)
