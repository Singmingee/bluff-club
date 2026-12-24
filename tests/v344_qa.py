# v3.4.4 (v:27) QA — #38572/#38581 cross-browser chip · profile instant sync hotfix
#   A) static: version.json v27 · update.js APP_VERSION 27 / v3.4.4 · stale ?v=3.4.3 == 0 · createOscillator == 0
#              storage.js CLOUD_SYNC uses fbRequest (GET/PATCH) · login uses rec.profile · cloudPending guard ·
#              state.pullCloudProfile · main.js boot pull + visibilitychange 5000 ms debounce
#   B) LIVE read-only: clean context → ACCOUNT_AUTH.fetch('lso') + CLOUD_SYNC.pull → chips === live server value
#              (> 10,000, NOT the 10,000 default) · zero non-GET requests to the shared RTDB
#   C) mock RTDB two-browser sync (same-origin /__mock__ REST server, app fetch rewritten to it):
#      ① A signup → 60,000 → buy title 'heart' (→ 40,000) + status → PATCH saved
#      ② fresh B login → immediately 40,000 + owned title + status (rec.profile used, only 1 account GET)
#      ③ B → 77,777 → PATCH saved
#      ④ A visibilitychange (visible) → 5 s debounce → pullCloudProfile → 77,777 + header chip number
#      ⑤ A → 88,888 → B reload → boot pullCloudProfile → 88,888
#      ⑥ fresh C: login whose auth GET is truncated (no profile) + pull fails → local default but cloudPending →
#         state.save() must NOT overwrite server 88,888 → network restored → pullCloudProfile adopts 88,888 →
#         next save pushes 99,999
#      ⑦ A: save() then immediate pullCloudProfile() is skipped while the debounced PATCH is pending (no rollback)
#      ⑧ A: an OLDER server snapshot (updatedAt lowered) never rolls local newest chips back
import os, re, sys, time, json, threading, http.server, socketserver, functools, urllib.parse
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9384'))
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']

# ---------------- mock RTDB (bluffClub/* only, path prefix /__mock__) ----------------
DB = {}
LOCK = threading.Lock()
MOCK_REQS = []

def _segs(path):
    p = path.split('?')[0]
    if p.startswith('/__mock__/'): p = p[len('/__mock__/'):]
    elif p == '/__mock__': p = ''
    if p.endswith('.json'): p = p[:-5]
    return [urllib.parse.unquote(x) for x in p.split('/') if x]

def db_get(segs):
    cur = DB
    for s in segs:
        if not isinstance(cur, dict) or s not in cur: return None
        cur = cur[s]
    return cur

def db_set(segs, val):
    if not segs: return
    cur = DB
    for s in segs[:-1]:
        nxt = cur.get(s)
        if not isinstance(nxt, dict):
            nxt = {}; cur[s] = nxt
        cur = nxt
    if val is None: cur.pop(segs[-1], None)
    else: cur[segs[-1]] = val

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def _is_mock(self): return self.path.startswith('/__mock__')
    def _send_json(self, obj, code=200):
        data = json.dumps(obj, ensure_ascii=False).encode('utf-8') if obj is not None else b'null'
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,PATCH,PUT,DELETE,OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def _body(self):
        try:
            n = int(self.headers.get('Content-Length') or 0)
            return json.loads(self.rfile.read(n).decode('utf-8')) if n else None
        except Exception:
            return None
    def do_OPTIONS(self): self._send_json(None, 204)
    def do_GET(self):
        if not self._is_mock(): return super().do_GET()
        with LOCK:
            MOCK_REQS.append({'m': 'GET', 'p': self.path, 't': round(time.time(), 2)})
            v = db_get(_segs(self.path))
        self._send_json(v, 200)
    def do_PATCH(self):
        if not self._is_mock(): self._send_json({'error': 'nope'}, 404); return
        b = self._body(); segs = _segs(self.path)
        with LOCK:
            MOCK_REQS.append({'m': 'PATCH', 'p': self.path, 't': round(time.time(), 2), 'chips': ((b or {}).get('profile') or {}).get('chips') if isinstance(b, dict) else None})
            if isinstance(b, dict):
                for k, v in b.items():
                    db_set(segs + [x for x in str(k).split('/') if x], v)
            else:
                db_set(segs, b)
            v = db_get(segs)
        self._send_json(v, 200)
    def do_PUT(self):
        if not self._is_mock(): self._send_json({'error': 'nope'}, 404); return
        b = self._body(); segs = _segs(self.path)
        with LOCK:
            MOCK_REQS.append({'m': 'PUT', 'p': self.path, 't': round(time.time(), 2)})
            db_set(segs, b); v = db_get(segs)
        self._send_json(v, 200)
    def do_DELETE(self):
        if not self._is_mock(): self._send_json({'error': 'nope'}, 404); return
        segs = _segs(self.path)
        with LOCK:
            MOCK_REQS.append({'m': 'DELETE', 'p': self.path, 't': round(time.time(), 2)})
            db_set(segs, None)
        self._send_json(None, 200)

socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

R = {'pass': 0, 'fail': 0, 'checks': []}
def ck(name, ok, detail=''):
    R['checks'].append({'name': name, 'ok': bool(ok), 'detail': str(detail)[:500]})
    R['pass' if ok else 'fail'] += 1
    print(('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)[:300]) if detail and not ok else ''), flush=True)

# ---------------- A) static ----------------
V = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
ck('version.json v==27', V.get('v') == 27, V.get('v'))
ck('version.json label==v3.4.4', V.get('label') == 'v3.4.4', V.get('label'))
ck('version.json notes has chip sync hotfix', any('칩·프로필 동기화 핫픽스' in n for n in V.get('notes', [])))
upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
ck('update.js APP_VERSION 27', 'export const APP_VERSION = 27;' in upd)
ck('update.js APP_LABEL v3.4.4', "export const APP_LABEL = 'v3.4.4';" in upd)
stale = []; osc = []; qv343 = []
for root, dirs, files in os.walk(ROOT):
    if any(x in root for x in ('/.git', '/tests', '/screenshots', '/assets', '/videos', '/tools')): continue
    for f in files:
        if not f.endswith(('.js', '.html', '.css')): continue
        p = os.path.join(root, f); s = open(p, encoding='utf-8', errors='ignore').read()
        if '?v=3.4.3' in s: qv343.append(os.path.relpath(p, ROOT))
        if 'createOscillator' in s: osc.append(os.path.relpath(p, ROOT))
        if re.search(r'\?v=3\.4\.[0-2]\b', s): stale.append(os.path.relpath(p, ROOT))
ck('stale ?v=<=3.4.3 == 0', len(qv343) == 0 and len(stale) == 0, (qv343 + stale)[:5])
ck('createOscillator == 0', len(osc) == 0, osc[:5])
idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
ck('index.html loads js/main.js?v=3.4.4 + css/v343.css?v=3.4.4', 'js/main.js?v=3.4.4' in idx and 'css/v343.css?v=3.4.4' in idx)
sto = open(f'{ROOT}/js/core/storage.js', encoding='utf-8').read()
cs_blk = sto.split('export const CLOUD_SYNC = {')[1].split('\n};')[0]
ck('CLOUD_SYNC.push uses fbRequest PATCH /accounts/', "await fbRequest('PATCH', `/accounts/${encodeURIComponent(identity.norm)}`, payload)" in cs_blk)
ck('CLOUD_SYNC.pull uses fbRequest GET /accounts/ with ?t=/retry (fbRequest handles it)', "await fbRequest('GET', `/accounts/${encodeURIComponent(identity.norm)}`, undefined, opts)" in cs_blk)
cs_code = '\n'.join(l for l in cs_blk.split('\n') if not l.strip().startswith('//'))
ck('CLOUD_SYNC no raw fetch() left in push/pull', 'fetch(' not in cs_code.replace('fbRequest(', ''))
ck('CLOUD_SYNC.pull returns { ok, profile, updatedAt } (ok:false on network fail)', "return { ok: false, profile: null, updatedAt: 0, reason }" in cs_blk and "return { ok: true, profile: prof, updatedAt: prof ? (Number(prof.updatedAt) || 0) : 0 }" in cs_blk)
ck('CLOUD_SYNC busy() guards _timer + _pushing', 'busy() {' in cs_blk and '!!this._timer || this._pushing > 0' in cs_blk)
ck('CLOUD_SYNC push blocked while acc.cloudPending', '_pushBlocked(identity)' in cs_blk and 'acc && acc.cloudPending' in cs_blk)
ck('login uses cloudRec.profile immediately (no discard)', "fromCloud && cloudRec && cloudRec.profile && typeof cloudRec.profile === 'object'" in sto and 'remote = cloudRec.profile;' in sto and 'profile: null,\n        cloudPending: true' in sto)
ck('login sets cloudPending when cloud profile unread (never default-overwrite)', 'acc.profile = Object.assign(defaultProfile(acc.username), { updatedAt: 0 });' in sto and 'acc.cloudPending = true;' in sto)
ck('login adopts newer cloud profile for existing local account', 'if (remote && remoteAt > localAt) {' in sto)
ck('login pushes newer local profile (pullOk && localAt > remoteAt)', 'else if (pullOk && acc.profile && localAt > remoteAt)' in sto)
ck('saveProfile strictly increasing updatedAt + skips push while cloudPending', 'profile.updatedAt = Math.max(Date.now(), prevAt + 1);' in sto and 'if (!acc.cloudPending) CLOUD_SYNC.schedulePush(identity, profile);' in sto)
ck('syncAccountToCloud never overwrites existing cloud profile', '!(chk.record && chk.record.profile)' in sto)
ck('Storage.adoptCloudProfile + clearCloudPending exist', 'adoptCloudProfile(identity, remote, remoteAt) {' in sto and 'clearCloudPending(norm) {' in sto)
sta = open(f'{ROOT}/js/core/state.js', encoding='utf-8').read()
ck('state.js imports CLOUD_SYNC + pullCloudProfile()', 'CLOUD_SYNC,' in sta and 'async pullCloudProfile() {' in sta)
ck('state.pullCloudProfile guards busy() before & after pull, updatedAt compare, emit()', sta.count('CLOUD_SYNC.busy()') >= 2 and 'if (!pending && res.updatedAt <= localAt) return false;' in sta and 'this.emit();' in sta.split('async pullCloudProfile()')[1][:2200])
mj = open(f'{ROOT}/js/main.js', encoding='utf-8').read()
ck('main.js boot pull + visibilitychange 5000 ms debounce', 'state.pullCloudProfile()' in mj and "document.addEventListener('visibilitychange'" in mj and '}, 5000);' in mj)
ck('main.js visibilitychange checks visible + isLoggedIn', "document.visibilityState !== 'visible' || !state.isLoggedIn" in mj)

FB = 'https://card-game-e5dc6-default-rtdb.firebaseio.com'
MOCK_INIT = """
(() => {
  const root = location.origin + '/__mock__';
  const FB = 'https://card-game-e5dc6-default-rtdb.firebaseio.com';
  const real = window.fetch.bind(window);
  window.__fbFetchLog = [];
  window.__acctGets = 0;
  window.__netFlags = {};
  window.fetch = (input, init) => {
    let url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!url.startsWith(FB)) return real(input, init);
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    const rest = url.slice(FB.length);
    window.__fbFetchLog.push({ method, url: rest, at: Math.round(performance.now()) });
    const f = window.__netFlags || {};
    if (rest.includes('/accounts/qa_sync_a.json')) {
      if (method === 'GET') {
        window.__acctGets = (window.__acctGets || 0) + 1;
        if (typeof f.failAccountGetAfter === 'number' && window.__acctGets > f.failAccountGetAfter) {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        if (f.truncateAuth && window.__acctGets === 1) {
          return real(root + rest, init).then(async (r) => {
            const j = await r.json();
            if (j && typeof j === 'object') delete j.profile;
            return new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } });
          });
        }
      } else if (f.blockAccountWrites) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
    }
    return real(root + rest, init);
  };
})();
"""
SEED_MOCK = "localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.4');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.4');window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,quality:'low'};"

def wait(pg, expr, timeout=25, every=0.15):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr)
            if last: return last
        except Exception as ex:
            last = 'ERR ' + str(ex)[:120]
        time.sleep(every)
    return last

def new_ctx(b, tag, w=1024, h=768, mobile=False, init=None):
    ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: errs.append(m.text[:200]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
    if init: pg.add_init_script(init)
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    ok = wait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30)
    return ctx, pg, errs, ok

def db_account(norm):
    with LOCK:
        return json.loads(json.dumps(db_get(['bluffClub', 'accounts', norm])))

def db_account_mut(norm, fn):
    with LOCK:
        acc = db_get(['bluffClub', 'accounts', norm])
        if acc: fn(acc)

def mock_log():
    with LOCK:
        return json.loads(json.dumps(MOCK_REQS))

def wait_db_chips(norm, val, timeout=8, every=0.2):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if ((db_account(norm) or {}).get('profile') or {}).get('chips') == val: return True
        time.sleep(every)
    return False

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

    # ================= B) LIVE read-only lso =================
    LOG_INIT = """
(() => { const real = window.fetch.bind(window); window.__fbLogReal = [];
  window.fetch = (input, init) => { const u = typeof input === 'string' ? input : (input && input.url) || '';
    if (u.startsWith('https://card-game-e5dc6-default-rtdb.firebaseio.com')) {
      const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      window.__fbLogReal.push({ method, url: u.slice(56) });
      // QA read-only: never let background presence/notice writes touch the shared RTDB during this check
      if (method !== 'GET') return Promise.reject(new TypeError('blocked read-only QA'));
    }
    return real(input, init); }; })();
"""
    ctx, pg, errs, ok = new_ctx(b, 'live', 360, 780, True, "localStorage.clear();window.__BLUFF_QA__={skippedGlide:true,speed:1};" + LOG_INIT)
    ck('live: app booted (clean context)', ok)
    live = pg.evaluate("""async () => {
        const s = await import('./js/core/storage.js?v=3.4.4');
        const r = await s.ACCOUNT_AUTH.fetch('lso');
        const has = !!(r && r.ok && r.record);
        const p = has && r.record.profile ? r.record.profile : null;
        const pulled = await s.CLOUD_SYNC.pull({ norm: 'lso', username: 'lso' });
        const after = await s.ACCOUNT_AUTH.fetch('lso');
        return { ok: r && r.ok, reason: r && r.reason, hasProfile: !!p, authChips: p ? p.chips : null, profileUpdatedAt: p ? p.updatedAt : null,
                 pullOk: !!(pulled && pulled.ok), pullChips: pulled && pulled.profile ? pulled.profile.chips : null, pullAt: pulled ? pulled.updatedAt : null,
                 afterChips: after && after.record && after.record.profile ? after.record.profile.chips : null,
                 nonGet: (window.__fbLogReal || []).filter(x => x.method !== 'GET' && x.url.includes('/accounts/')),
                 blockedWrites: (window.__fbLogReal || []).filter(x => x.method !== 'GET' && !x.url.includes('/accounts/')).length };
    }""")
    ck('LIVE lso: ACCOUNT_AUTH.fetch record carries profile.chips (>10,000)', live.get('ok') and live.get('hasProfile') and isinstance(live.get('authChips'), (int, float)) and live.get('authChips') != 10000 and live.get('authChips') > 10000, json.dumps(live, ensure_ascii=False)[:400])
    ck('LIVE lso: CLOUD_SYNC.pull (fbRequest) returns the same chips', live.get('pullOk') and live.get('pullChips') == live.get('authChips') and live.get('pullAt') == live.get('profileUpdatedAt'), json.dumps(live, ensure_ascii=False)[:400])
    ck('LIVE lso: read-only — zero non-GET requests to /accounts/, chips unchanged after', len(live.get('nonGet', [])) == 0 and live.get('afterChips') == live.get('authChips'), live.get('nonGet'))
    print('   LIVE lso →', json.dumps({k: live.get(k) for k in ('ok', 'authChips', 'pullOk', 'pullChips', 'profileUpdatedAt')}, ensure_ascii=False), flush=True)
    ck('live: no page/console errors', len(errs) == 0, errs[:3])
    pg.close(); ctx.close()

    # ================= C) mock two-browser sync =================
    # --- context A ---
    ctxA, pgA, errsA, okA = new_ctx(b, 'A', 1024, 768, False, SEED_MOCK + MOCK_INIT)
    ck('mock A booted', okA)
    a1 = pgA.evaluate("""async () => {
        const st = window.__bluff.state;
        const r = await st.signup('qa_sync_a', '1234', 'QAA');
        await new Promise(r => setTimeout(r, 150));
        st.profile.chips = 60000;
        const bought = st.buyItem('title', 'heart');
        st.equipItem('title', 'heart');
        st.setStatus('크로스싱크');
        return { ok: r && r.ok, bought, chips: st.chips, ninfo: st.titleInfo(), nick: st.nickname, norm: st.identity.norm };
    }""")
    ck('① A signup → buy title heart (60,000 → 40,000) + equip + status', a1.get('ok') and a1.get('bought') and a1.get('chips') == 40000, json.dumps(a1, ensure_ascii=False))
    time.sleep(1.8)
    accA = db_account('qa_sync_a') or {}
    pA = accA.get('profile') or {}
    ck('① mock DB: PATCH stored credentials + profile 40,000 + owned/equipped title heart + status', accA.get('hash') and accA.get('salt') and pA.get('chips') == 40000 and 'heart' in ((pA.get('shop') or {}).get('owned', {}).get('title') or []) and ((pA.get('shop') or {}).get('equipped', {}).get('title') == 'heart') and pA.get('status') == '크로스싱크', json.dumps({'chips': pA.get('chips'), 'owned': (pA.get('shop') or {}).get('owned', {}).get('title'), 'equipped': (pA.get('shop') or {}).get('equipped', {}).get('title'), 'status': pA.get('status')}, ensure_ascii=False))
    ck('① mock DB: PATCH (merge) kept credential fields — never PUT', any(r['m'] == 'PATCH' for r in mock_log() if '/accounts/qa_sync_a.json' in r['p']) and not any(r['m'] == 'PUT' for r in mock_log() if '/accounts/' in r['p']))

    # --- context B: fresh browser login ---
    ctxB, pgB, errsB, okB = new_ctx(b, 'B', 390, 844, True, SEED_MOCK + MOCK_INIT)
    ck('mock B booted (clean localStorage)', okB and pgB.evaluate("() => Object.keys(JSON.parse(localStorage.getItem('bluffclub.accounts.v1')||'{}')).length") == 0)
    b1 = pgB.evaluate("""async () => {
        const st = window.__bluff.state;
        const before = window.__fbFetchLog.filter(x => x.url.includes('/accounts/qa_sync_a.json')).length;
        const r = await st.login('qa_sync_a', '1234');
        const acctGets = window.__fbFetchLog.filter(x => x.url.includes('/accounts/qa_sync_a.json') && x.method === 'GET').length - before;
        const p = st.profile;
        return { ok: r && r.ok, chips: st.chips, nick: st.nickname, status: p.status, ownedTitle: p.shop.owned.title, equippedTitle: p.shop.equipped.title,
                 titleText: st.titleInfo(), acctGets, cloudPending: !!(JSON.parse(localStorage.getItem('bluffclub.accounts.v1')||'{}').qa_sync_a || {}).cloudPending };
    }""")
    ck('② fresh B login → chips 40,000 immediately (rec.profile used)', b1.get('ok') and b1.get('chips') == 40000, json.dumps(b1, ensure_ascii=False)[:400])
    ck('② fresh B login → title owned/equipped heart + status 크로스싱크 + title text', 'heart' in (b1.get('ownedTitle') or []) and b1.get('equippedTitle') == 'heart' and b1.get('status') == '크로스싱크' and '강심장' in json.dumps(b1.get('titleText') or {}, ensure_ascii=False), json.dumps(b1.get('titleText'), ensure_ascii=False))
    ck('② fresh B login → single account GET (no redundant pull), cloudPending cleared', b1.get('acctGets') == 1 and b1.get('cloudPending') is False, b1.get('acctGets'))
    chipB = wait(pgB, "() => { const e = document.getElementById('chipNum'); return e && e.textContent.trim() === '40,000' ? e.textContent.trim() : null; }", 6, 0.25)
    ck('② header chip pill shows 40,000', chipB == '40,000', chipB)
    time.sleep(3.0)  # let the lobby 3D build settle on the software renderer

    # --- B changes to 77,777 ---
    b2 = pgB.evaluate("""() => { const st = window.__bluff.state; window.__saveT0 = Math.round(performance.now()); st.profile.chips = 77777; st.save(); return st.chips; }""")
    ok_db3 = wait_db_chips('qa_sync_a', 77777, 30)
    if not ok_db3:
        print('   B debug → saveT0', pgB.evaluate("() => window.__saveT0"), 'log', json.dumps(pgB.evaluate("() => window.__fbFetchLog.slice(-8)")), 'busy', pgB.evaluate("() => window.BLUFF_CLUB.cloudSync.busy()"), flush=True)
    ck('③ B → 77,777 pushed via PATCH', b2 == 77777 and ok_db3, (db_account('qa_sync_a') or {}).get('profile', {}).get('chips'))

    # --- A comes back to the tab: visibilitychange visible → 5 s debounce → pull ---
    pgA.evaluate("""() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
        Object.defineProperty(document, 'hidden', { value: false, configurable: true });
        document.dispatchEvent(new Event('visibilitychange')); }""")
    time.sleep(2.0)
    mid = pgA.evaluate("() => window.__bluff.state.chips")
    ck('④ A still 40,000 at 2 s (5 s debounce respected)', mid == 40000, mid)
    a2 = wait(pgA, "() => window.__bluff.state.chips === 77777 ? window.__bluff.state.chips : null", 8, 0.25)
    ck('④ A visibilitychange → pullCloudProfile adopts 77,777', a2 == 77777, a2)
    chipA = wait(pgA, "() => { const e = document.getElementById('chipNum'); return e && e.textContent.trim() === '77,777' ? e.textContent.trim() : null; }", 8, 0.25)
    ck('④ A header chip pill animated to 77,777', chipA == '77,777', chipA)

    # --- A → 88,888; B reload → boot pullCloudProfile ---
    pgA.evaluate("() => { const st = window.__bluff.state; st.profile.chips = 88888; st.save(); }")
    ok_db5 = wait_db_chips('qa_sync_a', 88888, 8)
    ck('⑤ A → 88,888 pushed', ok_db5, (db_account('qa_sync_a') or {}).get('profile', {}).get('chips'))
    pgB.reload(wait_until='domcontentloaded')
    okB2 = wait(pgB, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30)
    bb = wait(pgB, "() => window.__bluff.state.isLoggedIn && window.__bluff.state.chips === 88888 ? window.__bluff.state.chips : null", 10, 0.25)
    ck('⑤ B reload → boot pullCloudProfile → 88,888', okB2 and bb == 88888, bb)
    chipB2 = wait(pgB, "() => { const e = document.getElementById('chipNum'); return e && e.textContent.trim() === '88,888' ? e.textContent.trim() : null; }", 8, 0.25)
    ck('⑤ B header chip pill after boot pull → 88,888', chipB2 == '88,888', chipB2)

    # --- ⑥ fresh C: unreadable cloud profile → cloudPending guard ---
    ctxC, pgC, errsC, okC = new_ctx(b, 'C', 390, 844, True, SEED_MOCK + MOCK_INIT)
    ck('mock C booted (clean localStorage)', okC)
    c1 = pgC.evaluate("""async () => {
        const st = window.__bluff.state;
        window.__acctGets = 0;
        window.__netFlags = { truncateAuth: true, failAccountGetAfter: 1, blockAccountWrites: true };
        const before = window.__fbFetchLog.filter(x => x.url.includes('/accounts/qa_sync_a.json')).length;
        const r = await st.login('qa_sync_a', '1234');
        const acctGets = window.__fbFetchLog.filter(x => x.url.includes('/accounts/qa_sync_a.json') && x.method === 'GET').length - before;
        const acc = (JSON.parse(localStorage.getItem('bluffclub.accounts.v1')||'{}').qa_sync_a) || {};
        const out = { ok: r && r.ok, chips: st.chips, cloudPending: !!acc.cloudPending, acctGets, profileUpdatedAt: st.profile.updatedAt };
        // local save while cloudPending → push must be skipped
        st.profile.chips = 10000; st.save();
        await new Promise(r => setTimeout(r, 1400));
        out.afterSaveChips = st.chips;
        out.accountPushes = window.__fbFetchLog.filter(x => x.url.includes('/accounts/qa_sync_a.json') && x.method !== 'GET').length;
        return out;
    }""")
    srv = (db_account('qa_sync_a') or {}).get('profile', {})
    ck('⑥ C login with unreadable cloud profile → local default, cloudPending=true, account GETs = 1 auth + 3 pull retries', c1.get('ok') and c1.get('chips') == 10000 and c1.get('cloudPending') is True and c1.get('acctGets') == 4, json.dumps(c1, ensure_ascii=False))
    ck('⑥ C save() while cloudPending → ZERO account PATCH/PUT (server 88,888 untouched)', c1.get('accountPushes') == 0 and srv.get('chips') == 88888, json.dumps({'pushes': c1.get('accountPushes'), 'srv': srv.get('chips')}, ensure_ascii=False))
    c2 = pgC.evaluate("""async () => {
        const st = window.__bluff.state;
        window.__netFlags = {};
        const adopted = await st.pullCloudProfile();
        const acc = (JSON.parse(localStorage.getItem('bluffclub.accounts.v1')||'{}').qa_sync_a) || {};
        const out = { adopted, chips: st.chips, cloudPending: !!acc.cloudPending };
        st.profile.chips = 99999; st.save();
        out.pushed = st.chips;
        return out;
    }""")
    ok_db6 = wait_db_chips('qa_sync_a', 99999, 8)
    ck('⑥ network restored → pullCloudProfile adopts server 88,888, cloudPending cleared', c2.get('adopted') is True and c2.get('chips') == 88888 and c2.get('cloudPending') is False, json.dumps(c2, ensure_ascii=False))
    ck('⑥ after unblock, C save → 99,999 pushed to server', ok_db6, (db_account('qa_sync_a') or {}).get('profile', {}).get('chips'))

    # --- ⑦ A: pending debounced PATCH → pull skipped (no rollback) ---
    a3 = pgA.evaluate("""async () => {
        const st = window.__bluff.state;
        st.profile.chips = 123456; st.save();
        const busyNow = window.BLUFF_CLUB.cloudSync.busy();
        const r = await st.pullCloudProfile();
        const after = st.chips;
        return { busyNow, pulled: r, after };
    }""")
    ok_db7 = wait_db_chips('qa_sync_a', 123456, 8)
    ck('⑦ A: save() → busy() true → pullCloudProfile skipped, chips stay 123,456', a3.get('busyNow') is True and a3.get('pulled') is False and a3.get('after') == 123456, json.dumps(a3, ensure_ascii=False))
    ck('⑦ A: 123,456 pushed after debounce', ok_db7, (db_account('qa_sync_a') or {}).get('profile', {}).get('chips'))

    # --- ⑧ older server snapshot never rolls local newest chips back ---
    def _age(acc):
        acc['profile']['chips'] = 111
        acc['profile']['updatedAt'] = 1
    db_account_mut('qa_sync_a', _age)
    a4 = pgA.evaluate("""async () => { const st = window.__bluff.state; const r = await st.pullCloudProfile(); return { r, chips: st.chips }; }""")
    ck('⑧ older server snapshot (updatedAt 1) → pullCloudProfile false, 123,456 kept', a4.get('r') is False and a4.get('chips') == 123456, json.dumps(a4, ensure_ascii=False))

    # --- errors + cleanup lso untouched ---
    ck('mock A/B/C: no page/console errors', len(errsA) == 0 and len(errsB) == 0 and len(errsC) == 0, (errsA + errsB + errsC)[:4])
    acct_log = [r for r in mock_log() if '/accounts/' in r['p']]
    t0 = acct_log[0]['t'] if acct_log else 0
    print('   mock account req log →', json.dumps([{'dt': round(r['t'] - t0, 2), 'm': r['m'], 'chips': r.get('chips')} for r in acct_log], ensure_ascii=False), flush=True)
    for pg, ctx in ((pgA, ctxA), (pgB, ctxB), (pgC, ctxC)):
        try: pg.close(); ctx.close()
        except Exception: pass
    b.close()

os.makedirs(f'{ROOT}/tests/results', exist_ok=True)
json.dump(R, open(f'{ROOT}/tests/results/v344_qa.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f"\n==== v3.4.4 QA: {R['pass']} PASS / {R['fail']} FAIL ====", flush=True)
sys.exit(1 if R['fail'] else 0)
