# BUCKSHOT ROULETTE v2.7 — SOLO / UI / BANK / AUTH GATE / BRIEFCASE / HI-LOW / LEAK QA
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9019
OUT=f'{ROOT}/screenshots/v27'; os.makedirs(OUT, exist_ok=True)
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
SEED="""localStorage.clear();
const prof={ nickname:'승민', username:'Singmingee', chips:777777, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250, history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0},
 shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'], emote:['basic','devil','skull'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'classic', emote:'basic' } }, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.7');
localStorage.setItem('bluffclub.update.dismissed.v1','v2.7');
window.__BLUFF_QA__={skippedGlide:true, speed:1.2, dtMax:0.3, noCloudPush:true};
"""
PASS=[]; FAIL=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:300] if extra!='' else ''), flush=True)
    (PASS if cond else FAIL).append(name)
def pywait(pg, expr, timeout=30.0, every=0.12):
    t0=time.time(); last=None
    while time.time()-t0<timeout:
        try:
            last=pg.evaluate(expr)
            if last: return last
        except Exception as e: last='ERR '+str(e)[:120]
        time.sleep(every)
    return None
def dbg(pg):
    return pg.evaluate("() => { const v=window.__bluff.getView(); const d=v.debug(); return d; }")

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    # ============ 1. AUTH GATE (logged out) ============
    print('== AUTH GATE ==', flush=True)
    ctx=b.new_context(viewport={'width':1024,'height':768})
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)[:200]))
    pg.add_init_script("localStorage.clear(); localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.7');")
    pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    ok=pywait(pg, "() => document.body.classList.contains('auth-gated') && !!document.querySelector('.auth-gate')", 8)
    check('gate: body.auth-gated + full gate modal', bool(ok))
    check('gate: app hidden', pg.evaluate("() => getComputedStyle(document.getElementById('app')).display === 'none'"))
    check('gate: no close button', pg.evaluate("() => !document.querySelector('.auth-gate [data-close]') && document.querySelectorAll('.modal-x').length === 0"))
    check('gate: no lobby rendered', pg.evaluate("() => document.getElementById('screen').children.length === 0"))
    pg.screenshot(path=f'{OUT}/v27_auth_gate.png')
    # Escape must not close gate
    pg.keyboard.press('Escape'); time.sleep(0.3)
    check('gate: Escape does not close', pg.evaluate("() => !!document.querySelector('.auth-gate')"))
    # signup through gate
    pg.evaluate("() => { const t=document.querySelector('.auth-tab[data-tab=signup]'); if(t) t.click(); }")
    time.sleep(0.3)
    pg.evaluate("""() => { const u=document.getElementById('authUser'); u.value='newbie01'; u.dispatchEvent(new Event('input',{bubbles:true}));
      const p=document.getElementById('authPin'); p.value='1234'; p.dispatchEvent(new Event('input',{bubbles:true}));
      const n=document.getElementById('authNick'); n.value='뉴비'; n.dispatchEvent(new Event('input',{bubbles:true}));
      document.getElementById('authSubmit').click(); }""")
    ok=pywait(pg, "() => !document.body.classList.contains('auth-gated') && window.__bluff.state.isLoggedIn", 8)
    check('gate: signup logs in and removes gate', bool(ok), pg.evaluate("() => window.__bluff.state.isLoggedIn"))
    ok=pywait(pg, "() => window.__bluff.getView() && window.__bluff.getView().name === 'lobby'", 8)
    check('gate: lobby visible after auth', bool(ok))
    check('gate: lobby has content + topbar visible', pg.evaluate("() => document.getElementById('screen').children.length > 0 && getComputedStyle(document.getElementById('topbar')).display !== 'none'"))
    ctx.close()

    # ============ seeded admin context ============
    ctx=b.new_context(viewport={'width':1024,'height':768})
    pg=ctx.new_page(); pg.set_default_timeout(25000); errs=[]
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:260]), print(' !! PAGEERR', str(e)[:260], flush=True)))
    pg.on('console', lambda m: (errs.append('CON '+m.text[:200]), print(' !! CON', m.text[:200], flush=True)) if m.type=='error' else None)
    pg.add_init_script(SEED)
    pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    ok=pywait(pg, "() => window.__bluff.getView() && window.__bluff.getView().name === 'lobby'", 15)
    check('lobby loads (seeded)', bool(ok))
    time.sleep(1.0)

    # ============ 2. BANK ATM ============
    print('== BANK ==', flush=True)
    pg.evaluate("() => window.__bluff.go('#/bank')")
    ok=pywait(pg, "() => window.__bluff.getView().name === 'bank'", 8)
    check('bank route mounts', bool(ok))
    ok=pywait(pg, "() => window.__bluff.getView().debug().atm === true", 15)
    check('bank 3D ATM model loaded', bool(ok))
    time.sleep(0.6)
    pg.screenshot(path=f'{OUT}/v27_atm.png')
    pg.evaluate("() => { document.querySelector('[data-bank-quick=\"10000\"]').click(); }")
    time.sleep(0.2); pg.evaluate("() => document.getElementById('bankGo').click()")
    time.sleep(0.5)
    d=pg.evaluate("() => ({chips:window.__bluff.state.chips, bank:window.__bluff.state.bank, log:window.__bluff.state.bankLog.length})")
    check('bank deposit 10,000', d['chips']==777777-10000 and d['bank']==10000 and d['log']==1, d)
    # switch withdraw + custom 2500
    pg.evaluate("() => { document.querySelector('[data-bank-mode=withdraw]').click(); const i=document.getElementById('bankCustom'); i.value='2500'; i.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('bankGo').click(); }")
    time.sleep(0.5)
    d=pg.evaluate("() => ({chips:window.__bluff.state.chips, bank:window.__bluff.state.bank, log:window.__bluff.state.bankLog.length, rows:document.querySelectorAll('.bank-log-row').length})")
    check('bank withdraw custom 2,500', d['chips']==777777-10000+2500 and d['bank']==7500 and d['log']==2 and d['rows']==2, d)
    # withdraw all
    pg.evaluate("() => { document.querySelector('[data-bank-quick=\"all\"]').click(); document.getElementById('bankGo').click(); }")
    time.sleep(0.5)
    d=pg.evaluate("() => ({chips:window.__bluff.state.chips, bank:window.__bluff.state.bank, log:window.__bluff.state.bankLog.length})")
    check('bank withdraw all', d['chips']==777777-10000+2500+7500 and d['bank']==0 and d['log']==3, d)
    # deposit again 50,000 for persistence check + history UI
    pg.evaluate("() => { document.querySelector('[data-bank-mode=deposit]').click(); document.querySelector('[data-bank-quick=\"50000\"]').click(); document.getElementById('bankGo').click(); }")
    time.sleep(0.5)
    pg.screenshot(path=f'{OUT}/v27_atm_history.png')
    saved=pg.evaluate("() => JSON.parse(localStorage.getItem('bluffclub.accounts.v1')).singmingee.profile.bank")
    check('bank persists in localStorage', saved==50000, saved)
    check('bank history rows show 4 entries', pg.evaluate("() => document.querySelectorAll('.bank-log-row').length === 4"))
    check('bank lobby button exists', pg.evaluate("() => { window.__bluff.go('#/lobby'); return true; }") and pywait(pg, "() => !!document.getElementById('hubBank')", 6))
    check('no emoji in visible bank UI', pg.evaluate("() => !/[\\u{1F000}-\\u{1FAFF}\\u26A1\\uD83D]/u.test(document.body.innerText)"))

    # ============ 3. WAIVER CONTRAST (03 MODE) ============
    print('== WAIVER ==', flush=True)
    pg.evaluate("() => window.__bluff.go('#/play')")
    ok=pywait(pg, "() => window.__bluff.getView().name === 'play'", 8)
    time.sleep(1.0)
    contrast=pg.evaluate("""() => {
      const a=document.querySelector('.wv-mode-btn.active'), i=[...document.querySelectorAll('.wv-mode-btn')].find(b=>!b.classList.contains('active'));
      const cs=(el)=>{ const s=getComputedStyle(el); return {bg:s.backgroundColor, color:s.color, b:getComputedStyle(el.querySelector('b')).color}; };
      const mult=document.querySelector('.wv-seg-diff .seg-btn:not(.active) .wv-mult');
      return { a:cs(a), i:cs(i), mult: mult? getComputedStyle(mult).color : null };
    }""")
    def lum(rgb):
        import re
        m=re.findall(r'[\d.]+', rgb); r,g,bb=[float(x) for x in m[:3]]
        return 0.2126*r+0.7152*g+0.0722*bb
    check('waiver mode active = dark bg + light text', lum(contrast['a']['bg'])<80 and lum(contrast['a']['b'])>180, contrast['a'])
    check('waiver mode inactive = light paper + dark ink', lum(contrast['i']['bg'])>170 and lum(contrast['i']['b'])<90, contrast['i'])
    check('waiver multiplier text darkened', contrast['mult'] and lum(contrast['mult'])<110, contrast['mult'])
    pg.screenshot(path=f'{OUT}/v27_waiver_mode.png')
    el=pg.query_selector('.wv-block:nth-of-type(3)') or pg.query_selector('.waiver-paper')
    # also capture compact crop of section 02/03
    pg.evaluate("() => { const el=document.querySelector('.wv-mode-row'); if(el) el.scrollIntoView({block:'center'}); }")
    time.sleep(0.4); pg.screenshot(path=f'{OUT}/v27_waiver_03_mode.png')

    # ============ 4. SHOP EMOTE PACK + CARD SKINS ============
    print('== SHOP ==', flush=True)
    pg.evaluate("() => window.__bluff.go('#/shop')")
    ok=pywait(pg, "() => window.__bluff.getView().name === 'shop'", 8)
    time.sleep(1.0)
    cats=pg.evaluate("() => [...document.querySelectorAll('.shop-section')].map(s=>s.dataset.cat)")
    check('shop has EMOTE PACK section', 'emote' in cats, cats)
    em=pg.evaluate("() => [...document.querySelectorAll('.shop-section[data-cat=emote] .shop-card')].map(c=>({t:c.querySelector('.shop-name').textContent, imgs:c.querySelectorAll('.emote-pack-prev img').length, btn:(c.querySelector('.shop-btn')||{}).textContent}))")
    check('emote packs: 3 cards with previews', len(em)==3 and all(x['imgs']>=4 for x in em), em)
    pg.evaluate("() => { const s=document.querySelector('.shop-section[data-cat=emote]'); s.scrollIntoView({block:'center'}); }")
    time.sleep(0.5); pg.screenshot(path=f'{OUT}/v27_shop_emote_pack.png')
    # cardskin thumbs sizes
    ci=pg.evaluate("() => [...document.querySelectorAll('.shop-section[data-cat=cardskin] .shop-thumb')].map(i=>({src:i.getAttribute('src'), nw:i.naturalWidth, nh:i.naturalHeight}))")
    check('cardskin thumbnails loaded (4)', len(ci)==4 and all(x['nw']>=700 for x in ci), ci)
    pg.evaluate("() => { const s=document.querySelector('.shop-section[data-cat=cardskin]'); s.scrollIntoView({block:'start'}); window.scrollBy(0,-70); }")
    time.sleep(0.6); pg.screenshot(path=f'{OUT}/v27_shop_cardskins.png')
    print('SECTIONS done. errors so far:', len(errs), errs[:4], flush=True)
    b.close()
print('PASS', len(PASS), 'FAIL', len(FAIL), FAIL)
