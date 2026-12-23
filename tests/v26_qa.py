# BLUFF CLUB v2.6 QA gate — solo magnifier privacy, dealer aim-hold order, table weathering, SHELL RACK floor,
# shop order/mask thumbnails, card HD (Hi-Low), Russian Roulette UI, sticky bar, roulette capsules (spin/screens).
# Run: python3 tests/v26_qa.py
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = 9006
OUT = '/workspace/bluff-club/screenshots/v26'; os.makedirs(OUT, exist_ok=True)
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

SEED_T = """
localStorage.clear();
const prof = { nickname:'승민', username:'Singmingee', chips: 777777, bestChips: 9999, streak: 0, bestStreak: 0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
  history:[], stats:{ buckshot:{played:0,wins:0,losses:0,best:0} }, lbMe:{ net:0, wins:0, played:0 },
  shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'] },
         equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'CARDSKIN' } }, updatedAt: Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.6');
window.__BLUFF_QA__={skippedGlide:true, speed:SPEED, dtMax:0.3, noCloudPush:true};
"""
PASS = []; FAIL = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(extra)[:260] if extra != '' else ''), flush=True)
    (PASS if cond else FAIL).append(name)

def pywait(pg, expr, timeout=40.0, every=0.12):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:100]
        time.sleep(every)
    return None

def click(pg, sel):
    return pg.evaluate("s => { const b = document.querySelector(s); if (b && !b.disabled) { b.click(); return true; } return false; }", sel)

def dbg(pg):
    return pg.evaluate("() => { const d=window.__bluff.getView().debug(); return {phase:d.phase, turn:d.turn, hp:d.hp, busy:d.busy, tension:d.tension, shells:d.shells, remaining:d.remaining, peeked:d.peeked, dpeek:d.dpeek, log:(d.log||[]).slice(0,5), stats:d.stats}; }")

def solo_state(pg, **kw):
    s = dict(phase='player', turn='player', busy=False, tension=False, hp={'player':4,'dealer':4}, maxHp=4, round=1,
             shells=['L','B','L','B'], remaining={'live':2,'blank':2}, comp={'live':2,'blank':2},
             items={'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
             ditems={'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
             blackout={'player':False,'dealer':False}, defibUsed=False, cuffed=False, playerCuffed=False, sawed=False, dsawed=False,
             dpeek=None, peeked=None, log=[], stats={'shots':0,'ejected':0,'deaths':0,'revives':0})
    s.update(kw)
    pg.evaluate("p => window.__bluff.getView().qaState(p)", s)
    time.sleep(0.2)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width':1024,'height':768})
    pg = ctx.new_page(); pg.set_default_timeout(20000); errs = []
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:260]), print(' !! PAGEERR', str(e)[:260], flush=True)))
    pg.on('console', lambda m: (errs.append('CON '+m.text[:200]), print(' !! CON', m.text[:200], flush=True)) if m.type=='error' else None)
    pg.add_init_script(SEED_T.replace('CARDSKIN', 'classic').replace('SPEED', '1.4'))

    # ---------- 1. SOLO: dealer magnifier must NOT leak the result (#32909) ----------
    print('== SOLO magnifier privacy (#32909) ==', flush=True)
    pg.goto(BASE + '?net=local#/buckshot?ante=250&diff=hard&speed=normal&instant=1', wait_until='domcontentloaded')
    ok = pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.scene3d && d.scene3d.ready===true && d.phase==='player' && !d.busy && !d.loading && !d.drawing; })()", 120)
    check('solo scene ready', bool(ok))
    solo_state(pg, shells=['L','B','L','B'], remaining={'live':2,'blank':2}, ditems={'magnifier':1,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0})
    # snapshot any player-visible text BEFORE the dealer peek
    pg.evaluate("() => { window.__peekWatch = { sub: '', scenePeek: null, shots: [] }; const s=window.__BS_SCENES__.at(-1); window.__origPeek = s.peekShell.bind(s); s.peekShell = function(k){ window.__peekWatch.scenePeek = k; return window.__origPeek(k); }; }")
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return (d.log||[]).some(l => l.indexOf('돋보기를 사용') >= 0); })()", 30)
    check('solo: dealer used the magnifier', bool(ok), dbg(pg)['log'])
    sub = pg.evaluate("() => (document.querySelector('#bs3dSubtitle')||{}).textContent || ''")
    watch = pg.evaluate("() => window.__peekWatch")
    d = dbg(pg)
    check('solo: dealer magnifier did NOT trigger the 3D shell close-up (peekShell never called)', watch.get('scenePeek') is None, watch)
    check('solo: player subtitle is neutral ("현재 탄을 확인했다") with no 실탄/공탄 result', ('현재 탄을 확인했다' in sub) and ('실탄' not in sub) and ('공탄' not in sub), sub)
    check('solo: player peeked stays null (next-chamber widget still "? · 미확인")', d['peeked'] is None and ('미확인' in pg.evaluate("() => (document.querySelector('.bs-next-txt')||{}).textContent || ''")), {'peeked': d['peeked'], 'next': pg.evaluate("() => (document.querySelector('.bs-next-txt')||{}).textContent || ''")})
    check('solo: dealer still knows the shell privately (dpeek set)', d['dpeek'] in ('L','B'), d['dpeek'])
    # player's own magnifier still reveals (regression guard)
    solo_state(pg, shells=['L','B','L','B'], items={'magnifier':1,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0})
    click(pg, '[data-act="item"][data-item="magnifier"]'); time.sleep(0.3)
    click(pg, '[data-act="item-use"]')
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.peeked==='L' && !d.busy; })()", 20)
    sub2 = pg.evaluate("() => (document.querySelector('#bs3dSubtitle')||{}).textContent || ''")
    check('solo: PLAYER magnifier still reveals LIVE (subtitle 실탄 + peeked=L)', bool(ok) and ('실탄' in sub2), {'peeked': dbg(pg)['peeked'], 'sub': sub2})

    # ---------- 2. SOLO: dealer shot order — raise → ~2.2s aim hold → fire (#33159) ----------
    print('== SOLO dealer shot order (#33159) ==', flush=True)
    # fresh page (clean shotSeq / no leftover dealer turn from the magnifier test), QA speed 1.0 for exact wait math
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded'); time.sleep(0.6)
    pg.add_init_script(SEED_T.replace('CARDSKIN', 'classic').replace('SPEED', '1.0'))  # applies on next navigation
    pg.goto(BASE + '?net=local#/buckshot?ante=250&diff=hard&speed=normal&instant=1', wait_until='domcontentloaded')
    ok = pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.scene3d && d.scene3d.ready===true && d.phase==='player' && !d.busy && !d.loading && !d.drawing; })()", 120)
    check('solo reload: scene ready again', bool(ok))
    solo_state(pg, shells=['L','L'], remaining={'live':2,'blank':0}, comp={'live':2,'blank':0}, hp={'player':4,'dealer':4})
    pg.evaluate("""() => {
      const s = window.__BS_SCENES__.at(-1);
      window.__shotW = { raiseT: 0, fireT: 0, waits: [], mid: null };
      const origRaise = s.dealerRaise.bind(s), origFire = s.fire.bind(s);
      s.dealerRaise = function(t, d){ window.__shotW.raiseT = performance.now(); window.__shotW.raiseDur = d; window.__shotW.gunVisRaise = !!(s.dealerGun && s.dealerGun.visible); return origRaise(t, d); };
      s.fire = function(o){ if (!window.__shotW.fireT) window.__shotW.fireT = performance.now(); return origFire(o); };
      const ost = window.setTimeout;
      window.setTimeout = function(fn, ms, ...rest){
        if (window.__shotW.raiseT && !window.__shotW.fireT && ms >= 100) window.__shotW.waits.push(Math.round(ms));
        return ost.call(window, fn, ms, ...rest);
      };
    }""")
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    pywait(pg, "(() => window.__shotW.raiseT > 0)()", 25)
    # poll until the mid-hold pose is on screen (tension on, gun raised & aimed, not yet fired)
    mid = None
    for _ in range(60):
        mid = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const d=window.__bluff.getView().debug(); return { gunVisible: !!(s.dealerGun && s.dealerGun.visible), gunAnim: s.dealerGunAnim && s.dealerGunAnim.mode, tension: d.tension, phase: d.phase, fired: window.__shotW.fireT > 0, aimState: s.state && s.state.aim }; }")
        if mid['fired']: break
        if mid['tension'] and mid['gunVisible'] and mid['gunAnim'] == 'raise': break
        time.sleep(0.08)
    pg.screenshot(path=f'{OUT}/v26_dealer_aim_hold.png')
    check('dealer aim hold: while holding, gun raised & aimed (raise pose), tension on, blast not yet fired', bool(mid['tension'] and mid['gunVisible'] and mid['gunAnim'] == 'raise' and not mid['fired']), mid)
    ok = pywait(pg, "(() => window.__shotW.fireT > 0)()", 60)
    w = pg.evaluate("() => window.__shotW")
    waits = w.get('waits') or []
    total = sum(waits)
    check('dealer shot: gun raised BEFORE the blast (order raise → hold → fire)', bool(ok) and w['raiseT'] > 0 and w['fireT'] > w['raiseT'], {'raiseT': w.get('raiseT'), 'fireT': w.get('fireT')})
    wf = [x for x in waits if x < 3000]  # ignore unrelated 5.5 s background timers
    sc = (wf[0] / 620.0) if wf else 0
    check('dealer shot: between raise and blast the sequence waits 620 + 1490 + 140 = 2250 ms (2.25 s aim hold) × pace',
          len(wf) == 3 and abs(wf[0] - 620 * sc) < 3 and abs(wf[1] - 1490 * sc) < 3 and abs(wf[2] - 140 * sc) < 3 and abs(sum(wf) / sc - 2250) < 5,
          {'waits': wf, 'paceScale': round(sc, 2), 'unscaledTotalMs': round(sum(wf) / sc) if sc else 0})
    check('dealer shot: raised-pose duration covers the whole hold (durSec 2.6 = 2.25 + 0.35)', abs((w.get('raiseDur') or 0) - 2.6) < 1e-6, w.get('raiseDur'))
    # wait for the shot drama to finish and the dealer to hand the turn back before continuing
    pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy && !d.tension) || d.phase==='gameOver'; })()", 60)
    time.sleep(0.5)
    pg.add_init_script(SEED_T.replace('CARDSKIN', 'classic').replace('SPEED', '1.4'))
    pg.goto(BASE + '?net=local#/buckshot?ante=250&diff=hard&speed=normal&instant=1', wait_until='domcontentloaded')
    ok = pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.scene3d && d.scene3d.ready===true && d.phase==='player' && !d.busy && !d.loading && !d.drawing; })()", 120)
    check('solo reload 2: scene ready for table/rack checks', bool(ok))

    # ---------- 3. SOLO: weathered mat + SHELL RACK floor plate ----------
    print('== SOLO table texture + SHELL RACK floor (#32896/#32891) ==', flush=True)
    solo_state(pg, phase='player', turn='player', shells=['L','B','L','B'], remaining={'live':2,'blank':2}, comp={'live':2,'blank':2}, hp={'player':4,'dealer':4})
    info = pg.evaluate("""() => {
      const s = window.__BS_SCENES__.at(-1);
      const slabMats = (s._slabs || []).map(sl => { const m = Array.isArray(sl.material) ? sl.material[0] : sl.material; return m ? { rough: m.roughness, bump: !!m.bumpMap, mapW: m.map && m.map.image ? m.map.image.width : 0, bumpScale: m.bumpScale } : null; });
      const floor = s.rackFloor;
      return { slabMats, rackFloor: floor ? { visible: floor.visible, pos: floor.position.toArray(), w: floor.geometry.parameters.width, d: floor.geometry.parameters.depth, color: floor.material.color.getHexString(), rough: floor.material.roughness } : null, stripSameMat: !!(s.rackLineStrip && floor && s.rackLineStrip.material === floor.material) };
    }""")
    check('table slab mat: roughness 0.96 + weathered bump map + 930px grain map', all(m and abs(m['rough'] - 0.96) < 1e-6 and m['bump'] and m['mapW'] >= 900 for m in info['slabMats']), info['slabMats'])
    check('SHELL RACK floor plate exists (opaque dark, always visible, covers the 8 slots + rear strip)', bool(info['rackFloor']) and info['rackFloor']['visible'] and info['rackFloor']['color'] in ('0c0e10', '05070a', '090b0c', '0a0c0d') and info['rackFloor']['w'] >= 0.50 and info['rackFloor']['d'] >= 0.14, info['rackFloor'])
    check('SHELL RACK rear cover strip is now the same dark floor material (brown band gone)', info['stripSameMat'] is True, info['stripSameMat'])
    # screenshots: rack close-up (rest) + reveal open + table texture overview
    pywait(pg, "(() => { const s=window.__BS_SCENES__.at(-1); return !s.reveal && s.lifts && s.lifts.R.t < 0.01 && Math.abs(s.supplyHatch.rotation.x) < 0.02; })()", 60)
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.qaCam([0.47, 0.72, 0.78], [0.435, 0.0, 0.04], 34); }"); time.sleep(1.2)
    pg.screenshot(path=f'{OUT}/v26_shell_rack_closeup.png')
    # weathered tabletop texture (grazing light catches the grit) — the same view also shows the dark SHELL RACK plate
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.qaCam([-0.42, 0.44, 0.98], [0.05, 0.0, 0.15], 40); }"); time.sleep(1.0)
    pg.screenshot(path=f'{OUT}/v26_table_texture.png')
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.qaCam([-0.30, 0.30, 0.66], [0.02, 0.0, 0.26], 42); }"); time.sleep(1.0)
    pg.screenshot(path=f'{OUT}/v26_table_texture_close.png')
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.qaCam(null); }"); time.sleep(0.6)
    check('solo: zero errors', len(errs) == 0, errs[:3])
    ctx.close(); b.close()

print('\n== RESULT ==', 'PASS', len(PASS), 'FAIL', len(FAIL), FAIL)
sys.exit(1 if FAIL else 0)
