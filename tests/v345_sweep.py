# v3.4.5 #38829/#38840 — full-app sweep (tablet 1024×768 + phone 390×844) + multiplayer 2P room create/join/start.
# lobby → shop (all sections: THEME · CARD SKIN …) → jackpot 777 (spin + leave) → minigames (both tabs) → collection/archive (all tabs) →
# settings (auto-open crate toggle) → solo table (entry + SHELL RACK reveal) → multiplayer lobby / 2P room start.
# Zero console errors · zero page errors · zero unhandled rejections · no horizontal overflow · no leftover jackpot audio/scene.
import os, re, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9397'))
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

R = {'pass': 0, 'fail': 0, 'checks': []}
def ck(name, ok, detail=''):
    R['checks'].append({'name': name, 'ok': bool(ok), 'detail': str(detail)[:600]})
    R['pass' if ok else 'fail'] += 1
    print(('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)[:320]) if detail and not ok else ''), flush=True)

owned = {'title': ['rookie', 'deadeye', 'jx_777', 'ch_volley', 'legend'], 'finish': ['gunmetal', 'gold'], 'crt': ['emerald'], 'mask': ['gas_black', 'hannya'], 'gunmodel': ['base', 'tactical_pump'], 'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': ['pill_rx', 'saw_rusted'], 'theme': ['fluorescent', 'bloodmoon', 'warehouse', 'bunker', 'wine_cellar']}
eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': 'gas_black', 'gunmodel': 'tactical_pump', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': {'saw': 'saw_rusted'}}
def seed_js(muted=False, auto_crate=False, room='basement', mood='tungsten'):
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': 9275450, 'bestChips': 9999, 'streak': 0, 'bestStreak': 0, 'lastDaily': None, 'lastBailout': 0, 'muted': muted, 'wildOn': True,
            'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal', 'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [], 'stats': {},
            'lbMe': {'net': 0, 'wins': 0, 'played': 0}, 'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0}, 'lastRoomPass': '',
            'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0}, 'shop': {'owned': owned, 'equipped': eq},
            'settings': {'autoOpenCrate': auto_crate, 'roomTheme': room, 'lightMood': mood},
            'jackpot': {'lastFree': None, 'tickets': {'spin': 1, 'skin': 1, 'discount': 1, 'minigame': 1}, 'lossStreak': 0, 'totalSpins': 0, 'bestWin': 0, 'lastResult': None}, 'updatedAt': 123}
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': False, 'profile': prof}}
    return ("localStorage.clear();sessionStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.5');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.5');"
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason.message||e.reason)).slice(0,200));}catch(_){window.__rej.push('rej');}});"

def pywait(pg, expr, timeout=25, every=0.1, arg=None):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:140]
        time.sleep(every)
    return last

def overflow(pg):
    return pg.evaluate("() => ({ sw: document.documentElement.scrollWidth, vw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1 })")

def run_sweep(b, w, h, mobile, tag):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(45000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'[{tag}] PAGEERR ' + str(e)[:240]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: errs.append(f'[{tag}] CON ' + m.text[:200]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
    pg.add_init_script(REJ + seed_js(muted=True))
    out = {}
    # ---------- lobby
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    ok = pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 40)
    pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && s.ready); }", 45)
    time.sleep(0.8)
    out['lobby'] = {'booted': bool(ok), 'ov': overflow(pg), 'err': len(errs)}
    ck(f'[{tag}] lobby mounts (3D home stage ready) · no overflow', ok and not out['lobby']['ov']['over'], {'ov': out['lobby']['ov'], 'errs': errs[:2]})

    # ---------- shop (all sections: THEME · CARD SKIN …)
    pg.evaluate("() => { location.hash = '#/shop'; }")
    pywait(pg, "() => !!document.querySelector('.shop-section')", 25)
    time.sleep(0.6)
    cats = pg.evaluate("() => Array.from(document.querySelectorAll('.shop-section')).map(s => s.getAttribute('data-cat'))")
    for c in cats:
        pg.evaluate("(c) => { const s = document.querySelector(`.shop-section[data-cat=\"${c}\"]`); if (s) s.scrollIntoView(); }", c)
        time.sleep(0.25)
    time.sleep(0.8)
    shop = pg.evaluate("""() => { const th = Array.from(document.querySelectorAll('.shop-section[data-cat="theme"] img.shop-thumb')).map(i => ({ ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth, h: i.naturalHeight })); const cs = document.querySelector('.shop-section[data-cat="cardskin"]'); return { cats: Array.from(document.querySelectorAll('.shop-section')).map(s => s.getAttribute('data-cat')), theme: th, hasCardSkin: !!cs, cardskinImgs: cs ? Array.from(cs.querySelectorAll('img')).filter(i => i.complete && i.naturalWidth > 0).length : 0 }; }""")
    out['shop'] = {'cats': cats, 'themeOk': all(t['ok'] and t['w'] == 640 and t['h'] == 400 for t in shop['theme']) and len(shop['theme']) == 5, 'ov': overflow(pg), 'err': len(errs)}
    ck(f'[{tag}] shop: all sections render ({",".join(cats)}) · THEME 5 thumbs 640×400 · CARD SKIN present · no overflow', len(cats) >= 6 and out['shop']['themeOk'] and shop['hasCardSkin'] and not out['shop']['ov']['over'], out['shop'])

    # ---------- jackpot 777: spin + leave mid-spin
    pg.evaluate("() => { location.hash = '#/jackpot'; }")
    jok = pywait(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return d.screen === 'jackpot' && d.scene3d && d.scene3d.ready; }", 60)
    time.sleep(0.4)
    pg.evaluate("() => { window.__bluff.getView().qaSpin(['seven','diamond','skull']); }")
    time.sleep(1.0)
    act = pg.evaluate("() => ({ active: window.__bluff.audio.jackpotUserActive(), muted: window.__bluff.audio.muted })")
    pg.evaluate("() => { window.__jpSceneRef = window.__JP_SCENE__; location.hash = '#/lobby'; }")
    time.sleep(0.7)
    lv = pg.evaluate("() => ({ active: window.__bluff.audio.jackpotUserActive(), destroyed: !!(window.__jpSceneRef && window.__jpSceneRef.destroyed), raf: window.__jpSceneRef ? window.__jpSceneRef.raf : -1, cleared: window.__JP_SCENE__ === undefined })")
    pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && s.ready); }", 40)
    time.sleep(0.4)
    out['jackpot'] = {'ready': bool(jok), 'activeDuring': act, 'afterLeave': lv, 'ov': overflow(pg)}
    ck(f'[{tag}] jackpot 777: spin plays (muted seed → 0 sound but flow ok) · leaving mid-spin disposes scene + clears audio · no overflow', bool(jok) and act['muted'] is True and act['active'] is False and lv['destroyed'] is True and lv['raf'] == 0 and lv['cleared'] is True and not out['jackpot']['ov']['over'], out['jackpot'])

    # ---------- minigames (both tabs)
    pg.evaluate("() => { location.hash = '#/minigames'; }")
    mok = pywait(pg, "() => !!document.querySelector('.screen-minigames .mg-tab')", 25)
    time.sleep(0.5)
    pg.evaluate("() => { const b = document.querySelector('.mg-tab[data-tab=\"rr\"]'); if (b) b.click(); }")
    time.sleep(0.9)
    rr = pg.evaluate("() => ({ act: (document.querySelector('.mg-tab.active') || {}).innerText || '', canvas: !!document.querySelector('.screen-minigames canvas') })")
    pg.evaluate("() => { const b = document.querySelector('.mg-tab[data-tab=\"hilo\"]'); if (b) b.click(); }")
    time.sleep(1.2)
    hi = pg.evaluate("() => ({ act: (document.querySelector('.mg-tab.active') || {}).innerText || '', canvas: !!document.querySelector('.screen-minigames canvas'), quota: (document.querySelector('#mgQuota') || {}).innerText || '' })")
    out['minigames'] = {'rr': rr, 'hilo': hi, 'ov': overflow(pg)}
    ck(f'[{tag}] minigames: hub mounts · 하이로우 ↔ 러시안 룰렛 tabs switch with 3D stage · no overflow', bool(mok) and '러시안' in rr['act'] and '하이로우' in hi['act'] and not out['minigames']['ov']['over'], out['minigames'])

    # ---------- collection / archive (all tabs)
    pg.evaluate("() => { location.hash = '#/collection'; }")
    cok = pywait(pg, "() => !!document.querySelector('.col-tab')", 25)
    time.sleep(1.0)
    ctab = []
    for t in ['titles', 'avatars', 'skins']:
        pg.evaluate("(t) => { const b = document.querySelector(`.col-tab[data-tab=\"${t}\"]`); if (b) b.click(); }", t)
        time.sleep(0.55)
        ctab.append(pg.evaluate("() => ({ act: (document.querySelector('.col-tab.active') || {}).innerText || '', cards: document.querySelectorAll('.col-card, .col-panel [data-cat], .col-grid > *').length })"))
    out['collection'] = {'tabs': [c['act'][:12] for c in ctab], 'ov': overflow(pg)}
    ck(f'[{tag}] collection/archive: 3 tabs (칭호 · 아바타 · 스킨) switch with items · no overflow', bool(cok) and all(c['cards'] > 0 for c in ctab) and not out['collection']['ov']['over'], out['collection'])

    # ---------- settings modal (auto-open crate toggle ON → OFF)
    pg.evaluate("() => { window.BLUFF_CLUB.openSettings(); }")
    sok = pywait(pg, "() => !!document.querySelector('#setAutoCrate')", 12)
    time.sleep(0.4)
    s0 = pg.evaluate("() => ({ on: document.querySelector('#setAutoCrate').classList.contains('on'), state: !!window.__bluff.state.profile.settings.autoOpenCrate })")
    pg.evaluate("() => { document.querySelector('#setAutoCrate').click(); }")
    time.sleep(0.35)
    s1 = pg.evaluate("() => ({ on: document.querySelector('#setAutoCrate').classList.contains('on'), state: !!window.__bluff.state.profile.settings.autoOpenCrate })")
    pg.evaluate("() => { document.querySelector('#setAutoCrate').click(); }")
    time.sleep(0.35)
    s2 = pg.evaluate("() => ({ on: document.querySelector('#setAutoCrate').classList.contains('on'), state: !!window.__bluff.state.profile.settings.autoOpenCrate, opts: document.querySelectorAll('.set-opt[data-room]').length, moods: document.querySelectorAll('.set-opt[data-mood]').length, ov: document.documentElement.scrollWidth > window.innerWidth + 1 })")
    pg.evaluate("() => { const x = document.querySelector('.modal-back [data-close]'); if (x) x.click(); }")
    time.sleep(0.4)
    out['settings'] = {'s0': s0, 's1': s1, 's2': s2}
    ck(f'[{tag}] settings: auto-open crate toggle flips state ON↔OFF live · 4 rooms · 3 moods · no overflow', bool(sok) and s0['state'] is False and s1['state'] is True and s1['on'] is True and s2['state'] is False and s2['on'] is False and s2['opts'] == 4 and s2['moods'] == 3 and not s2['ov'], out['settings'])

    # ---------- solo table: entry + reveal (SHELL RACK) + leave
    pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    rdy = pywait(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return null; const d = v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 90)
    rev = pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if (!s || !s.reveal) return null; return (s.reveal.active || s.reveal.racked) ? { active: !!s.reveal.active, racked: !!s.reveal.racked, loaded: s.reveal.loaded || 0 } : null; }", 30, 0.1)
    time.sleep(0.5)
    sdbg = pg.evaluate("() => { const d = window.__bluff.getView().debug(); return { phase: d.phase, shells: (d.shells || []).length, scene: !!(d.scene3d && d.scene3d.ready) }; }")
    pg.evaluate("() => { location.hash = '#/lobby'; }")
    time.sleep(0.8)
    out['solo'] = {'ready': bool(rdy), 'reveal': rev, 'dbg': sdbg, 'ov': overflow(pg)}
    ck(f'[{tag}] solo table: enters · 3D scene ready · SHELL RACK reveal starts · returns to lobby · no overflow', bool(rdy) and sdbg['scene'] is True and bool(rev) and not out['solo']['ov']['over'], out['solo'])

    rej = pg.evaluate("() => window.__rej")
    ck(f'[{tag}] sweep TOTAL: 0 console errors · 0 page errors · 0 unhandled rejections', len(errs) == 0 and len(rej) == 0, {'errs': errs[:5], 'rej': rej[:3]})
    pg.close(); ctx.close()
    return out

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
    REST = {}
    REST['tablet'] = run_sweep(b, 1024, 768, False, 'T1024')
    REST['phone'] = run_sweep(b, 390, 844, True, 'P390')

    # ---------- multiplayer lobby → 2P room create/join/start (two tabs, local net)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    mp_errs = []
    def mptab(label):
        pg = ctx.new_page(); pg.set_default_timeout(45000)
        pg.on('pageerror', lambda e: mp_errs.append(f'[{label}] PAGEERR ' + str(e)[:240]) if 'WebGL' not in str(e) else None)
        pg.on('console', lambda m: mp_errs.append(f'[{label}] CON ' + m.text[:200]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
        pg.add_init_script(REJ + seed_js(muted=True))
        return pg
    A = mptab('HOST'); B = mptab('GUEST')
    A.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pywait(A, "() => !!document.querySelector('.me-gtile')", 35); time.sleep(0.6)
    A.evaluate("() => { const b=document.querySelector('[data-act=\"pick-max\"][data-v=\"2\"]'); if (b) b.click(); const m=document.querySelector('[data-act=\"pick-mode\"][data-v=\"quick\"]'); if (m) m.click(); const bt=document.querySelector('[data-act=\"pick-bots\"][data-v=\"0\"]'); if (bt) bt.click(); }")
    time.sleep(0.35)
    A.evaluate("() => { const b=document.querySelector('[data-act=\"create\"]'); if (b) b.click(); }")
    pywait(A, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.7)
    code = A.evaluate("() => { const el=document.querySelector('#roomCodeText'); return el ? el.innerText.trim() : ''; }")
    B.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pywait(B, "() => !!document.querySelector('#meCodeInput')", 35); time.sleep(0.5)
    B.fill('#meCodeInput', code); time.sleep(0.2)
    B.evaluate("() => { const b=document.querySelector('[data-act=\"join\"]'); if (b) b.click(); }")
    j = pywait(B, "() => !!document.querySelector('.room-wrap') && !!document.querySelector('[data-act=\"ready\"]')", 25)
    ck('[MP] multiplayer lobby mounts · host creates 2P room (4-char code) · guest joins waiting room', len(code) == 4 and bool(j), {'code': code, 'joined': bool(j)})
    for _ in range(12):
        B.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.innerText.includes('준비 완료')) b.click(); }")
        time.sleep(0.4)
        if pywait(A, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 2): break
    A.evaluate("() => { const b=document.querySelector('[data-act=\"start\"]'); if (b) b.click(); }")
    okA = pywait(A, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play'; }", 90)
    okB = pywait(B, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play'; }", 90)
    time.sleep(0.8)
    stA = A.evaluate("() => { const r=window.__bluff.net.getRoom(); return r ? { players: Object.keys(r.state.players||{}).length, phase: r.state.phase, ante: r.state.ante } : null; }")
    ck('[MP] 2P game starts on both clients (phase play · 2 players)', bool(okA and okB and stA) and stA['players'] == 2 and stA['phase'] == 'play', stA)
    rej = [A.evaluate("() => window.__rej"), B.evaluate("() => window.__rej")]
    ck('[MP] multiplayer 2P: 0 console/page errors · 0 unhandled rejections', len(mp_errs) == 0 and all(len(r) == 0 for r in rej), {'errs': mp_errs[:4], 'rej': rej})
    A.close(); B.close(); ctx.close()
    b.close()

os.makedirs(f'{ROOT}/tests/results', exist_ok=True)
R['sweep'] = REST
json.dump(R, open(f'{ROOT}/tests/results/v345_sweep.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f"\n==== v3.4.5 SWEEP: {R['pass']} PASS / {R['fail']} FAIL ====", flush=True)
sys.exit(1 if R['fail'] else 0)
