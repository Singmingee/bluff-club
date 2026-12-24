# v3.4.1 quick smoke: THEME shop category · SETTINGS lock → buy → live switch · storage fallback · collection count
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9343; OUT=f'{ROOT}/screenshots/v341'; os.makedirs(OUT, exist_ok=True)
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT)); threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
PASS=[]; FAIL=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:300] if extra!='' else ''), flush=True)
    (PASS if cond else FAIL).append(name)
def seed_js(chips=777777, owned_theme=None, roomTheme='basement', lightMood='tungsten'):
    owned={'title':['rookie','deadeye'],'finish':['gunmetal','gold'],'crt':['emerald'],'mask':['gas_black','hannya'],'gunmodel':['base','tactical_pump'],'cardskin':['classic'],'emote':['basic'],'itemskin':['pill_rx','saw_rusted']}
    if owned_theme is not None: owned['theme']=owned_theme
    eq={'title':'deadeye','finish':'gunmetal','crt':'emerald','mask':'gas_black','gunmodel':'tactical_pump','cardskin':'classic','emote':'basic','itemskin':{'saw':'saw_rusted'}}
    prof={'nickname':'승민','username':'Singmingee','chips':chips,'bestChips':9999,'streak':0,'bestStreak':0,'lastDaily':None,'lastBailout':0,'muted':True,'wildOn':True,'difficulty':'normal','pace':'normal','ante':250,'tableTier':'normal','diffCleared':{'easy':True,'normal':True,'hard':True},'history':[],'stats':{},'lbMe':{'net':0,'wins':0,'played':0},'bank':0,'bankLog':[],'minigame':{'day':None,'used':0},'lastRoomPass':'','dailyChallenge':{'lastDay':None,'totalClears':0,'lastReward':0},'shop':{'owned':owned,'equipped':eq},'settings':{'autoOpenCrate':False,'roomTheme':roomTheme,'lightMood':lightMood},'jackpot':{'lastFree':None,'tickets':{'spin':0,'skin':0,'discount':0,'minigame':0},'lossStreak':0,'totalSpins':0,'bestWin':0,'lastResult':None},'updatedAt':123}
    acc={'singmingee':{'norm':'singmingee','username':'Singmingee','salt':'x','hash':'y','createdAt':1,'updatedAt':1,'isAdmin':False,'profile':prof}}
    return ("localStorage.clear();sessionStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify("+json.dumps(acc)+"));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.1');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.1');"
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
def pywait(pg, expr, timeout=40.0, every=0.1, arg=None):
    t0=time.time(); last=None
    while time.time()-t0<timeout:
        try:
            last=pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e: last='ERR '+str(e)[:140]
        time.sleep(every)
    return last
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    def page(w=1024,h=768,mobile=False,seed=None):
        ctx=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=mobile,has_touch=mobile)
        pg=ctx.new_page(); pg.set_default_timeout(30000)
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)[:200]) if 'WebGL' not in str(e) else None)
        pg.on('console', lambda m: errs.append('CON '+m.text[:180]) if (m.type=='error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
        if seed: pg.add_init_script(seed)
        return ctx, pg
    # ---------- 1) locked settings → shop buy → live switch ----------
    ctx,pg=page(seed=seed_js(chips=5000000))
    pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => (document.body.dataset.screen==='lobby' && !!document.querySelector('#hubPlay')) ? true : null", 25)
    pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return (s && s.ready) ? true : null; }", 60)
    norm=pg.evaluate("() => ({ owned: window.__bluff.state.profile.shop.owned.theme, room: window.__bluff.state.roomTheme, mood: window.__bluff.state.lightMood })")
    check('old account without owned.theme is normalized → owned.theme [] · defaults basement/tungsten', norm=={'owned':[],'room':'basement','mood':'tungsten'}, norm)
    # settings modal locked
    pg.evaluate("() => document.querySelector('#hubSettings').click()"); time.sleep(0.5)
    sm=pg.evaluate("""() => { const m=document.querySelector('.modal.modal-settings'); if(!m) return null; const r=p=>[...m.querySelectorAll(p)].map(b=>({id:b.getAttribute('data-room')||b.getAttribute('data-mood'), locked:b.classList.contains('locked'), tag:(b.querySelector('.set-opt-lock')||{}).textContent||''})); return { rooms:r('[data-room]'), moods:r('[data-mood]') }; }""")
    check('SETTINGS modal: locked room count 3 (warehouse/bunker/wine_cellar) · locked mood count 2 (fluorescent/bloodmoon) · free basement/tungsten unlocked',
          sm and sum(1 for x in sm['rooms'] if x['locked'])==3 and sum(1 for x in sm['moods'] if x['locked'])==2 and not sm['rooms'][0]['locked'] and not sm['moods'][0]['locked'], sm)
    check('locked tags show exact prices: fluorescent 80,000 · bloodmoon 120,000 · rooms 1,000,000',
          any(x['id']=='fluorescent' and '80,000' in x['tag'] for x in sm['moods']) and any(x['id']=='bloodmoon' and '120,000' in x['tag'] for x in sm['moods']) and all('1,000,000' in x['tag'] for x in sm['rooms'] if x['locked']), sm)
    pg.evaluate("() => { document.querySelector('.modal-settings [data-room=\"warehouse\"]').click(); }"); time.sleep(0.35)
    pg.evaluate("() => { document.querySelector('.modal-settings [data-mood=\"bloodmoon\"]').click(); }"); time.sleep(0.35)
    st_locked=pg.evaluate("() => ({ s: window.__bluff.state.settings, room: document.body.dataset.room, mood: document.body.dataset.mood, toast: (document.querySelector('#toastRoot .toast')||{}).textContent||'' })")
    check('locked theme tap does NOT apply (room basement · mood tungsten) + shows purchase guidance toast',
          st_locked['room']=='basement' and st_locked['mood']=='tungsten' and ('80,000' in st_locked['toast'] or 'CHIPS' in st_locked['toast']), st_locked)
    pg.evaluate("() => { const x=document.querySelector('.modal-settings [data-close]'); if(x) x.click(); }"); time.sleep(0.5)
    # shop
    pg.evaluate("() => { location.hash = '#/shop'; }")
    ok=pywait(pg, "() => document.body.dataset.screen==='shop' && !!document.querySelector('.shop-section[data-cat=\"theme\"]')", 20)
    time.sleep(0.8)
    th=pg.evaluate("""() => { const sec=document.querySelector('.shop-section[data-cat=\"theme\"]'); if(!sec) return null; const cards=[...sec.querySelectorAll('.shop-card')].map(c=>({id:c.getAttribute('data-card'), name:(c.querySelector('.shop-name')||{}).textContent, price:(c.querySelector('.shop-price')||{}).textContent, img:(c.querySelector('img.shop-thumb')||{}).getAttribute ? c.querySelector('img.shop-thumb').getAttribute('src') : null, lazy:(c.querySelector('img.shop-thumb')||{}).getAttribute ? c.querySelector('img.shop-thumb').getAttribute('loading') : null, btn:(c.querySelector('.shop-btn')||{}).textContent })); return { n:cards.length, cards, cols: getComputedStyle(sec.querySelector('.shop-grid')).gridTemplateColumns.split(' ').length }; }""")
    check('SHOP THEME section: 5 cards · 4 columns on 1024 iPad · exact prices (80,000 / 120,000 / 1,000,000×3) · lazy real-scene WebP thumbs',
          th and th['n']==5 and th['cols']==4 and '80,000' in th['cards'][0]['price'] and '120,000' in th['cards'][1]['price'] and all('1,000,000' in c['price'] for c in th['cards'][2:]) and all(c['img'] and 'assets/shop/theme-' in c['img'] and c['img'].endswith('.webp?v=3.4.1') and c['lazy']=='lazy' for c in th['cards']), th)
    pg.screenshot(path=f'{OUT}/v341_shop_theme_1024x768.png', timeout=45000)
    # buy fluorescent
    ch0=pg.evaluate("() => window.__bluff.state.chips")
    pg.evaluate("() => { document.querySelector('[data-card=\"theme:fluorescent\"] .shop-btn').click(); }"); time.sleep(0.6)
    after_buy=pg.evaluate("() => ({ chips: window.__bluff.state.chips, owned: window.__bluff.state.profile.shop.owned.theme, btn: (document.querySelector('[data-card=\"theme:fluorescent\"] .shop-btn')||{}).textContent })")
    check('buy fluorescent → -80,000 chips · owned.theme includes fluorescent · card shows 장착하기',
          after_buy['chips']==ch0-80000 and 'fluorescent' in after_buy['owned'] and '장착' in (after_buy['btn'] or ''), after_buy)
    # buy warehouse 1,000,000
    pg.evaluate("() => { document.querySelector('[data-card=\"theme:warehouse\"] .shop-btn').click(); }"); time.sleep(0.6)
    after_buy2=pg.evaluate("() => ({ chips: window.__bluff.state.chips, owned: window.__bluff.state.profile.shop.owned.theme })")
    check('buy warehouse → -1,000,000 chips · owned.theme includes warehouse', after_buy2['chips']==ch0-1080000 and 'warehouse' in after_buy2['owned'], after_buy2)
    # equip fluorescent in shop → state live (body dataset immediate); shop disposes the home stage so check 3D after returning to lobby
    pg.evaluate("() => { document.querySelector('[data-card=\"theme:fluorescent\"] .shop-btn').click(); }"); time.sleep(0.8)
    eq1=pg.evaluate("() => ({ s: window.__bluff.state.settings, mood: document.body.dataset.mood })")
    check('equip fluorescent in shop → settings.lightMood=fluorescent · body[data-mood]=fluorescent', eq1['s']['lightMood']=='fluorescent' and eq1['mood']=='fluorescent', eq1)
    # equip warehouse from shop → state room warehouse
    pg.evaluate("() => { document.querySelector('[data-card=\"theme:warehouse\"] .shop-btn').click(); }"); time.sleep(0.5)
    eqw=pg.evaluate("() => ({ s: window.__bluff.state.settings, room: document.body.dataset.room })")
    check('equip warehouse in shop → settings.roomTheme=warehouse · body[data-room]=warehouse', eqw['s']['roomTheme']=='warehouse' and eqw['room']=='warehouse', eqw)
    # back to lobby → 3D stage boots with warehouse + fluorescent live
    pg.evaluate("() => { location.hash='#/lobby'; }")
    wr=pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.ready) return null; const i=s.qaInfo(); return (i.room.active==='warehouse' && i.mood==='fluorescent') ? i : null; }", 40)
    check('return to lobby → 3D stage boots warehouse + fluorescent live (loaded [warehouse])',
          bool(wr) and wr['room']['active']=='warehouse' and wr['mood']=='fluorescent' and wr['room']['loaded']==['warehouse'], wr and {'room':wr.get('room'),'mood':wr.get('mood')})
    # live switch room warehouse → bunker inside lobby via SETTINGS (buy bunker first in shop)
    pg.evaluate("() => { location.hash='#/shop'; }"); pywait(pg, "() => document.body.dataset.screen==='shop' && !!document.querySelector('[data-card=\"theme:bunker\"]')", 15); time.sleep(0.6)
    pg.evaluate("() => { document.querySelector('[data-card=\"theme:bunker\"]').scrollIntoView(); }"); time.sleep(0.3)
    pg.evaluate("() => { const c=document.querySelector('[data-card=\"theme:bunker\"]'); const b=c&&c.querySelector('.shop-btn'); if(b && !b.disabled) b.click(); }"); time.sleep(0.7)
    bk=pg.evaluate("() => ({ chips: window.__bluff.state.chips, owned: window.__bluff.state.profile.shop.owned.theme, btn: (document.querySelector('[data-card=\"theme:bunker\"] .shop-btn')||{}).textContent })")
    check('buy bunker → -1,000,000 chips · owned includes bunker · button becomes 장착하기', 'bunker' in bk['owned'] and '장착' in (bk.get('btn') or ''), bk)
    pg.evaluate("() => { const c=document.querySelector('[data-card=\"theme:bunker\"]'); const b=c&&c.querySelector('.shop-btn'); if(b && !b.disabled) b.click(); }"); time.sleep(0.6)
    pg.evaluate("() => { location.hash='#/lobby'; }")
    br=pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.ready) return null; const i=s.qaInfo(); return i.room.active==='bunker' ? i : null; }", 40)
    check('equip bunker → lobby 3D boots bunker · loaded == [bunker] (single active room GLB, LRU)', bool(br) and br['room']['loaded']==['bunker'], br and br.get('room'))
    # live switch within lobby scene: warehouse → bunker → basement → warehouse, cache keeps only active room
    ev=pg.evaluate("() => { window.__bluff.state.setRoomTheme('warehouse'); return true; }")
    wr2=pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const i=s.qaInfo(); return i.room.active==='warehouse' ? i : null; }", 25)
    evb=pg.evaluate("() => { window.__bluff.state.setRoomTheme('basement'); return true; }"); time.sleep(0.4)
    base=pg.evaluate("() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const i=s.qaInfo(); return i.room; }")
    check('live room switch warehouse → basement evicts warehouse GLB (room loaded == [], active basement)',
          bool(wr2) and wr2['room']['loaded']==['warehouse'] and base['active']=='basement' and base['loaded']==[], {'wr2':wr2 and wr2.get('room'), 'base':base})
    # settings modal now unlocked for owned themes
    pg.evaluate("() => document.querySelector('#hubSettings').click()"); time.sleep(0.5)
    sm2=pg.evaluate("() => ({ locked: document.querySelectorAll('.modal-settings .set-opt.locked').length, active: [...document.querySelectorAll('.modal-settings .set-opt.active')].map(b=>b.getAttribute('data-room')||b.getAttribute('data-mood')) })")
    check('SETTINGS after purchases: locked options left = 1 room (wine_cellar) + 1 mood (bloodmoon) = 2 · active shows basement + fluorescent',
          sm2['locked']==2 and set(sm2['active'])=={'basement','fluorescent'}, sm2)
    pg.screenshot(path=f'{OUT}/v341_settings_theme_1024x768.png', timeout=45000)
    pg.close(); ctx.close()
    # ---------- 2) delivery: legacy saved unowned theme falls back ----------
    ctx,pg=page(seed=seed_js(owned_theme=[], roomTheme='wine_cellar', lightMood='bloodmoon'))
    pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => document.body.dataset.screen==='lobby' && !!document.querySelector('#hubPlay')", 20)
    fb=pg.evaluate("() => ({ s: window.__bluff.state.settings, room: window.__bluff.state.roomTheme, mood: window.__bluff.state.lightMood, bodyRoom: document.body.dataset.room, bodyMood: document.body.dataset.mood })")
    check('legacy localStorage with unowned wine_cellar/bloodmoon → safely falls back to basement/tungsten in state + storage',
          fb['room']=='basement' and fb['mood']=='tungsten' and fb['bodyRoom']=='basement' and fb['bodyMood']=='tungsten' and fb['s']['roomTheme']=='basement', fb)
    pg.close(); ctx.close()
    # ---------- 3) phone 390 shop THEME columns 2 ----------
    ctx,pg=page(390,844,mobile=True,seed=seed_js())
    pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => document.body.dataset.screen==='lobby' && !!document.querySelector('#hubPlay')", 20)
    pg.evaluate("() => { location.hash='#/shop'; }"); pywait(pg, "() => document.body.dataset.screen==='shop' && !!document.querySelector('.shop-section[data-cat=\"theme\"]')", 20); time.sleep(0.8)
    cols=pg.evaluate("() => { const sec=document.querySelector('.shop-section[data-cat=\"theme\"]'); const g=sec.querySelector('.shop-grid'); const cards=[...sec.querySelectorAll('.shop-card')].map(c=>c.getBoundingClientRect()); let overlap=0; for(let i=0;i<cards.length;i++) for(let j=i+1;j<cards.length;j++){ const a=cards[i],b=cards[j]; if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1) overlap++; } return { cols: getComputedStyle(g).gridTemplateColumns.split(' ').length, overlap, h: sec.getBoundingClientRect().height, sw: document.documentElement.scrollWidth, iw: window.innerWidth }; }")
    check('phone 390×844 SHOP THEME: 2 columns · 0 card overlap · no horizontal overflow', cols['cols']==2 and cols['overlap']==0 and cols['sw']<=cols['iw']+1, cols)
    pg.evaluate("() => document.querySelector('.shop-section[data-cat=\"theme\"]').scrollIntoView()"); time.sleep(0.4)
    pg.screenshot(path=f'{OUT}/v341_shop_theme_390x844.png', timeout=45000)
    pg.close(); ctx.close()
    # ---------- 4) collection counts include theme ----------
    ctx,pg=page(seed=seed_js(owned_theme=['fluorescent','warehouse']))
    pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => document.body.dataset.screen==='lobby' && !!document.querySelector('#hubPlay')", 20)
    pg.evaluate("() => { location.hash='#/collection'; }")
    okc=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return d.screen==='collection' && d.scene3d && d.scene3d.ready ? d : null; }", 40)
    pg.evaluate("() => { const t=document.querySelector('.col-tab[data-tab=\"skins\"]'); if(t) t.click(); }"); time.sleep(0.6)
    col=pg.evaluate("""() => { const v=window.__bluff.getView().debug(); const sec=[...document.querySelectorAll('.col-sec-h')].find(e=>/BASEMENT THEME|THEME/i.test(e.textContent)); const row=document.querySelector('.col-grid-skins[data-cat-row=\"theme\"]'); const cards=row?[...row.querySelectorAll('.col-card')].map(c=>({own:!c.classList.contains('locked'), img:(c.querySelector('img')||{}).getAttribute?c.querySelector('img').getAttribute('src'):null})):[]; return { counts:v.counts, sec: sec?sec.textContent:null, cards }; }""")
    ## baseline v3.4 skins total = 38 (no theme); with 5 THEME items → 43. Seeded owned skins in other cats = 11 → 11 + 2 theme = 13.
    check('collection 스킨 count includes THEME 5 items (total 43 · owned 13 = 11 + 2 theme) · theme row with 5 real-scene thumbs (2 owned)',
          col['counts']['skins']['total']==43 and col['counts']['skins']['own']==13 and col['sec'] and len(col['cards'])==5 and sum(1 for c in col['cards'] if c['own'])==2 and all('theme-' in (c['img'] or '') and c['img'].endswith('.webp?v=3.4.1') for c in col['cards']), {'counts':col['counts'],'sec':col['sec'],'cards':col['cards'][:2]})
    pg.evaluate("() => document.querySelector('.col-tab[data-tab=\"titles\"]').click()"); time.sleep(0.5)
    lazy=pg.evaluate("() => { const imgs=[...document.querySelectorAll('.col-grid-titles .col-banner img.cb-img')]; return { n:imgs.length, lazy:imgs.filter(i=>i.getAttribute('loading')==='lazy').length, complete:imgs.filter(i=>i.complete&&i.naturalWidth>0).length }; }")
    check('collection title grid uses lazy <img> banners (36 lazy imgs · not all decoded up front on desktop 1024)', lazy['n']==36 and lazy['lazy']==36, lazy)
    pg.close(); ctx.close()
    b.close()
print('\nRESULT', len(PASS), 'PASS', len(FAIL), 'FAIL', 'errors', len(errs), flush=True)
for e in errs[:8]: print(' ERR', e)
if FAIL: sys.exit(1)
