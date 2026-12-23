# BUCKSHOT ROULETTE v2.8 — SOLO QA
#  opening subtitle (normal + hardcore) · pill +2/-1/death · 8-slot offer picker (swap + skip) · exact-slot crate flight
#  · wooden shelf grounding · flat closed briefcase · v2.8 credits · createOscillator 0
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9021')); OUT=f'{ROOT}/screenshots/v28'; os.makedirs(OUT, exist_ok=True)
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
def seed(theme='classic'):
    return """
localStorage.clear();
const prof={ nickname:'승민', username:'Singmingee', chips:777777, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250, history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'',
 shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'], emote:['basic','devil','skull'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'THEME', emote:'basic' } }, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.8');
localStorage.setItem('bluffclub.update.dismissed.v1','v2.8');
window.__BLUFF_QA__={skippedGlide:true, speed:1.6, dtMax:0.3, noCloudPush:true};
""".replace('THEME', theme)
PASS=[]; FAIL=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:340] if extra!='' else ''), flush=True)
    (PASS if cond else FAIL).append(name)
def pywait(pg, expr, timeout=35.0, every=0.1, arg=None):
    t0=time.time(); last=None
    while time.time()-t0<timeout:
        try:
            last=pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e: last='ERR '+str(e)[:100]
        time.sleep(every)
    return None
def click(pg, sel):
    return pg.evaluate("s => { const b=document.querySelector(s); if (b && !b.disabled) { b.click(); return true; } return false; }", sel)
def dbg(pg): return pg.evaluate("() => window.__bluff.getView().debug()")
def newtab(ctx, label, errs, theme='classic'):
    pg=ctx.new_page(); pg.set_default_timeout(25000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR '+str(e)[:220]), print(' !!', label, 'PAGEERR', str(e)[:220], flush=True)))
    pg.on('console', lambda m: (errs.append(f'[{label}] CON '+m.text[:160]), print(' !!', label, 'CON', m.text[:160], flush=True)) if m.type=='error' else None)
    pg.add_init_script(seed(theme))
    return pg
def waitPlayer(pg, timeout=30.0):
    ok=pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && d.turn==='player' && !d.busy && !d.loading && !d.drawing; })()", timeout)
    return dbg(pg) if ok else None
def qa(pg, patch):
    pg.evaluate("(p) => { window.__bluff.getView().qaState(p); return true; }", patch); time.sleep(0.15)
CHROME_ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage']

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768})
    errs=[]
    # ============ A) SOLO (normal) ============
    print('== A. SOLO normal: opening subtitle · shelf · pill · 8-slot offer · crate slots ==', flush=True)
    pg=newtab(ctx,'SOLO',errs)
    pg.goto(BASE+'?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
    sub_seen=pywait(pg, "(() => { const el=document.querySelector('#bs3dSubtitle'); return el && el.classList.contains('show') && /실탄 \\d+발 · 공탄 \\d+발/.test(el.textContent) ? el.textContent : null; })()", 12)
    check('solo opening reveal subtitle "실탄 N발 · 공탄 N발" shown during SHELL RACK', bool(sub_seen), sub_seen)
    pg.screenshot(path=f'{OUT}/v28_solo_opening_subtitle.png')
    d=waitPlayer(pg, 60)
    check('solo duel reaches player turn', bool(d), d and d.get('phase'))
    # shelf grounding
    sh=pg.evaluate("""() => { const sc=window.__BS_SCENES__.at(-1); const shelf=sc.leftShelf; if(!shelf) return {shelf:false};
      const box=(o)=>{ o.updateMatrixWorld(true); const b=new (Object.getPrototypeOf(sc.camera.position).constructor)(); return null; };
      const crt=sc.crtConsole, hifi=sc.hifiProp;
      const B3 = sc.leftShelf.children[0].geometry.boundingBox ? sc.leftShelf : null;
      return { shelf:true, kids: shelf.children.length, top: sc.leftShelfTop, crtY: crt ? +crt.position.y.toFixed(3):null, hifiY: hifi? +hifi.position.y.toFixed(3):null, hifiStand: sc.hifiStand, lights: shelf.children.filter(c=>c.isLight).length }; }""")
    check('solo left wooden shelf built under CRT + stereo stack (rim lights, standing props)', sh.get('shelf') and sh.get('crtY')==0.035 and abs((sh.get('hifiY') or 0)-0.035)<=0.01 and sh.get('lights',0)>=1, sh)
    pg.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); sc.qaCam([0.3, 0.95, 2.6], [-1.85, -0.05, -0.15], 52); }")
    time.sleep(1.1); pg.screenshot(path=f'{OUT}/v28_shelf.png')
    pg.evaluate("() => { window.__BS_SCENES__.at(-1).qaCam(null); }")
    # pill 50/50 (#v2.8): stub crypto to force good / bad / lethal
    stub = "() => { window.__origGRV = crypto.getRandomValues.bind(crypto); window.__FAKE_RAND__ = null; Object.defineProperty(window.crypto, 'getRandomValues', { configurable:true, value: (buf) => { if (window.__FAKE_RAND__ !== null) { buf[0] = window.__FAKE_RAND__; return buf; } return window.__origGRV(buf); } }); }"
    unstub = "() => { window.__FAKE_RAND__ = null; }"
    pg.evaluate(stub)
    def pill_case(fake, hp0, label):
        qa(pg, {'hp':{'player':hp0,'dealer':4}, 'maxHp':4, 'shells':['L','B','L','B'], 'remaining':{'live':2,'blank':2}, 'comp':{'live':2,'blank':2},
                'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0,'pill':1},
                'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0,'pill':0},
                'itemSlots':['pill',None,None,None,None,None,None,None], 'dealerSlots':[None]*8,
                'phase':'player','turn':'player','busy':False,'tension':False,'peeked':None,'prediction':None,'over':None})
        pg.evaluate("(v) => { window.__FAKE_RAND__ = v; }", fake)
        click(pg, '[data-act="item"][data-item="pill"]'); time.sleep(0.2)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-use\"]'); if (b) b.click(); }")
        time.sleep(0.3)
        pg.evaluate(unstub)
        time.sleep(2.0)
        d=dbg(pg)
        sub=pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle'); return el && el.classList.contains('show') ? el.textContent : ''; }")
        return d, sub
    d1,s1 = pill_case(0, 2, 'good')   # even → good (+2 capped at 4)
    check('pill 50% good: HP 2 → 4 (capped at maxHp) + subtitle', d1['hp']['player']==4 and '효과 발동' in s1, {'hp':d1['hp'],'sub':s1})
    d2,s2 = pill_case(1, 3, 'hurt')   # odd → bad (-1)
    check('pill 50% bad: HP 3 → 2 + subtitle', d2['hp']['player']==2 and '부작용' in s2 and d2['phase']=='player', {'hp':d2['hp'],'sub':s2,'phase':d2['phase']})
    d3,s3 = pill_case(1, 1, 'lethal') # odd at HP 1 → 0 → immediate defeat, no flash
    fl=pg.evaluate("() => !!document.querySelector('#bs3dDefibFlash.show')")
    check('pill bad at HP 1 → HP 0 → immediate defeat (no revive/flash)', d3['hp']['player']==0 and d3['phase']=='gameOver' and not fl, {'hp':d3['hp'],'phase':d3['phase'],'flash':fl})
    # restart a duel for the 8-slot offer test
    pg.evaluate("() => window.__bluff.go('#/buckshot?ante=250&diff=normal&speed=normal&instant=1')")
    time.sleep(1.0)
    d=waitPlayer(pg, 70)
    check('second duel reaches player turn', bool(d))
    # wrap scene.dealFromCrate to log exact slots
    pg.evaluate("""() => { const sc=window.__BS_SCENES__.at(-1); window.__dealLog=[]; const orig=sc.dealFromCrate.bind(sc); sc.dealFromCrate=function(who,key,slot){ window.__dealLog.push({who,key,slot: slot===undefined?null:slot}); return orig(who,key,slot); }; }""")
    # 1) right-side exact-slot flight: slots 0-3 filled, 4-7 empty → new item must fly to slot 4 (YOU R, x>0)
    qa(pg, {'hp':{'player':4,'dealer':4}, 'maxHp':4, 'shells':['B'], 'remaining':{'live':0,'blank':1}, 'comp':{'live':0,'blank':1},
            'items':{'magnifier':1,'drink':1,'cuffs':1,'saw':1,'charge':0,'invert':0,'phone':0,'steal':0,'pill':0},
            'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0,'pill':0},
            'itemSlots':['magnifier','drink','cuffs','saw',None,None,None,None], 'dealerSlots':[None]*8,
            'phase':'player','turn':'player','busy':False,'tension':False,'peeked':None,'prediction':None,'over':None})
    pg.evaluate("() => { window.__dealLog = []; }")
    click(pg, '[data-act="shoot"][data-target="self"]')
    d=waitPlayer(pg, 40)
    deal=pg.evaluate("() => window.__dealLog || []")
    slotgeo=pg.evaluate("""() => { const sc=window.__BS_SCENES__.at(-1); return (window.__dealLog||[]).map(d => { const g=(sc.raycastTargets||[]).find(g => g.userData && g.userData.tipOwner==='player' && (g.userData.itemKey===d.key) && (d.slot===null || g.userData.slotIndex===d.slot)); return g ? { who:d.who, key:d.key, slot:d.slot, slotIndex:g.userData.slotIndex, x:+(g.userData.basePos&&g.userData.basePos.x||0).toFixed(3) } : { who:d.who, key:d.key, slot:d.slot, missing:true }; }); }""")
    pdl=[x for x in slotgeo if x['who']=='player' and not x.get('missing')]
    check('YOU R (slots 4–7) deal: every incoming item flies to its EXACT right-side slot (x>0, never a left twin)',
          len(pdl)>=1 and all(x['slot']>=4 and x['slotIndex']==x['slot'] and x['x']>0 for x in pdl), slotgeo[:6])
    full8 = ['magnifier','drink','cuffs','saw','charge','invert','phone','steal']
    qa(pg, {'hp':{'player':4,'dealer':4}, 'maxHp':4, 'shells':['B'], 'remaining':{'live':0,'blank':1}, 'comp':{'live':0,'blank':1},
            'items':{k:1 for k in full8} | {'pill':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0,'pill':0},
            'itemSlots':full8[:], 'dealerSlots':[None]*8, 'phase':'player','turn':'player','busy':False,'tension':False,'peeked':None,'prediction':None,'over':None})
    pg.evaluate("() => { window.__dealLog = []; }")
    click(pg, '[data-act="shoot"][data-target="self"]')
    # wait for the offer picker
    of=pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.offer ? d.offer : null; })()", 40)
    check('8/8 full tray → incoming item OFFER picker opens', bool(of), of)
    if of:
        pg.screenshot(path=f'{OUT}/v28_solo_offer_picker.png')
        offer_key=of['key']; before_slots=dbg(pg)['itemSlots']
        click(pg, '[data-act="offer-slot"][data-slot="0"]'); time.sleep(0.4)
        d=dbg(pg)
        check('offer swap: slot 0 (fixed position) replaced with incoming item + old count decremented',
              d['itemSlots'][0]==offer_key and d['items'][offer_key]>=1 and (before_slots[0]==offer_key or d['items'][before_slots[0]]==0) and d['itemSlots'][1]==before_slots[1], {'slots':d['itemSlots'],'items':d['items']})
        of2=pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.offer ? d.offer : null; })()", 15)
        if of2:
            click(pg, '[data-act="offer-skip"]'); time.sleep(0.4)
        d=dbg(pg)
        check('offer skip: [안 받기] closes the picker and the tray keeps its 8 slots', d['offer'] is None and all(x for x in d['itemSlots']), {'slots':d['itemSlots']})
    d=waitPlayer(pg, 30)
    deal=pg.evaluate("() => window.__dealLog || []")
    okdeals = all((it['who'] != 'player') or (isinstance(it.get('slot'), int)) for it in deal)
    check('crate deal passes an explicit slot index for every item (no key-only guessing)', len(deal)>0 and okdeals, deal[:6])
    # verify the 3D flight target = the actual assigned slot group (same slotIndex, right side x>0 for slots 4-7)
    slotgeo=pg.evaluate("""() => { const sc=window.__BS_SCENES__.at(-1); return (window.__dealLog||[]).map(d => { const g=(sc.raycastTargets||[]).find(g => g.userData && g.userData.tipOwner==='player' && (g.userData.itemKey===d.key) && (d.slot===null || g.userData.slotIndex===d.slot)); return g ? { who:d.who, key:d.key, slot:d.slot, slotIndex:g.userData.slotIndex, x:+(g.userData.basePos&&g.userData.basePos.x||0).toFixed(3) } : { who:d.who, key:d.key, slot:d.slot, missing:true }; }); }""")
    check('every player deal resolves to a tray group at the EXACT slot (L 0–3 x<0 · R 4–7 x>0)',
          all((not s.get('missing')) and s['slotIndex']==s['slot'] and ((s['slot']<4 and s['x']<0) or (s['slot']>=4 and s['x']>0)) for s in slotgeo if s['who']=='player'),
          slotgeo)
    # briefcase closed flat
    pg.evaluate("() => window.__bluff.getView().qaBriefcase()")
    ok=pywait(pg, "() => { const sc=window.__BS_SCENES__.at(-1); return !!(sc && sc.caseReveal && sc.caseReveal.ready && sc.caseReveal.t > 2.2); }", 40)
    time.sleep(0.4); pg.screenshot(path=f'{OUT}/v28_briefcase_closed.png')
    caseinfo=pg.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); const q=sc.qaInfo(); return { lidRotX:+q.briefcase.lidRotX.toFixed(3), closed:+q.briefcase.lidClosed.toFixed(3), kids:q.briefcase.lidKids.length, clean:q.briefcase.clean }; }")
    check('closed briefcase: lid exactly level/closed (rot = PI/2 + press, 4 LID meshes)', ok and abs(caseinfo['lidRotX']-caseinfo['closed'])<0.002 and caseinfo['kids']==4, caseinfo)
    pg.evaluate("() => window.__BS_SCENES__.at(-1).openBriefcase()"); time.sleep(1.6); pg.screenshot(path=f'{OUT}/v28_briefcase_opened.png')
    # credits
    cred=pg.evaluate("async () => { const m = await import('./js/game3d/credits.js'); const s = JSON.stringify(m); return ['Signal Jammer', \"90's TV Remote\", 'Pill Bottle', 'AspectStudios', 'KhalifaAdam96', 'stfuaahil'].map(k => [k, s.includes(k)]); }")
    check('v2.8 credits: Signal Jammer / 90\'s TV Remote / Pill Bottle added', all(v for _,v in cred), cred)
    check('solo: no console/page errors', len(errs)==0, errs[:4])
    pg.close()

    # ============ B) SOLO HARDCORE opening subtitle ============
    print('== B. SOLO hardcore: opening subtitle still shown ==', flush=True)
    errs2=[]
    pg2=newtab(ctx,'HARDCORE',errs2)
    pg2.goto(BASE+'?net=local#/buckshot?ante=250&diff=hardcore&speed=normal&instant=1', wait_until='domcontentloaded')
    sub2=pywait(pg2, "(() => { const el=document.querySelector('#bs3dSubtitle'); return el && el.classList.contains('show') && /실탄 \\d+발 · 공탄 \\d+발/.test(el.textContent) ? el.textContent : null; })()", 14)
    d2=waitPlayer(pg2, 60)
    check('hardcore: difficulty engaged', bool(d2 and d2.get('hardcore')), d2 and d2.get('diff'))
    check('hardcore: opening reveal subtitle "실탄 N발 · 공탄 N발" still shown', bool(sub2), sub2)
    hb=pg2.evaluate("() => ({ comp: (document.querySelector('.bs-comp')||{}).innerText||'', status: (document.querySelector('#mp3dStatus, .bs3d-chamber')||{}).innerText||'', body: document.body.innerText.slice(0, 0) + /\\?\\?/.test(document.body.innerText) })")
    check('hardcore: counts masked afterwards (LIVE ?? / BLANK ??)', bool(hb and 'LIVE ??' in hb.get('comp','') and 'BLANK ??' in hb.get('comp','')), {k:(v if k!='body' else v) for k,v in (hb or {}).items()})
    pg2.screenshot(path=f'{OUT}/v28_solo_hardcore_subtitle.png')
    check('hardcore: no console/page errors', len(errs2)==0, errs2[:4])
    pg2.close()

    print('==', len(PASS), 'PASS', len(FAIL), 'FAIL', FAIL, flush=True)
    print('RESULT', 'PASS' if not FAIL else 'FAIL')
    b.close()
    sys.exit(0 if not FAIL else 1)
