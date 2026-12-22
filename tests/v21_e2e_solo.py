# BLUFF CLUB v2.1 SOLO E2E — shell reveal, grid lock, center circle fit, two-step items, steal pick,
# self-aim tremor, dealer fall/rise/KO, R1/R2/R3 items & HP, R3 blackout + defibrillator revive, CRT, shop.
import os, threading, http.server, socketserver, functools, json, sys
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=8991; OUT='/workspace/bluff-club/tests/tmp'
os.makedirs(OUT, exist_ok=True)
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()

FAILS=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+((' :: '+str(extra)) if extra!='' else ''), flush=True)
    if not cond: FAILS.append(name)
def shot(pg, path):
    for i in range(3):
        try: pg.screenshot(path=path, timeout=20000); return
        except Exception as e: pg.wait_for_timeout(400)

def dbg(pg): return pg.evaluate("window.__bluff.getView().debug()")
def scene_eval(pg, js): return pg.evaluate("(() => { const s = window.__BS_SCENES__.at(-1); if(!s) return null; return ("+js+")(s); })()")

def screen_of_pickable(pg, key=None, owner=None, idx=0):
    return pg.evaluate("""([key, owner, idx]) => {
      const s = window.__BS_SCENES__.at(-1); if(!s) return null;
      const r = s.renderer.domElement.getBoundingClientRect();
      // s.pickables holds ONLY the player's own items — opponent/dealer tray props live in s.trayGroups
      const src = (owner && owner !== 'player') ? s.trayGroups : (s.pickables && s.pickables.length ? s.pickables : s.trayGroups);
      const list = (src || []).filter(g => g && (!owner || g.userData.tipOwner === owner) && (!key || g.userData.itemKey === key));
      const g = list[idx]; if(!g) return null;
      g.updateMatrixWorld(true); const p = g.position.clone(); p.y += 0.05; p.project(s.camera);
      return { x: r.left + (p.x*0.5+0.5)*r.width, y: r.top + (-p.y*0.5+0.5)*r.height, key: g.userData.itemKey, owner: g.userData.tipOwner };
    }""", [key, owner, idx])

def click_pickable(pg, key=None, owner=None, idx=0):
    p = screen_of_pickable(pg, key, owner, idx)
    if not p: return False
    pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(120)
    pg.mouse.click(p['x'], p['y']); pg.wait_for_timeout(350)
    return True

def cam_pos(pg):
    return pg.evaluate("window.__BS_SCENES__.at(-1).camera.position.toArray().map(v=>+v.toFixed(4))")

def wait_cam_stable(pg, rounds=18, step=90):
    prev=None
    for _ in range(rounds):
        cur=cam_pos(pg)
        if prev and all(abs(a-b)<0.003 for a,b in zip(cur,prev)): return cur
        prev=cur; pg.wait_for_timeout(step)
    return prev

def click_pickable_stable(pg, key=None, owner=None, idx=0):
    # Hovering a pickable engages the inspect tilt, so the layout shifts while the camera glides.
    # Hover → wait for the camera to settle → re-project → click exactly what is now under the cursor.
    getp = lambda: screen_of_pickable(pg, key, owner, idx)
    p = getp()
    if not p: return False
    pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(120)
    for _ in range(5):
        wait_cam_stable(pg)
        p2 = getp()
        if not p2: return False
        if abs(p2['x']-p['x']) < 2 and abs(p2['y']-p['y']) < 2:
            p = p2; break
        p = p2
        pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(100)
    pg.mouse.click(p['x'], p['y']); pg.wait_for_timeout(350)
    return True

def usable_pickable(pg):    return pg.evaluate("""() => {
      const s = window.__BS_SCENES__.at(-1); const d = window.__bluff.getView().debug();
      for (let i = 0; i < s.pickables.length; i++) {
        const k = s.pickables[i].userData.itemKey;
        if (!(d.items[k] > 0)) continue;
        if (k === 'magnifier' && d.peeked) continue;
        if (k === 'cuffs' && d.cuffed) continue;
        if (k === 'saw' && d.sawed) continue;
        if (k === 'charge' && (d.hp.player >= d.maxHp || (d.blackout && d.blackout.player))) continue;
        if (k === 'steal' && !Object.values(d.ditems || {}).some(v => v > 0)) continue;
        return { idx: i, key: k };
      }
      return null;
    }""")

def screen_of_gun(pg):
    return pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const r=s.renderer.domElement.getBoundingClientRect(); const p=s.gunPivot.position.clone(); p.y+=0.08; p.project(s.camera); return {x:r.left+(p.x*0.5+0.5)*r.width, y:r.top+(-p.y*0.5+0.5)*r.height}; }""")

def click_gun_stable(pg):
    # Hovering the gun releases any item-inspect tilt, so settle the camera and re-project before clicking.
    p=screen_of_gun(pg)
    pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(100)
    for _ in range(5):
        wait_cam_stable(pg)
        p2=screen_of_gun(pg)
        if abs(p2['x']-p['x'])<2 and abs(p2['y']-p['y'])<2:
            p=p2; break
        p=p2; pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(100)
    pg.mouse.click(p['x'], p['y'])
    try:
        pg.wait_for_function("[...document.querySelectorAll('.aim-label')].length > 0 || window.__bluff.getView().debug().aimSelect === true", timeout=5000, polling=60)
    except Exception:
        print('NO AIM LABELS after gun click:', scene_eval(pg, "s => ({hover:s.hover&&s.hover.tipKey, aimSel:s.aimSelect, cam:s.camera.position.toArray().map(v=>+v.toFixed(2)), inter: s.state&&s.state.interactive, aim: s.state&&s.state.aim})"), flush=True)
    pg.wait_for_timeout(600)

def wait_player(pg, timeout=30000):
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.phase==='player' && !d.busy && !d.tension; })()", timeout=timeout, polling=120)

def settle_cam(pg, ms=2600):
    # wait for the inspect-tilt camera to glide back to the seated view so projections are accurate
    pg.wait_for_timeout(ms)
    prev=None
    for _ in range(30):
        cur=pg.evaluate("window.__BS_SCENES__.at(-1).camera.position.toArray().map(v=>+v.toFixed(3))")
        if prev and all(abs(a-b)<0.004 for a,b in zip(cur,prev)): return cur
        prev=cur; pg.wait_for_timeout(220)
    return prev

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog'],env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768}); pg=ctx.new_page(); pg.set_default_timeout(30000)
    errs=[]
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:400]), print('!! PAGEERR', str(e)[:600], flush=True)))
    pg.on('console', lambda m: (errs.append('CON '+m.text[:300]), print('!! CONSOLE-ERR', m.text[:300], flush=True)) if m.type=='error' else None)
    pg.on('requestfailed', lambda r: print('!! REQFAIL', r.url, r.failure, flush=True))
    pg.add_init_script("localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.1'); window.__BLUFF_QA__={skippedGlide:true, speed:1};")
    pg.goto(f'http://127.0.0.1:{PORT}/?net=local#/lobby', wait_until='domcontentloaded')
    pg.wait_for_selector('#hubPlay', timeout=30000); pg.wait_for_timeout(1000)
    shot(pg, f'{OUT}/v21-home.png')
    print('=== HOME OK ===', flush=True)
    # waiver
    box=pg.evaluate("(()=>{const e=document.querySelector('#hubPlay'); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};})()")
    pg.mouse.click(box['x'], box['y'])
    pg.wait_for_function("location.hash.startsWith('#/play')", timeout=30000, polling=150)
    pg.wait_for_selector('[data-act="start"]', timeout=8000); pg.wait_for_timeout(700)
    shot(pg, f'{OUT}/v21-waiver.png')
    txt = pg.evaluate("document.querySelector('.wv-rules-mini').textContent")
    check('waiver rules show R1 도구 2 / R2 도구 3 / R3 HP 6', ('R1' in txt and '도구 2' in txt and '도구 3' in txt and 'HP 6' in txt), txt[:120])
    sb=pg.evaluate("(()=>{const e=document.querySelector('[data-act=start]'); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2, disabled:!!e.disabled};})()")
    pg.mouse.click(sb['x'], sb['y'])
    pg.wait_for_function("location.hash.startsWith('#/buckshot')", timeout=30000, polling=150)
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v&&v.debug&&v.debug().scene3d && v.debug().scene3d.ready===true; })()", timeout=30000, polling=150)
    print('=== R1 scene ready; phase', dbg(pg)['phase'], flush=True)
    pg.evaluate("(() => { const c=document.querySelector('.bs3d-canvas'); if(c){ c.addEventListener('webglcontextlost', e=>console.error('WEBGL CONTEXT LOST')); c.addEventListener('webglcontextrestored', e=>console.error('WEBGL CONTEXT RESTORED')); } })()")

    # ---- 1) SHELL REVEAL ----
    pg.wait_for_function("window.__bluff.getView().debug().phase==='reload'", timeout=10000, polling=80)
    pg.wait_for_timeout(500)
    rev = scene_eval(pg, "s => s.getRevealInfo ? s.getRevealInfo() : null")
    sub = pg.evaluate("(()=>{const e=document.querySelector('#bs3dSubtitle'); return {txt:e.textContent, cls:e.className, op:getComputedStyle(e).opacity};})()")
    print('reveal info:', rev, 'subtitle:', sub, flush=True)
    check('shell reveal timeline active during reload', bool(rev and rev['active']), rev)
    check('shell reveal subtitle shows 실탄 N발 · 공탄 M발', ('실탄' in sub['txt'] and '공탄' in sub['txt'] and 'show' in sub['cls']), sub)
    shot(pg, f'{OUT}/v21-shell-reveal.png')
    wait_player(pg, 40000)
    settle_cam(pg)
    d=dbg(pg)
    print('R1 player:', json.dumps({k:d[k] for k in ['phase','round','hp','maxHp','shells','items','ditems']}, ensure_ascii=False)[:400], flush=True)

    # ---- 2) R1 items (2 each) & grid lock & shotgun inside circle ----
    tot_p=sum(d['items'].values()); tot_d=sum(d['ditems'].values())
    check('R1 deals 2 items to player', tot_p==2, d['items'])
    check('R1 deals 2 items to dealer', tot_d==2, d['ditems'])
    check('R1 maxHp is 2', d['maxHp']==2, d['maxHp'])
    geom = scene_eval(pg, """s => {
      const g = s.gun; g.updateMatrixWorld(true);
      let mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9];
      g.traverse(o=>{ if(!o.isMesh||!o.visible) return; if(!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb=o.geometry.boundingBox; const e=o.matrixWorld.elements;
        for(const x of [bb.min.x,bb.max.x]) for(const y of [bb.min.y,bb.max.y]) for(const z of [bb.min.z,bb.max.z]) {
          const wx=e[0]*x+e[4]*y+e[8]*z+e[12], wy=e[1]*x+e[5]*y+e[9]*z+e[13], wz=e[2]*x+e[6]*y+e[10]*z+e[14];
          mn[0]=Math.min(mn[0],wx); mx[0]=Math.max(mx[0],wx); mn[1]=Math.min(mn[1],wy); mx[1]=Math.max(mx[1],wy); mn[2]=Math.min(mn[2],wz); mx[2]=Math.max(mx[2],wz); }});
      const cz = -0.0567; let maxR = 0; let minZ = 1e9, maxZ = -1e9;
      for (const x of [mn[0], mx[0]]) for (const z of [mn[2], mx[2]]) { maxR = Math.max(maxR, Math.hypot(x, z - cz)); }
      return { min: mn.map(v=>+v.toFixed(3)), max: mx.map(v=>+v.toFixed(3)), maxR:+maxR.toFixed(3), grid: !!(s.gridOverlay && s.gridOverlay.visible), gridTex: !!(s.gridTexture && s.gridTexture.image), cellR: 0.56 };
    }""")
    print('gun/grid geom:', geom, flush=True)
    check('shotgun fully inside the 0.56m centre circle (no line crossing)', geom['maxR'] <= 0.555, geom)
    check('gun rests above the mat (y>=0)', geom['min'][1] >= 0.0, geom['min'])
    check('white grid overlay exists and is visible', geom['grid'] and geom['gridTex'], geom)
    shot(pg, f'{OUT}/v21-r1.png')

    # ---- 3) two-step item activation ----
    up = usable_pickable(pg)
    print('usable pickable:', up, flush=True)
    sel_key = up['key'] if up else None
    click_pickable_stable(pg, idx=(up['idx'] if up else 0))
    d1=dbg(pg)
    conf = pg.evaluate("(()=>{const e=document.querySelector('#bs3dItemConfirm'); return {show:e.classList.contains('show'), txt:e.textContent, btn:!!e.querySelector('[data-act=item-use]'), cancel:!!e.querySelector('[data-act=item-cancel]')};})()")
    print('tap1:', d1['selectedItem'], conf, flush=True)
    check('tap 1 selects item WITHOUT consuming it', d1['selectedItem']==sel_key and d1['items'][sel_key] > 0, (d1['selectedItem'], d1['items']))
    check('confirm panel shows name/desc + 사용/취소 buttons', conf['show'] and conf['btn'] and conf['cancel'] and '사용' in conf['txt'], conf)
    tip = pg.evaluate("document.querySelector('#bs3dTip').className")
    check('hover tooltip yields to confirm panel', 'show' not in tip, tip)
    shot(pg, f'{OUT}/v21-item-confirm.png')
    # cancel first
    pg.click('[data-act="item-cancel"]'); pg.wait_for_timeout(250)
    d2=dbg(pg); check('취소 clears selection without consuming', d2['selectedItem'] is None and d2['items'][sel_key] == d1['items'][sel_key], d2['selectedItem'])
    # select again & use
    up2 = usable_pickable(pg)
    click_pickable_stable(pg, key=sel_key, idx=(up2['idx'] if up2 and up2['key']==sel_key else 0))
    pg.click('[data-act="item-use"]'); pg.wait_for_timeout(400)
    pg.wait_for_function("(() => { const d=window.__bluff.getView().debug(); return !d.busy && d.phase!=='anim'; })()", timeout=15000, polling=100)
    d3=dbg(pg)
    print('after use:', sel_key, '->', d3['items'][sel_key], 'cuffed', d3['cuffed'], 'sawed', d3['sawed'], 'peeked', d3['peeked'], flush=True)
    check('step 2 [사용] executes the item', d3['items'][sel_key] == d1['items'][sel_key] - 1, d3['items'])
    shot(pg, f'{OUT}/v21-after-use.png')

    # ---- 4) steal chip: choose which opponent item to steal ----
    pg.evaluate("window.__bluff.getView().qaState({items:{steal:1}, ditems:{magnifier:1, saw:1, charge:0, drink:0, cuffs:0, invert:0, phone:0}, cuffed:false})")
    pg.wait_for_timeout(600)
    pg.evaluate("window.__bluff.getView().qaState({phase:'player'})")
    wait_player(pg, 15000); settle_cam(pg)
    ok = click_pickable_stable(pg, 'steal', 'player')
    print('steal pickable click:', ok, flush=True)
    pg.wait_for_timeout(300)
    conf2 = pg.evaluate("document.querySelector('#bs3dItemConfirm').textContent")
    check('steal chip selected for confirm', '스틸칩' in (conf2 or ''), conf2)
    pg.click('[data-act="item-use"]'); pg.wait_for_timeout(500)
    mid = dbg(pg)
    steal_pick_flag = scene_eval(pg, "s => !!s.stealPick")
    cancel_vis = pg.evaluate("document.querySelector('#bs3dCancel').classList.contains('show')")
    sub2 = pg.evaluate("document.querySelector('#bs3dSubtitle').textContent")
    print('steal mode:', mid['stealMode'], steal_pick_flag, cancel_vis, sub2, flush=True)
    check('steal enters pick mode (opponent items highlighted, 취소 shown, subtitle)', mid['stealMode'] and steal_pick_flag and cancel_vis and '상대 아이템' in sub2, (mid['stealMode'], steal_pick_flag, cancel_vis, sub2))
    shot(pg, f'{OUT}/v21-steal-pick.png')
    # tap opponent SAW item specifically (opp items never tilt the camera; settle + re-project before clicking)
    ok = click_pickable_stable(pg, 'saw', 'opp')
    print('steal opp click:', ok, flush=True)
    pg.wait_for_timeout(400)
    pg.wait_for_function("(() => { const d=window.__bluff.getView().debug(); return !d.busy && d.phase!=='anim'; })()", timeout=15000, polling=100)
    d4 = dbg(pg)
    print('after steal saw:', json.dumps({k:d4.get(k) for k in ('sawed','items','ditems','stealMode')}, ensure_ascii=False), flush=True)
    check('tapping the chosen opponent item steals THAT exact item (saw → sawed, magnifier untouched)', d4['sawed'] is True and d4['ditems']['magnifier'] == 1 and d4['ditems']['saw'] == 0 and d4['items']['steal'] == 0, (d4['sawed'], d4['ditems'], d4['items']))

    # ---- 5) aim labels + self-aim tremor ----
    pg.evaluate("window.__bluff.getView().qaState({shells:['B','L'], remaining:{live:1, blank:1}, hp:{player:2, dealer:2}, blackout:{player:false, dealer:false}, items:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:0}, ditems:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:0}})")
    pg.wait_for_timeout(500)
    wait_player(pg, 10000); settle_cam(pg)
    click_gun_stable(pg)
    labels = pg.evaluate("[...document.querySelectorAll('.aim-label')].map(b=>b.getAttribute('data-aim-target'))")
    check('tap shotgun → DEALER / YOU aim labels', labels[:2] == ['dealer','self'], labels)
    shot(pg, f'{OUT}/v21-aim-labels.png')
    selfb = pg.evaluate("(()=>{const e=document.querySelector('.aim-label[data-aim-target=self]'); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2};})()")
    pg.mouse.click(selfb['x'], selfb['y']); pg.wait_for_timeout(650)
    selfpose = scene_eval(pg, "s => ({ aim: s.state && s.state.aim, gp: s.gunPivot.position.toArray().map(v=>+v.toFixed(2)), rotY: +s.gunPivot.rotation.y.toFixed(2) })")
    print('self aim pose:', selfpose, flush=True)
    check('self-aim rotates muzzle toward camera', selfpose['aim']=='self' and selfpose['rotY'] > 2.8, selfpose)
    shot(pg, f'{OUT}/v21-self-aim.png')
    pg.wait_for_timeout(500)
    shot(pg, f'{OUT}/v21-self-fire.png')
    wait_player(pg, 15000)
    d5=dbg(pg)
    check('self BLANK grants extra turn (still player after shot)', d5['phase']=='player' and len(d5['shells'])==1, (d5['phase'], d5['shells']))

    # ---- 6) dealer acting combo + dealer hit fall & rise (solo scene API) ----
    pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); s.dealerAct('magnifier'); })()")
    pg.wait_for_timeout(500); shot(pg, f'{OUT}/v21-dealer-act-magnifier.png')
    pg.wait_for_timeout(1400)
    # non-lethal dealer fall & rise: hp 2, one LIVE bullet
    pg.evaluate("window.__bluff.getView().qaState({shells:['L'], remaining:{live:1, blank:0}, hp:{player:2, dealer:2}})")
    pg.wait_for_timeout(400); wait_player(pg, 10000); settle_cam(pg)
    click_gun_stable(pg)
    dl=pg.evaluate("(()=>{const e=document.querySelector('.aim-label[data-aim-target=dealer]'); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2};})()")
    pg.mouse.click(dl['x'], dl['y'])
    # wait until dealer anim mode 'down'
    pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return s && s.dealerAnim && s.dealerAnim.mode==='down'; })()", timeout=12000, polling=80)
    pg.wait_for_timeout(420)
    down = scene_eval(pg, "s => ({ mode: s.dealerAnim.mode, y: +s.dealer.position.y.toFixed(2), vis: s.dealer.visible, hp: window.__bluff.getView().debug().hp.dealer })")
    shot(pg, f'{OUT}/v21-dealer-fall.png')
    print('dealer fall:', down, flush=True)
    check('live hit dealer → tumbles/sinks below table (y drops, mask hidden)', down['y'] < -0.6 or down['vis'] is False, down)
    # rise back (dealer still alive)
    pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return s && s.dealerAnim && (s.dealerAnim.mode==='rise' || s.dealerAnim.mode==='idle') && s.dealer.visible; })()", timeout=15000, polling=100)
    pg.wait_for_timeout(600)
    up = scene_eval(pg, "s => ({ mode: s.dealerAnim.mode, y: +s.dealer.position.y.toFixed(2), vis: s.dealer.visible })")
    shot(pg, f'{OUT}/v21-dealer-rise.png')
    check('dealer with HP>0 rises back up behind the table', up['vis'] is True and up['y'] > -0.4, up)
    # let dealer turn finish → wait player again or survive dealer shot
    try:
        pg.wait_for_function("(() => { const d=window.__bluff.getView().debug(); return d.phase==='dealer' || d.phase==='player' || d.phase==='anim' || d.phase==='gameOver'; })()", timeout=8000, polling=200)
    except Exception: pass

    # ---- 7) Round 2 via qaRound: crate draws 3 items, grid stays ----
    pg.evaluate("window.__BLUFF_QA__.speed = 0.35; window.__bluff.getView().qaRound(2)")
    pg.wait_for_function("(() => { const d=window.__bluff.getView().debug(); return d.round===2 && (d.phase==='draw' || d.phase==='player' || d.phase==='reload'); })()", timeout=20000, polling=100)
    # capture crate rising / drawing
    pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); const d=window.__bluff.getView().debug(); return d.round===2 && s.crate && s.crate.visible && s.crateRaise > 0.6; })()", timeout=20000, polling=80)
    pg.wait_for_timeout(250)
    grid_mid = scene_eval(pg, "s => ({ grid: s.gridOverlay ? s.gridOverlay.visible : null, crateVis: s.crate.visible, raise: +s.crateRaise.toFixed(2), open: +s.crateOpen.toFixed(2), drawing: window.__bluff.getView().debug().drawing })")
    shot(pg, f'{OUT}/v21-r2-crate.png')
    print('R2 crate:', grid_mid, flush=True)
    check('R2 crate rises out of the SUPPLY hatch while drawing', grid_mid['crateVis'] and grid_mid['raise'] > 0.6 and grid_mid['drawing'], grid_mid)
    check('white grid lines stay locked during R2 crate draw', grid_mid['grid'] is True, grid_mid)
    pg.wait_for_function("(() => { const d=window.__bluff.getView().debug(); return d.round===2 && d.phase==='player' && !d.busy; })()", timeout=30000, polling=120)
    pg.wait_for_timeout(600)
    d6=dbg(pg)
    print('R2 player:', json.dumps({k:d6[k] for k in ['round','maxHp','hp','items','ditems','shells']}, ensure_ascii=False)[:400], flush=True)
    check('R2 maxHp is 4', d6['maxHp']==4, d6['maxHp'])
    check('R2 deals 3 items to player', sum(d6['items'].values())==3, d6['items'])
    check('R2 deals 3 items to dealer', sum(d6['ditems'].values())==3, d6['ditems'])
    grid_after = scene_eval(pg, "s => s.gridOverlay ? s.gridOverlay.visible : null")
    check('white grid lines stay visible after crate closes (R2)', grid_after is True, grid_after)
    shot(pg, f'{OUT}/v21-r2.png')

    # ---- 8) Round 3: HP 6, items 4, blackout ≤2, charge blocked, defibrillator revive ----
    pg.evaluate("window.__bluff.getView().qaRound(3)")
    pg.wait_for_function("(() => { const d=window.__bluff.getView().debug(); return d.round===3 && d.phase==='player' && !d.busy; })()", timeout=30000, polling=120)
    pg.wait_for_timeout(500)
    d7=dbg(pg)
    print('R3 player:', json.dumps({k:d7[k] for k in ['round','maxHp','hp','items','ditems']}, ensure_ascii=False)[:400], flush=True)
    check('R3 maxHp is 6', d7['maxHp']==6, d7['maxHp'])
    check('R3 deals 4 items to player', sum(d7['items'].values())==4, d7['items'])
    shot(pg, f'{OUT}/v21-r3-6hp.png')
    # force: player at 3 HP, next shell LIVE, give player a charge item; self-shot → HP 2 → blackout, heal blocked
    pg.evaluate("window.__bluff.getView().qaState({hp:{player:3, dealer:6}, blackout:{player:false, dealer:false}, defibUsed:false, shells:['L','B'], remaining:{live:1, blank:1}, items:{charge:1, magnifier:0,drink:0,cuffs:0,saw:0,invert:0,phone:0,steal:0}})")
    pg.wait_for_timeout(600); wait_player(pg, 10000); settle_cam(pg)
    click_gun_stable(pg)
    selfb = pg.evaluate("(()=>{const e=document.querySelector('.aim-label[data-aim-target=self]'); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2};})()")
    check('R3 self aim label present', selfb is not None)
    pg.mouse.click(selfb['x'], selfb['y'])
    pg.wait_for_function("window.__bluff.getView().debug().blackout.player === true", timeout=15000, polling=100)
    pg.wait_for_timeout(450)
    d8=dbg(pg); sub8=pg.evaluate("document.querySelector('#bs3dSubtitle').textContent")
    print('blackout:', d8['hp'], d8['blackout'], sub8, flush=True)
    check('R3 HP ≤2 → permanent blackout (player)', d8['hp']['player']==2 and d8['blackout']['player'] is True, (d8['hp'], d8['blackout']))
    check('blackout subtitle is clean Korean notice', '제세동기 오프라인' in sub8, sub8)
    shot(pg, f'{OUT}/v21-r3-blackout.png')
    wait_player(pg, 15000)
    # try using charge: select must fail
    ch = screen_of_pickable(pg, 'charge', 'player')
    if ch:
        pg.mouse.move(ch['x'], ch['y']); pg.wait_for_timeout(120); pg.mouse.click(ch['x'], ch['y']); pg.wait_for_timeout(350)
    d9=dbg(pg)
    check('charge cannot be selected/used during blackout', d9['selectedItem'] is None and d9['items']['charge']==1, (d9['selectedItem'], d9['items']['charge']))
    # ---- defibrillator revive: HP 1, next shell LIVE, self-shot → revive instead of game over ----
    pg.evaluate("window.__bluff.getView().qaState({hp:{player:1, dealer:6}, blackout:{player:true, dealer:false}, defibUsed:false, shells:['L','B'], remaining:{live:1, blank:1}})")
    pg.wait_for_timeout(500); wait_player(pg, 10000); settle_cam(pg)
    click_gun_stable(pg)
    selfb = pg.evaluate("(()=>{const e=document.querySelector('.aim-label[data-aim-target=self]'); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2};})()")
    check('defib step self aim label present', selfb is not None)
    pg.mouse.click(selfb['x'], selfb['y'])
    pg.wait_for_function("document.querySelector('#bs3dBlackout').classList.contains('show')", timeout=15000, polling=80)
    pg.wait_for_timeout(350); shot(pg, f'{OUT}/v21-defib-blackout.png')
    pg.wait_for_function("document.querySelector('#bs3dSubtitle').textContent.includes('일어나')", timeout=25000, polling=100)
    pg.wait_for_timeout(120)
    d10=dbg(pg); sub10=pg.evaluate("document.querySelector('#bs3dSubtitle').className + ' | ' + document.querySelector('#bs3dSubtitle').textContent")
    print('after defib:', json.dumps({k:d10.get(k) for k in ('phase','hp','defibUsed','blackout','over')}, ensure_ascii=False), sub10[:80], flush=True)
    check('R3 defibrillator revive: back to 1 HP, not game over', d10['hp']['player']==1 and d10['defibUsed'] is True and d10['over'] is None, (d10['hp'], d10['defibUsed'], d10['over']))
    check('revive subtitle “일어나. 밤은 아직 일러.”', '일어나. 밤은 아직 일러.' in sub10, sub10[:80])
    shot(pg, f'{OUT}/v21-defib-revive.png')
    wait_player(pg, 20000)

    # ---- 9) lethal dealer hit → dealer stays down (KO) ----
    pg.evaluate("window.__BLUFF_QA__.speed = 0.5; window.__bluff.getView().qaState({hp:{player:1, dealer:1}, shells:['L','B'], remaining:{live:1, blank:1}, blackout:{player:true, dealer:false}})")
    pg.wait_for_timeout(500); wait_player(pg, 10000); settle_cam(pg)
    click_gun_stable(pg)
    dl=pg.evaluate("(()=>{const e=document.querySelector('.aim-label[data-aim-target=dealer]'); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2};})()")
    pg.mouse.click(dl['x'], dl['y'])
    pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return s && s.dealerAnim && s.dealerAnim.mode==='ko'; })()", timeout=15000, polling=80)
    ko = scene_eval(pg, "s => ({ mode: s.dealerAnim.mode, vis: s.dealer.visible })")
    shot(pg, f'{OUT}/v21-dealer-ko.png')
    print('dealer KO:', ko, flush=True)
    check('dealer KO: stays slumped out of sight (not rising)', ko['mode']=='ko' and ko['vis'] is False, ko)

    # ---- 10) shop cleanup ----
    pg.goto(f'http://127.0.0.1:{PORT}/?net=local#/shop', wait_until='domcontentloaded')
    pg.wait_for_selector('.shop-grid', timeout=15000); pg.wait_for_timeout(900)
    shop = pg.evaluate("({ cards: document.querySelectorAll('.fp-card').length, chips: document.querySelectorAll('.fp-chip').length, mats: document.querySelectorAll('.fp-mat3d').length, guns: document.querySelectorAll('.fp-gun3d').length, shells: document.querySelectorAll('.fp-shell3d').length, spades: (document.body.innerText||'').includes('♠') })")
    print('shop prev:', shop, flush=True)
    check('shop felt previews: ♠ card & chip removed, 3D mat/shotgun/shell shown', shop['cards']==0 and shop['chips']==0 and shop['mats']==4 and shop['guns']==4 and shop['shells']==4, shop)
    shot(pg, f'{OUT}/v21-shop.png')
    print('ERRS', len(errs), errs[:8], flush=True)
    check('zero console/page errors (solo + shop)', len(errs)==0, errs[:4])
    ctx.close(); b.close()
srv.shutdown()
print('\nRESULT:', 'ALL PASS' if not FAILS else ('FAILS: '+', '.join(FAILS)), flush=True)
sys.exit(1 if FAILS else 0)
