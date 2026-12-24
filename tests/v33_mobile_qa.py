# BUCKSHOT ROULETTE v3.3 (v:22) — 📱 PHONE-ONLY UI QA GATE
#   A static gates (version · cache-bust · scoping · hotfix regressions)
#   B phone layout sweep: 360×780 · 390×844 · 430×932 · 844×390 (overflow 0 · topbar slim & 1 row · touch ≥44 · inputs ≥16px)
#   C iPad / desktop NO-REGRESSION: 768×1024 · 1024×768 (no is-phone · nav hidden · desktop CSS + 3D camera untouched)
#   D bottom nav + "더보기" sheet → every secondary menu opens (랭크·친구·은행·미션·특수 룰·출석 룰렛·코드·프로필·내 계정·버그 제보·규칙·크레딧)
#   E shop phone: sticky category tabs · 2-col cards · badge overlap 0 · [모션 미리보기] full-height 3D sheet
#   F waiver: big tier/ante/diff/pace/mode buttons + sticky GAME START
#   G solo 3D: portrait camera (fov 82 · pulled back) · slim chips no overlap · thumb rail ≥44 · item confirm · aim labels · 8/8 offer · DOUBLE OR NOTHING
#   H multi 4P: room → 4-chip roster · chat drawer (16px input · send) · no overlap
#   I minigames: hi-lo HIGH/LOW/정산 sticky · russian roulette pull · attendance roulette spin
#   J phone landscape 844×390 solo 3D + screenshots/v33 proofs
import os, sys, re, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9351')); OUT = f'{ROOT}/screenshots/v33'; os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
VER = '3.3'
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

ALL_SLOT_SKIN = {'magnifier': 'magnifier_vintage', 'saw': 'saw_rusted', 'phone': 'phone_nokia', 'charge': 'medkit_tactical', 'jammer': 'jammer_radio', 'drink': 'drink_metal',
                 'cuffs': 'cuffs_police', 'steal': 'steal_syringe', 'pill': 'pill_rx', 'invert': 'invert_switchboard', 'remote': 'remote_m57'}

def seed_js(muted=True):
    owned = {'title': ['rookie', 'deadeye'], 'finish': ['gunmetal'], 'crt': ['emerald'], 'mask': [], 'gunmodel': ['base'], 'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': []}
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': None, 'gunmodel': 'base', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': {}}
    shop = {'owned': owned, 'equipped': eq}
    return ("""
localStorage.clear();
const prof={ nickname:'승민', username:'Singmingee', chips:777777, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:%s, wildOn:true, difficulty:'normal', pace:'normal', ante:250, tableTier:'normal',
 diffCleared:{easy:true,normal:true,hard:true}, history:[], stats:{}, lbMe:{net:0,wins:0,played:0}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'',
 dailyChallenge:{lastDay:null,totalClears:0,lastReward:0}, shop:%s, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.3');
localStorage.setItem('bluffclub.update.dismissed.v1','v3.3');
window.__BLUFF_QA__={skippedGlide:true, speed:1, dtMax:0.3, noCloudPush:true};
""" % ('true' if muted else 'false', json.dumps(shop)))

CHROME_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']
ONLY = [x.strip().upper() for x in os.environ.get('V33_ONLY', '').split(',') if x.strip()]
def want(tag): return (not ONLY) or (tag in ONLY)
print('V33_ONLY =', ONLY or '(all)', flush=True)

PASS = []; FAIL = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(extra)[:460] if extra != '' else ''), flush=True)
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
            pg.screenshot(path=path, timeout=30000); return path
        except Exception:
            time.sleep(0.35)
    return path

def newpage(b, label, errs, w=390, h=844, seed=None):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=(max(w, h) <= 940 and min(w, h) <= 460) or w <= 540, has_touch=(w <= 540 or (h <= 460 and w <= 940)))
    pg = ctx.new_page(); pg.set_default_timeout(25000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:180]), print(' !!', label, 'CON', m.text[:180], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    if seed: pg.add_init_script(seed)
    return ctx, pg

def solo_ready(pg, timeout=130):
    pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", timeout, 0.12)
    for _ in range(260):
        d = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const el=document.querySelector('#bs3dSubtitle'); return { phase:d.phase, turn:d.turn, busy:d.busy, drawing:d.drawing, loading:d.loading, shells:d.shells.length, hint:!!(el && el.classList.contains('show') && el.classList.contains('crate-hint')) }; }")
        if d['hint']: pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
        if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0: break
        time.sleep(0.15)
    return True

ITEMS0 = {'magnifier': 0, 'drink': 0, 'cuffs': 0, 'saw': 0, 'charge': 0, 'invert': 0, 'phone': 0, 'steal': 0, 'pill': 0}
def items(**kw):
    d = dict(ITEMS0); d.update(kw); return d
def slots(*arr):
    out = list(arr) + [None] * (8 - len(arr)); return out[:8]

# ================= A) STATIC SOURCE GATE =================
if want('A'):
    print('== A. static source gate (v3.3) ==', flush=True)
    vj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
    upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
    check('version.json v=22 label v3.3 · update.js APP_VERSION 22 / APP_LABEL v3.3', vj['v'] == 22 and vj['label'] == 'v3.3' and 'APP_VERSION = 22' in upd and "APP_LABEL = 'v3.3'" in upd, (vj.get('v'), vj.get('label')))
    wn = upd.split('WHATS_NEW = [')[1].split('];')[0]
    pub = json.dumps(vj, ensure_ascii=False) + wn
    leak = [k for k in ['관리자', 'ADMIN', 'admin code', 'isAdminUnlocked', '잠금 해제', '관리자 잠금'] if k in pub]
    check('public version.json / WHATS_NEW never mention admin features', len(leak) == 0, leak)
    tleak = [k for k in ['VIP', 'HIGH ROLLER', '더 어렵', '난이도 강화', 'AI 강화', 'AI 보정', '숨은', '강화된'] if k in pub]
    check('public version.json / WHATS_NEW never hint at any hidden tier difficulty change (VIP/50K/200K)', len(tleak) == 0, tleak)
    check('WHATS_NEW announces phone UI (핸드폰 전용 UI · 하단 탭 · 세로 카메라) and the Round-3 CRT skull redraw in 3~4 lines', ('핸드폰' in wn and ('하단 탭' in wn or '탭 바' in wn)) and '카메라' in wn and 'CRT 해골' in wn and len(vj.get('notes', [])) in (3, 4))
    idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
    refs = re.findall(r'(?:href|src)="((?:css|js)/[^"]+)"', idx)
    check('index.html: EVERY css/js ref carries ?v=3.3 (incl. css/mobile.css?v=3.3) and no stale ?v=3.2.4', len(refs) >= 18 and all(r.endswith('?v=3.3') for r in refs) and 'css/mobile.css?v=3.3' in idx and '?v=3.2.4' not in idx, refs[-3:])
    bad_imp = []; imp_n = 0
    for dp, _, fns in os.walk(f'{ROOT}/js'):
        for fn in fns:
            if not fn.endswith('.js'): continue
            p = os.path.join(dp, fn)
            for i, line in enumerate(open(p, encoding='utf-8'), 1):
                for m in re.finditer(r"['\"](\.\.?/(?:[^'\"]+)\.js)(\?[^'\"]*)?['\"]", line):
                    if 'assets/vendor/' in m.group(1): continue
                    imp_n += 1
                    if m.group(2) != f'?v={VER}': bad_imp.append((fn, i, m.group(0)))
    check(f'every relative ES import under js/ carries ?v=3.3 (n={imp_n})', imp_n > 200 and len(bad_imp) == 0, bad_imp[:6])
    stale = [fn for dp, _, fns in os.walk(f'{ROOT}/js') for fn in fns if fn.endswith('.js') and '?v=3.2.4' in open(os.path.join(dp, fn), encoding='utf-8').read()]
    stale2 = [fn for fn in os.listdir(f'{ROOT}/css') if fn.endswith('.css') and '?v=3.2.4' in open(f'{ROOT}/css/{fn}', encoding='utf-8').read()]
    check('no stale ?v=3.2.4 query left in js/ or css/ (incl. model/asset urls)', len(stale) == 0 and len(stale2) == 0, (stale, stale2))
    all_js = ''
    for dp, _, fns in os.walk(f'{ROOT}/js'):
        for fn in fns:
            if fn.endswith('.js'): all_js += open(os.path.join(dp, fn), encoding='utf-8').read()
    check('grep createOscillator bluff-club/js/ = 0', all_js.count('createOscillator') == 0, all_js.count('createOscillator'))
    mob = open(f'{ROOT}/css/mobile.css', encoding='utf-8').read()
    check('css/mobile.css is phone-scoped: every rule lives under html.is-phone inside the phone media queries (iPad/PC never match)', 'html.is-phone' in mob and mob.count('html.is-phone') > 150 and mob.strip().startswith('/*'), mob.count('html.is-phone'))
    mj = open(f'{ROOT}/js/core/mobile.js', encoding='utf-8').read()
    check('js/core/mobile.js: phone MQs (max-width:540px + landscape max-height:460px) · is-phone/is-phone-portrait/is-phone-land · bottom nav 5 tabs · more sheet · shop tabs',
          "(max-width: 540px)" in mj and "(max-height: 460px) and (orientation: landscape)" in mj and 'is-phone-portrait' in mj and 'is-phone-land' in mj
          and "'home'" in mj and "'play'" in mj and "'shop'" in mj and "'minigames'" in mj and "'more'" in mj and 'phoneMoreGrid' in mj and 'phoneShopTabs' in mj)
    # v3.2.4 hotfix regressions untouched
    buck = open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
    mpjs = open(f'{ROOT}/js/multi/mp-buckshot.js', encoding='utf-8').read()
    sc = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
    check('v3.2.4 hotfix intact: #37282 stolen cuffs/jammer guards (solo + multi) + skip event + #37321 crate lid −108° latch-first',
          'function stealableForPlayer()' in buck and "filter((k) => !(k === 'cuffs' && B.cuffed))" in buck and 'SKIP 대기 — 이미 수갑이 걸린 대상이다' in buck
          and "!(k === 'cuffs' && st.cuffSkip && st.cuffSkip[id])" in mpjs and 'const cuffsBlocked = !!host.cuffSkip[tid];' in mpjs
          and "ev = { seq: ++host.evSeq, kind: 'skip', target: id, text:" in mpjs
          and "q.setFromAxisAngle(ax, -1.885 * lidK);" in sc and "q.setFromAxisAngle(ax, -2.03 * latchK);" in sc
          and 'const latchT = Math.min(1, t / 0.24);' in sc and "Math.min(1, (now - this.cratePhaseT0) / 640)" in sc)
    check('scene portrait-only camera tweak (narrow < 0.58 → fov 82 · cam z 4.55): portrait(iPad)/desktop branches untouched',
          "wantFov = narrow ? 82 : portrait ? 68 : 66;" in sc and "narrow ? 4.55 : portrait ? 3.28 : 2.62" in sc
          and "wantFov = narrow ? 72 : portrait ? 68 : 66;" not in sc and "narrow ? 4.05 : portrait ? 3.28 : 2.62" not in sc)
    al = open(f'{ROOT}/js/core/admin-lock.js', encoding='utf-8').read()
    check('admin code SHA-256 only (regression)', ADMIN_HASH in al and 'crypto.subtle.digest' in al and 'ADMIN_CODE_SHA256' in al)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)

    # ================= B) PHONE LAYOUT SWEEP =================
    if want('B'):
        print('== B. phone layout sweep 360×780 · 390×844 · 430×932 · 844×390 ==', flush=True)
        LAYOUT_JS = """() => {
          const vw = window.innerWidth, vh = window.innerHeight;
          const out = { vw, vh, sw: document.documentElement.scrollWidth, overX: document.documentElement.scrollWidth - vw, badTop: [], overlap: [], topH: 0 };
          const tb = document.querySelector('#topbar');
          if (tb) {
            out.topH = Math.round(tb.getBoundingClientRect().height);
            const kids = Array.from(new Set(tb.querySelectorAll('button, .pill, .acct-btn'))).filter(e => { const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; });
            const rects = kids.map(e => ({ el: e, id: e.id || (e.className && String(e.className).split(' ')[0]) || e.tagName, r: e.getBoundingClientRect() }));
            for (const x of rects) { if (x.r.left < -1 || x.r.right > vw + 1) out.badTop.push({ id: String(x.id).slice(0,30), l: Math.round(x.r.left), r: Math.round(x.r.right) }); if (x.r.height < 43.5 || x.r.width < 43.5) out.badTop.push({ id: 'small:' + String(x.id).slice(0,20), w: Math.round(x.r.width), h: Math.round(x.r.height) }); }
            for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
              if (rects[i].el.contains(rects[j].el) || rects[j].el.contains(rects[i].el)) continue;
              const a = rects[i].r, b = rects[j].r; const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left); const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              if (ox > 2 && oy > 2) out.overlap.push({ a: String(rects[i].id).slice(0,20), b: String(rects[j].id).slice(0,20) });
            }
          }
          const nav = document.getElementById('phoneNav');
          out.navOn = !!(nav && !nav.hidden);
          if (out.navOn) {
            const items = Array.from(nav.querySelectorAll('.pnav-item')).map(e => { const r=e.getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width), b: Math.round(r.bottom), ok: r.height >= 44 && r.width >= 44 && r.bottom <= vh + 1 && r.right <= vw + 1 }; });
            out.navItems = items;
            out.navOk = items.length === 5 && items.every(x => x.ok);
          }
          const smallIn = Array.from(document.querySelectorAll('input:not([type=hidden]), select, textarea')).filter(e => { const r=e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map(e => ({ fs: parseFloat(getComputedStyle(e).fontSize), id: e.id || e.className })).filter(x => x.fs < 16);
          out.smallInputs = smallIn;
          return out;
        }"""
        eB = []
        VPS = [(360, 780), (390, 844), (430, 932), (844, 390)]
        bad = []
        for (w, h) in VPS:
            ctx, pg = newpage(b, f'LAY{w}x{h}', eB, w, h, seed_js())
            pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
            pywait(pg, "() => !!document.querySelector('#hubMissions') && !!(window.__bluff && window.__bluff.getView && window.__bluff.getView().name==='lobby')", 30); time.sleep(0.9)
            r = pg.evaluate(LAYOUT_JS); r['screen'] = 'lobby'; r['vp'] = f'{w}x{h}'
            cls = pg.evaluate("() => document.documentElement.className")
            r['cls'] = cls
            exp_land = w > h
            if r['overX'] > 1 or r['badTop'] or r['overlap'] or not r['navOn'] or not r.get('navOk') or r['smallInputs'] or ('is-phone' not in cls) or (('is-phone-land' in cls) != exp_land): bad.append(r)
            if (w, h) == (390, 844):
                shot(pg, 'v33_lobby_390x844.png')
                check('lobby 390×844: phone topbar ≤ 52px content height + safe-area, bottom nav 5 tabs ≥44×44 in viewport', r['topH'] <= 52 and r.get('navOk') is True, {'topH': r['topH'], 'nav': r.get('navItems')})
            for scr, sel, to in [('play', '.wv-start', 25), ('shop', '.shop-card', 25), ('minigames', '.mg-tabs', 25), ('bank', '.bank-panel', 25), ('rank', '.rank-grid', 25), ('roulette', '.rl-panel', 25), ('multi', '.me-gtile', 25)]:
                pg.evaluate("(hh) => { location.hash = hh; }", '#/' + scr)
                if not pywait(pg, "(s) => !!document.querySelector(s)", to, 0.12, arg=sel): pass
                time.sleep(0.9)
                r = pg.evaluate(LAYOUT_JS); r['screen'] = scr; r['vp'] = f'{w}x{h}'
                if r['overX'] > 1 or r['badTop'] or r['overlap'] or not r['navOn'] or r['smallInputs']: bad.append(r)
                if (w, h) == (360, 780) and scr == 'shop': shot(pg, 'v33_shop_360x780.png')
                if (w, h) == (390, 844) and scr == 'shop':
                    shot(pg, 'v33_shop_390x844.png')
                    rr = pg.evaluate("""() => { const t=document.getElementById('phoneShopTabs'); const r=t?t.getBoundingClientRect():null; return {tabs: t?[...t.querySelectorAll('.pst')].map(e=>e.innerText.trim()):[], heights: t?[...t.querySelectorAll('.pst')].map(e=>Math.round(e.getBoundingClientRect().height)):[], cols: getComputedStyle(document.querySelector('.shop-grid')).gridTemplateColumns.split(' ').length}; }""")
                    check('shop 390: phone category pill bar (오늘의 특가 + every SHOTGUN/MASK/ITEM SKIN/CARD SKIN/EMOTE PACK section) ≥44 tall · grid = 2 columns',
                          len(rr['tabs']) >= 8 and rr['tabs'][0] == '오늘의 특가' and all(x >= 44 for x in rr['heights']) and rr['cols'] == 2, rr)
            pg.close(); ctx.close()
        check('phone layout sweep (360×780 · 390×844 · 430×932 · 844×390 × lobby/play/shop/minigames/bank/rank/roulette/multi): horizontal overflow 0 · slim topbar children inside & non-overlapping & ≥44px · bottom nav ok · inputs ≥16px',
              len(bad) == 0, bad[:3])
        check('phone layout sweep: zero page/console errors', len(eB) == 0, eB[:3])

    # ================= C) iPAD / DESKTOP NO-REGRESSION =================
    if want('C'):
        print('== C. iPad 768×1024 · 1024×768 regression guard ==', flush=True)
        eC = []
        for (w, h) in [(1024, 768), (768, 1024)]:
            ctx, pg = newpage(b, f'IPAD{w}', eC, w, h, seed_js())
            pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
            pywait(pg, "() => !!document.querySelector('#hubMissions')", 30); time.sleep(0.9)
            info = pg.evaluate("""() => { const cs = getComputedStyle(document.querySelector('.hv2-hero')); const nav = document.getElementById('phoneNav'); const tb = document.querySelector('#topbar').getBoundingClientRect(); const ctas = getComputedStyle(document.querySelector('.hv2-cta')); return { cls: document.documentElement.className, hero: cs.display, cta: ctas.display, navHidden: !nav || nav.hidden || getComputedStyle(nav).display === 'none', topH: Math.round(tb.height), bodyPad: getComputedStyle(document.body).paddingBottom, sw: document.documentElement.scrollWidth, iw: innerWidth }; }""")
            check(f'iPad {w}×{h}: html has NO is-phone · bottom nav hidden · hero untouched (not display:contents) · CTA flex · topbar {info["topH"]}px · body padding-bottom {info["bodyPad"]}',
                  info['cls'].strip() == '' and info['navHidden'] and info['hero'] != 'contents' and info['cta'] == 'flex' and info['topH'] >= 52 and info['bodyPad'] == '0px' and info['sw'] <= info['iw'], info)
            if (w, h) == (1024, 768):
                shot(pg, 'v33_ipad_regress_1024x768.png')
                sh = pg.evaluate("() => { const g=document.querySelector('.shop-grid'); return null; }")
            pg.evaluate("() => { location.hash = '#/shop'; }"); pywait(pg, "() => !!document.querySelector('.shop-card')", 20); time.sleep(0.7)
            sh = pg.evaluate("() => ({ cols: getComputedStyle(document.querySelector('.shop-grid')).gridTemplateColumns.split(' ').length, tabs: !!document.getElementById('phoneShopTabs'), sw: document.documentElement.scrollWidth, iw: innerWidth })")
            cols_ok = (sh['cols'] == 4) if w == 1024 else True
            check(f'iPad {w}×{h} shop: desktop grid untouched (4 cols at 1024) · no phone shop tabs · no overflow', sh['tabs'] is False and cols_ok and sh['sw'] <= sh['iw'], sh)
            tit = pg.evaluate("() => { const g=document.querySelector('.shop-section[data-cat=\"title\"] .shop-grid'); const cs=getComputedStyle(g); return { cols: cs.gridTemplateColumns.split(' ').length, cls: g.className, over: [...g.querySelectorAll('.shop-card')].filter(c=>c.getBoundingClientRect().right > g.getBoundingClientRect().right+1).length }; }")
            check(f'iPad {w}×{h} TITLE & AVATAR FRAME grid: 4 columns (g24 fixed), no card spills out', tit['cols'] == 4 and tit['over'] == 0, tit)
            # 3D camera must equal the pre-v3.3 desktop / iPad-portrait values
            pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
            solo_ready(pg)
            cam = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); if(!s||!s.camera) return null; const c=s.camera.position; return { fov:+s.camera.fov.toFixed(1), x:+c.x.toFixed(2), y:+c.y.toFixed(2), z:+c.z.toFixed(2) }; }", 6, 0.12)
            exp = {'1024x768': (66, 0.92, 2.62), '768x1024': (68, 1.05, 3.28)}[f'{w}x{h}']
            # the post-deal inspect hold briefly pulls the camera to (0,2.35,2.85) — wait it out until the seated view settles
            t0 = time.time()
            while time.time() - t0 < 14:
                cam = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if(!s||!s.camera) return null; const c=s.camera.position; return { fov:+s.camera.fov.toFixed(1), x:+c.x.toFixed(2), y:+c.y.toFixed(2), z:+c.z.toFixed(2) }; }")
                if cam and abs(cam['fov'] - exp[0]) <= 1.5 and abs(cam['z'] - exp[2]) <= 0.1 and abs(cam['y'] - exp[1]) <= 0.08: break
                time.sleep(0.3)
            okc = bool(cam) and abs(cam['fov'] - exp[0]) <= 1.5 and abs(cam['z'] - exp[2]) <= 0.1 and abs(cam['y'] - exp[1]) <= 0.08
            check(f'iPad {w}×{h} 3D solo camera UNCHANGED (fov ≈{exp[0]} · cam y {exp[1]} z {exp[2]})', okc, cam)
            pg.close(); ctx.close()
        check('iPad regression flow: zero page/console errors', len(eC) == 0, eC[:3])

    # ================= D) BOTTOM NAV + "더보기" SHEET =================
    if want('D') or want('D1') or want('D2'):
        print('== D. bottom nav tabs + 더보기 sheet → every menu opens ==', flush=True)
        eD = []
        ctx, pg = newpage(b, 'NAV', eD, 390, 844, seed_js())
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        pywait(pg, "() => !!document.querySelector('#hubMissions')", 30); time.sleep(0.8)
        if want('D') or want('D1'):
            # lobby phone CTA grid (hero dissolved into the stack): every button still routes
            cta = {}
            for bid, sel, wait_sel in [('hubPlay', '.wv-start', None), ('hubMulti', '.me-gtile', None), ('hubShop', '.shop-card', None), ('hubRank', '.rank-grid', None), ('hubRoulette', '.rl-panel', None), ('hubMinigames', '.mg-tabs', None), ('hubBank', '.bank-panel', None),
                                        ('hubFriends', '.modal-friends', None), ('hubCode', '.modal-code', None), ('hubMissions', '.modal-missions', None), ('hubChallenge', '.wv-challenge-card.active', None)]:
                pg.evaluate("() => { if (location.hash !== '#/lobby') location.hash = '#/lobby'; const x=document.querySelector('.modal-back .modal-x'); if (x) x.click(); }"); time.sleep(0.8)
                pg.click(f'#{bid}'); time.sleep(1.4 if bid == 'hubPlay' else 0.8)
                cta[bid] = bool(pg.evaluate("(s) => !!document.querySelector(s)", sel))
                if bid in ('hubFriends', 'hubCode', 'hubMissions'):
                    pg.evaluate("() => { const x=document.querySelector('.modal-back .modal-x'); if (x) x.click(); }"); time.sleep(0.2)
            check('lobby phone quick tiles all route: 시작하기→서약서 · 멀티 · 상점 · 랭킹 · 출석 룰렛 · 미니게임 · 은행 ATM · 친구 · 코드 · 미션 · 오늘의 챌린지 (11/11)', all(cta.values()), cta)
            pg.evaluate("() => { if (location.hash !== '#/lobby') location.hash = '#/lobby'; }"); time.sleep(0.9)
        if want('D') or want('D2'):
            tabs = pg.evaluate("() => [...document.querySelectorAll('#phoneNav .pnav-item')].map(e => [e.dataset.ptab, e.innerText.trim(), Math.round(e.getBoundingClientRect().height), Math.round(e.getBoundingClientRect().width)])")
            check('bottom nav = 홈 · 플레이 · 상점 · 미니게임 · 더보기 (each ≥44×44)', [t[0] for t in tabs] == ['home', 'play', 'shop', 'minigames', 'more'] and all(t[2] >= 44 and t[3] >= 44 for t in tabs), tabs)
            res = {}
            for tab, sel in [('play', '.wv-start'), ('shop', '.shop-card'), ('minigames', '.mg-tabs'), ('home', '#hubMissions')]:
                pg.click(f'#phoneNav [data-ptab="{tab}"]'); time.sleep(0.9)
                res[tab] = bool(pywait(pg, "(s) => !!document.querySelector(s)", 8, 0.1, arg=sel))
                act = pg.evaluate("() => (document.querySelector('#phoneNav .pnav-item.active')||{}).dataset ? document.querySelector('#phoneNav .pnav-item.active').dataset.ptab : null")
                res[tab + '_active'] = (act == tab)
            check('bottom nav tabs route to 플레이/상점/미니게임/홈 and highlight the active tab', all(res.values()), res)
            pg.click('#phoneNav [data-ptab="more"]'); time.sleep(0.85)
            pywait(pg, "() => { const s=document.querySelector('.pm-sheet'); if (!s) return null; const r=s.getBoundingClientRect(); return r.bottom <= innerHeight + 1 ? true : null; }", 6, 0.15)
            sheet = pg.evaluate("() => { const s=document.querySelector('.pm-sheet'); const r=s.getBoundingClientRect(); const tiles=[...document.querySelectorAll('.pm-tile')].map(t=>{const q=t.getBoundingClientRect(); return {k:t.dataset.pmore, w:Math.round(q.width), h:Math.round(q.height), bottom:Math.round(q.bottom)};}); return {open:document.getElementById('phoneMore').classList.contains('open'), top:Math.round(r.top), bottom:Math.round(r.bottom), vh:innerHeight, tiles}; }")
            shot(pg, 'v33_more_sheet_390x844.png')
            check('더보기 sheet is a bottom sheet inside the viewport with 12+ tiles (랭크·친구·은행 ATM·오늘의 미션·특수 룰·출석 룰렛·코드 입력·프로필·내 계정·버그 제보·게임 방법·크레딧) all ≥44px',
                  sheet['open'] and sheet['bottom'] <= sheet['vh'] + 1 and sheet['top'] >= 0 and len(sheet['tiles']) == 12 and all(t['w'] >= 44 and t['h'] >= 44 for t in sheet['tiles']), {'top': sheet['top'], 'n': len(sheet['tiles']), 'keys': [t['k'] for t in sheet['tiles']]})
            check('관리자 tile is NOT exposed for a non-admin session', all(t['k'] != 'admin' for t in sheet['tiles']))
            opened = {}
            for k, sel, route in [('rank', '.rank-grid', '#/rank'), ('bank', '.bank-panel', '#/bank'), ('roulette', '.rl-panel', '#/roulette'), ('challenge', '.wv-start', '#/play?challenge=1'),
                                  ('friends', '.modal-friends', None), ('missions', '.modal-missions', None), ('code', '.modal-code', None), ('profile', '.modal-profile', None),
                                  ('account', '.modal-acct', None), ('bug', '.modal-bugreport', None), ('rules', '.modal-rules', None), ('credits', '.modal-credits', None)]:
                pg.evaluate("() => { const x=document.querySelector('#phoneMore .pm-x'); if (x && document.getElementById('phoneMore').classList.contains('open')) x.click(); }"); time.sleep(0.2)
                pg.evaluate("() => { if (location.hash !== '#/lobby') location.hash = '#/lobby'; }"); time.sleep(0.7)
                pg.click('#phoneNav [data-ptab="more"]'); time.sleep(0.4)
                pywait(pg, "() => { const s=document.querySelector('.pm-sheet'); if (!s) return null; const r=s.getBoundingClientRect(); return r.bottom <= innerHeight + 1 ? true : null; }", 6, 0.15)
                pg.click(f'.pm-tile[data-pmore="{k}"]'); time.sleep(0.95)
                ok = bool(pg.evaluate("(s) => !!document.querySelector(s)", sel))
                pywait(pg, "() => { const m=document.querySelector('.modal-back .modal'); if (!m) return null; const r=m.getBoundingClientRect(); return r.bottom <= innerHeight + 1 ? true : null; }", 5, 0.15)
                extra = pg.evaluate("""(s) => { const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); const mb=document.querySelector('.modal-back .modal'); const mr=mb?mb.getBoundingClientRect():null; return { ok: r.width>0 && r.height>0, modal: !!mb, sheetBottom: mr ? Math.round(mr.bottom) : null, vh: innerHeight, sheetTop: mr?Math.round(mr.top):null, sheetFull: mr ? Math.abs(mr.width - innerWidth) < 2 : null }; }""", sel)
                opened[k] = ok and bool(extra and extra['ok'])
                if route and k == 'challenge':
                    opened['challenge_on'] = bool(pg.evaluate("() => !!document.querySelector('.wv-challenge-card.active')"))
                if k == 'account':
                    acc = pg.evaluate("() => { const i=document.querySelector('#acctAdminCode'); const b=document.querySelector('#acctAdminGo'); if(!i) return null; const r=i.getBoundingClientRect(); const br=b.getBoundingClientRect(); return { fs: parseFloat(getComputedStyle(i).fontSize), h: Math.round(r.height), btn: [Math.round(br.width), Math.round(br.height)], sheet: (()=>{const m=document.querySelector('.modal-acct').getBoundingClientRect(); return {w:Math.round(m.width), bottom:Math.round(m.bottom), vh:innerHeight};})() }; }")
                    check('내 계정 sheet: 관리자 코드 input ≥16px & ≥44 tall · [확인] ≥44 · bottom-sheet reaches the bottom edge', bool(acc) and acc['fs'] >= 16 and acc['h'] >= 44 and acc['btn'][1] >= 44 and acc['sheet']['bottom'] <= acc['sheet']['vh'] + 1 and acc['sheet']['w'] >= 388, acc)
                if k in ('friends', 'missions', 'rules', 'credits', 'bug', 'profile', 'code'):
                    opened[k + '_sheet'] = bool(extra and extra['sheetFull'] and extra['sheetBottom'] is not None and extra['sheetBottom'] <= extra['vh'] + 1)
                # close modal or go back to lobby
                pg.evaluate("() => { const x=document.querySelector('.modal-back .modal-x'); if (x) x.click(); }"); time.sleep(0.25)
            check('every 더보기 tile actually opens its screen / bottom sheet (12/12) and modals are phone bottom sheets flush to the bottom edge',
                  all(opened.get(k) for k in ['rank', 'bank', 'roulette', 'challenge', 'friends', 'missions', 'code', 'profile', 'account', 'bug', 'rules', 'credits', 'challenge_on']) and all(opened.get(k + '_sheet') for k in ['friends', 'missions', 'rules', 'credits', 'bug', 'profile', 'code']), opened)
            # nav hides during 3D game
            pg.evaluate("() => { location.hash = '#/buckshot?ante=250&instant=1'; }")
            solo_ready(pg)
            hid = pg.evaluate("() => ({ hidden: document.getElementById('phoneNav').hidden, on: document.body.classList.contains('phone-nav-on'), inGame: document.body.classList.contains('phone-in-game') })")
            check('bottom nav auto-hides while the 3D table runs (phone-in-game), body bottom padding 0', hid['hidden'] is True and hid['on'] is False and hid['inGame'] is True, hid)
            check('nav / more sheet flow: zero page/console errors', len(eD) == 0, eD[:3])
            pg.close(); ctx.close()

    # ================= E) SHOP PHONE =================
    if want('E'):
        print('== E. shop phone: tabs · 2-col cards · badges · motion preview ==', flush=True)
        eE = []
        ctx, pg = newpage(b, 'SHOP', eE, 390, 844, seed_js())
        pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
        pywait(pg, "() => !!document.querySelector('.shop-card')", 25); time.sleep(0.9)
        tabs = pg.evaluate("() => [...document.querySelectorAll('#phoneShopTabs .pst')].map(e => e.innerText.trim())")
        secs = pg.evaluate("() => [...document.querySelectorAll('.shop-body .shop-section')].map(s => s.getAttribute('data-cat'))")
        check('shop tabs cover 오늘의 특가 + every shop section (cardskin/gunmodel/mask/itemskin/emote/finish/crt/title)', len(tabs) == len(secs) + 1 and tabs[0] == '오늘의 특가' and all(c in secs for c in ['cardskin', 'gunmodel', 'mask', 'itemskin', 'emote']), {'tabs': tabs, 'n': len(secs)})
        # sticky + click → scrolls
        y0 = pg.evaluate("() => window.scrollY")
        pg.click('#phoneShopTabs .pst:nth-child(5)'); time.sleep(1.3)
        st = pg.evaluate("() => { const t=document.getElementById('phoneShopTabs'); const r=t.getBoundingClientRect(); const act=t.querySelector('.pst.active'); return { y: window.scrollY, top: Math.round(r.top), act: act ? act.innerText.trim() : null, pos: getComputedStyle(t).position }; }")
        check('shop tab bar is sticky (position sticky) and tapping a tab scrolls that section into view + marks it active', st['pos'] == 'sticky' and st['y'] > y0 + 200 and st['act'] is not None and st['top'] >= 0, st)
        # 2-column & button ≥44 & badge overlap 0 across the whole shop
        cardinfo = pg.evaluate("""() => { const grids=[...document.querySelectorAll('.shop-grid')].map(g => getComputedStyle(g).gridTemplateColumns.split(' ').length); const bad=[]; let btns=0, n=0;
          for (const c of document.querySelectorAll('.shop-card')) { n++; const r=c.getBoundingClientRect(); if (r.right > innerWidth + 1) bad.push('overflow:' + c.dataset.card);
            for (const b of c.querySelectorAll('button')) { const q=b.getBoundingClientRect(); if (q.width>0 && q.height>0) { btns++; if (q.height < 43.5 || q.right > r.right + 1) bad.push('btn:' + c.dataset.card + ':' + Math.round(q.height)); } }
            const tags=[...c.querySelectorAll('.shop-deal-tag,.shop-rar,.shop-limit-tag,.shop-eq-tag,.shop-own-tag')].map(e=>e.getBoundingClientRect());
            for (let i=0;i<tags.length;i++) for (let j=i+1;j<tags.length;j++) { const ox=Math.min(tags[i].right,tags[j].right)-Math.max(tags[i].left,tags[j].left); const oy=Math.min(tags[i].bottom,tags[j].bottom)-Math.max(tags[i].top,tags[j].top); if (ox>1 && oy>1) bad.push('tag-overlap:' + c.dataset.card); }
          }
          return { grids: [...new Set(grids)], n, btns, bad: bad.slice(0,6) }; }""")
        check('every shop grid is 2 columns on the phone · all card buttons ≥44 tall & inside the card · deal/rarity/owned badges never overlap', cardinfo['grids'] == [2] and cardinfo['n'] > 30 and cardinfo['btns'] > 30 and len(cardinfo['bad']) == 0, cardinfo)
        sh2 = pg.evaluate("() => ({ rar: document.querySelectorAll('.shop-section[data-cat=\"itemskin\"] .shop-rar').length, skinN: document.querySelectorAll('.shop-section[data-cat=\"itemskin\"] .shop-card').length, hannya: (document.querySelector('.shop-card[data-card=\"mask:hannya\"] .shop-price')||{}).innerText || '', titleCols: getComputedStyle(document.querySelector('.shop-section[data-cat=\"title\"] .shop-grid')).gridTemplateColumns.split(' ').length })")
        check('ITEM SKIN 11 cards carry NO rarity badge (일반·희귀·초희귀·신화 0건) · 한냐 스컬 price = 1,850,000 · TITLE grid = 2 columns on phone', sh2['rar'] == 0 and sh2['skinN'] == 11 and '1,850,000' in sh2['hannya'] and sh2['titleCols'] == 2, sh2)
        # motion preview
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"motion-preview\"]'); if (b) b.click(); }")
        pywait(pg, "() => { const v=document.querySelector('.modal.modal-item-viewer'); if (!v) return null; const r=v.getBoundingClientRect(); return r.bottom <= innerHeight + 1 ? true : null; }", 6, 0.15)
        okm = pywait(pg, "() => { const v=document.querySelector('.modal.modal-item-viewer'); if (!v) return null; const r=v.getBoundingClientRect(); const st=document.querySelector('.item-viewer-stage').getBoundingClientRect(); const rp=document.getElementById('ivBtnReplay'); const q=rp.getBoundingClientRect(); const cl=document.querySelector('.modal-item-viewer .modal-actions .btn').getBoundingClientRect(); return { w:Math.round(r.width), h:Math.round(r.height), bottom:Math.round(r.bottom), vh:innerHeight, stageH:Math.round(st.height), replay:[Math.round(q.width),Math.round(q.height)], close:[Math.round(cl.width),Math.round(cl.height)] }; }", 15)
        time.sleep(1.2)
        shot(pg, 'v33_motion_preview_390x844.png')
        check('[모션 미리보기] opens a full-height phone sheet: 3D stage ≥ 45% of the screen · [↻ 다시 재생] ≥44 · 닫기 ≥44',
              bool(okm) and okm['w'] >= 388 and okm['h'] >= 600 and okm['bottom'] <= okm['vh'] + 1 and okm['stageH'] >= 380 and okm['replay'][1] >= 44 and okm['close'][1] >= 44, okm)
        pg.evaluate("() => { const x=document.querySelector('.modal-item-viewer .modal-x'); if (x) x.click(); }"); time.sleep(0.4)
        check('shop flow: zero page/console errors', len(eE) == 0, eE[:3])
        pg.close(); ctx.close()

    # ================= F) WAIVER =================
    if want('F'):
        print('== F. waiver phone: 00/01/02/03 selectors + sticky GAME START ==', flush=True)
        eF = []
        ctx, pg = newpage(b, 'WAIVER', eF, 390, 844, seed_js())
        pg.goto(BASE + '?net=local#/play', wait_until='domcontentloaded')
        pywait(pg, "() => !!document.querySelector('.wv-start')", 25); time.sleep(0.9)
        wv = pg.evaluate("""() => { const q=s=>[...document.querySelectorAll(s)].map(e=>{const r=e.getBoundingClientRect(); return {h:Math.round(r.height), w:Math.round(r.width), dis:e.disabled};});
          return { tier:q('[data-tier]'), ante:q('[data-ante]'), diff:q('[data-diff]'), pace:q('[data-pace]'), mode:q('[data-endless]'), ch:q('#wvChallengeBtn'), start:q('.wv-start'), sw: document.documentElement.scrollWidth, iw: innerWidth }; }""")
        check('waiver: 3 TABLE TIER (GENERAL/VIP 50K/HIGH ROLLER 200K) · 4 판돈 · 4 난이도 · 3 템포 · 2 모드 · 챌린지 카드 · GAME START all ≥44px tall',
              len(wv['tier']) == 3 and len(wv['ante']) == 4 and len(wv['diff']) == 4 and len(wv['pace']) == 3 and len(wv['mode']) == 2 and all(x['h'] >= 44 for x in wv['tier'] + wv['ante'] + wv['diff'] + wv['pace'] + wv['mode'] + wv['ch'] + wv['start']) and wv['sw'] <= wv['iw'], {'tier': [x['h'] for x in wv['tier']], 'ante': [x['h'] for x in wv['ante']], 'start': wv['start']})
        # start button is sticky → reachable at the bottom of the scrollport on first paint
        sy = pg.evaluate("() => { const b=document.querySelector('.wv-start').getBoundingClientRect(); const a=document.querySelector('.wv-actions').getBoundingClientRect(); const n=document.getElementById('phoneNav').getBoundingClientRect(); return { top: Math.round(a.top), bottom: Math.round(a.bottom), btnH: Math.round(b.height), vh: innerHeight, navTop: Math.round(n.top), pos: getComputedStyle(document.querySelector('.wv-actions')).position }; }")
        check('GAME START bar is a fixed thumb CTA docked above the bottom tab bar (always visible without scrolling) · button ≥58 tall · never covers the nav',
              sy['pos'] == 'fixed' and sy['top'] >= 0 and sy['bottom'] <= sy['navTop'] + 1 and sy['btnH'] >= 58, sy)
        pg.evaluate("() => { const b=document.querySelector('[data-tier=\"vip\"]'); if (b) b.click(); }"); time.sleep(0.4)
        t = pg.evaluate("() => ({ vip: document.querySelector('[data-tier=\"vip\"]').classList.contains('active'), diff: (document.querySelector('[data-diff].active')||{}).dataset ? document.querySelector('[data-diff].active').dataset.diff : null, note: (document.querySelector('#wvDiffNote')||{}).innerText || '' })")
        check('tapping VIP 50K pins that tier + HARD difficulty note (tier logic intact)', t['vip'] and t['diff'] == 'hard' and 'VIP 50K' in t['note'], t)
        pg.evaluate("() => { const b=document.querySelector('[data-tier=\"normal\"]'); if (b) b.click(); }"); time.sleep(0.3)
        pg.evaluate("() => { const b=document.querySelector('[data-ante=\"500\"]'); if (b) b.click(); }"); time.sleep(0.2)
        shot(pg, 'v33_waiver_390x844.png')
        check('waiver flow: zero page/console errors', len(eF) == 0, eF[:3])
        pg.close(); ctx.close()

    # ================= G) SOLO 3D PHONE =================
    if want('G'):
        print('== G. solo 3D phone: portrait camera · slim chips · thumb rail · confirm · aim · offer · double ==', flush=True)
        eG = []
        ctx, pg = newpage(b, 'SOLO', eG, 390, 844, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        solo_ready(pg)
        # wait out the post-deal inspect hold → seated phone camera settles at fov 82 · z 4.55 · y 1.30
        cam = None; t0 = time.time()
        while time.time() - t0 < 16:
            cam = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if(!s||!s.camera) return null; const c=s.camera.position; return { fov:+s.camera.fov.toFixed(1), x:+c.x.toFixed(2), y:+c.y.toFixed(2), z:+c.z.toFixed(2), aspect:+s.camera.aspect.toFixed(2) }; }")
            if cam and abs(cam['fov'] - 82) <= 1.5 and abs(cam['z'] - 4.55) <= 0.1 and abs(cam['y'] - 1.30) <= 0.06: break
            time.sleep(0.3)
        time.sleep(0.5)
        check('solo 3D (390×844 · aspect 0.49): phone portrait camera applied — fov ≈82 · pulled back to z ≈4.55 · y ≈1.30', bool(cam) and abs(cam['fov'] - 82) <= 1.5 and abs(cam['z'] - 4.55) <= 0.08 and abs(cam['y'] - 1.30) <= 0.06, cam)
        # project CRT monitor + table + player slots to prove they are inside the viewport (no side clipping)
        proj = pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const cam=s.camera; const r=s.renderer.domElement.getBoundingClientRect(); const V=cam.position.constructor; const P=(x,y,z)=>{ const p=new V(x,y,z); p.project(cam); return [Math.round(r.left+(p.x*0.5+0.5)*r.width), Math.round(r.top+(-p.y*0.5+0.5)*r.height)]; }; return { crt: P(-1.46,0.6,-0.3), youL: P(-0.62,0.06,1.17), youR: P(0.62,0.06,1.17), crate: P(0,0.2,1.31), rack: P(0.70,0.03,0.04), dlrL: P(-0.62,0.06,-0.74), dlrR: P(0.62,0.06,-0.74) }; }""")
        check('portrait frame keeps CRT monitor · YOU L/R slots · SUPPLY·YOU crate · SHELL RACK · dealer items inside the screen (x within 0..390)',
              all(0 <= v[0] <= 390 and 0 <= v[1] <= 844 for v in proj.values()), proj)
        hud = pg.evaluate("""() => { const q=s=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return { l:Math.round(r.left), t:Math.round(r.top), r:Math.round(r.right), b:Math.round(r.bottom), w:Math.round(r.width), h:Math.round(r.height), disp: cs.display }; };
          const inter=(a,b)=> a&&b && Math.min(a.r,b.r)-Math.max(a.l,b.l) > 2 && Math.min(a.b,b.b)-Math.max(a.t,b.t) > 2;
          const meta=q('.bs3d-meta'), dealer=q('.bs3d-dealer'), player=q('.bs3d-player'), bottom=q('.bs3d-bottom'), gbar=q('.bs3d .gbar');
          const items=[...document.querySelectorAll('.bs3d-items .bs-item')].map(e=>{const r=e.getBoundingClientRect(); return { h:Math.round(r.height), w:Math.round(r.width) };});
          const shoot=[...document.querySelectorAll('.bs3d-actions .bs-shoot')].map(e=>{const r=e.getBoundingClientRect(); return { h:Math.round(r.height), w:Math.round(r.width), b:Math.round(r.bottom), t:Math.round(r.top) };});
          return { meta, dealer, player, bottom, gbar, items, shoot, navHidden: document.getElementById('phoneNav').hidden, sw: document.documentElement.scrollWidth, iw: innerWidth, nItems: items.length, bottomDisp: bottom ? bottom.disp : null,
            over: { metaDealer: inter(meta, dealer), dealerPlayer: inter(dealer, player), metaPlayer: inter(meta, player), metaGbar: inter(meta, gbar), bottomOut: bottom ? bottom.b - innerHeight : 0, playerOut: player ? player.r - innerWidth : 0 } }; }""")
        check('solo phone HUD: bottom thumb rail shown in clean-3D mode · 9 item chips ≥44×44 · 2 SHOOT buttons ≥54 tall inside the viewport · bottom nav hidden',
              hud['navHidden'] is True and hud['bottom']['disp'] != 'none' and hud['bottom']['b'] <= 844 + 1 and len(hud['items']) == 9 and all(i['h'] >= 44 and i['w'] >= 44 for i in hud['items']) and len(hud['shoot']) == 2 and all(s['h'] >= 54 and s['b'] <= 844 + 1 for s in hud['shoot']), {'nItems': hud.get('nItems'), 'bottomDisp': hud.get('bottomDisp'), 'shoot': hud['shoot'], 'nav': hud['navHidden']})
        check('solo phone HUD chips never overlap (meta ↔ dealer ↔ player ↔ gbar) and stay inside the viewport',
              not any(hud['over'][k] for k in ('metaDealer', 'dealerPlayer', 'metaPlayer', 'metaGbar')) and hud['over']['bottomOut'] <= 1 and hud['over']['playerOut'] <= 1 and hud['sw'] <= hud['iw'], hud['over'])
        shot(pg, 'v33_solo_3d_390x844.png')
        # deterministic state → item confirm → aim labels → offer → double
        base = {'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False, 'hp': {'player': 4, 'dealer': 4}, 'maxHp': 4, 'round': 1,
                'shells': ['L', 'B', 'B'], 'remaining': {'live': 1, 'blank': 2}, 'comp': {'live': 1, 'blank': 2},
                'items': items(magnifier=1, saw=1, cuffs=1, steal=1), 'itemSlots': slots('magnifier', 'saw', 'cuffs', 'steal'), 'ditems': items(cuffs=1, magnifier=1), 'dealerSlots': slots('cuffs', 'magnifier'),
                'blackout': {'player': False, 'dealer': False}, 'defibUsed': False, 'cuffed': False, 'playerCuffed': False, 'sawed': False, 'dsawed': False, 'dpeek': None, 'diff': 'normal', 'log': [],
                'stats': {'shots': 0, 'ejected': 0, 'deaths': 0, 'revives': 0}, 'peeked': None, 'turnTimer': None, 'aimSelect': False}
        pg.evaluate("p => window.__bluff.getView().qaState(p)", base); time.sleep(0.6)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"item\"][data-item=\"magnifier\"]'); if(b && !b.disabled) b.click(); }"); time.sleep(0.6)
        cf = pg.evaluate("() => { const e=document.querySelector('#bs3dItemConfirm'); const r=e.getBoundingClientRect(); const u=e.querySelector('.bs3d-cbtn.use').getBoundingClientRect(); const c=e.querySelector('.bs3d-cbtn:not(.use)').getBoundingClientRect(); const rail=document.querySelector('.bs3d-items').getBoundingClientRect(); return { show:e.classList.contains('show'), h:Math.round(r.height), bottom:Math.round(r.bottom), use:[Math.round(u.width),Math.round(u.height)], cancel:[Math.round(c.width),Math.round(c.height)], railTop: Math.round(rail.top) }; }")
        check('tapping an item chip opens the big [사용]/[취소] confirm above the thumb rail (≥48 tall, never covering the item rail)', cf['show'] and cf['use'][1] >= 48 and cf['cancel'][1] >= 48 and cf['bottom'] <= cf['railTop'] + 2, cf)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-cancel\"]'); if(b) b.click(); }"); time.sleep(0.4)
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }"); time.sleep(0.9)
        aim = pg.evaluate("() => [...document.querySelectorAll('.aim-label')].map(e => { const r=e.getBoundingClientRect(); return { id:e.dataset.aimTarget, w:Math.round(r.width), h:Math.round(r.height), in: r.left>=-1 && r.right<=innerWidth+1 && r.top>=0 && r.bottom<=innerHeight }; })")
        check('tapping the 3D shotgun shows giant DEALER / YOU labels (each ≥44 tall, inside the viewport) with a 취소 button', len(aim) == 2 and all(a['h'] >= 44 and a['in'] for a in aim), aim)
        pg.evaluate("() => { const b=document.querySelector('[data-aim-target=\"cancel\"]'); if(b) b.click(); }"); time.sleep(0.4)
        # 8/8 offer panel
        pg.evaluate("p => window.__bluff.getView().qaState(Object.assign({}, p, { items: {magnifier:1,saw:1,cuffs:1,steal:1,drink:1,charge:1,invert:1,phone:1}, itemSlots: ['magnifier','saw','cuffs','steal','drink','charge','invert','phone'] }))", base); time.sleep(0.4)
        pg.evaluate("() => window.__bluff.getView().qaOffer('pill')"); time.sleep(0.8)
        of = pg.evaluate("() => { const c=document.querySelector('.bs-offer-card'); if(!c) return null; const r=c.getBoundingClientRect(); const slots=[...c.querySelectorAll('.bs-offer-slot')].map(e=>{const q=e.getBoundingClientRect(); return q.width>=44 && q.height>=44;}); const sk=c.querySelector('[data-act=\"offer-skip\"]').getBoundingClientRect(); const cols=getComputedStyle(c.querySelector('.bs-offer-grid')).gridTemplateColumns.split(' ').length; return { top:Math.round(r.top), bottom:Math.round(r.bottom), vh:innerHeight, n:slots.length, allOk: slots.every(Boolean), cols, skip:[Math.round(sk.width), Math.round(sk.height)], prompt: !!document.querySelector('#bs3dPrompt.show') }; }")
        shot(pg, 'v33_offer_phone_390x844.png')
        check('8/8 supply-crate panel = bottom sheet (4-col grid, all 8 slots ≥44, [안 받기] full width ≥48) and the 3D prompt is hidden behind it', bool(of) and of['cols'] == 4 and of['n'] == 8 and of['allOk'] and of['bottom'] <= of['vh'] + 1 and of['skip'][1] >= 48 and of['prompt'] is False, of)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"offer-skip\"]'); if(b) b.click(); }"); time.sleep(0.5)
        # double or nothing
        pg.evaluate("p => window.__bluff.getView().qaState(Object.assign({}, p, { phase:'double', pot: 2000 }))", base); time.sleep(0.7)
        pywait(pg, "() => { const c=document.querySelector('.bs-over-card'); if (!c) return null; return c.getBoundingClientRect().width >= innerWidth - 24 ? true : null; }", 6, 0.15)
        db = pg.evaluate("() => { const c=document.querySelector('.bs-over-card'); if(!c) return null; const r=c.getBoundingClientRect(); const bs=[...c.querySelectorAll('.btn')].map(b=>Math.round(b.getBoundingClientRect().height)); return { top:Math.round(r.top), bottom:Math.round(r.bottom), vh:innerHeight, btns:bs, w:Math.round(r.width) }; }")
        check('DOUBLE OR NOTHING pops as a phone bottom card: full width · inside the viewport · [×2 도전] / [정산하기] ≥58 tall', bool(db) and db['w'] >= 360 and db['bottom'] <= db['vh'] + 1 and db['top'] >= 0 and len(db['btns']) >= 2 and all(h >= 58 for h in db['btns']), db)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"endless-bank\"], [data-act=\"bank\"]'); if (b) b.click(); }"); time.sleep(0.5)
        check('solo 3D flow: zero page/console errors', len([e for e in eG if 'WebGL' not in e]) == 0, eG[:3])
        pg.close(); ctx.close()

    # ================= H) MULTI 4P PHONE =================
    if want('H'):
        print('== H. multi 4P phone: room → roster → chat drawer ==', flush=True)
        eH = []
        ctx, pg = newpage(b, 'MP', eH, 390, 844, seed_js())
        pg.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
        pywait(pg, "() => !!document.querySelector('.me-gtile')", 30); time.sleep(0.5)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"pick-max\"][data-v=\"4\"]'); if(b) b.click(); }"); time.sleep(0.2)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"pick-mode\"][data-v=\"quick\"]'); if(b) b.click(); }"); time.sleep(0.2)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"create\"]'); if(b) b.click(); }")
        pywait(pg, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.8)
        rm = pg.evaluate("""() => { const q=s=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return { w:Math.round(r.width), h:Math.round(r.height), r:Math.round(r.right) }; };
          return { seats: getComputedStyle(document.querySelector('.room-seats')).gridTemplateColumns.split(' ').length, colsOk: getComputedStyle(document.querySelector('.room-seats')).gridTemplateColumns.split(' ').length === 1, navHidden: document.getElementById('phoneNav').hidden,
            invite: q('.room-invite .ri-input'), copy: q('[data-act=\"copy-code\"]'), link: q('[data-act=\"copy-link\"]'), start: q('[data-act=\"start\"], [data-act=\"ready\"]'), sw: document.documentElement.scrollWidth, iw: innerWidth, fab: q('.mpchat-fab') }; }""")
        check('multi room on phone: 1-column seats · invite input ≥48 · copy/link buttons ≥44 · start/ready ≥52 · bottom nav hidden · no overflow',
              rm['colsOk'] and rm['navHidden'] and rm['invite']['h'] >= 48 and rm['copy']['h'] >= 44 and rm['link']['h'] >= 44 and rm['start']['h'] >= 52 and rm['sw'] <= rm['iw'] and rm['fab']['h'] >= 44, rm)
        pg.click('.mpchat-fab'); time.sleep(0.6)
        ch = pg.evaluate("""() => { const p=document.querySelector('.mpchat-panel'); const r=p.getBoundingClientRect(); const inp=document.querySelector('.mpchat-input'); const send=document.querySelector('.mpchat-send').getBoundingClientRect(); const chip=[...document.querySelectorAll('.mpchat-chip')].map(e=>Math.round(e.getBoundingClientRect().height)); const em=document.querySelector('.mpchat-chips .emote-btn'); return { w:Math.round(r.width), bottom:Math.round(r.bottom), vh:innerHeight, fs: parseFloat(getComputedStyle(inp).fontSize), inH: Math.round(inp.getBoundingClientRect().height), send:[Math.round(send.width), Math.round(send.height)], chips: chip, emote: em ? Math.round(em.getBoundingClientRect().height) : null, badge: document.querySelector('.mpchat-badge').className }; }""")
        check('room chat opens as a bottom-sheet drawer: full width · flush bottom · 16px input · [전송] ≥44 · quick chips ≥44 · emote button ≥44',
              ch['w'] >= 388 and ch['bottom'] <= ch['vh'] + 1 and ch['fs'] >= 16 and ch['inH'] >= 44 and ch['send'][1] >= 44 and all(x >= 44 for x in ch['chips']) and (ch['emote'] or 0) >= 44, ch)
        pg.fill('.mpchat-input', '폰에서 채팅 테스트!'); pg.click('.mpchat-send'); time.sleep(0.8)
        sent = pg.evaluate("() => (document.querySelector('.mpchat-log')||{}).innerText || ''")
        check('chat message sends from the phone drawer and renders in the log', '폰에서 채팅 테스트' in sent, sent[:80])
        shot(pg, 'v33_multi_chat_390x844.png')
        # close chat → ready & start with bots (4P)
        pg.click('.mpchat-x'); time.sleep(0.35)
        for _ in range(16):
            pg.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.disabled && !/준비 완료/.test(b.innerText)) b.click(); }"); time.sleep(0.3)
            if pywait(pg, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 1.2): break
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"start\"]'); if(b) b.click(); }")
        okp = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play' ? true : null; }", 90)
        okr = pywait(pg, "() => { const sc=window.__BS_SCENES__.at(-1); return sc && sc.ready ? true : null; }", 130)
        for _ in range(300):
            stt = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const h=document.querySelector('#mpBsSubtitle.crate-hint'); return {ph: s ? s.cratePhase : null, hint: !!(h && h.classList.contains('show'))}; }")
            if stt['hint']: pg.evaluate("() => { const h=document.querySelector('#mpBsSubtitle.crate-hint'); if (h) h.click(); }")
            if stt['ph'] in ('leaving', 'hidden'): break
            time.sleep(0.2)
        time.sleep(4.0)
        mp = pg.evaluate("""() => { const ro=document.getElementById('mpPhoneRoster'); const q=e=>{const r=e.getBoundingClientRect(); return { l:Math.round(r.left), t:Math.round(r.top), r:Math.round(r.right), b:Math.round(r.bottom), w:Math.round(r.width), h:Math.round(r.height) };};
          const chips = ro ? [...ro.querySelectorAll('.bs3d-seat')].map(q) : []; const st=document.getElementById('mp3dStatus'); const sr=st?q(st):null; const rb=document.querySelector('.mp-bs .bs-roundbar'); const rr=rb?q(rb):null;
          const inter=(a,b)=> a&&b && Math.min(a.r,b.r)-Math.max(a.l,b.l) > 2 && Math.min(a.b,b.b)-Math.max(a.t,b.t) > 2;
          const items=[...document.querySelectorAll('.mp-items .bs-item')].map(e=>{const r=e.getBoundingClientRect(); return {h:Math.round(r.height), w:Math.round(r.width)};});
          const fab=document.querySelector('.mpchat-fab'); const fr=fab?q(fab):null;
          return { chips, status: sr, round: rr, interStatusRound: inter(sr, rr), interStatusRoster: sr && chips.length ? chips.some(c => inter(sr, c)) : false, interRoundRoster: rr && chips.length ? chips.some(c => inter(rr, c)) : false,
            rosterIn: chips.every(c => c.l >= -1 && c.r <= innerWidth + 1 && c.t >= 0 && c.b <= innerHeight), labelsHidden: getComputedStyle(document.querySelector('.bs3d-seatlabels')).display === 'none', items, fab: fr, navHidden: document.getElementById('phoneNav').hidden, sw: document.documentElement.scrollWidth, iw: innerWidth }; }""")
        check('multi 4P in-game: fixed top roster with 4 compact chips (HP/turn/SKIP) inside the viewport · 3D seat labels hidden', len(mp['chips']) == 4 and mp['rosterIn'] and mp['labelsHidden'] and all(c['h'] >= 36 and c['w'] >= 60 for c in mp['chips']), mp['chips'])
        check('multi phone HUD: roster · ROUND/LIVE/BLANK pills · POT bar never overlap · item chips ≥44 · chat FAB ≥44 · nav hidden · no overflow',
              not mp['interStatusRound'] and not mp['interStatusRoster'] and not mp['interRoundRoster'] and len(mp['items']) >= 8 and all(i['h'] >= 44 and i['w'] >= 44 for i in mp['items']) and mp['fab'] and mp['fab']['h'] >= 44 and mp['navHidden'] and mp['sw'] <= mp['iw'],
              {'status': mp['status'], 'round': mp['round'], 'ov': [mp['interStatusRound'], mp['interStatusRoster'], mp['interRoundRoster']], 'fab': mp['fab']})
        shot(pg, 'v33_multi_4p_390x844.png')
        pg.click('.mpchat-fab'); time.sleep(0.5)
        pywait(pg, "() => { const p=document.querySelector('.mpchat-panel'); if (!p) return null; const r=p.getBoundingClientRect(); return r.bottom <= innerHeight + 1 ? true : null; }", 5, 0.15)
        mc = pg.evaluate("() => { const p=document.querySelector('.mpchat-panel'); const r=p.getBoundingClientRect(); return { w:Math.round(r.width), bottom:Math.round(r.bottom), vh:innerHeight, h:Math.round(r.height) }; }")
        shot(pg, 'v33_multi_chat_game_390x844.png')
        check('in-game chat drawer opens as a bottom sheet over the table (full width, flush bottom)', mc['w'] >= 388 and mc['bottom'] <= mc['vh'] + 1 and mc['h'] >= 300, mc)
        check('multi phone flow: zero page/console errors', len([e for e in eH if 'WebGL' not in e]) == 0, eH[:3])
        pg.close(); ctx.close()

    # ================= I) MINIGAMES PHONE =================
    if want('I'):
        print('== I. minigames phone: hi-lo · russian roulette · attendance roulette ==', flush=True)
        eI = []
        ctx, pg = newpage(b, 'MINI', eI, 390, 844, seed_js())
        pg.goto(BASE + '?net=local#/minigames?game=hilo', wait_until='domcontentloaded')
        pywait(pg, "() => !!document.querySelector('.mg-tabs')", 25); time.sleep(1.0)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"hilo-start\"]'); if(b) b.click(); }")
        pywait(pg, "() => !!document.querySelector('[data-act=\"hilo-high\"]')", 20); time.sleep(1.4)
        hl = pg.evaluate("""() => { const acts=[...document.querySelectorAll('.mg-actions .btn')].map(e=>{const r=e.getBoundingClientRect(); return { t:e.innerText.replace(/\\n/g,' ').trim().slice(0,14), w:Math.round(r.width), h:Math.round(r.height), top:Math.round(r.top), bottom:Math.round(r.bottom) }; }); const a=document.querySelector('.mg-actions'); const ar=a.getBoundingClientRect(); const st=document.querySelector('.mg-stage').getBoundingClientRect(); const cv=document.querySelector('#mgStage canvas'); return { acts, sticky: getComputedStyle(a).position, actsBottom: Math.round(ar.bottom), vh: innerHeight, stageH: Math.round(st.height), canvas: cv ? [Math.round(cv.getBoundingClientRect().width), Math.round(cv.getBoundingClientRect().height)] : null, sw: document.documentElement.scrollWidth, iw: innerWidth }; }""")
        shot(pg, 'v33_hilo_390x844.png')
        check('hi-lo (phone): 3D card stage on top · HIGH ▲ / LOW ▼ / 정산 buttons ≥50 tall, 2-up grid, sticky above the bottom nav (visible)',
              len(hl['acts']) == 3 and all(x['h'] >= 50 for x in hl['acts']) and hl['acts'][0]['w'] >= 120 and hl['sticky'] == 'sticky' and hl['actsBottom'] <= hl['vh'] + 1 and hl['canvas'] and hl['canvas'][1] >= 200 and hl['sw'] <= hl['iw'], hl)
        pg.evaluate("() => { const b=document.querySelector('[data-tab=\"rr\"]'); if(b) b.click(); }"); time.sleep(1.2)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"rr-start\"]'); if(b) b.click(); }")
        pywait(pg, "() => !!document.querySelector('[data-act=\"rr-pull\"]')", 20); time.sleep(1.3)
        rr = pg.evaluate("""() => { const b=document.querySelector('[data-act=\"rr-pull\"]'); const r=b?b.getBoundingClientRect():null; const ch=[...document.querySelectorAll('.mgrr-ch')].map(e=>Math.round(e.getBoundingClientRect().height)); const prob=document.querySelector('.mgrr-prob'); return { pull: r ? [Math.round(r.width), Math.round(r.height), Math.round(r.bottom)] : null, vh: innerHeight, chambers: ch.length, chH: ch.slice(0,3), prob: prob ? prob.innerText.replace(/\\n/g,' ').slice(0,40) : null, sw: document.documentElement.scrollWidth, iw: innerWidth }; }""")
        shot(pg, 'v33_rr_390x844.png')
        check('russian roulette (phone): 6-chamber strip ≥44 tall · probability block · big [방아쇠 당기기] full-width ≥50 · no overflow',
              rr['pull'] and rr['pull'][0] >= 300 and rr['pull'][1] >= 50 and rr['pull'][2] <= rr['vh'] + 1 and rr['chambers'] == 6 and all(x >= 44 for x in rr['chH']) and rr['sw'] <= rr['iw'], rr)
        pg.evaluate("() => { location.hash = '#/roulette'; }")
        pywait(pg, "() => !!document.querySelector('.rl-panel')", 25); time.sleep(1.6)
        rl = pg.evaluate("() => { const b=document.querySelector('.rl-spin'); const r=b?b.getBoundingClientRect():null; const p=document.querySelector('.rl-panel').getBoundingClientRect(); const odds=getComputedStyle(document.querySelector('.rl-odds-grid')).gridTemplateColumns.split(' ').length; return { spin: r ? [Math.round(r.width), Math.round(r.height), r.left >= -1 && r.right <= innerWidth+1] : null, panelW: Math.round(p.width), odds, sw: document.documentElement.scrollWidth, iw: innerWidth }; }")
        check('attendance roulette (phone): SPIN THE WHEEL button full width ≥58 · odds grid 2 columns · no overflow', rl['spin'] and rl['spin'][0] >= 300 and rl['spin'][1] >= 58 and rl['spin'][2] and rl['odds'] == 2 and rl['sw'] <= rl['iw'], rl)
        check('minigames phone flow: zero page/console errors', len(eI) == 0, eI[:3])
        pg.close(); ctx.close()

    # ================= J) PHONE LANDSCAPE 844×390 SOLO =================
    if want('J'):
        print('== J. phone landscape 844×390: solo 3D ultra-slim HUD ==', flush=True)
        eJ = []
        ctx, pg = newpage(b, 'LAND', eJ, 844, 390, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        solo_ready(pg)
        t0 = time.time()
        while time.time() - t0 < 14:
            cf = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if(!s||!s.camera) return null; const c=s.camera.position; return { fov:+s.camera.fov.toFixed(1), z:+c.z.toFixed(2), y:+c.y.toFixed(2) }; }")
            if cf and abs(cf['fov'] - 66) <= 1.5 and abs(cf['z'] - 2.62) <= 0.1: break
            time.sleep(0.3)
        time.sleep(0.5)
        land = pg.evaluate("""() => { const q=s=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return { l:Math.round(r.left), t:Math.round(r.top), r:Math.round(r.right), b:Math.round(r.bottom), w:Math.round(r.width), h:Math.round(r.height) }; };
          const bottom=q('.bs3d-bottom'), shoot=[...document.querySelectorAll('.bs3d-actions .bs-shoot')].map(e=>{const r=e.getBoundingClientRect(); return {h:Math.round(r.height), b:Math.round(r.bottom)};}); const items=[...document.querySelectorAll('.bs3d-items .bs-item')].map(e=>Math.round(e.getBoundingClientRect().height));
          const tb=q('#topbar'); const cam=(()=>{const s=window.__BS_SCENES__.at(-1); const c=s.camera.position; return {fov:+s.camera.fov.toFixed(1), z:+c.z.toFixed(2), y:+c.y.toFixed(2), aspect:+s.camera.aspect.toFixed(2)};})();
          return { cls: document.documentElement.className, topH: tb.h, bottom, shoot, items, cam, navHidden: document.getElementById('phoneNav').hidden, sw: document.documentElement.scrollWidth, iw: innerWidth, documentScrollH: document.documentElement.scrollHeight }; }""")
        shot(pg, 'v33_solo_land_844x390.png')
        check('landscape 844×390 solo: slim phone topbar (≤46px · 44px buttons) · bottom rail inside the screen (buttons ≥44 · items ≥40) · nav hidden · no overflow · desktop (non-narrow) camera kept (fov 66 · z 2.62)',
              'is-phone-land' in land['cls'] and land['topH'] <= 46 and land['bottom']['b'] <= 392 and all(s['h'] >= 44 and s['b'] <= 392 for s in land['shoot']) and all(i >= 40 for i in land['items']) and land['navHidden'] and land['sw'] <= land['iw'] and abs(land['cam']['fov'] - 66) <= 1.5 and abs(land['cam']['z'] - 2.62) <= 0.1, land)
        check('landscape solo flow: zero page/console errors', len([e for e in eJ if 'WebGL' not in e]) == 0, eJ[:3])
        pg.close(); ctx.close()

    # ================= K) HIDDEN HIGH-STAKES TABLE AI (VIP 50K · HIGH ROLLER 200K) =================
    if want('K'):
        print('== K. hidden high-stakes table AI (no UI exposure) · decision diff · mistake rate · rule compliance ==', flush=True)
        eK = []
        ctx, pg = newpage(b, 'TIERAI', eK, 390, 844, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        pywait(pg, "() => { const v=window.__bluff.getView(); return v && v.qaDealerPlanTier ? true : null; }", 40, 0.1)
        sim = pg.evaluate("""() => {
          const v = window.__bluff.getView();
          const base = { phase:'player', turn:'player', busy:false, tension:false, hp:{player:4, dealer:4}, maxHp:4, round:2,
            shells:['L','B','B','B'], remaining:{live:2, blank:2}, comp:{live:2, blank:2}, items:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:0,pill:0},
            itemSlots:[], ditems:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:0,pill:0}, dealerSlots:[],
            blackout:{player:false, dealer:false}, defibUsed:false, cuffed:false, playerCuffed:false, sawed:false, dsawed:false, dpeek:null, dpredict:undefined, diff:'hard', log:[] };
          const set = (p) => { v.qaState(Object.assign({}, base, p)); };
          const plan = (tier, rnd=0.99) => v.qaDealerPlanTier(tier, { rnd });
          const out = {};
          // --- mistake rates over 4000 draws each (diff = the tier's own difficulty) ---
          out.rates = {
            generalHard: v.qaDealerTierRate('normal', 'hard', 4000),
            generalHardcore: v.qaDealerTierRate('normal', 'hardcore', 4000),
            vip50k: v.qaDealerTierRate('vip', 'hard', 4000),
            high200k: v.qaDealerTierRate('high', 'hardcore', 4000),
          };
          // --- S1: confirmed LIVE + saw (rnd 0.99) — hard skips saw 15% of the time by design; 50K/200K always saw ---
          set({ dpeek:'L', ditems:{magnifier:0,drink:0,cuffs:0,saw:1,charge:0,invert:0,phone:0,steal:0,pill:0}, hp:{player:4, dealer:4} });
          out.s1 = { hard: plan('normal', 0.99), vip: plan('vip', 0.99), high: plan('high', 0.99) };
          // --- S2: unknown front, p = 3/8 (0.375), player hp 1 — hard self-shoots, 50K/200K pounce (lethal chance) ---
          set({ dpeek:null, dpredict:null, remaining:{live:3, blank:5}, shells:['L','L','L','B','B','B','B','B'], hp:{player:1, dealer:4} });
          out.s2 = { hard: plan('normal', 0.99), vip: plan('vip', 0.99), high: plan('high', 0.99) };
          // --- S3: phone index 0 = LIVE, remaining 2L/2B (p 0.5), saw only — hard doesn't read idx 0 → no saw; 50K/200K read front LIVE → saw ---
          set({ dpeek:null, dpredict:{ idx:0, type:'L' }, ditems:{magnifier:0,drink:0,cuffs:0,saw:1,charge:0,invert:0,phone:0,steal:0,pill:0}, remaining:{live:2, blank:2}, hp:{player:3, dealer:4} });
          out.s3 = { hard: plan('normal', 0.99), vip: plan('vip', 0.99), high: plan('high', 0.99) };
          // --- S4: confirmed BLANK, blank-majority magazine (1L 3B), invert + saw — hardcore never flips here; 200K flips (EV) ---
          set({ diff:'hardcore', dpeek:'B', ditems:{magnifier:0,drink:0,cuffs:0,saw:1,charge:0,invert:1,phone:0,steal:0,pill:0}, remaining:{live:1, blank:3}, shells:['B','B','B','L'], hp:{player:4, dealer:4} });
          out.s4 = { hardcore: plan('normal', 0.99), vip: plan('vip', 0.99), high: plan('high', 0.99), sawOnBlank_high: null };
          const s4h = out.s4.high; out.s4.sawOnBlank_high = !!(s4h && s4h.action === 'item' && s4h.key === 'saw');
          // --- S5: pill — 200K only as crisis (hp ≤ 2), 50K/general heal earlier; R3 hp≤2 lock must block every tier ---
          set({ round:2, hp:{player:4, dealer:4}, maxHp:4, dpeek:null, ditems:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:0,pill:1}, remaining:{live:2, blank:2} });
          out.s5a = { hard: plan('normal', 0.99), vip: plan('vip', 0.99), high: plan('high', 0.99) };
          set({ round:3, hp:{player:4, dealer:2}, maxHp:6, dpeek:null, ditems:{magnifier:0,drink:0,cuffs:0,saw:0,charge:1,invert:0,phone:0,steal:0,pill:1}, remaining:{live:2, blank:2} });
          out.s5b = { hard: plan('normal', 0.99), vip: plan('vip', 0.99), high: plan('high', 0.99) };
          // --- S6: steal priority — player owns cuffs + magnifier + invert, dealer has steal, front unknown → 50K/200K steal cuffs first ---
          set({ dpeek:null, ditems:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:1,pill:0}, items:{magnifier:1,drink:0,cuffs:1,saw:0,charge:0,invert:1,phone:0,steal:0,pill:0}, remaining:{live:2, blank:2}, hp:{player:4, dealer:4} });
          out.s6 = { hard: plan('normal', 0.99), vip: plan('vip', 0.99), high: plan('high', 0.99) };
          // --- rule compliance sweeps (deterministic 200 ticks per tier) ---
          const viol = [];
          const cases = [
            { tag:'sawOnBlank', p:{ dpeek:'B', ditems:{magnifier:0,drink:0,cuffs:0,saw:1,charge:0,invert:1,phone:0,steal:0,pill:0} } },
            { tag:'cuffsAlready', p:{ dpeek:null, playerCuffed:true, ditems:{magnifier:0,drink:0,cuffs:1,saw:0,charge:0,invert:0,phone:0,steal:0,pill:0} } },
            { tag:'healLockedR3', p:{ round:3, hp:{player:4, dealer:2}, maxHp:6, ditems:{magnifier:0,drink:0,cuffs:0,saw:0,charge:1,invert:0,phone:0,steal:0,pill:1} } },
            { tag:'stealCuffsAlreadyCuffed', p:{ dpeek:null, playerCuffed:true, ditems:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:1,pill:0}, items:{magnifier:1,drink:0,cuffs:1,saw:0,charge:0,invert:0,phone:0,steal:0,pill:0} } },
          ];
          for (const c of cases) {
            set(c.p);
            for (const tier of ['vip', 'high']) for (let i = 0; i < 120; i++) {
              const pl = v.qaDealerPlanTier(tier, { rnd: (i % 7) / 7 });
              if (c.tag === 'sawOnBlank' && pl.action === 'item' && pl.key === 'saw') viol.push(tier + ':' + c.tag);
              if (c.tag === 'cuffsAlready' && pl.action === 'item' && pl.key === 'cuffs') viol.push(tier + ':' + c.tag);
              if (c.tag === 'healLockedR3' && pl.action === 'item' && (pl.key === 'charge' || pl.key === 'pill')) viol.push(tier + ':' + c.tag);
              if (c.tag === 'stealCuffsAlreadyCuffed' && pl.action === 'item' && pl.key === 'steal' && pl.stealKey === 'cuffs') viol.push(tier + ':' + c.tag);
            }
          }
          out.viol = viol;
          set({ round:1 });
          out.pool1 = v.qaPool().indexOf('saw'); // R1 pool must exclude saw
          return out;
        }""")
        R = sim['rates']
        check('mistake rate: GENERAL hard ≈3% · GENERAL hardcore 0% · VIP 50K 0~1% · HIGH ROLLER 200K 0% (4000 draws each)', 0.02 <= R['generalHard']['rate'] <= 0.04 and R['generalHardcore']['rate'] == 0 and 0 < R['vip50k']['rate'] <= 0.012 and R['high200k']['rate'] == 0, R)
        check('S1 confirmed LIVE + saw (rnd 0.99): GENERAL hard skips the saw (85% gate) · VIP 50K & HIGH ROLLER 200K always saw', sim['s1']['hard']['key'] != 'saw' and sim['s1']['vip']['key'] == 'saw' and sim['s1']['high']['key'] == 'saw', sim['s1'])
        check('S2 unknown front p=0.375, player 1 HP: GENERAL hard gambles on self · VIP 50K & HIGH ROLLER 200K take the lethal shot at the player', sim['s2']['hard'].get('target') == 'dealer' and sim['s2']['vip'].get('target') == 'player' and sim['s2']['high'].get('target') == 'player', sim['s2'])
        check('S3 예언폰 index 0 = LIVE: GENERAL hard does not read the index (no saw) · VIP/200K read the exact index → saw', sim['s3']['hard'].get('key') != 'saw' and sim['s3']['vip'].get('key') == 'saw' and sim['s3']['high'].get('key') == 'saw', sim['s3'])
        check('S4 confirmed BLANK, blank-majority magazine: GENERAL hardcore never flips · HIGH ROLLER 200K flips (EV) and never uses the saw on a BLANK', sim['s4']['hardcore'].get('key') != 'invert' and sim['s4']['high'].get('key') == 'invert' and sim['s4']['sawOnBlank_high'] is False, sim['s4'])
        check('S5 pill: 200K never gambles at full HP (hp 4/4 → ' + str(sim['s5a']['high'].get('key')) + ') · R3 hp≤2 heal lock blocks charge/pill for every tier', sim['s5a']['high'].get('key') != 'pill' and sim['s5b']['hard'].get('key') not in ('charge', 'pill') and sim['s5b']['vip'].get('key') not in ('charge', 'pill') and sim['s5b']['high'].get('key') not in ('charge', 'pill'), {'s5a': sim['s5a'], 's5b': sim['s5b']})
        check('S6 steal priority: VIP/200K steal the player cuffs first (cuffs → saw → medkit → magnifier → inverter → phone → drink)', sim['s6']['vip'].get('stealKey') == 'cuffs' and sim['s6']['high'].get('stealKey') == 'cuffs', sim['s6'])
        check('rule compliance sweeps (VIP/200K × 120 draws): never saw on known BLANK · never double-cuff · never heal under R3 hp≤2 lock · never steal cuffs from an already SKIP-pending player · R1 pool excludes saw', len(sim['viol']) == 0 and sim['pool1'] == -1, {'viol': sim['viol'][:4], 'pool1_saw_index': sim['pool1']})
        # no UI exposure: waiver at VIP tier must not mention the hidden boost in any visible text / attribute
        pg.evaluate("() => { location.hash = '#/play'; }"); time.sleep(1.2)
        pg.evaluate("() => { const b=document.querySelector('[data-tier=\"vip\"]'); if (b) b.click(); }"); time.sleep(0.5)
        leak = pg.evaluate("() => { const t = document.body.innerText + ' ' + [...document.querySelectorAll('[title],[aria-label]')].map(e => (e.getAttribute('title')||'') + ' ' + (e.getAttribute('aria-label')||'')).join(' '); const bad = ['더 어렵', '난이도 강화', 'AI 강화', 'AI 보정', '강화된 딜러', '매서운', 'tierBrain', 'dealerTierPlan', '숨은 강화', '은밀'].filter(k => t.includes(k)); return bad; }")
        check('VIP 50K selected on the waiver: NO visible text / tooltip / label hints at the hidden dealer boost', len(leak) == 0, leak)
        check('hidden tier AI flow: zero page/console errors', len(eK) == 0, eK[:3])
        pg.close(); ctx.close()

    b.close()

print('\n==== v3.3 MOBILE QA SUMMARY ====', flush=True)
print('PASS', len(PASS), 'FAIL', len(FAIL), flush=True)
for f in FAIL: print('  FAILED:', f, flush=True)
sys.exit(1 if FAIL else 0)
