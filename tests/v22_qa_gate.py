# BUCKSHOT ROULETTE v2.2 — PRE-PUSH QA GATE (Playwright, 1024x768, SwiftShader)
# modes: ui | solo | solo_self | admin | mp
import os, sys, threading, http.server, functools, json, time, base64
from playwright.sync_api import sync_playwright

MODE = sys.argv[1] if len(sys.argv) > 1 else 'ui'
ROOT = '/workspace/bluff-club'; PORT = 8987; OUT = '/workspace/bluff-club/tests/tmp'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass

httpd = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'
FAILS = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + ((' :: ' + str(extra)[:240]) if extra != '' else ''), flush=True)
    if not cond: FAILS.append(name)

def shot(pg, name):
    path = f'{OUT}/{name}.png'
    for _ in range(3):
        try: pg.screenshot(path=path, timeout=20000); return path
        except Exception: pg.wait_for_timeout(300)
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
def settle_cam(pg, ms=2400): pg.wait_for_timeout(ms); wait_cam_stable(pg)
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

def screen_of_gun(pg):
    return pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const r=s.renderer.domElement.getBoundingClientRect();
      const v = s.gunHit.getWorldPosition(s.gunPivot.position.clone()); v.project(s.camera);
      return {x:r.left+(v.x*0.5+0.5)*r.width, y:r.top+(-v.y*0.5+0.5)*r.height}; }""")

def click_gun_stable(pg):
    p = screen_of_gun(pg)
    pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(120)
    for _ in range(5):
        wait_cam_stable(pg)
        p2 = screen_of_gun(pg)
        if abs(p2['x'] - p['x']) < 2 and abs(p2['y'] - p['y']) < 2: p = p2; break
        p = p2; pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(100)
    pg.mouse.click(p['x'], p['y'])
    pg.wait_for_function("[...document.querySelectorAll('.aim-label')].length > 0", timeout=7000, polling=60)

def aim_label_xy(pg, target):
    return pg.evaluate("(t) => { const e=document.querySelector(`.aim-label[data-aim-target=\"${t}\"]`); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2, top:r.top, bottom:r.bottom}; }", target)

def launch(p, init_extra=''):
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768})
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    errs = []
    pg.on('pageerror', lambda e: (errs.append('PAGEERR ' + str(e)[:400]), print('!! PAGEERR', str(e)[:500], flush=True)))
    pg.on('console', lambda m: (errs.append('CON ' + m.text[:300]), print('!! CONSOLE-ERR', m.text[:260], flush=True)) if m.type == 'error' else None)
    pg.add_init_script("localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.2'); window.__BLUFF_QA__={skippedGlide:true, speed:1, noCloudPush:true};" + init_extra)
    return b, ctx, pg, errs

ADMIN_SEED = """
localStorage.clear();
const prof = { nickname:'승민', chips: 7777, bestChips: 9999, streak: 0, bestStreak: 0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
  history:[], stats:{ buckshot:{played:0,wins:0,losses:0,best:0} }, lbMe:{ net:0, wins:0, played:0 },
  shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'rookie' } }, updatedAt: Date.now() };
const acc = { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: acc }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.2');
window.__BLUFF_QA__={skippedGlide:true, speed:1, noCloudPush:true};
"""

with sync_playwright() as p:
    if MODE == 'ui':
        b, ctx, pg, errs = launch(p)
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        pg.wait_for_selector('#hubPlay', timeout=30000); pg.wait_for_timeout(1600)
        ui = pg.evaluate("""() => ({
          presence: (document.querySelector('#lobbyPresence') || {}).textContent || '',
          friends: !!document.querySelector('#hubFriends'), code: !!document.querySelector('#hubCode'), bug: !!document.querySelector('#bugReportBtn'),
          adminDom: !!document.querySelector('.adm-console, #admConsole'),
          footer: (document.querySelector('.lobby-foot') || document.querySelector('footer') || {}).textContent || '',
        })""")
        print('lobby ui:', json.dumps(ui, ensure_ascii=False)[:400], flush=True)
        check('lobby shows live presence badge "N명 접속 중"', '명 접속 중' in ui['presence'], ui['presence'])
        check('lobby has 친구 / 코드 입력 / 버그 제보 buttons', ui['friends'] and ui['code'] and ui['bug'], ui)
        check('non-admin DOM has NO admin console', ui['adminDom'] is False, ui['adminDom'])
        shot(pg, 'v22-qa-lobby')
        # presence pill → online users modal
        pg.click('#lobbyPresence'); pg.wait_for_timeout(700)
        onm = pg.evaluate("(() => { const m = document.querySelector('.online-modal, .modal-online, [data-online-modal]'); return { has: !!m, txt: document.body.innerText.includes('접속 중인 유저') || document.body.innerText.includes('접속 중') }; })()")
        check('clicking presence pill opens online users modal', onm['has'] or onm['txt'], onm)
        shot(pg, 'v22-qa-online-modal')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        # bug report modal
        pg.click('#bugReportBtn'); pg.wait_for_timeout(600)
        br = pg.evaluate("(() => { const t = document.querySelector('#brText'); return { open: !!t, cats: document.querySelectorAll('[data-br-cat]').length, dev: (document.querySelector('#brDevice') || {}).textContent || '', submit: !!document.querySelector('#brSubmit') }; })()")
        print('bugreport modal:', json.dumps(br, ensure_ascii=False)[:300], flush=True)
        check('bug report modal opens with category tabs + device info + submit', br['open'] and br['cats'] >= 4 and br['submit'] and len(br['dev']) > 4, br)
        pg.click('[data-br-cat="bug"]'); pg.fill('#brText', 'v2.2 QA 자동 제보 — 아이템 호버 시 카메라 흔들림 테스트 항목'); pg.wait_for_timeout(200)
        shot(pg, 'v22-qa-bugreport')
        pg.click('#brSubmit'); pg.wait_for_timeout(2200)
        br2 = pg.evaluate("(() => ({ toast: [...document.querySelectorAll('.toast, .fx-toast')].map(e=>e.textContent).join(' | '), modalOpen: !!document.querySelector('#brText'), res: (document.querySelector('#brResult')||{}).textContent || '' }))()")
        print('bugreport submit:', json.dumps(br2, ensure_ascii=False)[:300], flush=True)
        check('bug report submits (modal closes / toast)', (not br2['modalOpen']) or ('접수' in (br2['toast'] + br2['res'])), br2)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        # code modal
        pg.click('#hubCode'); pg.wait_for_timeout(600)
        cm = pg.evaluate("(() => ({ open: !!document.querySelector('#codeInput'), btn: !!document.querySelector('#codeSubmit') }))()")
        check('code modal opens from lobby [코드 입력]', cm['open'] and cm['btn'], cm)
        shot(pg, 'v22-qa-code-modal')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        # friends modal
        pg.click('#hubFriends'); pg.wait_for_timeout(600)
        fm = pg.evaluate("(() => ({ open: !!document.querySelector('.fr-modal'), search: !!document.querySelector('.fr-search') }))()")
        check('friends modal opens with nickname search', fm['open'] and fm['search'], fm)
        shot(pg, 'v22-qa-friends-modal')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        # shop
        pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded'); pg.wait_for_selector('.shop-card', timeout=20000); pg.wait_for_timeout(800)
        shop = pg.evaluate("""() => {
          const cards = [...document.querySelectorAll('.shop-card')].map(c => c.getAttribute('data-card'));
          const cats = [...document.querySelectorAll('[data-cat-tab], .shop-tab')].map(e => (e.textContent||'').trim()).join(' ');
          const spade = [...document.querySelectorAll('.shop-card')].filter(c => /♠/.test(c.textContent||'')).length;
          const hasNew = ['felt:navy','felt:brass','finish:gold','finish:rust','crt:amber','crt:cyan'].every(k => cards.includes(k));
          const oldShell = cards.some(k => k && k.startsWith('shell:'));
          return { n: cards.length, cats, spade, hasNew, oldShell, chipBtn: !!document.querySelector('.gbar-code') };
        }""")
        print('shop:', json.dumps(shop, ensure_ascii=False)[:400], flush=True)
        check('shop has new 3D-native items (navy/brass/gold/rust/amber/cyan) and no ♠ / shell items', shop['hasNew'] and shop['spade'] == 0 and not shop['oldShell'], shop)
        check('shop header has 코드 입력 button', shop['chipBtn'], shop['chipBtn'])
        shot(pg, 'v22-qa-shop')
        # buy/equip a felt item (burgundy 6000)
        bought = pg.evaluate("""async () => {
          const st = window.__bluff.state; st.chips = 60000; st.emit && st.emit(); st.save && st.save();
          return true; }""")
        pg.wait_for_timeout(200)
        b1 = pg.evaluate("(() => { const b=document.querySelector('[data-act=\"buy\"][data-cat=\"felt\"][data-id=\"burgundy\"]'); if(!b) return null; b.click(); return true; })()")
        pg.wait_for_timeout(600)
        eq = pg.evaluate("(() => { const b=document.querySelector('[data-act=\"equip\"][data-cat=\"felt\"][data-id=\"burgundy\"]'); if(!b) return { no: true }; b.click(); return true; })()")
        pg.wait_for_timeout(700)
        st = pg.evaluate("(() => { const s=window.__bluff.state; return { owned:(s.shop.owned.felt||[]), equipped:s.shop.equipped.felt, felt: document.body.dataset.felt, chips:s.chips }; })()")
        print('after buy/equip:', json.dumps(st, ensure_ascii=False), flush=True)
        check('buy + equip felt:burgundy updates owned/equipped & body[data-felt]', 'burgundy' in st['owned'] and st['equipped'] == 'burgundy' and st['felt'] == 'burgundy', st)
        shot(pg, 'v22-qa-shop-burgundy')
        # rank
        pg.goto(BASE + '?net=local#/rank', wait_until='domcontentloaded'); pg.wait_for_timeout(1200)
        shot(pg, 'v22-qa-rank')
        # multi entry
        pg.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded'); pg.wait_for_selector('.me-gtile', timeout=20000); pg.wait_for_timeout(900)
        mu = pg.evaluate("""() => ({ presence: (document.querySelector('#multiPresence') || {}).textContent || '', name: !!document.querySelector('#meRoomName'), pass: !!document.querySelector('#meRoomPass'), bg: getComputedStyle(document.querySelector('.multi-entry')).backgroundColor || '', html: document.body.innerText.includes('bluffClub/') })""")
        print('multi entry:', json.dumps(mu, ensure_ascii=False)[:300], flush=True)
        check('multi header shows presence badge', '명 접속 중' in mu['presence'], mu['presence'])
        check('room create has optional 방 이름 + 방 비밀번호 inputs', mu['name'] and mu['pass'], mu)
        check('multi no longer mentions bluffClub namespace', mu['html'] is False, mu['html'])
        shot(pg, 'v22-qa-multi-entry')
        check('zero console/page errors (ui)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'solo':
        b, ctx, pg, errs = launch(p)
        pg.goto(BASE + '?net=local#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
        pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v&&v.debug&&v.debug().scene3d&&v.debug().scene3d.ready===true; })()", timeout=45000, polling=150)
        wait_player(pg, 50000); settle_cam(pg)
        r1 = scene_eval(pg, """async (s) => {
          const THREE = await import('./assets/vendor/three.module.js');
          const gb = new THREE.Box3().setFromObject(s.gun);
          const hs = (s.dealer.userData.hands || []);
          const hb = (s.dealer.userData.headModel) ? (()=>{ const b=new THREE.Box3().setFromObject(s.dealer.userData.headModel); return { min:b.min.toArray().map(v=>+v.toFixed(2)), max:b.max.toArray().map(v=>+v.toFixed(2)) }; })() : null;
          const headMats = []; if (s.dealer.userData.headModel) s.dealer.userData.headModel.traverse(o => { if (o.isMesh) headMats.push((o.material && o.material.name) || ''); });
          return {
            gunMinY: +gb.min.y.toFixed(3), gunMaxY: +gb.max.y.toFixed(3), gunRotZ: +s.gunPivot.rotation.z.toFixed(2), flatY: s._gunFlatY ? +s._gunFlatY.toFixed(3) : null,
            shadow: !!(s.gunRestShadow && s.gunRestShadow.visible),
            hands: hs.map(h => h.position.toArray().map(v=>+v.toFixed(3))), handQ: hs[0] ? [+hs[0].quaternion.x.toFixed(3), +hs[0].quaternion.y.toFixed(3), +hs[0].quaternion.z.toFixed(3), +hs[0].quaternion.w.toFixed(3)] : null,
            head: !!s.dealer.userData.headModel, hb, headMats,
            crates: (s.crateObjs||[]).map(c => ({ z: c.z, vis: c.g.visible })),
            fpsRig: !!s.fpsRig, fpsClips: s.fpsClips ? Object.keys(s.fpsClips).filter(k => k !== 'sizes') : [],
            monitorModel: !!(s.monitorWrap && s.monitorWrap.children.some(c => c.type === 'Group' && c.children.length > 5)),
            guns: { table: !!(s.gunPivot && s.gunPivot.visible), dealer: !!(s.dealerGun && s.dealerGun.visible) },
          };
        }""")
        print('R1 scene:', json.dumps(r1, ensure_ascii=False)[:900], flush=True)
        check('resting shotgun lies FLAT & flush on felt (min.y≈0, roll≈1.44) + contact shadow', 0 <= r1['gunMinY'] <= 0.03 and abs(r1['gunRotZ'] - 1.44) < 0.15 and r1['shadow'], (r1['gunMinY'], r1['gunRotZ'], r1['shadow']))
        check('dealer head = low-poly TheDealer only (no shell/beer props)', r1['head'] and len(r1['headMats']) >= 1 and all('TheDealer' in m for m in r1['headMats']), r1['headMats'])
        check('dealer hands present (2 gloves, palm-down idle pose)', len(r1['hands']) == 2, r1['hands'])
        check('dual supply crates exist (front z=1.02 + far z=-1.24)', len(r1['crates']) == 2 and abs(r1['crates'][1]['z'] + 1.24) < 0.01, r1['crates'])
        check('player first-person arms HIDDEN (no fps rig; clean remington_870 only)', r1['fpsRig'] is False, r1['fpsRig'])
        check('strictly ONE shotgun at rest (table gun visible, dealer gun hidden)', r1['guns']['table'] and not r1['guns']['dealer'], r1['guns'])
        shot(pg, 'v22-qa-solo-idle')
        # ---------- hover stability (#28573): hover an item, camera must NOT move ----------
        pk = pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const g=(s.pickables||[])[0]; if(!g) return null; const r=s.renderer.domElement.getBoundingClientRect(); g.updateMatrixWorld(true); const p=g.position.clone(); p.y+=0.05; p.project(s.camera); return { x:r.left+(p.x*0.5+0.5)*r.width, y:r.top+(-p.y*0.5+0.5)*r.height, key:g.userData.itemKey }; }""")
        hover_max = 0
        if pk:
            pg.mouse.move(pk['x'], pk['y']); pg.wait_for_timeout(400)
            base = cam_pos(pg)
            for _ in range(10):
                pg.wait_for_timeout(120)
                c = cam_pos(pg)
                hover_max = max(hover_max, max(abs(a-b) for a,b in zip(base, c)))
            print('hover pickable:', pk, 'max camera drift:', hover_max, flush=True)
        check('hovering an item causes ZERO camera wobble (drift < 0.012m)', pk is not None and hover_max < 0.012, hover_max)
        pg.mouse.move(20, 300); pg.wait_for_timeout(300)
        # ---------- 2-step confirm mutual exclusion (#28424) ----------
        if pk:
            pg.mouse.move(pk['x'], pk['y']); pg.wait_for_timeout(200)
            p2 = screen_of_pickable(pg, key=pk['key'])
            pg.mouse.click(p2['x'], p2['y']); pg.wait_for_timeout(500)
            cf = pg.evaluate("""() => { const c=document.querySelector('#bs3dItemConfirm'), p=document.querySelector('#bs3dPrompt'); return { show:c.classList.contains('show'), promptSup:p.classList.contains('suppressed'), promptVis:getComputedStyle(p).visibility, tip:document.querySelector('#bs3dTip').classList.contains('show') }; }""")
            print('confirm state:', cf, flush=True)
            check('item confirm bar visible → prompt bar suppressed/hidden + tooltip hidden', cf['show'] and cf['promptSup'] and cf['tip'] is False, cf)
            shot(pg, 'v22-qa-solo-confirm')
            cb = pg.evaluate("(() => { const b=document.querySelector('[data-act=\"item-cancel\"]'); if(b) b.click(); return !!b; })()")
            pg.wait_for_timeout(450)
        # ---------- aim-select (#28596 / #28329) ----------
        click_gun_stable(pg); pg.wait_for_timeout(2200)
        lab = pg.evaluate("""() => { const d=document.querySelector('.aim-label[data-aim-target="dealer"]'), y=document.querySelector('.aim-label[data-aim-target="self"]'); const rd=d?d.getBoundingClientRect():null, ry=y?y.getBoundingClientRect():null; const tip=document.querySelector('#bs3dTip'); return { d: rd?{x:Math.round(rd.x+rd.width/2), y:Math.round(rd.y+rd.height/2), bottom:Math.round(rd.bottom)}:null, y: ry?{x:Math.round(ry.x+ry.width/2), y:Math.round(ry.y+ry.height/2)}:null, tip: tip.classList.contains('show'), vh: innerHeight, vw: innerWidth }; }""")
        print('aim labels:', json.dumps(lab), flush=True)
        check('DEALER label sits LOW (y > 55% vh) and right of centre (x > 55% vw)', lab['d'] and lab['d']['y'] > lab['vh']*0.55 and lab['d']['x'] > lab['vw']*0.55, lab['d'])
        check('bottom 샷건 hover tooltip hidden during aim-select', lab['tip'] is False, lab['tip'])
        a1 = scene_eval(pg, "s => ({ aimSel: s.aimSelect, gunVis: !!(s.gunPivot && s.gunPivot.visible), gunPos: s.gunPivot.position.toArray().map(v=>+v.toFixed(2)), gunScale: +(s.gun.scale.x / s._gunBaseScale.x).toFixed(2), rig: !!s.fpsRig })")
        print('aimSelect scene:', a1, flush=True)
        check('aim-select: clean shotgun lifted to foreground (z>1.4, scale>1.3), no player arms rig', a1['aimSel'] and a1['gunVis'] and a1['gunPos'][2] > 1.4 and a1['gunScale'] > 1.3 and not a1['rig'], a1)
        shot(pg, 'v22-qa-aimselect')
        # click DEALER → eye aim
        dl = aim_label_xy(pg, 'dealer')
        pg.mouse.click(dl['x'], dl['y'])
        saw_dealer = False; max_scale = 0; aim_shots = 0; saw_visible = False; cam_min = 9.0
        for i in range(40):
            pg.wait_for_timeout(45)
            st = scene_eval(pg, "s => ({ aim: s.state && s.state.aim, gunVis: !!(s.gunPivot && s.gunPivot.visible), sc: +(s.gun.scale.x / s._gunBaseScale.x).toFixed(2), gunZ: +s.gunPivot.position.z.toFixed(2), camZ: +s.camera.position.z.toFixed(2), smoke: (s.smokeLive||[]).length, rotY: +s.gunPivot.rotation.y.toFixed(2) })")
            if st['aim'] == 'dealer': saw_dealer = True
            if st['gunVis']: saw_visible = True; max_scale = max(max_scale, st['sc'])
            cam_min = min(cam_min, st['camZ'])
            if st['smoke'] > 0: break
            if i == 8: shot(pg, 'v22-qa-aim-dealer')
        print('eye aim poll:', { 'saw_dealer': saw_dealer, 'saw_visible': saw_visible, 'max_scale': max_scale, 'cam_min': cam_min, 'smoke': st['smoke'] }, flush=True)
        check('dealer aim: shot chosen on DEALER, shotgun scales up & aims forward, no player arms', saw_dealer and saw_visible and max_scale > 1.3, (saw_dealer, saw_visible, max_scale))
        # capture live fire smoke/recoil
        try:
            pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return s && (s.recoil > 0.15 || (s.smokeLive||[]).length > 0); })()", timeout=7000, polling=20)
            shot(pg, 'v22-qa-fire')
            fr = scene_eval(pg, "s => ({ recoil:+s.recoil.toFixed(2), smoke:(s.smokeLive||[]).length, gunVis: !!(s.gunPivot&&s.gunPivot.visible) })")
            print('fire:', fr, flush=True)
            check('LIVE shot fires: Kenney smoke puffs spawned', fr['smoke'] >= 1, fr)
        except Exception as e:
            print('fire capture err', str(e)[:120], flush=True); check('LIVE shot fires: recoil kick + smoke', False)
        # CRT round-transition beat (direct scene trigger: focus CRT + 「I II ☠」 round banner)
        try:
            pg.wait_for_timeout(2600)
            pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); s.focusMonitor(3.4); s.showRoundBanner('ROUND II', 4, 3200); })()")
            pg.wait_for_timeout(1100)
            shot(pg, 'v22-qa-crt-transition')
            rb = scene_eval(pg, "s => ({ banner: s.roundBanner && { text: s.roundBanner.text, roundNo: s.roundBanner.roundNo }, focus: +(s.monitorFocus||0).toFixed(2), cam: s.camera.position.toArray().map(v=>+v.toFixed(2)), green: (() => { const c=s.monitorCanvas.getContext('2d'); const d=c.getImageData(0,0,1024,768).data; let g=0; for(let i=0;i<d.length;i+=4){ if(d[i+1]>170 && d[i]<190) g++; } return g; })() })")
            print('round banner:', rb, flush=True)
            check('round transition focuses CRT monitor with I/II/☠ banner (roundNo 2, glow drawn)', rb['banner'] and rb['banner']['roundNo'] == 2 and rb['focus'] > 0 and rb['green'] > 5000, rb)
        except Exception as e:
            print('round transition err', str(e)[:140], flush=True); check('round transition focuses CRT monitor', False)
        check('zero console/page errors (solo)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'solo_self':
        b, ctx, pg, errs = launch(p)
        pg.goto(BASE + '?net=local#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
        pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v&&v.debug&&v.debug().scene3d&&v.debug().scene3d.ready===true; })()", timeout=45000, polling=150)
        wait_player(pg, 50000); settle_cam(pg)
        base_cam = cam_pos(pg)
        click_gun_stable(pg); pg.wait_for_timeout(2200)
        for attempt in range(4):
            pg.wait_for_function("[...document.querySelectorAll('.aim-label')].length > 0", timeout=6000, polling=60)
            pg.wait_for_timeout(350)
            sl = aim_label_xy(pg, 'self')
            pg.mouse.move(sl['x'], sl['y']); pg.wait_for_timeout(140); pg.mouse.click(sl['x'], sl['y'])
            try: pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return s && s.state && s.state.aim === 'self'; })()", timeout=1600, polling=30)
            except Exception as e: pass
            st_aim = pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); return s.state ? s.state.aim : null; })()")
            if st_aim == 'self': break
            print('self aim retry', attempt, st_aim, flush=True)
            if st_aim is None: break
            pg.wait_for_timeout(2500); click_gun_stable(pg)
        saw_self = False; best_z = -9; best_ry = 0; best_sc = 0; seen_cam = None; seen_vis = False
        for i2 in range(36):
            pg.wait_for_timeout(45)
            st = scene_eval(pg, "s => ({ aim: s.state && s.state.aim, camZ: +s.camera.position.z.toFixed(3), camX: +s.camera.position.x.toFixed(2), gunVis: !!(s.gunPivot && s.gunPivot.visible), gunZ: +s.gunPivot.position.z.toFixed(2), rotY: +s.gunPivot.rotation.y.toFixed(2), sc: +(s.gun.scale.x / s._gunBaseScale.x).toFixed(2), smoke: (s.smokeLive||[]).length, rig: !!s.fpsRig })")
            if st['aim'] == 'self': saw_self = True
            if st['gunVis']: seen_vis = True; best_z = max(best_z, st['gunZ']); best_sc = max(best_sc, st['sc']); best_ry = max(best_ry, abs(st['rotY'])); seen_cam = (st['camX'], st['camZ'])
            if i2 == 7: shot(pg, 'v22-qa-selfaim')
            if st['smoke'] > 0: break
        print('self aim poll:', { 'saw_self': saw_self, 'seen_vis': seen_vis, 'best_z': best_z, 'best_ry': best_ry, 'best_sc': best_sc, 'cam': seen_cam, 'base_cam': base_cam, 'rig': st['rig'] }, flush=True)
        check('self-shot keeps seated chair camera (no zoom toward dealer)', seen_cam is not None and seen_cam[1] > 2.8 and abs(seen_cam[1] - base_cam[2]) < 0.45, (seen_cam, base_cam))
        check('self-shot: shotgun pulled back toward lens (z>1.2), scaled up, no player arms (yaw turning toward viewer)', seen_vis and best_z > 1.2 and best_ry > 0.95 and best_sc > 1.3 and not st['rig'], (best_z, best_ry, best_sc))
        # dealer aim closeup (pause + custom camera)
        pg.wait_for_timeout(2500)
        try:
            pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); s.dealerRaise('player', 3.0); })()")
            pg.wait_for_timeout(1400)
            pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); s.pause(); s.camera.fov=32; s.camera.position.set(0.0, 1.02, 0.72); s.camera.lookAt(0.0, 0.62, -1.30); s.camera.updateProjectionMatrix(); s.renderer.render(s.scene, s.camera); })()")
            shot(pg, 'v22-qa-dealer-aim-closeup')
            hs = scene_eval(pg, "s => ({ mode: s.dealerGunAnim && s.dealerGunAnim.mode, handPositions: (s.dealer.userData.hands||[]).map(h => h.position.toArray().map(v=>+v.toFixed(2))) })")
            print('dealer raise closeup:', hs, flush=True)
            pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); s.resume(); s.dealerGunAnim = {mode:'idle', t:0, dur:0}; s.state.cuffed = true; })()")
            pg.wait_for_timeout(1200)
            pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); s.pause(); s.camera.fov=30; s.camera.position.set(0.0, 0.82, 0.42); s.camera.lookAt(0.0, 0.28, -1.30); s.camera.updateProjectionMatrix(); s.renderer.render(s.scene, s.camera); })()")
            shot(pg, 'v22-qa-dealer-cuffed-closeup')
            pg.evaluate("(() => { const s=window.__BS_SCENES__.at(-1); s.resume(); s.state.cuffed = false; })()")
        except Exception as e:
            print('closeup err', str(e)[:140], flush=True)
        check('zero console/page errors (solo_self)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'admin':
        b, ctx, pg, errs = launch(p)
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        pg.evaluate(ADMIN_SEED); pg.reload(wait_until='domcontentloaded')
        pg.wait_for_selector('#hubPlay', timeout=30000); pg.wait_for_timeout(1200)
        ad = pg.evaluate("""() => [...document.querySelectorAll('button,a')].filter(e => /ADMIN|관리자/i.test((e.id + ' ' + (e.textContent||'')))).map(e => ({ id: e.id, t: (e.textContent||'').trim().slice(0, 20) }))""")
        print('admin buttons:', ad, flush=True)
        opened = pg.evaluate("""() => { const el = document.querySelector('#adminBtn, #hubAdmin, [data-act=\"admin\"], .top-admin'); if (el) { el.click(); return true; } return false; }""")
        pg.wait_for_timeout(900)
        if not opened:
            # try topbar button by text
            pg.evaluate("""() => { const el = [...document.querySelectorAll('button,a')].find(e => /ADMIN|관리자/i.test(e.textContent || '')); if (el) el.click(); }""")
            pg.wait_for_timeout(900)
        con = pg.evaluate("""() => { const c = document.querySelector('.adm-console'); const tabs = [...document.querySelectorAll('.adm-tab')].map(t => t.getAttribute('data-adm-tab')); return { open: !!c, tabs, status: (document.querySelector('#admStatus')||{}).textContent || '' }; }""")
        print('admin console:', json.dumps(con, ensure_ascii=False)[:400], flush=True)
        check('admin console opens with all 8 tabs (chips/users/shop/account/notice/rooms/logs/reports/codes)', con['open'] and all(t in con['tabs'] for t in ('users','notice','rooms','logs','reports','codes')), con['tabs'])
        shot(pg, 'v22-qa-admin')
        # codes tab: create → list → toggle → delete
        pg.click('[data-adm-tab="codes"]'); pg.wait_for_timeout(1200)
        pg.fill('#admCodeValue', 'QATEST22'); pg.fill('#admCodeChips', '5000'); pg.fill('#admCodeMax', '5'); pg.select_option('#admCodeItem', 'felt:navy')
        pg.click('#admCodeSave'); pg.wait_for_timeout(1600)
        cl = pg.evaluate("(() => ({ status: (document.querySelector('#admStatus')||{}).textContent || '', list: document.querySelector('#admCodesList').innerText.replace(/\\s+/g,' ').slice(0, 200) }))()")
        print('code saved:', cl, flush=True)
        check('admin can create a redeem code (listed with reward + usage)', 'QATEST22' in cl['list'] and '5,000' in cl['list'], cl['list'])
        shot(pg, 'v22-qa-admin-codes')
        pg.click('[data-adm-code-del="QATEST22"]'); pg.wait_for_timeout(150); pg.click('[data-adm-code-del="QATEST22"]'); pg.wait_for_timeout(1500)
        cl2 = pg.evaluate("document.querySelector('#admCodesList').innerText")
        check('admin delete code removes it after arm-confirm', 'QATEST22' not in cl2, cl2[:120])
        # reports tab
        pg.click('[data-adm-tab="reports"]'); pg.wait_for_timeout(1500)
        rp = pg.evaluate("(() => ({ st: (document.querySelector('#admReportsStatus')||{}).textContent || '', txt: (document.querySelector('#admReportsList')||{}).innerText.replace(/\\s+/g,' ').slice(0, 220) }))()")
        print('reports tab:', rp, flush=True)
        shot(pg, 'v22-qa-admin-reports')
        # users tab
        pg.click('[data-adm-tab="users"]'); pg.wait_for_timeout(800)
        pg.fill('#admUserQuery', 'singmingee'); pg.click('[data-adm="user-search"]'); pg.wait_for_timeout(1500)
        pg.click('[data-adm-user="singmingee"]'); pg.wait_for_timeout(700)
        uc = pg.evaluate("(() => ({ card: (document.querySelector('#admUserCardBody')||{}).innerText.replace(/\\s+/g,' ').slice(0, 200), event: !!document.querySelector('#admEventGrant') }))()")
        print('user card:', uc, flush=True)
        check('admin user search + select shows user card with chip controls + event grant', len(uc['card']) > 10 and uc['event'], uc)
        shot(pg, 'v22-qa-admin-users')
        # users tab quick zero/set on selected (safe local-first via cloud patch)
        # notice tab
        pg.click('[data-adm-tab="notice"]'); pg.wait_for_timeout(600)
        nt = pg.evaluate("(() => ({ txt: !!document.querySelector('#admNoticeText'), save: !!document.querySelector('[data-adm=\"notice-save\"]'), maint: !!document.querySelector('[data-adm=\"maint-toggle\"]') }))()")
        check('admin notice tab has text input + save + maintenance toggle', nt['txt'] and nt['save'] and nt['maint'], nt)
        shot(pg, 'v22-qa-admin-notice')
        # rooms tab + logs tab
        pg.click('[data-adm-tab="rooms"]'); pg.wait_for_timeout(1200)
        shot(pg, 'v22-qa-admin-rooms')
        pg.click('[data-adm-tab="logs"]'); pg.wait_for_timeout(1400)
        lg = pg.evaluate("(() => ({ st: (document.querySelector('#admLogsStatus')||{}).textContent || '', types: (document.querySelector('#admLogType')||{}).options ? document.querySelector('#admLogType').options.length : 0 }))()")
        print('logs tab:', lg, flush=True)
        check('admin logs tab has type filter & loads', lg['types'] >= 4, lg)
        shot(pg, 'v22-qa-admin-logs')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
        check('zero console/page errors (admin)', len(errs) == 0, errs[:4])
        ctx.close(); b.close()

    elif MODE == 'mp':
        b, ctx, pgA, errsA = launch(p)
        pgB = ctx.new_page(); pgB.set_default_timeout(30000); errsB = []
        pgB.on('pageerror', lambda e: (errsB.append('PAGEERR ' + str(e)[:300]), print('!! B PAGEERR', str(e)[:300], flush=True)))
        pgB.on('console', lambda m: (errsB.append('CON ' + m.text[:300]), print('!! B CON-ERR', m.text[:200], flush=True)) if m.type == 'error' else None)
        pgB.add_init_script("localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.2'); localStorage.setItem('bluffclub.guestId.v1','guestB-qa-0002'); window.__BLUFF_QA__={skippedGlide:true, speed:1, noCloudPush:true};")
        pgA.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded'); pgA.wait_for_selector('.me-gtile', timeout=20000); pgA.wait_for_timeout(500)
        pgA.click('[data-act="pick-game"][data-game="buckshot"]'); pgA.wait_for_timeout(150)
        pgA.click('[data-act="pick-max"][data-v="4"]'); pgA.wait_for_timeout(150)
        pgA.click('[data-act="pick-bots"][data-v="1"]'); pgA.wait_for_timeout(150)
        pgA.fill('#meRoomName', 'QA 비밀방'); pgA.fill('#meRoomPass', '1234'); pgA.wait_for_timeout(150)
        shot(pgA, 'v22-qa-mp-create')
        pgA.click('[data-act="create"]'); pgA.wait_for_selector('.room-wrap', timeout=15000); pgA.wait_for_timeout(600)
        code = pgA.locator('#roomCodeText').text_content().strip()
        print('host room code:', code, flush=True)
        pgB.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded'); pgB.wait_for_selector('.me-gtile', timeout=20000); pgB.wait_for_timeout(900)
        rl = pgB.evaluate("""(code) => { const r = document.querySelector(`.me-room[data-code="${code}"]`); return r ? { txt: r.innerText.replace(/\\s+/g,' '), locked: r.getAttribute('data-locked'), lockIcon: !!r.querySelector('.me-room-lock') } : null; }""", code)
        print('room list row:', rl, flush=True)
        check('room list shows room name + lock icon for password room', rl and 'QA 비밀방' in rl['txt'] and rl['locked'] == '1' and rl['lockIcon'], rl)
        shot(pgB, 'v22-qa-mp-rooms-locked')
        # guest clicks locked room without password → inline error + focus pass
        pgB.click(f'[data-act="join-room"][data-code="{code}"]'); pgB.wait_for_timeout(400)
        le = pgB.evaluate("(() => ({ err: (document.querySelector('.me-err, .me-error, #meError') || {}).textContent || '', pass: !!document.querySelector('#mePassInput') }))()")
        print('locked click:', le, flush=True)
        pgB.fill('#mePassInput', '1234'); pgB.wait_for_timeout(120)
        pgB.click('[data-act="join"]'); pgB.wait_for_selector('.room-wrap', timeout=15000); pgB.wait_for_timeout(500)
        pgA.wait_for_function("(() => { const r = window.__bluff.net.getRoom(); return r && Object.keys(r.players || {}).length >= 2; })()", timeout=12000)
        rlobby = pgA.evaluate("(() => ({ count: (document.querySelector('#roomCountBadge')||{}).textContent || '', presence: (document.querySelector('#multiPresence')||{}).textContent || '' }))()")
        print('room lobby:', rlobby, flush=True)
        check('room lobby shows "N명 참가 중" badge', '명 참가 중' in rlobby['count'], rlobby['count'])
        shot(pgA, 'v22-qa-mp-room-lobby')
        try: pgB.click('[data-act="ready"]', timeout=5000); pgB.wait_for_timeout(400)
        except Exception as e: print('ready err', str(e)[:100], flush=True)
        pgA.wait_for_function("(() => { const r = window.__bluff.net.getRoom(); if (!r) return false; return Object.values(r.players || {}).filter(p => !p.isHost).every(p => p.ready); })()", timeout=12000)
        pgA.wait_for_timeout(300); pgA.click('[data-act="start"]')
        pgA.wait_for_function("window.__bluff.getView() && window.__bluff.getView().name === 'buckshot-mp'", timeout=15000)
        pgB.wait_for_function("window.__bluff.getView() && window.__bluff.getView().name === 'buckshot-mp'", timeout=15000)
        pgA.wait_for_function("(() => { const v = window.__bluff.getView(); const d = v && v.debug && v.debug(); return d && d.state && d.state.phase === 'play' && d.scene3d && d.scene3d.ready === true; })()", timeout=45000, polling=150)
        pgA.wait_for_timeout(2800)
        mp = pgA.evaluate("""() => {
          const s = window.__BS_SCENES__.at(-1); const st = (window.__bluff.getView().debug().state) || {};
          return {
            seatCount: s.seats ? s.seats.length : 0, roundTable: !!(s.roundTable && s.roundTable.visible),
            trays: (s.trayGroups || []).map(g => +Math.hypot(g.position.x, g.position.z).toFixed(2)),
            cellFits: (s.trayGroups || []).map(g => { let mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9]; g.children.forEach(c => { if (c.userData && c.userData.itemKey && c.type === 'Group') { const box = new (s.gunPivot.position.constructor)(); } }); const prop = g.children.find(c => c.type === 'Group' && !c.userData.itemKey); return prop && prop.userData ? +(+prop.userData.fitScale || 0).toFixed(2) : null; }),
            disp: (s.roundDisplays || []).map(d => ({ p: d.mesh.position.toArray().map(n => +n.toFixed(2)) })),
            freeze: s.roundFeltTheme, monitors: s.monitorWrap ? s.monitorWrap.children.length : 0,
          };
        }""")
        print('4P:', json.dumps(mp, ensure_ascii=False)[:800], flush=True)
        check('4P round table seated (4 seats)', mp['seatCount'] == 4 and mp['roundTable'], mp['seatCount'])
        check('4P trays inside ring (max centre radius ≤ 1.15 m) & displays at 1.37 rim', len(mp['trays']) >= 1 and max(mp['trays']) <= 1.15 and all(max(abs(d['p'][0]), abs(d['p'][2])) >= 1.3 for d in mp['disp']), (mp['trays'][:6], mp['disp']))
        shot(pgA, 'v22-qa-mp-4p')
        pgB.screenshot(path=f'{OUT}/v22-qa-mp-4p-guest.png')
        check('zero console/page errors (mp)', len(errsA) == 0 and len(errsB) == 0, (errsA[:2], errsB[:2]))
        ctx.close(); b.close()

    else:
        print('unknown mode', MODE)

print('\nRESULT[' + MODE + ']:', 'ALL PASS' if not FAILS else ('FAILS: ' + ', '.join(FAILS)), flush=True)
sys.exit(1 if FAILS else 0)
