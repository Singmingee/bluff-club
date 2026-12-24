# v3.4.5 #38889 — recapture shop THEME thumbnails from the real SEATED solo view (dealer face · table · room wall/window/bulb),
# HUD hidden, cropped to 640×400 WebP. THEMES env: comma list of theme ids (default all 5).
import os, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9395'))
OUT = f'{ROOT}/tests/tmp/v345_thumbs'; os.makedirs(OUT, exist_ok=True)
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
owned = {'title': ['rookie', 'deadeye'], 'finish': ['gunmetal'], 'crt': ['emerald'], 'mask': ['gas_black'], 'gunmodel': ['base', 'tactical_pump'], 'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': ['saw_rusted'], 'theme': ['fluorescent', 'bloodmoon', 'warehouse', 'bunker', 'wine_cellar']}
eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': 'gas_black', 'gunmodel': 'tactical_pump', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': {'saw': 'saw_rusted'}}
def seed_js(room, mood):
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': 777777, 'bestChips': 9999, 'streak': 0, 'bestStreak': 0, 'lastDaily': None, 'lastBailout': 0, 'muted': True, 'wildOn': True,
            'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal', 'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [], 'stats': {},
            'lbMe': {'net': 0, 'wins': 0, 'played': 0}, 'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0}, 'lastRoomPass': '',
            'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0}, 'shop': {'owned': owned, 'equipped': eq},
            'settings': {'autoOpenCrate': True, 'roomTheme': room, 'lightMood': mood},
            'jackpot': {'lastFree': None, 'tickets': {'spin': 0, 'skin': 0, 'discount': 0, 'minigame': 0}, 'lossStreak': 0, 'totalSpins': 0, 'bestWin': 0, 'lastResult': None}, 'updatedAt': 123}
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': False, 'profile': prof}}
    return ("localStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.5');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.5');"
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
HIDE = """() => { for (const s of ['#topbar','#bsHud','#bs3dSubtitle','#bs3dPrompt','#bs3dTip','#bs3dCancel','#bs3dItemConfirm','#bs3dAimLabels','#bs3dTip','.global-notice','#updateBanner','.toast-root','#modalRoot','#fxLayer','#bs3dBlackout','#bs3dDefibFlash','#phoneNav']) document.querySelectorAll(s).forEach(e => { e.style.display = 'none'; }); const st = document.querySelector('#bs3dStage'); if (st) { st.style.top = '0px'; } const sc = document.querySelector('.screen.bs3d'); if (sc) { sc.style.top = '0px'; } }"""
def wait(pg, expr, timeout=60, every=0.1, arg=None):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as ex:
            last = 'ERR ' + str(ex)[:120]
        time.sleep(every)
    return last
def shot(pg, path):
    for _ in range(4):
        try:
            pg.screenshot(path=path, timeout=60000); return True
        except Exception:
            time.sleep(0.8)
    return False
QA = "(c) => window.__bluff.getView().qaState(Object.assign({ round:2, maxHp:4, hp:{player:3,dealer:2}, phase:'player', turn:'player', busy:false, tension:false, turnTimer:null, toolsThisTurn:0, shells:['L','B','L','B'], remaining:{live:2,blank:2}, comp:{live:2,blank:2}, items:{magnifier:1,saw:1,drink:1,charge:1}, itemSlots:['magnifier','saw','drink','charge',null,null,null,null], ditems:{cuffs:1,phone:1}, dealerSlots:['cuffs','phone',null,null,null,null,null,null] }, c||{}))"
JOBS = [('fluorescent', 'basement', 'fluorescent'), ('bloodmoon', 'basement', 'bloodmoon'), ('warehouse', 'warehouse', 'tungsten'), ('bunker', 'bunker', 'tungsten'), ('wine_cellar', 'wine_cellar', 'tungsten')]
want = os.environ.get('THEMES', 'warehouse,bunker,wine_cellar,bloodmoon,fluorescent').split(',')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
    for tid, room, mood in JOBS:
        if tid not in want: continue
        done = False
        for attempt in range(2):
            ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
            pg = ctx.new_page(); pg.set_default_timeout(45000)
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:160]) if 'WebGL' not in str(e) else None)
            pg.add_init_script(seed_js(room, mood))
            pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
            wait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 90)
            wait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.reveal||!s.reveal.active) return null; return true; }", 25, 0.05)
            ready = wait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && !d.busy && !d.drawing && !d.crateWaiting && d.shells.length>0) ? true : null; }", 45, 0.15)
            if not ready:
                for _ in range(80):
                    pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
                    if pg.evaluate("() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && !d.busy && !d.drawing && d.shells.length>0) ? true : null; }"): break
                    time.sleep(0.3)
            seated = False
            for att in range(60):
                if att % 4 == 0: pg.evaluate(QA, {'aim': None, 'aimSelect': False})
                time.sleep(0.25)
                cam = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); return s.camera ? [s.camera.position.x, s.camera.position.y, s.camera.position.z] : null; }")
                if cam and abs(cam[0]) < 0.05 and abs(cam[1] - 0.92) < 0.03 and abs(cam[2] - 2.62) < 0.08: seated = True; break
            if not seated:
                pg.close(); ctx.close(); continue
            pg.evaluate(QA, {'aim': None, 'aimSelect': False}); time.sleep(0.7)
            pg.evaluate(HIDE); time.sleep(0.6); pg.evaluate(HIDE); time.sleep(0.25)
            raw = f'{OUT}/{tid}_raw.png'
            if not shot(pg, raw): pg.close(); ctx.close(); continue
            im = Image.open(raw).convert('RGB')
            w, h = im.size
            ch = int(w * 0.625)  # 16:10 band (640×400)
            top = max(0, (h - ch) // 2)
            im2 = im.crop((0, top, w, top + ch)).resize((640, 400), Image.LANCZOS)
            im2.save(f'{OUT}/{tid}.jpg', quality=92)
            im2.save(f'{OUT}/{tid}.webp', quality=86, method=6)
            print('captured', tid, 'seated', seated, 'errors', errs[:2], flush=True)
            pg.close(); ctx.close(); done = True; break
        if not done: print('FAILED', tid, flush=True)
    b.close()
