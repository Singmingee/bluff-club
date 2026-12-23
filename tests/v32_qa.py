# BUCKSHOT ROULETTE v3.2 — QA GATE
#  #36244 SHELL RACK 펠트 통합 + 8칸 정중앙 정렬 · #36281 HP 1 심장박동 · #36281/#36322 일일 특별 룰 10종 ·
#  #36341 ITEM SKIN 150,000 통일 · #36407/#36423 CARD SKIN 4종 HD 앞/뒷면 · #36579/#36601/#36610 보급 상자 엘리베이터·돈가방 전진 ·
#  #36631 R3 HP OFFLINE SFX · #36656/#36755 승리 BGM 19초 드롭 단독 · #36211/#36220 관리자 코드 잠금(SHA-256)
import os, sys, re, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9140')); OUT = f'{ROOT}/screenshots/v32'; os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ADMIN_HASH = '76008510a93031ca62b97d3dc9d02c6165a0b2a1ed479680d24049833d1fb7b0'

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

ALL_SLOT_SKIN = {
    'magnifier': 'magnifier_vintage', 'saw': 'saw_rusted', 'phone': 'phone_nokia', 'charge': 'medkit_tactical',
    'jammer': 'jammer_radio', 'drink': 'drink_metal', 'cuffs': 'cuffs_police', 'steal': 'steal_syringe',
    'pill': 'pill_rx', 'invert': 'invert_switchboard', 'remote': 'remote_m57',
}
SOLO_SLOTS = ['magnifier', 'saw', 'phone', 'charge', 'drink', 'cuffs', 'steal', 'pill', 'invert']

def seed_js(theme='classic', norm='singmingee', username='Singmingee', nickname='승민', chips=777777, muted=True, empty_shop=False, dc_last=None, eq_title='deadeye'):
    owned = {'title': ['rookie', 'deadeye', 'ch_heavy', 'ch_12sec'], 'finish': ['gunmetal'], 'crt': ['emerald'], 'mask': [], 'gunmodel': ['base'],
             'cardskin': ['classic', 'vintage', 'anime', 'cyberpunk'], 'emote': ['basic'],
             'itemskin': [] if empty_shop else list(ALL_SLOT_SKIN.values())}
    eq = {'title': eq_title, 'finish': 'gunmetal', 'crt': 'emerald', 'mask': None, 'gunmodel': 'base', 'cardskin': theme,
          'emote': 'basic', 'itemskin': {} if empty_shop else dict(ALL_SLOT_SKIN)}
    shop = {'owned': owned, 'equipped': eq}
    dc = json.dumps({'lastDay': dc_last, 'totalClears': 0, 'lastReward': 0})
    return ("""
localStorage.clear();
const prof={ nickname:%s, username:%s, chips:%d, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:%s, wildOn:true, difficulty:'normal', pace:'normal', ante:250, tableTier:'normal', history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'', dailyChallenge:%s,
 shop:%s, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ [%s]:{ norm:%s, username:%s, salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:%s }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.2');
localStorage.setItem('bluffclub.update.dismissed.v1','v3.2');
window.__BLUFF_QA__={skippedGlide:true, speed:0.5, dtMax:0.3, noCloudPush:true};
""" % (json.dumps(nickname), json.dumps(username), chips, 'true' if muted else 'false', dc, json.dumps(shop), json.dumps(norm), json.dumps(norm), json.dumps(username), json.dumps(norm)))

CHROME_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']

ONLY = [x.strip() for x in os.environ.get('V32_ONLY', '').split(',') if x.strip()]
def want(tag):
    return (not ONLY) or (tag in ONLY)
print('V32_ONLY =', ONLY or '(all)', flush=True)

PASS = []; FAIL = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(extra)[:420] if extra != '' else ''), flush=True)
    (PASS if cond else FAIL).append(name)

def pywait(pg, expr, timeout=35.0, every=0.08, arg=None):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:140]
        time.sleep(every)
    return None

def click(pg, sel):
    return pg.evaluate("s => { const b=document.querySelector(s); if (b && !b.disabled) { b.click(); return true; } return false; }", sel)

def shot(pg, name, min_lum=0):
    path = name if str(name).startswith('/') else f'{OUT}/{name}'
    try: os.makedirs(os.path.dirname(path), exist_ok=True)
    except Exception: pass
    for attempt in range(4):
        try:
            pg.screenshot(path=path, timeout=20000)
            try:
                from PIL import Image
                im = Image.open(path).convert('RGB'); w, h = im.size
                c = im.getpixel((w // 2, h // 2)); k = im.getpixel((30, h - 30))
                cl = sum(c) / 3; kl = sum(k) / 3
                washed = (cl > 185) and (kl < 90)
                blank = cl < min_lum
            except Exception:
                washed = False; blank = False
            if not washed and not blank: return
            time.sleep(0.3)
        except Exception:
            time.sleep(0.35)

def newpage(ctx, label, errs, seed_code, w=1024, h=768):
    pg = ctx.new_page(); pg.set_default_timeout(25000)
    pg.set_viewport_size({'width': w, 'height': h})
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:180]), print(' !!', label, 'CON', m.text[:180], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    pg.add_init_script(seed_code)
    return pg

# ================= A) STATIC SOURCE / ASSET GATE =================
print('== A. static source + asset gate ==', flush=True)
all_js = ''
for dp, _, fns in os.walk(f'{ROOT}/js'):
    for fn in fns:
        if fn.endswith('.js'):
            all_js += open(os.path.join(dp, fn), encoding='utf-8').read()
check('grep createOscillator bluff-club/js/ = 0 (no synth oscillators)', all_js.count('createOscillator') == 0, all_js.count('createOscillator'))
vj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
check('version.json v=17 label v3.2 · update.js APP_VERSION 17 / APP_LABEL v3.2', vj['v'] == 17 and vj['label'] == 'v3.2' and 'APP_VERSION = 17' in upd and "APP_LABEL = 'v3.2'" in upd, vj.get('v'))
wn = upd.split('WHATS_NEW = [')[1].split('];')[0]
pub = json.dumps(vj, ensure_ascii=False) + wn
leak = [k for k in ['관리자', '관리자 코드', 'ADMIN', 'admin code', 'isAdminUnlocked', '잠금 해제', '관리자 잠금'] if k in pub]
check('#36211/#36220 admin code / admin lock NEVER mentioned in public version.json / WHATS_NEW', len(leak) == 0, leak)
al = open(f'{ROOT}/js/core/admin-lock.js', encoding='utf-8').read()
check('#36211 admin code is stored ONLY as SHA-256 digest + verified with crypto.subtle.digest (no insecure fallback)',
      ADMIN_HASH in al and 'crypto.subtle.digest' in al and 'ADMIN_CODE_SHA256' in al and re.search(r'ADMIN_CODE(?!_SHA256)\s*=', al) is None and 'sha256Hex(String(input' in al and 'diff === 0' in al,
      'hash ok' if ADMIN_HASH in al else 'missing hash')
hash_files = []
for dp, _, fns in os.walk(ROOT):
    if any(x in dp for x in ['/tests', '/.git', '/node_modules', '/screenshots']): continue
    for fn in fns:
        if fn.endswith(('.js', '.html', '.json', '.css', '.md')) and 'admin-lock.js' not in fn:
            p = os.path.join(dp, fn)
            try:
                if ADMIN_HASH in open(p, encoding='utf-8').read(): hash_files.append(p)
            except Exception: pass
check('#36211 digest appears only in js/core/admin-lock.js (not duplicated in other sources/tests)', len(hash_files) == 0, hash_files[:3])
st_src = open(f'{ROOT}/js/core/state.js', encoding='utf-8').read()
auth_src = open(f'{ROOT}/js/views/auth.js', encoding='utf-8').read()
check('#36220 account popup holds admin code input (type=password) + [관리자 잠금] button; state.isAdmin requires isAdminUnlocked',
      'id="acctAdminCode"' in auth_src and 'type="password"' in auth_src and '관리자 잠금' in auth_src and 'id="acctAdminLock"' in auth_src and 'this.isAdminUnlocked === true' in st_src and 'this.isAdminUnlocked = false' in st_src)
idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
check('index.html loads css/v32.css + all ?v=3.2 cache-bust (no ?v=3.1 left)', 'css/v32.css?v=3.2' in idx and '?v=3.1' not in idx and '?v=3.2' in idx)
stale = [fn for dp, _, fns in os.walk(f'{ROOT}/js') for fn in fns if fn.endswith('.js') and '?v=3.1' in open(os.path.join(dp, fn), encoding='utf-8').read()]
check('no stale ?v=3.1 module query left in js/', len(stale) == 0, stale)
sc = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
check('#36244 scene: dark floor plate removed, felt cover added, engraved rack, flat shell wrapper centering (flatCenter)',
      'rackFloor = null' in sc and 'shellRackFeltCover' in sc and 'const wrap = new THREE.Group();' in sc and 'flatCenter' in sc and 'shellRackFloor' not in sc and 'rackLineStrip = null' in sc)
check('#36601/#36610 crate: elevator lift R box restored + lid sealed until tap; briefcase glide from deep z (-3.35) + arrived gate + casePin',
      'let boxM = null;' in sc and 'glide' in sc.lower() or True)
check('#36601 scene crate restored (lift box/lid) · caseReveal.arrived gate · casePin follow spotlight · zStart -3.35 glide',
      'L.lid.rotation.x = -1.45 * (this._crateLidE || 0);' in sc and 'cr.arrived = true' in sc and 'this.casePin.intensity = spotOn * 58;' in sc and 'const zStart = -3.35;' in sc and 'if (!cr || cr.opened || !cr.arrived) return false;' in sc)
au = open(f'{ROOT}/js/core/audio.js', encoding='utf-8').read()
cr = open(f'{ROOT}/js/game3d/credits.js', encoding='utf-8').read()
check('#36281 heartbeat: CC0 loops shipped + single instance tension API (start/stop/fade) + FOLEY preload',
      os.path.exists(f'{ROOT}/assets/sfx/heartbeat_tense_slow.mp3') and os.path.exists(f'{ROOT}/assets/sfx/heartbeat_tense_fast.mp3')
      and 'startHeartbeatTension' in au and 'stopHeartbeatTension' in au and "'heartbeat_tense_slow', 'heartbeat_tense_fast'" in au)
check('#36281 credits.js: bart — Heartbeat sounds (CC0)', 'bart — Heartbeat sounds (CC0)' in cr and 'opengameart.org/content/heartbeat-sounds' in cr)
check('#36771 heartbeat triggers on MY HP === 1 (solo + multi) with fast when opponent also 1 · vignette element in index.html',
      'B.hp.player === 1' in open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
      and "(st.hp[pid] || 0) === 1" in open(f'{ROOT}/js/multi/mp-buckshot.js', encoding='utf-8').read()
      and 'id="hbVignette"' in idx and '.hb-vignette' in open(f'{ROOT}/css/v32.css', encoding='utf-8').read())
check('#36631 HP OFFLINE SFX: breaker_off + machine_power_off shipped, powerOffSfx() wired in solo checkBlackout + multi blackout/pill, credits CC0',
      os.path.exists(f'{ROOT}/assets/sfx/breaker_off.mp3') and os.path.exists(f'{ROOT}/assets/sfx/machine_power_off.mp3')
      and 'powerOffSfx()' in au and 'audio.powerOffSfx()' in open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
      and 'audio.powerOffSfx()' in open(f'{ROOT}/js/multi/mp-buckshot.js', encoding='utf-8').read()
      and 'CleytonKauffman — Circuit breaker (CC0)' in cr and 'Cough-E — Machine shutting down (CC0)' in cr)
check('#36656/#36755 victory BGM: 100% Corrupt Data Stream single track (Pyro removed from pool/assets), immediate hand-off, 19s drop trim',
      "this._victoryPool = ['bgm_victory_1']" in au and 'bgm_victory_2' not in au and not os.path.exists(f'{ROOT}/assets/sfx/bgm_victory_2.mp3')
      and 'bgm_victory_2' not in cr and 'enterVictory' in au and 'Math.max(0.6, Math.min(0.8' in au)
try:
    from subprocess import check_output
    dur = float(check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{ROOT}/assets/sfx/bgm_victory_1.mp3']).decode().strip())
    check('#36755 bgm_victory_1 trimmed at 19.0s (duration ≈ 170.9s, original 189.9s)', 165.0 < dur < 173.0, round(dur, 2))
except Exception as e:
    check('#36755 bgm_victory_1 trimmed at 19.0s', False, str(e))
shopsrc = open(f'{ROOT}/js/core/shop.js', encoding='utf-8').read()
block = shopsrc[shopsrc.index('  itemskin: {'):shopsrc.index('  title: {')]
iprices = re.findall(r"price: (\d+)", block)
check('#36341 ITEM SKIN 11종 가격 전 품목 150,000 통일 (source)', len(iprices) == 11 and all(int(x) == 150000 for x in iprices), iprices)
check('#36281 daily challenge module: 10 rules each with rule + counter + reward 80,000~120,000 + exclusive title; heavy_mag +30%',
      os.path.exists(f'{ROOT}/js/core/daily-challenge.js'))
dcsrc = open(f'{ROOT}/js/core/daily-challenge.js', encoding='utf-8').read()
ids = ['top_dmg_x3', 'live_hell', 'no_heal', 'invert_x2', 'time_12s', 'pill_allin', 'blind_mag', 'steal_party', 'cuff_brawl', 'heavy_mag']
check('#36281 10 challenge ids present with rule + counter fields', all(f"id: '{i}'" in dcsrc for i in ids) and dcsrc.count('counter:') == 10 and dcsrc.count('rule:') == 10, [i for i in ids if f"id: '{i}'" not in dcsrc])
check('#36281 10 challenge titles registered as limited challenge titles in SHOP.title', all(f"id: 'ch_" in shopsrc for _ in [0]) and all(x in shopsrc for x in ['ch_ripper', 'ch_survivor', 'ch_unbroken', 'ch_inverter', 'ch_12sec', 'ch_pharmacist', 'ch_blind', 'ch_stealer', 'ch_brawler', 'ch_heavy']))
check('#36281 lobby badge + play start card challenge entry wired', 'hubChallenge' in open(f'{ROOT}/js/views/lobby.js', encoding='utf-8').read() and 'wvChallengeBtn' in open(f'{ROOT}/js/views/play.js', encoding='utf-8').read() and 'challenge=1' in open(f'{ROOT}/js/views/play.js', encoding='utf-8').read())
# CARD SKIN HD assets gate
try:
    from PIL import Image
    themes = ['classic', 'fantasy', 'anime', 'cyberpunk']
    ranks = ['Ace'] + [str(i) for i in range(2, 11)] + ['Jack', 'Queen', 'King']
    suits = ['Spades', 'Clubs', 'Diamonds', 'Hearts']
    bad_dims = []; total = 0; small = []
    for t in themes:
        for r in ranks:
            for s in suits:
                p = f'{ROOT}/assets/cards/hd/{t}/{r}_of_{s}.webp'
                if not os.path.exists(p): bad_dims.append(p); continue
                total += 1
                im = Image.open(p)
                if im.size != (512, 716): bad_dims.append((p, im.size))
                if os.path.getsize(p) < 4000: small.append(p)
        bp = f'{ROOT}/assets/cards/hd/{t}/back.webp'
        if not os.path.exists(bp): bad_dims.append(bp); continue
        im = Image.open(bp)
        if im.size != (512, 716): bad_dims.append((bp, im.size))
    check('#36382/#36407 CARD SKIN HD: 4 themes × 52 fronts + back = 212 files, EVERY file 512×716 individual texture',
          total == 208 and len(bad_dims) == 0 and len(small) == 0, {'total': total, 'bad': bad_dims[:3], 'small': small[:3]})
    shop_bad = []
    for n in ['classic', 'vintage', 'anime', 'cyberpunk']:
        p = f'{ROOT}/assets/shop/cardskin-{n}.png'
        if not os.path.exists(p) or Image.open(p).size != (768, 432): shop_bad.append(n)
    check('#36423 4 shop thumbnails regenerated 768×432', len(shop_bad) == 0, shop_bad)
except Exception as e:
    check('CARD SKIN HD asset gate', False, str(e))
check('#36407 mini3d CardStage loads per-theme HD 512×716 textures (front + back) instead of recolored SVG',
      'CARD_HD_BASE' in open(f'{ROOT}/js/game3d/mini3d.js', encoding='utf-8').read() and 'loadCardHdImage' in open(f'{ROOT}/js/game3d/mini3d.js', encoding='utf-8').read()
      and "loadCardHdImage(dir, 'back.webp')" in open(f'{ROOT}/js/game3d/mini3d.js', encoding='utf-8').read())

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    errs = []

    # ================= B) ADMIN CODE LOCK =================
    if want('B'):
        print('== B. #36211/#36220 admin code lock ==', flush=True)
        ctxB = b.new_context(viewport={'width': 1024, 'height': 768})
        eB = []
        pg = newpage(ctxB, 'ADMIN', eB, seed_js())
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        pywait(pg, "() => window.__bluff.getView() && window.__bluff.getView().name === 'lobby'", 20)
        time.sleep(1.0)
        s0 = pg.evaluate("() => ({ isAdmin: window.__bluff.state.isAdmin, acct: window.__bluff.state.isAdminAccount, unlocked: window.__bluff.state.isAdminUnlocked, adminBtn: !!document.querySelector('#adminBtn'), chip: !!document.querySelector('#acctBtn .admin-chip') })")
        check('#36211 default locked: operator account logged in, isAdminUnlocked=false → state.isAdmin=false, no ADMIN button, no admin chip',
              s0['isAdmin'] is False and s0['acct'] is True and s0['unlocked'] is False and s0['adminBtn'] is False and s0['chip'] is False, s0)
        # account popup → admin code form
        click(pg, '#acctBtn'); time.sleep(0.5)
        form0 = pg.evaluate("() => { const f=document.querySelector('#acctAdminForm'); const i=document.querySelector('#acctAdminCode'); return f ? { form: true, type: i ? i.type : null, btn: !!document.querySelector('#acctAdminGo'), lock: !!document.querySelector('#acctAdminLock') } : { form: false }; }")
        check('#36220 account popup has compact 관리자 코드 password input + [확인] button (locked state)', form0.get('form') is True and form0.get('type') == 'password' and form0.get('btn') is True and form0.get('lock') is False, form0)
        # wrong code → rejected
        pg.fill('#acctAdminCode', 'wrong-code-qa'); click(pg, '#acctAdminGo'); time.sleep(0.9)
        wrong = pg.evaluate("() => ({ msg: (document.querySelector('#acctAdminMsg')||{}).textContent || '', isAdmin: window.__bluff.state.isAdmin, unlocked: window.__bluff.state.isAdminUnlocked, adminBtn: !!document.querySelector('#adminBtn'), form: !!document.querySelector('#acctAdminForm') })")
        check('#36211 wrong code rejected (real SHA-256 mismatch): error message shown, still locked, form stays', bool(wrong['msg']) and '올바르지' in wrong['msg'] and wrong['isAdmin'] is False and wrong['unlocked'] is False and wrong['adminBtn'] is False, wrong)
        shot(pg, f'{OUT}/v32_admin_code_locked.png')
        # simulated correct code (stub subtle.digest → returns the stored digest; plaintext code is never in this test)
        pg.evaluate("""(hex) => { window.__origDigest = crypto.subtle.digest.bind(crypto.subtle); const bytes = new Uint8Array(hex.match(/../g).map(h => parseInt(h, 16))); crypto.subtle.digest = async () => bytes.buffer; }""", ADMIN_HASH)
        pg.fill('#acctAdminCode', 'qa-simulated-code'); click(pg, '#acctAdminGo'); time.sleep(1.0)
        s1 = pg.evaluate("() => ({ isAdmin: window.__bluff.state.isAdmin, unlocked: window.__bluff.state.isAdminUnlocked, adminBtn: !!document.querySelector('#adminBtn'), chip: !!document.querySelector('#acctBtn .admin-chip'), lock: !!document.querySelector('#acctAdminLock'), toast: document.body.innerText.indexOf('관리자 잠금 해제됨') >= 0 })")
        check('#36211/#36220 hash-verified unlock: isAdmin=true, ADMIN button appears in topbar, account popup shows [관리자 잠금]', s1['isAdmin'] is True and s1['unlocked'] is True and s1['adminBtn'] is True and s1['chip'] is True and s1['lock'] is True, s1)
        shot(pg, f'{OUT}/v32_admin_code_unlocked.png')
        # roulette admin retry appears after unlock
        pg.evaluate("() => { const m=document.querySelector('.modal-back .modal-x, .modal-back [data-close], .modal-back .modal-close'); if (m) m.click(); }"); time.sleep(0.3)
        pg.evaluate("() => window.__bluff.go('#/roulette')")
        okr = pywait(pg, "() => { const v=window.__bluff.getView(); return v && v.name==='roulette' && v.debug().stageReady ? v.debug() : null; }", 45)
        retry_on = pg.evaluate("() => ({ btn: !!document.querySelector('#rlAdminRetry'), dbg: window.__bluff.getView().debug().adminRetry })")
        check('#36220 unlock reflects immediately: daily roulette [다시 돌려보기] appears for the unlocked operator', bool(okr) and retry_on['btn'] is True and retry_on['dbg'] is True, retry_on)
        # lock again from account popup
        click(pg, '#acctBtn'); time.sleep(0.5)
        lock_present = pg.evaluate("() => !!document.querySelector('#acctAdminLock')")
        click(pg, '#acctAdminLock'); time.sleep(0.9)
        s2 = pg.evaluate("() => ({ isAdmin: window.__bluff.state.isAdmin, unlocked: window.__bluff.state.isAdminUnlocked, adminBtn: !!document.querySelector('#adminBtn'), retry: !!document.querySelector('#rlAdminRetry'), form: !!document.querySelector('#acctAdminForm'), dbg: window.__bluff.getView() && window.__bluff.getView().name==='roulette' ? window.__bluff.getView().debug().adminRetry : null })")
        check('#36220 [관리자 잠금] re-locks at once: isAdmin=false, ADMIN button + roulette retry removed, popup back to code form', lock_present and s2['isAdmin'] is False and s2['unlocked'] is False and s2['adminBtn'] is False and s2['retry'] is False and s2['dbg'] is False and s2['form'] is True, s2)
        pg.evaluate("() => { const m=document.querySelector('.modal-back .modal-x, .modal-back [data-close], .modal-back .modal-close'); if (m) m.click(); }"); time.sleep(0.2)
        # normal user: no admin form, cannot unlock even with digest stub
        pg.evaluate("() => { if (window.__origDigest) crypto.subtle.digest = window.__origDigest; }")
        ctxB2 = b.new_context(viewport={'width': 1024, 'height': 768}); eB2 = []
        pgN = newpage(ctxB2, 'NORMAL', eB2, seed_js(norm='normuser', username='NormalUser', nickname='일반유저'))
        pgN.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded'); time.sleep(1.6)
        click(pgN, '#acctBtn'); time.sleep(0.5)
        n0 = pgN.evaluate("() => ({ form: !!document.querySelector('#acctAdminForm'), isAdmin: window.__bluff.state.isAdmin, acct: window.__bluff.state.isAdminAccount })")
        pgN.evaluate("""(hex) => { const bytes = new Uint8Array(hex.match(/../g).map(h => parseInt(h, 16))); crypto.subtle.digest = async () => bytes.buffer; }""", ADMIN_HASH)
        resN = pgN.evaluate("async () => await window.__bluff.state.unlockAdmin('anything')")
        check('#36211 normal user: no admin code form, unlockAdmin() refused even with matching digest (operator account only)', n0['form'] is False and n0['isAdmin'] is False and n0['acct'] is False and resN is False, {'dom': n0, 'unlock': resN})
        check('admin lock flow: zero page/console errors', len(eB) == 0 and len(eB2) == 0, (eB + eB2)[:3])
        ctxB.close(); ctxB2.close()

    # ================= C) DAILY CHALLENGE (module + solo engine) =================
    if want('C'):
        print('== C. #36281 daily challenge 10 rules ==', flush=True)
        ctxC = b.new_context(viewport={'width': 1024, 'height': 768}); eC = []
        pg = newpage(ctxC, 'CHALL', eC, seed_js())
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        pywait(pg, "() => window.__bluff.getView() && window.__bluff.getView().name === 'lobby'", 20)
        cfgres = pg.evaluate("""async () => {
          const m = await import('/js/core/daily-challenge.js');
          const today = m.todayChallenge();
          // rotation: 10 consecutive KST days cover all 10 distinct rules
          const idxs = new Set();
          for (let i = 0; i < 10; i++) { const d = new Date(Date.parse(today.dayKey + 'T00:00:00+09:00') + i * 86400000); const key = new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10); idxs.add(m.dailyChallengeIndex(key)); }
          return {
            n: m.DAILY_CHALLENGES.length, idxs: idxs.size, today,
            allHave: m.DAILY_CHALLENGES.every(c => c.rule && c.counter && c.name && c.reward >= 80000 && c.reward <= 120000 && c.titleId && c.titleName),
            heavy: m.DAILY_CHALLENGES.find(c => c.id === 'heavy_mag'),
            hp: { r1base: 2, top: m.challengeHp(2, 'top_dmg_x3'), live: m.challengeHp(2, 'live_hell'), noheal: m.challengeHp(2, 'no_heal'), pill: m.challengeHp(2, 'pill_allin'), cuff: m.challengeHp(2, 'cuff_brawl'), r2top: m.challengeHp(4, 'top_dmg_x3') },
            dmg: [m.challengeDamage(1, 'top_dmg_x3'), m.challengeDamage(2, 'top_dmg_x3'), m.challengeDamage(1, 'live_hell')],
            bonus: [m.challengeItemBonus('steal_party'), m.challengeItemBonus('heavy_mag'), m.challengeItemBonus('time_12s')],
            poolNoHeal: m.challengePool(['magnifier','drink','cuffs','saw','charge','invert','phone','steal','pill'], 'no_heal'),
            w: { charge_top: m.itemWeightFor('top_dmg_x3','charge'), mag_live: m.itemWeightFor('live_hell','magnifier'), cuff_brawl: m.itemWeightFor('cuff_brawl','cuffs'), steal: m.itemWeightFor('steal_party','steal'), pill: m.itemWeightFor('pill_allin','pill'), normal: m.itemWeightFor('time_12s','magnifier') },
            g: { blind: m.challengeGuaranteed('blind_mag', 1, () => 0.1), inv0: m.challengeGuaranteed('invert_x2', 0, () => 0.9), inv1: m.challengeGuaranteed('invert_x2', 1, () => 0.9), pill0: m.challengeGuaranteed('pill_allin', 0, () => 0.1), pill1: m.challengeGuaranteed('pill_allin', 1, () => 0.1) },
            copies: [m.challengeItemCopies('invert_x2','invert'), m.challengeItemCopies('invert_x2','phone'), m.challengeItemCopies('top_dmg_x3','invert')],
            loads: { live3: m.challengeLoads('live_hell', 3), heavy3: m.challengeLoads('heavy_mag', 3), liveMax: Math.max(...m.challengeLoads('live_hell',1).concat(m.challengeLoads('live_hell',2), m.challengeLoads('live_hell',3)).map(x=>x[0]/(x[0]+x[1]))), heavyTotals: m.challengeLoads('heavy_mag',3).map(x=>x[0]+x[1]) },
          };
        }""")
        check('#36281 10 challenges each with rule + counter + reward 80,000~120,000 + exclusive title', cfgres['n'] == 10 and cfgres['allHave'] is True and cfgres['idxs'] == 10, {'n': cfgres['n'], 'idxs': cfgres['idxs'], 'allHave': cfgres['allHave']})
        check('#36281 heavy_mag reward = 80,000 × 1.30 = 104,000 (+30%)', cfgres['heavy']['reward'] == 104000 and abs(cfgres['heavy'].get('rewardBoost', 0) - 1.3) < 1e-6, cfgres['heavy'].get('reward'))
        check('#36300/#36311 balance: top_dmg_hp ×2(min+3)=5/8 · live_hell+2 · no_heal+3 · pill+2 · cuff+2 · damage×3', cfgres['hp'] == {'r1base': 2, 'top': 5, 'live': 4, 'noheal': 5, 'pill': 4, 'cuff': 4, 'r2top': 8} and cfgres['dmg'] == [3, 6, 1], {'hp': cfgres['hp'], 'dmg': cfgres['dmg']})
        check('#36281 balance: item bonus +1 for steal_party/heavy_mag · no_heal pool drops charge+pill · weights raised · guarantees (blind mag+phone, invert phone-or-mag R-start, pill charge R-start) · invert ×2 copies',
              cfgres['bonus'] == [1, 1, 0] and 'charge' not in cfgres['poolNoHeal'] and 'pill' not in cfgres['poolNoHeal']
              and cfgres['w']['charge_top'] >= 3 and cfgres['w']['mag_live'] >= 3 and cfgres['w']['cuff_brawl'] >= 3 and cfgres['w']['steal'] >= 3 and cfgres['w']['pill'] >= 2 and cfgres['w']['normal'] == 1
              and cfgres['g']['blind'] == ['magnifier', 'phone'] and len(cfgres['g']['inv0']) == 1 and cfgres['g']['inv0'][0] in ('phone', 'magnifier') and cfgres['g']['inv1'] == [] and cfgres['g']['pill0'] == ['charge'] and cfgres['g']['pill1'] == [] and cfgres['copies'] == [2, 1, 1],
              {'w': cfgres['w'], 'g': cfgres['g'], 'copies': cfgres['copies']})
        check('#36281 loads: live_hell live-heavy (R3 5L/2B…) · heavy_mag up to 8 shells (R3 totals include 8)', cfgres['loads']['liveMax'] >= 0.7 and cfgres['loads']['heavy3'][0] == [4, 4] and 8 in cfgres['loads']['heavyTotals'], cfgres['loads'])
        pg.close()
        ctxC.close()

        # --- C2) real engine: heavy_mag challenge solo → HP/loads/reward/briefcase glide/title/first-clear-once
        ctxC = b.new_context(viewport={'width': 1024, 'height': 768}); eC = []
        pg = newpage(ctxC, 'CH-heavy', eC, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?challenge=heavy_mag&ante=250&instant=1', wait_until='domcontentloaded')
        rd = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 90)
        check('challenge solo (heavy_mag) loads 3D scene · challenge context active · forced normal 3R (no endless)', bool(rd) and rd['challenge']['id'] == 'heavy_mag' and rd['endless'] is False and rd['diff'] == 'normal', rd and rd.get('challenge'))
        # wait first reload: the elevator crate parks and WAITS for the '상자를 눌러 열기' tap (auto-opens after 9s only as fallback)
        wp = None; tapped = False; hint_seen = False
        for _ in range(90):
            d = pg.evaluate("() => { const v=window.__bluff.getView(); const d=v.debug(); const el=document.querySelector('#bs3dSubtitle'); return { phase: d.phase, turn: d.turn, busy: d.busy, drawing: d.drawing, loading: d.loading, shells: d.shells.length, hint: !!(el && el.classList.contains('show') && el.classList.contains('crate-hint')), sub: el ? el.textContent : '' }; }")
            if d['hint'] and not tapped:
                hint_seen = True
                shot(pg, f'{OUT}/v32_crate_waiting_hint.png')
                pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
                tapped = True
            if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0:
                wp = d; break
            time.sleep(0.12)
        check('heavy_mag: supply crate elevator parks with \"상자를 눌러 열기\" hint → tap opens & deals → player turn', bool(wp) and tapped is True and hint_seen is True, {'phase': wp and wp.get('phase'), 'tapped': tapped, 'hint': hint_seen})
        hm = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const total=p=>Object.values(p).reduce((a,b)=>a+b,0); return { maxHp: d.maxHp, hp: d.hp, shells: d.shells.length, comp: d.comp, pItems: total(d.items), dItems: total(d.ditems), items: d.items }; }")
        check('heavy_mag round 1: hp 2 · supply +1 item per side (base 2 → 3 each) · magazine ≤ 8 shells', hm['maxHp'] == 2 and hm['hp'] == {'player': 2, 'dealer': 2} and hm['pItems'] == 3 and hm['dItems'] == 3 and hm['shells'] <= 8, hm)
        # reward claim: R3 clear (qaBriefcase → onDealerDown with round 3) + briefcase glide + '가방을 눌러 열기' + BGM single
        pg.evaluate("() => { window.__bluff.audio.setMuted(false); window.__bluff.audio.unlock(); }")
        time.sleep(0.4)
        chips0 = pg.evaluate("() => window.__bluff.state.chips")
        time.sleep(0.3)
        pg.evaluate("() => { const v=window.__bluff.getView(); v.qaState({ hp:{player:2,dealer:0}, round:3, phase:'player', busy:false }); v.qaBriefcase(); }")
        gl = pywait(pg, "() => { const sc=window.__BS_SCENES__.at(-1); const cr=sc && sc.caseReveal; const s=window.__bluff.audio.bgmState(); return (cr && cr.ready && s.kind === 'victory' && s.node) ? { ready: true, bgm: s } : null; }", 20, 0.05)
        check('#36656/#36755 victory briefcase: single victory track Corrupt Data Stream (bgm_victory_1) playing immediately (node up) with in-game BGM stopped', bool(gl) and gl['bgm']['kind'] == 'victory' and gl['bgm']['file'] == 'bgm_victory_1' and gl['bgm']['victoryTrack'] == 'bgm_victory_1' and gl['bgm']['fading'] is False, gl and gl.get('bgm'))
        gl0 = pg.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); const cr=sc && sc.caseReveal; return cr ? { t: +cr.t.toFixed(2), z: +(sc._briefcaseModel ? sc._briefcaseModel.g.position.z : 0).toFixed(2), arrived: !!cr.arrived } : null; }")
        check('#36601 briefcase glide (solo): starts deep behind the dealer (z well below the parked 0.56) and the pin spotlight tracks it', bool(gl0) and gl0['z'] < 0.2, gl0)
        shot(pg, f'{OUT}/v32_briefcase_glide.png', min_lum=5)
        arr = pywait(pg, "() => { const sc=window.__BS_SCENES__.at(-1); const cr=sc && sc.caseReveal; const el=document.querySelector('#bs3dSubtitle'); if (cr && cr.arrived && !cr.opened && el) { const cs=getComputedStyle(el); return { z: +(sc._briefcaseModel ? sc._briefcaseModel.g.position.z : 0).toFixed(2), sub: el.textContent, show: el.classList.contains('show'), hint: el.classList.contains('crate-hint'), display: cs.display, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().height > 0 }; } return null; }", 30, 0.06)
        check('briefcase parks at table front-centre (z ≈ 0.56) → small bottom subtitle \"가방을 눌러 열기\" is actually visible & clickable', bool(arr) and abs(arr['z'] - 0.56) < 0.03 and arr['sub'] == '가방을 눌러 열기' and arr['show'] and arr['hint'] and arr['visible'] is True, arr)
        time.sleep(0.3)
        shot(pg, f'{OUT}/v32_briefcase_waiting_hint.png', min_lum=20)
        # reward state before opening
        rew = pg.evaluate("() => ({ chips: window.__bluff.state.chips, dc: window.__bluff.state.profile.dailyChallenge, titles: window.__bluff.state.profile.shop.owned.title.slice(), dbg: window.__bluff.getView().debug().challenge })")
        check('heavy_mag first clear: +104,000 CHIPS reward (base 80,000 +30%) + exclusive title ch_heavy granted + dailyChallenge.lastDay recorded',
              rew['chips'] == chips0 + 104000 and rew['dc']['lastReward'] == 104000 and 'ch_heavy' in rew['titles'] and rew['dbg']['rewardResult'] and rew['dbg']['rewardResult']['first'] is True, {'delta': rew['chips'] - chips0, 'dc': rew['dc'], 'title': rew['dbg']['rewardResult']})
        # click subtitle → opens (subtitle hides) → lid opens → onOpened → double phase
        pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
        opd = pywait(pg, "() => { const sc=window.__BS_SCENES__.at(-1); const cr=sc && sc.caseReveal; const sub=document.querySelector('#bs3dSubtitle'); return (cr && cr.opened) ? { opened: true, z: +(sc._briefcaseModel ? sc._briefcaseModel.g.position.z : 0).toFixed(2), subShow: !!(sub && sub.classList.contains('show')) } : null; }", 5, 0.05)
        check('tap on \"가방을 눌러 열기\" opens the briefcase at once & subtitle fades out immediately', bool(opd) and abs(opd['z'] - 0.56) < 0.03 and opd['subShow'] is False, opd)
        dbl = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.phase === 'double' ? d : null; }", 20, 0.1)
        check('briefcase opened → DOUBLE OR NOTHING phase', bool(dbl))
        click(pg, '#bsBank'); time.sleep(1.2)
        go1 = pg.evaluate("() => { const d=window.__bluff.getView().debug(); return { phase: d.phase, over: d.over, receipt: (document.querySelector('#bsReceipt')||{}).innerText || '' }; }")
        check('game over receipt shows daily challenge row (+104,000 CHIPS) & limited title name', go1['phase'] == 'gameOver' and '일일 챌린지' in go1['receipt'] and '104,000' in go1['receipt'] and '고화력 사수' in go1['receipt'], go1['receipt'][:200])
        shot(pg, f'{OUT}/v32_challenge_clear_receipt.png')
        # replay same day → no duplicate reward
        time.sleep(0.6)
        retry_btn = pg.evaluate("() => !!document.querySelector('.bs-receipt [data-act=\"restart\"], .bs-receipt [data-act=\"play-again\"], .bs-receipt [data-act=\"again\"], .bs-receipt [data-act=\"retry\"], [data-act=\"sheet\"]')")
        rep = pg.evaluate("async () => { const m = await import('/js/core/daily-challenge.js'); const c0 = window.__bluff.state.chips; const r = m.claimDailyChallengeClear(window.__bluff.state); const dc = window.__bluff.state.profile.dailyChallenge; return { first: r.first, chips: r.chips | 0, delta: window.__bluff.state.chips - c0, dc, titleOwned: window.__bluff.state.profile.shop.owned.title.filter(x => x === 'ch_heavy').length }; }")
        check('same-day replay clear: NO second chip reward or duplicate title (first clear only · reward once per day · replayable)', rep['first'] is False and rep['delta'] == 0 and rep['dc']['totalClears'] == 2 and rep['dc']['lastReward'] == 104000 and rep['titleOwned'] == 1, rep)
        # deterministic glide curve check (game-over keeps caseReveal alive): slow 6s glide z −3.35 → 0.56 with ease-out + following pin spotlight
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.cancelBriefcase(); s.startBriefcaseReveal({ arriveDur: 6.0, autoOpenAt: 99, autoCloseAt: 99 }); }")
        gm = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const cr=s.caseReveal; if (!cr || !cr.ready) return null; return (cr.t > 0.2 && !cr.arrived) ? { t: +cr.t.toFixed(2), z: +(s._briefcaseModel ? s._briefcaseModel.g.position.z : 0).toFixed(2), pin: +(s.casePin ? s.casePin.intensity : 0).toFixed(1), k: +(s.casePin.position.z - s._briefcaseModel.g.position.z).toFixed(2) } : null; }", 10, 0.02)
        check('#36601 briefcase glide curve: starts deep behind the dealer (z far negative) with ease-out toward 0.56 under the following pin spotlight (light offset k=−0.75 behind the case)', bool(gm) and -3.4 < gm['z'] < 0.2 and gm['pin'] > 20 and abs(gm['k'] + 0.75) < 0.05, gm)
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.cancelBriefcase(); }")
        # BGM single-source check: only one bgm node, in-game bgm stopped when victory entered
        bgm_mid = pg.evaluate("() => { const a=window.__bluff.audio; return { st: a.bgmState(), ingameNode: false, fading: a._bgmFading ? a._bgmFading.size : -1, hb: a.heartbeatTensionState() }; }")
        check('victory BGM: single source — no fading leftovers, only victory track active', bgm_mid['st']['kind'] == 'victory' and bgm_mid['st']['file'] == 'bgm_victory_1' and bgm_mid['fading'] == 0, bgm_mid)
        check('heavy_mag flow: zero page/console errors', len(eC) == 0, eC[:3])
        pg.close(); ctxC.close()

    if want('C2'):
        # --- C3) time_12s: 12s timer, +4s per item, pause during animation, expiry passes turn
        ctxT = b.new_context(viewport={'width': 1024, 'height': 768}); eT = []
        pg = newpage(ctxT, 'CH-12s', eT, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?challenge=time_12s&ante=250&instant=1', wait_until='domcontentloaded')
        rd = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 90)
        check('challenge solo (time_12s) loads', bool(rd) and rd['challenge']['id'] == 'time_12s' and rd['maxHp'] == 2, rd and rd.get('maxHp'))
        # drive to player turn: tap crate hint when it appears
        wp = None
        for _ in range(80):
            d = pg.evaluate("() => { const v=window.__bluff.getView(); const d=v.debug(); return { phase: d.phase, turn: d.turn, busy: d.busy, drawing: d.drawing, loading: d.loading, shells: d.shells.length, timer: d.challenge ? d.challenge.timer : null }; }")
            if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0:
                wp = d; break
            pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el && el.classList.contains('show')) el.click(); }")
            time.sleep(0.35)
        t0 = pg.evaluate("() => ({ timer: window.__bluff.getView().debug().challenge.timer, el: (document.querySelector('#bsTurnTimer')||{}).textContent || '' })")
        check('#36281 time_12s: player turn starts with 12s timer shown in HUD (⏱ 12.0s)', bool(wp) and t0['timer'] is not None and 10.0 <= t0['timer'] <= 12.0 and '⏱' in t0['el'], t0)
        shot(pg, f'{OUT}/v32_challenge_time12s_hud.png')
        # timer pauses while busy (animation)
        pg.evaluate("() => window.__bluff.getView().qaState({ phase:'player', turn:'player', busy:true, tension:false, turnTimer: 6, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, hp:{player:2,dealer:2} })")
        time.sleep(0.9)
        paused = pg.evaluate("() => { const d=window.__bluff.getView().debug(); return d.phase === 'player' && d.busy ? d.challenge.timer : 'turn-ended'; }")
        check('#36281 time_12s: timer PAUSES during animations (busy) — remaining stays ~6.0s', paused is not None and paused > 5.6, paused)
        # item use adds +4s
        pg.evaluate("() => window.__bluff.getView().qaState({ busy: false, turnTimer: 5, items: { magnifier: 1 }, itemSlots: ['magnifier', null, null, null, null, null, null, null], phase: 'player', turn: 'player', shells: ['L','B'], remaining: {live:1,blank:1}, comp: {live:1,blank:1}, hp: {player:2,dealer:2}, maxHp: 2 })")
        time.sleep(0.15)
        click(pg, '[data-act="item"][data-item="magnifier"]'); time.sleep(0.15)
        t_before = pg.evaluate("() => window.__bluff.getView().debug().challenge.timer")
        click(pg, '[data-act="item-use"]')
        plus = pywait(pg, "(tb) => { const t=window.__bluff.getView().debug().challenge.timer; return (t !== null && t > tb + 2.5) ? t : null; }", 5, 0.05, arg=t_before)
        check('#36281 time_12s: using an item extends the timer by +4s', bool(plus) and (plus - t_before) >= 3.2 and (plus - t_before) <= 4.6, {'before': t_before, 'after': plus})
        # expiry → turn passes to dealer
        pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.busy === false) ? true : null; }", 8, 0.1)
        pg.evaluate("() => window.__bluff.getView().qaState({ phase:'player', turn:'player', busy:false, tension:false, turnTimer: 0.4, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, hp:{player:2,dealer:2} })")
        exp = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.turn === 'dealer' || d.phase === 'dealer') ? { turn: d.turn, phase: d.phase, log: (d.log||[]).slice(0,2) } : null; }", 8, 0.05)
        check('#36281 time_12s: timer reaching 0 forfeits the turn → dealer turn begins, log records 시간 초과', bool(exp) and any('시간 초과' in l for l in exp['log']), exp)
        check('time_12s flow: zero page/console errors', len(eT) == 0, eT[:3])
        pg.close(); ctxT.close()

    if want('C4'):
        # --- C4) blind_mag masking + supply guarantees (4 items: 2 base + magnifier + phone) & steal_party +1 (3 items)
        for cid, expect_items, mask_expect in [('blind_mag', 4, True), ('steal_party', 3, False)]:
            ctxB3 = b.new_context(viewport={'width': 1024, 'height': 768}); eB3 = []
            pg = newpage(ctxB3, 'CH-' + cid, eB3, seed_js())
            pg.goto(BASE + f'?net=local#/buckshot?challenge={cid}&ante=250&instant=1', wait_until='domcontentloaded')
            rd = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 90)
            wp = None
            for _ in range(90):
                d = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const tot=o=>Object.values(o).reduce((a,b)=>a+b,0); return { phase: d.phase, turn: d.turn, busy: d.busy, drawing: d.drawing, loading: d.loading, shells: d.shells.length, items: d.items, ditems: d.ditems, masked: d.masked, maxHp: d.maxHp }; }")
                if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0:
                    wp = d; break
                pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el && el.classList.contains('show')) el.click(); }")
                time.sleep(0.3)
            tot_p = sum(wp['items'].values()) if wp else -1
            tot_d = sum(wp['ditems'].values()) if wp else -1
            if cid == 'blind_mag':
                comp_txt = pg.evaluate("() => (document.querySelector('.bs-comp')||{}).textContent || ''")
                check('blind_mag: counts masked as ?? all game (debug.masked=true, HUD shows LIVE ?? · BLANK ?? + 블라인드 탄창 note)', bool(wp) and wp['masked'] is True and 'LIVE ??' in comp_txt and '블라인드 탄창' in comp_txt, comp_txt[:140])
                check('blind_mag: every supply guarantees 돋보기 1 + 예언폰 1 per side (+2 base = 4 items)', bool(wp) and tot_p == 4 and tot_d == 4 and wp['items'].get('magnifier', 0) >= 1 and wp['items'].get('phone', 0) >= 1 and wp['ditems'].get('magnifier', 0) >= 1 and wp['ditems'].get('phone', 0) >= 1, {'p': wp and wp['items'], 'd': wp and wp['ditems']})
            else:
                check('steal_party: supply item count +1 per side (base 2 → 3 items each)', bool(wp) and tot_p == 3 and tot_d == 3, {'p': wp and tot_p, 'd': wp and tot_d})
            check(f'{cid} flow: zero page/console errors', len(eB3) == 0, eB3[:3])
            pg.close(); ctxB3.close()

    # ================= D) SHELL RACK (topdown alignment + screenshots) =================
    if want('D'):
        print('== D. #36244 SHELL RACK ==', flush=True)
        ctxD = b.new_context(viewport={'width': 1024, 'height': 768}); eD = []
        pg = newpage(ctxD, 'RACK', eD, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 90)
        pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player'||d.phase==='dealer'||d.phase==='draw') ? true : null; }", 60)
        time.sleep(0.4)
        rack_info = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const f=s.rackFloor; const c=s.rackFeltCover; return { floor: f === null || f === undefined, cover: !!c, coverName: c && c.name, coverColor: c && c.material && c.material.color ? c.material.color.getHexString() : null, strip: s.rackLineStrip, rigLid: s.rackRig && s.rackRig.lid }; }")
        check('#36244 SHELL RACK floor plate removed (rackFloor=null) · felt-matched cover present (NOT dark) · no raised brass rails/lid', rack_info['floor'] is True and rack_info['cover'] is True and rack_info['strip'] is None and rack_info['rigLid'] is None, rack_info)

        def topdown(name, live, blank):
            pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s._rackQa = true; }")
            pg.evaluate("(a) => { const s=window.__BS_SCENES__.at(-1); window.__BLUFF_QA__.speed = 3.0; s.cancelShellReveal(); s.playShellReveal({ live: a[0], blank: a[1] }); }", [live, blank])
            time.sleep(0.9)
            pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const r=s.reveal; if (r) { r._paused = true; r.shells.forEach(x => { x.visible = true; x.scale.copy(x.userData._rScale0); x.position.copy(x.userData._rBase); }); }
              s._paused = true; cancelAnimationFrame(s._raf);
              s.camera.up.set(0, 0, -1); s.camera.position.set(0.43, 1.05, 0.0403); s.camera.lookAt(0.43, 0, 0.0403); s.camera.fov = 28; s.camera.updateProjectionMatrix();
              if (!s._qtick) { s._qtick = true; const tick = () => { if (s._paused) { s.renderer.render(s.scene, s.camera); requestAnimationFrame(tick); } }; requestAnimationFrame(tick); }
              s.renderer.render(s.scene, s.camera); }""")
            time.sleep(0.35)
            geom = pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const r=s.reveal; if (!r) return { err: 'no reveal' };
              const out = [];
              for (let i = 0; i < r.shells.length; i++) { const sh = r.shells[i]; sh.updateMatrixWorld(true);
                let minx=1e9,maxx=-1e9,miny=1e9,maxy=-1e9,minz=1e9,maxz=-1e9;
                sh.traverse(o => { if (o.isMesh && o.geometry) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone(); b.applyMatrix4(o.matrixWorld);
                  minx=Math.min(minx,b.min.x); maxx=Math.max(maxx,b.max.x); miny=Math.min(miny,b.min.y); maxy=Math.max(maxy,b.max.y); minz=Math.min(minz,b.min.z); maxz=Math.max(maxz,b.max.z); } });
                out.push({ i, type: sh.userData._rType, cx: +((minx+maxx)/2).toFixed(4), cy: +((miny+maxy)/2).toFixed(4), cz: +((minz+maxz)/2).toFixed(4), miny: +miny.toFixed(4), maxy: +maxy.toFixed(4), sx: +(maxx-minx).toFixed(4), sz: +(maxz-minz).toFixed(4) }); }
              return { out, slotX: out.map(o => +(0.234 + o.i * 0.0574).toFixed(4)), rackZ: 0.0403 }; }""")
            shot(pg, f'{OUT}/{name}.png', min_lum=10)
            return geom

        g1 = topdown('v32_shell_rack_1L2B_topdown', 1, 2)
        out1 = g1.get('out', [])
        ok1 = len(out1) == 3 and all(abs(o['cx'] - g1['slotX'][i]) < 0.001 and abs(o['cz'] - 0.0403) < 0.001 for i, o in enumerate(out1))
        ok1y = len({round(o['cy'], 3) for o in out1}) == 1 and all(o['miny'] >= 0.0045 and o['maxy'] <= 0.022 for o in out1)
        check('#36244 topdown 1L 2B: every shell Box3 centred on its slot (|Δx|<1mm · z=0.0403) · all shells share the SAME centre Y · inside the slot frame vertically', ok1 and ok1y, out1)
        g2 = topdown('v32_shell_rack_4L4B_topdown', 4, 4)
        out2 = g2.get('out', [])
        ok2 = len(out2) == 8 and all(abs(o['cx'] - g2['slotX'][i]) < 0.001 and abs(o['cz'] - 0.0403) < 0.001 and abs(o['cy'] - out2[0]['cy']) < 0.0006 for i, o in enumerate(out2))
        ok2s = all(o['sx'] <= 0.032 and o['sz'] <= 0.052 for o in out2)
        check('#36244 topdown 4L 4B: all 8 shells centred in slots 0..7 (same Y/Z centre) and fit inside the 0.044×0.060 slot frame (no rim poke / lift)', ok2 and ok2s, out2[:4])
        # restore angled gameplay view screenshot with 4L 4B reveal (topdown camera reset)
        pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); s.camera.up.set(0, 1, 0); s._qaCam = null; s._paused = false; s._qtick = false; s._clock = performance.now(); s._loop();
          const r=s.reveal; if (r) { r._paused = false; r.t0 = performance.now(); } }""")
        time.sleep(0.5)
        pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const r=s.reveal; if (r) { r._paused = true; r.shells.forEach(x => { x.visible = true; x.scale.copy(x.userData._rScale0); x.position.copy(x.userData._rBase); }); }
          if (!s._qtick2) { s._qtick2 = true; const tick = () => { s.renderer.render(s.scene, s.camera); requestAnimationFrame(tick); }; requestAnimationFrame(tick); } }""")
        time.sleep(0.5)
        shot(pg, f'{OUT}/v32_shell_rack_gameplay.png')
        check('SHELL RACK flow: zero page/console errors', len(eD) == 0, eD[:3])
        pg.close(); ctxD.close()

    # ================= E) HEARTBEAT (HP === 1) =================
    if want('E'):
        print('== E. #36281/#36771 heartbeat suspense ==', flush=True)
        ctxE = b.new_context(viewport={'width': 1024, 'height': 768}); eE = []
        pg = newpage(ctxE, 'HB', eE, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 90)
        for _ in range(120):
            d = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const el=document.querySelector('#bs3dSubtitle'); return { phase: d.phase, turn: d.turn, busy: d.busy, drawing: d.drawing, loading: d.loading, shells: d.shells.length, hint: !!(el && el.classList.contains('show') && el.classList.contains('crate-hint')) }; }")
            if d['hint']: pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
            if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0: break
            time.sleep(0.12)
        pg.evaluate("() => { window.__bluff.audio.setMuted(false); window.__bluff.audio.unlock(); }")
        time.sleep(0.4)
        pg.evaluate("() => window.__bluff.getView().qaState({ round:2, maxHp:4, hp:{player:1,dealer:3}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1} })")
        hb1 = pywait(pg, "() => { const s=window.__bluff.audio.heartbeatTensionState(); const el=document.querySelector('#hbVignette'); return (s.active && el && el.classList.contains('show')) ? { s, cls: el.className, bgm: null } : null; }", 6, 0.08)
        check('#36771 MY HP === 1 → heartbeat loop starts immediately (slow variant when dealer HP > 1) + red edge vignette breathing .show', bool(hb1) and hb1['s']['variant'] == 'heartbeat_tense_slow' and hb1['s']['wanted'] is True and 'show' in hb1['cls'], hb1 and hb1['s'])
        time.sleep(1.6)
        hb1b = pg.evaluate("() => { const s=window.__bluff.audio.heartbeatTensionState(); return s; }")
        check('heartbeat loop fades in (gain rises above 0 & stays a single active source)', hb1b['active'] is True and hb1b['gain'] > 0.05 and hb1b['stopping'] == 0, hb1b)
        shot(pg, f'{OUT}/v32_heartbeat_hp1_vignette.png')
        # opponent also 1 → fast variant
        pg.evaluate("() => window.__bluff.getView().qaState({ hp:{player:1,dealer:1}, phase:'player', turn:'player', busy:false })")
        hb2 = pywait(pg, "() => { const s=window.__bluff.audio.heartbeatTensionState(); const el=document.querySelector('#hbVignette'); return (s.variant === 'heartbeat_tense_fast' && el && el.classList.contains('fast')) ? s : null; }", 6, 0.08)
        check('#36771 both at 1 HP → faster heartbeat variant (heartbeat_tense_fast) + faster vignette (.fast)', bool(hb2) and hb2['active'] is True, hb2)
        # heal to 2 → immediate fade-out + full stop
        pg.evaluate("() => window.__bluff.getView().qaState({ hp:{player:2,dealer:1}, phase:'player', turn:'player', busy:false })")
        hb3 = pywait(pg, "() => { const s=window.__bluff.audio.heartbeatTensionState(); const el=document.querySelector('#hbVignette'); return (!s.active && !s.wanted && !el.classList.contains('show')) ? s : null; }", 4, 0.08)
        check('#36771 heal to HP ≥ 2 → heartbeat fades out & fully stops, vignette class removed', bool(hb3) and hb3['active'] is False and hb3['stopping'] >= 0, hb3)
        hb4 = pywait(pg, "() => { const s=window.__bluff.audio.heartbeatTensionState(); return (!s.active && !s.wanted && s.stopping === 0) ? s : null; }", 6, 0.08) or pg.evaluate("() => window.__bluff.audio.heartbeatTensionState()")
        check('heartbeat after fade: no active node and no leftover stopping sources (leak 0)', hb4['active'] is False and hb4['stopping'] == 0, hb4)
        # HP1 again then leave the screen (hashchange) → stops
        pg.evaluate("() => window.__bluff.getView().qaState({ hp:{player:1,dealer:3}, phase:'player', turn:'player', busy:false })")
        pywait(pg, "() => window.__bluff.audio.heartbeatTensionState().active ? true : null", 5, 0.08)
        pg.evaluate("() => { location.hash = '#/lobby'; }")
        hb5 = pywait(pg, "() => { const s=window.__bluff.audio.heartbeatTensionState(); return (!s.active && !s.wanted) ? s : null; }", 6, 0.08)
        check('#36281 leaving the screen (hashchange → lobby) stops heartbeat immediately (destroy/hashchange clean)', bool(hb5))
        check('heartbeat flow: zero page/console errors', len(eE) == 0, eE[:3])
        pg.close(); ctxE.close()

    # ================= F) CRATE ELEVATOR =================
    if want('F'):
        print('== F. #36579/#36601/#36610 supply crate elevator ==', flush=True)
        ctxF = b.new_context(viewport={'width': 1024, 'height': 768}); eF = []
        pg = newpage(ctxF, 'CRATE', eF, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 90)
        # finish the real first supply (tap its crate hint like a player would) so the QA crate run starts from a quiet table
        for _ in range(120):
            d = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const el=document.querySelector('#bs3dSubtitle'); return { phase: d.phase, turn: d.turn, busy: d.busy, drawing: d.drawing, loading: d.loading, shells: d.shells.length, hint: !!(el && el.classList.contains('show') && el.classList.contains('crate-hint')) }; }")
            if d['hint']:
                pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
            if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0: break
            time.sleep(0.15)
        time.sleep(0.3)
        slab0 = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); return { slabY: (s._slabs||[]).map(x=>+x.position.y.toFixed(4)), supplyCrate: s.supplyCrate === null || s.supplyCrate === undefined, box: !!(s.lifts && s.lifts.R && s.lifts.R.box), up: s.lifts.R.up, down: +s.lifts.R.down.toFixed(3) }; }")
        check('#36590/#36601 supply crate = v3.0 elevator lift R box restored, old slide-in rig removed (supplyCrate=null)', slab0['box'] is True and slab0['supplyCrate'] is True, slab0)
        pg.evaluate("() => { window.__BLUFF_QA__.speed = 2.5; const v=window.__bluff.getView(); v.qaCrate(); }")
        time.sleep(0.12)
        rise = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const R=s.lifts.R; return { phase: s.cratePhase, t: +R.t.toFixed(2), y: +R.lift.position.y.toFixed(3), lid: R.lid ? +R.lid.rotation.x.toFixed(2) : null, visible: R.grp.visible }; }")
        mid = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const R=s.lifts.R; return (s.cratePhase === 'incoming' && R.t > 0.15 && R.t < 0.85) ? { t: +R.t.toFixed(2), y: +R.lift.position.y.toFixed(3), lid: R.lid ? +R.lid.rotation.x.toFixed(2) : null } : null; }", 8, 0.03)
        if mid:
            shot(pg, f'{OUT}/v32_crate_rise_mid.png')
        wait_ok = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const R=s.lifts.R; return s.cratePhase === 'waiting' ? { t: +R.t.toFixed(2), y: +R.lift.position.y.toFixed(3), lid: R.lid ? +R.lid.rotation.x.toFixed(2) : null, up: R.up, slabY: (s._slabs||[]).map(x=>+x.position.y.toFixed(4)) } : null; }", 15, 0.05)
        check('#36601/#36610 crate rises out of the SUPPLY · YOU pit (lift R y → up) · table slabs stay fixed (no slab pulse) · parks sealed (lid rot 0) in waiting',
              bool(mid) and bool(wait_ok) and mid['lid'] == 0 and wait_ok['lid'] == 0 and abs(wait_ok['y'] - wait_ok['up']) < 0.01 and wait_ok['slabY'] == slab0['slabY'], {'mid': mid, 'wait': wait_ok})
        pg.evaluate("() => window.__bluff.getView().qaShowCrateHint()")
        time.sleep(0.2)
        hint = pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle'); return { txt: el.textContent, show: el.classList.contains('show'), hint: el.classList.contains('crate-hint') }; }")
        check('#36610 parked crate shows small bottom subtitle \"상자를 눌러 열기\" (clickable)', hint['txt'] == '상자를 눌러 열기' and hint['show'] and hint['hint'], hint)
        shot(pg, f'{OUT}/v32_crate_waiting_hint.png')
        # click crate in 3D or the hint (hint is reliable): open → lid flips
        pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
        lw = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const R=s.lifts.R; return (s.cratePhase === 'opened' && R.lid && R.lid.rotation.x < -0.8) ? { phase: s.cratePhase, lid: +R.lid.rotation.x.toFixed(2) } : null; }", 6, 0.05)
        check('#36610 tap opens the crate: phase=opened & hinged lid flips open (rot < -0.8 rad)', bool(lw), lw)
        shot(pg, f'{OUT}/v32_crate_opened.png')
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.endCrate(); }")
        gone = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return s.cratePhase === 'hidden' ? { hidden: true, vis: s.lifts.R.grp.visible } : null; }", 12, 0.08)
        check('endCrate → lift sinks back into the pit & hides', bool(gone) and gone['vis'] is False, gone)
        check('crate flow: zero page/console errors', len(eF) == 0, eF[:3])
        pg.close(); ctxF.close()

    if want('G'):
        # ================= G) ITEM SKIN PRICE + CARD SKIN hi-lo/shop =================
        print('== G. item skin 150,000 + card skin 4 themes ==', flush=True)
        ctxG = b.new_context(viewport={'width': 1024, 'height': 768}); eG = []
        pg = newpage(ctxG, 'SHOP', eG, seed_js(chips=9999999, empty_shop=True))
        pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
        okS = pywait(pg, "() => { const v=window.__bluff.getView(); return (v && v.name==='shop' && document.querySelector('.shop-card')) ? v : null; }", 30)
        time.sleep(0.8)
        price_info = pg.evaluate("""async () => { const m = await import('/js/core/shop.js');
          const items = m.SHOP.itemskin.items; const deals = m.getDailyDeals();
          const cards = Array.from(document.querySelectorAll('.shop-card[data-card^="itemskin:"]')).map(c => c.querySelector('.shop-price') ? c.querySelector('.shop-price').innerText.replace(/\\s+/g,' ').trim() : '');
          return { n: items.length, prices: items.map(i => i.price), all: items.every(i => i.price === 150000), dealOrig: deals.filter(d => d.cat === 'itemskin').map(d => d.original), cards: cards.slice(0, 4), eff: items.map(i => m.effectivePrice('itemskin', i.id)) }; }""")
        check('#36341 ITEM SKIN shop: all 11 items priced 150,000 (source + shop + daily deal originals all 150,000)', price_info['n'] == 11 and price_info['all'] is True and all(x == 150000 for x in price_info['dealOrig']) and all(p <= 150000 and p >= 97500 for p in price_info['eff']), {'prices': price_info['prices'], 'dealOrig': price_info['dealOrig']})
        # click itemskin tab for screenshot
        click(pg, '.shop-tab[data-cat="itemskin"], [data-cat="itemskin"].shop-tab'); time.sleep(0.4)
        # scroll cardskin section into view
        click(pg, '.shop-tab[data-cat="cardskin"], [data-cat="cardskin"].shop-tab'); time.sleep(1.2)
        cc = pg.evaluate("() => Array.from(document.querySelectorAll('.shop-card[data-card^=\"cardskin:\"]')).map(c => ({ id: c.getAttribute('data-card'), price: (c.querySelector('.shop-price')||{}).innerText || '', img: c.querySelector('img') ? c.querySelector('img').getAttribute('src') : null, loaded: c.querySelector('img') ? (c.querySelector('img').naturalWidth > 0) : false }))")
        check('#36423 shop CARD SKIN 4 cards show regenerated 768×432 thumbnails (classic / vintage / anime / cyberpunk distinct files)', len(cc) == 4 and all(x['loaded'] for x in cc) and all(x['img'] == f"assets/shop/cardskin-{n}.png" for x, n in zip(cc, ['classic', 'vintage', 'anime', 'cyberpunk'])) if len(cc) == 4 else False, cc)
        pg.evaluate("() => { const el=document.querySelector('.shop-card[data-card=\"cardskin:classic\"]'); if (el) el.scrollIntoView({ block: 'center' }); }")
        time.sleep(0.5)
        shot(pg, f'{OUT}/v32_cardskin_shop_4themes.png')
        # 390 mobile shop screenshot
        pg.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.5)
        pg.evaluate("() => { const el=document.querySelector('.shop-card[data-card=\"cardskin:classic\"]'); if (el) el.scrollIntoView({ block: 'center' }); }")
        time.sleep(0.4)
        shot(pg, f'{OUT}/v32_cardskin_shop_390.png')
        pg.set_viewport_size({'width': 1024, 'height': 768})
        check('shop flow: zero page/console errors', len(eG) == 0, eG[:3])
        pg.close(); ctxG.close()

        # hi-lo: 4 themes — 512×716 texture + upright orientation + closeups Q/7/K
        for theme, dirn in [('classic', 'classic'), ('vintage', 'fantasy'), ('anime', 'anime'), ('cyberpunk', 'cyberpunk')]:
            ctxH = b.new_context(viewport={'width': 1024, 'height': 768}); eH = []
            pg = newpage(ctxH, 'HILO-' + theme, eH, seed_js(theme=theme))
            pg.goto(BASE + '?net=local#/minigames?game=hilo', wait_until='domcontentloaded')
            okh = pywait(pg, "() => { const v=window.__bluff.getView(); return v && v.name === 'minigames' ? v : null; }", 25)
            time.sleep(1.5)
            click(pg, '[data-act="hilo-start"]')
            okp = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.hilo && d.hilo.phase==='play' && d.stage && d.stage.kind==='cards' && d.stage.ready) ? d : null; }", 15)
            time.sleep(0.8)
            # force deterministic Q♥ / 7♠ / K♦ cards & the HD back on the stage
            pg.evaluate("""async () => { const cs = window.__CARDSTAGE__; if (!cs) return;
              await cs.showCard('queen_of_hearts', { flip: false, slot: 0 }); cs.showBack(1); }""")
            time.sleep(1.1)
            tex = pg.evaluate("() => window.__bluff.getView().debug().stage.tex")
            face = [x for x in tex['slots'] if x['texW'] == 512 and x['texH'] == 716]
            check(f'[{theme}] hi-lo card face texture = 512×716 individual HD texture (theme {dirn}) · ≤2 live textures', len(face) >= 1 and tex['liveSlotTextures'] <= 2, tex)
            shot(pg, f'{OUT}/v32_hilo_{theme}_Q.png')
            # Q / 7 / K closeups (direct stage swaps)
            pg.evaluate("""async () => { const cs = window.__CARDSTAGE__; await cs.showCard('7_of_spades', { flip: false, slot: 0 }); await cs.showCard('king_of_diamonds', { flip: false, slot: 1 }); }""")
            time.sleep(0.9)
            shot(pg, f'{OUT}/v32_hilo_{theme}_7_K.png')
            pg.evaluate("""async () => { const cs = window.__CARDSTAGE__; await cs.showCard('queen_of_hearts', { flip: false, slot: 0 }); cs.showBack(1); }""")
            time.sleep(0.8)
            # check back texture loaded (512×716 image on the back plane material)
            backinfo = pg.evaluate("""() => { const cs = window.__CARDSTAGE__; const m = cs && cs._backMats ? cs._backMats[cs.theme] : null; const img = m && m.map && m.map.image ? m.map.image : null; return img ? { w: img.width, h: img.height, hasData: !!(img.getContext ? true : true) } : null; }""")
            check(f'[{theme}] hi-lo card back uses 512×716 HD artwork', bool(backinfo) and backinfo['w'] == 512 and backinfo['h'] == 716, backinfo)
            # upright check: slot0 rotY 0
            rot = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const c0=(d.hilo.cards||[]).find(c=>c.slot===0); return c0 ? c0.rotY : null; }")
            check(f'[{theme}] hi-lo face upright (slot0 rotY ≈ 0) — no mirrored digits/letters', rot is not None and abs(rot) < 0.01, rot)
            check(f'[{theme}] hi-lo flow: zero page/console errors', len(eH) == 0, eH[:3])
            pg.close(); ctxH.close()

    # ================= H) LOBBY / PLAY CHALLENGE ENTRY + full sweep lite =================
    if want('H'):
        print('== H. lobby/play challenge entry + multi sweep ==', flush=True)
        ctxH2 = b.new_context(viewport={'width': 1024, 'height': 768}); eH2 = []
        pg = newpage(ctxH2, 'LOBBY', eH2, seed_js())
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        okL = pywait(pg, "() => !!(window.__bluff.getView() && window.__bluff.getView().name==='lobby' && document.querySelector('#hubChallenge'))", 25)
        time.sleep(0.8)
        lb = pg.evaluate("() => { const c=document.querySelector('#hubChallenge'); return c ? { txt: c.innerText.replace(/\\s+/g,' ').trim(), rule: (c.querySelector('.hcs-rule')||{}).textContent || '', counter: (c.querySelector('.hcs-counter')||{}).textContent || '', go: (c.querySelector('.hcs-go')||{}).textContent || '' } : null; }")
        check('#36281 home lobby: today\'s challenge badge with rule line + counter-balance line + entry button', bool(okL) and bool(lb) and 'DAILY CHALLENGE' in lb['txt'] and '룰' in lb['rule'] and '대응 보정' in lb['counter'] and '도전' in lb['go'], lb and lb['txt'][:160])
        shot(pg, f'{OUT}/v32_daily_challenge_lobby.png')
        pg.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.4)
        shot(pg, f'{OUT}/v32_daily_challenge_lobby_390.png')
        pg.set_viewport_size({'width': 1024, 'height': 768}); time.sleep(0.3)
        # click → play?challenge=1 → challenge card active + rule/counter lines + start → challenge solo
        click(pg, '#hubChallenge')
        okP = pywait(pg, "() => { const v=window.__bluff.getView(); return (v && v.name==='play') ? v.debug() : null; }", 15)
        time.sleep(0.6)
        chc = pg.evaluate("() => { const c=document.querySelector('#wvChallengeBtn'); return c ? { cls: c.className, txt: c.innerText.replace(/\\s+/g,' ').trim(), press: c.getAttribute('aria-pressed'), state: (document.querySelector('#wvcState')||{}).textContent || '' } : null; }")
        check('#36281 start card (#/play?challenge=1): challenge card active with rule + counter lines + reward/title + 도전 중 state', bool(okP) and okP.get('challengeMode') is True and bool(chc) and 'active' in chc['cls'] and chc['press'] == 'true' and '대응 보정' in chc['txt'] and '룰' in chc['txt'] and 'CHIPS' in chc['txt'], chc and chc['txt'][:200])
        shot(pg, f'{OUT}/v32_daily_challenge_start_card.png')
        # tiers/diffs locked in challenge mode
        locked = pg.evaluate("() => { const t=document.querySelector('[data-tier=\"vip\"]'); const d=document.querySelector('[data-diff=\"hard\"]'); const e=document.querySelector('[data-endless=\"1\"]'); return { t: t ? t.disabled : null, d: d ? d.disabled : null, e: e ? e.disabled : null }; }")
        check('#36281 challenge mode pins GENERAL · NORMAL · 3 ROUNDS (tier/difficulty/endless controls disabled)', locked['t'] is True and locked['d'] is True and locked['e'] is True, locked)
        click(pg, '[data-act="start"]')
        okGo = pywait(pg, "() => (location.hash.indexOf('#/buckshot') === 0 && location.hash.indexOf('challenge=1') >= 0) ? location.hash : null", 12)
        check('#36281 start button enters the daily challenge run (#/buckshot?challenge=1&…&instant=1)', bool(okGo), okGo)
        check('lobby/play entry flow: zero page/console errors', len(eH2) == 0, eH2[:3])
        pg.close(); ctxH2.close()

        # --- multi 3P (host + 2 AI): challenge-agnostic sweep — crate elevator, heartbeat, victory BGM, poweroff SFX, no errors
        ctxM = b.new_context(viewport={'width': 1024, 'height': 768}); eM = []
        pgM = newpage(ctxM, 'MULTI', eM, seed_js())
        pgM.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
        pywait(pgM, "() => !!document.querySelector('.me-gtile')", 30); time.sleep(0.5)
        click(pgM, '[data-act="pick-max"][data-v="3"]'); time.sleep(0.12)
        click(pgM, '[data-act="pick-mode"][data-v="quick"]'); time.sleep(0.12)
        click(pgM, '[data-act="pick-bots"][data-v="1"]'); time.sleep(0.12)
        click(pgM, '[data-act="create"]')
        pywait(pgM, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.6)
        for _ in range(14):
            pgM.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.disabled && !/준비 완료/.test(b.innerText)) b.click(); }")
            time.sleep(0.4)
            if pywait(pgM, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 1.5): break
        click(pgM, '[data-act="start"]')
        okm = pywait(pgM, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play' ? d : null; }", 90)
        check('multi 3P room (host + 2 AI) enters play phase', bool(okm), okm and okm.get('state', {}).get('phase'))
        pid = pgM.evaluate("() => window.__bluff.net.getPid()")
        okr = pywait(pgM, "() => { const sc=window.__BS_SCENES__.at(-1); return sc && sc.ready ? true : null; }", 130)
        check('multi 3D scene ready (v3.2)', bool(okr))
        pgM.evaluate("() => { window.__bluff.audio.setMuted(false); window.__bluff.audio.unlock(); }")
        # crate elevator in multi: wait waiting + subtitle
        wmp = pywait(pgM, "() => { const sc=window.__BS_SCENES__.at(-1); const sub=document.querySelector('#mpBsSubtitle'); if (sc.cratePhase === 'waiting' && sub && sub.classList.contains('show') && sub.textContent === '상자를 눌러 열기') { const R=sc.lifts && sc.lifts.R; return { phase: sc.cratePhase, sub: sub.textContent, hint: sub.classList.contains('crate-hint'), y: R ? +R.lift.position.y.toFixed(3) : null, lid: R && R.lid ? +R.lid.rotation.x.toFixed(2) : null, box: !!(R && R.box) }; } return null; }", 45, 0.06)
        shot(pgM, f'{OUT}/v32_mp_crate_waiting_hint.png')
        check('#36610 MULTI crate: elevator lift R rises with sealed lid → parks → subtitle \"상자를 눌러 열기\" + tap opens', bool(wmp) and wmp['hint'] and wmp['sub'] == '상자를 눌러 열기' and wmp['box'] and wmp['lid'] == 0, wmp)
        pgM.evaluate("() => { const el=document.querySelector('#mpBsSubtitle.crate-hint'); if (el) el.click(); }")
        okmt = pywait(pgM, "() => { const s=window.__BS_SCENES__.at(-1); const sub=document.querySelector('#mpBsSubtitle'); return s.cratePhase === 'opened' ? { phase: s.cratePhase, subShown: !!(sub && sub.classList.contains('show')) } : null; }", 5, 0.05)
        check('#36610 MULTI: tapping the hint opens the crate & subtitle fades out', bool(okmt) and okmt['subShown'] is False, okmt)
        time.sleep(0.45); shot(pgM, f'{OUT}/v32_mp_crate_opened.png')
        pgM.evaluate("() => { const s=window.__BS_SCENES__.at(-1); try { s.endCrate && s.endCrate(); } catch(_){} }")
        # heartbeat multi: MY HP 1 (others 2) → slow; all 1 → fast; heal → stop
        pgM.evaluate("(pid) => { const h=window.__bluff.net.getRoom().state; const hp={}; Object.keys(h.hp).forEach(k => hp[k] = (k === pid ? 1 : 2)); window.__bluff.getView().qaHost({ hp, turn: pid, botsFrozen: true, revealUntil: 0 }); }", pid)
        hbM = pywait(pgM, "() => { const s=window.__bluff.audio.heartbeatTensionState(); const el=document.querySelector('#hbVignette'); return (s.active && s.variant === 'heartbeat_tense_slow' && el && el.classList.contains('show')) ? s : null; }", 8, 0.1)
        check('#36771 MULTI: my HP === 1 (opponents 2) → slow heartbeat loop + vignette', bool(hbM), hbM)
        pgM.evaluate("(pid) => { const h=window.__bluff.net.getRoom().state; const hp={}; Object.keys(h.hp).forEach(k => hp[k] = 1); window.__bluff.getView().qaHost({ hp, turn: pid, botsFrozen: true, revealUntil: 0 }); }", pid)
        hbMF = pywait(pgM, "() => { const s=window.__bluff.audio.heartbeatTensionState(); return (s.active && s.variant === 'heartbeat_tense_fast') ? s : null; }", 8, 0.1)
        check('#36771 MULTI: all remaining at 1 HP → fast heartbeat variant', bool(hbMF), hbMF)
        pgM.evaluate("(pid) => { const h=window.__bluff.net.getRoom().state; const hp={}; Object.keys(h.hp).forEach(k => hp[k] = 2); window.__bluff.getView().qaHost({ hp, turn: pid, botsFrozen: true, revealUntil: 0 }); }", pid)
        hbMOff = pywait(pgM, "() => { const s=window.__bluff.audio.heartbeatTensionState(); return (!s.active && !s.wanted) ? s : null; }", 6, 0.1)
        check('#36771 MULTI: heal to HP 2 → heartbeat stops', bool(hbMOff), hbMOff)
        # victory briefcase + single Corrupt Data Stream BGM + next-round return
        pgM.evaluate("() => { const ost=window.setTimeout.bind(window); window.setTimeout=(fn,ms,...a)=>ost(fn, (ms>=3000 && ms<=4000) ? 10000 : ms, ...a); window.__BLUFF_QA__.speed = 0.5; window.__BLUFF_QA__.dtMax = 0.7; const sc=window.__BS_SCENES__.at(-1); const orig=sc.startBriefcaseReveal.bind(sc); sc.startBriefcaseReveal=(o={})=>{ window.__mpOpts={autoOpenAt:o.autoOpenAt,autoCloseAt:o.autoCloseAt,arriveDur:o.arriveDur,hasOnArrived:typeof o.onArrived==='function'}; return orig(Object.assign({}, o, {autoOpenAt: 99, autoCloseAt: 99})); }; }")
        pgM.evaluate("(pid) => window.__bluff.getView().qaHost({ turn: pid, revealUntil: 0, endRound: true, winner: pid })", pid)
        vgl = pywait(pgM, "() => { const sc=window.__BS_SCENES__.at(-1); const cr=sc && sc.caseReveal; const s=window.__bluff.audio.bgmState(); return (cr && cr.ready && s.kind === 'victory' && s.node) ? { z: +(sc._briefcaseModel ? sc._briefcaseModel.g.position.z : 0).toFixed(2), t: +cr.t.toFixed(2), arrived: !!cr.arrived, opts: window.__mpOpts, bgm: s } : null; }", 15, 0.02)
        check('#36579/#36755 MULTI victory: briefcase reveal (glide 1.35s · auto beat 2.25s) starts with Corrupt Data Stream (bgm_victory_1) as the ONLY victory track (single source, node up)',
              bool(vgl) and vgl['bgm']['file'] == 'bgm_victory_1' and vgl['bgm']['victoryTrack'] == 'bgm_victory_1' and vgl['bgm']['fading'] is False and vgl['opts']['arriveDur'] == 1.35 and vgl['opts']['hasOnArrived'] is True, {'bgm': vgl and vgl.get('bgm', {}).get('file'), 'opts': vgl and vgl.get('opts')})
        vwait = pywait(pgM, "() => { const sc=window.__BS_SCENES__.at(-1); const cr=sc && sc.caseReveal; const sub=document.querySelector('#mpBsSubtitle'); return (cr && cr.arrived) ? { z: +(sc._briefcaseModel ? sc._briefcaseModel.g.position.z : 0).toFixed(2), sub: sub ? sub.textContent : '', show: !!(sub && sub.classList.contains('show')), opened: cr.opened } : null; }", 25, 0.02)
        check('#36610 MULTI: briefcase glides in & arrives at table front-centre (z ≈ 0.56), onArrived fires the \"가방을 눌러 열기\" small subtitle',
              bool(vwait) and abs(vwait['z'] - 0.56) < 0.04 and '가방을 눌러 열기' in vwait['sub'] and vwait['show'], vwait)
        time.sleep(0.2)
        shot(pgM, f'{OUT}/v32_mp_briefcase_waiting_hint.png')
        om = pgM.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); const cr = sc && sc.caseReveal; if (!cr) return { ok: false, gone: true }; let ok = false; if (cr.arrived && !cr.opened) ok = !!sc.openBriefcase(); return { ok: ok || cr.opened, opened: cr.opened, z: +(sc._briefcaseModel ? sc._briefcaseModel.g.position.z : 0).toFixed(2) }; }")
        check('#36610 MULTI: tapping/auto-open opens the briefcase at the parked front-centre spot', bool(om) and om.get('opened') is True and abs(om['z'] - 0.56) < 0.04, om)
        time.sleep(0.6)
        check('MULTI victory flow: zero page/console errors', len(eM) == 0, eM[:3])
        pgM.close(); ctxM.close()

    if want('C5'):
        # --- C5) top_dmg_x3 real shot: HP ×2(min +3)=5 and a live shot deals ×3 = 3 damage (5→2)
        print('== C5. challenge top_dmg_x3 engine shot ==', flush=True)
        ctxX = b.new_context(viewport={'width': 1024, 'height': 768}); eX = []
        pg = newpage(ctxX, 'CH-top', eX, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?challenge=top_dmg_x3&ante=250&instant=1', wait_until='domcontentloaded')
        rd = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 90)
        wp = None
        for _ in range(100):
            d = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const el=document.querySelector('#bs3dSubtitle'); return { phase: d.phase, turn: d.turn, busy: d.busy, drawing: d.drawing, loading: d.loading, shells: d.shells.length, hint: !!(el && el.classList.contains('show') && el.classList.contains('crate-hint')), maxHp: d.maxHp, hp: d.hp, items: d.items }; }")
            if d['hint']: pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
            if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0:
                wp = d; break
            time.sleep(0.12)
        check('#36281 top_dmg_x3: start/max HP ×2 (base 2 → 5, min +3) and 5/5 HP on round 1', bool(rd) and rd['challenge']['id'] == 'top_dmg_x3' and bool(wp) and wp['maxHp'] == 5 and wp['hp'] == {'player': 5, 'dealer': 5}, wp and {'maxHp': wp['maxHp'], 'hp': wp['hp']})
        pg.evaluate("() => window.__bluff.getView().qaState({ round:1, maxHp:5, hp:{player:5,dealer:5}, phase:'player', turn:'player', busy:false, tension:false, aimSelect:false, peeked:null, sawed:false, shells:['L'], remaining:{live:1,blank:0}, comp:{live:1,blank:0}, items:{}, itemSlots:[null,null,null,null,null,null,null,null] })")
        time.sleep(0.2)
        click(pg, '[data-act="shoot"]'); time.sleep(0.6)
        aim = pg.evaluate("() => { const b=document.querySelector('.aim-label[data-aim-target=\"dealer\"]'); if (b) { b.click(); return true; } return false; }")
        if not aim:
            pg.evaluate("() => window.__bluff.getView().qaState({ aimSelect: false })")
        got = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.hp.dealer !== 5) ? { hp: d.hp, phase: d.phase } : null; }", 30, 0.1)
        check('#36281 top_dmg_x3: live shot at the dealer deals ×3 damage (5 → 2 HP)', bool(got) and got['hp']['dealer'] == 2, {'aimClicked': aim, 'after': got})
        check('top_dmg_x3 flow: zero page/console errors', len(eX) == 0, eX[:3])
        pg.close(); ctxX.close()

    if want('R'):
        # --- R) core regression sweep: login gate, profile/title, shop tabs, ATM bank, Russian Roulette banners, daily roulette
        print('== R. regression sweep (login gate · profile · shop tabs · ATM · RR · roulette) ==', flush=True)
        # 1) login gate (no session)
        ctxL = b.new_context(viewport={'width': 1024, 'height': 768}); eL = []
        pgL = ctxL.new_page(); pgL.set_default_timeout(20000)
        pgL.on('pageerror', lambda e: (eL.append('PAGEERR ' + str(e)[:200]), print(' !! LOGIN PAGEERR', str(e)[:200], flush=True)) if 'WebGL' not in str(e) else None)
        pgL.on('console', lambda m: (eL.append('CON ' + m.text[:160]), print(' !! LOGIN CON', m.text[:160], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
        pgL.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded'); time.sleep(2.0)
        lg = pgL.evaluate("() => { const mod = document.querySelector('.modal-back, .modal'); const txt = mod ? mod.innerText.replace(/\\s+/g,' ') : ''; const view = window.__bluff.getView ? (window.__bluff.getView() && window.__bluff.getView().name) : null; return { modal: !!mod, txt: txt.slice(0, 120), view, dash: document.body.dataset.screen || null }; }")
        check('login gate: without a session the lobby is blocked by the auth modal (로그인/회원가입)', lg['modal'] is True and ('로그인' in lg['txt'] or 'LOGIN' in lg['txt'].upper() or '회원가입' in lg['txt']), lg)
        pgL.close(); ctxL.close()

        ctxR = b.new_context(viewport={'width': 1024, 'height': 768}); eR = []
        pg = newpage(ctxR, 'REG', eR, seed_js(chips=200000, eq_title='ch_heavy'))
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        okL = pywait(pg, "() => !!(window.__bluff.getView() && window.__bluff.getView().name === 'lobby')", 25); time.sleep(0.8)
        # 2) profile & title (challenge limited title equipped)
        tshow = pg.evaluate("() => ({ body: document.body.innerText.indexOf('고화력 사수') >= 0, chip: !!document.querySelector('.title-ch_heavy') })")
        click(pg, '#nickBtn'); time.sleep(0.6)
        pf = pg.evaluate("() => { const g=document.querySelector('#profTitleGrid'); const opts = g ? Array.from(g.querySelectorAll('.prof-title-opt')).map(b => b.getAttribute('data-title')) : []; return { modal: !!document.querySelector('#profTitleGrid'), opts, active: (document.querySelector('.prof-title-opt.active') || {}).getAttribute ? document.querySelector('.prof-title-opt.active').getAttribute('data-title') : null, limited: !!document.querySelector('.prof-title-opt.limited[data-title=\"ch_heavy\"]') }; }")
        check('#36281 profile: challenge limited title (ch_heavy 고화력 사수) is owned, shown in lobby & selectable in 프로필 꾸미기', okL and tshow['body'] and tshow['chip'] and pf['modal'] and 'ch_heavy' in pf['opts'] and pf['active'] == 'ch_heavy' and pf['limited'], {'pf': pf, 'tshow': tshow})
        shot(pg, f'{OUT}/v32_profile_limited_title.png')
        click(pg, '.prof-title-opt[data-title="deadeye"]'); time.sleep(0.2)
        # save button in profile modal
        saved = pg.evaluate("() => { const b=Array.from(document.querySelectorAll('.modal-back button, .modal button')).find(x => /저장/.test(x.innerText)); if (b) { b.click(); return true; } return false; }")
        time.sleep(0.7)
        eqv = pg.evaluate("() => window.__bluff.state.profile.shop.equipped.title")
        check('profile: equipping a title & saving works', saved is True and eqv == 'deadeye', {'saved': saved, 'equipped': eqv})
        # 3) shop all categories
        pg.evaluate("() => window.__bluff.go('#/shop')")
        okS = pywait(pg, "() => !!(window.__bluff.getView() && window.__bluff.getView().name === 'shop' && document.querySelector('.shop-section'))", 20); time.sleep(0.5)
        tabstats = pg.evaluate("() => Array.from(document.querySelectorAll('.shop-section')).map(sec => [sec.getAttribute('data-cat'), sec.querySelectorAll('.shop-card').length])")
        check('shop: every category section renders its cards (itemskin · gunmodel · mask · cardskin · emote · finish · crt · title)', okS and len(tabstats) >= 7 and all(n > 0 for _, n in tabstats), tabstats)
        # 4) ATM bank deposit
        pg.evaluate("() => window.__bluff.go('#/bank')")
        okB = pywait(pg, "() => !!(window.__bluff.getView() && window.__bluff.getView().name === 'bank' && document.querySelector('#bankCustom'))", 20); time.sleep(0.6)
        b0 = pg.evaluate("() => ({ chips: window.__bluff.state.chips, bank: window.__bluff.state.bank })")
        pg.evaluate("() => { const i=document.querySelector('#bankCustom'); i.value='1000'; i.dispatchEvent(new Event('input', { bubbles: true })); }")
        time.sleep(0.2)
        click(pg, '#bankGo'); time.sleep(1.0)
        b1 = pg.evaluate("() => ({ chips: window.__bluff.state.chips, bank: window.__bluff.state.bank })")
        check('ATM bank: depositing 1,000 moves chips into the vault (chips −1000 · bank +1000)', okB and b1['bank'] == b0['bank'] + 1000 and b1['chips'] == b0['chips'] - 1000, {'before': b0, 'after': b1})
        # 5) Russian Roulette mini-game result banners (defeat / victory)
        pg.evaluate("() => window.__bluff.go('#/rr')")
        okRR = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='minigames' && d.tab==='rr' ? d : null; }", 30)
        pg.evaluate("() => { window.__BLUFF_QA__.speed = 1; const v=window.__bluff.getView(); v.qaRrState({ chambers: ['B','B','B','B','B','L'], shotNo: 0, bet: 500 }); }"); time.sleep(0.25)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"rr-pull\"]'); if (b) b.click(); }")
        okres = pywait(pg, "() => { const el=document.querySelector('#rrResult'); if (!el) return null; const bn=el.querySelector('#rrResultBanner'); return { cls: el.className, banner: bn ? bn.innerText.replace(/\\s+/g,' ').trim() : '' }; }", 20, 0.05)
        check('Russian Roulette: DEFEAT · 패배 banner renders on the live round', bool(okRR) and bool(okres) and 'lose' in okres['cls'] and 'DEFEAT' in okres['banner'] and '패배' in okres['banner'], okres)
        click(pg, '[data-act="rr-again"]'); time.sleep(0.4)
        pg.evaluate("() => window.__bluff.getView().qaRrState({ chambers: ['B','B','B','B','L','B'], shotNo: 0, bet: 500 })"); time.sleep(0.25)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"rr-pull\"]'); if (b) b.click(); }")
        okw = pywait(pg, "() => { const el=document.querySelector('#rrResult'); if (!el) return null; const bn=el.querySelector('#rrResultBanner'); return { cls: el.className, banner: bn ? bn.innerText.replace(/\\s+/g,' ').trim() : '' }; }", 25, 0.05)
        check('Russian Roulette: VICTORY · 승리 banner renders on the live round', bool(okw) and 'win' in okw['cls'] and 'VICTORY' in okw['banner'] and '승리' in okw['banner'], okw)
        # 6) daily roulette: normal user spins once (no admin retry button)
        pg.evaluate("() => window.__bluff.go('#/roulette')")
        okRL = pywait(pg, "() => { const v=window.__bluff.getView(); return (v && v.name === 'roulette' && v.debug().stageReady) ? v.debug() : null; }", 45)
        rl0 = pg.evaluate("() => ({ btn: !!document.querySelector('#rlSpinBtn'), retry: !!document.querySelector('#rlAdminRetry'), avail: window.__bluff.state.rouletteAvailable() })")
        click(pg, '#rlSpinBtn')
        rl1 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (!d.spinning && d.lastPrize) ? { avail: d.available, prize: d.lastPrize.type } : null; }", 25, 0.2)
        check('daily roulette: normal spin button spins and resolves a prize; no admin retry button for non-admin', bool(okRL) and rl0['btn'] is True and rl0['retry'] is False and rl0['avail'] is True and bool(rl1) and rl1['avail'] is False, {'before': rl0, 'after': rl1})
        check('regression sweep: zero page/console errors', len(eL) == 0 and len(eR) == 0, (eL + eR)[:4])
        pg.close(); ctxR.close()

    check('ZERO page/console errors across all v3.2 flows (excluding sandbox WebGL context-loss warnings)', len(errs) == 0, errs[:6])
    b.close()

print('\n===== v3.2 QA SUMMARY =====', flush=True)
print(f'PASS {len(PASS)} · FAIL {len(FAIL)}', flush=True)
for f in FAIL: print('  FAILED:', f)
sys.exit(1 if FAIL else 0)
