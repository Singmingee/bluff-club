# BLUFF CLUB v2.6 QA part 3 — MULTIPLAYER magnifier privacy (#32909): opponent's magnifier result must NEVER
# appear on other players' / spectator screens (event payload carries no shell value; only the actor gets priv.peek).
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = 9008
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

SEED = """
localStorage.clear();
const prof = { nickname:'승민', username:'Singmingee', chips: 777777, bestChips: 9999, streak: 0, bestStreak: 0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
  history:[], stats:{ buckshot:{played:0,wins:0,losses:0,best:0} }, lbMe:{ net:0, wins:0, played:0 },
  shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'rookie' } }, updatedAt: Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.6');
window.__BLUFF_QA__={skippedGlide:true, speed:1.6, dtMax:0.3, noCloudPush:true};
"""
PASS = []; FAIL = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(extra)[:280] if extra != '' else ''), flush=True)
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

def newtab(ctx, label, errs):
    pg = ctx.new_page(); pg.set_default_timeout(25000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR '+str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)))
    pg.on('console', lambda m: (errs.append(f'[{label}] CON '+m.text[:160]), print(' !!', label, 'CON', m.text[:160], flush=True)) if m.type == 'error' else None)
    pg.add_init_script(SEED)
    return pg

def wait_game_ready(pg, timeout=100):
    return pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.scene3d && d.scene3d.ready===true && d.state && d.state.phase==='play'; })()", timeout)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width': 900, 'height': 640}, device_scale_factor=0.8)
    errs = []
    A = newtab(ctx, 'HOST', errs); B = newtab(ctx, 'GUEST', errs); C = newtab(ctx, 'SPEC', errs)

    # host creates a quick 1-round room for 2 humans (no bots)
    A.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pywait(A, "(() => !!document.querySelector('.me-gtile'))()", 20); time.sleep(0.4)
    click(A, '[data-act="pick-game"][data-game="buckshot"]'); time.sleep(0.15)
    click(A, '[data-act="pick-max"][data-v="2"]'); time.sleep(0.15)
    click(A, '[data-act="pick-bots"][data-v="0"]'); time.sleep(0.15)
    click(A, '[data-act="pick-mode"][data-v="quick"]'); time.sleep(0.15)
    click(A, '[data-act="create"]')
    pywait(A, "(() => !!document.querySelector('.room-wrap'))()", 20); time.sleep(0.4)
    code = A.evaluate("() => document.querySelector('#roomCodeText').innerText.trim()")
    check('room created (quick, 2 humans, no bots)', len(code) == 4, code)

    B.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pywait(B, "(() => !!document.querySelector('#meCodeInput'))()", 20); time.sleep(0.3)
    B.fill('#meCodeInput', code); time.sleep(0.15); click(B, '[data-act="join"]')
    pywait(B, "(() => !!document.querySelector('.room-wrap') && !!document.querySelector('[data-act=\"ready\"]'))()", 20); time.sleep(0.4)
    for _ in range(6):
        B.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.innerText.includes('READY ✓')) b.click(); }")
        time.sleep(0.5)
        if pywait(A, "(() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); })()", 3): break
    click(A, '[data-act="start"]')
    okA = wait_game_ready(A); okB = wait_game_ready(B)
    check('quick match started on host & guest (scene ready)', bool(okA) and bool(okB))

    # spectator tab joins the playing room from the room list
    C.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    okc = pywait(C, "(() => { const rows=[...document.querySelectorAll('.me-room')]; const r=rows.find(x=>x.getAttribute('data-code')==='" + code + "'); return r ? {playing:r.classList.contains('playing')} : false; })()", 15)
    if okc:
        C.evaluate("code => { const r=[...document.querySelectorAll('.me-room')].find(x=>x.getAttribute('data-code')===code); if (r) r.click(); }", code)
    okC = pywait(C, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.spectating===true && d.state; })()", 30)
    check('spectator joined the running match (spectating=true)', bool(okC))

    pidA = A.evaluate("() => window.__bluff.net.getPid()")
    pidB = B.evaluate("() => window.__bluff.net.getPid()")
    check('host & guest have distinct pids', pidA and pidB and pidA != pidB, [pidA, pidB])

    # ---------- GUEST uses the magnifier (LIVE shell) — HOST + SPECTATOR must see nothing ----------
    print('== GUEST magnifier → host & spectator must stay blind ==', flush=True)
    A.evaluate("""([a, b]) => window.__bluff.getView().qaHost({ turn: b, shells: ['L','B','B'], hp: {[a]:4, [b]:4}, blackout: {[a]:false, [b]:false}, giveTo: {[b]: ['magnifier']} })""", [pidA, pidB])
    ok = pywait(B, "(() => { const st=window.__bluff.getView().debug().state; const it=st && st.turn && st.items && st.items[window.__bluff.net.getPid()]; return st && st.turn===window.__bluff.net.getPid() && it && it.magnifier>=1 && st.shellsLeft===3; })()", 20)
    check('guest turn with magnifier granted (3 shells, L/B/B)', bool(ok))
    time.sleep(0.4)
    # make sure host & spectator snapshots start clean
    for who, pg in (('HOST', A), ('SPEC', C)):
        pg.evaluate("() => { window.__peekLeak = { domHits: [], subs: [] }; }")
    click(B, '[data-act="mp-item"][data-item="magnifier"]'); time.sleep(0.35)
    click(B, '[data-act="mp-item-use"]')
    ok = pywait(B, "(() => { const d=window.__bluff.getView().debug(); return d.priv && d.priv.peek==='L'; })()", 20)
    check('guest (actor): private peek = LIVE', bool(ok), B.evaluate("() => window.__bluff.getView().debug().priv"))
    subB = pywait(B, "(() => { const s=document.querySelector('#mpBsSubtitle'); return s && s.classList.contains('show') && s.textContent.includes('실탄') ? s.textContent : false; })()", 12)
    check('guest (actor): 3D shell close-up + subtitle reveals LIVE', bool(subB), subB)
    time.sleep(1.2)

    ev = A.evaluate("() => { const st=window.__bluff.getView().debug().state; const e=st && st.event; return e ? { kind:e.kind, item:e.item, actor:e.actor, text:e.text, keys:Object.keys(e), hasShell:('shell' in e) } : null; }")
    check('host: magnifier event payload has NO shell value (kind=item, item=magnifier, no shell field)', bool(ev) and ev['kind'] == 'item' and ev['item'] == 'magnifier' and ev['hasShell'] is False, ev)

    # scan host + spectator screens for any LIVE/BLANK result disclosure
    for who, pg in (('HOST', A), ('SPEC', C)):
        info = pg.evaluate("""() => {
          const v = window.__bluff.getView(); const d = v.debug();
          const sub = document.querySelector('#mpBsSubtitle');
          const subTxt = sub ? sub.textContent : '';
          const peekPill = document.querySelectorAll('.st-peek').length;
          const priv = d.priv || {};
          const scene = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1);
          return { subTxt, subShown: !!(sub && sub.classList.contains('show')), peekPill, privPeek: priv.peek || null,
                   scenePeekAnim: !!(scene && scene.peekAnim), log: (d.state && d.state.log || []).slice(0, 3) };
        }""")
        leaked = ('실탄' in info['subTxt']) or ('공탄' in info['subTxt']) or ('LIVE' in info['subTxt']) or ('BLANK' in info['subTxt'])
        check(f'{who}: opponent magnifier → NO result text in subtitle (neutral line only)', (not leaked) and ('현재 탄을 확인했다' in info['subTxt'] or info['subTxt'] == ''), info['subTxt'])
        check(f'{who}: no peek pill, priv.peek empty, no 3D shell close-up', info['peekPill'] == 0 and info['privPeek'] is None and info['scenePeekAnim'] is False, info)
    A.screenshot(path=f'{OUT}/v26_mp_opponent_magnifier_host.png')

    # let the guest's OWN earlier shell close-up animation finish before checking the guest again
    pywait(B, "(() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !s || !s.peekAnim; })()", 20)
    # instrument the guest scene to record any peekShell call from now on
    B.evaluate("() => { const s=window.__BS_SCENES__.at(-1); window.__peekCalls=[]; const o=s.peekShell.bind(s); s.peekShell=function(k){ window.__peekCalls.push({k, t:Math.round(performance.now()), stack:(new Error()).stack.split('\\n').slice(1,4).join(' | ')}); return o(k); }; }")
    # ---------- HOST uses the magnifier (BLANK shell) — GUEST must stay blind ----------
    print('== HOST magnifier → guest must stay blind ==', flush=True)
    A.evaluate("""([a, b]) => window.__bluff.getView().qaHost({ turn: a, shells: ['B','L','B'], hp: {[a]:4, [b]:4}, giveMe: ['magnifier'] })""", [pidA, pidB])
    ok = pywait(A, "(() => { const st=window.__bluff.getView().debug().state; return st && st.turn===window.__bluff.net.getPid() && st.shellsLeft===3; })()", 20)
    check('host turn with magnifier granted (3 shells, B/L/B)', bool(ok))
    time.sleep(0.4)
    click(A, '[data-act="mp-item"][data-item="magnifier"]'); time.sleep(0.35)
    click(A, '[data-act="mp-item-use"]')
    ok = pywait(A, "(() => { const d=window.__bluff.getView().debug(); return d.priv && d.priv.peek==='B'; })()", 20)
    check('host (actor): private peek = BLANK', bool(ok))
    time.sleep(1.2)
    evB = B.evaluate("() => { const st=window.__bluff.getView().debug().state; const e=st && st.event; return e ? { kind:e.kind, item:e.item, keys:Object.keys(e), hasShell:('shell' in e) } : null; }")
    check('guest: magnifier event payload carries no shell value', bool(evB) and evB['kind'] == 'item' and evB['item'] == 'magnifier' and evB['hasShell'] is False, evB)
    infoB = B.evaluate("""() => {
      const v = window.__bluff.getView(); const d = v.debug();
      const sub = document.querySelector('#mpBsSubtitle'); const subTxt = sub ? sub.textContent : '';
      return { subTxt, peekPill: document.querySelectorAll('.st-peek').length, privPeek: (d.priv || {}).peek || null, newPeekCalls: (window.__peekCalls || []).length };
    }""")
    print('  guest peekAnim debug:', B.evaluate("() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return { anim: s && s.peekAnim ? {t:+s.peekAnim.t.toFixed(2), dur:s.peekAnim.dur, kind:s.peekAnim.kind} : null, calls: window.__peekCalls || [], priv: (window.__bluff.getView().debug().priv||null) }; }"), flush=True)
    leakedB = ('실탄' in infoB['subTxt']) or ('공탄' in infoB['subTxt']) or ('LIVE' in infoB['subTxt']) or ('BLANK' in infoB['subTxt'])
    check('guest: opponent magnifier → NO result text / pill / new 3D shell close-up on guest screen', (not leakedB) and infoB['peekPill'] == 0 and infoB['privPeek'] is None and infoB['newPeekCalls'] == 0, infoB)
    B.screenshot(path=f'{OUT}/v26_mp_opponent_magnifier_guest.png')
    check('multi: zero console/page errors', len(errs) == 0, errs[:4])
    ctx.close(); b.close()

print('\n== RESULT ==', 'PASS', len(PASS), 'FAIL', len(FAIL), FAIL)
sys.exit(1 if FAIL else 0)
