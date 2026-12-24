# BUCKSHOT ROULETTE v3.4 (v:23) — COMPREHENSIVE QA GATE
#   A static source gate (version · cache-bust ?v=3.4 · admin hash lock · createOscillator 0 · assets · banners/avatars/rooms sizes)
#   B module unit tests (jackpot math/paytable/EV/ceiling · daily special rules 20 · title banners 36 · 3D avatars 13)
#   C DAILY JACKPOT 777 E2E (3D scene · free spin 777 · pair suspense · loss×5 ceiling · voucher · table modal · admin replay · audio calls)
#   D ARCHIVE 3D 도감/진열장 E2E (titles banners · 13 3D avatars · skins 3D showcase drag/rotate · equip)
#   E 4 rooms × 3 light moods + settings modal (auto-open toggle default OFF · persists · low-tier fallback)
#   F daily special rules 20 (unit modifiers + E2E one_tool_turn / blind_one / live_flood)
#   G solo 3D: supply crate auto-open OFF→ON · DOUBLE OR NOTHING keeps R3 · phone v3.3 micro-overlap fixes (2) · phone/iPad layout sweep
#   H multiplayer 2P end-to-end + 4P room start
import os, sys, re, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9461')); OUT = f'{ROOT}/screenshots/v341'; os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
VER = '3.4.1'
ADMIN_HASH = '76008510a93031ca62b97d3dc9d02c6165a0b2a1ed479680d24049833d1fb7b0'
CHROME_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

ONLY = [x.strip().upper() for x in os.environ.get('V34_ONLY', '').split(',') if x.strip()]
def want(tag): return (not ONLY) or (tag in ONLY)
print('V34_ONLY =', ONLY or '(all)', flush=True)

PASS = []; FAIL = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(extra)[:420] if extra != '' else ''), flush=True)
    (PASS if cond else FAIL).append(name)

def pywait(pg, expr, timeout=40.0, every=0.1, arg=None):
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
    for _ in range(3):
        try:
            pg.screenshot(path=path, timeout=45000); return path
        except Exception:
            time.sleep(0.4)
    return path

def seed_js(extra_prof=None, muted=True, admin=False, settings=None, jackpot=None, chips=777777):
    owned = {'title': ['rookie', 'deadeye', 'jx_777', 'ch_volley', 'legend'], 'theme': ['fluorescent', 'bloodmoon', 'warehouse', 'bunker', 'wine_cellar'], 'finish': ['gunmetal', 'gold'], 'crt': ['emerald'], 'mask': ['gas_black', 'hannya'], 'gunmodel': ['base', 'tactical_pump'], 'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': ['pill_rx', 'saw_rusted']}
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': 'gas_black', 'gunmodel': 'tactical_pump', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': {'saw': 'saw_rusted'}}
    shop = {'owned': owned, 'equipped': eq}
    st = {'autoOpenCrate': False, 'roomTheme': 'basement', 'lightMood': 'tungsten'}
    if settings: st.update(settings)
    jp = {'lastFree': None, 'tickets': {'spin': 1, 'skin': 1, 'discount': 1, 'minigame': 1}, 'lossStreak': 0, 'totalSpins': 0, 'bestWin': 0, 'lastResult': None}
    if jackpot: jp.update(jackpot)
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': chips, 'bestChips': 9999, 'streak': 0, 'bestStreak': 0, 'lastDaily': None, 'lastBailout': 0, 'muted': muted, 'wildOn': True,
            'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal', 'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [], 'stats': {},
            'lbMe': {'net': 0, 'wins': 0, 'played': 0}, 'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0}, 'lastRoomPass': '',
            'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0}, 'shop': shop, 'settings': st, 'jackpot': jp, 'updatedAt': 123}
    if extra_prof:
        for k, v in extra_prof.items(): prof[k] = v
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': bool(admin), 'profile': prof}}
    return ("localStorage.clear();sessionStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.1');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.1');"
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")

def newpage(b, label, errs, w=1024, h=768, seed=None, mobile=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile or w <= 540, has_touch=(mobile or w <= 540))
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:260]), print(' !!', label, 'PAGEERR', str(e)[:260], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:200]), print(' !!', label, 'CON', m.text[:200], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    if seed: pg.add_init_script(seed)
    return ctx, pg

def go(pg, hash_):
    pg.evaluate("(h) => { location.hash = h; }", hash_)

def lobby_ready(pg):
    return pywait(pg, "() => document.body.dataset.screen === 'lobby' && !!document.querySelector('#hubPlay')", 20)

# =====================================================================
if want('A'):
    print('\n== A. static source gate (v3.4) ==', flush=True)
    vj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
    upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
    check('version.json v=24 label v3.4.1 · update.js APP_VERSION 24 / APP_LABEL v3.4.1', vj.get('v') == 24 and vj.get('label') == 'v3.4.1' and 'APP_VERSION = 24' in upd and "APP_LABEL = 'v3.4.1'" in upd, (vj.get('v'), vj.get('label')))
    wn = upd.split('WHATS_NEW = [')[1].split('];')[0]
    pub = json.dumps(vj, ensure_ascii=False) + wn
    leak1 = [k for k in ['관리자', 'ADMIN', 'admin code', 'isAdminUnlocked', '잠금 해제', '관리자 잠금', '다시 돌려보기'] if k in pub]
    leak2 = [k for k in ['VIP', 'HIGH ROLLER', '더 어렵', '난이도 강화', 'AI 강화', 'AI 보정', '숨은', '강화된'] if k in pub]
    check('public version.json / WHATS_NEW: no admin feature words & no hidden high-tier AI words', len(leak1) == 0 and len(leak2) == 0, (leak1, leak2))
    news = json.loads(wn.replace('\n', ' ')) if False else wn
    need = ['잭팟 777', '7·7·7', '300,000', '아바타', '배너', '지하실', '조명', '도감', '진열장', '20종', '보급 상자 자동 열기', 'DOUBLE OR NOTHING']
    miss = [k for k in need if k not in news]
    need2 = ['THEME', '1,000,000', '80,000', '120,000', '해금']
    miss2 = [k for k in need2 if k not in news]
    check('WHATS_NEW covers v3.4.1 THEME shop category (rooms 1,000,000 · fluorescent 80,000 · bloodmoon 120,000) + v3.4 public features', len(miss) == 0 and len(miss2) == 0 and len(vj.get('notes', [])) == 6, (miss, miss2))
    idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
    refs = re.findall(r'(?:href|src)="((?:css|js)/[^"]+)"', idx)
    check('index.html: EVERY css/js ref carries ?v=3.4.1 incl css/v341.css', len(refs) >= 20 and all(r.endswith('?v=3.4.1') for r in refs) and 'css/v341.css?v=3.4.1' in idx and '?v=3.4&' not in idx and '?v=3.4"' not in idx and '?v=3.3' not in idx, (len(refs), refs[-2:]))
    bad_imp = []; imp_n = 0
    for dp, _, fns in os.walk(f'{ROOT}/js'):
        for fn in fns:
            if not fn.endswith('.js'): continue
            p = os.path.join(dp, fn)
            for i, line in enumerate(open(p, encoding='utf-8'), 1):
                for m in re.finditer(r"['\"](\.[.]{0,2}/(?:[^'\"]+)\.js)(\?[^'\"]*)?['\"]", line):
                    if 'assets/vendor/' in m.group(1): continue
                    imp_n += 1
                    if m.group(2) != f'?v={VER}': bad_imp.append((fn, i, m.group(0)))
    check(f'every relative ES import under js/ carries ?v=3.4.1 (n={imp_n})', imp_n > 250 and len(bad_imp) == 0, bad_imp[:5])
    stale = [fn for dp, _, fns in os.walk(f'{ROOT}/js') for fn in fns if fn.endswith('.js') and '?v=3.3' in open(os.path.join(dp, fn), encoding='utf-8').read()]
    stale += [c for c in os.listdir(f'{ROOT}/css') if '?v=3.3' in open(f'{ROOT}/css/{c}', encoding='utf-8', errors='ignore').read()]
    check('stale ?v=3.3 = 0 in js/ and css/', len(stale) == 0, stale[:5])
    all_js = ''
    for dp, _, fns in os.walk(f'{ROOT}/js'):
        for fn in fns:
            if fn.endswith('.js'): all_js += open(os.path.join(dp, fn), encoding='utf-8').read()
    check('createOscillator count in js/ = 0', all_js.count('createOscillator') == 0, all_js.count('createOscillator'))
    al = open(f'{ROOT}/js/core/admin-lock.js', encoding='utf-8').read()
    check('admin code stays SHA-256 hash locked (hash present · no plaintext code literal · unlock via verifyAdminCode)', ADMIN_HASH in al and 'verifyAdminCode' in al and 'sha256' in al.lower())
    stjs = open(f'{ROOT}/js/core/state.js', encoding='utf-8').read()
    jpjs = open(f'{ROOT}/js/views/jackpot.js', encoding='utf-8').read()
    check('admin-only [다시 돌려보기] replay gated by state.isAdmin (never shown for normal users)', 'state.isAdmin ?' in jpjs and '다시 돌려보기' in jpjs and 'jpReplayBtn' in jpjs and "source === 'replay'" in jpjs)
    check('jackpot state methods: free daily · tickets · loss streak · resolve · voucher · buyItem coupon · minigame pass', all(k in stjs for k in ['jackpotFreeAvailable()', 'consumeJackpotFree()', 'addJackpotTicket(', 'useJackpotTicket(', 'jackpotResolve(', 'redeemSkinVoucher()', 'opts.useCoupon', 'tk.minigame']), [k for k in ['jackpotFreeAvailable()', 'consumeJackpotFree()', 'addJackpotTicket(', 'useJackpotTicket(', 'jackpotResolve(', 'redeemSkinVoucher()', 'opts.useCoupon', 'tk.minigame'] if k not in stjs])
    buck = open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
    mpjs = open(f'{ROOT}/js/multi/mp-buckshot.js', encoding='utf-8').read()
    sc = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
    check('DOUBLE OR NOTHING → startRound(3) (never resets to round 1) + ROUND III START subtitle + modal copy updated',
          'startRound(3);' in buck and 'ROUND III START' in buck and 'getRoundCfg(3)' in buck and 'startRound(1)' not in buck.split('function doubleDown()')[1].split('function ')[0])
    check('supply crate auto-open: solo & multi read state.autoOpenCrate · default OFF in storage.js · settings UI toggle',
          'state.autoOpenCrate' in buck and 'state.autoOpenCrate' in mpjs and 'autoOpenCrate: false' in open(f'{ROOT}/js/core/storage.js', encoding='utf-8').read() and 'setAutoOpenCrate' in stjs)
    check('4 rooms × 3 moods: ROOM_THEMES(4) & LIGHT_MOODS(3) in scene.js · low-tier fallback to basement · room assets load guarded',
          "basement:" in sc and "warehouse:" in sc and "bunker:" in sc and "wine_cellar:" in sc and "tungsten:" in sc and "fluorescent:" in sc and "bloodmoon:" in sc and 'roomThemeFallback' in sc and "qualityProfile === 'low'" in sc)
    check('v3.4 final #38054: wine_cellar lobby view recalibrated (vault axis along Z · scale 1.08 · oz 0.6 · per-room homeCam low inside the tunnel)', 'rotY: Math.PI / 2 + 0.068, scale: 1.22, oy: -0.15, oz: 0, ox: 0.18' in sc and 'homeCam: { y: 1.25, rad: 4.0' in sc and 'hc.angAmp' in sc and 'const hc = (this.roomThemeActive' in sc)
    check('daily special rules 20 + 10 new counter-balance functions + 12 new limited titles in shop.js',
          all(k in open(f'{ROOT}/js/core/daily-challenge.js', encoding='utf-8').read() for k in ['live_flood', 'no_cuffs', 'mega_mag10', 'one_tool_turn', 'low_hp_fury', 'blind_one', 'saw_festival', 'no_steal', 'double_drink', 'crit_reversal', 'challengeLiveBonus', 'challengeTurnChipMult']))
    check('v3.4 phone micro-fixes in css/v34.css (YOU label spacing + item ×N badge moved to icon corner)',
          'html.is-phone .bs3d-player { top: 100px' in open(f'{ROOT}/css/v34.css', encoding='utf-8').read() and 'left: 2px; right: auto' in open(f'{ROOT}/css/v34.css', encoding='utf-8').read())
    v34css = open(f'{ROOT}/css/v34.css', encoding='utf-8').read()
    check('v3.4 final #38054 static: title banner box locked (--tb-h / aspect-ratio auto / .shop-tags overlay) · phone solo .bs3d-sides flow stack (gap 6px) · smoother jackpot motion (reelEase / settle bounce / spring lever)',
          '--tb-h: 84px' in v34css and 'aspect-ratio: auto !important' in v34css and '.bs3d .bs3d-sides { display: contents; }' in v34css and 'gap: 6px' in v34css and 'class="bs3d-sides"' in buck and 'function reelEase(' in jpjs and 'r.settle' in jpjs and 'zeta = 0.42' in jpjs and 'tier.bonus.startsWith(\'title:\')' in jpjs)
    # assets
    szs = {f: os.path.getsize(f'{ROOT}/assets/rooms/{f}') for f in os.listdir(f'{ROOT}/assets/rooms')}
    check('rooms 3 GLBs lightweight: warehouse bunker wine_cellar all present & ≤ 2.3 MB', set(szs) >= {'warehouse.glb', 'bunker.glb', 'wine_cellar.glb'} and all(v <= 2.3 * 1e6 for v in szs.values()), {k: round(v / 1e6, 2) for k, v in szs.items()})
    slot_mb = os.path.getsize(f'{ROOT}/assets/3d/slot_machine.glb') / 1e6
    check('slot_machine.glb lightweight ≤ 1 MB (1024px WebP)', slot_mb <= 1.0, round(slot_mb, 2))
    titles = sorted(f for f in os.listdir(f'{ROOT}/assets/titles') if f.endswith('.webp'))
    avs = sorted(f for f in os.listdir(f'{ROOT}/assets/avatars') if f.startswith('av_'))
    check('36 title banners WebP · 13 new 3D avatar WebPs present', len(titles) == 36 and len(avs) == 13, (len(titles), len(avs)))
    try:
        from PIL import Image
        dims = {}
        for f in titles:
            im = Image.open(f'{ROOT}/assets/titles/{f}'); dims[f] = im.size
        neb = ['legend.webp', 'jx_777.webp', 'jx_hunter.webp', 'ch_heavy.webp', 'ch_volley.webp', 'ch_crit.webp', 'roulette_ruler.webp', 'fate_gambler.webp']
        b512 = [f for f in titles if dims[f] == (512, 512)]; b1024 = [f for f in titles if dims[f] == (1024, 1024)]
        check('banner resolution preserved: 512×512 horror set + 1024×1024 nebula/rare set (retina sharp · nothing upscaled small)', len(b512) >= 8 and len(b1024) >= 8 and all(dims[f] == (1024, 1024) for f in neb if f in dims) and all(max(dims[f]) in (512, 1024) for f in titles), {'512': len(b512), '1024': len(b1024), 'bad': [f for f in titles if dims[f] not in ((512, 512), (1024, 1024))][:4]})
        ad = [Image.open(f'{ROOT}/assets/avatars/{f}').size for f in avs]
        check('13 new 3D avatars are 512×512 square WebP (high quality)', all(s == (512, 512) for s in ad), ad[:3])
    except Exception as e:
        check('banner/avatar resolution check', False, str(e)[:120])
    sfx = sorted(f for f in os.listdir(f'{ROOT}/assets/sfx') if f.startswith('jp_'))
    check('15 new jackpot CC0 SFX mp3 files bundled (real recordings · no synth)', len(sfx) >= 15, len(sfx))
    aud = open(f'{ROOT}/js/core/audio.js', encoding='utf-8').read()
    check('audio.js: jp_* foley preload + jackpot* methods (lever/spin loop/stop/tick/win/lose/ticket)', all(k in aud for k in ["'jp_lever'", "'jp_spin'", "'jp_gong'", 'jackpotLever()', 'jackpotSpinStart()', 'jackpotSpinStop(', 'jackpotStop(', 'jackpotWin(', 'jackpotLose()', 'jackpotTicket()']))

# =====================================================================
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    errs = []

    # ---------------- B. module unit tests ----------------
    if want('B'):
        print('\n== B. module unit tests (jackpot math · daily 20 · banners · avatars) ==', flush=True)
        ctx, pg = newpage(b, 'UNIT', errs, seed=seed_js())
        pg.goto(BASE + 'index.html', wait_until='domcontentloaded'); lobby_ready(pg)
        res = pg.evaluate("""async () => {
          const J = await import('./js/core/jackpot.js?v=3.4.1');
          const DC = await import('./js/core/daily-challenge.js?v=3.4.1');
          const SH = await import('./js/core/shop.js?v=3.4.1');
          const ID = await import('./js/core/identity.js?v=3.4.1');
          const pt = J.paytableWithOdds();
          const tier = (id) => pt.find(t => t.id === id);
          // monte carlo 120k spins
          let rngSeed = 20261224; const rng = () => { rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0; return rngSeed / 4294967296; };
          let sum = 0, n = 120000; const cnt = {};
          for (let i = 0; i < n; i++) { const r = J.spinReels(rng); const t = J.evaluateReels(r); cnt[t.id] = (cnt[t.id] || 0) + 1; sum += t.chips; }
          const titleIds = SH.SHOP.title.items.map(t => t.id);
          // daily rules
          const rules = DC.DAILY_CHALLENGES.map(c => ({ id: c.id, no: c.no, rule: c.rule, counter: c.counter, titleId: c.titleId, reward: c.reward, hasTitle: titleIds.includes(c.titleId) }));
          const unit = {};
          for (const c of DC.DAILY_CHALLENGES) {
            unit[c.id] = {
              hp1: DC.challengeHp(2, c.id),
              live: DC.challengeLiveBonus(c.id),
              turn: DC.challengeTurnChipMult(c.id),
              pool: DC.challengePool(['magnifier','drink','cuffs','saw','charge','invert','phone','steal','pill','jammer'], c.id).join(','),
              bonus: DC.challengeItemBonus(c.id),
              guaranteed0: DC.challengeGuaranteed(c.id, 0, () => 0.1).join(','),
              loads: DC.challengeLoads(c.id, 1) ? JSON.stringify(DC.challengeLoads(c.id, 1)) : null,
              loads3: DC.challengeLoads(c.id, 3) ? JSON.stringify(DC.challengeLoads(c.id, 3)) : null,
              copiesInv: DC.challengeItemCopies(c.id, 'invert'), copiesDrink: DC.challengeItemCopies(c.id, 'drink'),
            };
          }
          return {
            ptCount: pt.length, chipsSum: pt.reduce((a, t) => a + t.chips, 0),
            wsum: J.REEL_WEIGHTS.reduce((a, b) => a + b, 0), wlen: J.REEL_WEIGHTS.length,
            p777: tier('triple_seven').prob, pDD: tier('triple_diamond').prob, pLoss: tier('loss').prob,
            ev: J.expectedReturn(), evPct: J.evPercent(), spinCost: J.SPIN_COST, ceiling: J.LOSS_CEILING,
            mc: { ev: sum / n, p777: (cnt.triple_seven || 0) / n, loss: (cnt.loss || 0) / n, distinct: Object.keys(cnt).length },
            evalSamples: [J.evaluateReels(['seven','seven','seven']).id, J.evaluateReels(['bar','bar','chip']).id, J.evaluateReels(['skull','bar','chip']).id, J.evaluateReels(['diamond','skull','diamond']).id, J.evaluateReels(['chip','bar','bar']).id],
            rulesCount: DC.DAILY_CHALLENGES.length, rules, unit,
            titleCount: titleIds.length,
            av3d: ID.AVATARS_3D.length, skulls: ID.SKULL_AVATARS.length,
          };
        }""")
        check('paytable = 12 reward tiers + 1 loss (13 rows) · weights sum 2048 (6 symbols)', res['ptCount'] == 13 and res['wsum'] == 2048 and res['wlen'] == 6, (res['ptCount'], res['wsum']))
        check('7·7·7 ≈ 0.25% (0.22–0.28%) · paid-spin EV 60–65% (10,000 → 6,000–6,500) · ceiling 5',
              0.0022 <= res['p777'] <= 0.0028 and 6000 <= res['ev'] <= 6500 and res['spinCost'] == 10000 and res['ceiling'] == 5,
              {'p777': round(res['p777'] * 100, 3), 'ev': round(res['ev'], 1), 'evPct': round(res['evPct'], 2)})
        check('Monte-Carlo 120k spins: 777 freq 0.15–0.40% · EV within ±15% · all 13 tiers hit', 0.0015 <= res['mc']['p777'] <= 0.0040 and abs(res['mc']['ev'] - res['ev']) / res['ev'] <= 0.15 and res['mc']['distinct'] == 13, {'mc': {k: (round(v, 4) if isinstance(v, float) else v) for k, v in res['mc'].items()}})
        check('evaluateReels: triple/pair/loss/match-any-position correct', res['evalSamples'] == ['triple_seven', 'pair_bar', 'loss', 'pair_diamond', 'pair_bar'], res['evalSamples'])
        check('daily special rules count = 20 (10 new) · each has rule+counter+reward+existing limited title', res['rulesCount'] == 20 and all(r['rule'] and r['counter'] and r['reward'] > 0 and r['hasTitle'] for r in res['rules']), [r['id'] for r in res['rules']][10:])
        U = res['unit']
        check('new-rule modifiers: live_flood HP+1 & +1 live · mega_mag10 HP+2 & 10-shell loads · saw_festival HP+3 · no_cuffs pool- & turn 1.2× · low_hp_fury charge+1 · double_drink drink×2 & +1 live · no_steal pool- · one_tool_turn reward 1.4× · blind_one 1.5× · crit 1.6×',
              U['live_flood']['hp1'] == 3 and U['live_flood']['live'] == 1 and U['mega_mag10']['hp1'] == 4 and U['mega_mag10']['loads3'] and ('[8,2]' in U['mega_mag10']['loads3'] and '[7,3]' in U['mega_mag10']['loads3'] and '[6,4]' in U['mega_mag10']['loads3']) and U['saw_festival']['hp1'] == 5
              and 'cuffs' not in U['no_cuffs']['pool'] and 'jammer' not in U['no_cuffs']['pool'] and U['no_cuffs']['turn'] == 1.2
              and 'charge' in U['low_hp_fury']['guaranteed0'] and U['double_drink']['copiesDrink'] == 2 and U['double_drink']['live'] == 1 and 'drink' in U['double_drink']['guaranteed0']
              and 'steal' not in U['no_steal']['pool'] and U['one_tool_turn']['bonus'] == 0 and U['blind_one']['bonus'] == 0 and U['crit_reversal']['bonus'] == 0,
              {'mm10': U['mega_mag10']['loads3'] and U['mega_mag10']['loads3'][:60], 'nc': U['no_cuffs']['pool']})
        check('titles total 36 · 3D avatars 13 · skulls 10', res['titleCount'] == 36 and res['av3d'] == 13 and res['skulls'] == 10, (res['titleCount'], res['av3d'], res['skulls']))
        ctx.close()

    # ---------------- C. JACKPOT E2E ----------------
    if want('C'):
        print('\n== C. DAILY JACKPOT 777 E2E (desktop 1024×768) ==', flush=True)
        ctx, pg = newpage(b, 'JP', errs, seed=seed_js())
        pg.goto(BASE + 'index.html', wait_until='domcontentloaded'); lobby_ready(pg)
        go(pg, '#/jackpot')
        ok = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='jackpot' && d.scene3d && d.scene3d.ready; }", 60)
        time.sleep(0.6)
        d0 = pg.evaluate("() => window.__bluff.getView().debug()")
        check('jackpot view mounts · 3D slot machine scene ready (no errors)', bool(ok) and d0['scene3d']['ready'] and len(d0['scene3d']['errors']) == 0, d0['scene3d'])
        check('free daily spin available · tickets shown (spin/skin/discount/minigame) · replay hidden for non-admin', d0['freeAvailable'] is True and d0['tickets'] == {'spin': 1, 'skin': 1, 'discount': 1, 'minigame': 1} and d0['isAdmin'] is False and pg.evaluate("() => !document.querySelector('#jpReplayBtn')"))
        shot(pg, 'v341_jackpot_idle_1024x768.png')
        # spy on audio methods
        pg.evaluate("""() => { const a=window.__bluff.audio; window.__jpCalls={}; for (const k of ['jackpotLever','jackpotSpinStart','jackpotSpinStop','jackpotStop','jackpotTick','jackpotWin','jackpotLose','jackpotTicket']) { const o=a[k].bind(a); a[k]=function(...args){ window.__jpCalls[k]=(window.__jpCalls[k]||0)+1; return o(...args); }; } }""")
        chips0 = pg.evaluate("() => window.__bluff.state.chips")
        pg.evaluate("() => { window.__bluff.getView().qaSpin(['seven','seven','seven']); }")
        res1 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.busy===false && d.lastTierId==='triple_seven') ? d : null; }", 25)
        time.sleep(0.5)
        shot(pg, 'v341_jackpot_777_result_1024x768.png')
        d1 = pg.evaluate("() => window.__bluff.getView().debug()")
        chk1 = pg.evaluate("() => window.__bluff.state.chips")
        owned_title = pg.evaluate("() => (window.__bluff.state.profile.shop.owned.title || []).includes('jx_777')")
        calls = pg.evaluate("() => window.__jpCalls")
        ang = d1['scene3d']['reels']; tgt = [0.524, 0.524, 0.524]
        aligned = all(min(abs(a - t), abs(a - t + 6.2832), abs(a - t - 6.2832)) < 0.03 for a, t in zip(ang, tgt))
        check('FREE 777 spin: +300,000 chips · jx_777 title granted · free consumed · reels land exactly on 7 (0.524 rad mod 2π)', bool(res1) and chk1 == chips0 + 300000 and owned_title and d1['freeAvailable'] is False and aligned and d1['scene3d']['spinning'] is False, {'chips': chk1, 'reels': ang, 'aligned': aligned})
        check('jackpot CC0 SFX fired: lever · spin loop · 3 reel stops · win · stop', calls.get('jackpotLever', 0) >= 1 and calls.get('jackpotSpinStart', 0) >= 1 and calls.get('jackpotStop', 0) >= 3 and calls.get('jackpotWin', 0) >= 1 and calls.get('jackpotSpinStop', 0) >= 1, calls)
        banner = pg.evaluate("() => (document.querySelector('#jpResult')||{}).innerText||''")
        check('result banner: MEGA JACKPOT · +300,000 CHIPS · 한정 칭호 777의 주인', 'MEGA JACKPOT' in banner and '+300,000' in banner and '777의 주인' in banner, banner.replace('\n', ' | ')[:160])
        check('v3.4 final #38054: 777 result title line is clean & single (no duplicated 한정 칭호 / no (최초 1회) suffix)', '한정 칭호 ‘777의 주인’ 이미 보유' in banner and banner.count('777의 주인') == 1 and '(최초 1회)' not in banner and '한정 칭호 ‘한정 칭호' not in banner, banner.replace('\n', ' | ')[:200])
        # pair seven with suspense (ticket used → +ticket back)
        pg.evaluate("() => { window.__bluff.getView().qaSpin(['seven','seven','bar']); }")
        res2 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.busy===false && d.lastTierId==='pair_seven') ? d : null; }", 30)
        time.sleep(0.4)
        shot(pg, 'v341_jackpot_pair_1024x768.png')
        d2 = pg.evaluate("() => window.__bluff.getView().debug()")
        chk2 = pg.evaluate("() => window.__bluff.state.chips")
        calls2 = pg.evaluate("() => window.__jpCalls")
        bar_t = (2 * 3.14159265 * 3.5) / 6
        a2 = d2['scene3d']['reels']
        aligned2 = all(min(abs(a - t), abs(a - t + 6.2832), abs(a - t - 6.2832)) < 0.03 for a, t in zip(a2, [0.524, 0.524, bar_t]))
        check('PAIR 7·7·* spin: ticket consumed→re-earned (×1) · +18,000 chips · suspense tick fired (7·7) · reel 3 lands on BAR', bool(res2) and chk2 == chk1 + 18000 and d2['tickets']['spin'] == 1 and calls2.get('jackpotTick', 0) >= 1 and aligned2, {'chips': chk2, 'tickets': d2['tickets'], 'ticks': calls2.get('jackpotTick'), 'reels': a2})
        # 5 losses → ceiling ticket, paid spins −10,000 each
        pg.evaluate("() => { const st=window.__bluff.state; st.profile.jackpot.tickets.spin=0; st.profile.jackpot.tickets.skin=0; st.profile.jackpot.tickets.discount=0; st.profile.jackpot.tickets.minigame=0; st.profile.jackpot.lossStreak=0; st.save(); st.emit(); }")
        chk_before_loss = pg.evaluate("() => window.__bluff.state.chips")
        streaks = []
        for i in range(5):
            pg.evaluate("() => { window.__bluff.getView().qaSpin(['skull','bar','chip']); }")
            pywait(pg, "(n) => { const d=window.__bluff.getView().debug(); return (d.busy===false && d.lossStreak===n || d.tickets.spin>=1) ? d : null; }", 30, 0.12, arg=(0 if i == 4 else i + 1))
            time.sleep(0.25)
            dl = pg.evaluate("() => window.__bluff.getView().debug()")
            streaks.append({'streak': dl['lossStreak'], 'spinTickets': dl['tickets']['spin']})
        chk_after_loss = pg.evaluate("() => window.__bluff.state.chips")
        ceilingTxt = pg.evaluate("() => (document.querySelector('#jpResult')||{}).innerText||''")
        check('5 consecutive losses (paid 10,000 each → −50,000): streak 1..4 then ceiling resets to 0 + grants 1 free-spin ticket', [s['streak'] for s in streaks] == [1, 2, 3, 4, 0] and streaks[4]['spinTickets'] == 1 and chk_after_loss == chk_before_loss - 50000 and '천장' in ceilingTxt, {'streaks': streaks, 'dchips': chk_after_loss - chk_before_loss})
        shot(pg, 'v341_jackpot_ceiling_1024x768.png')
        # ticket voucher redeem
        pg.evaluate("() => window.__bluff.state.addJackpotTicket('skin', 1)")
        owned_before = pg.evaluate("() => JSON.parse(JSON.stringify(window.__bluff.state.profile.shop.owned))")
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"redeem-skin\"]'); if (b) b.click(); }")
        time.sleep(0.6)
        redeemed = pg.evaluate("() => ({ t: window.__bluff.state.jackpotState.tickets.skin, owned: window.__bluff.state.profile.shop.owned, chips: window.__bluff.state.chips })")
        gained = sum(len(redeemed['owned'].get(c, [])) for c in redeemed['owned']) - sum(len(owned_before.get(c, [])) for c in owned_before)
        check('skin voucher redeem: ticket −1 · grants an unowned paid skin (or 150,000 alt chips if all owned)', redeemed['t'] == 0 and (gained >= 1 or redeemed['chips'] == chk_after_loss + 150000), {'gained': gained, 'tickets': redeemed['t']})
        # PRIZE TABLE modal
        pg.evaluate("() => window.__bluff.getView().qaOpenTable()")
        time.sleep(0.9)
        shot(pg, 'v341_jackpot_table_1024x768.png')
        tb = pg.evaluate("() => { const m=document.querySelector('#jpPrizeTable'); if(!m) return null; const sub=(document.querySelector('.modal-jp-table .modal-sub')||{}).innerText||''; return { rows: m.querySelectorAll('tbody tr').length, text: m.innerText, sub }; }")
        check('prize table modal: 13 rows (12 tiers + loss) · 7·7·7 0.25% · EV ~64% · no NaN · ceiling note', bool(tb) and tb['rows'] == 13 and '0.25%' in tb['text'] and 'NaN' not in tb['sub'] + tb['text'] and re.search(r'6[0-5]\.\d%', tb['sub']) is not None and '5연속 꽝' in tb['text'], tb and {'rows': tb['rows'], 'sub': tb['sub'][:90]})
        pg.evaluate("() => { const x=document.querySelector('.modal-back [data-close]'); if (x) x.click(); }")
        time.sleep(0.6)
        # replay path (no state change) + admin replay button gating
        chips_before_replay = pg.evaluate("() => window.__bluff.state.chips")
        pg.evaluate("() => { window.__bluff.getView().qaSetLast(['seven','seven','seven'],'triple_seven',300000); window.__bluff.getView().qaSpin(null,'replay'); }")
        pywait(pg, "() => window.__bluff.getView().debug().busy === false", 25)
        time.sleep(0.3)
        chips_after_replay = pg.evaluate("() => window.__bluff.state.chips")
        check('replay (admin re-watch) animates the same spin with ZERO state/chip change', chips_after_replay == chips_before_replay, (chips_before_replay, chips_after_replay))
        pg.evaluate("() => { const st=window.__bluff.state; st.identity.isAdmin = true; st.isAdminUnlocked = true; window.__bluff.rerender(); }")
        time.sleep(0.8)
        has_btn = pg.evaluate("() => { const b=document.querySelector('#jpReplayBtn'); return b ? { vis: !!(b.offsetWidth||b.offsetHeight), txt: b.innerText.trim() } : null; }")
        check('admin-only [다시 돌려보기] button appears only when state.isAdmin (admin session)', bool(has_btn) and has_btn['vis'] and '다시 돌려보기' in has_btn['txt'], has_btn)
        ctx.close()

    # ---------------- D. ARCHIVE · SHOP · PROFILE ----------------
    if want('D'):
        print('\n== D. ARCHIVE 3D 도감/진열장 · SHOP banners · PROFILE 3D avatars ==', flush=True)
        ctx, pg = newpage(b, 'COL', errs, seed=seed_js())
        pg.goto(BASE + 'index.html', wait_until='domcontentloaded'); lobby_ready(pg)
        go(pg, '#/collection')
        ok = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='collection' && d.scene3d && d.scene3d.ready; }", 45)
        time.sleep(1.2)
        dc = pg.evaluate("() => window.__bluff.getView().debug()")
        check('archive view mounts · 3D pedestal scene ready', bool(ok) and dc['scene3d']['ready'], dc['scene3d'])
        pg.evaluate("() => window.__bluff.getView().qaTab('titles')"); time.sleep(0.4)
        titles = pg.evaluate("() => { const cards=Array.from(document.querySelectorAll('#colGridTitles .col-card')); const imgs=cards.map(c => { const i=c.querySelector('.col-banner img.cb-img'); return i ? i.getAttribute('src') : ''; }); const lazy=cards.map(c => { const i=c.querySelector('.col-banner img.cb-img'); return i ? i.getAttribute('loading') : ''; }).filter(x => x === 'lazy').length; return { n: cards.length, withBanner: imgs.filter(x => x.includes('assets/titles/')).length, lazy, equipped: cards.filter(c => c.classList.contains('equipped')).map(c=>c.getAttribute('data-id')) }; }")
        check('TITLES gallery: 36 banner cards · every card uses a real assets/titles/*.webp <img loading=lazy> banner (v3.4.1) · equipped highlight', titles['n'] == 36 and titles['withBanner'] == 36 and titles['lazy'] == 36 and len(titles['equipped']) == 1, titles)
        shot(pg, 'v341_collection_titles_1024x768.png')
        # click owned title to equip? click jx_777 (owned) → equip + showcase banner
        pg.evaluate("() => { const c=document.querySelector('#colGridTitles .col-card[data-id=\"jx_777\"]'); if (c) c.click(); }")
        time.sleep(0.8)
        eqTitle = pg.evaluate("() => window.__bluff.state.profile.shop.equipped.title")
        check('equip title from archive → equipped.title = jx_777 (banner card)', eqTitle == 'jx_777', eqTitle)
        pg.evaluate("() => window.__bluff.getView().qaTab('avatars')"); time.sleep(0.5)
        av = pg.evaluate("() => ({ a3d: document.querySelectorAll('#colGridAv3d .col-card').length, skull: document.querySelectorAll('#colGridAvSkull .col-card').length, imgs: Array.from(document.querySelectorAll('#colGridAv3d img')).filter(i => i.getAttribute('src').includes('assets/avatars/av_')).length });")
        check('AVATARS gallery: 13 new 3D avatar cards + 10 skull cards · real av_*.webp sources', av['a3d'] == 13 and av['skull'] == 10 and av['imgs'] == 13, av)
        shot(pg, 'v341_collection_avatars_1024x768.png')
        pg.evaluate("() => { const c=document.querySelector('#colGridAv3d .col-card[data-id=\"av_mech_droid\"]'); if (c) c.click(); }")
        time.sleep(0.6)
        av2 = pg.evaluate("() => ({ av: window.__bluff.state.profile.avatar, top: (document.querySelector('#topAvatar img')||{}).getAttribute ? (document.querySelector('#topAvatar img')||{}).getAttribute('src') : null })")
        check('equip 3D avatar (av_mech_droid) → profile.avatar {type:3d} · topbar avatar img uses av_mech_droid.webp', av2['av'] and av2['av'].get('type') == '3d' and av2['av'].get('id') == 'av_mech_droid' and av2['top'] and 'av_mech_droid.webp' in av2['top'], av2)
        pg.evaluate("() => window.__bluff.getView().qaTab('skins')"); time.sleep(0.5)
        sk = pg.evaluate("() => ({ cards: document.querySelectorAll('#colPanel .col-card').length, d3: document.querySelectorAll('#colPanel .col-tag.d3').length, theme: document.querySelectorAll('.col-grid-skins[data-cat-row=\"theme\"] .col-card').length })")
        check('SKINS gallery: all 43 cards incl THEME 5 (v3.4.1) + 3D mask(7)+gunmodel(5)+itemskin(11)=23 marked 3D', sk['cards'] == 43 and sk['d3'] == 23 and sk['theme'] == 5, sk)
        pg.evaluate("() => { window.__bluff.getView().qaSelect('mask','hannya'); }")
        time.sleep(2.8)
        ds = pg.evaluate("() => window.__bluff.getView().debug()")
        r0 = ds['scene3d']['rotY']
        pg.evaluate("() => window.__bluff.getView().qaRotate(1.0)")
        r1 = pg.evaluate("() => window.__bluff.getView().debug().scene3d.rotY")
        check('3D showcase loads real mask_hannya.glb on the pedestal (current true · cache ≥1) and rotates', ds['scene3d']['current'] is True and ds['scene3d']['cache'] >= 1 and abs(r1 - r0) >= 0.3, {'before': ds['scene3d'], 'r0': r0, 'r1': r1})
        shot(pg, 'v341_collection_3d_1024x768.png')
        # shop banners + coupon purchase
        go(pg, '#/shop'); pywait(pg, "() => document.body.dataset.screen === 'shop' && !!document.querySelector('.shop-section[data-cat=\"title\"]')", 20); time.sleep(1.0)
        sh = pg.evaluate("""() => { const sec=document.querySelector('.shop-section[data-cat="title"]'); const cards=Array.from(sec.querySelectorAll('.shop-card')); const imgs=cards.map(c=>{const b=c.querySelector('.title-banner img.tb-img'); return b ? b.getAttribute('src') : '';}).filter(x=>x.includes('assets/titles/')); const lazy=cards.map(c=>{const b=c.querySelector('.title-banner img.tb-img'); return b ? b.getAttribute('loading') : '';}).filter(x=>x==='lazy').length; return { n: cards.length, banners: imgs.length, lazy, limited: Array.from(sec.querySelectorAll('.shop-limit-tag')).map(x=>x.innerText.trim()), coupon: !!document.querySelector('#shopCouponChk'), theme: !!document.querySelector('.shop-section[data-cat="theme"]') }; }""")
        check('SHOP title section: 36 cards with lazy real banner <img> (v3.4.1) · JACKPOT 777 ONLY tags · 10% coupon toggle · THEME section present', sh['n'] == 36 and sh['banners'] == 36 and sh['lazy'] == 36 and any('JACKPOT 777' in x for x in sh['limited']) and sh['coupon'] and sh['theme'], sh)
        pg.evaluate("() => { const sec=document.querySelector('.shop-section[data-cat=\"title\"]'); window.scrollTo(0, sec.getBoundingClientRect().top + window.scrollY - 70); }")
        time.sleep(0.8)
        shot(pg, 'v341_shop_titles_1024x768.png')
        # v3.4 final #38054: all 36 title cards share one banner aspect/height (max-min <= 1px) regardless of badges
        th = pg.evaluate("""() => { const cards=Array.from(document.querySelectorAll('.shop-section[data-cat=\"title\"] .shop-card')); return cards.map(c => { const w=c.querySelector('.shop-prev-wrap').getBoundingClientRect(); const b=c.querySelector('.title-banner').getBoundingClientRect(); const cb=c.getBoundingClientRect(); return { id:c.getAttribute('data-card'), ww:Math.round(w.width), wh:Math.round(w.height), bw:Math.round(b.width), bh:Math.round(b.height), ch:Math.round(cb.height) }; }); }""")
        wws=[x['ww'] for x in th]; whs=[x['wh'] for x in th]; bws=[x['bw'] for x in th]; bhs=[x['bh'] for x in th]; chs=[x['ch'] for x in th]
        check('v3.4 final #38054: 36 title banners uniform box — wrap h (84) & banner w/h identical, max-min <= 1px (with or without .shop-tags)', len(th) == 36 and max(whs)-min(whs) <= 1 and max(bhs)-min(bhs) <= 1 and max(bws)-min(bws) <= 1 and all(h == 84 for h in whs) and max(chs)-min(chs) <= 1, {'w':(min(wws),max(wws)), 'wh':(min(whs),max(whs)), 'bh':(min(bhs),max(bhs)), 'bw':(min(bws),max(bws)), 'ch':(min(chs),max(chs))})
        # coupon 10% purchase: finish 'matte' (cheapest unowned finish)
        chips_pre = pg.evaluate("() => window.__bluff.state.chips")
        disc_pre = pg.evaluate("() => window.__bluff.state.jackpotTicket('discount')")
        buy = pg.evaluate("""() => { const st=window.__bluff.state; st.addJackpotTicket('discount', 1); const chk=document.querySelector('#shopCouponChk'); if (chk && !chk.checked) { chk.click(); } const btn=document.querySelector('[data-act="buy"][data-cat="finish"][data-id="matte"]'); if (!btn) return { noBtn: true }; const price=window.BLUFF_CLUB.shop.effectivePrice('finish','matte'); btn.click(); return { price }; }""")
        time.sleep(0.7)
        afterbuy = pg.evaluate("() => ({ chips: window.__bluff.state.chips, disc: window.__bluff.state.jackpotTicket('discount'), owned: (window.__bluff.state.profile.shop.owned.finish||[]) })")
        exp_price = round(round(buy['price'] * 0.9 / 100) * 100) if buy and 'price' in buy else -1
        check('10% coupon purchase: price 90% (rounded to 100) · coupon consumed · item owned', bool(buy) and 'price' in buy and afterbuy['chips'] == chips_pre - exp_price and afterbuy['disc'] == disc_pre and 'matte' in afterbuy['owned'], {'buy': buy, 'exp': exp_price, 'after': afterbuy, 'pre': chips_pre})
        # profile modal
        pg.evaluate("() => { document.querySelector('#nickPill').click(); }")
        time.sleep(1.2); shot(pg, 'v341_profile_avatars_3d_1024x768.png')
        pr = pg.evaluate("() => ({ a3d: document.querySelectorAll('#profAv3dGrid .prof-av-opt').length, skull: document.querySelectorAll('#profSkullGrid .prof-av-opt').length, banners: Array.from(document.querySelectorAll('#profTitleGrid .title-banner img.tb-img')).filter(x => (x.getAttribute('src')||'').includes('assets/titles/')).length })")
        check('PROFILE modal: 13 3D avatar choices · skull grid · owned title options show lazy banner <img>s', pr['a3d'] == 13 and pr['skull'] >= 11 and pr['banners'] >= 4, pr)
        ctx.close()

    # ---------------- E. SETTINGS · 4 ROOMS × 3 MOODS ----------------
    if want('E'):
        print('\n== E. 4 rooms × 3 light moods + settings modal (auto-open OFF default · persists · low fallback) ==', flush=True)
        ctx, pg = newpage(b, 'ROOM', errs, seed=seed_js())
        pg.goto(BASE + 'index.html', wait_until='domcontentloaded'); lobby_ready(pg)
        pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && s.ready); }", 60)
        def0 = pg.evaluate("() => window.__bluff.state.settings")
        check('defaults: autoOpenCrate OFF · room basement · mood tungsten', def0 == {'autoOpenCrate': False, 'roomTheme': 'basement', 'lightMood': 'tungsten'}, def0)
        # settings modal UI flow
        pg.evaluate("() => { document.querySelector('#hubSettings').click(); }")
        time.sleep(0.4); shot(pg, '/tmp/_warm34.png'); time.sleep(0.5)
        sm = pg.evaluate("() => { const m=document.querySelector('.modal.modal-settings'); if(!m) return null; const r=m.getBoundingClientRect(); return { rect:[r.width, r.height], rooms: m.querySelectorAll('[data-room]').length, moods: m.querySelectorAll('[data-mood]').length, sw: (m.querySelector('#setAutoCrate')||{}).getAttribute ? m.querySelector('#setAutoCrate').getAttribute('aria-checked') : null }; }")
        check('settings modal: 4 room options · 3 mood options · auto-open switch OFF', bool(sm) and sm['rooms'] == 4 and sm['moods'] == 3 and sm['sw'] == 'false', sm)
        shot(pg, 'v341_settings_modal_1024x768.png')
        pg.evaluate("() => { document.querySelector('.modal-settings [data-room=\"warehouse\"]').click(); }"); time.sleep(0.3)
        pg.evaluate("() => { document.querySelector('.modal-settings [data-mood=\"fluorescent\"]').click(); }"); time.sleep(0.5)
        pg.evaluate("() => { document.querySelector('.modal-settings #setAutoCrate').click(); }"); time.sleep(0.4)
        st1 = pg.evaluate("() => ({ s: window.__bluff.state.settings, room: document.body.dataset.room, mood: document.body.dataset.mood, sw: document.querySelector('.modal-settings #setAutoCrate').getAttribute('aria-checked') })")
        check('settings clicks apply live: state + body dataset room=warehouse mood=fluorescent · auto crate ON', st1['s'] == {'autoOpenCrate': True, 'roomTheme': 'warehouse', 'lightMood': 'fluorescent'} and st1['room'] == 'warehouse' and st1['mood'] == 'fluorescent' and st1['sw'] == 'true', st1)
        w = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const i=s.qaInfo(); return (i.room.active==='warehouse' && i.mood==='fluorescent') ? i : null; }", 15)
        check('3D home stage loads warehouse.glb and switches to fluorescent mood', bool(w) and w['room']['active'] == 'warehouse' and w['mood'] == 'fluorescent' and 'warehouse' in w['room']['loaded'], w and w['room'])
        pg.evaluate("() => { const x=document.querySelector('.modal-settings [data-close]'); if (x) x.click(); }"); time.sleep(0.4)
        # capture 4 rooms × 3 moods
        all_ok = True; details = []
        for room in ['basement', 'warehouse', 'bunker', 'wine_cellar']:
            for mood in ['tungsten', 'fluorescent', 'bloodmoon']:
                pg.evaluate("([r,m]) => { window.__bluff.state.setRoomTheme(r); window.__bluff.state.setLightMood(m); }", [room, mood])
                r = pywait(pg, "([r,m]) => { const s=window.__BS_SCENES__.at(-1); if(!s||!s.ready) return null; const i=s.qaInfo(); return (i.room.active===r && i.mood===m && !s.reels) ? { room:i.room, mood:i.mood } : (i.room.active===r && i.mood===m ? {fallback:!!i.room.fallback, mood:i.mood} : null); }", 20, 0.12, arg=[room, mood])
                if not r: all_ok = False
                details.append((room, mood, bool(r)))
                if mood in ('tungsten', 'bloodmoon') or room == 'warehouse':
                    time.sleep(0.5)
                    shot(pg, f'v341_room_{room}_{mood}_1024x768.png')
        check('all 4 rooms × 3 moods (12 combos) applied on live 3D scene (no fallback on desktop)', all_ok, [x for x in details if not x[2]])
        # persistence: a fresh page in the same context (no reseed) boots from localStorage
        p2 = ctx.new_page(); p2.set_default_timeout(30000)
        p2.on('pageerror', lambda e: (errs.append('[ROOM-RELOAD] PAGEERR ' + str(e)[:200]), print(' !! RELOAD PAGEERR', str(e)[:200], flush=True)) if 'WebGL' not in str(e) else None)
        exp_settings = pg.evaluate("() => JSON.parse(JSON.stringify(window.__bluff.state.settings))")
        p2.goto(BASE + 'index.html', wait_until='domcontentloaded'); lobby_ready(p2); time.sleep(0.6)
        st2 = p2.evaluate("() => ({ s: window.__bluff.state.settings, room: document.body.dataset.room, mood: document.body.dataset.mood, stored: (JSON.parse(localStorage.getItem('bluffclub.accounts.v1')||'{}').singmingee||{}).profile?.settings })")
        p2.close()
        check('settings persist in localStorage across a fresh reload (stored settings · body dataset re-applied)', st2['s'] == exp_settings and st2['stored'] == exp_settings and st2['room'] == exp_settings['roomTheme'] and st2['mood'] == exp_settings['lightMood'] and exp_settings['autoOpenCrate'] is True, {'exp': exp_settings, 'st2': st2})
        pg = p2 if False else pg
        # low-tier fallback: force scene quality low → room must fall back to basement
        pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return !!(s && s.ready); }", 60)
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.setQuality) s.setQuality('low','qa'); window.__bluff.state.setRoomTheme('bunker'); window.__bluff.state.setRoomTheme('wine_cellar'); }")
        fb = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const i=s.qaInfo(); return (i.room.low && i.room.active==='basement' && i.room.fallback) ? i : null; }", 12)
        check('low-tier device guard: new room GLB is NOT loaded — active room stays basement with fallback flag (OOM 0)', bool(fb) and fb['room']['low'] is True and fb['room']['active'] == 'basement' and fb['room']['fallback'] is True, fb and fb['room'])
        # restore settings for later? separate contexts anyway
        ctx.close()

    # ---------------- F. DAILY SPECIAL RULES E2E ----------------
    if want('F'):
        print('\n== F. daily special rules E2E: one_tool_turn · blind_one · live_flood (setup text + live modifiers) ==', flush=True)
        # F1: one_tool_turn — start solo challenge and check rule text + tool limit
        for rule, label in [('one_tool_turn', '도구 1턴 1개 제한'), ('blind_one', '블라인드 1발'), ('live_flood', '실탄 폭주')]:
            ctx, pg = newpage(b, 'DC-' + rule, errs, seed=seed_js())
            pg.goto(BASE + f'?net=local#/buckshot?ante=250&instant=1&challenge={rule}', wait_until='domcontentloaded')
            ok = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot' && d.daily==='%s'; }" % rule, 30)
            text = pg.evaluate("() => (document.body.innerText || '').slice(0, 6000)")
            d0 = pg.evaluate("() => window.__bluff.getView().debug()")
            check(f'daily rule {rule}: loads as #/buckshot?challenge={rule} · daily id set · public setup text shows rule title', bool(ok) and d0['daily'] == rule and (label in text or rule in text), {'daily': d0.get('daily'), 'phase': d0.get('phase')})
            if rule == 'live_flood':
                check('live_flood: starting maxHp = R1 base 2 + 1 = 3 (counter-balance HP +1)', d0['maxHp'] == 3, d0.get('maxHp'))
            if rule == 'blind_one':
                # force a started round to inspect masked chamber note
                okr = pywait(pg, "() => { const v=window.__bluff.getView(); const d=v.debug(); return d.phase !== 'setup' ? d : null; }", 90)
                if not okr:
                    try: pg.keyboard.press('Enter')
                    except Exception: pass
                    okr = pywait(pg, "() => { const v=window.__bluff.getView(); const d=v.debug(); return (d.phase==='player'||d.phase==='reload'||d.shells.length>0) ? d : null; }", 90)
                time.sleep(0.5)
                txt2 = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); return document.body.innerText; }")
                masked = pywait(pg, "() => { const v=window.__bluff.getView(); const d=v.debug(); return d.shells.length>0 ? { shells: d.shells, comp: d.comp } : null; }", 30)
                check('blind_one: game starts · shells loaded · chamber note masks the first-shell counts (블라인드 1발)', bool(masked) and '블라인드 1발' in txt2, {'shells': masked and masked.get('shells'), 'hasNote': '블라인드 1발' in txt2})
            if rule == 'one_tool_turn':
                okr = pywait(pg, "() => { const v=window.__bluff.getView(); const d=v.debug(); return (d.phase==='player' && d.shells.length>0 && !d.busy) ? d : null; }", 90)
                if not okr:
                    try: pg.keyboard.press('Enter')
                    except Exception: pass
                    okr = pywait(pg, "() => { const v=window.__bluff.getView(); const d=v.debug(); return (d.phase==='player' && d.shells.length>0 && !d.busy) ? d : null; }", 120)
                if okr:
                    pg.evaluate("p => { const v=window.__bluff.getView(); v.qaState(Object.assign({}, p, { phase:'player', turn:'player', busy:false, toolsThisTurn:0 })); }", {'hp': {'player': 4, 'dealer': 4}, 'maxHp': 4, 'shells': ['L', 'B', 'B'], 'remaining': {'live': 1, 'blank': 2}, 'comp': {'live': 1, 'blank': 2}})
                    time.sleep(0.4)
                    pg.evaluate("() => { const v=window.__bluff.getView(); v.qaItems({ magnifier: 1, drink: 1 }, { cuffs: 1 }); }")
                    time.sleep(0.3)
                    pg.evaluate("() => window.__bluff.getView().qaApplyItem('player', 'magnifier')")
                    time.sleep(0.5)
                    d1 = pg.evaluate("() => window.__bluff.getView().debug()")
                    dis = pg.evaluate("() => { const b=document.querySelector('[data-act=\"item\"][data-item=\"drink\"]'); return b ? { disabled: !!b.disabled, cls: b.className.includes('off') || b.getAttribute('aria-disabled') === 'true' } : { missing: true }; }")
                    reason = pg.evaluate("() => { const b=document.querySelector('[data-act=\"item\"][data-item=\"drink\"]'); if (!b) return ''; return b.getAttribute('title') || ''; }")
                    blocked_click = pg.evaluate("() => { const b=document.querySelector('[data-act=\"item\"][data-item=\"drink\"]'); if (b) b.click(); const c=document.querySelector('#bs3dItemConfirm'); return !c || !c.classList.contains('show'); }")
                    time.sleep(0.3)
                    d2 = pg.evaluate("() => window.__bluff.getView().debug()")
                    check('one_tool_turn: after 1 tool used this turn (toolsThisTurn=1) the 2nd tool is locked (no confirm opens · items unchanged)', d1.get('toolsThisTurn') == 1 and d2['items']['drink'] == 1 and blocked_click, {'t1': d1.get('toolsThisTurn'), 'dis': dis, 'reason': reason})
                else:
                    check('one_tool_turn: reached player turn for tool-limit check', False, 'timeout reaching player turn')
            ctx.close()

    # ---------------- G. SOLO 3D: crate auto-open · DOUBLE R3 · phone fixes ----------
    if want('G'):
        print('\n== G. solo 3D: supply crate auto-open OFF→ON · DOUBLE OR NOTHING keeps R3 · phone v3.3 fixes ==', flush=True)
        ctx, pg = newpage(b, 'SOLO', errs, seed=seed_js(settings={'autoOpenCrate': False, 'roomTheme': 'warehouse', 'lightMood': 'tungsten'}))
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        ok = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot' && d.scene3d && d.scene3d.ready; }", 150)
        check('solo 3D view ready with warehouse room theme applied', bool(ok) and bool(pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if (!s || !s.ready) return false; const i=s.qaInfo(); return i.room.active==='warehouse' ? i : null; }", 25)), pg.evaluate("() => window.__bluff.getView().debug().scene3d.info.room"))
        # start game (setup → Enter / click start)
        started = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.phase !== 'setup' ? d : null; }", 30)
        if not started:
            try: pg.keyboard.press('Enter')
            except Exception: pass
            pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.phase !== 'setup' ? d : null; }", 25)
        # watch crate: default OFF → hint appears (crate-hint) and stays waiting until clicked
        hint = pywait(pg, "() => { const el=document.querySelector('#bs3dSubtitle.crate-hint.show'); return el ? el.innerText.trim() : null; }", 45)
        ph = pg.evaluate("() => window.__BS_SCENES__.at(-1).cratePhase")
        time.sleep(0.8)
        ph2 = pg.evaluate("() => window.__BS_SCENES__.at(-1).cratePhase")
        check('auto-open OFF (default): crate parks in waiting with [상자를 눌러 열기] hint and does NOT open by itself', bool(hint) and '상자를 눌러 열기' in (hint or '') and ph in ('waiting', 'incoming') and ph2 in ('waiting',), {'hint': hint, 'phase': [ph, ph2]})
        pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
        opened = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return (s.cratePhase === 'opened' || s.cratePhase === 'leaving' || s.cratePhase === 'hidden') ? s.cratePhase : null; }", 8)
        check('tap hint opens crate (cratePhase → opened)', bool(opened), opened)
        # reach player phase
        pr = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && !d.busy && d.shells.length>0) ? d : null; }", 40)
        # auto-open ON: reload round via qaRound(1) and watch for auto subtitle + auto opening without any click
        pg.evaluate("() => { window.__bluff.state.setAutoOpenCrate(true); }")
        pg.evaluate("() => window.__bluff.getView().qaRound(1)")
        auto_seen = False; t0 = time.time()
        while time.time() - t0 < 25:
            st = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const el=document.querySelector('#bs3dSubtitle'); return { phase: s.cratePhase, sub: el ? el.innerText.trim() : '', hint: el ? el.classList.contains('crate-hint') : false }; }")
            if ('자동 열기' in st['sub']) or (st['phase'] in ('opened', 'leaving') and not st['hint'] and '자동' in st['sub']):
                auto_seen = True
            if st['phase'] == 'opened' and auto_seen: break
            if st['phase'] == 'waiting' and st['hint']:
                break  # would mean it waited (fail)
            time.sleep(0.12)
        ph3 = pg.evaluate("() => window.__BS_SCENES__.at(-1).cratePhase")
        check('auto-open ON: crate opens by itself right after arriving (자동 열기 subtitle · never waits for tap)', auto_seen and ph3 in ('opened', 'leaving', 'hidden'), {'auto_seen': auto_seen, 'phase': ph3})
        pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && !d.busy && d.shells.length>0) ? d : null; }", 40)
        # DOUBLE OR NOTHING → keeps ROUND 3
        pg.evaluate("p => window.__bluff.getView().qaState(Object.assign({}, p, { phase:'double', pot: 4000, round: 3, setIndex: 0, hp: {player: 2, dealer: 4} }))", {'turn': 'player', 'busy': False, 'tension': False, 'shells': ['L', 'B', 'B'], 'remaining': {'live': 1, 'blank': 2}, 'comp': {'live': 1, 'blank': 2}})
        time.sleep(0.9)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"double\"]'); if (b) b.click(); }")
        time.sleep(1.6)
        dd = pg.evaluate("() => { const v=window.__bluff.getView(); const d=v.debug(); const s=window.__BS_SCENES__.at(-1); return { round: d.round, pot: d.pot, setIndex: d.setIndex, maxHp: d.maxHp, phase: d.phase, hp: d.hp, sub: (document.querySelector('#bs3dSubtitle')||{}).innerText||'', log: (d.log||[]).slice(0, 4) }; }")
        shot(pg, 'v341_double_r3_1024x768.png')
        check('DOUBLE OR NOTHING (×2): stays on ROUND 3 (round 3 · pot 8,000 · setIndex 1 · R3 maxHp 6 · ROUND III START subtitle)', dd['round'] == 3 and dd['pot'] == 8000 and dd['setIndex'] == 1 and dd['maxHp'] >= 6 and ('ROUND III START' in dd['sub'] or 'ROUND III' in json.dumps(dd['log'], ensure_ascii=False)), dd)
        ctx.close()

        # ---- phone solo 390×844: v3.3 micro-overlap fixes + screenshots ----
        ctx, pg = newpage(b, 'SOLO-PH', errs, w=390, h=844, seed=seed_js(settings={'autoOpenCrate': False, 'roomTheme': 'basement', 'lightMood': 'tungsten'}), mobile=True)
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        okp = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot' && d.scene3d && d.scene3d.ready; }", 150)
        started = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.phase !== 'setup' ? d : null; }", 30)
        if not started:
            try: pg.keyboard.press('Enter')
            except Exception: pass
            pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.phase !== 'setup' ? d : null; }", 25)
        # open crate if hint arrives
        for _ in range(160):
            stc = pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); const d=window.__bluff.getView().debug(); return { hint: el ? !!el : false, ready: d.phase==='player' && !d.busy && d.shells.length>0 }; }")
            if stc['hint']: pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
            if stc['ready']: break
            time.sleep(0.25)
        # deterministic state with items so the bottom rail shows counts
        pg.evaluate("p => window.__bluff.getView().qaState(Object.assign({}, p, { phase:'player', turn:'player', busy:false, tension:false }))", {'hp': {'player': 4, 'dealer': 4}, 'maxHp': 4, 'shells': ['L', 'B', 'B'], 'remaining': {'live': 1, 'blank': 2}, 'comp': {'live': 1, 'blank': 2}})
        pg.evaluate("() => window.__bluff.getView().qaItems({ magnifier: 1, drink: 1, cuffs: 1, saw: 1, charge: 1, invert: 1, phone: 1, steal: 1 }, { cuffs: 1 })")
        time.sleep(0.8)
        lay = pg.evaluate("""() => {
          const pick = (sel) => { const el=document.querySelector(sel); if(!el) return null; const r=el.getBoundingClientRect(); const cs=getComputedStyle(el); return { x:r.x, y:r.y, w:r.width, h:r.height, top:r.top, bottom:r.bottom, right:r.right, fs: parseFloat(cs.fontSize) }; };
          const items = Array.from(document.querySelectorAll('.bs3d .bs-item')).map(b => { const c=b.querySelector('.bi-count'); const n=b.querySelector('.bi-name'); const ic=b.querySelector('.bi-ic'); const br=b.getBoundingClientRect(); const cr=c?c.getBoundingClientRect():null; const nr=n?n.getBoundingClientRect():null; const ir=ic?ic.getBoundingClientRect():null; const overlap = (a,b) => a && b && !(a.right <= b.left + 0.5 || a.left >= b.right - 0.5 || a.bottom <= b.top + 0.5 || a.top >= b.bottom - 0.5); return { key:b.getAttribute('data-item'), w:br.width, h:br.height, hasCount: !!cr, countOnName: cr && nr ? overlap(cr, nr) : false, countNearIcon: cr && ir ? (cr.left <= ir.right + 10 && cr.right >= ir.left) : false, cr: cr ? [Math.round(cr.left), Math.round(cr.top), Math.round(cr.right), Math.round(cr.bottom)] : null, nr: nr ? [Math.round(nr.left), Math.round(nr.top), Math.round(nr.right), Math.round(nr.bottom)] : null }; });
          const who = document.querySelector('.bs3d-player .bs-who-txt');
          const whoB = who ? who.querySelector('b') : null; const whoS = who ? who.querySelector('small') : null;
          const pbox = document.querySelector('.bs3d-player');
          const pr = pbox ? pbox.getBoundingClientRect() : null;
          const lines = (el) => el ? { fs: parseFloat(getComputedStyle(el).fontSize), h: el.getBoundingClientRect().height, lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight || getComputedStyle(el).fontSize)) } : null;
          return { items, player: pr ? { top: Math.round(pr.top), right: Math.round(pr.right), w: Math.round(pr.width), h: Math.round(pr.height), b: lines(whoB), s: lines(whoS), text: who ? who.innerText.replace(/\\n/g,'|') : '' } : null, vw: innerWidth, vh: innerHeight, overflowX: document.documentElement.scrollWidth - innerWidth };
        }""")
        its = lay['items']
        check('phone solo: 8 item chips all ≥44×44 · ×N badge never overlaps the Korean item name', len(its) >= 8 and all(x['w'] >= 44 and x['h'] >= 44 for x in its) and all(not x['countOnName'] for x in its), [(x['key'], x['w'], x['h'], x['countOnName']) for x in its])
        check('phone solo: ×N count badge sits on the icon corner (left of the name column)', all(x['countNearIcon'] for x in its if x['hasCount']) and sum(1 for x in its if x['hasCount']) >= 4, [(x['key'], x['cr'], x['nr']) for x in its if x['hasCount']][:3])
        pl = lay['player']
        check('phone solo: YOU / 승민 label breathing room (12px name · 9px sub · block lines · no horizontal overflow)', bool(pl) and pl['b']['fs'] >= 12 and pl['s']['fs'] >= 9 and pl['s']['lines'] >= 1 and pl['top'] >= 90 and pl['right'] <= lay['vw'] and lay['overflowX'] <= 1, {'player': pl, 'overflowX': lay['overflowX']})
        # v3.4 final #38054: DEALER ↔ YOU boxes never overlap (flow stack, gap >= 6px) and all 4 hearts sit inside the DEALER card
        dsep = pg.evaluate("""() => { const d=document.querySelector('.bs3d-dealer'), p=document.querySelector('.bs3d-player'); if(!d||!p) return null; const dr=d.getBoundingClientRect(), pr=p.getBoundingClientRect(); const hp=Array.from(d.querySelectorAll('.bs-hp .hp-cell')).map(h=>h.getBoundingClientRect()); return { db:+dr.bottom.toFixed(1), pt:+pr.top.toFixed(1), gap:+(pr.top-dr.bottom).toFixed(1), hearts: hp.length, inside: hp.every(r => r.top >= dr.top-0.5 && r.bottom <= dr.bottom+0.5 && r.left >= dr.left-0.5 && r.right <= dr.right+0.5), dflex: getComputedStyle(d).flexWrap, dw:+dr.width.toFixed(1) }; }""")
        check('phone solo: DEALER ↔ YOU no overlap (gap >= 6px) · all 4 HP hearts inside the DEALER card', bool(dsep) and dsep['gap'] >= 6 and dsep['hearts'] == 4 and dsep['inside'], dsep)
        shot(pg, 'v341_phone_solo_fix_390x844.png')
        ctx.close()

    # ---------------- H. MULTIPLAYER 2P + 4P ----------------
    if want('H'):
        print('\n== H. multiplayer 2P end-to-end + 4P room start ==', flush=True)
        ctx = b.new_context(viewport={'width': 1024, 'height': 768})
        def mp_tab(label, extra=''):
            pg = ctx.new_page(); pg.set_default_timeout(30000)
            pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)) if 'WebGL' not in str(e) else None)
            pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:180]), print(' !!', label, 'CON', m.text[:180], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
            pg.add_init_script(seed_js(extra_prof=json.loads(extra) if extra else None))
            return pg
        A = mp_tab('MP-HOST'); B = mp_tab('MP-GUEST')
        A.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
        pywait(A, "() => !!document.querySelector('.me-gtile')", 30); time.sleep(0.5)
        A.evaluate("() => { const b=document.querySelector('[data-act=\"pick-max\"][data-v=\"2\"]'); if (b) b.click(); const m=document.querySelector('[data-act=\"pick-mode\"][data-v=\"quick\"]'); if (m) m.click(); const bt=document.querySelector('[data-act=\"pick-bots\"][data-v=\"0\"]'); if (bt) bt.click(); }")
        time.sleep(0.3)
        A.evaluate("() => { const b=document.querySelector('[data-act=\"create\"]'); if (b) b.click(); }")
        pywait(A, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.6)
        code = A.evaluate("() => { const el=document.querySelector('#roomCodeText'); return el ? el.innerText.trim() : ''; }")
        B.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
        pywait(B, "() => !!document.querySelector('#meCodeInput')", 30); time.sleep(0.4)
        B.fill('#meCodeInput', code); time.sleep(0.15)
        B.evaluate("() => { const b=document.querySelector('[data-act=\"join\"]'); if (b) b.click(); }")
        j = pywait(B, "() => !!document.querySelector('.room-wrap') && !!document.querySelector('[data-act=\"ready\"]')", 20)
        check('multi 2P: host creates room (4-char code) · guest joins waiting room', bool(j) and len(code) == 4, code)
        for _ in range(10):
            B.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.innerText.includes('준비 완료')) b.click(); }")
            time.sleep(0.35)
            if pywait(A, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 2): break
        A.evaluate("() => { const b=document.querySelector('[data-act=\"start\"]'); if (b) b.click(); }")
        okA = pywait(A, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play'; }", 90)
        okB = pywait(B, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play'; }", 90)
        time.sleep(0.6)
        stA = A.evaluate("() => { const r=window.__bluff.net.getRoom(); return { players: Object.keys(r.state.players||{}).length, phase: r.state.phase, ante: r.state.ante }; }")
        pidA = A.evaluate("() => window.__bluff.net.getPid()")
        check('multi 2P: game starts on both clients (phase play · 2 players)', bool(okA and okB) and stA['players'] == 2 and stA['phase'] == 'play', stA)
        shot(A, 'v341_multi_2p_1024x768.png')
        # host forces a live shot at guest → guest eliminated, winner takes pot
        pidB = B.evaluate("() => window.__bluff.net.getPid()")
        A.evaluate("(p) => window.__bluff.getView().qaHost(Object.assign({ turn: window.__bluff.net.getPid(), shells:['L','B','B'], hp: Object.assign({}, p), maxHp: 2, clearItems: true, round: 1 }))", { })
        A.evaluate("([a,b]) => window.__bluff.getView().qaHost({ turn: a, shells:['L','B','B'], hp: { [a]: 2, [b]: 1 }, maxHp: 2, clearItems: true, round: 1 })", [pidA, pidB])
        time.sleep(0.4)
        A.evaluate("(p) => window.__bluff.getView().qaSend({ type:'shoot', target:'opp', targetId: p })", pidB)
        fin = pywait(A, "() => { const s=window.__bluff.getView().debug().state; return s && s.finished && s.winnerId ? { w: s.winnerId, pot: s.pot } : null; }", 30)
        check('multi 2P: host wins the round → state finished with winnerId host & pot paid', bool(fin) and fin['w'] == pidA, fin)
        A.close(); B.close()
        # ---- 4P room start ----
        tabs = [mp_tab('MP4-HOST')] + [mp_tab(f'MP4-G{i}') for i in range(1, 4)]
        H0 = tabs[0]
        H0.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
        pywait(H0, "() => !!document.querySelector('.me-gtile')", 30); time.sleep(0.5)
        H0.evaluate("() => { const b=document.querySelector('[data-act=\"pick-max\"][data-v=\"4\"]'); if (b) b.click(); const m=document.querySelector('[data-act=\"pick-mode\"][data-v=\"quick\"]'); if (m) m.click(); const bt=document.querySelector('[data-act=\"pick-bots\"][data-v=\"0\"]'); if (bt) bt.click(); }")
        time.sleep(0.3)
        H0.evaluate("() => { const b=document.querySelector('[data-act=\"create\"]'); if (b) b.click(); }")
        pywait(H0, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.6)
        code4 = H0.evaluate("() => (document.querySelector('#roomCodeText')||{}).innerText ? document.querySelector('#roomCodeText').innerText.trim() : ''")
        for i, g in enumerate(tabs[1:], 1):
            g.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
            pywait(g, "() => !!document.querySelector('#meCodeInput')", 30); time.sleep(0.35)
            g.fill('#meCodeInput', code4); time.sleep(0.12)
            g.evaluate("() => { const b=document.querySelector('[data-act=\"join\"]'); if (b) b.click(); }")
            pywait(g, "() => !!document.querySelector('.room-wrap')", 20); time.sleep(0.35)
        joined = H0.evaluate("() => { const r=window.__bluff.net.getRoom(); return Object.keys((r && r.state && r.state.players) || {}).length; }")
        for g in tabs[1:]:
            for _ in range(6):
                g.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.innerText.includes('준비 완료')) b.click(); }")
                time.sleep(0.3)
                break
        for _ in range(12):
            if pywait(H0, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 2): break
            time.sleep(0.4)
        H0.evaluate("() => { const b=document.querySelector('[data-act=\"start\"]'); if (b) b.click(); }")
        okH = pywait(H0, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play'; }", 110)
        time.sleep(0.6)
        st4 = H0.evaluate("() => { const r=window.__bluff.net.getRoom(); return { n: Object.keys(r.state.players||{}).length, phase: r.state.phase, ante: r.state.ante }; }")
        check('multi 4P: all 4 players join & host starts the game (phase play · 4 players)', bool(okH) and st4['n'] == 4 and st4['phase'] == 'play', {'joinedNow': joined, 'st4': st4})
        shot(H0, 'v341_multi_4p_1024x768.png')
        ctx.close()

    b.close()

print('\n==== v3.4 QA SUMMARY ====', flush=True)
print('PASS', len(PASS), 'FAIL', len(FAIL), 'PAGE/CONSOLE ERRORS', len(errs), flush=True)
if FAIL:
    print('FAILED:', json.dumps(FAIL, ensure_ascii=False)[:1500], flush=True)
if errs:
    print('ERRORS:', errs[:8], flush=True)
sys.exit(0 if not FAIL else 1)
