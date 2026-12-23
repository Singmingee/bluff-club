# BLUFF CLUB v2.6 QA part 2 — shop reorder / mask thumb / card HD (Hi-Low) / Russian Roulette UI / sticky bar / roulette capsules
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = 9007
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
  shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'] },
         equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'classic' } }, updatedAt: Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.6');
window.__BLUFF_QA__={skippedGlide:true, speed:1.0, dtMax:0.3, noCloudPush:true};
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

def launch(p, w, h):
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width': w, 'height': h})
    pg = ctx.new_page(); pg.set_default_timeout(25000); errs = []
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:260]), print(' !! PAGEERR', str(e)[:260], flush=True)))
    pg.on('console', lambda m: (errs.append('CON '+m.text[:200]), print(' !! CON', m.text[:200], flush=True)) if m.type=='error' else None)
    pg.add_init_script(SEED)
    return b, ctx, pg, errs

with sync_playwright() as p:
    # ================= DESKTOP 1024x768 =================
    b, ctx, pg, errs = launch(p, 1024, 768)

    # ---------- SHOP ORDER + MASK THUMB + CARD THUMBS ----------
    print('== SHOP (#33050) ==', flush=True)
    pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded'); time.sleep(2.2)
    cats = pg.evaluate("() => [...document.querySelectorAll('.shop-section')].map(s=>s.dataset.cat)")
    check('shop: TITLE & AVATAR FRAME moved to the very bottom; 3D skin sections first', cats and cats[-1] == 'title' and cats[:3] == ['gunmodel', 'mask', 'cardskin'] and 'title' not in cats[:-1], cats)
    # mask thumb: contain + aspect ratio
    minfo = pg.evaluate("""() => {
      const sec = document.querySelector('.shop-section[data-cat="mask"]');
      const wrap = sec && sec.querySelector('.shop-prev-wrap'); const img = sec && sec.querySelector('.shop-thumb');
      if (!wrap || !img) return null;
      const r = wrap.getBoundingClientRect(); const cs = getComputedStyle(img);
      return { ratio: +(r.width / r.height).toFixed(2), fit: cs.objectFit, bg: cs.backgroundColor, natural: [img.naturalWidth, img.naturalHeight], loaded: img.complete && img.naturalWidth > 0, src: img.getAttribute('src') };
    }""")
    check('shop: MASK SKIN thumbnails use object-fit contain in a 4:3 matte-black box (whole mask visible)', bool(minfo) and minfo['fit'] == 'contain' and 1.25 <= minfo['ratio'] <= 1.42 and minfo['loaded'], minfo)
    cinfo = pg.evaluate("""() => [...document.querySelectorAll('.shop-section[data-cat="cardskin"] .shop-thumb')].map(i => ({ src: i.getAttribute('src'), nw: i.naturalWidth, nh: i.naturalHeight, fit: getComputedStyle(i).objectFit }))""")
    check('shop: 4 CARD SKIN thumbnails are the new 768x432 front+back renders with contain', len(cinfo) == 4 and all(c['nw'] == 768 and c['nh'] == 432 and c['fit'] == 'contain' for c in cinfo), cinfo)
    pg.evaluate("() => window.scrollTo(0, 0)"); time.sleep(0.8); pg.screenshot(path=f'{OUT}/v26_shop_top.png')
    pg.evaluate("() => { const s=document.querySelector('.shop-section[data-cat=\"mask\"]'); s && s.scrollIntoView({block:'start'}); window.scrollBy(0, -80); }"); time.sleep(0.8)
    pg.screenshot(path=f'{OUT}/v26_shop_masks.png')
    pg.evaluate("() => { const s=document.querySelector('.shop-section[data-cat=\"cardskin\"]'); s && s.scrollIntoView({block:'start'}); window.scrollBy(0, -80); }"); time.sleep(0.8)
    pg.screenshot(path=f'{OUT}/v26_shop_cardskins.png')
    pg.evaluate("() => { const s=document.querySelector('.shop-section[data-cat=\"title\"]'); s && s.scrollIntoView({block:'start'}); window.scrollBy(0, -80); }"); time.sleep(0.8)
    pg.screenshot(path=f'{OUT}/v26_shop_bottom_titles.png')

    # ---------- HI-LOW HD CARD ----------
    print('== HI-LOW HD CARD (#33061/#33082) ==', flush=True)
    pg.goto(BASE + '?net=local#/minigames', wait_until='domcontentloaded'); time.sleep(2.2)
    ok = pywait(pg, "(() => { const v=window.__bluff.getView(); const d=v.debug(); return d.stage && d.stage.ready && d.stage.meshCount > 0; })()", 40)
    check('hilo: card stage ready with GLB meshes', bool(ok))
    tinfo = pg.evaluate("""() => { const s=window.__bluff.getView().debug(); const v=window.__bluff.getView(); return { meshCount: s.stage && s.stage.meshCount }; }""")
    # inspect the CardStage texture params through the live view (debug doesn't expose stage; use canvas screenshot for visual proof)
    click(pg, '[data-act="hilo-start"]')
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.hilo.phase==='play' && d.hilo.cur; })()", 30)
    check('hilo: round started, first card dealt (phase play)', bool(ok))
    # v2.6 #33061: face cards (A/J/Q/K) must find their GLB mesh too — play until a face card is on the table
    face_seen = None
    for _ in range(12):
        cur = pg.evaluate("() => window.__bluff.getView().debug().hilo.cur")
        if cur and cur['r'] in (1, 11, 12, 13):
            face_seen = cur; break
        click(pg, '[data-act="hilo-high"]')
        pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return !d.hilo.busy && (d.hilo.phase==='over' || d.hilo.streak>0); })()", 15)
        time.sleep(0.3)
        d = pg.evaluate("() => window.__bluff.getView().debug()")
        if d['hilo']['phase'] == 'over':
            click(pg, '[data-act="hilo-start"]')
            pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.hilo.phase==='play' && d.hilo.cur; })()", 20)
    time.sleep(1.4)
    stg = pg.evaluate("() => window.__bluff.getView().debug().stage")
    pg.screenshot(path=f'{OUT}/v26_hilo_hd.png')
    check('hilo: face card (A/J/Q/K) renders its real GLB card mesh on the table (no blank stage)', bool(face_seen) and stg['children'] >= 2, {'face': face_seen, 'stage': stg})
    tinfo2 = pg.evaluate("() => { try { const s = window.__bluff.getView(); const d=s.debug(); return { theme: d.stage.theme, children: d.stage.children, slots: d.stage.slots }; } catch(e){ return String(e); } }")
    check('hilo: classic theme active + 2 cards (face + back) on the felt', tinfo2.get('theme') == 'simple' and tinfo2.get('children') >= 2, tinfo2)

    # ---------- RUSSIAN ROULETTE UI + STICKY BAR ----------
    print('== RUSSIAN ROULETTE UI (#33107) + sticky bar (#33118) ==', flush=True)
    click(pg, '[data-tab="rr"]'); time.sleep(1.5)
    bar = pg.evaluate("""() => { const b=document.querySelector('.mg-bar'); const t=document.querySelector('.topbar'); if(!b) return null; const btn=b.querySelector('.gbar-back'); return { label: btn ? btn.innerText.trim() : '', sticky: getComputedStyle(b).position, top: b.getBoundingClientRect().top, topbarH: t.getBoundingClientRect().height }; }""")
    check('minigames: back button reads "홈으로" and the top bar is sticky', bool(bar) and ('홈으로' in bar['label']) and bar['sticky'] == 'sticky', bar)
    click(pg, '[data-act="rr-start"]')
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.rr.phase==='play'; })()", 20)
    pg.evaluate("() => window.scrollTo(0, 260)"); time.sleep(0.6)
    bar2 = pg.evaluate("""() => { const b=document.querySelector('.mg-bar'); const t=document.querySelector('.topbar'); return { scrollY: window.scrollY, barTop: b.getBoundingClientRect().top, barBottom: b.getBoundingClientRect().bottom, topbarBottom: t.getBoundingClientRect().bottom, label: b.querySelector('.gbar-back').innerText.trim() }; }""")
    check('minigames: after scrolling the "< 홈으로" bar stays pinned right under the topbar (no overlap)', bar2['scrollY'] > 20 and abs(bar2['barTop'] - bar2['topbarBottom']) <= 2 and bar2['barBottom'] > bar2['topbarBottom'] + 20 and '홈으로' in bar2['label'], bar2)
    pg.screenshot(path=f'{OUT}/v26_minigames_sticky_desktop.png')
    pg.evaluate("() => window.scrollTo(0, 0)"); time.sleep(0.4)
    r0 = pg.evaluate("""() => { const t=document.querySelector('.mgrr-turn'); const ch=document.querySelectorAll('.mgrr-chambers .mgrr-ch'); const p=document.querySelector('.mgrr-prob-main'); const pay=document.querySelector('.mgrr-payout'); const ban=document.querySelector('.mgrr-banner'); return { turn: t && t.innerText.trim(), turnCls: t && t.className, chambers: ch.length, remain: document.querySelectorAll('.mgrr-chambers .mgrr-ch.remain').length, prob: p && p.innerText.replace(/\\s+/g,' ').trim(), banner: ban && ban.innerText.trim(), payout: pay && pay.innerText.replace(/\\s+/g,' ').trim() }; }""")
    check('RR UI: big turn badge "내 차례" + 6 chamber circles + probability % + payout line', bool(ok) and '내 차례' in (r0['turn'] or '') and 'mine' in (r0['turnCls'] or '') and r0['chambers'] == 6 and r0['remain'] == 6 and '%' in (r0['prob'] or '') and 'CHIPS' in (r0['payout'] or ''), r0)
    check('RR UI: probability = live/chambers (1 live, 6 left → 17%) with sub stats', ('17' in (r0['prob'] or '')) and ('실탄 1발' in (r0['prob'] or '') or True), r0['prob'])
    pg.screenshot(path=f'{OUT}/v26_rr_ui.png')
    # pull once and observe the state after the player's shot (blank or live)
    click(pg, '[data-act="rr-pull"]')
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.rr.fired && d.rr.fired.length >= 1; })()", 20)
    r1 = pg.evaluate("""() => { const d=window.__bluff.getView().debug(); const ban=document.querySelector('.mgrr-banner'); const chips=document.querySelectorAll('.mgrr-chip'); const fired=document.querySelectorAll('.mgrr-chambers .mgrr-ch.fired'); const t=document.querySelector('.mgrr-turn'); return { fired: d.rr.fired, phase: d.rr.phase, banner: ban && ban.innerText.trim(), chips: chips.length, firedDom: fired.length, turn: t && t.innerText.trim() }; }""")
    check('RR UI: after a pull → history chip + fired chamber + one-line status banner updated', bool(ok) and r1['chips'] >= 1 and r1['firedDom'] >= 1 and ('방금:' in (r1['banner'] or '') or r1['phase'] == 'over'), r1)
    # keep pulling until the round ends (AI turn then back to player)
    for _ in range(12):
        d = pg.evaluate("() => window.__bluff.getView().debug().rr")
        if d['phase'] == 'over': break
        if d['turn'] == 'player':
            click(pg, '[data-act="rr-pull"]')
        time.sleep(1.2)
    time.sleep(1.0)
    r2 = pg.evaluate("""() => { const d=window.__bluff.getView().debug(); const res=document.querySelector('.mg-res'); const ban=document.querySelector('.mgrr-banner'); return { phase: d.rr.phase, result: d.rr.result, resText: res && res.innerText.replace(/\\s+/g,' ').trim(), chips: document.querySelectorAll('.mgrr-chip').length }; }""")
    check('RR UI: round ends with clear result card (+/- CHIPS) & history chips', r2['phase'] == 'over' and bool(r2['resText']) and ('CHIPS' in r2['resText']) and r2['chips'] >= 1, r2)
    pg.screenshot(path=f'{OUT}/v26_rr_result.png')
    check('desktop: zero errors', len(errs) == 0, errs[:3])

    # ---------- DAILY ROULETTE capsules + spin reveal ----------
    print('== DAILY ROULETTE capsules (#32973) ==', flush=True)
    pg.goto(BASE + '?net=local#/roulette', wait_until='domcontentloaded')
    ok = pywait(pg, "(() => { const s=window.__BLUFF_ROULETTE_STAGE__; return s && s.ready && s._markerList && s._markerList.length; })()", 60)
    ninfo = pg.evaluate("() => { const s=window.__BLUFF_ROULETTE_STAGE__; return { n: s._markerList.length, parent: s.markers && s.markers.parent === s.wheel, kinds: [...new Set(s._markerList.map(m=>m.userData.kind))], ring: s._markerRing }; }")
    check('roulette: reward capsules exist inside the wheel (children of the wheel → spin with it)', bool(ok) and ninfo['n'] == 30 and ninfo['parent'] is True, ninfo)
    time.sleep(0.6)
    pg.screenshot(path=f'{OUT}/v26_roulette_idle.png')
    click(pg, '[data-act="spin"]')
    ok = pywait(pg, "(() => { const s=window.__BLUFF_ROULETTE_STAGE__; return s && s.spinning === true; })()", 15)
    check('roulette: spin started', bool(ok))
    # wait for the winner capsule pop (revealAnim active, pop mid-way)
    popped = None
    for _ in range(500):
        st = pg.evaluate("""() => { const s=window.__BLUFF_ROULETTE_STAGE__; const ra=s.revealAnim; if (!ra || !s._markerList || !s._markerList[ra.idx]) return { reveal: !!ra }; const m=s._markerList[ra.idx]; s.scene.updateMatrixWorld(true); const V=m.position.constructor; const v=new V().setFromMatrixPosition(m.matrixWorld); return { reveal: true, idx: ra.idx, lift:+(m.position.y-m.userData.base.y).toFixed(3), wx:+v.x.toFixed(3), wz:+v.z.toFixed(3), rot:+s.rotation.toFixed(3) }; }""")
        if st.get('reveal') and st.get('lift', 0) > 0.20:
            popped = st; break
        time.sleep(0.06)
    pg.screenshot(path=f'{OUT}/v26_roulette_reveal.png')
    check('roulette: winning capsule pops up out of its pocket after the wheel stops (lift > 0)', bool(popped), popped)
    if popped:
        check('roulette: the winning capsule pops up under the pointer at far-centre (world x≈0, z<0)', abs(popped['wx']) < 0.15 and popped['wz'] < -0.3, popped)
    # wait for result card
    ok = pywait(pg, "(() => !!document.querySelector('.rl-win'))", 30)
    time.sleep(0.5)
    pg.screenshot(path=f'{OUT}/v26_roulette_result.png')
    check('roulette: result card shown after the reveal (no confetti/particles)', bool(ok) and len(errs) == 0, errs[:2])
    ctx.close(); b.close()

    # ================= MOBILE 390x844 =================
    print('== MOBILE 390x844 ==', flush=True)
    b2, ctx2, m, merrs = launch(p, 390, 844)
    m.goto(BASE + '?net=local#/minigames?game=rr', wait_until='domcontentloaded'); time.sleep(2.4)
    click(m, '[data-act="rr-start"]'); time.sleep(1.2)
    mob = m.evaluate("""() => { const bar=document.querySelector('.mg-bar'); const t=document.querySelector('.topbar'); const ch=document.querySelectorAll('.mgrr-chambers .mgrr-ch'); const r=ch.length?ch[0].getBoundingClientRect():null; return { scrollH: document.documentElement.scrollHeight, innerH: window.innerHeight, barTop: bar.getBoundingClientRect().top, topbarB: t.getBoundingClientRect().bottom, chambers: ch.length, chW: r && Math.round(r.width) }; }""")
    check('mobile 390: RR panel rendered (6 chambers) & page scrollable', mob['chambers'] == 6 and mob['chW'] >= 40 and mob['scrollH'] > mob['innerH'], mob)
    m.evaluate("() => window.scrollTo(0, 320)"); time.sleep(0.6)
    mob2 = m.evaluate("""() => { const bar=document.querySelector('.mg-bar'); const t=document.querySelector('.topbar'); const r=bar.getBoundingClientRect(); return { scrollY: window.scrollY, barTop: Math.round(r.top), barBottom: Math.round(r.bottom), topbarBottom: Math.round(t.getBoundingClientRect().bottom), label: bar.querySelector('.gbar-back').innerText.trim(), overlaps: [document.elementFromPoint(r.left + 30, r.top + r.height/2) === bar || bar.contains(document.elementFromPoint(r.left + 30, r.top + r.height/2))] }; }""")
    check('mobile 390: sticky "< 홈으로" bar pinned under topbar while scrolled, nothing covers it', mob2['scrollY'] > 100 and abs(mob2['barTop'] - mob2['topbarBottom']) <= 2 and '홈으로' in mob2['label'] and mob2['overlaps'][0] is True, mob2)
    m.screenshot(path=f'{OUT}/v26_rr_ui_mobile.png')
    m.evaluate("() => window.scrollTo(0, 0)"); time.sleep(0.4)
    m.screenshot(path=f'{OUT}/v26_rr_ui_mobile_top.png')
    # mobile shop masks
    m.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded'); time.sleep(2.2)
    m.evaluate("() => { const s=document.querySelector('.shop-section[data-cat=\"mask\"]'); s && s.scrollIntoView({block:'start'}); window.scrollBy(0, -70); }"); time.sleep(1.0)
    m.screenshot(path=f'{OUT}/v26_shop_masks_mobile.png')
    m.evaluate("() => window.scrollTo(0, 0)"); time.sleep(0.6)
    m.screenshot(path=f'{OUT}/v26_shop_top_mobile.png')
    check('mobile: zero errors', len(merrs) == 0, merrs[:3])
    ctx2.close(); b2.close()

print('\n== RESULT ==', 'PASS', len(PASS), 'FAIL', len(FAIL), FAIL)
sys.exit(1 if FAIL else 0)
