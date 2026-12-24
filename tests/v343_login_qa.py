# v3.4.3 QA (#38462 bunker · #38499/#38527 mobile login hardening — same mock-RTDB cross-browser login suite as v3.4.2)
#   S) static checks: version v25 · ?v=3.4.2 · room GLBs · ROOM_THEMES · theme thumbs · auth copy
#   R) runtime: mock Firebase RTDB → cloud credential record (salt + SHA-256 hash, never the PIN)
import os, sys, time, json, hashlib, threading, http.server, socketserver, functools, urllib.parse
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9395'))
MOCK_PORT = int(os.environ.get('MOCK_PORT', '9396'))
OUT = f'{ROOT}/screenshots/v343'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']
PASS = []; FAIL = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + ((' :: ' + str(extra)[:400]) if extra != '' else ''), flush=True)
    (PASS if cond else FAIL).append(name)

def sha_pin(pin, salt):
    return 'sha256$' + hashlib.sha256(('bluffclub|' + salt + ':' + str(pin)).encode()).hexdigest()

# ---------------- mock Firebase RTDB ----------------
class MockDB:
    store = {}
    lock = threading.Lock()
    calls = []
class MockH(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,PUT,PATCH,DELETE,OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
    def _segs(self):
        path = urllib.parse.urlparse(self.path).path
        if path.endswith('.json'): path = path[:-5]
        return [urllib.parse.unquote(s) for s in path.strip('/').split('/') if s != '']
    def _node(self, segs):
        cur = MockDB.store
        for s in segs:
            if not isinstance(cur, dict) or s not in cur: return None
            cur = cur[s]
        return cur
    def _set(self, segs, val):
        cur = MockDB.store
        for s in segs[:-1]:
            if not isinstance(cur.get(s), dict): cur[s] = {}
            cur = cur[s]
        if val is None: cur.pop(segs[-1], None)
        else: cur[segs[-1]] = val
    def _patch(self, segs, val):
        cur = MockDB.store
        for s in segs[:-1]:
            if not isinstance(cur.get(s), dict): cur[s] = {}
            cur = cur[s]
        old = cur.get(segs[-1])
        def merge(a, b):
            if isinstance(a, dict) and isinstance(b, dict):
                out = dict(a)
                for k, v in b.items():
                    out[k] = merge(a.get(k), v) if k in a else v
                return out
            return b
        cur[segs[-1]] = merge(old, val) if old is not None else val
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_GET(self):
        with MockDB.lock:
            v = self._node(self._segs())
            MockDB.calls.append(['GET', self.path])
        body = json.dumps(v).encode() if v is not None else b'null'
        self.send_response(200); self._cors(); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def _read(self):
        n = int(self.headers.get('Content-Length') or 0)
        raw = self.rfile.read(n) if n else b'null'
        return json.loads(raw.decode() or 'null')
    def do_PUT(self):
        v = self._read()
        with MockDB.lock:
            self._set(self._segs(), v); MockDB.calls.append(['PUT', self.path])
        self.send_response(200); self._cors(); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(json.dumps(v).encode())
    def do_PATCH(self):
        v = self._read()
        with MockDB.lock:
            self._patch(self._segs(), v); MockDB.calls.append(['PATCH', self.path])
        self.send_response(200); self._cors(); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(b'null')
    def do_DELETE(self):
        with MockDB.lock:
            self._set(self._segs(), None); MockDB.calls.append(['DELETE', self.path])
        self.send_response(200); self._cors(); self.end_headers(); self.wfile.write(b'null')

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=httpd.serve_forever, daemon=True).start()
mock = socketserver.ThreadingTCPServer(('127.0.0.1', MOCK_PORT), MockH); threading.Thread(target=mock.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'
MOCK_URL = f'http://127.0.0.1:{MOCK_PORT}'

# ============================== S) STATIC ==============================
def static_checks():
    ver = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
    check('version.json v:26 · label v3.4.3', ver.get('v') == 26 and ver.get('label') == 'v3.4.3', [ver.get('v'), ver.get('label')])
    check('version.json notes: top 2 = bunker fix + mobile login', any('지하 벙커' in n for n in ver['notes'][:2]) and any('모바일 로그인' in n for n in ver['notes'][:2]), ver['notes'][:2])
    upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
    check('update.js APP_VERSION 26 · APP_LABEL v3.4.3 · What\'s New has both notes', 'APP_VERSION = 26' in upd and "APP_LABEL = 'v3.4.3'" in upd and '지하 벙커 시야 수정' in upd and '모바일 로그인 안정화' in upd)
    stale = 0
    for dp, dn, fn in os.walk(f'{ROOT}/js'):
        for f in fn:
            if f.endswith('.js'): stale += open(os.path.join(dp, f), encoding='utf-8').read().count('?v=3.4.2')
    stale += open(f'{ROOT}/index.html', encoding='utf-8').read().count('?v=3.4.2')
    check('no stale ?v=3.4.2 left (0)', stale == 0, stale)
    n343 = open(f'{ROOT}/index.html', encoding='utf-8').read().count('?v=3.4.3')
    check('index.html assets all ?v=3.4.3 (+ css/v343.css)', n343 >= 20 and 'css/v343.css?v=3.4.3' in open(f'{ROOT}/index.html', encoding='utf-8').read(), n343)
    osc = 0
    for dp, dn, fn in os.walk(f'{ROOT}/js'):
        for f in fn:
            if f.endswith('.js'): osc += open(os.path.join(dp, f), encoding='utf-8').read().count('createOscillator')
    check('createOscillator 0', osc == 0, osc)
    sc = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
    check('ROOM_THEMES: wine_cellar rotY π/2+0.068 · scale 1.22 · oz 0 · ox 0.18 · homeCam', 'rotY: Math.PI / 2 + 0.068, scale: 1.22, oy: -0.15, oz: 0, ox: 0.18' in sc and 'homeCam: { y: 1.25, rad: 4.0' in sc)
    check('ROOM_THEMES: bunker rotY π/2 · scale 1.16 · oz -0.492 · ox 0.3', "file: 'bunker.glb', rotY: Math.PI / 2, scale: 1.16, oy: 0, oz: -0.492, ox: 0.3" in sc and 'spotProps' in sc)
    check('SHELL RACK felt cover: cloned slab material + tone match (no more grey patch)', 'rackMat = baseMat.clone()' in sc and 'rackMat.color.multiply(new THREE.Color(0.90, 0.82, 0.81))' in sc)
    # room GLB surgery results
    sys.path.insert(0, '/workspace/tmp/v342')
    try:
        from glbtools import read_glb
        js_w, _ = read_glb(f'{ROOT}/assets/rooms/warehouse.glb')
        names_w = [m.get('name', '') for m in js_w['meshes']]
        mats_w = [m.get('name', '') for m in js_w['materials']]
        check('warehouse: rubble (gravas) removed · concrete floor material sol-beton present', not any(n.startswith('gravas') for n in names_w) and 'sol-beton' in mats_w and any(m.get('name') == 'material_7' for m in js_w['meshes']), [len(names_w), mats_w[-1]])
        floor_pr = [js_w['meshes'][i]['primitives'][0] for i, m in enumerate(js_w['meshes']) if m.get('name') == 'material_7'][0]
        check('warehouse: ground mesh now uses sol-beton (textured concrete)', mats_w[floor_pr['material']] == 'sol-beton')
        js_wc, _ = read_glb(f'{ROOT}/assets/rooms/wine_cellar.glb')
        check('wine_cellar: single merged mesh kept after beam removal (~38.8k tris)', len(js_wc['meshes']) == 1, len(js_wc['meshes']))
    except Exception as e:
        check('room GLB inspection', False, str(e))
    for n in ['warehouse', 'bunker', 'wine_cellar']:
        p = f'{ROOT}/assets/shop/theme-{n}.webp'
        im = Image.open(p)
        check(f'theme thumb {n}: 640×400 webp present', im.size == (640, 400), im.size)
    au = open(f'{ROOT}/js/views/auth.js', encoding='utf-8').read()
    check('auth.js copy: SHA-256 hash · same ID/PIN works on other devices', '다른 기기에서도 같은 아이디·비밀번호로 로그인됩니다' in au and '<b>SHA-256 해시</b>' in au)
    st = open(f'{ROOT}/js/core/storage.js', encoding='utf-8').read()
    check('storage.js: shared credential record (salt+hash only) · PATCH merge · backfill · offline message', 'ACCOUNT_AUTH' in st and "method: 'PATCH'" in st and 'syncAccountToCloud' in st and '네트워크에 연결할 수 없어 로그인하지 못했어요' in st and 'authRecordOf' in st)
    net = open(f'{ROOT}/js/multi/net.js', encoding='utf-8').read()
    check('net.js: fbRequest hardened (12s · 3 tries · 350/900 · ?t= · Promise.race · reason)', 'export async function fbRequest' in net and '12000' in net and 'retryDelays = [350, 900]' in net and "'t=' + Date.now()" in net and 'Promise.race' in net and 'err.reason = lastReason' in net)

# ============================== R) RUNTIME ==============================
def seed_js(local_acc=None, session=None, cloud=True):
    # cloud=True → allow cloud account calls (mock URL); leaderboard writes stay blocked (noCloudPush)
    s = "localStorage.clear();"
    if local_acc:
        s += "localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(local_acc) + "));"
    if session:
        s += "localStorage.setItem('bluffclub.session.v1',JSON.stringify(" + json.dumps(session) + "));"
    s += "localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.3');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.3');"
    if cloud:
        s += f"window.BLUFF_CLUB_FIREBASE_URL='{MOCK_URL}';window.__BLUFF_QA__={{skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:false,net:'local'}};"
    else:
        s += "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true,net:'local'};"
    return s

def runtime_checks(b):
    def page(seed):
        ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
        pg = ctx.new_page(); pg.set_default_timeout(30000); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]) if 'WebGL' not in str(e) else None)
        pg.on('console', lambda m: errs.append(m.text[:180]) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
        pg.add_init_script(seed)
        return ctx, pg, errs
    def boot(pg):
        pg.goto(BASE + '?net=local#/rank', wait_until='domcontentloaded')
        t0 = time.time()
        while time.time() - t0 < 25:
            try:
                if pg.evaluate("() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)"): return True
            except Exception: pass
            time.sleep(0.1)
        return False
    # ---- 1) cloud account login on a COMPLETELY EMPTY browser ----
    salt = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
    MockDB.store['bluffClub'] = {'accounts': {'migrated': {
        'username': 'migrated', 'norm': 'migrated', 'salt': salt, 'hash': sha_pin('1234', salt), 'nickname': '이사온유저',
        'createdAt': 1700000000000, 'updatedAt': 1700000001000,
        'profile': {'nickname': '이사온유저', 'chips': 123456, 'bestChips': 150000, 'updatedAt': 1700000001000},
    }}}
    ctx, pg, errs = page(seed_js())
    check('R: boot on #/rank (empty browser)', boot(pg))
    r = pg.evaluate("async () => { const r = await window.__bluff.state.login('migrated', '1234'); return { ok: r.ok, error: r.error || null, username: r.username || null, nickname: r.nickname || null, chips: window.__bluff.state.chips, ident: window.__bluff.state.identity.username, logged: window.__bluff.state.isLoggedIn }; }")
    check('R1 cloud login on empty browser: ok · cloud profile pulled (chips 123456) · session set', r['ok'] and r['chips'] == 123456 and r['ident'] == 'migrated' and r['logged'] and r['nickname'] == '이사온유저', r)
    cached = pg.evaluate("() => { const a = JSON.parse(localStorage.getItem('bluffclub.accounts.v1') || '{}'); const s = JSON.parse(localStorage.getItem('bluffclub.session.v1') || 'null'); return { acc: a.migrated || null, sess: s, raw: localStorage.getItem('bluffclub.accounts.v1') || '' }; }")
    check('R1 cached locally: salt+hash kept (no plain PIN field) · SESSION_KEY stored', bool(cached['acc']) and str(cached['acc'].get('hash', '')).startswith('sha256$') and cached['acc'].get('hash') != '1234' and not any(k in cached['acc'] for k in ('pin', 'password')) and cached['sess'] and cached['sess'].get('norm') == 'migrated', [cached['acc'] and list(cached['acc'].keys()), cached['sess']])
    pg.close(); ctx.close()
    # ---- 2) wrong PIN on empty browser ----
    ctx, pg, errs = page(seed_js()); boot(pg)
    r = pg.evaluate("async () => { const r = await window.__bluff.state.login('migrated', '9999'); return { ok: r.ok, error: r.error || null }; }")
    check('R2 wrong PIN (cloud record): rejected with 일치하지 않습니다', (not r['ok']) and '일치하지 않습니다' in (r['error'] or ''), r)
    pg.close(); ctx.close()
    # ---- 3) unregistered id ----
    ctx, pg, errs = page(seed_js()); boot(pg)
    r = pg.evaluate("async () => { const r = await window.__bluff.state.login('ghostuser_none', '1234'); return { ok: r.ok, error: r.error || null }; }")
    check('R3 unregistered id: 가입되지 않은 닉네임입니다', (not r['ok']) and '가입되지 않은' in (r['error'] or ''), r)
    pg.close(); ctx.close()
    # ---- 4) duplicate signup blocked by the cloud credential record ----
    ctx, pg, errs = page(seed_js()); boot(pg)
    r = pg.evaluate("async () => { const r = await window.__bluff.state.signup('migrated', '5678', '중복시도'); return { ok: r.ok, error: r.error || null }; }")
    check('R4 duplicate signup (empty browser, cloud record exists): 이미 가입된 아이디입니다', (not r['ok']) and '이미 가입된' in (r['error'] or ''), r)
    pg.close(); ctx.close()
    # ---- 5) signup here → login on another (empty) browser, PATCH sync keeps the credential ----
    ctxA, pgA, errsA = page(seed_js()); boot(pgA)
    rA = pgA.evaluate("async () => { const r = await window.__bluff.state.signup('crossuser', '4321', '크로스유저'); window.__bluff.state.save(); return { ok: r.ok, error: r.error || null, nickname: r.nickname || null }; }")
    recA = json.dumps(MockDB.store.get('bluffClub', {}).get('accounts', {}).get('crossuser', {}), ensure_ascii=False)
    check('R5 signup: ok · cloud record {username, norm, salt, hash(sha256$)} · plain PIN never stored', rA['ok'] and '"salt"' in recA and '"hash": "sha256$' in recA and '4321' not in recA and 'crossuser' in recA and '크로스유저' in recA, [rA, recA[:200]])
    time.sleep(1.4)   # let the debounced cloud profile push (PATCH) land
    acc_after = MockDB.store.get('bluffClub', {}).get('accounts', {}).get('crossuser', {})
    check('R5 cloud profile push (PATCH) keeps salt+hash intact', bool(acc_after.get('salt')) and str(acc_after.get('hash', '')).startswith('sha256$') and bool(acc_after.get('profile')), [list(acc_after.keys()), (acc_after.get('profile') or {}).get('nickname')])
    pgA.close(); ctxA.close()
    ctxB, pgB, errsB = page(seed_js()); boot(pgB)
    rB = pgB.evaluate("async () => { const r = await window.__bluff.state.login('crossuser', '4321'); return { ok: r.ok, error: r.error || null, nickname: r.nickname || null, chips: window.__bluff.state.chips, logged: window.__bluff.state.isLoggedIn }; }")
    check('R5 second browser (empty localStorage) logs in with the same ID/PIN', rB['ok'] and rB['nickname'] == '크로스유저' and rB['logged'], rB)
    pgB.close(); ctxB.close()
    # ---- 6) legacy local-only account: boot auto-login backfills the cloud record ----
    lsalt = 'ffffffffffffffffffffffffffffffff'
    local_acc = {'legacyuser': {'username': 'legacyuser', 'norm': 'legacyuser', 'salt': lsalt, 'hash': sha_pin('2468', lsalt), 'createdAt': 1600000000000, 'updatedAt': 1600000000000, 'profile': {'nickname': '레거시', 'chips': 5555, 'updatedAt': 1600000000000}}}
    ctx, pg, errs = page(seed_js(local_acc=local_acc, session={'norm': 'legacyuser'})); boot(pg)
    t0 = time.time(); rec = None
    while time.time() - t0 < 6:
        rec = MockDB.store.get('bluffClub', {}).get('accounts', {}).get('legacyuser')
        if rec and rec.get('hash'): break
        time.sleep(0.2)
    check('R6 legacy local-only account: boot auto-login backfills salt+hash to cloud (background)', bool(rec and rec.get('hash') == sha_pin('2468', lsalt) and rec.get('salt') == lsalt), rec and list(rec.keys()))
    pg.close(); ctx.close()
    # ---- 7) legacy local login (no session) → backfill too ----
    local_acc2 = {'legacy2': {'username': 'legacy2', 'norm': 'legacy2', 'salt': 'a' * 32, 'hash': sha_pin('1357', 'a' * 32), 'createdAt': 1600000000000, 'updatedAt': 1600000000000, 'profile': {'nickname': '레거시2', 'chips': 777, 'updatedAt': 1600000000000}}}
    ctx, pg, errs = page(seed_js(local_acc=local_acc2)); boot(pg)
    r = pg.evaluate("async () => { const r = await window.__bluff.state.login('legacy2', '1357'); return { ok: r.ok, error: r.error || null, chips: window.__bluff.state.chips }; }")
    t0 = time.time(); rec = None
    while time.time() - t0 < 5:
        rec = MockDB.store.get('bluffClub', {}).get('accounts', {}).get('legacy2')
        if rec and rec.get('hash'): break
        time.sleep(0.2)
    check('R7 local-only login works + backfills the credential record', r['ok'] and r['chips'] == 777 and bool(rec and rec.get('hash') == sha_pin('1357', 'a' * 32)), [r, rec and list(rec.keys())])
    pg.close(); ctx.close()
    # ---- 8) offline: cloud unreachable → local login still works · unknown id gets a friendly network error ----
    mock.shutdown(); mock.server_close()
    ctx, pg, errs = page(seed_js()); boot(pg)
    r = pg.evaluate("async () => { const r = await window.__bluff.state.login('migrated', '1234'); return { ok: r.ok, error: r.error || null }; }")
    check('R8 offline + account not on this device: friendly network error', (not r['ok']) and ('네트워크' in (r['error'] or '')), r)
    pg.close(); ctx.close()
    ctx, pg, errs = page(seed_js(local_acc=local_acc2)); boot(pg)
    r = pg.evaluate("async () => { const r = await window.__bluff.state.login('legacy2', '1357'); return { ok: r.ok, error: r.error || null, chips: window.__bluff.state.chips }; }")
    check('R8 offline + local account: login still succeeds', r['ok'] and r['chips'] == 777, r)
    # ---- 9) auth modal copy (fresh browser → login gate modal shows the updated note) ----
    ctx, pg, errs = page(seed_js())
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    t0 = time.time(); shown = False
    while time.time() - t0 < 20:
        try:
            if pg.evaluate("() => { const n = document.querySelector('.modal-auth .auth-note'); return !!(n && n.offsetParent !== null); }"): shown = True; break
        except Exception: pass
        time.sleep(0.1)
    txt = pg.evaluate("() => { const n = document.querySelector('.modal-auth .auth-note'); return n ? n.innerText : document.body.innerText; }")
    check('R9 auth modal copy updated (SHA-256 hash · works on other devices)', shown and ('SHA-256 해시' in txt) and ('다른 기기에서도 같은 아이디·비밀번호로 로그인됩니다' in txt), txt[:160])
    pg.close(); ctx.close()

with sync_playwright() as p:
    static_checks()
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
    runtime_checks(b)
    b.close()
print(f'\n==== v343 login QA: {len(PASS)} PASS · {len(FAIL)} FAIL ====')
for f in FAIL: print('FAILED:', f)
json.dump({'pass': PASS, 'fail': FAIL}, open(f'{ROOT}/tests/results/v343_login_qa.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
