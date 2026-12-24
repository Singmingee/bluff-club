# v3.4.1 #38202 — phone / iPad supply crate & overlay overlap sweep (solo 3D)
#   states: crate waiting · opening · dealing(badge+tooltip) · 8/8 offer panel · item confirm card · ROUND intro banner
#   viewports: 390x844 · 360x780 · 1024x768 · 768x1024
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9344; OUT=f'{ROOT}/screenshots/v341'; os.makedirs(OUT, exist_ok=True)
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT)); threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
PASS=[]; FAIL=[]; ERRS=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:340] if extra!='' else ''), flush=True)
    (PASS if cond else FAIL).append(name)
def seed_js(room='basement', mood='tungsten'):
    owned={'title':['rookie','deadeye'],'finish':['gunmetal'],'crt':['emerald'],'mask':['gas_black'],'gunmodel':['base'],'cardskin':['classic'],'emote':['basic'],'itemskin':['saw_rusted'],'theme':['fluorescent','bloodmoon','warehouse','bunker','wine_cellar']}
    eq={'title':'deadeye','finish':'gunmetal','crt':'emerald','mask':'gas_black','gunmodel':'base','cardskin':'classic','emote':'basic','itemskin':{'saw':'saw_rusted'}}
    prof={'nickname':'승민','username':'Singmingee','chips':777777,'bestChips':9999,'streak':0,'bestStreak':0,'lastDaily':None,'lastBailout':0,'muted':True,'wildOn':True,'difficulty':'normal','pace':'normal','ante':250,'tableTier':'normal','diffCleared':{'easy':True,'normal':True,'hard':True},'history':[],'stats':{},'lbMe':{'net':0,'wins':0,'played':0},'bank':0,'bankLog':[],'minigame':{'day':None,'used':0},'lastRoomPass':'','dailyChallenge':{'lastDay':None,'totalClears':0,'lastReward':0},'shop':{'owned':owned,'equipped':eq},'settings':{'autoOpenCrate':False,'roomTheme':room,'lightMood':mood},'jackpot':{'lastFree':None,'tickets':{'spin':0,'skin':0,'discount':0,'minigame':0},'lossStreak':0,'totalSpins':0,'bestWin':0,'lastResult':None},'updatedAt':123}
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
        except Exception as e: last='ERR '+str(e)[:120]
        time.sleep(every)
    return last
def shot(pg, name):
    for _ in range(4):
        try: pg.screenshot(path=f'{OUT}/{name}', timeout=60000); return True
        except Exception: time.sleep(0.8)
    return False
RECTS_JS = """() => {
  const sels = ['.gbar > *', '.bs3d-meta', '.bs3d-side', '.bs3d-sides', '.bs3d-bottom', '.bs3d-crate', '#bs3dSubtitle', '#bs3dTip', '#bs3dPrompt', '#bs3dItemConfirm', '#bs3dCancel', '.bs-over-card', '.bs-offer-card', '.bs3d-actions'];
  const out = [];
  for (const sel of sels) for (const el of document.querySelectorAll(sel)) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (parseFloat(cs.opacity) === 0 && !(el.classList.contains('show'))) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    out.push({ sel, cls: el.className, id: el.id || '', x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom), el });
  }
  const overlaps = [];
  const overlapsAll = [];
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const a = out[i], b = out[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const ix = Math.min(a.r, b.r) - Math.max(a.x, b.x), iy = Math.min(a.b, b.b) - Math.max(a.y, b.y);
    if (ix > 2 && iy > 2) overlapsAll.push({ a: a.sel + (a.id ? '#' + a.id : ''), b: b.sel + (b.id ? '#' + b.id : ''), ix: Math.round(ix), iy: Math.round(iy) });
  }
  return { rects: out.map(({ el, ...x }) => x), overlaps: overlapsAll, vw: innerWidth, vh: innerHeight };
}"""
def run_vp(b, w, h, tag):
    print(f'== overlay sweep {w}x{h} ==', flush=True)
    mobile = w <= 540
    ctx=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=mobile,has_touch=mobile)
    pg=ctx.new_page(); pg.set_default_timeout(35000)
    pg.on('pageerror', lambda e: ERRS.append(f'[{tag}] '+str(e)[:180]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: ERRS.append(f'[{tag}] '+m.text[:160]) if (m.type=='error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    pg.add_init_script(seed_js())
    pg.goto(BASE+'?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    rdy=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 90, 0.1)
    if not rdy: check(f'{tag} solo scene ready', False); pg.close(); ctx.close(); return
    # deterministic playable state
    PLAY = "() => window.__bluff.getView().qaState({ round:1, maxHp:2, hp:{player:2,dealer:2}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L','B'], remaining:{live:2,blank:2}, comp:{live:2,blank:2}, items:{magnifier:1,saw:1,drink:1,charge:1}, itemSlots:['magnifier','saw','drink','charge',null,null,null,null], ditems:{cuffs:1,phone:1}, dealerSlots:['cuffs','phone',null,null,null,null,null,null] })"
    pg.evaluate(PLAY); time.sleep(0.9)
    # ---------- S1 crate waiting ----------
    pg.evaluate("() => { const v=window.__bluff.getView(); v.qaState({phase:'reload', busy:true, tension:false}); v.qaCrate(); v.qaShowCrateHint(); }")
    time.sleep(1.4)
    s1=pg.evaluate(RECTS_JS)
    # ---------- S2 crate opening ----------
    pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle'); if(el) el.classList.remove('show'); window.__bluff.getView().qaCrateOpen(); }")
    time.sleep(0.3)
    s2=pg.evaluate(RECTS_JS)
    shot(pg, f'v341_crate_{tag}_opening.png')
    # ---------- S3 dealing + crate tooltip ----------
    SHOW_TIP = """() => { const el=document.querySelector('#bs3dSubtitle'); if(el){ el.classList.remove('show'); el.style.display='none'; } const tip=document.querySelector('#bs3dTip'); if(tip){ tip.innerHTML='<b>보급 상자</b><span>재장전마다 열려 새 도구를</span><span>테이블 격자 칸에 나눠 준다.</span>'; tip.style.left='50%'; tip.style.top='auto'; tip.classList.add('show'); } return true; }"""
    pg.evaluate(SHOW_TIP); time.sleep(0.15); pg.evaluate(SHOW_TIP); time.sleep(0.12)
    s3=pg.evaluate(RECTS_JS)
    shot(pg, f'v341_crate_{tag}_dealing.png')
    # ---------- S4 8/8 offer panel ----------
    pg.evaluate("() => { const tip=document.querySelector('#bs3dTip'); if(tip) tip.classList.remove('show'); const v=window.__bluff.getView(); v.qaState({phase:'player', busy:false, tension:false, turn:'player', itemSlots:['magnifier','saw','drink','charge','cuffs','phone','invert','pill'], items:{magnifier:1,saw:1,drink:1,charge:1,cuffs:1,phone:1,invert:1,pill:1}}); v.qaOffer('steal'); }")
    time.sleep(0.7)
    s4=pg.evaluate(RECTS_JS)
    shot(pg, f'v341_offer_{tag}.png')
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"offer-skip\"]'); if(b) b.click(); }"); time.sleep(0.4)
    # ---------- S5 item confirm card ----------
    pg.evaluate(PLAY); time.sleep(0.4)
    pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle'); if(el){ el.classList.remove('show'); el.classList.remove('crate-hint'); el.style.display='none'; } const tip=document.querySelector('#bs3dTip'); if(tip){ tip.classList.remove('show'); tip.style.display='none'; } return true; }")
    pg.evaluate("() => { const b=document.querySelector('.bs3d .bs-item[data-item]'); if(b) b.click(); }"); time.sleep(0.55)
    s5=pg.evaluate(RECTS_JS)
    shot(pg, f'v341_confirm_{tag}.png')
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-cancel\"]'); if(b) b.click(); }"); time.sleep(0.3)
    s6 = None
    pg.close(); ctx.close()

    def offs(s): return [o for o in s['overlaps'] if not ({o['a'], o['b']} <= {'.bs3d-side', '.bs3d-sides'})]
    # key rules per viewport
    phone = (w <= 540)
    # S1: crate badge must not overlap meta/sides/gbar; subtitle must not overlap bottom rail
    bad1=[o for o in s1['overlaps'] if 'bs3d-crate' in (o['a']+o['b']) or 'Subtitle' in (o['a']+o['b']) or 'bs3d-bottom' in (o['a']+o['b'])]
    check(f'{tag} crate waiting: badge/subtitle do not overlap HUD (badge=top strip, subtitle clear of rail)', len(bad1)==0 and any(r['id']=='bs3dSubtitle' or 'subtitle' in r['cls'] for r in s1['rects']), {'bad':bad1,'crate':[r for r in s1['rects'] if 'crate' in r['cls']],'sub':[r for r in s1['rects'] if 'subtitle' in r['cls']],'bottom':[r for r in s1['rects'] if r['sel']=='.bs3d-bottom']})
    bad2=[o for o in s2['overlaps'] if 'bs3d-crate' in (o['a']+o['b'])]
    check(f'{tag} crate opening: badge stays in its own top slot (0 overlap)', len(bad2)==0, bad2)
    bad3=[o for o in s3['overlaps'] if any(k in (o['a']+o['b']) for k in ('bs3d-crate','bs3d-bottom','bs3dTip','bs3d-meta','bs3d-side'))]
    tip_r=[r for r in s3['rects'] if r['sel']=='#bs3dTip']
    bot_r=[r for r in s3['rects'] if r['sel']=='.bs3d-bottom']
    gap = (bot_r[0]['y'] - tip_r[0]['b']) if (tip_r and bot_r) else None
    check(f'{tag} dealing: crate tooltip clear of tool rail & badge (gap={gap}px, ≥16 on phone) · 0 overlap among crate/tip/HUD',
          bool(tip_r) and len(bad3)==0 and (not phone or (gap is not None and gap>=16)), {'bad':bad3,'tip':tip_r,'bottom':bot_r,'gap':gap})
    off_r=[r for r in s4['rects'] if 'offer-card' in r['cls']]
    off_ok = bool(off_r) and off_r[0]['x']>=0 and off_r[0]['y']>=0 and off_r[0]['r']<=w+1 and off_r[0]['b']<=h+1
    btn_in=pg if False else True
    check(f'{tag} 8/8 offer panel fits viewport (within bounds) · card {off_r[0]["w"] if off_r else "?"}×{off_r[0]["h"] if off_r else "?"}', off_ok, off_r)
    conf_r=[r for r in s5['rects'] if r['sel']=='#bs3dItemConfirm']
    bot5=[r for r in s5['rects'] if r['sel']=='.bs3d-bottom']
    gap5=(bot5[0]['y']-conf_r[0]['b']) if (conf_r and bot5) else None
    bad5=[o for o in s5['overlaps'] if any(k in (o['a']+o['b']) for k in ('bs3dItemConfirm','bs3d-bottom','bs3d-crate'))]
    check(f'{tag} item confirm card: visible · clear of tool rail (gap={gap5}px) · 0 overlap', bool(conf_r) and len(bad5)==0 and (not phone or (gap5 is not None and gap5>=12)), {'conf':conf_r,'bottom':bot5,'gap':gap5,'bad':bad5})
    return s1,s2,s3,s4,s5,s6


def run_round_intro(b, w, h, tag):
    mobile = w <= 540
    ctx=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=mobile,has_touch=mobile)
    pg=ctx.new_page(); pg.set_default_timeout(35000)
    pg.on('pageerror', lambda e: ERRS.append(f'[{tag}-intro] '+str(e)[:180]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: ERRS.append(f'[{tag}-intro] '+m.text[:160]) if (m.type=='error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    pg.add_init_script(seed_js())
    pg.goto(BASE+'?net=local#/buckshot?ante=250', wait_until='domcontentloaded')
    ok=pywait(pg, "() => document.querySelector('[data-act=\"start\"]') ? true : null", 30, 0.1)
    if ok: pg.evaluate("() => { const b=document.querySelector('[data-act=\"start\"]'); if(b) b.click(); }")
    res=None; t0=time.time(); last=None
    while time.time()-t0<12:
        st=pg.evaluate("() => { const c=document.querySelector('.bs-over.intro .bs-over-card'); if(!c) return null; const cs=getComputedStyle(c); const r=c.getBoundingClientRect(); return { op:+cs.opacity, x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height), r:Math.round(r.right), b:Math.round(r.bottom), title:(c.querySelector('.bs-over-title')||{}).textContent||'' }; }")
        if st and st['op'] > 0.5: res=st; break
        last=st; time.sleep(0.05)
    shot(pg, f'v341_round_intro_{tag}.png')
    fit = bool(res) and res['x']>=0 and res['y']>=0 and res['r']<=w+1 and res['b']<=h+1
    check(f'{tag} ROUND intro banner fits viewport & readable', fit, res or last)
    pg.close(); ctx.close()

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    VPS=[(390,844,'phone_390x844'),(360,780,'phone_360x780'),(1024,768,'ipad_1024x768'),(768,1024,'ipad_768x1024')]
    only=[x.strip() for x in os.environ.get('VPS_ONLY','').split(',') if x.strip()]
    for (w,h,tag) in VPS:
        if only and tag not in only: continue
        try: run_vp(b,w,h,tag)
        except Exception as e:
            import traceback; traceback.print_exc(); check(f'{tag} sweep', False, str(e)[:160])
        try: run_round_intro(b,w,h,tag)
        except Exception as e:
            import traceback; traceback.print_exc(); check(f'{tag} round intro', False, str(e)[:160])
    b.close()
print('\nRESULT', len(PASS), 'PASS', len(FAIL), 'FAIL', 'errors', len(ERRS), flush=True)
for e in ERRS[:8]: print(' ERR', e)
sys.exit(1 if FAIL or ERRS else 0)
