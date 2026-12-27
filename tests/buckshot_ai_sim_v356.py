# BUCKSHOT ROULETTE v3.5.6 — 4-tier AI simulation runner (Playwright headless chromium, no node needed)
#   python3 tests/buckshot_ai_sim_v356.py [games=1000] [seed=20261227]
import os, sys, json, time, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9386'))
GAMES = int(sys.argv[1]) if len(sys.argv) > 1 else 1000
SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 20261227
OUT = f'{ROOT}/tests/results/v356_ai_sim.json'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, env=ENV, args=['--no-sandbox', '--disable-dev-shm-usage'])
    pg = b.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{PORT}/tests/buckshot_ai_sim_v356.html')
    pg.wait_for_function('window.__SIM_READY__ === true', timeout=20000)
    t0 = time.time()
    res = pg.evaluate('([g, s]) => window.__SIM__(g, s)', [GAMES, SEED])
    res['elapsedSec'] = round(time.time() - t0, 2)
    if errs: res['errors'] = errs
    b.close()
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(res, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False, indent=1))
