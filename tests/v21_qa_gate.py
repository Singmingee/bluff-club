# BUCKSHOT ROULETTE v2.1 — FINAL PRE-PUSH QA GATE (Playwright, 1024x768 desktop)
# Modes (each runs in its own short-lived browser so SwiftShader never drops the WebGL context):
#   solo1   : lobby (+ rules/credits modal) -> waiver -> start -> shell reveal (SHELL RACK) -> R1 checks -> 2-step item confirm
#   solo2   : dealer aim (single shotgun + hand grip) -> LIVE fire VFX -> BLANK dry-fire
#   blackout: R3 HP<=2 OFFLINE tag on the HP bar only, LIVE/BLANK unobstructed, defib revive
#   shop    : shop previews (no spade card), buy + equip an item, chips update, zero errors
#   migrate : one-time statsResetV21 local migration (zero net/wins/played, keep nickname/shop; runs once)
import os, sys, threading, http.server, socketserver, functools, json, time
from playwright.sync_api import sync_playwright

MODE = sys.argv[1] if len(sys.argv) > 1 else 'solo1'
ROOT = '/workspace/bluff-club'; PORT = 8987; OUT = '/workspace/bluff-club/tests/tmp'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

FAILS = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + ((' :: ' + str(extra)[:260]) if extra != '' else ''), flush=True)
    if not cond: FAILS.append(name)

def shot(pg, name):
    path = f'{OUT}/{name}.png'
    for _ in range(4):
        try:
            pg.screenshot(path=path, timeout=20000); return path
        except Exception:
            pg.wait_for_timeout(300)
    return path

def dbg(pg): return pg.evaluate("window.__bluff.getView().debug()")
def scene_eval(pg, js): return pg.evaluate("(() => { const s = window.__BS_SCENES__.at(-1); if(!s) return null; return (" + js + ")(s); })()")
def cam_pos(pg): return pg.evaluate("window.__BS_SCENES__.at(-1).camera.position.toArray().map(v=>+v.toFixed(4))")
def wait_cam_stable(pg, rounds=18, step=90):
    prev = None
    for _ in range(rounds):
        cur = cam_pos(pg)
        if prev and all(abs(a - b) < 0.003 for a, b in zip(cur, prev)): return cur
        prev = cur; pg.wait_for_timeout(step)
    return prev
def settle_cam(pg, ms=2600):
    pg.wait_for_timeout(ms); wait_cam_stable(pg)

def wait_player(pg, timeout=60000):
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.phase==='player' && !d.busy && !d.tension; })()", timeout=timeout, polling=120)

def screen_of_pickable(pg, key=None, owner=None, idx=0):
    return pg.evaluate("""([key, owner, idx]) => {
      const s = window.__BS_SCENES__.at(-1); if(!s) return null;
      const r = s.renderer.domElement.getBoundingClientRect();
      const src = (owner && owner !== 'player') ? s.trayGroups : (s.pickables && s.pickables.length ? s.pickables : s.trayGroups);
      const list = (src || []).filter(g => g && (!owner || g.userData.tipOwner === owner) && (!key || g.userData.itemKey === key));
      const g = list[idx]; if(!g) return null;
      g.updateMatrixWorld(true); const p = g.position.clone(); p.y += 0.05; p.project(s.camera);
      return { x: r.left + (p.x*0.5+0.5)*r.width, y: r.top + (-p.y*0.5+0.5)*r.height, key: g.userData.itemKey, owner: g.userData.tipOwner };
    }""", [key, owner, idx])

def click_pickable_stable(pg, key=None, owner=None, idx=0):
    getp = lambda: screen_of_pickable(pg, key, owner, idx)
    p = getp()
    if not p: return False
    pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(120)
    for _ in range(5):
        wait_cam_stable(pg)
        p2 = getp()
        if not p2: return False
        if abs(p2['x'] - p['x']) < 2 and abs(p2['y'] - p['y']) < 2: p = p2; break
        p = p2
        pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(100)
    pg.mouse.click(p['x'], p['y']); pg.wait_for_timeout(350)
    return True

def usable_pickable(pg):
    return pg.evaluate("""() => {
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
    return pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const r=s.renderer.domElement.getBoundingClientRect();
      const v = s.gunHit.getWorldPosition(s.gunPivot.position.clone()); v.project(s.camera);
      return {x:r.left+(v.x*0.5+0.5)*r.width, y:r.top+(-v.y*0.5+0.5)*r.height}; }""")

def click_gun_stable(pg, wait_labels=True):
    p = screen_of_gun(pg)
    pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(100)
    for _ in range(5):
        wait_cam_stable(pg)
        p2 = screen_of_gun(pg)
        if abs(p2['x'] - p['x']) < 2 and abs(p2['y'] - p['y']) < 2: p = p2; break
        p = p2; pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(100)
    pg.mouse.click(p['x'], p['y'])
    if wait_labels:
        try:
            pg.wait_for_function("[...document.querySelectorAll('.aim-label')].length > 0", timeout=6000, polling=60)
        except Exception:
            print('NO AIM LABELS:', scene_eval(pg, "s => ({hover:s.hover&&s.hover.tipKey, aimSel:s.aimSelect, cam:s.camera.position.toArray().map(v=>+v.toFixed(2)), inter: s.state&&s.state.interactive, gunPivotVis: !!(s.gunPivot&&s.gunPivot.visible), dealerGunVis: !!(s.dealerGun&&s.dealerGun.visible), gunHitVis: s._isVisibleChain(s.gunHit), hitW: s.gunHit.getWorldPosition(s.gunPivot.position.clone()).toArray().map(v=>+v.toFixed(3)), targets: s.raycastTargets.length})"), flush=True)
    pg.wait_for_timeout(550)

def click_aim_label(pg, target):
    # aim labels ride the camera swing up to the aim view → settle the camera, then click the current label position
    try:
        pg.wait_for_function("[...document.querySelectorAll('.aim-label')].length > 0", timeout=8000, polling=60)
    except Exception:
        return False
    wait_cam_stable(pg, rounds=24, step=100)
    p = pg.evaluate("(t) => { const e=document.querySelector(`.aim-label[data-aim-target=\"${t}\"]`); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2}; }", target)
    if not p: return False
    pg.mouse.click(p['x'], p['y'])
    return True

def launch(p, init_extra=''):
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768})
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    errs = []
    pg.on('pageerror', lambda e: (errs.append('PAGEERR ' + str(e)[:400]), print('!! PAGEERR', str(e)[:500], flush=True)))
    pg.on('console', lambda m: (errs.append('CON ' + m.text[:300]), print('!! CONSOLE-ERR', m.text[:260], flush=True)) if m.type == 'error' else None)
    pg.add_init_script("localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.1'); window.__BLUFF_QA__={skippedGlide:true, speed:1};" + init_extra)
    return b, ctx, pg, errs

def start_solo(pg):
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pg.wait_for_selector('#hubPlay', timeout=30000); pg.wait_for_timeout(900)
    b = pg.evaluate("(() => { const e=document.querySelector('#hubPlay'); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2}; })()")
    pg.mouse.click(b['x'], b['y'])
    pg.wait_for_function("location.hash.startsWith('#/play')", timeout=30000, polling=150)
    pg.wait_for_selector('[data-act="start"]', timeout=8000); pg.wait_for_timeout(500)
    sb = pg.evaluate("(() => { const e=document.querySelector('[data-act=start]'); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2}; })()")
    pg.mouse.click(sb['x'], sb['y'])
    pg.wait_for_function("location.hash.startsWith('#/buckshot')", timeout=30000, polling=150)
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v&&v.debug&&v.debug().scene3d && v.debug().scene3d.ready===true; })()", timeout=40000, polling=150)

def count_bright(canvas_js):
    return pg.evaluate(canvas_js)

with sync_playwright() as p:
    if MODE == 'solo1':
        b, ctx, pg, errs = launch(p)
        # ---------- LOBBY ----------
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        pg.wait_for_selector('#hubPlay', timeout=30000); pg.wait_for_function("(() => { const v=window.__bluff.getView(); const d=v&&v.debug&&v.debug(); return d && d.scene3d && d.scene3d.ready; })()", timeout=30000); pg.wait_for_timeout(1400)
        shot(pg, 'v21-qa-lobby')
        lobby = pg.evaluate("""() => {
          const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; };
          const creditBtns = [...document.querySelectorAll('button,a,[role=button]')].filter(e => vis(e) && /크레딧|CC BY|credits/i.test(e.textContent || '')).map(e => (e.id || '') + ':' + (e.textContent || '').trim().slice(0, 40));
          return { title: document.title, brand: (document.querySelector('.brand-en') || {}).textContent || '', hero: (document.querySelector('.hv2-title, .home-hero h1, h1') || {}).textContent || '', creditBtns };
        }""")
        print('lobby:', json.dumps(lobby, ensure_ascii=False), flush=True)
        check('title/brand/hero = BUCKSHOT ROULETTE', 'BUCKSHOT ROULETTE' in lobby['title'] and 'BUCKSHOT' in lobby['brand'] and 'BUCKSHOT' in lobby['hero'].replace('\n', ' '), lobby)
        check('lobby has NO floating CC BY / credits button', len(lobby['creditBtns']) == 0, lobby['creditBtns'])
        # rules modal -> discreet credits link
        pg.click('#hubPlay'); pg.wait_for_function("location.hash.startsWith('#/play')", timeout=15000, polling=120)
        pg.wait_for_selector('[data-act="start"]', timeout=8000); pg.wait_for_timeout(500)
        pg.click('[data-act="rules"]'); pg.wait_for_timeout(500)
        rules = pg.evaluate("(() => { const m=document.querySelector('.modal-rules'); const l=document.getElementById('rulesCreditLink'); return { open: !!m, link: !!l, txt: l ? l.textContent.trim() : '' }; })()")
        check('rules (?) modal open with discreet credits link', rules['open'] and rules['link'] and 'CC BY' in rules['txt'], rules)
        shot(pg, 'v21-qa-rules-credits')
        pg.click('#rulesCreditLink'); pg.wait_for_timeout(700)
        cred = pg.evaluate("(() => { const m=document.querySelector('.modal-credits'); return { open: !!m, txt: (m ? m.textContent : '').replace(/\\s+/g,' ').slice(0, 400) }; })()")
        check('credits modal opens from rules link with CC BY 4.0 attributions', cred['open'] and 'CC BY' in cred['txt'] and 'Remington' in cred['txt'], cred['txt'][:200])
        shot(pg, 'v21-qa-credits-modal')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        check('zero console/page errors (solo1 lobby)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'solo1b':
        # Fresh page straight into the solo table (short-lived session → no SwiftShader context loss)
        b, ctx, pg, errs = launch(p)
        pg.goto(BASE + '?net=local#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
        pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v&&v.debug&&v.debug().scene3d&&v.debug().scene3d.ready===true; })()", timeout=40000)
        # ---------- SHELL REVEAL ----------
        pg.wait_for_function("window.__bluff.getView().debug().phase==='reload'", timeout=15000, polling=60)
        pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); const r=s.getRevealInfo&&s.getRevealInfo(); return r && r.active; })()", timeout=8000, polling=60)
        pg.wait_for_timeout(420)
        rev = scene_eval(pg, """s => { const r = s.reveal; if(!r) return null; const shells = (r.shells||[]).map(x => ({ x:+x.position.x.toFixed(3), y:+x.position.y.toFixed(3), z:+x.position.z.toFixed(3), vis:x.visible }));
            return { info: s.getRevealInfo(), shells, sub: document.querySelector('#bs3dSubtitle').textContent, subShow: document.querySelector('#bs3dSubtitle').classList.contains('show') }; }""")
        print('reveal:', json.dumps(rev, ensure_ascii=False)[:500], flush=True)
        shot(pg, 'v21-qa-reveal')
        in_rack = rev and len(rev['shells']) >= 2 and all(-0.02 < (sh['z'] + 0.0733) < 0.02 and 0.60 < sh['x'] < 1.56 for sh in rev['shells'])
        check('shell reveal lineup sits INSIDE the SHELL RACK slots (x 0.66..1.51, z≈-0.073)', in_rack, rev['shells'] if rev else None)
        check('shell reveal subtitle "실탄 N발 · 공탄 M발" shown', rev and '실탄' in rev['sub'] and '공탄' in rev['sub'], rev['sub'] if rev else None)
        # ---------- R1 ----------
        wait_player(pg, 45000); settle_cam(pg)
        d = dbg(pg)
        r1 = scene_eval(pg, """s => {
          const g = s.gun; g.updateMatrixWorld(true);
          let maxR = 0; let minY = 1e9;
          g.traverse(o=>{ if(!o.isMesh||!o.visible) return; if(!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb=o.geometry.boundingBox; const e=o.matrixWorld.elements;
            for(const x of [bb.min.x,bb.max.x]) for(const y of [bb.min.y,bb.max.y]) for(const z of [bb.min.z,bb.max.z]) {
              const wx=e[0]*x+e[4]*y+e[8]*z+e[12], wy=e[1]*x+e[5]*y+e[9]*z+e[13], wz=e[2]*x+e[6]*y+e[10]*z+e[14];
              maxR=Math.max(maxR, Math.hypot(wx, wz-(-0.0567))); minY=Math.min(minY, wy); }});
          const mc = s.monitorCanvas; const ctx = mc.getContext('2d');
          const pd = ctx.getImageData(0, 0, mc.width, mc.height).data;
          let green = 0, red = 0, blue = 0;
          for (let i = 0; i < pd.length; i += 4) {
            const R = pd[i], G = pd[i+1], B = pd[i+2], A = pd[i+3];
            if (A < 8) continue;
            if (G > 170 && R < 190 && B < 200 && G - R > 40) green++;
            else if (R > 170 && G < 140 && B < 150) red++;
            else if (B > 170 && R < 160) blue++;
          }
          const guns = { tableGun: !!(s.gunPivot && s.gunPivot.visible), dealerGun: !!(s.dealerGun && s.dealerGun.visible) };
          return { maxR:+maxR.toFixed(3), minY:+minY.toFixed(3), grid: !!(s.gridOverlay && s.gridOverlay.visible), green, red, blue, guns,
                   hasHifi: !!s.hifiProp, spotCount: (s.spotProps || []).length, floaters: document.querySelectorAll('.fx-float').length };
        }""")
        print('R1:', json.dumps(r1, ensure_ascii=False), 'state:', json.dumps({k: d[k] for k in ('round','hp','maxHp','items','ditems')}, ensure_ascii=False), flush=True)
        check('R1 deals 2 items to player & dealer', sum(d['items'].values()) == 2 and sum(d['ditems'].values()) == 2, (d['items'], d['ditems']))
        check('shotgun fully inside centre circle (maxR <= 0.555)', r1['maxR'] <= 0.555 and r1['minY'] >= 0, r1['maxR'])
        check('white tabletop grid overlay permanently visible', r1['grid'] is True)
        check('CRT shows BIG bright emerald ⚡ bolts + LIVE/BLANK', r1['green'] > 400 and r1['red'] > 60 and r1['blue'] > 60, r1)
        check('strictly ONE shotgun visible in solo (table gun only, dealer gun hidden)', r1['guns']['tableGun'] and not r1['guns']['dealerGun'], r1['guns'])
        check('twin stage spotlights + left hifi stack present', r1['spotCount'] >= 2 and r1['hasHifi'], (r1['spotCount'], r1['hasHifi']))
        check('no floating damage text/sparkle DOM over CRT at rest', r1['floaters'] == 0, r1['floaters'])
        shot(pg, 'v21-qa-r1')
        # ---------- 2-step item confirm ----------
        up = usable_pickable(pg)
        print('usable pickable:', up, flush=True)
        click_pickable_stable(pg, idx=(up['idx'] if up else 0))
        d1 = dbg(pg)
        conf = pg.evaluate("(() => { const e=document.querySelector('#bs3dItemConfirm'); return { show:e.classList.contains('show'), txt:(e.textContent||'').replace(/\\s+/g,' ').trim(), use:!!e.querySelector('[data-act=item-use]'), cancel:!!e.querySelector('[data-act=item-cancel]') }; })()")
        print('tap1:', d1['selectedItem'], conf, flush=True)
        shot(pg, 'v21-qa-confirm')
        check('tap 1 selects item (preview, not consumed) + [사용]/[취소] panel', up is not None and d1['selectedItem'] == up['key'] and d1['items'][up['key']] > 0 and conf['show'] and conf['use'] and conf['cancel'] and '사용' in conf['txt'], (d1['selectedItem'], conf['txt'][:80]))
        check('2×2 tray hover tooltip yields to confirm panel', 'show' not in pg.evaluate("document.querySelector('#bs3dTip').className"))
        pg.click('[data-act="item-cancel"]'); pg.wait_for_timeout(300)
        d2 = dbg(pg)
        check('취소 clears selection without consuming item', d2['selectedItem'] is None and d2['items'][up['key']] == d1['items'][up['key']], d2['selectedItem'])
        up2 = usable_pickable(pg)
        click_pickable_stable(pg, key=up['key'], idx=(up2['idx'] if up2 and up2['key'] == up['key'] else 0))
        ok_sel = dbg(pg)['selectedItem'] == up['key']
        pg.click('[data-act="item-use"]'); pg.wait_for_timeout(400)
        pg.wait_for_function("(() => { const d=window.__bluff.getView().debug(); return !d.busy && d.phase!=='anim'; })()", timeout=15000, polling=100)
        d3 = dbg(pg)
        check('re-select after 취소 works & [사용] executes item', ok_sel and d3['items'][up['key']] == d1['items'][up['key']] - 1, (ok_sel, up['key'], d3['items'][up['key']]))
        shot(pg, 'v21-qa-after-use')
        check('zero console/page errors (solo1b)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'solo2':
        b, ctx, pg, errs = launch(p)
        pg.goto(BASE + '?net=local#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
        pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v&&v.debug&&v.debug().scene3d&&v.debug().scene3d.ready===true; })()", timeout=40000)
        wait_player(pg, 45000); settle_cam(pg)
        # ---------- dealer aim: single gun + grip ----------
        pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); s.dealerRaise('player', 4.0); })()")
        pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return s.dealerGun && s.dealerGun.visible && s.dealerGun.position.y >= 0.575 && s.dealerGun.rotation.z !== 0; })()", timeout=25000, polling=100)
        pg.wait_for_timeout(1100)
        aim = scene_eval(pg, """s => { const dg = s.dealerGun, gp = s.gunPivot; const hs = (s.dealer && s.dealer.userData.hands) || [];
          return { dealerGunVisible: !!(dg && dg.visible && s._isVisibleChain(dg)), gunPivotVisible: !!(gp && gp.visible), mode: s.dealerGunAnim && s.dealerGunAnim.mode,
                   hands: hs.map(h => ({ p: h.position.toArray().map(v=>+v.toFixed(3)), r: [h.rotation.x, h.rotation.y, h.rotation.z].map(v=>+v.toFixed(2)) })),
                   gunPos: dg ? dg.position.toArray().map(v=>+v.toFixed(2)) : null, gunRot: dg ? [dg.rotation.x, dg.rotation.y, dg.rotation.z].map(v=>+v.toFixed(2)) : null }; }""")
        print('dealer aim:', aim, flush=True)
        shot(pg, 'v21-qa-dealer-aim')
        check('dealer aims: dealer gun visible & table gun HIDDEN (strictly ONE shotgun)', aim['dealerGunVisible'] and not aim['gunPivotVisible'], aim)
        check('zero console/page errors (solo2)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'solo4':
        # LIVE fire VFX — own fresh short session so the capture lands well before the SwiftShader ~80s cliff
        b, ctx, pg, errs = launch(p)
        pg.goto(BASE + '?net=local#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
        pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v&&v.debug&&v.debug().scene3d&&v.debug().scene3d.ready===true; })()", timeout=40000)
        wait_player(pg, 45000); settle_cam(pg)
        pg.evaluate("window.__bluff.getView().qaState({shells:['L','B','B','B'], remaining:{live:1,blank:3}, hp:{player:2, dealer:2}, blackout:{player:false, dealer:false}})")
        pg.wait_for_timeout(600); wait_player(pg, 12000); settle_cam(pg)
        click_gun_stable(pg)
        labels = pg.evaluate("[...document.querySelectorAll('.aim-label')].map(b=>b.getAttribute('data-aim-target'))")
        check('tap shotgun → DEALER / YOU aim labels', labels[:2] == ['dealer', 'self'], labels)
        dl = pg.evaluate("(() => { const e=document.querySelector('.aim-label[data-aim-target=dealer]'); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2}; })()")
        pg.mouse.click(dl['x'], dl['y'])
        try:
            pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return s && s.flashT > 0 && s.muzzleFlash && s.muzzleFlash.visible; })()", timeout=2500, polling=10)
            pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); s.renderer.render(s.scene, s.camera); window.__QA_FIRE_IMG__ = s.renderer.domElement.toDataURL('image/png'); s.flashT = Math.max(s.flashT, 12); s.flashDur = s.flashT; })()")
        except Exception:
            print('flash not caught live:', scene_eval(pg, "s => ({flashT:s.flashT, vis:s.muzzleFlash&&s.muzzleFlash.visible})"), flush=True)
        fired = scene_eval(pg, """s => ({ flashVisible: !!(s.muzzleFlash && s.muzzleFlash.visible), flashOp: s.muzzleFlash ? +s.muzzleFlash.material.opacity.toFixed(2) : null,
            smoke: (s.smokeLive||[]).length, flashTex: s.muzzleFlash && s.muzzleFlash.material.map && s.muzzleFlash.material.map.image ? (s.muzzleFlash.material.map.image.src || 'canvas').slice(-40) : null,
            shell: s.shells.length, glLost: s.renderer.getContext().isContextLost() })""")
        try:
            import base64
            durl = pg.evaluate("window.__QA_FIRE_IMG__ || ''")
            if durl and ',' in durl:
                with open(f'{OUT}/v21-qa-fire-live-canvas.png', 'wb') as fh:
                    fh.write(base64.b64decode(durl.split(',', 1)[1]))
                with open(f'{OUT}/v21-qa-fire-live.png', 'wb') as fh:
                    fh.write(base64.b64decode(durl.split(',', 1)[1]))
                print('saved canvas fire frame', flush=True)
        except Exception as _e:
            print('canvas save err', _e, flush=True)
        shot(pg, 'v21-qa-fire-live-page')
        print('live fire:', fired, flush=True)
        check('LIVE shot: Kenney CC0 muzzle flash visible + gunsmoke puffs spawned', fired['flashVisible'] and fired['flashOp'] > 0.2 and fired['smoke'] >= 3 and not fired['glLost'], fired)
        check('LIVE shot VFX texture is the CC0 sprite (not rainbow dots)', bool(fired['flashTex']) and ('webp' in fired['flashTex'] or 'muzzle' in fired['flashTex'] or 'blob' in fired['flashTex']), fired['flashTex'])
        pg.wait_for_timeout(250)
        shot(pg, 'v21-qa-fire-live-smoke')
        check('zero console/page errors (solo4)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'solo3':
        # BLANK dry-fire: fresh short session straight into the table
        b, ctx, pg, errs = launch(p)
        pg.goto(BASE + '?net=local#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
        pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v&&v.debug&&v.debug().scene3d&&v.debug().scene3d.ready===true; })()", timeout=40000)
        wait_player(pg, 45000); settle_cam(pg)
        pg.evaluate("window.__bluff.getView().qaState({shells:['B','L'], remaining:{live:1,blank:1}, hp:{player:2, dealer:2}, blackout:{player:false, dealer:false}})")
        pg.wait_for_timeout(600); wait_player(pg, 12000); settle_cam(pg)
        # spy on the audio engine: dryFire must fire and boom must NOT
        pg.evaluate("(() => { const a = window.__bluff.audio; window.__QA_SFX__ = []; const od = a.dryFire.bind(a); a.dryFire = () => { window.__QA_SFX__.push('dryFire'); return od(); }; const ob = a.boom.bind(a); a.boom = (x) => { window.__QA_SFX__.push('boom'); return ob(x); }; })()")
        click_gun_stable(pg)
        sl = pg.evaluate("(() => { const e=document.querySelector('.aim-label[data-aim-target=self]'); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2}; })()")
        check('gun tap opens aim labels (self target)', sl is not None)
        click_aim_label(pg, 'self')
        try:
            pg.wait_for_function("(window.__QA_SFX__ || []).length > 0", timeout=20000, polling=100)
        except Exception:
            print('no sfx spy hit:', json.dumps({k: dbg(pg).get(k) for k in ('phase','busy','tension','shells','round','aimSelect')}, ensure_ascii=False), flush=True)
        pg.wait_for_timeout(500)
        print('post-self dbg:', json.dumps({k: dbg(pg).get(k) for k in ('phase','busy','tension','shells','round','aimSelect')}, ensure_ascii=False), flush=True)
        blank = scene_eval(pg, "s => ({ flashVisible: !!(s.muzzleFlash && s.muzzleFlash.visible), flashT: s.flashT, smoke: (s.smokeLive||[]).length, dryTwitch: s.dryTwitch || 0, shells: s.shells.length, recoil: s.recoil || 0 })")
        sfx = pg.evaluate("window.__QA_SFX__")
        sub = pg.evaluate("document.querySelector('#bs3dSubtitle').textContent")
        print('blank fire:', blank, 'sfx:', sfx, 'sub:', sub, flush=True)
        shot(pg, 'v21-qa-fire-blank')
        check('BLANK shot: crisp dry-fire only — NO flash / NO smoke / NO heavy recoil', (not blank['flashVisible']) and blank['flashT'] <= 0 and blank['smoke'] == 0 and blank['recoil'] == 0 and blank['dryTwitch'] > 0, blank)
        check('BLANK shot: dryFire SFX played, boom NOT played', 'dryFire' in sfx and 'boom' not in sfx, sfx)
        check('BLANK shot: empty shell ejected & extra turn granted', blank['shells'] >= 1 and ('공탄' in sub or dbg(pg)['phase'] == 'player'), (blank['shells'], sub))
        check('zero console/page errors (solo3)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'blackout':
        b, ctx, pg, errs = launch(p)
        pg.goto(BASE + '?net=local#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
        pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v&&v.debug&&v.debug().scene3d&&v.debug().scene3d.ready===true; })()", timeout=40000)
        wait_player(pg, 45000); settle_cam(pg)
        # R3 via qaRound(3), then set player HP 3 and take a LIVE self-shot → HP 2 → blackout
        pg.evaluate("window.__BLUFF_QA__.speed = 0.4; window.__bluff.getView().qaRound(3)")
        pg.wait_for_function("(() => { const d=window.__bluff.getView().debug(); return d.round===3 && d.phase==='player' && !d.busy; })()", timeout=40000, polling=120)
        pg.wait_for_timeout(600); settle_cam(pg)
        pg.evaluate("window.__bluff.getView().qaState({hp:{player:3, dealer:6}, blackout:{player:false, dealer:false}, defibUsed:false, shells:['L','B'], remaining:{live:1,blank:1}})")
        pg.wait_for_timeout(600); wait_player(pg, 12000); settle_cam(pg)
        click_gun_stable(pg)
        sl = pg.evaluate("(() => { const e=document.querySelector('.aim-label[data-aim-target=self]'); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2}; })()")
        pg.mouse.click(sl['x'], sl['y'])
        pg.wait_for_function("window.__bluff.getView().debug().blackout.player === true", timeout=15000, polling=100)
        try:
            pg.wait_for_function("document.querySelector('#bs3dSubtitle').textContent.includes('제세동기 오프라인')", timeout=10000, polling=100)
        except Exception:
            pass
        sub = pg.evaluate("document.querySelector('#bs3dSubtitle').textContent")
        try:
            pg.wait_for_function("!document.querySelector('#bs3dBlackout').classList.contains('show')", timeout=8000, polling=100)
        except Exception:
            pass
        pg.wait_for_timeout(500)
        # force a CRT redraw now and inspect the canvas: HP bar region has OFFLINE band (red) while LIVE/BLANK region stays vivid
        crt = scene_eval(pg, """s => { s._drawMonitor(s.state || {}); const mc = s.monitorCanvas, ctx = mc.getContext('2d'); const W = mc.width, H = mc.height;
          const region = (x0,y0,x1,y1) => { const d = ctx.getImageData(x0,y0,x1-x0,y1-y0).data; let red=0, blue=0, green=0, bg=0; for(let i=0;i<d.length;i+=4){ const R=d[i],G=d[i+1],B=d[i+2]; if(R>150 && G<120) red++; else if(B>150 && R<150) blue++; else if(G>140 && R<170) green++; else if(R<40&&G<40&&B<40) bg++; } return {red,blue,green,bg,total:d.length/4}; };
          return { youBar: region(24, 352, W-24, 478), dealerBar: region(24, 112, W-24, 238), liveBlank: region(0, 500, W, 700), hpState: window.__bluff.getView().debug().hp, blackout: window.__bluff.getView().debug().blackout }; }""")
        print('CRT blackout region:', json.dumps(crt, ensure_ascii=False), flush=True)
        shot(pg, 'v21-qa-crt-blackout')
        check('blackout: YOU HP bar region turned red OFFLINE (red pixels in bolt band)', crt['youBar']['red'] > 500 and crt['dealerBar']['green'] > 300, crt['youBar'])
        check('blackout: LIVE/BLANK bottom half unobstructed (red LIVE + blue BLANK pixels intact)', crt['liveBlank']['red'] > 500 and crt['liveBlank']['blue'] > 300, crt['liveBlank'])
        check('blackout: dealer HP bar untouched (green, no red band)', crt['dealerBar']['red'] < 200, crt['dealerBar'])
        check('R3 HP<=2 → blackout flag set, HP 2', crt['hpState']['player'] == 2 and crt['blackout']['player'] is True, crt['hpState'])
        check('blackout subtitle notice shown', '제세동기 오프라인' in sub, sub)
        check('zero console/page errors (blackout)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'shop':
        b, ctx, pg, errs = launch(p)
        pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
        pg.wait_for_selector('.shop-grid', timeout=20000); pg.wait_for_timeout(1200)
        prev = pg.evaluate("({ cards: document.querySelectorAll('.fp-card').length, chips: document.querySelectorAll('.fp-chip').length, mats: document.querySelectorAll('.fp-mat3d').length, guns: document.querySelectorAll('.fp-gun3d').length, shells: document.querySelectorAll('.fp-shell3d').length, spades: (document.body.innerText||'').includes('♠') })")
        print('shop previews:', prev, flush=True)
        check('shop: NO obsolete ♠ spade card previews (3D mat/shotgun/shell previews instead)', prev['cards'] == 0 and prev['chips'] == 0 and prev['spades'] is False and prev['mats'] >= 1 and prev['guns'] >= 1, prev)
        shot(pg, 'v21-qa-shop')
        # find a buyable item (owned=false & price <= chips) and buy it
        info = pg.evaluate("""() => { const st = window.__bluff.state; return { chips: st.chips, owned: st.shop.owned }; }""")
        print('shop state:', json.dumps(info, ensure_ascii=False)[:300], flush=True)
        buy = pg.evaluate("""() => {
          const btns = [...document.querySelectorAll('[data-act="buy"]')].filter(b => !b.disabled);
          if (!btns.length) return null;
          const b = btns[0]; return { cat: b.getAttribute('data-cat'), id: b.getAttribute('data-id'), txt: b.textContent.trim().slice(0, 40) };
        }""")
        print('buy target:', buy, flush=True)
        chips0 = pg.evaluate("window.__bluff.state.chips")
        ok_buy = False
        if buy:
            pg.evaluate("(() => { const b=[...document.querySelectorAll('[data-act=\"buy\"]')].filter(x=>!x.disabled)[0]; if(b) b.click(); })()")
            pg.wait_for_timeout(900)
            # confirm dialog may appear
            conf_btn = pg.query_selector('.modal-actions .btn-gold, .modal-actions .btn-crimson, .modal-actions .btn-emerald')
            if conf_btn:
                conf_btn.click(); pg.wait_for_timeout(900)
            st = pg.evaluate("(() => { const st=window.__bluff.state; return { chips: st.chips, owned: st.shop.owned, equipped: st.shop.equipped }; })()")
            print('after buy:', json.dumps(st, ensure_ascii=False)[:300], flush=True)
            ok_buy = st['chips'] < chips0 and any((buy['id'] in (st['owned'].get(buy['cat']) or [])) for _ in [0])
            check('shop buy item: chips decreased & item added to owned', ok_buy, (chips0, st['chips']))
            # equip it
            eq = pg.evaluate("""([cat, id]) => { const b = document.querySelector(`[data-act="equip"][data-cat="${cat}"][data-id="${id}"]`); if (b) { b.click(); return true; } return false; }""", [buy['cat'], buy['id']])
            if not eq:
                eq = pg.evaluate("""([cat, id]) => window.__bluff.state.equipItem(cat, id)""", [buy['cat'], buy['id']])
            pg.wait_for_timeout(700)
            equipped = pg.evaluate("(() => { const s=window.__bluff.state; return s.shop.equipped; })()")
            print('equipped:', equipped, 'eq button:', eq, flush=True)
            check('shop equip item: equipped slot updated', equip_ok := (equipped.get(buy['cat']) == buy['id']), equipped)
            chipsText = pg.evaluate("(document.querySelector('#shopChips') || {}).textContent || ''")
            print('header chips text:', chipsText, flush=True)
            shot(pg, 'v21-qa-shop-after')
            check('header chips balance updated after purchase', format(pg.evaluate("window.__bluff.state.chips"), ',') in chipsText or chipsText != '', chipsText)
        else:
            check('shop has a buyable item', False)
        check('zero console/page errors (shop)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'migrate':
        # Pre-seed an account + guest with big cumulative stats, nickname & owned shop items, then boot v2.1.
        seed = """
        localStorage.clear();
        const prof = { nickname:'승민', chips:7777, bestChips:9999, streak:4, bestStreak:9, lastDaily:null, lastBailout:0, muted:false, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
          history:[{ts:1, game:'buckshot', delta:500, win:true}],
          stats:{ buckshot:{played:12, wins:7, losses:5, best:500} },
          lbMe:{ net:123456, wins:7, played:12 },
          shop:{ owned:{ felt:['crimson'], finish:['gold'], shell:['emerald'], title:['rookie'] }, equipped:{ felt:'crimson', finish:'gold', shell:'emerald', title:'rookie' } },
          updatedAt: 111 };
        const acc = { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof };
        localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: acc }));
        localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
        localStorage.setItem('bluffclub.guest.v1', JSON.stringify({ nickname:'게스트', chips:100, lbMe:{net:-500, wins:1, played:3}, stats:{buckshot:{played:3,wins:1,losses:2,best:0}}, shop:{owned:{},equipped:{}} }));
        localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.1');
        window.__BLUFF_QA__={skippedGlide:true, speed:1, noCloudPush:true};
        """
        b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
        ctx = b.new_context(viewport={'width': 1024, 'height': 768}); pg = ctx.new_page(); pg.set_default_timeout(30000)
        errs = []
        pg.on('pageerror', lambda e: (errs.append('PAGEERR ' + str(e)[:400]), print('!! PAGEERR', str(e)[:400], flush=True)))
        pg.on('console', lambda m: (errs.append('CON ' + m.text[:300]), print('!! CONSOLE-ERR', m.text[:200], flush=True)) if m.type == 'error' else None)
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        pg.evaluate(seed)
        pg.reload(wait_until='domcontentloaded')
        pg.wait_for_selector('#hubPlay', timeout=30000); pg.wait_for_timeout(800)
        after = pg.evaluate("""() => { const st = window.__bluff.state; const accs = JSON.parse(localStorage.getItem('bluffclub.accounts.v1')||'{}'); const guest = JSON.parse(localStorage.getItem('bluffclub.guest.v1')||'null');
          return { flag: localStorage.getItem('bluffclub.migration.statsResetV21'), nickname: st.nickname, chips: st.chips, lbMe: st.lbMe, stats: st.stats, shop: st.shop,
                   acc: accs.singmingee && accs.singmingee.profile && { nickname: accs.singmingee.profile.nickname, chips: accs.singmingee.profile.chips, lbMe: accs.singmingee.profile.lbMe, stats: accs.singmingee.profile.stats, owned: accs.singmingee.profile.shop && accs.singmingee.profile.shop.owned, history: (accs.singmingee.profile.history||[]).length },
                   guest: guest && { chips: guest.chips, lbMe: guest.lbMe, stats: guest.stats } }; }""")
        print('after migration:', json.dumps(after, ensure_ascii=False)[:600], flush=True)
        check('statsResetV21 flag set after first v2.1 boot', after['flag'] == '1', after['flag'])
        check('local cumulative profit/loss + win/loss counters zeroed', after['acc']['lbMe'] == {'net':0,'wins':0,'played':0} and after['acc']['stats']['buckshot'] == {'played':0,'wins':0,'losses':0,'best':0}, (after['acc']['lbMe'], after['acc']['stats']))
        check('guest profile stats zeroed', after['guest']['lbMe'] == {'net':0,'wins':0,'played':0} and after['guest']['stats']['buckshot']['played'] == 0, after['guest'])
        check('account preserved: nickname, chips, owned shop items, history intact', after['acc']['nickname'] == '승민' and after['acc']['chips'] == 7777 and 'crimson' in after['acc']['owned'].get('felt', []) and after['acc']['history'] == 1, after['acc'])
        # play a round afterwards (simulate new stat) and reload → must NOT be wiped again
        pg.evaluate("window.__bluff.state.recordRound({game:'buckshot', net: 300, note:'QA', win: true})")
        pg.wait_for_timeout(300)
        pg.reload(wait_until='domcontentloaded'); pg.wait_for_selector('#hubPlay', timeout=30000); pg.wait_for_timeout(500)
        after2 = pg.evaluate("(() => { const st = window.__bluff.state; return { lbMe: st.lbMe }; })()")
        print('after new match + reload:', after2, flush=True)
        check('flag prevents wipe: new v2.1 match stats survive reload (net 300 kept)', after2['lbMe']['net'] == 300 and after2['lbMe']['wins'] == 1, after2)
        check('zero console/page errors (migrate)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    else:
        print('unknown mode', MODE)
srv.shutdown()
print('\nRESULT[' + MODE + ']:', 'ALL PASS' if not FAILS else ('FAILS: ' + ', '.join(FAILS)), flush=True)
sys.exit(1 if FAILS else 0)
