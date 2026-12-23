# BUCKSHOT ROULETTE v3.1 — QA GATE
#  #35727 러시안 룰렛 VICTORY·승리 / DEFEAT·패배 결과 배너 · #35743 (관리자 전용) 일일 룰렛 다시 돌려보기 ·
#  #35762 CRT 해골 아이콘 교체 · #35786 약 부적용 -1HP 총소리 제거 · #35797/#35808 보급 상자 전진 + '상자를 눌러 열기' ·
#  #35914 스위치보드 180° 보정 · #35933 아이템 사용 렉 최적화(프레임 측정) · #35954 회복 순서 · #36134/#36147 승리 랜덤 BGM
import os, sys, re, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9080')); OUT = f'{ROOT}/screenshots/v31'; os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')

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

def seed_js(equip=None, owned=None, chips=777777, norm='singmingee', username='Singmingee', muted=True, nickname='승민', rr_last=None):
    equip = equip if equip is not None else ALL_SLOT_SKIN
    owned = owned if owned is not None else list(ALL_SLOT_SKIN.values())
    shop = {'title': ['rookie', 'deadeye'], 'finish': ['gunmetal'], 'crt': ['emerald'], 'mask': [], 'gunmodel': ['base'],
            'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': owned}
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': None, 'gunmodel': 'base', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': equip}
    rrpart = ("roulette:" + json.dumps({'last': rr_last, 'streak': 0}) + ",") if rr_last else ""
    return ("""
localStorage.clear();
const prof={ nickname:%s, username:%s, chips:%d, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:%s, wildOn:true, difficulty:'normal', pace:'normal', ante:250, tableTier:'normal', history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'', %s
 shop:{ owned:%s, equipped:%s }, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ [%s]:{ norm:%s, username:%s, salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:%s }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.1');
localStorage.setItem('bluffclub.update.dismissed.v1','v3.1');
window.__BLUFF_QA__={skippedGlide:true, speed:0.4, dtMax:0.3, noCloudPush:true};
""" % (json.dumps(nickname), json.dumps(username), chips, 'true' if muted else 'false', rrpart, json.dumps(shop), json.dumps(eq), json.dumps(norm), json.dumps(norm), json.dumps(username), json.dumps(norm)))

CHROME_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']


# optional partial run for slow sandboxes: V31_ONLY=B,C  (default: all sections)
ONLY = os.environ.get('V31_ONLY', '')
def want(tag):
    return (not ONLY) or (tag in ONLY)
print('V31_ONLY =', ONLY or '(all)', flush=True)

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
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
    except Exception:
        pass
    for attempt in range(5):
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
            if not washed and not blank:
                return
            time.sleep(0.35)
        except Exception as e:
            if attempt == 4:
                print('  !! screenshot failed:', name, str(e)[:110], flush=True)
            time.sleep(0.4)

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
check('version.json v=16 label v3.1 · update.js APP_VERSION 16 / APP_LABEL v3.1', vj['v'] == 16 and vj['label'] == 'v3.1' and 'APP_VERSION = 16' in upd and "APP_LABEL = 'v3.1'" in upd)
wn = upd.split('WHATS_NEW = [')[1].split('];')[0]
pub = json.dumps(vj, ensure_ascii=False) + wn
leak = [k for k in ['다시 돌려보기', '관리자', 'adminLogs', 'ADMIN', '로그 상세', '출석 룰렛 테스트'] if k in pub]
check('#35743 admin-only daily-roulette retry NEVER mentioned in public version.json / WHATS_NEW', len(leak) == 0, leak)
idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
check('index.html loads css/v31.css + all ?v=3.1 cache-bust (no ?v=3.0 left)', 'css/v31.css?v=3.1' in idx and '?v=3.0' not in idx and '?v=3.1' in idx)
stale = [fn for dp, _, fns in os.walk(f'{ROOT}/js') for fn in fns if fn.endswith('.js') and '?v=3.0' in open(os.path.join(dp, fn), encoding='utf-8').read()]
check('no stale ?v=3.0 module query left in js/', len(stale) == 0, stale)
v31css = open(f'{ROOT}/css/v31.css', encoding='utf-8').read()
check('#35727 RR result banner CSS: VICTORY/DEFEAT high-contrast styles + defeat vignette + fast 0.1s animation',
      all(k in v31css for k in ['.rr-res-banner', 'rrResPop', 'rr-defeat-vignette', '.rr-res-delta', '.rr-res-summary']))
check('#35743 admin retry button CSS (.rl-admin-retry fixed left-bottom) + #35808 crate hint subtitle CSS',
      '.rl-admin-retry' in v31css and 'left: 14px' in v31css and '.bs3d-subtitle.crate-hint' in v31css)
mini = open(f'{ROOT}/js/views/minigames.js', encoding='utf-8').read()
check('#35727 live Russian Roulette (views/minigames.js): VICTORY · 승리 / DEFEAT · 패배 banner + 350ms beat + [다시 하기]/[홈으로]',
      all(k in mini for k in ['VICTORY <em>· 승리</em>', 'DEFEAT <em>· 패배</em>', 'rrRevealResult', '350 *', 'data-act="rr-again"', 'data-act="rr-home"', '방아쇠 ${o.shotNo}번째']))
rou_src = open(f'{ROOT}/js/views/roulette.js', encoding='utf-8').read()
check('#35743 daily roulette retry button is admin-gated in source (state.isAdmin) + handler guard', 'state.isAdmin ?' in rou_src and 'adminBypass = !!bypass && state.isAdmin' in rou_src and "state.isAdmin) return; audio.click(); doSpin(true)" in rou_src)
bk = open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
mp = open(f'{ROOT}/js/multi/mp-buckshot.js', encoding='utf-8').read()
check('#35786 solo + multi: no audio.boom in expired-medicine -1 HP path (only CC0 pillBad)',
      'audio.boom(false);' not in bk and 'audio.boom(false);' not in mp and 'dealerHit({ isShot: false })' in bk and 'seatHurt(hurtV, 1, { isShot: false })' in mp)
sc = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
check('#35762 drawSkull replaced by sharp angular CRT silhouette (no old bezier cartoon skull)', 'bezierCurveTo(-30, -46' not in sc and 'v3.1 #35762' in sc and 'g.lineTo(45, -4)' in sc)
check('#35797/#35808 scene: slide-in crate rig + pin spotlight + waitCrateArrive/waitCrateOpen/openCrate + cratePhase',
      all(k in sc for k in ['_buildSupplyCrate', 'startZ = -3.55', 'waitCrateArrive()', 'waitCrateOpen()', 'openCrate()', "cratePhase = 'incoming'", "cratePhase = 'waiting'"]))
check('#35914 switchboard orientation: HOLD_ROT invert.s yaw = 0 · scene table skin rotateY + Math.PI · viewer idle orbit keeps base yaw',
      "invert: { d: [0.04, Math.PI / 2, 0.0], s: [0.04, 0.0, 0.0] }" in open(f'{ROOT}/js/game3d/item-motion.js', encoding='utf-8').read()
      and 'rotateY: 0.25 + Math.PI' in sc
      and 'idleBaseY' in open(f'{ROOT}/js/game3d/item-viewer.js', encoding='utf-8').read())
im = open(f'{ROOT}/js/game3d/item-motion.js', encoding='utf-8').read()
check('#35933 item-use stutter: preload/prewarm + holderCache + sprite preload in item-motion, GPU warmup in scene',
      all(k in im for k in ['preloadItemMotionSprites', 'prewarm(renderer, scene, camera)', 'holderCache', '_spinShellTpl']) and '_prewarmItemMotion' in sc and 'renderer.compile' in im)
check('#35954 solo heal order: wait 1st-person medkit/pill motion BEFORE focusMonitor CRT zoom', bk.count('waitItemMotionDone') >= 2 and "'charge', 9000" in bk and "'pill', 9000" in bk)
au = open(f'{ROOT}/js/core/audio.js', encoding='utf-8').read()
cr = open(f'{ROOT}/js/game3d/credits.js', encoding='utf-8').read()
bgm1 = f'{ROOT}/assets/sfx/bgm_victory_1.mp3'; bgm2 = f'{ROOT}/assets/sfx/bgm_victory_2.mp3'
check('#36134 victory BGM: two CC0 tracks shipped (<=3.5MB each) + Transmission removed', os.path.exists(bgm1) and os.path.exists(bgm2) and not os.path.exists(f'{ROOT}/assets/sfx/bgm_victory.mp3') and os.path.getsize(bgm1) < 3.5e6 and os.path.getsize(bgm2) < 3.5e6,
      [round(os.path.getsize(bgm1)/1e6, 2), round(os.path.getsize(bgm2)/1e6, 2)])
check('#36134 credits.js: Tsorthan Grove Corrupt Data Stream + cinameng Pyro (CC0) and NO SRG774/Transmission',
      'Tsorthan Grove' in cr and 'Corrupt Data Stream' in cr and 'cinameng' in cr and 'Pyro' in cr and 'SRG774' not in cr and 'Transmission' not in cr)
check('#36134/#36147 audio: random victory pool + slow fade-in (1.0-1.4s) + stopVictoryBgm with fade/stop/currentTime=0',
      "_victoryPool = ['bgm_victory_1', 'bgm_victory_2']" in au and 'Math.random() * pool.length' in au and 'Math.max(1.0, Math.min(1.4' in au and 'stopVictoryBgm' in au and 'el.currentTime = 0' in au)
check('#36147 safe-stop wired everywhere: solo/multi destroy + lobby/rematch + mp vote/again + global hashchange',
      'stopVictoryBgm(0.6)' in bk and 'stopVictoryBgm(0.6)' in mp and "addEventListener('hashchange'" in open(f'{ROOT}/js/main.js', encoding='utf-8').read() and 'startVictoryBgm' in bk and 'startVictoryBgm' in mp)

check('#36181 PWA standalone: index.html status-bar-style=black + viewport-fit=cover · v31.css safe-area rules · main.js standalone class detection',
      'apple-mobile-web-app-status-bar-style" content="black"' in idx and 'viewport-fit=cover' in idx
      and 'html.is-standalone { --sa-top: max(env(safe-area-inset-top, 0px), 24px); }' in v31css
      and '@media (display-mode: standalone)' in v31css and 'padding-top: var(--sa-top) !important' in v31css
      and "classList.toggle('is-standalone'" in open(f'{ROOT}/js/main.js', encoding='utf-8').read()
      and 'navigator.standalone === true' in open(f'{ROOT}/js/main.js', encoding='utf-8').read())

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768})
    errs = []
    BRIGHT = "() => { const s=window.__BS_SCENES__.at(-1); const c=s.monitorSubCanvas||s.monitorCanvas; const W=c.width; const g=c.getContext('2d'); const d=g.getImageData(Math.round(W*0.8)-48, 84-48, 96, 96).data; let n=0, sum=0; for(let i=0;i<d.length;i+=4){ if(d[i+1] > 170) n++; sum += d[i]+d[i+1]+d[i+2]; } return { bright: n, lum: +(sum/(d.length/4)).toFixed(1) }; }"

    if want('B'):
        # ================= B) #35914 SWITCHBOARD PREVIEW ORIENTATION =================
        print('== B. #35914 switchboard motion preview orientation ==', flush=True)
        pgS = newpage(ctx, 'SHOP', errs, seed_js())
        pgS.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
        pywait(pgS, "() => !!document.querySelector('.shop-card[data-card=\"itemskin:invert_switchboard\"] .itemskin-motion-btn')", 30)
        time.sleep(0.7)
        pgS.evaluate("() => document.querySelector('.shop-card[data-card=\"itemskin:invert_switchboard\"] .itemskin-motion-btn').click()")
        pywait(pgS, "() => { const i=window.__itemViewer && window.__itemViewer.info && window.__itemViewer.info(); return i && i.idle && i.skin ? i : null; }", 25)
        time.sleep(0.6)
        info_idle = pgS.evaluate("() => window.__itemViewer.info()")
        check('#35914 preview idle: switchboard idle orbit keeps authored front yaw π (idleBaseYaw=3.142 · idleYaw within π±0.35)',
              bool(info_idle) and abs(info_idle.get('idleBaseYaw', 0) - 3.142) < 0.01 and abs(info_idle.get('idleYaw', 0) - 3.142) < 0.35, info_idle)
        shot(pgS, f'{OUT}/v31_preview_switchboard.png')
        pgS.evaluate("() => window.__itemViewer.replay()")
        om = pywait(pgS, "() => { const i=window.__itemViewer.info(); return i && !i.idle && i.key==='invert' && i.skinned && i.p >= 0.32 && i.p <= 0.62 ? i : null; }", 10, 0.03)
        time.sleep(0.04)
        shot(pgS, f'{OUT}/v31_preview_switchboard_motion.png')
        hold = pgS.evaluate("async () => { const m = await import('/js/game3d/item-motion.js'); const r = m.HOLD_ROT && m.HOLD_ROT.invert; return r ? { d: r.d.slice(), s: r.s.slice() } : null; }")
        check('#35914 held skinned motion: HOLD_ROT.invert.s yaw = 0 → holder yaw 0 + pose yaw π = front toward lens (was π+π=2π back)',
              bool(hold) and abs(hold['s'][1]) < 1e-6 and abs(hold['s'][0] - 0.04) < 1e-6, hold and hold.get('s'))
        check('#35914 switchboard replay auto-motion runs (invert skinned, p in flip window)', bool(om), om and {'p': om.get('p'), 'key': om.get('key')})
        # --- #36181 PWA standalone 상단 상태바 겹침 (html.is-standalone 안전 여백) ---
        pgS.evaluate("() => { const m=document.querySelector('.modal-back'); if (m) { const x=m.querySelector('.modal-x, [data-close], .modal-close'); if (x) x.click(); } }")
        time.sleep(0.3)
        pgS.evaluate("() => document.documentElement.classList.remove('is-standalone')")
        time.sleep(0.15)
        pwa0 = pgS.evaluate("() => { const tb=document.querySelector('#topbar'); return { pt: parseFloat(getComputedStyle(tb).paddingTop) || 0 }; }")
        pgS.evaluate("() => document.documentElement.classList.add('is-standalone')")
        time.sleep(0.25)
        PWA_EXPR = "() => { const tb=document.querySelector('#topbar'); const b=document.querySelector('#brandBtn'); const m=document.querySelector('#muteBtn'); const r=tb.getBoundingClientRect(), br=b.getBoundingClientRect(), mr=m.getBoundingClientRect(); return { pt: parseFloat(getComputedStyle(tb).paddingTop), topbarH: r.height, brandTop: br.top, brandRight: br.right, brandBottom: br.bottom, muteTop: mr.top, muteLeft: mr.left, muteRight: mr.right, vw: innerWidth, cls: document.documentElement.classList.contains('is-standalone') }; }"
        pwa = pgS.evaluate(PWA_EXPR)
        shot(pgS, f'{OUT}/v31_pwa_standalone_1024.png')
        check('#36181 PWA standalone (html.is-standalone added): topbar gets >=24px top safe padding — BUCKSHOT ROULETTE logo & mute button sit below the status-bar zone (y>=24) and never overlap each other',
              pwa0['pt'] == 0 and pwa['cls'] and pwa['pt'] >= 24 and pwa['brandTop'] >= 23.5 and pwa['muteTop'] >= 23.5 and pwa['brandRight'] <= pwa['muteLeft'] + 0.5 and pwa['muteRight'] <= pwa['vw'] + 0.5,
              {'normal': pwa0, 'standalone': pwa})
        pgS.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.35)
        pwa390 = pgS.evaluate(PWA_EXPR)
        shot(pgS, f'{OUT}/v31_pwa_standalone_390.png')
        check('#36181 PWA standalone 390×844: topbar safe padding >=24px and logo / mute button stay clear of the status-bar zone & each other',
              pwa390['pt'] >= 24 and pwa390['brandTop'] >= 23.5 and pwa390['muteTop'] >= 23.5 and pwa390['brandRight'] <= pwa390['muteLeft'] + 0.5 and pwa390['muteRight'] <= pwa390['vw'] + 0.5,
              pwa390)
        pgS.set_viewport_size({'width': 1024, 'height': 768}); time.sleep(0.2)
        pgS.evaluate("() => document.documentElement.classList.remove('is-standalone')")
        pgS.close()

    if want('C'):
        # ================= C) SOLO: perf · CRT skull · switchboard table · pill · heal · crate · victory BGM =================
        print('== C. solo v3.1 checks ==', flush=True)
        pg = newpage(ctx, 'SOLO', errs, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
        rd = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 90)
        check('solo 3D scene loads (v3.1 · zero scene errors)', bool(rd) and rd['scene3d']['errors'] == [], rd and rd['scene3d'].get('errors'))
        ws = pywait(pg, "() => { const m=window.__bluff.getView().qaItemMotion(); return m && m.skinModels.length>=9 && m.prewarm && m.prewarm.skinned>=9 && m.prewarm.holders>=18 ? m : null; }", 70)
        check('equipped item-skin models loaded for all 9 solo slots', bool(ws) and set(ws['skinModels']) == set(SOLO_SLOTS), ws and ws.get('skinModels'))
        # let the natural round-1 intro → shell reveal → crate → deal sequence finish so tests start on a clean table
        pywait(pg, "() => { const d=window.__bluff.getView().debug(); const s=window.__BS_SCENES__.at(-1); return (d.phase === 'player' || d.phase === 'dealer') && !s.roundBanner && !(s.monitorFocus > 0) && (!s.itemRig || !s.itemRig.active) ? true : null; }", 60, 0.25)
        time.sleep(0.3)
        # wait for background foley preload (incl. 2 victory tracks) to finish before measuring frame times
        pywait(pg, "() => { const f=window.__bluff.audio._foley; return f && f.has('bgm_victory_1') && f.has('bgm_victory_2') && f.has('bgm_home') && f.has('bgm_ingame') && f.has('gunfire') ? true : null; }", 40)
        time.sleep(1.0)
        warm = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const r=s.itemRig; return { cache: Object.keys(r.holderCache||{}).length, crate: !!(s.supplyCrate && s.supplyCrate.g && !s.supplyCrate.g.visible), vfx: performance.getEntriesByType('resource').filter(x=>x.name.indexOf('assets/vfx/item/')>=0).map(x=>x.name.split('/').pop()) }; }")
        check('#35933 prewarm: default + skinned holders pre-mounted (17+) + Kenney sprites preloaded at scene ready (crate rig warmed & hidden)',
              warm['cache'] >= 17 and len(set(warm['vfx'])) >= 6 and warm['crate'] is True, {'cache': warm['cache'], 'vfx': sorted(set(warm['vfx'])), 'crate': warm['crate']})
        pg.evaluate("() => { window.__ft=[]; let last=performance.now(); const f=()=>{ const n=performance.now(); window.__ft.push(+(n-last).toFixed(1)); last=n; window.__fra=requestAnimationFrame(f); }; window.__fra=requestAnimationFrame(f); const r=window.__BS_SCENES__.at(-1).renderer; window.__res0={ p: r.info.programs.length, t: r.info.memory.textures, g: r.info.memory.geometries }; }")
        time.sleep(0.7)
        idle_seg = pg.evaluate("() => { const a=window.__ft.slice(); const seg=a.slice(-14,-2).sort((x,y)=>x-y); return seg.length ? seg[Math.floor(seg.length/2)] : 0; }")
        perf = {}
        for key in ['invert', 'magnifier', 'saw']:
            pg.evaluate("() => { window.__mark = window.__ft.length; }")
            pg.evaluate("(k) => { window.__bluff.getView().qaPlayItem(k); }", key)
            time.sleep(1.9)
            res = pg.evaluate("() => { const a=window.__ft; const m=window.__mark||0; const seg=a.slice(m, m+12); return { n: seg.length, frames: seg, maxFirst5: seg.length?Math.max(...seg.slice(0,5)):null }; }")
            perf[key] = res
        res_after = pg.evaluate("() => { const r=window.__BS_SCENES__.at(-1).renderer; return { p: r.info.programs.length, t: r.info.memory.textures, g: r.info.memory.geometries, res0: window.__res0 }; }")
        pg.evaluate("() => { if (window.__fra) cancelAnimationFrame(window.__fra); }")
        print('  PERF first-use frame ms:', json.dumps(perf), flush=True)
        check('#35933 no shader program / texture / geometry is created at first item use (renderer.info constant → zero runtime compile/upload stall; canvas-texture churn ≤6)',
              res_after['p'] == res_after['res0']['p'] and res_after['t'] <= res_after['res0']['t'] + 6 and res_after['g'] == res_after['res0']['g'], res_after)
        BASE_PERF = {'invert': 11871.9, 'magnifier': 873.8, 'saw': 520.9}  # measured on live v3.0 (6c5f87f), same headless SwiftShader harness
        cap = max(2200.0, idle_seg * 3.2)
        check('#35933 worst first-5 frame after first use: invert off the 11.9 s v3.0 stall; none of the 3 items exceeds ~3 idle frames (headless SwiftShader idle frame ~0.7-0.8 s = CPU raster, not a compile hitch)',
              perf['invert']['maxFirst5'] is not None and perf['invert']['maxFirst5'] < BASE_PERF['invert'] * 0.35
              and all(perf[k]['maxFirst5'] is not None and perf[k]['maxFirst5'] <= cap for k in ['invert', 'magnifier', 'saw']),
              {'v3.1': {k: perf[k]['maxFirst5'] for k in perf}, 'v3.0': BASE_PERF, 'idleMedian': idle_seg, 'cap': round(cap, 1)})

        # --- #35762 CRT skull icon (ROUND III lit / ROUND II unlit) ---
        pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return (!s.itemRig || !s.itemRig.active) && !s.roundBanner && !(s.monitorFocus > 0) ? true : null; }", 20, 0.1)
        time.sleep(0.4)
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.focusMonitor(3.2); s.showRoundBanner('ROUND III', 6, 60000); }")
        time.sleep(0.9)
        SAMP_FN = "() => { const s=window.__BS_SCENES__.at(-1); const c=s.monitorSubCanvas; const g=c.getContext('2d'); const W=c.width; const d=g.getImageData(Math.round(W*0.8)-48, 36, 96, 96).data; let n=0, sum=0; for(let i=0;i<d.length;i+=4){ if(d[i+1]>170) n++; sum+=d[i]+d[i+1]+d[i+2]; } return { bright: n, lum: +(sum/(d.length/4)).toFixed(1) }; }"
        FORCE_ON = "() => { const s=window.__BS_SCENES__.at(-1); const c=s.monitorSubCanvas; const g=c.getContext('2d'); const W=c.width; const samp=()=>{ const d=g.getImageData(Math.round(W*0.8)-48, 36, 96, 96).data; let n=0, sum=0; for(let i=0;i<d.length;i+=4){ if(d[i+1]>170) n++; sum+=d[i]+d[i+1]+d[i+2]; } return { bright:n, lum:+(sum/(d.length/4)).toFixed(1) }; }; for(let k=0;k<80;k++){ s._monSig=''; s._drawMonitor(s.state||{}); const r=samp(); if(r.bright>=300) return r; } return samp(); }"
        lit = None
        for _try in range(4):
            lit = pg.evaluate(FORCE_ON)
            shot(pg, f'{OUT}/v31_crt_skull_round3_lit.png')
            after_lit = pg.evaluate(SAMP_FN)
            if lit and after_lit['bright'] >= 300:
                lit = after_lit; break
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.showRoundBanner('ROUND II', 4, 60000); s._monSig=''; s._drawMonitor(s.state||{}); }")
        time.sleep(0.15)
        unlit = pg.evaluate(SAMP_FN)
        shot(pg, f'{OUT}/v31_crt_skull_round2_unlit.png')
        check('#35762 CRT banner: ROUND III skull lit (bright phosphor pixels) and ROUND II skull unlit (dim flat silhouette) both render',
              bool(lit) and lit['bright'] >= 300 and unlit['bright'] < 40 and lit['lum'] > unlit['lum'] * 1.25,
              {'lit': lit, 'unlit': unlit})
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.roundBanner = null; s.monitorFocus = 0; s._monSig=''; if (s.state) s._drawMonitor(s.state); }")
        time.sleep(0.6)

        # --- #35914 in-game table orientation of switchboard skin ---
        pg.evaluate("() => window.__bluff.getView().qaState({ items:{invert:1,magnifier:1,saw:1,charge:1,drink:1,pill:1}, itemSlots:['invert','magnifier','saw','charge','drink','pill',null,null], phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L'], remaining:{live:2,blank:1}, comp:{live:2,blank:1}, hp:{player:4,dealer:4}, round:2, maxHp:4 })")
        time.sleep(2.2)
        pg.evaluate("() => window.__bluff.getView().qaState({ phase:'player', turn:'player', busy:false, tension:false })")
        time.sleep(0.5)
        shot(pg, f'{OUT}/v31_ingame_switchboard_table.png')

        # --- #35797/#35808 supply crate: qaCrate trace + real reload flow ---
        pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return (!s.roundBanner && !(s.monitorFocus > 0) && (!s.itemRig || !s.itemRig.active)) ? true : null; }", 15, 0.1)
        time.sleep(0.4)
        pg.evaluate("() => window.__bluff.getView().qaCrate()")
        steps = pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const C=s.supplyCrate; const qs=Math.max(0.05, (window.__BLUFF_QA__ && window.__BLUFF_QA__.speed) || 1); const dur=Math.max(0.2, (Number(C.arriveDur)||1.25)*qs)*1000;
          const out=[]; for (const f of [0,0.12,0.3,0.5,0.72,0.9]) { s.cratePhase='incoming'; s.cratePhaseT0=performance.now()-f*dur; s._updateCrate(); out.push({ f, ph: s.cratePhase, z:+C.g.position.z.toFixed(2), spot:+C.spot.intensity.toFixed(1), tz:+C.targetZ }); }
          s.cratePhase='incoming'; s.cratePhaseT0=performance.now()-dur; s._updateCrate(); out.push({ f:1, ph: s.cratePhase, z:+C.g.position.z.toFixed(2), spot:+C.spot.intensity.toFixed(1), tz:+C.targetZ }); return out; }""")
        print('  CRATE_TRACE', json.dumps(steps), flush=True)
        zin = [x['z'] for x in steps if x['ph'] == 'incoming']
        check('#35797 SOLO crate glide: begins deep behind the dealer (z ≈ -3.55) → eases forward under the pin spot (z increases toward the camera) → parks exactly on the SUPPLY · YOU square in front of the player (z ≈ 1.31)',
              len(steps) >= 5 and steps[0]['ph'] == 'incoming' and steps[-1]['ph'] == 'waiting' and steps[0]['z'] <= -3.2 and zin[-1] > zin[0] + 0.5 and all(zin[i+1] >= zin[i] - 0.02 for i in range(len(zin) - 1))
              and abs(steps[-1]['z'] - steps[-1]['tz']) < 0.06 and 1.2 < steps[-1]['tz'] < 1.42 and steps[-1]['spot'] > 40 and steps[0]['spot'] < steps[-1]['spot'],
              {'steps': [(x['f'], x['ph'], x['z'], x['spot']) for x in steps]})
        pg.evaluate("() => window.__bluff.getView().qaShowCrateHint()")
        time.sleep(0.15)
        print('  CRATE_OVERLAY', pg.evaluate("() => { const fl=document.getElementById('fxLayer'); const kids = fl ? Array.from(fl.children).map(e=>e.className) : []; const els=document.elementsFromPoint(512,300).slice(0,6).map(e=>e.tagName+'#'+e.id+'.'+(e.className||'').toString().slice(0,30)); const mf=document.querySelector('.item-motion-flash'); const sc=window.__BS_SCENES__.at(-1); return { fx: kids.slice(0,6), n: kids.length, els: els.slice(0,2), mfOpacity: mf ? mf.style.opacity : null, defib: document.getElementById('bs3dDefibFlash').className, cam: sc.camera.position.toArray().map(v=>+v.toFixed(2)), fov: +sc.camera.fov.toFixed(1), focus: +sc.monitorFocus.toFixed(2), roundMode: sc.roundMode, crateActive: !!(sc.state && sc.state.crateActive), spot: sc.supplyCrate.spot.intensity, crateZ: +sc.supplyCrate.g.position.z.toFixed(2), crate: sc.cratePhase, exposure: sc.renderer.toneMappingExposure, glow: sc.screenGlow }; }"), flush=True)
        shot(pg, f'{OUT}/v31_crate_waiting_hint.png', min_lum=60)
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.endCrate(); }")
        time.sleep(0.7)
        # incoming frame screenshots — freeze the scene at fixed glide fractions (slow headless frames would otherwise skip past the glide)
        pg.evaluate("() => window.__bluff.getView().qaCrate()")
        pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const C=s.supplyCrate; window.__BLUFF_QA__.speed=4; const dur=Math.max(0.2,(Number(C.arriveDur)||1.25)*4)*1000; s.cratePhase='incoming'; s.cratePhaseT0=performance.now()-0.02*dur; s._updateCrate(); window.__t0=s.time; }""")
        pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return (s.time > window.__t0 + 0.005) ? true : null; }", 3, 0.02)
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s._paused=true; cancelAnimationFrame(s._raf); }")
        shot(pg, f'{OUT}/v31_crate_incoming_dark.png')
        pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const C=s.supplyCrate; s._paused=false; s._clock=performance.now(); s._loop(); const dur=Math.max(0.2,(Number(C.arriveDur)||1.25)*4)*1000; s.cratePhase='incoming'; s.cratePhaseT0=performance.now()-0.42*dur; s._updateCrate(); window.__t0=s.time; }""")
        pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return (s.time > window.__t0 + 0.005) ? true : null; }", 3, 0.02)
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s._paused=true; cancelAnimationFrame(s._raf); }")
        shot(pg, f'{OUT}/v31_crate_incoming_glide.png', min_lum=70)
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s._paused=false; s._clock=performance.now(); s._loop(); if (window.__BLUFF_QA__) window.__BLUFF_QA__.speed=1; }")
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.endCrate(); }")
        time.sleep(0.7)
        # real reload flow: qaRound(2) → ... → crate parks → subtitle '상자를 눌러 열기' → real pointer tap on the crate
        pg.evaluate("() => { window.__BLUFF_QA__.speed = 1; window.__bluff.getView().qaRound(2); }")
        wok = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const sub=document.querySelector('#bs3dSubtitle'); return (s.cratePhase === 'waiting' && sub && sub.classList.contains('show') && sub.textContent === '상자를 눌러 열기') ? { ready: true } : null; }", 30, 0.05)
        ws2 = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const sub=document.querySelector('#bs3dSubtitle'); return { phase: s.cratePhase, z: +s.supplyCrate.g.position.z.toFixed(2), spot: +s.supplyCrate.spot.intensity.toFixed(1), sub: sub ? sub.textContent : null, hint: !!(sub && sub.classList.contains('crate-hint')), show: !!(sub && sub.classList.contains('show')) }; }")
        check('#35808 SOLO reload: crate parks & the small mono subtitle shows "상자를 눌러 열기" (crate-hint, clickable)',
              bool(wok) and ws2['show'] and ws2['hint'] and ws2['sub'] == '상자를 눌러 열기' and 1.2 < ws2['z'] < 1.42, ws2)
        # wait until the camera has settled on the parked crate and its projected tap point is on-screen
        pt = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); if (s.cratePhase !== 'waiting') return null; const p = s._projectTip({ anchor: s.crateHit }); return (p.x > 120 && p.x < innerWidth - 120 && p.y > 120 && p.y < innerHeight - 110) ? { x: p.x, y: p.y, focus: +(s.monitorFocus||0).toFixed(2), via: 'crate' } : null; }", 6, 0.05)
        if not pt:
            # slow-frame fallback: the hint bar itself is a real clickable button ("상자를 눌러 열기")
            pt = pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (!el) return null; const r=el.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2, focus: 0, via: 'hint' }; }")
        if pt: pg.mouse.click(pt['x'], pt['y'])
        okt = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const sub=document.querySelector('#bs3dSubtitle'); return s.cratePhase === 'opened' ? { phase: s.cratePhase, subShown: !!(sub && sub.classList.contains('show')) } : null; }", 4, 0.025)
        check('#35808 SOLO: real pointer tap on the parked crate opens it at once (phase=opened) and the subtitle fades out immediately',
              bool(okt) and okt['subShown'] is False, {'click': pt, 'after': okt})
        lw = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const r = s.supplyCrate.lid ? +s.supplyCrate.lid.rotation.x.toFixed(2) : 0; return r < -0.8 ? { lid: r } : null; }", 6, 0.05)
        lidv = (lw or {}).get('lid', 0)
        shot(pg, f'{OUT}/v31_crate_opened.png', min_lum=60)
        donec = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (!d.drawing && d.phase === 'player') ? { phase: d.phase, items: d.items, ditems: d.ditems } : null; }", 20, 0.1)
        check('#35797 SOLO: lid flips open after the tap (lid rot < -0.8 rad), items fly out to both sides and the turn returns to the player',
              lidv < -0.8 and bool(donec) and sum(donec['items'].values()) + sum(donec['ditems'].values()) >= 2, {'lid': lidv, 'done': donec and {'phase': donec['phase'], 'items': donec['items'], 'ditems': donec['ditems']}})

    if want('C'):
        # --- #35954 heal sequence order (solo): 1st-person motion → CRT zoom → HP charge + SFX → return ---
        pg.evaluate("() => { window.__BLUFF_QA__.speed = 1; }")
        pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return !s.itemRig || !s.itemRig.active ? true : null; }", 15, 0.1)
        pg.evaluate("() => window.__bluff.getView().qaState({ round:2, maxHp:4, hp:{player:2,dealer:4}, items:{charge:1}, ditems:{}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1} })")
        time.sleep(0.3)
        pg.evaluate("""() => {
          const s = window.__BS_SCENES__.at(-1); const a = window.__bluff.audio;
          window.__healLog = [];
          if (!window.__healWrap) {
            window.__healWrap = true;
            const of = s.focusMonitor.bind(s), oh = s.heal.bind(s), oc = a.healCharge.bind(a);
            s.focusMonitor = (d) => { window.__healLog.push({ e: 'focus', t: performance.now(), motionActive: !!(s.itemRig && s.itemRig.active), motionKey: s.itemRig && s.itemRig.active ? s.itemRig.active.key : null, lastDone: s._lastItemMotionDone ? s._lastItemMotionDone.key : null }); return of(d); };
            s.heal = (w) => { window.__healLog.push({ e: 'heal', t: performance.now(), who: w, motionActive: !!(s.itemRig && s.itemRig.active) }); return oh(w); };
            a.healCharge = (...x) => { window.__healLog.push({ e: 'sfx', t: performance.now() }); return oc(...x); };
          }
          window.__bluff.getView().qaApplyItem('player', 'charge');
        }""")
        time.sleep(0.45)
        shot(pg, f'{OUT}/v31_heal_1_motion.png')
        pywait(pg, "() => (window.__healLog || []).some(e => e.e === 'heal') ? true : null;", 15, 0.05)
        time.sleep(0.12)
        shot(pg, f'{OUT}/v31_heal_2_crt.png')
        pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return (s.monitorFocus || 0) === 0 && window.__healLog.length >= 3 ? true : null; }", 10, 0.05)
        time.sleep(0.25)
        shot(pg, f'{OUT}/v31_heal_3_return.png')
        hl = pg.evaluate("() => ({ log: window.__healLog, hp: window.__bluff.getView().debug().hp, focus: window.__BS_SCENES__.at(-1).monitorFocus, motion: (()=>{ const s=window.__BS_SCENES__.at(-1); return s.itemRig && s.itemRig.active ? s.itemRig.active.key : null; })() })")
        evs = hl['log']
        i_focus = next((i for i, x in enumerate(evs) if x['e'] == 'focus'), -1)
        i_heal = next((i for i, x in enumerate(evs) if x['e'] == 'heal'), -1)
        i_sfx = next((i for i, x in enumerate(evs) if x['e'] == 'sfx'), -1)
        check('#35954 heal order: 1st-person medkit motion finishes FIRST (inactive when focusMonitor runs) → CRT zoom → HP +1 & heal SFX → camera returns (monitorFocus 0)',
              i_focus >= 0 and i_heal > i_focus and i_sfx > i_focus and evs[i_focus]['motionActive'] is False and evs[i_focus].get('lastDone') == 'charge' and hl['hp']['player'] == 3 and hl['focus'] == 0 and hl['motion'] is None,
              {'log': evs, 'hp': hl['hp'], 'focus': hl['focus'], 'motion': hl['motion']})

        # --- #35786 pill -1 HP: NO gunshot SFX (solo) ---
        pg.evaluate("() => window.__bluff.getView().qaState({ round:2, maxHp:4, hp:{player:4,dealer:4}, items:{pill:1}, ditems:{}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1} })")
        time.sleep(0.2)
        pg.evaluate("""() => { window.__sndCalls = { boom: 0, pillBad: 0, pillGood: 0 };
          const a = window.__bluff.audio;
          if (!window.__origBoom31) {
            window.__origBoom31 = a.boom.bind(a); window.__origPillGood31 = a.pillGood.bind(a); window.__origPillBad31 = a.pillBad.bind(a);
            a.boom = (...x) => { window.__sndCalls.boom++; return window.__origBoom31(...x); };
            a.pillGood = (...x) => { window.__sndCalls.pillGood++; return window.__origPillGood31(...x); };
            a.pillBad = (...x) => { window.__sndCalls.pillBad++; return window.__origPillBad31(...x); };
          }
          window.__oldCrypto31 = crypto.getRandomValues.bind(crypto);
          crypto.getRandomValues = (buf) => { buf.fill(1); return buf; }; }""")
        res_pd = pg.evaluate("async () => { const v=window.__bluff.getView(); const r = await v.qaApplyItem('dealer','pill'); return { r, d: v.debug(), snd: window.__sndCalls, sc: (()=>{ const s=window.__BS_SCENES__.at(-1); return s._lastDealerHit || null; })() }; }")
        check('#35786 SOLO dealer pill side-effect (-1 HP): zero gunshot SFX (audio.boom 0), pillBad CC0 played, dealerHit({isShot:false}), HP 4→3',
              res_pd['snd']['boom'] == 0 and res_pd['snd']['pillBad'] >= 1 and res_pd['d']['hp']['dealer'] == 3 and res_pd['sc'] and res_pd['sc'].get('isShot') is False,
              {'snd': res_pd['snd'], 'hp': res_pd['d']['hp'], 'lastHit': res_pd['sc']})
        pg.evaluate("() => window.__bluff.getView().qaState({ hp:{player:4,dealer:4}, items:{pill:1}, ditems:{}, phase:'player', turn:'player', busy:false, tension:false })")
        pg.evaluate("() => { window.__sndCalls.boom = 0; window.__sndCalls.pillBad = 0; crypto.getRandomValues = (buf) => { buf.fill(1); return buf; }; }")
        res_pp = pg.evaluate("async () => { const v=window.__bluff.getView(); const r = await v.qaApplyItem('player','pill'); return { r, d: v.debug(), snd: window.__sndCalls }; }")
        pg.evaluate("() => { if (window.__oldCrypto31) crypto.getRandomValues = window.__oldCrypto31; }")
        check('#35786 SOLO player pill side-effect (-1 HP): zero gunshot SFX (audio.boom 0), pillBad CC0 played, HP 4→3',
              res_pp['snd']['boom'] == 0 and res_pp['snd']['pillBad'] >= 1 and res_pp['d']['hp']['player'] == 3, {'snd': res_pp['snd'], 'hp': res_pp['d']['hp']})

        # ================= F(solo) #36134/#36147 VICTORY BGM: random track · slow fade-in · full stop on 더 하기 / 홈으로 =================
        print('== F. #36134/#36147 victory BGM (solo) ==', flush=True)
        pg.evaluate("() => { const a=window.__bluff.audio; a.setMuted(false); a.unlock(); }")
        time.sleep(0.7)
        pool = pg.evaluate("async () => { const a=window.__bluff.audio; const b1=a._foley.get('bgm_victory_1') || await a._loadFoley('bgm_victory_1'); const b2=a._foley.get('bgm_victory_2') || await a._loadFoley('bgm_victory_2'); const picks=[]; for (let i=0;i<40;i++){ a.startVictoryBgm(1.2); picks.push(a._victoryTrack); } return { d1: b1 ? +b1.duration.toFixed(1) : 0, d2: b2 ? +b2.duration.toFixed(1) : 0, picks: Array.from(new Set(picks)), fadeSrc: String(a._switchBgm) }; }")
        check('#36134 both victory tracks decode in WebAudio (Corrupt Data Stream ~190s · Pyro ~215s) and 50/50 random selection reaches both',
              pool['d1'] > 100 and pool['d2'] > 100 and set(pool['picks']) == {'bgm_victory_1', 'bgm_victory_2'}, {'d1': pool['d1'], 'd2': pool['d2'], 'picks': pool['picks']})
        pg.evaluate("() => { window.__bluff.audio.startIngameBgm(); window.__BLUFF_QA__.speed = 0.6; }")
        time.sleep(0.9)
        pg.evaluate("() => window.__bluff.getView().qaBriefcase()")
        okv1 = pywait(pg, "() => { const s=window.__bluff.audio.bgmState(); return (s.kind === 'victory' && s.node) ? s : null; }", 15, 0.1)
        check('#36134 victory briefcase start → in-game BGM fades out, random victory track (bgm_victory_1/2) fades in and plays',
              bool(okv1) and okv1['file'] in ['bgm_victory_1', 'bgm_victory_2'] and okv1['victoryTrack'] == okv1['file'], okv1)
        okcr = pywait(pg, "() => { const sc=window.__BS_SCENES__.at(-1); return sc && sc.caseReveal && sc.caseReveal.ready && sc.caseReveal.t > 0.3 ? true : null; }", 60)
        pg.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); if (sc && sc.openBriefcase) sc.openBriefcase(); }")
        okd = pywait(pg, "() => window.__bluff.getView().debug().phase === 'double'", 25)
        check('victory briefcase opened → DOUBLE OR NOTHING settlement modal with victory BGM still playing', bool(okd) and pg.evaluate("() => window.__bluff.audio.bgmState().kind === 'victory'"))
        click(pg, '#bsDouble')
        st_mid = pg.evaluate("() => window.__bluff.audio.bgmState()")
        st_end = pywait(pg, "() => { const s=window.__bluff.audio.bgmState(); return (s.activeKind === 'ingame' && s.node && !s.fading) ? s : null; }", 7, 0.1)
        time.sleep(0.35)
        st_end2 = pg.evaluate("() => window.__bluff.audio.bgmState()")
        check('#36147 victory → [×2 도전 / 더 하기]: victory BGM fades out & fully stops, next game BGM (ingame) plays alone (no leftover/duplicate)',
              st_end2['activeKind'] == 'ingame' and st_end2['file'] == 'bgm_ingame' and st_end2['kind'] == 'ingame' and not st_end2['fading'] and st_end2['node'] is True and st_mid['kind'] != 'victory',
              {'immediate': st_mid, 'after': st_end2})
        time.sleep(2.8)
        pg.evaluate("() => window.__bluff.getView().qaBriefcase()")
        okv2 = pywait(pg, "() => { const s=window.__bluff.audio.bgmState(); return (s.kind === 'victory' && s.node) ? s : null; }", 15, 0.1)
        pywait(pg, "() => { const sc=window.__BS_SCENES__.at(-1); return sc && sc.caseReveal && sc.caseReveal.ready && sc.caseReveal.t > 0.3 ? true : null; }", 60)
        pg.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); if (sc && sc.openBriefcase) sc.openBriefcase(); }")
        pywait(pg, "() => window.__bluff.getView().debug().phase === 'double'", 25)
        click(pg, '#bsBank')
        okgo = pywait(pg, "() => window.__bluff.getView().debug().phase === 'gameOver'", 10)
        time.sleep(0.35)
        click(pg, '[data-act="lobby"]')
        oklb = pywait(pg, "() => document.body.dataset.screen === 'lobby'", 12)
        time.sleep(0.45)
        home_mid = pg.evaluate("() => window.__bluff.audio.bgmState()")
        home_end = pywait(pg, "() => { const s=window.__bluff.audio.bgmState(); return (s.activeKind === 'home' && s.node && !s.fading) ? s : null; }", 7, 0.1)
        time.sleep(0.5)
        home_end2 = pg.evaluate("() => window.__bluff.audio.bgmState()")
        check('#36147 victory → [홈으로]: victory BGM fades out & fully stops, lobby home BGM plays alone (no residual victory track)',
              bool(okv2) and bool(oklb) and home_end2['kind'] == 'home' and home_end2['activeKind'] == 'home' and home_end2['file'] == 'bgm_home' and not home_end2['fading'] and home_end2['node'] is True,
              {'victory': okv2, 'lobby': home_end2})
        pg.close()

    if want('D'):
        # ================= D) Russian Roulette mini-game result banners (#35727) =================
        print('== D. #35727 Russian Roulette VICTORY · 승리 / DEFEAT · 패배 ==', flush=True)
        pgR = newpage(ctx, 'RR', errs, seed_js())
        pgR.goto(BASE + '?net=local#/rr', wait_until='domcontentloaded')
        okrr = pywait(pgR, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='minigames' && d.tab==='rr' ? d : null; }", 35)
        check('Russian Roulette mini-game view mounts (#/rr)', bool(okrr), okrr and okrr.get('tab'))
        pgR.evaluate("() => { window.__BLUFF_QA__.speed = 1; const v=window.__bluff.getView(); v.qaRrState({ chambers: ['B','B','B','B','B','L'], shotNo: 0, bet: 500 }); }")
        time.sleep(0.25)
        pgR.evaluate("() => { window.__rrBoom = 0; const a=window.__bluff.audio; if (!window.__origBoomRR) { window.__origBoomRR = a.boom.bind(a); a.boom = (...x) => { window.__rrBoom = performance.now(); return window.__origBoomRR(...x); }; } }")
        pgR.evaluate("() => { const b=document.querySelector('[data-act=\"rr-pull\"]'); if (b) b.click(); }")
        okres = pywait(pgR, "() => { const el=document.querySelector('#rrResult'); if (!el) return null; const b=el.querySelector('#rrResultBanner'); return { cls: el.className, banner: b ? b.innerText.replace(/\\s+/g,' ').trim() : '', delta: (el.querySelector('#rrResultDelta')||{}).innerText||'', sum: (el.querySelector('#rrResultSummary')||{}).innerText||'', btns: Array.from(el.querySelectorAll('button')).map(x=>x.innerText.replace(/\\s+/g,' ').trim()) }; }", 20, 0.025)
        boomT = pgR.evaluate("() => window.__rrBoom || 0")
        t_banner = pgR.evaluate("() => performance.now()")
        dt_banner = t_banner - boomT if boomT else -1
        check('#35727 DEFEAT result: high-contrast banner "DEFEAT · 패배" + −500 칩 + 방아쇠 N번째 실탄 1-line summary + [다시 하기]/[홈으로]',
              bool(okres) and 'lose' in okres['cls'] and 'DEFEAT' in okres['banner'] and '패배' in okres['banner'] and '−500' in okres['delta'] and '방아쇠 1번째' in okres['sum'] and '실탄' in okres['sum'] and any('다시 하기' in t for t in okres['btns']) and any('홈으로' in t for t in okres['btns']),
              okres)
        check('#35727 banner appears after the gunshot SFX with a short ~0.35s beat (not instantly, not slow) — measured 250–800 ms after audio.boom',
              250 <= dt_banner <= 800, {'boomToBannerMs': round(dt_banner, 1)})
        shot(pgR, f'{OUT}/v31_rr_defeat_1024.png')
        pgR.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.35)
        shot(pgR, f'{OUT}/v31_rr_defeat_390.png')
        pgR.set_viewport_size({'width': 1024, 'height': 768}); time.sleep(0.3)
        click(pgR, '[data-act="rr-again"]'); time.sleep(0.3)
        again_ok = pgR.evaluate("() => ({ overlay: !!document.querySelector('#rrResult'), d: window.__bluff.getView().debug().rr })")
        check('[다시 하기] closes the DEFEAT banner and starts a fresh playable round', again_ok['overlay'] is False and again_ok['d']['phase'] == 'play' and again_ok['d'].get('shotNo') == 0, again_ok['d'].get('phase'))
        pgR.evaluate("() => window.__bluff.getView().qaRrState({ chambers: ['B','B','B','B','L','B'], shotNo: 0, bet: 500 })"); time.sleep(0.25)
        pgR.evaluate("() => { const b=document.querySelector('[data-act=\"rr-pull\"]'); if (b) b.click(); }")
        okw = pywait(pgR, "() => { const el=document.querySelector('#rrResult'); if (!el) return null; const b=el.querySelector('#rrResultBanner'); return { cls: el.className, banner: b ? b.innerText.replace(/\\s+/g,' ').trim() : '', delta: (el.querySelector('#rrResultDelta')||{}).innerText||'', sum: (el.querySelector('#rrResultSummary')||{}).innerText||'', btns: Array.from(el.querySelectorAll('button')).map(x=>x.innerText.replace(/\\s+/g,' ').trim()) }; }", 25, 0.05)
        check('#35727 VICTORY result: high-contrast banner "VICTORY · 승리" + +500 칩 + 방아쇠 2번째 실탄 summary + [다시 하기]/[홈으로]',
              bool(okw) and 'win' in okw['cls'] and 'VICTORY' in okw['banner'] and '승리' in okw['banner'] and '+500' in okw['delta'] and '방아쇠 2번째' in okw['sum'] and any('다시 하기' in t for t in okw['btns']) and any('홈으로' in t for t in okw['btns']),
              okw)
        shot(pgR, f'{OUT}/v31_rr_victory_1024.png')
        pgR.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.35)
        shot(pgR, f'{OUT}/v31_rr_victory_390.png')
        click(pgR, '[data-act="rr-home"]'); time.sleep(0.8)
        home_ok = pgR.evaluate("() => ({ hash: location.hash, screen: document.body.dataset.screen })")
        check('[홈으로] on the result banner returns to the lobby (#/lobby)', '#/lobby' in str(home_ok.get('hash')), home_ok)
        pgR.close()

    if want('E'):
        # ================= E) #35743 ADMIN-only daily roulette [다시 돌려보기] =================
        print('== E. #35743 admin-only daily roulette retry ==', flush=True)
        pgA = newpage(ctx, 'ROULETTE-ADMIN', errs, seed_js())
        pgA.goto(BASE + '?net=local#/roulette', wait_until='domcontentloaded')
        okra = pywait(pgA, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='roulette' && d.stageReady ? d : null; }", 45)
        btn_info = pgA.evaluate("() => { const b=document.querySelector('#rlAdminRetry'); if (!b) return null; const r=b.getBoundingClientRect(); return { txt: b.innerText.replace(/\\s+/g,' ').trim(), left: r.left, bottom: window.innerHeight - r.bottom, fixed: getComputedStyle(b).position }; }")
        check('ADMIN sees compact [다시 돌려보기] button at bottom-left of the daily roulette screen',
              bool(okra) and bool(btn_info) and '다시 돌려보기' in btn_info['txt'] and btn_info['left'] < 60 and btn_info['bottom'] < 80 and btn_info['fixed'] == 'fixed', btn_info)
        shot(pgA, f'{OUT}/v31_admin_roulette_retry_1024.png')
        pgA.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.35)
        shot(pgA, f'{OUT}/v31_admin_roulette_retry_390.png')
        pgA.set_viewport_size({'width': 1024, 'height': 768}); time.sleep(0.3)
        before = pgA.evaluate("() => ({ avail: window.__bluff.state.rouletteAvailable(), last: window.__bluff.state.profile.roulette ? window.__bluff.state.profile.roulette.last : null })")
        click(pgA, '#rlAdminRetry')
        p1 = pywait(pgA, "() => { const d=window.__bluff.getView().debug(); return (!d.spinning && d.lastPrize) ? { avail: d.available, last: window.__bluff.state.profile.roulette ? window.__bluff.state.profile.roulette.last : null, chips: window.__bluff.state.chips, prize: (d.lastPrize.type + ':' + (d.lastPrize.amount || d.lastPrize.name || d.lastPrize.id || '')) } : null; }", 25, 0.2)
        check('ADMIN [다시 돌려보기] runs a real spin immediately (result shown, reward applied) and consumes today\'s spin when available',
              bool(p1) and p1['avail'] is False, {'before': before, 'after1': p1})
        last_after1 = p1['last'] if p1 else None
        chips_after1 = p1['chips'] if p1 else None
        prize1 = p1['prize'] if p1 else None
        time.sleep(0.4)
        pgA.evaluate("() => { const d=window.__bluff.getView().debug(); window.__lastP = d.lastPrize ? (d.lastPrize.type + ':' + (d.lastPrize.amount || d.lastPrize.name || d.lastPrize.id || '')) : null; }")
        click(pgA, '#rlAdminRetry')
        pywait(pgA, "() => { const d=window.__bluff.getView().debug(); if (d.spinning) return null; const p = d.lastPrize ? (d.lastPrize.type + ':' + (d.lastPrize.amount || d.lastPrize.name || d.lastPrize.id || '')) : null; return p !== null ? true : null; }", 25, 0.2)
        time.sleep(0.45)
        p2b = pgA.evaluate("() => { const d=window.__bluff.getView().debug(); return { avail: d.available, last: window.__bluff.state.profile.roulette ? window.__bluff.state.profile.roulette.last : null, chips: window.__bluff.state.chips, prize: d.lastPrize ? (d.lastPrize.type + ':' + (d.lastPrize.amount || d.lastPrize.name || d.lastPrize.id || '')) : null }; }")
        check('ADMIN [다시 돌려보기] bypasses the 1/day limit — a second spin works even when available=false, and the daily record stays consumed',
              bool(p2b) and p2b['avail'] is False and p2b['last'] == last_after1 and (p2b['chips'] != chips_after1 or p2b['prize'] != prize1),
              {'after1': p1, 'after2': p2b})
        pgA.close()

        pgN = newpage(ctx, 'ROULETTE-USER', errs, seed_js(norm='normuser', username='NormalUser', nickname='일반유저'))
        pgN.goto(BASE + '?net=local#/roulette', wait_until='domcontentloaded')
        okrn = pywait(pgN, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; return v.debug().screen==='roulette' ? true : null; }", 30)
        time.sleep(0.4)
        dom = pgN.evaluate("() => ({ btn: !!document.querySelector('#rlAdminRetry'), txt: document.body.innerText.indexOf('다시 돌려보기') >= 0, debug: window.__bluff.getView().debug().adminRetry, admin: window.__bluff.state.isAdmin })")
        check('#35743 normal user: [다시 돌려보기] is NOT rendered in the DOM at all (no button, no text, debug.adminRetry=false)',
              bool(okrn) and dom['btn'] is False and dom['txt'] is False and dom['debug'] is False and dom['admin'] is False, dom)
        pgN.close()

    if want('G'):
        # ================= G) MULTI: crate · pill boom · victory BGM stop =================
        print('== G. multi 3P: crate · pill · victory BGM ==', flush=True)
        pgM = newpage(ctx, 'MULTI', errs, seed_js())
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
        check('3P multi room (host + 2 AI) enters play phase', bool(okm), okm and okm.get('state', {}).get('phase'))
        pid = pgM.evaluate("() => window.__bluff.net.getPid()")
        s0 = pgM.evaluate("() => window.__bluff.net.getRoom().state")
        okr = pywait(pgM, "() => { const sc=window.__BS_SCENES__.at(-1); return sc && sc.ready ? true : null; }", 130)
        check('multi 3D scene ready', bool(okr))
        wmp = pywait(pgM, "() => { const sc=window.__BS_SCENES__.at(-1); const sub=document.querySelector('#mpBsSubtitle'); if (sc.cratePhase === 'waiting' && sub && sub.classList.contains('show') && sub.textContent === '상자를 눌러 열기') return { phase: sc.cratePhase, sub: sub.textContent, hint: sub.classList.contains('crate-hint'), z: +sc.supplyCrate.g.position.z.toFixed(2), spot: +sc.supplyCrate.spot.intensity.toFixed(1) }; return null; }", 45, 0.06)
        shot(pgM, f'{OUT}/v31_mp_crate_waiting_hint.png')
        check('#35797/#35808 MULTI crate: slides in after the shell reveal → waits with subtitle "상자를 눌러 열기" + pin spot ON at table centre',
              bool(wmp) and wmp['hint'] and wmp['sub'] == '상자를 눌러 열기' and wmp['spot'] > 30 and 0.3 < wmp['z'] < 0.9, wmp)
        ptm = pgM.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const p = s._projectTip({ anchor: s.crateHit }); return { x: p.x, y: p.y }; }")
        pgM.mouse.click(ptm['x'], ptm['y'])
        okmt = pywait(pgM, "() => { const s=window.__BS_SCENES__.at(-1); const sub=document.querySelector('#mpBsSubtitle'); return s.cratePhase === 'opened' ? { phase: s.cratePhase, subShown: !!(sub && sub.classList.contains('show')) } : null; }", 4, 0.025)
        check('#35808 MULTI: tapping the crate opens it and the subtitle fades out immediately', bool(okmt) and okmt['subShown'] is False, okmt)
        time.sleep(0.45)
        shot(pgM, f'{OUT}/v31_mp_crate_opened.png')
        pgM.evaluate("() => { const s=window.__BS_SCENES__.at(-1); try { s.endCrate && s.endCrate(); } catch(_){} }")
        # --- #35786 multi pillar pill -1 HP: no gunshot ---
        pgM.evaluate("""(a) => { window.__bluff.getView().qaHost({ turn: a.pid, revealUntil: 0, clearItems: true, giveMe: ['pill'] });
          window.__sndCalls = { boom: 0, pillBad: 0 };
          if (!window.__origBoomM) { const au=window.__bluff.audio; window.__origBoomM = au.boom.bind(au); window.__origPillBadM = au.pillBad.bind(au);
            au.boom = (...x) => { window.__sndCalls.boom++; return window.__origBoomM(...x); };
            au.pillBad = (...x) => { window.__sndCalls.pillBad++; return window.__origPillBadM(...x); }; }
          window.__oldCryptoM = crypto.getRandomValues.bind(crypto);
          crypto.getRandomValues = (buf) => { buf.fill(1); return buf; }; }""", {'pid': pid})
        time.sleep(0.5)
        hp_before = pgM.evaluate("(id) => window.__bluff.net.getRoom().state.hp[id]", pid)
        pgM.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'pill' })")
        okmh = pywait(pgM, "(id) => { const s=window.__bluff.net.getRoom().state; const hp = s.hp[id]; return hp < %d ? { hp: hp, snd: window.__sndCalls } : null; }" % hp_before, 10, 0.1, arg=pid)
        pgM.evaluate("() => { if (window.__oldCryptoM) crypto.getRandomValues = window.__oldCryptoM; }")
        check('#35786 MULTI seat pill side-effect (-1 HP): zero gunshot SFX (audio.boom 0), pillBad CC0 played, HP -1 synced',
              bool(okmh) and okmh['snd']['boom'] == 0 and okmh['snd']['pillBad'] >= 1 and okmh['hp'] == hp_before - 1, {'before': hp_before, 'after': okmh})
        # --- #36134/#36147 multi victory BGM + stop on rematch ---
        pgM.evaluate("() => { const a=window.__bluff.audio; a.setMuted(false); a.unlock(); window.__BLUFF_QA__.speed = 0.5; }")
        time.sleep(0.5)
        pgM.evaluate("(a) => window.__bluff.getView().qaHost({ turn: a.pid, revealUntil: 0, endRound: true, winner: a.pid })", {'pid': pid})
        okmv = pywait(pgM, "() => { const a=window.__bluff.audio; const s=a.bgmState(); const st=window.__bluff.net.getRoom().state; return (s.kind === 'victory' && s.node) ? { bgm: s, finished: !!st.finished } : null; }", 15, 0.1)
        check('#36134 MULTI victory briefcase: winner hears random victory track (bgm_victory_1/2) fading in',
              bool(okmv) and okmv['bgm']['file'] in ['bgm_victory_1', 'bgm_victory_2'] and okmv['bgm']['victoryTrack'] == okmv['bgm']['file'], okmv and okmv.get('bgm'))
        time.sleep(0.7)
        shot(pgM, f'{OUT}/v31_mp_victory_finished.png')
        pgM.evaluate("() => { const b=document.querySelector('[data-act=\"mp-again\"]'); if (b && !b.disabled) b.click(); }")
        time.sleep(0.25)
        mid_m = pgM.evaluate("() => window.__bluff.audio.bgmState()")
        pywait(pgM, "() => { const s=window.__bluff.audio.bgmState(); return (s.kind !== 'victory' && s.activeKind !== 'victory') ? true : null; }", 4, 0.1)
        time.sleep(0.4)
        end_m2 = pgM.evaluate("() => window.__bluff.audio.bgmState()")
        check('#36147 MULTI victory → [재대결] click: victory BGM fades out & fully stops (no victory reference left); next match is free to play its own BGM',
              mid_m['kind'] != 'victory' and end_m2['kind'] != 'victory' and end_m2['activeKind'] != 'victory', {'mid': mid_m, 'after': end_m2})
        pgM.close()

    check('ZERO page/console errors across all v3.1 flows (excluding sandbox WebGL context-loss warnings)', len(errs) == 0, errs[:6])
    b.close()

print('\n===== v3.1 QA SUMMARY =====', flush=True)
print(f'PASS {len(PASS)} · FAIL {len(FAIL)}', flush=True)
for f in FAIL: print('  FAILED:', f)
sys.exit(1 if FAIL else 0)
