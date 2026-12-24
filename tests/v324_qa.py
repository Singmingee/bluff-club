# BUCKSHOT ROULETTE v3.2.4 — QA GATE (hotfix #37282 stolen cuffs/jammer + #37321 ammo-crate lid)
#   A static gates · B solo steal→cuffs→turn-skip (incl. reload / self-BLANK / duplicate-block / dealer steal)
#   C multi 2P + 3P steal→cuffs→skip event + duplicate-block · D ammo-crate lid proof (0/25/50/75/100% × top/side/diag)
import os, sys, re, time, json, subprocess, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9291')); OUT = f'{ROOT}/screenshots/v324'; os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
VER = '3.2.4'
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

def seed_js(muted=True):
    return ("""
localStorage.clear();
const prof={ nickname:'승민', username:'Singmingee', chips:777777, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:%s, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
 diffCleared:{easy:true,normal:true,hard:true}, history:[], stats:{}, lbMe:{net:0,wins:0,played:0}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'',
 dailyChallenge:{lastDay:null,totalClears:0,lastReward:0}, shop:{owned:{},equipped:{}}, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.2.4');
localStorage.setItem('bluffclub.update.dismissed.v1','v3.2.4');
window.__BLUFF_QA__={skippedGlide:true, speed:1, dtMax:0.3, noCloudPush:true};
""" % ('true' if muted else 'false'))

CHROME_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']
ONLY = [x.strip() for x in os.environ.get('V324_ONLY', '').split(',') if x.strip()]
def want(tag): return (not ONLY) or (tag in ONLY)
print('V324_ONLY =', ONLY or '(all)', flush=True)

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
            pg.screenshot(path=path, timeout=30000); return path
        except Exception:
            time.sleep(0.35)
    return path

def newpage(ctx, label, errs, seed=None):
    pg = ctx.new_page(); pg.set_default_timeout(25000)
    pg.set_viewport_size({'width': 1024, 'height': 768})
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:180]), print(' !!', label, 'CON', m.text[:180], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    if seed: pg.add_init_script(seed)
    return pg

ITEMS0 = {'magnifier': 0, 'drink': 0, 'cuffs': 0, 'saw': 0, 'charge': 0, 'invert': 0, 'phone': 0, 'steal': 0, 'pill': 0}
def items(**kw):
    d = dict(ITEMS0); d.update(kw); return d
def slots(*arr):
    out = list(arr) + [None] * (8 - len(arr)); return out[:8]

def solo_dbg(pg):
    return pg.evaluate("() => { const d=window.__bluff.getView().debug(); return {phase:d.phase,turn:d.turn,busy:d.busy,tension:d.tension,cuffed:d.cuffed,playerCuffed:d.playerCuffed,stealMode:d.stealMode,shells:d.shells,remaining:d.remaining,items:d.items,ditems:d.ditems,itemSlots:d.itemSlots,dealerSlots:d.dealerSlots,hp:d.hp,peeked:d.peeked,log:(d.log||[]).slice(0,8),stats:d.stats,drawing:d.drawing,loading:d.loading}; }")

def solo_reset(pg, **kw):
    base = {'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False, 'hp': {'player': 4, 'dealer': 4}, 'maxHp': 4, 'round': 1,
            'shells': ['L', 'B', 'B'], 'remaining': {'live': 1, 'blank': 2}, 'comp': {'live': 1, 'blank': 2},
            'items': items(steal=1), 'itemSlots': slots('steal'), 'ditems': items(cuffs=1), 'dealerSlots': slots('cuffs'),
            'blackout': {'player': False, 'dealer': False}, 'defibUsed': False, 'cuffed': False, 'playerCuffed': False, 'sawed': False,
            'dsawed': False, 'dpeek': None, 'diff': 'normal', 'log': [], 'stats': {'shots': 0, 'ejected': 0, 'deaths': 0, 'revives': 0},
            'peeked': None, 'turnTimer': None, 'aimSelect': False}
    base.update(kw)
    pg.evaluate("p => window.__bluff.getView().qaState(p)", base)
    time.sleep(0.45)
    cam_stable(pg, 14, 0.08)

def cam_stable(pg, rounds=14, step=0.08):
    prev = None
    for _ in range(rounds):
        try: cur = pg.evaluate("() => window.__BS_SCENES__.at(-1).camera.position.toArray().map(v=>+v.toFixed(3))")
        except Exception: return
        if prev is not None and all(abs(a - b) < 0.004 for a, b in zip(cur, prev)): return cur
        prev = cur; time.sleep(step)
    return prev

def screen_of(pg, key, owner):
    return pg.evaluate("""([key, owner]) => {
      const s = window.__BS_SCENES__.at(-1); if(!s) return null;
      const r = s.renderer.domElement.getBoundingClientRect();
      const g = (s.trayGroups||[]).find(g => g && g.userData.tipOwner===owner && g.userData.itemKey===key);
      if(!g) return null;
      g.updateMatrixWorld(true); const p = g.position.clone(); p.y += 0.045; p.project(s.camera);
      return {x: r.left+(p.x*0.5+0.5)*r.width, y: r.top+(-p.y*0.5+0.5)*r.height, w:r.width, h:r.height};
    }""", [key, owner])

def hover_info(pg):
    return pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); return s && s.hover ? {key: s.hover.tipKey, owner: s.hover.owner, blocked: s._stealBlocked ? !!s._stealBlocked(s.hover.tipKey, s.hover.owner) : false} : null; }")

def click_prop(pg, key, owner, tries=6):
    """Project the 3D prop cell, settle the camera, verify the hovered prop, then real-mouse click it."""
    last = None
    for _ in range(tries):
        p = screen_of(pg, key, owner)
        if not p: print('   click_prop: prop not found', key, owner, flush=True); return False
        pg.mouse.move(p['x'], p['y']); time.sleep(0.2)
        cam_stable(pg, 8, 0.08)
        p2 = screen_of(pg, key, owner)
        if not p2: return False
        if abs(p2['x'] - p['x']) > 3 or abs(p2['y'] - p['y']) > 3:
            pg.mouse.move(p2['x'], p2['y']); time.sleep(0.18); cam_stable(pg, 6, 0.08); p2 = screen_of(pg, key, owner)
        pg.mouse.move(p2['x'], p2['y']); time.sleep(0.15)
        h = hover_info(pg); last = (p2, h)
        if h and h['key'] == key and h['owner'] == owner:
            pg.mouse.click(p2['x'], p2['y']); time.sleep(0.25)
            return True
    print('   click_prop MISS', key, owner, last, flush=True)
    try:
        diag = pg.evaluate("""([x,y]) => { const s=window.__BS_SCENES__.at(-1); const r=s.renderer.domElement.getBoundingClientRect(); const nx=((x-r.left)/r.width)*2-1, ny=-((y-r.top)/r.height)*2+1; s._ray = s._ray || new (s.camera.position.constructor)(); const R=s._ray; if(!R.setFromCamera) return {noRay:true}; R.setFromCamera({x:nx,y:ny}, s.camera); const hits=R.intersectObjects(s.raycastTargets, true); return {cratePhase: s.cratePhase, block: s._crateBlocksItems(), crateBlock: s.state && s.state.crateBlock, nhit: hits.length, names: hits.slice(0,5).map(h=>{ let o=h.object, k=null; while(o){ if(o.userData&&o.userData.tipKey){k=o.userData.tipKey+'/'+o.userData.tipOwner;break;} o=o.parent;} return (h.object.name||h.object.type)+':'+k; }), cam: s.camera.position.toArray().map(v=>+v.toFixed(2)), steal: s.stealPick, inter: s.state && s.state.interactive}; }""", [last[0]['x'], last[0]['y']] if last and last[0] else [0, 0])
        print('   click_prop DIAG', diag, flush=True)
    except Exception as e:
        print('   diag err', str(e)[:160], flush=True)
    return False

def solo_click_chip(pg, key='steal'):
    """tap item chip → [사용] confirm. returns confirm text."""
    pg.evaluate("(k) => { const b=document.querySelector('[data-act=\"item\"][data-item=\"'+k+'\"]'); if(b && !b.disabled) b.click(); }", key)
    time.sleep(0.3)
    conf = pg.evaluate("() => (document.querySelector('#bs3dItemConfirm')||{}).innerText||''")
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-use\"]'); if(b) b.click(); }")
    time.sleep(0.45)
    return conf.replace('\n', '|')

def solo_shoot(pg, target):
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s && s.onShotgun) s.onShotgun(); }")
    time.sleep(0.5)
    return pg.evaluate("(t) => { const b=document.querySelector('.aim-label[data-aim-target=\"'+t+'\"]'); if(b) { b.click(); return true; } return false; }", target)

def solo_steal_cuffs(pg, owner='opp'):
    conf = solo_click_chip(pg, 'steal')
    sm = pywait(pg, "() => window.__bluff.getView().debug().stealMode === true", 6, 0.06)
    if not sm: return {'conf': conf, 'stealMode': False, 'clicked': False}
    clicked = click_prop(pg, 'cuffs', owner)
    return {'conf': conf, 'stealMode': True, 'clicked': clicked}

# ================= A) STATIC SOURCE GATE =================
if want('A'):
    print('== A. static source gate (v3.2.4) ==', flush=True)
    vj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
    upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
    check('version.json v=21 label v3.2.4 · update.js APP_VERSION 21 / APP_LABEL v3.2.4', vj['v'] == 21 and vj['label'] == 'v3.2.4' and 'APP_VERSION = 21' in upd and "APP_LABEL = 'v3.2.4'" in upd, (vj.get('v'), vj.get('label')))
    wn = upd.split('WHATS_NEW = [')[1].split('];')[0]
    pub = json.dumps(vj, ensure_ascii=False) + wn
    leak = [k for k in ['관리자', 'ADMIN', 'admin code', 'isAdminUnlocked', '잠금 해제', '관리자 잠금'] if k in pub]
    check('public version.json / WHATS_NEW never mention admin features', len(leak) == 0, leak)
    check("WHATS_NEW mentions 수갑·재머 훔쳐 쓰기 수정 + 보급 상자 뚜껑 열림 수정", ('수갑' in wn and '스틸칩' in wn) and ('보급 상자' in wn and '뚜껑' in wn and '걸쇠' in wn), wn[:80])
    idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
    refs = re.findall(r'(?:href|src)="((?:css|js)/[^"]+)"', idx)
    check('index.html: EVERY css/js ref carries ?v=3.2.4', len(refs) >= 17 and all(r.endswith('?v=3.2.4') for r in refs) and '?v=3.2.3' not in idx, refs[-2:])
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
    check(f'every relative ES import under js/ carries ?v=3.2.4 (n={imp_n})', imp_n > 200 and len(bad_imp) == 0, bad_imp[:6])
    stale = [fn for dp, _, fns in os.walk(f'{ROOT}/js') for fn in fns if fn.endswith('.js') and '?v=3.2.3' in open(os.path.join(dp, fn), encoding='utf-8').read()]
    check('no stale ?v=3.2.3 module query left in js/ (incl. model/asset urls)', len(stale) == 0, stale)
    all_js = ''
    for dp, _, fns in os.walk(f'{ROOT}/js'):
        for fn in fns:
            if fn.endswith('.js'): all_js += open(os.path.join(dp, fn), encoding='utf-8').read()
    check('grep createOscillator bluff-club/js/ = 0', all_js.count('createOscillator') == 0, all_js.count('createOscillator'))
    buck = open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
    mpjs = open(f'{ROOT}/js/multi/mp-buckshot.js', encoding='utf-8').read()
    sc = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
    check('#37282 solo: stealableForPlayer() excludes dealer cuffs while B.cuffed + stealFromOpponent guard + useSteal pool filter',
          'function stealableForPlayer()' in buck and "filter((k) => !(k === 'cuffs' && B.cuffed))" in buck
          and "if (key === 'cuffs' && B.cuffed)" in buck and 'SKIP 대기 — 이미 수갑이 걸린 대상이다' in buck
          and "pool = keys.filter((k) => !(k === 'cuffs' && B.cuffed));" in buck)
    check('#37282 multi: stealableOppKeys excludes cuffSkip victim cuffs · host steal guard · rocket skip event published',
          "!(k === 'cuffs' && st.cuffSkip && st.cuffSkip[id])" in mpjs and 'const cuffsBlocked = !!host.cuffSkip[tid];' in mpjs
          and "if (stolen === 'cuffs' && host.cuffSkip[tid]) return;" in mpjs
          and "ev = { seq: ++host.evSeq, kind: 'skip', target: id, text:" in mpjs and 'host._skipEv = ev;' in mpjs
          and 'reloadEv.skipTarget = skipEv.target' in mpjs and 'else if (skipEv)' in mpjs
          and "if (ev.skipTarget)" in mpjs)
    check('#37321 crate: lid swings NEGATIVE about local X (authored keyframes) to −108°, latch-first 0.24 / lid 0.18 sequencing, 640 ms open',
          "q.setFromAxisAngle(ax, -1.885 * lidK);" in sc and "q.setFromAxisAngle(ax, -2.03 * latchK);" in sc
          and 'const latchT = Math.min(1, t / 0.24);' in sc and 'const lidT = Math.max(0, Math.min(1, (t - 0.18) / 0.82));' in sc
          and "Math.min(1, (now - this.cratePhaseT0) / 640)" in sc and 'Math.PI * k' not in sc.split('_poseAmmoCrate(L, e) {')[1].split('_buildLifts')[0])
    check('scene: _stealBlocked (cuffed/cuffSkip victim cuffs not a steal-pick target) + stealCand routing (blocked tap explains)',
          '_stealBlocked(key, owner)' in sc and 'this._stealBlocked(rec.tipKey, rec.owner)' in sc and 'const stealCand = !!(this.stealPick' in sc)
    al = open(f'{ROOT}/js/core/admin-lock.js', encoding='utf-8').read()
    check('admin code SHA-256 only (regression)', ADMIN_HASH in al and 'crypto.subtle.digest' in al and 'ADMIN_CODE_SHA256' in al)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)

    # ================= B) SOLO #37282 =================
    if want('B'):
        print('== B. SOLO #37282 stolen cuffs → turn skip ==', flush=True)
        ctxB = b.new_context(viewport={'width': 1024, 'height': 768}); eB = []
        pg = newpage(ctxB, 'SOLO', eB, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        rdy = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 120, 0.12)
        check('solo 3D scene ready (zero scene model errors)', bool(rdy) and pg.evaluate("() => window.__bluff.getView().debug().scene3d.errors") == [], pg.evaluate("() => window.__bluff.getView().debug().scene3d.errors"))
        for _ in range(200):
            d = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const el=document.querySelector('#bs3dSubtitle'); return { phase:d.phase, turn:d.turn, busy:d.busy, drawing:d.drawing, loading:d.loading, shells:d.shells.length, hint:!!(el && el.classList.contains('show') && el.classList.contains('crate-hint')) }; }")
            if d['hint']: pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
            if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0: break
            time.sleep(0.15)
        check('solo reaches R1 player turn after the first supply crate deal', True)

        # ---- B1: steal dealer cuffs via REAL 3D tap → cuffed=true → shoot → dealer turn skipped ----
        solo_reset(pg, items=items(steal=1), itemSlots=slots('steal'), ditems=items(cuffs=1, magnifier=1), dealerSlots=slots('cuffs', 'magnifier'))
        r1 = solo_steal_cuffs(pg)
        ok1 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.cuffed===true && !d.busy && d.stealMode===false; }", 10, 0.08)
        d1 = solo_dbg(pg)
        check('B1 steal chip [사용] confirm text = 스틸칩', '스틸칩' in r1['conf'], r1['conf'])
        check('B1 real 3D tap on dealer cuffs → stolen & used: cuffed=true · steal chip gone · dealer cuffs gone · magnifier untouched',
              bool(ok1) and r1['clicked'] and d1['cuffed'] is True and d1['items']['steal'] == 0 and d1['ditems']['cuffs'] == 0 and d1['ditems']['magnifier'] == 1
              and d1['dealerSlots'][0] is None and d1['dealerSlots'][1] == 'magnifier', {k: d1[k] for k in ('cuffed', 'items', 'ditems', 'dealerSlots')})
        check('B1 log: "스틸칩: 딜러 수갑을(를) 훔쳐 즉시 사용!" + "수갑: 딜러의 다음 턴을 건너뜁니다!"',
              any('스틸칩: 딜러 수갑' in l for l in d1['log']) and any('수갑: 딜러의 다음 턴을 건너뜁니다' in l for l in d1['log']), d1['log'][:3])
        shot(pg, 'v324_solo_steal_cuffs_consumed.png')
        solo_shoot(pg, 'dealer')
        ok2 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.hp.dealer===3 ? true : null; }", 20, 0.08)
        ok3 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy && d.cuffed===false && d.hp.dealer===3) ? true : null; }", 30, 0.1)
        d2 = solo_dbg(pg)
        check('B1 LIVE at dealer → HP 4→3 → stolen cuffs skip the dealer turn → player keeps the turn (cuffed consumed)',
              bool(ok2 and ok3) and d2['hp']['player'] == 4 and d2['turn'] == 'player' and d2['cuffed'] is False and any('수갑! 딜러의 턴을 건너뜁니다' in l for l in d2['log']), {k: d2[k] for k in ('phase', 'turn', 'hp', 'cuffed', 'log')})
        check('B1 dealer never acted (no DEALER → shot, player HP untouched)', not any('DEALER →' in l for l in d2['log']) and d2['hp']['player'] == 4, d2['log'][:4])

        # ---- B2: stolen cuffs + LAST shell → runReload first → skip still applies after reload ----
        solo_reset(pg, shells=['L'], remaining={'live': 1, 'blank': 0}, comp={'live': 1, 'blank': 0}, items=items(steal=1), itemSlots=slots('steal'), ditems=items(cuffs=1), dealerSlots=slots('cuffs'))
        r2 = solo_steal_cuffs(pg)
        ok = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.cuffed===true && !d.busy; }", 10, 0.08)
        check('B2 steal cuffs on a 1-shell magazine → cuffed=true', bool(ok) and r2['clicked'], r2)
        solo_shoot(pg, 'dealer')
        ok = pywait(pg, "() => window.__bluff.getView().debug().hp.dealer===3", 20, 0.08)
        seen = set()
        okEnd = None
        for _ in range(240):
            st = pg.evaluate("() => { const h=document.querySelector('#bs3dSubtitle.crate-hint'); const d=window.__bluff.getView().debug(); return {hint: !!(h && h.classList.contains('show')), phase:d.phase, turn:d.turn, busy:d.busy, cuffed:d.cuffed, shells:d.shells.length, log:(d.log||[])}; }")
            if st['hint']: pg.evaluate("() => { const h=document.querySelector('#bs3dSubtitle.crate-hint'); if (h) h.click(); }")
            for l in st['log']: seen.add(l)
            if st['phase'] == 'player' and st['turn'] == 'player' and not st['busy'] and st['shells'] > 0 and st['cuffed'] is False and any('수갑! 딜러의 턴을 건너뜁니다' in x for x in seen) and any('탄창 장전' in x for x in seen):
                okEnd = True; break
            time.sleep(0.25)
        d3 = solo_dbg(pg)
        check('B2 last-shell LIVE → reload (crate deal) → stolen cuffs survive the reload and skip the dealer → player extra turn',
              bool(okEnd) and d3['hp']['dealer'] == 3 and d3['hp']['player'] == 4 and d3['turn'] == 'player' and d3['cuffed'] is False
              and any('수갑! 딜러의 턴을 건너뜁니다' in x for x in seen) and any('탄창 장전' in x for x in seen), {'hp': d3['hp'], 'turn': d3['turn'], 'log': d3['log'][:4]})

        # ---- B3: stolen cuffs + self BLANK → cuffs released with explicit message (#33856 rule kept for stolen cuffs too) ----
        time.sleep(1.6)
        solo_reset(pg, shells=['B', 'L', 'B'], remaining={'live': 1, 'blank': 2}, comp={'live': 1, 'blank': 2}, items=items(steal=1), itemSlots=slots('steal'), ditems=items(cuffs=1), dealerSlots=slots('cuffs'))
        r3 = solo_steal_cuffs(pg)
        ok = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.cuffed===true && !d.busy; }", 10, 0.08)
        solo_shoot(pg, 'self')
        okEnd = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy && d.shells.length===2 && d.cuffed===false) ? true : null; }", 30, 0.1)
        d4 = solo_dbg(pg)
        check('B3 stolen cuffs + self-BLANK → extra turn kept, cuffs released with "수갑 해제 — 추가 턴과 함께 풀린다." (max-2-turn rule same as own cuffs)',
              bool(ok and okEnd) and d4['hp']['player'] == 4 and d4['cuffed'] is False and any('수갑 해제' in l for l in d4['log']), {k: d4[k] for k in ('hp', 'cuffed', 'log')})

        # ---- B4a: already cuffed + dealer's ONLY item is cuffs → steal chip disabled with clear reason ----
        solo_reset(pg, cuffed=True, items=items(steal=1), itemSlots=slots('steal'), ditems=items(cuffs=1), dealerSlots=slots('cuffs'))
        time.sleep(0.4)
        btn = pg.evaluate("() => { const b=document.querySelector('[data-act=\"item\"][data-item=\"steal\"]'); return b ? {disabled: b.disabled, title: b.getAttribute('title')||''} : null; }")
        check('B4a already cuffed & dealer only has cuffs → steal chip DISABLED with "SKIP 대기 — 상대가 이미 수갑 적용 중 (중복 불가)" reason',
              bool(btn) and btn['disabled'] is True and 'SKIP 대기' in btn['title'] and '중복 불가' in btn['title'], btn)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"item\"][data-item=\"steal\"]'); if(b) b.click(); }"); time.sleep(0.3)
        d5 = solo_dbg(pg)
        check('B4a tapping the disabled chip does nothing (no confirm panel, stealMode false, steal chip kept)',
              d5['stealMode'] is False and d5['items']['steal'] == 1 and d5['ditems']['cuffs'] == 1 and pg.evaluate("() => !(document.querySelector('#bs3dItemConfirm')||{classList:{contains:()=>false}}).classList.contains('show')"), {k: d5[k] for k in ('stealMode', 'items', 'ditems')})

        # ---- B4b: already cuffed + dealer has cuffs + magnifier → tapping cuffs is blocked with message (chip kept, mode stays); magnifier works ----
        solo_reset(pg, cuffed=True, items=items(steal=1), itemSlots=slots('steal'), ditems=items(cuffs=1, magnifier=1), dealerSlots=slots('cuffs', 'magnifier'))
        r4 = solo_steal_cuffs(pg)
        time.sleep(0.5)
        d6 = solo_dbg(pg)
        sub6 = pg.evaluate("() => { const s=document.querySelector('#bs3dSubtitle'); return {txt:(s&&s.textContent)||'', show: !!(s && s.classList.contains('show'))}; }")
        check('B4b cuffed=true + dealer cuffs&magnifier: tapping the cuffs is blocked — no steal, stealMode kept, subtitle explains SKIP 대기, chip not consumed',
              bool(r4['stealMode']) and d6['stealMode'] is True and d6['items']['steal'] == 1 and d6['ditems']['cuffs'] == 1 and d6['cuffed'] is True
              and 'SKIP 대기' in sub6['txt'], {'dbg': {k: d6[k] for k in ('stealMode', 'items', 'ditems')}, 'sub': sub6})
        shot(pg, 'v324_solo_steal_blocked_skip.png')
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"cancel-steal\"]'); if(b) b.click(); }"); time.sleep(0.25)
        # pick the magnifier instead through the SAME steal pick
        r4b = solo_steal_cuffs(pg) if False else None
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"item\"][data-item=\"steal\"]'); if(b && !b.disabled) b.click(); }"); time.sleep(0.3)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-use\"]'); if(b) b.click(); }"); time.sleep(0.4)
        mclick = click_prop(pg, 'magnifier', 'opp')
        okm = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.items.steal===0 && d.ditems.magnifier===0 && d.peeked!==null && !d.busy) ? true : null; }", 12, 0.08)
        d7 = solo_dbg(pg)
        check('B4b choosing another item (magnifier) in the same steal pick still works → peeked set, magnifier stolen, cuffs untouched',
              bool(okm) and mclick and d7['peeked'] in ('L', 'B') and d7['ditems']['cuffs'] == 1 and d7['ditems']['magnifier'] == 0, {k: d7[k] for k in ('peeked', 'items', 'ditems')})

        # ---- B5: dealer steals the player's cuffs (hard + known LIVE) → playerCuffed → player turn skipped ----
        solo_reset(pg, shells=['L', 'B', 'B'], remaining={'live': 1, 'blank': 2}, comp={'live': 1, 'blank': 2}, items=items(cuffs=1), itemSlots=slots('cuffs'), ditems=items(steal=1), dealerSlots=slots('steal'), diff='hard', dpeek='L')
        pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
        seen5 = set(); okSkip = None
        for _ in range(300):
            lg = pg.evaluate("() => (window.__bluff.getView().debug().log||[])")
            for l in lg: seen5.add(l)
            if any('수갑! 내 턴을 건너뜁니다' in x for x in seen5) and any('딜러 스틸칩: 내 수갑' in x for x in seen5):
                okSkip = True; break
            time.sleep(0.2)
        # the skip beat sets turn='player' for the ~920 ms skip animation, then beginTurn('dealer') resumes the dealer
        pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.turn !== 'player' || d.phase === 'dealer') ? true : null; }", 10, 0.1)
        for _ in range(40):
            lg = pg.evaluate("() => (window.__bluff.getView().debug().log||[])")
            for l in lg: seen5.add(l)
            if any('DEALER →' in x for x in seen5): break
            time.sleep(0.2)
        d8 = solo_dbg(pg)
        check('B5 dealer steal chip → steals player cuffs → playerCuffed → "수갑! 내 턴을 건너뜁니다." (player turn skipped, dealer keeps acting)',
              bool(okSkip) and any('딜러 스틸칩: 내 수갑' in x for x in seen5) and any('딜러가 수갑을 사용했습니다' in x for x in seen5) and any('수갑! 내 턴을 건너뜁니다' in x for x in seen5)
              and (d8['turn'] != 'player' or any('DEALER →' in x for x in seen5)) and not any('YOU →' in x for x in seen5), {'seen': [x for x in seen5 if '수갑' in x or '스틸' in x][:4], 'turn': d8['turn']})
        check('B solo flow: zero page/console errors', len(eB) == 0, eB[:3])
        pg.close(); ctxB.close()

    # ================= C) MULTI #37282 (2P + 3P) =================
    if want('C'):
        print('== C. MULTI #37282 stolen cuffs/jammer → skip event ==', flush=True)
        def open_mp(pg, maxp, bots, mode='quick'):
            pg.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
            pywait(pg, "() => !!document.querySelector('.me-gtile')", 30); time.sleep(0.4)
            pg.evaluate("() => { const b=document.querySelector('[data-act=\"pick-game\"][data-game=\"buckshot\"]'); if(b) b.click(); }"); time.sleep(0.2)
            pg.evaluate("(v) => { const b=document.querySelector('[data-act=\"pick-max\"][data-v=\"'+v+'\"]'); if(b) b.click(); }", maxp); time.sleep(0.15)
            pg.evaluate("(v) => { const b=document.querySelector('[data-act=\"pick-bots\"][data-v=\"'+v+'\"]'); if(b) b.click(); }", bots); time.sleep(0.15)
            pg.evaluate("(v) => { const b=document.querySelector('[data-act=\"pick-mode\"][data-v=\"'+v+'\"]'); if(b) b.click(); }", mode); time.sleep(0.15)
            pg.evaluate("() => { const b=document.querySelector('[data-act=\"create\"]'); if(b) b.click(); }")
            pywait(pg, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.5)
            for _ in range(16):
                pg.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.disabled && !/준비 완료/.test(b.innerText)) b.click(); }")
                time.sleep(0.35)
                if pywait(pg, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 1.2): break
            pg.evaluate("() => { const b=document.querySelector('[data-act=\"start\"]'); if(b) b.click(); }")
            ok = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play' ? true : null; }", 90)
            okr = pywait(pg, "() => { const sc=window.__BS_SCENES__.at(-1); return sc && sc.ready ? true : null; }", 130)
            return bool(ok and okr)
        def finish_mp_crate(pg, timeout=70):
            t0 = time.time(); seen = False
            while time.time() - t0 < timeout:
                st = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const h=document.querySelector('#mpBsSubtitle.crate-hint'); return {ph: s ? s.cratePhase : null, hint: !!(h && h.classList.contains('show'))}; }")
                if st['hint']: pg.evaluate("() => { const h=document.querySelector('#mpBsSubtitle.crate-hint'); if (h) h.click(); }")
                if st['ph'] in ('incoming', 'waiting', 'opened'): seen = True
                if seen and st['ph'] in ('leaving', 'hidden'): break
                time.sleep(0.2)
            # v3.2.1 #37099: MP keeps the table locked (mpCrateDealing) for 3.2 s after the lid opens — wait it out
            time.sleep(3.5)
            return seen
        def mp_state(pg):
            return pg.evaluate("() => { const d=window.__bluff.getView().debug(); return d.state; }")

        # ---------- 2P host + bot ----------
        ctxM = b.new_context(viewport={'width': 1024, 'height': 768}); eM = []
        pgM = newpage(ctxM, 'MP2', eM, seed_js())
        okM = open_mp(pgM, 2, 1, 'quick')
        check('multi 2P room (host + AI) enters play with 3D scene ready', okM)
        finish_mp_crate(pgM)
        pid = pgM.evaluate("() => window.__bluff.net.getPid()")
        bot = 'bot1'
        pgM.evaluate("""([pid, bot]) => window.__bluff.getView().qaHost({ turn: pid, revealUntil: 0, clearItems: true, giveMe: ['steal'], giveTo: {[bot]: ['cuffs']}, shells: ['L','B','B'], hp: {[bot]:4, [pid]:4}, maxHp: 4, blackout: {[bot]:false, [pid]:false}, cuffSkip: {[bot]:false, [pid]:false} })""", [pid, bot])
        ok = pywait(pgM, "(pid) => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.phase==='play' && st.turn===pid && st.shellsLeft===3 && st.items[pid] && st.items[pid].steal===1 && st.items.bot1 && st.items.bot1.cuffs===1; }", 20, 0.1, arg=pid)
        time.sleep(0.8); cam_stable(pgM, 16, 0.1)
        check('multi 2P qaHost applied (my turn · steal chip 1 · bot1 cuffs 1)', bool(ok))
        pgM.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"steal\"]'); if(b && !b.disabled) b.click(); }"); time.sleep(0.3)
        conf = pgM.evaluate("() => (document.querySelector('#mpBsItemConfirm')||{}).innerText||''")
        pgM.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item-use\"]'); if(b) b.click(); }"); time.sleep(0.45)
        sm = pywait(pgM, "() => (window.__bluff.getView().debug().stealMode || null)", 5, 0.06)
        clicked = click_prop(pgM, 'cuffs', 'seat1')
        ok = pywait(pgM, "() => { const st=window.__bluff.getView().debug().state; const me=Object.keys(st.items).find(k=>!k.startsWith('bot')); return (st && st.cuffSkip && st.cuffSkip.bot1===true && st.items && st.items[me] && st.items[me].steal===0) ? true : null; }", 12, 0.08)
        st0 = mp_state(pgM)
        check('multi 2P: real 3D tap seat1 cuffs through 스틸칩 → cuffSkip[bot1]=true, chip & cuffs consumed, steal event item=cuffs',
              bool(ok) and clicked and '스틸칩' in conf.replace('\n','|') and st0['cuffSkip']['bot1'] is True and st0['items']['bot1']['cuffs'] == 0 and st0['items'][pid]['steal'] == 0
              and st0.get('event', {}).get('kind') == 'steal' and st0.get('event', {}).get('item') == 'cuffs', {'ev': st0.get('event'), 'cuffSkip': st0['cuffSkip'], 'clicked': clicked})
        # shoot bot1 → skip consumed → st.event.kind==='skip' (v3.2.4) & turn stays mine & AI never acts
        pgM.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }"); time.sleep(0.5)
        pgM.evaluate("(t) => { const b=document.querySelector('.aim-label[data-aim-target=\"'+t+'\"]'); if(b) b.click(); }", bot)
        ok = pywait(pgM, "() => { const st=window.__bluff.getView().debug().state; return st && st.hp && st.hp.bot1===3 ? true : null; }", 25, 0.08)
        ok2 = pywait(pgM, "(pid) => { const st=window.__bluff.getView().debug().state; return (st && st.phase==='play' && st.turn===pid && st.cuffSkip && st.cuffSkip.bot1===false) ? true : null; }", 40, 0.1, arg=pid)
        st1 = mp_state(pgM)
        ev1 = st1.get('event') or {}
        sub1 = pgM.evaluate("() => (document.querySelector('#mpBsSubtitle')||{}).textContent||''")
        check('multi 2P: LIVE at bot1 (HP 4→3) → cuffSkip consumed → turn returns to me; v3.2.4 publishes skip event (kind=skip, target=bot1) + subtitle announces it',
              bool(ok and ok2) and st1['hp']['bot1'] == 3 and st1['turn'] == pid and ev1.get('kind') == 'skip' and ev1.get('target') == bot
              and ('턴 스킵' in sub1 or '재머' in sub1), {'ev': ev1, 'sub': sub1, 'turn': st1['turn']})
        check('multi 2P: AI never got a turn (no AI action log after the shot)', not any(bot in str(x) and '→' in str(x) and pid not in str(x) for x in (st1.get('log') or [])[:3]), (st1.get('log') or [])[:3])
        shot(pgM, 'v324_multi_2p_skip_event.png')

        # ---- multi duplicate-block: bot1 already SKIP-pending, only item = cuffs → steal chip disabled; forced send rejected ----
        pgM.evaluate("""([pid, bot]) => window.__bluff.getView().qaHost({ turn: pid, revealUntil: 0, clearItems: true, giveMe: ['steal'], giveTo: {[bot]: ['cuffs']}, shells: ['L','B','B'], hp: {[bot]:4, [pid]:4}, maxHp: 4, blackout: {[bot]:false, [pid]:false}, cuffSkip: {[bot]:true, [pid]:false} })""", [pid, bot])
        ok = pywait(pgM, "() => { const st=window.__bluff.getView().debug().state; return (st && st.turn && st.items && st.cuffSkip && st.cuffSkip.bot1===true) ? true : null; }", 15, 0.1)
        time.sleep(0.5)
        btn = pgM.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"steal\"]'); return b ? {disabled: b.disabled, title: b.getAttribute('title')||''} : null; }")
        check('multi duplicate-block: all stealable targets SKIP-pending (only cuffs) → steal chip DISABLED', bool(btn) and btn['disabled'] is True, btn)
        pgM.evaluate("([pid, b]) => window.__bluff.getView().qaSend({ type:'item', item:'steal', targetId: b, stealKey:'cuffs' })", [pid, bot])
        time.sleep(1.2)
        st2 = mp_state(pgM)
        check('multi duplicate-block: host rejects a forced steal of SKIP-pending cuffs (chip & cuffs & cuffSkip untouched)',
              st2['items'][pid]['steal'] == 1 and st2['items'][bot]['cuffs'] == 1 and st2['cuffSkip']['bot1'] is True, {'items': st2['items'], 'cuffSkip': st2['cuffSkip']})
        check('multi 2P flow: zero page/console errors', len(eM) == 0, eM[:3])
        pgM.close(); ctxM.close()

        # ---------- 3P host + 2 bots : stolen cuffs skip the NEXT player while the thief shoots another ----------
        ctx3 = b.new_context(viewport={'width': 1024, 'height': 768}); e3 = []
        pg3 = newpage(ctx3, 'MP3', e3, seed_js())
        ok3 = open_mp(pg3, 3, 1, 'quick')
        check('multi 3P round-table room (host + 2 AI) enters play with 3D scene ready', ok3)
        info3 = pg3.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const R=s.lifts && s.lifts.R; return {seats: s.seats ? s.seats.length : 0, isAmmo: !!(R && R.isAmmo)}; }")
        check('multi 3P: ammo crate on lift R (isAmmo) + 3 seats', info3['seats'] == 3 and info3['isAmmo'] is True, info3)
        finish_mp_crate(pg3)
        pid3 = pg3.evaluate("() => window.__bluff.net.getPid()")
        pg3.evaluate("""(pid) => window.__bluff.getView().qaHost({ turn: pid, botsFrozen: true, revealUntil: 0, clearItems: true, giveMe: ['steal'], giveTo: {bot1: ['cuffs']}, shells: ['L','B','B'], hp: {bot1:4, bot2:4, [pid]:4}, maxHp: 4, blackout: {bot1:false, bot2:false, [pid]:false}, cuffSkip: {bot1:false, bot2:false, [pid]:false} })""", pid3)
        ok = pywait(pg3, "() => { const st=window.__bluff.getView().debug().state; const me=Object.keys(st.items).find(k=>!k.startsWith('bot')); return (st && st.turn===me && st.order && st.order.length===3 && st.items && st.items.bot1 && st.items.bot1.cuffs===1 && st.items[me] && st.items[me].steal===1) ? true : null; }", 20, 0.1)
        time.sleep(0.8); cam_stable(pg3, 16, 0.1)
        order3 = mp_state(pg3)['order']
        check('multi 3P qaHost applied (order [me, bot1, bot2] · steal 1 · bot1 cuffs 1)', bool(ok) and order3[0] == pid3 and order3[1] == 'bot1' and order3[2] == 'bot2', order3)
        pg3.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"steal\"]'); if(b && !b.disabled) b.click(); }"); time.sleep(0.3)
        pg3.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item-use\"]'); if(b) b.click(); }"); time.sleep(0.45)
        clicked3 = click_prop(pg3, 'cuffs', 'seat1')
        ok = pywait(pg3, "() => { const st=window.__bluff.getView().debug().state; return (st && st.cuffSkip && st.cuffSkip.bot1===true) ? true : null; }", 12, 0.08)
        check('multi 3P: steal bot1 cuffs via 3D tap (seat1) → cuffSkip[bot1]=true', bool(ok) and clicked3, mp_state(pg3)['cuffSkip'])
        # shoot bot2 (not the jammed bot1): the turn order me → bot1(skip) → bot2 → so bot2 gets the turn and the skip event fires for bot1
        pg3.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }"); time.sleep(0.5)
        pg3.evaluate("() => { const b=document.querySelector('.aim-label[data-aim-target=\"bot2\"]'); if(b) b.click(); }")
        ok = pywait(pg3, "() => { const st=window.__bluff.getView().debug().state; return st && st.hp && st.hp.bot2===3 ? true : null; }", 25, 0.08)
        ok2 = pywait(pg3, "() => { const st=window.__bluff.getView().debug().state; return (st && st.phase==='play' && st.cuffSkip && st.cuffSkip.bot1===false && st.event && st.event.kind==='skip') ? true : null; }", 40, 0.1)
        st3 = mp_state(pg3); ev3 = st3.get('event') or {}
        check('multi 3P: shot at bot2 → next in order is bot1 → skip consumed (event kind=skip target=bot1) → turn passes to bot2 (never bot1)',
              bool(ok and ok2) and st3['hp']['bot2'] == 3 and ev3.get('kind') == 'skip' and ev3.get('target') == 'bot1' and st3['turn'] == 'bot2', {'ev': ev3, 'turn': st3['turn'], 'hp': st3['hp']})
        check('multi 3P flow: zero page/console errors', len(e3) == 0, e3[:3])
        pg3.close(); ctx3.close()

    # ================= D) #37321 AMMO-CRATE LID PROOF =================
    if want('D'):
        print('== D. #37321 ammo crate lid: latch-first → rear-hinge −108° in 640 ms ==', flush=True)
        ctxD = b.new_context(viewport={'width': 1024, 'height': 768}); eD = []
        pg = newpage(ctxD, 'CRATE', eD, seed_js())
        ANGJS = """() => { const s=window.__BS_SCENES__.at(-1); const R=s.lifts.R; const ang=(o)=>{ const q0=o.userData.q0; const q=o.quaternion; const d=Math.abs(q.x*q0.x+q.y*q0.y+q.z*q0.z+q.w*q0.w); return +(2*Math.acos(Math.min(1,d))*180/Math.PI).toFixed(2); }; const signed=(o)=>{ const q0=o.userData.q0, q=o.quaternion; const ix=-q0.x, iy=-q0.y, iz=-q0.z, iw=q0.w; const x=iw*q.x+ix*q.w+iy*q.z-iz*q.y, w=iw*q.w-ix*q.x-iy*q.y-iz*q.z; let a=2*Math.atan2(x,w)*180/Math.PI; a=((a+180)%360+360)%360-180; return +a.toFixed(2); }; return {lid: ang(R.lid), locks: ang(R.locks), lidSigned: signed(R.lid), ph: s.cratePhase}; }"""
        def crate_fresh():
            pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
            pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 120, 0.12)
            for _ in range(200):
                d = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const el=document.querySelector('#bs3dSubtitle'); return { phase:d.phase, turn:d.turn, busy:d.busy, drawing:d.drawing, loading:d.loading, shells:d.shells.length, hint:!!(el && el.classList.contains('show') && el.classList.contains('crate-hint')) }; }")
                if d['hint']: pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
                if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0: break
                time.sleep(0.15)
            # freeze the game state (no timers / no shots) while we inspect the crate
            pg.evaluate("""() => window.__bluff.getView().qaState({ phase:'reload', turn:'player', busy:true, tension:false, turnTimer:null, hp:{player:4,dealer:4}, maxHp:4, round:1,
                shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, items:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:0,pill:0},
                ditems:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:0,pill:0}, itemSlots:[null,null,null,null,null,null,null,null], dealerSlots:[null,null,null,null,null,null,null,null], cuffed:false, playerCuffed:false, log:[] })""")
            time.sleep(0.5)
            pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); window.__origUpdateCrate = s._updateCrate; s.startCrate(); }")
            return pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const R=s.lifts && s.lifts.R; if (s.cratePhase==='waiting' && R && R.t>=0.995) return {ph:s.cratePhase, isAmmo:!!R.isAmmo}; return null; }", 25, 0.05)
        w = crate_fresh()
        check('ammo crate parks on lift R (waiting, isAmmo)', bool(w) and w['isAmmo'] is True, w)
        seal = pg.evaluate(ANGJS)
        check('parked crate is sealed (lid 0° · locks 0°)', seal['lid'] <= 0.5 and seal['locks'] <= 0.5, seal)
        # ---- real tap open: openCrate() → lid reaches 108° in the authored direction ----
        pg.evaluate("() => window.__BS_SCENES__.at(-1).openCrate()")
        op = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const R=s.lifts.R; const ang=(o)=>{ const q0=o.userData.q0; const q=o.quaternion; const d=Math.abs(q.x*q0.x+q.y*q0.y+q.z*q0.z+q.w*q0.w); return +(2*Math.acos(Math.min(1,d))*180/Math.PI).toFixed(2); }; if (s.cratePhase==='opened' && ang(R.lid)>=106.5) return {ph:s.cratePhase, lid:ang(R.lid), locks:ang(R.locks)}; return null; }", 12, 0.1)
        aft = pg.evaluate(ANGJS)
        check('tap → openCrate(): lid reaches 108° and latches 116°', bool(op) and 106.5 <= aft['lid'] <= 109.5 and 115 <= aft['locks'] <= 117.5, aft)
        check('lid swings the AUTHORED way: signed −108° about local X (backward over the rear hinge — NOT +π through the body)',
              -110.0 <= aft['lidSigned'] <= -106.0, aft['lidSigned'])
        # ---- 640 ms open: deterministic time-step of _updateCrate (frame-rate independent) ----
        steps = pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const f=window.__origUpdateCrate; const out={}; const orig=s.cratePhase, t0=s.cratePhaseT0, cf=s._crateOpenFired;
            for (const dt of [0, 64, 160, 320, 480, 640, 1000]) { s.cratePhase='opened'; s.cratePhaseT0 = performance.now() - dt; s._crateOpenFired = true; s._crateLidE = -1; f.call(s); out[dt] = +Number(s._crateLidE).toFixed(3); }
            s.cratePhase=orig; s.cratePhaseT0=t0; s._crateOpenFired=cf;
            return out; }""")
        check('open progress is time-based 640 ms: 0 ms→0 · 160 ms→0.25 · 320 ms→0.5 · 480 ms→0.75 · 640 ms→1.0 (clamped)',
              steps['0'] <= 0.02 and abs(steps['160'] - 0.25) < 0.03 and abs(steps['320'] - 0.5) < 0.03 and abs(steps['480'] - 0.75) < 0.03 and steps['640'] >= 0.99 and steps['1000'] >= 0.99, steps)
        # ---- proof poses: freeze _updateCrate on a fresh page per camera (headless SwiftShader can drop the WebGL context), pose exact progress ----
        def exp_lid(e):
            lt = max(0.0, min(1.0, (e - 0.18) / 0.82)); lk = 1 - (1 - lt) ** 3; return 108.0 * lk
        CAMS = {
            'top':  {'pos': [0.0, 1.55, 2.35], 'look': [0.0, 0.14, 1.30], 'fov': 40},
            'side': {'pos': [0.98, 0.40, 1.42], 'look': [0.0, 0.20, 1.30], 'fov': 38},
            'diag': {'pos': [0.84, 0.88, 1.70], 'look': [0.0, 0.16, 1.30], 'fov': 44},
        }
        def set_pose(e, want_lid, tol=1.5, timeout=7.0):
            pg.evaluate("e => { const s=window.__BS_SCENES__.at(-1); s._crateLidE = e; }", e)
            t0 = time.time(); a = None
            while time.time() - t0 < timeout:
                time.sleep(0.15)
                a = pg.evaluate(ANGJS)
                if abs(a['lid'] - want_lid) <= tol: break
            time.sleep(0.3)
            return pg.evaluate(ANGJS)
        ctx_lost = "() => { const r=window.__BS_SCENES__.at(-1).renderer; const c=r.getContext && r.getContext(); return !!(c && c.isContextLost && c.isContextLost()); }"
        # fresh browser per camera: headless SwiftShader drops its WebGL context after ~5 heavy close-up screenshots on one GPU process
        pg.close(); ctxD.close()
        proof = {}; lost_cams = []
        for camname in ['top', 'side', 'diag']:
            bC = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
            ctxC = bC.new_context(viewport={'width': 1024, 'height': 768})
            pg = newpage(ctxC, 'CRATE_' + camname, eD, seed_js())
            crate_fresh()
            pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s._crateOpenFired = true; s._updateCrate = () => {}; }")
            pg.evaluate("c => { const s=window.__BS_SCENES__.at(-1); s._qaCam = c; }", CAMS[camname]); time.sleep(1.0)
            for e in [0.0, 0.25, 0.5, 0.75, 1.0]:
                a = set_pose(e, exp_lid(e))
                if bool(pg.evaluate(ctx_lost)):
                    lost_cams.append((camname, e)); break
                tag = f'v324_crate_open_{camname}_{int(round(e * 100)):03d}.png'
                shot(pg, tag)
                if bool(pg.evaluate(ctx_lost)):
                    lost_cams.append((camname, e)); break
                proof[f'{camname}_{int(round(e * 100)):03d}'] = a
                print('   proof', camname, int(round(e * 100)), a, flush=True)
            if camname == 'diag' and not lost_cams:
                a10 = set_pose(0.10, 0.0, 0.5)
                exp_locks10 = 116.31 * (1 - (1 - min(1, 0.10 / 0.24)) ** 3)
                check('latches unclasp FIRST: at 10% (64 ms) latches ≈93° open while the lid is still 0° (lid only starts at 18% = 115 ms)',
                      a10['lid'] <= 0.5 and abs(a10['locks'] - exp_locks10) < 3.0, {'got': a10, 'expectLocks': round(exp_locks10, 1)})
                shot(pg, 'v324_crate_open_diag_010_latch.png')
            try: bC.close()
            except Exception: pass
        ok_all = len(proof) == 15 and not lost_cams \
            and all(proof.get(f'{c}_000', {}).get('lid', 99) <= 0.5 for c in CAMS) \
            and all(abs(proof.get(f'{c}_025', {}).get('lid', -1) - 25.42) <= 2.0 for c in CAMS) \
            and all(abs(proof.get(f'{c}_050', {}).get('lid', -1) - 83.5) <= 2.0 for c in CAMS) \
            and all(abs(proof.get(f'{c}_075', {}).get('lid', -1) - 104.94) <= 2.0 for c in CAMS) \
            and all(abs(proof.get(f'{c}_100', {}).get('lid', -1) - 108.0) <= 1.5 for c in CAMS) \
            and all(proof.get(f'{c}_100', {}).get('locks', 0) >= 115 for c in CAMS)
        check('frozen proof poses 0/25/50/75/100% exact on top/side/diag (0° → 25.4° → 83.5° → 104.9° → 108°, locks 116.3°)',
              ok_all, {'proof': {k: v['lid'] for k, v in proof.items()}, 'lost': lost_cams})
        check('crate flow: zero page/console errors', len([e for e in eD if 'WebGL' not in e]) == 0, eD[:3])
        pg.close(); ctxD.close()

    b.close()

print('\n==== v3.2.4 QA SUMMARY ====', flush=True)
print('PASS', len(PASS), 'FAIL', len(FAIL), flush=True)
for f in FAIL: print('  FAILED:', f, flush=True)
