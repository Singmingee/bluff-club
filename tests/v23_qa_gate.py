import os, sys, threading, http.server, socketserver, functools, json, time, glob, shutil, subprocess
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=8988
OUT='/workspace/bluff-club/screenshots/v23'
os.makedirs(OUT, exist_ok=True)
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
MODE = sys.argv[1] if len(sys.argv)>1 else 'ui'
FAILS=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:200] if extra else ''), flush=True)
    if not cond: FAILS.append(name)
def shot(pg, name): pg.screenshot(path=f'{OUT}/{name}.png')
SEED = """
localStorage.clear();
const prof = { nickname:'승민', chips: 7777, bestChips: 9999, streak: 0, bestStreak: 0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
  history:[], stats:{ buckshot:{played:0,wins:0,losses:0,best:0} }, lbMe:{ net:0, wins:0, played:0 },
  shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'rookie' } }, updatedAt: Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.3');
window.__BLUFF_QA__={skippedGlide:true, speed:1, dtMax:0.3, noCloudPush:true};
"""
GUEST = """localStorage.clear(); localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.3'); window.__BLUFF_QA__={skippedGlide:true, speed:1, dtMax:0.3, noCloudPush:true}; """
def launch(p, w=1024, h=768, seed=SEED, video=False):
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    kw = dict(viewport={'width':w,'height':h})
    if video: kw['record_video_dir']='/workspace/v23-bluff-work/vid'; kw['record_video_size']={'width':w,'height':h}
    ctx = b.new_context(**kw)
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    errs=[]
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:400]), print('!! PAGEERR', str(e)[:400], flush=True)))
    pg.on('console', lambda m: (errs.append('CON '+m.text[:300]), print('!! CON', m.text[:260], flush=True)) if m.type=='error' else None)
    if seed is not None: pg.add_init_script(seed)
    return b, ctx, pg, errs

def wait_player(pg, timeout=90000):
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.phase==='player' && !d.busy && !d.tension; })()", timeout=timeout, polling=120)
def wait_scene(pg, timeout=60000):
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v && v.debug && v.debug().scene3d && v.debug().scene3d.ready===true; })()", timeout=timeout, polling=150)
def screen_of_gun(pg):
    return pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const r=s.renderer.domElement.getBoundingClientRect(); const v=s.gunHit.getWorldPosition(s.gunPivot.position.clone()); v.project(s.camera); return {x:r.left+(v.x*0.5+0.5)*r.width, y:r.top+(-v.y*0.5+0.5)*r.height}; }")

with sync_playwright() as p:
    if MODE in ('ui','mobile'):
        w,h = (1024,768) if MODE=='ui' else (390,844)
        tag = '1024' if MODE=='ui' else '390'
        b,ctx,pg,errs = launch(p, w, h)
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        pg.wait_for_selector('#hubPlay', timeout=30000); pg.wait_for_timeout(2500)
        shot(pg, f'v23-lobby-{tag}')
        pg.click('#lobbyPresence'); pg.wait_for_timeout(900)
        om = pg.evaluate("""() => { const rows=[...document.querySelectorAll('.online-modal .fr-row')]; const bad=[];
          for (const r of rows) { const els=[...r.querySelectorAll('.fr-nick,.lb-tag.you,.title-chip,.fr-sub-line,.on-status,.fr-acts')].filter(e=>e.offsetParent);
            for (let i=0;i<els.length;i++) for (let j=i+1;j<els.length;j++) { const a=els[i].getBoundingClientRect(), c=els[j].getBoundingClientRect();
              if (els[i].contains(els[j])||els[j].contains(els[i])) continue;
              const ox=Math.min(a.right,c.right)-Math.max(a.left,c.left), oy=Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top);
              if (ox>1 && oy>1) bad.push([els[i].className, els[j].className, Math.round(ox), Math.round(oy)]); } }
          return { rows: rows.length, bad: bad.slice(0,5), open: !!document.querySelector('#onlineModal') }; }""")
        print('online modal:', json.dumps(om, ensure_ascii=False), flush=True)
        check(f'online modal opens ({tag})', om['open'] and om['rows']>=1, om)
        check(f'online modal zero overlapping badges/lines ({tag})', len(om['bad'])==0, om['bad'])
        shot(pg, f'v23-online-modal-{tag}')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        if MODE=='ui':
            pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded'); pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(2200)
            try: pg.wait_for_function("[...document.querySelectorAll('img.shop-thumb')].length >= 8 && [...document.querySelectorAll('img.shop-thumb')].slice(0,8).every(i => i.complete && i.naturalWidth > 0)", timeout=8000, polling=150)
            except Exception as e: print('img wait', str(e)[:80], flush=True)
            sp = pg.evaluate("""() => ({ tabs: [...document.querySelectorAll('.shop-sec-title, .shop-tab, [data-shop-cat]')].map(e=>e.textContent.trim()).join(' | '), imgs: [...document.querySelectorAll('img.shop-thumb')].map(i=>({src:i.getAttribute('src'), ok:i.complete&&i.naturalWidth>0})), felt: document.body.innerText.includes('FELT THEME') || document.body.innerText.includes('펠트 테마') })""")
            print('shop:', json.dumps(sp, ensure_ascii=False)[:300], flush=True)
            check('shop shows >=8 real 3D studio thumbnails, all loaded', len(sp['imgs'])>=8 and all(i['ok'] for i in sp['imgs']), [x for x in sp['imgs'] if not x['ok']][:4])
            check('shop no longer offers TABLE FELT THEME', not sp['felt'] and 'FELT' not in sp['tabs'].upper(), sp['tabs'][:200])
            shot(pg, 'v23-shop-1024')
            # first-visit auth modal (fresh context, no session)
            b2,ctx2,pg2,errs2 = launch(p, 1024, 768, seed=GUEST)
            pg2.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded'); pg2.wait_for_timeout(2200)
            au = pg2.evaluate("""() => ({ modal: !!document.querySelector('#authForm, .auth-modal, #authUser'), guestBtn: !!document.querySelector('#authGuest'), txt: document.body.innerText.includes('로그인') && (document.body.innerText.includes('회원가입')) })""")
            print('auth modal:', json.dumps(au, ensure_ascii=False), flush=True)
            check('first visit auto-opens login/signup modal with NO guest button', au['modal'] and (not au['guestBtn']) and au['txt'], au)
            shot(pg2, 'v23-auth-modal-1024')
            check('zero console/page errors (ui)', len(errs)==0 and len(errs2)==0, (errs[:2], errs2[:2]))
            ctx2.close(); b2.close()
        else:
            pg.goto(BASE + '?net=local#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
            wait_scene(pg); wait_player(pg); pg.wait_for_timeout(1200)
            shot(pg, 'v23-solo-idle-390')
            check('zero console/page errors (mobile)', len(errs)==0, errs[:2])
        ctx.close(); b.close()

    elif MODE=='flow':
        b,ctx,pg,errs = launch(p, 1024, 768, seed=SEED.replace('speed:1','speed:0.55'))
        pg.goto(BASE + '?net=local#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
        wait_scene(pg)
        wait_player(pg)
        # deterministic QA: after the real reload finished, replay the reveal on the rack (paused at the hold beat)
        pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return s.lifts.R.t < 0.01 && Math.abs(s.supplyHatch.rotation.x) < 0.02 && !s.reveal; })()", timeout=40000, polling=150)
        pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); s.playShellReveal({ live: 3, blank: 1, onDone: () => {} }); s.reveal._paused = true; s.rackRig.target = 1; })()")
        try: pg.wait_for_function("window.__BS_SCENES__.at(-1).rackRig.open > 0.9", timeout=25000, polling=120)
        except Exception as e: print('lid open wait', str(e)[:80], flush=True)
        pg.wait_for_timeout(700)
        shot(pg, 'v23-reveal-1024')
        rv = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const r=s.reveal; return r ? { live:r.live, blank:r.blank, n:r.n, shells:(r.shells||[]).filter(x=>x.visible).length, lidOpen:+(s.rackRig.open||0).toFixed(2), lidTarget:s.rackRig.target } : null; }")
        print('reveal state:', json.dumps(rv), flush=True)
        check('shell reveal: shells lie in rack with lid open', rv and rv['shells']>=4 and rv['lidTarget']==1 and rv['lidOpen']>0.85, rv)
        # now let it play out (close lid) and verify it returns flush closed
        pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); if (s.reveal) { s.reveal._paused = false; s.reveal.hold = 1; s.reveal.closeMs = 200; s.reveal.tailMs = 200; } })()")
        try:
            pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return !s.reveal && Math.abs(s.rackRig.hinge.rotation.x) < 0.06; })()", timeout=30000, polling=120)
            shot(pg, 'v23-reveal-closed-1024')
            rv2 = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); return { lidTarget: s.rackRig.target, open: +(s.rackRig.open||0).toFixed(2), hinge: +s.rackRig.hinge.rotation.x.toFixed(3) }; }")
            print('reveal closed:', json.dumps(rv2), flush=True)
            check('rack lid returns flush closed after reveal', rv2['lidTarget']==0 and abs(rv2['hinge'])<0.08, rv2)
        except Exception as e:
            check('rack lid returns flush closed after reveal', False, str(e)[:100])
        wait_player(pg)
        pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return s.lifts.R.t < 0.01 && s.lifts.L.t < 0.01 && Math.abs(s.supplyHatch.rotation.x) < 0.02; })()", timeout=40000, polling=150)
        pg.wait_for_timeout(600)
        shot(pg, 'v23-idle-1024')
        st = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); return { mood: s.dealer.userData.mood, calmVis: s.dealer.userData.headCalm.visible, dmgVis: s.dealer.userData.headDamaged.visible, hatch: +s.supplyHatch.rotation.x.toFixed(2), liftR: +s.lifts.R.t.toFixed(2), slabY: s._slabs.map(x=>+(x.position.y-x.userData.homeY).toFixed(3)), hands:(s.dealer.userData.hands||[]).map(h=>h.scale.x.toFixed(2)) }; }")
        print('idle state:', json.dumps(st), flush=True)
        check('dealer calm face before first hit', st['mood']=='calm' and st['calmVis'] and not st['dmgVis'], st)
        check('table solid at rest: hatch closed, lifts down, slabs flush', abs(st['hatch'])<0.05 and st['liftR']<0.05 and all(abs(v)<0.002 for v in st['slabY']), st)
        g = screen_of_gun(pg); pg.mouse.move(g['x'], g['y']); pg.wait_for_timeout(300); pg.mouse.click(g['x'], g['y'])
        try:
            pg.wait_for_function("[...document.querySelectorAll('.aim-label')].length > 0", timeout=9000, polling=80)
            pg.wait_for_timeout(800)
            shot(pg, 'v23-aimselect-1024')
            lb = pg.evaluate("() => { const vh=window.innerHeight, vw=window.innerWidth; return [...document.querySelectorAll('.aim-label')].map(e=>{ const r=e.getBoundingClientRect(); return {t:e.getAttribute('data-aim-target'), cx: Math.round((r.left+r.width/2)/vw*100), cy: Math.round((r.top+r.height/2)/vh*100)}; }); }")
            print('aim labels:', json.dumps(lb), flush=True)
            dl = [x for x in lb if x['t']=='dealer']; yl = [x for x in lb if x['t']=='self']
            check('DEALER label upper-center (~50%, 30-36%)', dl and 44<=dl[0]['cx']<=56 and 28<=dl[0]['cy']<=38, dl)
            check('YOU label lower-center (~50%, 80-84%) clear of gun/monitor', yl and 44<=yl[0]['cx']<=56 and 78<=yl[0]['cy']<=86, yl)
            pg.evaluate("window.__bluff.getView().qaState({ shells: ['L','B'], remaining: { live: 1, blank: 1 } })")
            pg.click('.aim-label[data-aim-target="dealer"]')
            pg.wait_for_timeout(350)
            try: shot(pg, 'v23-shot-dealer-1024')
            except Exception as e: print('shot capture warn', str(e)[:80], flush=True)
            pg.wait_for_timeout(2200)
            st2 = pg.evaluate("() => { const v=window.__bluff.getView().debug(); const s=window.__BS_SCENES__.at(-1); return { hpD: v.hp.dealer, mood: s.dealer.userData.mood, shots: v.stats.shots, ejected: v.stats.ejected, dmgVis: s.dealer.userData.headDamaged.visible }; }")
            print('after live shot:', json.dumps(st2), flush=True)
            check('dealer snap-swaps to DAMAGED face on first live hit', st2['mood']=='damaged' and st2['dmgVis'] and st2['hpD']<2, st2)
            check('stats track shots & ejected shells', st2['shots']>=1 and st2['ejected']>=1, st2)
            try: shot(pg, 'v23-dealer-damaged-1024')
            except Exception as e: print('shot capture warn', str(e)[:80], flush=True)
        except Exception as e:
            print('aimselect error:', str(e)[:200], flush=True); check('aim select works', False, str(e)[:120])
        pe = [e for e in errs if e.startswith('PAGEERR')]
        check('zero page errors (flow)', len(pe)==0, pe[:3])
        if errs: print('NOTE console errors seen:', len(errs), errs[0][:120], flush=True)
        ctx.close(); b.close()

    elif MODE=='mp4p':
        b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
        ctxs=[]; pgs=[]; errsAll=[]
        for i in range(4):
            c = b.new_context(viewport={'width':1024,'height':768}); pgx = c.new_page(); pgx.set_default_timeout(30000)
            e=[]; errsAll.append(e)
            pgx.on('pageerror', lambda ev, e=e: (e.append(str(ev)[:300]), print('!! PAGEERR', str(ev)[:300], flush=True)))
            pgx.on('console', lambda m, e=e: (e.append(m.text[:200])) if m.type=='error' else None)
            seed = SEED if i==0 else GUEST + f"\nlocalStorage.setItem('bluffclub.nickname.v1', JSON.stringify('게스트{i}'));"
            pgx.add_init_script(seed); ctxs.append(c); pgs.append(pgx)
        pgA, pgB, pgC, pgD = pgs
        pgA.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded'); pgA.wait_for_selector('.me-gtile', timeout=20000); pgA.wait_for_timeout(600)
        pgA.click('[data-act="create"]'); pgA.wait_for_selector('.room-wrap', timeout=15000); pgA.wait_for_timeout(800)
        code = pgA.locator('#roomCodeText').text_content().strip()
        print('room code', code, flush=True)
        for idx, pgx in enumerate([pgB, pgC, pgD]):
            pgx.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded'); pgx.wait_for_selector('.me-gtile', timeout=20000); pgx.wait_for_timeout(700)
            # fill nickname if input present
            try:
                inp = pgx.query_selector('#meNickInput, #meName, [data-act-nick]')
                pgx.click(f'[data-act="join-room"][data-code="{code}"]'); pgx.wait_for_timeout(600)
                if pgx.query_selector('#mePassInput'): pass
                pgx.click('[data-act="join"]'); pgx.wait_for_selector('.room-wrap', timeout=15000); pgx.wait_for_timeout(500)
            except Exception as ex:
                print('guest join err', idx, str(ex)[:150], flush=True)
        pgA.wait_for_timeout(1200); shot(pgA, 'v23-mp-lobby')
        for pgx in [pgB, pgC, pgD]:
            try: pgx.click('[data-act="ready"]', timeout=4000); pgx.wait_for_timeout(300)
            except Exception as ex: print('ready err', str(ex)[:80], flush=True)
        pgA.wait_for_function("(() => { const r = window.__bluff.net.getRoom(); if (!r) return false; return Object.values(r.players || {}).filter(p => !p.isHost).every(p => p.ready); })()", timeout=12000)
        pgA.wait_for_timeout(300); pgA.click('[data-act="start"]')
        for pgx in pgs:
            pgx.wait_for_function("window.__bluff.getView() && window.__bluff.getView().name === 'buckshot-mp'", timeout=15000)
        pgA.wait_for_function("(() => { const v = window.__bluff.getView(); const d = v && v.debug && v.debug(); return d && d.state && d.state.phase === 'play' && d.scene3d && d.scene3d.ready === true; })()", timeout=60000, polling=150)
        pgA.wait_for_timeout(3200)
        mp = pgA.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const st=(window.__bluff.getView().debug().state)||{};
          let drawn=false; try { const c=s.scoreCanvas; const g=c.getContext('2d'); const d=g.getImageData(0,0,c.width,c.height).data; let n=0; for (let i=0;i<d.length;i+=4000) if (d[i]+d[i+1]+d[i+2]>120) n++; drawn=n>10; } catch(_){}
          return { seats: s.seats?s.seats.length:0, roundTable: !!(s.roundTable && s.roundTable.visible), tableRoot: !!(s.tableRoot && s.tableRoot.visible), scoreVis: !!(s.scoreWrap && s.scoreWrap.visible), monitorVis: !!(s.monitorWrap && s.monitorWrap.visible), displays: (s.roundDisplays||[]).length, drawn, phase: st.phase, scoreLen: s.scoreWrap ? s.scoreWrap.children.length : 0 }; }""")
        print('4P:', json.dumps(mp), flush=True)
        check('4P round table active with 4 seats', mp['seats']==4 and mp['roundTable'] and not mp['tableRoot'], mp)
        check('4P: big overhead CRT scoreboard visible & drawn, old rim HP panels gone', mp['scoreVis'] and mp['drawn'] and mp['displays']==0, mp)
        shot(pgA, 'v23-mp-4p-1024')
        pgA.screenshot(path=f'{OUT}/v23-mp-4p-host.png')
        pgB.screenshot(path=f'{OUT}/v23-mp-4p-guest.png')
        check('zero console/page errors (mp)', all(len(e)==0 for e in errsAll), [e[:1] for e in errsAll if e])
        b.close()

    elif MODE=='video':
        for f in glob.glob('/workspace/v23-bluff-work/vid/*'): os.remove(f)
        b,ctx,pg,errs = launch(p, 1024, 768, seed=SEED.replace('speed:1','speed:0.6, dtMax:0.3'), video=True)
        pg.goto(BASE + '?net=local#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
        wait_scene(pg)
        try:
            pg.wait_for_function("window.__BS_SCENES__.at(-1).reveal && window.__BS_SCENES__.at(-1).reveal.active", timeout=30000, polling=60)
        except Exception as e: print('no reveal', str(e)[:80])
        wait_player(pg); pg.wait_for_timeout(1500)
        # aim + fire
        g = screen_of_gun(pg); pg.mouse.move(g['x'], g['y']); pg.wait_for_timeout(500); pg.mouse.click(g['x'], g['y'])
        pg.wait_for_timeout(2200)
        try:
            pg.evaluate("window.__bluff.getView().qaState({ shells: ['L','B'], remaining: { live: 1, blank: 1 } })")
            pg.click('.aim-label[data-aim-target="dealer"]', timeout=5000)
        except Exception as e: print('click label err', str(e)[:80])
        pg.wait_for_timeout(3500)
        try: wait_player(pg, 30000)
        except Exception: pass
        pg.wait_for_timeout(1500)
        vid = None
        path = pg.video.path()
        ctx.close(); b.close()
        os.makedirs('/workspace/v23-bluff-work/vid', exist_ok=True)
        print('video path', path, flush=True)
        mp4 = f'{OUT}/moving-table-demo.mp4'
        subprocess.run(['/usr/local/bin/ffmpeg','-y','-i',path,'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','-an',mp4], check=True, capture_output=True)
        print('mp4 size', os.path.getsize(mp4), flush=True)
        check('moving-table-demo.mp4 written', os.path.getsize(mp4) > 100000, os.path.getsize(mp4))
        check('zero console/page errors (video)', len(errs)==0, errs[:2])

print('\nRESULT[' + MODE + ']:', 'ALL PASS' if not FAILS else ('FAILS: ' + ', '.join(FAILS)), flush=True)
sys.exit(1 if FAILS else 0)
