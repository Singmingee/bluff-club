# DEBT PIT v2.4.1 — 방/포스터/스크린샷 캡처 (before/after 공용)
#   usage: python3 tests/debt_pit_v241_shots.py <tag> [presets...]
import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9594'))
OUT = f'{ROOT}/screenshots/debt-pit-v241'; os.makedirs(OUT, exist_ok=True)
TAG = sys.argv[1] if len(sys.argv) > 1 else 'before'
PRESETS = sys.argv[2:] or ['overview', 'slot', 'shop', 'atm', 'phone', 'drawer', 'door', 'hatch', 'tickets', 'ending', 'curse']
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/debt-pit/'


def wait_room(pg):
    t = time.time()
    while time.time() - t < 120:
        try:
            if pg.evaluate("()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}"):
                return
        except Exception:
            pass
        time.sleep(0.2)


def shots(b, w, h, mobile, dsf, suffix, presets, room_extra=''):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dsf, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(90000)
    pg.goto(URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.5)
    dpr = '1.5' if mobile else '1'
    pg.evaluate('''() => { const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll();
        const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(''' + dpr + '''); d.state().coins=120; d.state().tickets=5; d.grantTickets(0); d.renderAll(); d.updateRoomDisplays();
        ''' + room_extra + ''' }''')
    time.sleep(0.5)
    for pre in presets:
        if pre == 'slotlive':
            pg.evaluate("()=>{ const d=window.__DP__; d.state().phase='roundChoice'; d.renderAll(); d.updateRoomDisplays(); const r=d.room(); r.focus('slot'); r.jumpTo('slot'); r.pump(140,0.05); r.forceRender(); }")
        elif pre == 'choiceroom':
            pg.evaluate("()=>{ const d=window.__DP__; d.state().phase='roundChoice'; d.renderAll(); d.updateRoomDisplays(); const r=d.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(140,0.05); r.forceRender(); }")
        else:
            pg.evaluate("(p)=>{ const d=window.__DP__; if (d.state().phase!=='roundChoice') { d.state().phase='roundChoice'; d.state().spinsLeft=0; } d.renderAll(); d.updateRoomDisplays(); const r=d.room(); r.focus(p); r.jumpTo(p); r.pump(140,0.05); r.forceRender(); }", pre)
        time.sleep(0.45)
        path = f'{OUT}/{TAG}_{suffix}_{pre}.png'
        pg.screenshot(path=path)
        print('shot', path)
    ctx.close()


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
    shots(b, 1024, 768, False, 1, '1024', PRESETS)
    if 'nomobile' not in PRESETS:
        shots(b, 390, 844, True, 2, 'mobile390', ['overview', 'slot'])
    b.close()
