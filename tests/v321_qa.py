# BUCKSHOT ROULETTE v3.2.1 (#36859 / #36888 / #36893) — QA GATE
#  · CARD SKIN 4 themes replaced with the REAL original atlas artwork (orig_cards_atlas.png → 212 × 512×716 WebP, upright)
#  · shop CARD SKIN thumbnails rebuilt from the original cards
#  · cache-bust fix: every internal ES module import + HD card image + shop thumb carries ?v=3.2.1, index.html no-store meta
import os, sys, re, time, json, hashlib, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9241')); OUT = f'{ROOT}/screenshots/v321'; os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
VER = '3.2.1'


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

ALL_SLOT_SKIN = {
    'magnifier': 'magnifier_vintage', 'saw': 'saw_rusted', 'phone': 'phone_nokia', 'charge': 'medkit_tactical',
    'jammer': 'jammer_radio', 'drink': 'drink_metal', 'cuffs': 'cuffs_police', 'steal': 'steal_syringe',
    'pill': 'pill_rx', 'invert': 'invert_switchboard', 'remote': 'remote_m57',
}


def seed_js(theme='classic', norm='singmingee', username='Singmingee', nickname='승민', chips=777777, muted=True):
    owned = {'title': ['rookie', 'deadeye'], 'finish': ['gunmetal'], 'crt': ['emerald'], 'mask': [], 'gunmodel': ['base'],
             'cardskin': ['classic', 'vintage', 'anime', 'cyberpunk'], 'emote': ['basic'], 'itemskin': list(ALL_SLOT_SKIN.values())}
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': None, 'gunmodel': 'base', 'cardskin': theme,
          'emote': 'basic', 'itemskin': dict(ALL_SLOT_SKIN)}
    shop = {'owned': owned, 'equipped': eq}
    return ("""
localStorage.clear();
const prof={ nickname:%s, username:%s, chips:%d, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:%s, wildOn:true, difficulty:'normal', pace:'normal', ante:250, tableTier:'normal', history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'', dailyChallenge:{lastDay:null,totalClears:0,lastReward:0},
 shop:%s, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ [%s]:{ norm:%s, username:%s, salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:%s }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.2.1');
localStorage.setItem('bluffclub.update.dismissed.v1','v3.2.1');
window.__BLUFF_QA__={skippedGlide:true, speed:0.5, dtMax:0.3, noCloudPush:true};
""" % (json.dumps(nickname), json.dumps(username), chips, 'true' if muted else 'false', json.dumps(shop), json.dumps(norm), json.dumps(norm), json.dumps(username), json.dumps(norm)))

CHROME_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']

ONLY = [x.strip() for x in os.environ.get('V321_ONLY', '').split(',') if x.strip()]
def want(tag):
    return (not ONLY) or (tag in ONLY)
print('V321_ONLY =', ONLY or '(all)', flush=True)

PASS = []; FAIL = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(extra)[:420] if extra != '' else ''), flush=True)
    (PASS if cond else FAIL).append(name)

def pywait(pg, expr, timeout=35.0, every=0.08):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:140]
        time.sleep(every)
    return None

def click(pg, sel):
    return pg.evaluate("s => { const b=document.querySelector(s); if (b && !b.disabled) { b.click(); return true; } return false; }", sel)

def shot(pg, name, min_lum=0):
    path = name if str(name).startswith('/') else f'{OUT}/{name}'
    try: os.makedirs(os.path.dirname(path), exist_ok=True)
    except Exception: pass
    for attempt in range(4):
        try:
            pg.screenshot(path=path, timeout=20000)
            try:
                from PIL import Image
                im = Image.open(path).convert('RGB'); w, h = im.size
                c = im.getpixel((w // 2, h // 2))
                cl = sum(c) / 3
                blank = cl < min_lum
            except Exception:
                blank = False
            if not blank: return
            time.sleep(0.3)
        except Exception:
            time.sleep(0.35)

def newpage(ctx, label, errs, seed_code, reqs=None, w=1024, h=768):
    pg = ctx.new_page(); pg.set_default_timeout(25000)
    pg.set_viewport_size({'width': w, 'height': h})
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:180]), print(' !!', label, 'CON', m.text[:180], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    if reqs is not None:
        pg.on('request', lambda r: reqs.append(r.url))
    pg.add_init_script(seed_code)
    return pg

# ================= A) STATIC SOURCE / ASSET GATE =================
print('== A. static source + asset gate ==', flush=True)
vj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
check('version.json v=18 label v3.2.1 · update.js APP_VERSION 18 / APP_LABEL v3.2.1', vj['v'] == 18 and vj['label'] == 'v3.2.1' and 'APP_VERSION = 18' in upd and "APP_LABEL = 'v3.2.1'" in upd, (vj.get('v'), vj.get('label')))
wn = upd.split('WHATS_NEW = [')[1].split('];')[0]
pub = json.dumps(vj, ensure_ascii=False) + wn
leak = [k for k in ['관리자', '관리자 코드', 'ADMIN', 'admin code', 'isAdminUnlocked', '잠금 해제', '관리자 잠금'] if k in pub]
check('public version.json / WHATS_NEW never mention admin features', len(leak) == 0, leak)
check('WHATS_NEW carries the v3.2.1 card-skin original-art note + cache refresh note', 'CARD SKIN' in wn and ('원본' in wn or '실제 그림' in wn) and ('캐시' in wn or '새로고침' in wn))
idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
refs = re.findall(r'(?:href|src)="((?:css|js)/[^"]+)"', idx)
check('index.html: EVERY css/js ref carries ?v=3.2.1 (15 css + main.js) and no ?v=3.2 left', len(refs) >= 16 and all(r.endswith('?v=3.2.1') for r in refs) and '?v=3.2"' not in idx and idx.count('?v=3.2.1') >= 16, refs[-2:])
check('index.html: cache-prevention meta (Cache-Control no-cache/no-store + Pragma + Expires)', 'http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate"' in idx and 'http-equiv="Pragma"' in idx and 'http-equiv="Expires"' in idx)
# module import cache-bust gate: every relative import in js/ (except vendor assets) must carry ?v=3.2.1
bad_imp = []; imp_n = 0
for dp, _, fns in os.walk(f'{ROOT}/js'):
    for fn in fns:
        if not fn.endswith('.js'): continue
        p = os.path.join(dp, fn)
        for i, line in enumerate(open(p, encoding='utf-8'), 1):
            for m in re.finditer(r"['\"](\.{1,2}/[^'\"]+\.js)(\?[^'\"]*)?['\"]", line):
                if 'assets/vendor/' in m.group(1): continue
                imp_n += 1
                if m.group(2) != f'?v={VER}': bad_imp.append((fn, i, m.group(0)))
check(f'every relative ES import under js/ carries ?v=3.2.1 (n={imp_n}) — Safari cannot reuse a stale module', imp_n > 200 and len(bad_imp) == 0, bad_imp[:6])
stale_imp = [fn for dp, _, fns in os.walk(f'{ROOT}/js') for fn in fns if fn.endswith('.js') and ('?v=3.1' in open(os.path.join(dp, fn), encoding='utf-8').read() or '?v=3.2\'' in open(os.path.join(dp, fn), encoding='utf-8').read())]
check('no stale ?v=3.1 / ?v=3.2 module query left in js/', len(stale_imp) == 0, stale_imp)
m3 = open(f'{ROOT}/js/game3d/mini3d.js', encoding='utf-8').read()
check('mini3d.js HD card image url carries ?v=3.2.1 (stale iPad card cache busted)', "img.src = CARD_HD_BASE + key + '?v=3.2.1'" in m3)
shjs = open(f'{ROOT}/js/views/shop.js', encoding='utf-8').read()
check('shop.js shop thumbnail url carries ?v=3.2.1', 'assets/shop/${cat}-${esc(item.id)}.png?v=3.2.1' in shjs)
# HD card asset gate
try:
    from PIL import Image
    themes = ['classic', 'fantasy', 'anime', 'cyberpunk']
    ranks = ['Ace'] + [str(i) for i in range(2, 11)] + ['Jack', 'Queen', 'King']
    suits = ['Spades', 'Clubs', 'Diamonds', 'Hearts']
    bad = []; total = 0; smallest = 10 ** 9
    for t in themes:
        for r in ranks:
            for s in suits:
                p = f'{ROOT}/assets/cards/hd/{t}/{r}_of_{s}.webp'
                if not os.path.exists(p): bad.append(p); continue
                total += 1
                im = Image.open(p)
                if im.size != (512, 716): bad.append((p, im.size))
                smallest = min(smallest, os.path.getsize(p))
        bp = f'{ROOT}/assets/cards/hd/{t}/back.webp'
        if os.path.exists(bp):
            im = Image.open(bp)
            if im.size != (512, 716): bad.append((bp, im.size))
        else:
            bad.append(bp)
    check('#36859 CARD SKIN HD: 4 themes × 52 fronts + back = 212 files, EVERY file 512×716 WebP', total == 208 and len(bad) == 0, bad[:4])
    thumbs = [(n, f'{ROOT}/assets/shop/cardskin-{n}.png') for n in ['classic', 'vintage', 'anime', 'cyberpunk']]
    tb = [n for n, p in thumbs if not os.path.exists(p) or Image.open(p).size != (768, 432)]
    check('#36859 shop CARD SKIN thumbnails: 4 × 768×432 rebuilt from the original cards', len(tb) == 0, tb)
    # provenance: shipped FRONT WebP must match the vertically-flipped (ImageOps.flip) atlas crop
    # (v3.2.1 #37047: the atlas stores cards flipY → mirror() left faces/pips upside-down; flip() restores upright)
    import numpy as np
    from PIL import ImageOps
    at = Image.open('/workspace/downloads/orig_cards_atlas.png').convert('RGB')
    ref = {  # theme dir → atlas crop box of A♠
        'classic': (518, 691, 556, 763),
        'fantasy': (6, 410, 43, 472),
        'anime': (5, 749, 43, 812),
        'cyberpunk': (5, 57, 43, 123),
    }
    worst = 0; worst_m = 0
    for t, abox in ref.items():
        exp = np.asarray(ImageOps.flip(at.crop(abox)).resize((512, 716), Image.Resampling.LANCZOS)).astype(float)
        got = np.asarray(Image.open(f'{ROOT}/assets/cards/hd/{t}/Ace_of_Spades.webp').convert('RGB')).astype(float)
        worst = max(worst, float(np.abs(exp - got).mean()))
        expm = np.asarray(ImageOps.mirror(at.crop(abox)).resize((512, 716), Image.Resampling.LANCZOS)).astype(float)
        worst_m = min(worst_m or 1e9, float(np.abs(expm - got).mean()))
    check('#37047 provenance: shipped A♠ ×4 match the flipY-corrected atlas crop (mean abs diff < 14) and NOT the old mirrored (upside-down) crop', worst < 14 and worst_m > worst, (round(worst, 2), round(worst_m, 2)))
    # v3.2.1 (#37047): the 4 backs are the new high-res CC0 designs (BdRGames vector SVG → white/blue + white/red rosette;
    # Cethiel Dark Cosmic → dark ruby gothic). Sanity: bright BdR backs, dark cosmic backs, not the old atlas backs.
    lum = {t: float(np.asarray(Image.open(f'{ROOT}/assets/cards/hd/{t}/back.webp').convert('RGB')).astype(float).mean()) for t in themes}
    rgb = {t: np.asarray(Image.open(f'{ROOT}/assets/cards/hd/{t}/back.webp').convert('RGB')).astype(float).mean(axis=(0, 1)) for t in themes}
    old_diff = {}
    for t, bbox in {'classic': (748, 624, 788, 686), 'fantasy': (227, 347, 272, 405), 'anime': (228, 686, 282, 747), 'cyberpunk': (233, 2, 277, 54)}.items():
        old = np.asarray(ImageOps.flip(at.crop(bbox)).resize((512, 716), Image.Resampling.LANCZOS)).astype(float)
        new = np.asarray(Image.open(f'{ROOT}/assets/cards/hd/{t}/back.webp').convert('RGB')).astype(float)
        old_diff[t] = round(float(np.abs(old - new).mean()), 1)
    backs_ok = (lum['classic'] > 150 and lum['fantasy'] > 150 and lum['anime'] < 90 and lum['cyberpunk'] < 90
                and rgb['classic'][2] > rgb['classic'][0] and rgb['fantasy'][0] > rgb['fantasy'][2]
                and all(old_diff[t] > 20 for t in themes))
    check('#37047 card BACKS: classic=blue / fantasy=red BdRGames CC0 rosette SVG renders · anime/cyberpunk=dark Cethiel Dark Cosmic CC0 (all 4 replaced)', backs_ok, {'lum': {k: round(v, 1) for k, v in lum.items()}, 'old_diff': old_diff})
    cred = open(f'{ROOT}/js/game3d/credits.js', encoding='utf-8').read()
    check('#37047 credits.js lists BdRGames (Playing cards back vector svg, CC0) + Cethiel (Fantasy Card - Dark Cosmic, CC0)', 'BdRGames' in cred and 'Playing cards back vector svg' in cred and 'Cethiel' in cred and 'Fantasy Card - Dark Cosmic' in cred and 'opengameart.org/content/playing-cards-back-vector-svg' in cred and 'opengameart.org/content/fantasy-card-dark-cosmic' in cred)
    # v3.2.1 (#37067) scene source gate: rack decal on its own renderOrder-5 plane · cover shares slab material (no alphaMap)
    sc = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
    check('#37067 SHELL RACK decal: own canvas texture + renderOrder 5 + polygonOffset + depthWrite:false + y above felt (0.0088)', 'makeRackDecalTexture' in sc and "rackDecal.renderOrder = 5" in sc and 'shellRackDecal' in sc and 'const RACK_DECAL = { x0: 0.178, x1: 0.692, z0: -0.050, z1: 0.100, y: 0.0088 }' in sc and 'polygonOffsetFactor: -4' in sc and 'depthWrite: false, toneMapped: false' in sc)
    grid_fn = sc.split('function makeGridTexture()')[1].split('function makeRackDecalTexture')[0]
    check('#37067 the big grid texture no longer draws the rack etch; rack cover is opaque + shares the slab felt material (no alphaMap / transparent)', "fillText('SHELL RACK'" not in grid_fn and 'alphaMap' not in sc.split('_buildTableCovers()')[1].split('_buildShellRack()')[0] and 'const slabSrc = this.slabR || this.slabL;' in sc and 'rackCover.receiveShadow = true;' in sc)
    check('#37067 shell alignment: PCA long-axis (image _shellLongAxis) used by _makeFlatShell + _makeStandingShell (no skew)', sc.count('_shellLongAxis(') >= 3 and 'setFromUnitVectors(axis, new THREE.Vector3(0, 0, 1))' in sc)
    bsjs = open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
    mpjs = open(f'{ROOT}/js/multi/mp-buckshot.js', encoding='utf-8').read()
    check('#37099 crate lock: scene blocks item click/hover/raycast while crate incoming/waiting/opened (only crate tap allowed) + solo/multi views set crateBlock', '_crateBlocksItems' in sc and "if (crateBlock && key !== 'crate')" in sc and 'crateBlock: !!(B.crateWaiting || B.drawActive)' in bsjs and 'crateBlock: mpCrateLocked()' in mpjs and 'mpCrateLocked' in mpjs)
except Exception as e:
    check('#36859 HD asset gate', False, str(e))

# ================= B) BROWSER GATE: cache-bust network + shop + hi-lo 4 themes =================
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    if want('G'):
        print('== G. shop CARD SKIN thumbnails ==', flush=True)
        ctxG = b.new_context(viewport={'width': 1024, 'height': 768}); eG = []; rG = []
        pg = newpage(ctxG, 'SHOP', eG, seed_js(chips=9999999), reqs=rG)
        pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
        okS = pywait(pg, "() => { const v=window.__bluff.getView(); return (v && v.name==='shop' && document.querySelector('.shop-card')) ? v : null; }", 30)
        time.sleep(0.8)
        click(pg, '.shop-tab[data-cat="cardskin"], [data-cat="cardskin"].shop-tab'); time.sleep(1.2)
        cc = pg.evaluate("() => Array.from(document.querySelectorAll('.shop-card[data-card^=\"cardskin:\"]')).map(c => ({ id: c.getAttribute('data-card'), img: c.querySelector('img') ? c.querySelector('img').getAttribute('src') : null, loaded: c.querySelector('img') ? (c.querySelector('img').naturalWidth > 0) : false }))")
        check('#36859 shop CARD SKIN 4 cards show rebuilt original-art thumbnails (?v=3.2.1, loaded)', len(cc) == 4 and all(x['loaded'] for x in cc) and all(x['img'] == f"assets/shop/cardskin-{n}.png?v=3.2.1" for x, n in zip(cc, ['classic', 'vintage', 'anime', 'cyberpunk'])) if len(cc) == 4 else False, cc)
        pg.evaluate("() => { const el=document.querySelector('.shop-card[data-card=\"cardskin:classic\"]'); if (el) el.scrollIntoView({ block: 'center' }); }")
        time.sleep(0.6)
        shot(pg, f'{OUT}/v321_cardskin_shop_4themes.png')
        pg.evaluate("() => { const el=document.querySelector('.shop-card[data-card=\"cardskin:classic\"]'); if (el) el.scrollIntoView({ block: 'nearest' }); }")
        pg.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.6)
        pg.evaluate("() => { const el=document.querySelector('.shop-card[data-card=\"cardskin:classic\"]'); if (el) el.scrollIntoView({ block: 'center' }); }")
        time.sleep(0.5)
        shot(pg, f'{OUT}/v321_cardskin_shop_390.png')
        pg.set_viewport_size({'width': 1024, 'height': 768})
        # cache-bust network proof: every js module (non vendor) + cardskin thumb was requested with ?v=3.2.1
        jsmods = [u for u in rG if re.search(r'/js/.*\.js(\?|$)', u)]
        stale_mods = [u for u in jsmods if '?v=3.2.1' not in u]
        check('#36888/#36893 every internal JS module request carries ?v=3.2.1 on a cold load', len(jsmods) >= 20 and len(stale_mods) == 0, {'n': len(jsmods), 'stale': stale_mods[:4]})
        card_thumbs = [u for u in rG if 'assets/shop/cardskin-' in u]
        check('#36859 shop cardskin thumbnails fetched with ?v=3.2.1', len(card_thumbs) >= 4 and all('?v=3.2.1' in u for u in card_thumbs), card_thumbs[:4])
        check('shop flow: zero page/console errors', len(eG) == 0, eG[:3])
        pg.close(); ctxG.close()

    if want('H'):
        print('== H. hi-lo 4 themes: original atlas cards in game ==', flush=True)
        for theme, dirn in [('classic', 'classic'), ('vintage', 'fantasy'), ('anime', 'anime'), ('cyberpunk', 'cyberpunk')]:
            ctxH = b.new_context(viewport={'width': 1024, 'height': 768}); eH = []; rH = []
            pg = newpage(ctxH, 'HILO-' + theme, eH, seed_js(theme=theme), reqs=rH)
            pg.goto(BASE + '?net=local#/minigames?game=hilo', wait_until='domcontentloaded')
            pywait(pg, "() => { const v=window.__bluff.getView(); return v && v.name === 'minigames' ? v : null; }", 25)
            time.sleep(1.5)
            click(pg, '[data-act="hilo-start"]')
            okp = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.hilo && d.hilo.phase==='play' && d.stage && d.stage.kind==='cards' && d.stage.ready) ? d : null; }", 20)
            time.sleep(0.8)
            pg.evaluate("""async () => { const cs = window.__CARDSTAGE__; if (!cs) return;
              await cs.showCard('queen_of_hearts', { flip: false, slot: 0 }); cs.showBack(1); }""")
            time.sleep(1.2)
            wp = [u for u in rH if f'/assets/cards/hd/{dirn}/' in u]
            check(f'[{theme}] hi-lo HD card + back images loaded from assets/cards/hd/{dirn}/ with ?v=3.2.1',
                  any('Queen_of_Hearts.webp?v=3.2.1' in u for u in wp) and any('back.webp?v=3.2.1' in u for u in wp), wp[:4])
            tex = pg.evaluate("() => window.__bluff.getView().debug().stage.tex")
            face = [x for x in tex['slots'] if x['texW'] == 512 and x['texH'] == 716]
            check(f'[{theme}] hi-lo card face texture = 512×716 individual texture · ≤2 live', len(face) >= 1 and tex['liveSlotTextures'] <= 2, tex)
            shot(pg, f'{OUT}/v321_hilo_{dirn}_Q_back.png')
            pg.evaluate("""async () => { const cs = window.__CARDSTAGE__; await cs.showCard('7_of_spades', { flip: false, slot: 0 }); await cs.showCard('king_of_diamonds', { flip: false, slot: 1 }); }""")
            time.sleep(1.0)
            shot(pg, f'{OUT}/v321_hilo_{dirn}_7_K.png')
            pg.evaluate("""async () => { const cs = window.__CARDSTAGE__; await cs.showCard('ace_of_spades', { flip: false, slot: 0 }); await cs.showCard('queen_of_hearts', { flip: false, slot: 1 }); }""")
            time.sleep(1.0)
            shot(pg, f'{OUT}/v321_hilo_{dirn}_A_Q.png')
            rot = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const c0=(d.hilo.cards||[]).find(c=>c.slot===0); return c0 ? c0.rotY : null; }")
            check(f'[{theme}] hi-lo face upright (slot0 rotY ≈ 0)', rot is not None and abs(rot) < 0.01, rot)
            mods = [u for u in rH if re.search(r'/js/.*\.js(\?|$)', u)]
            stale = [u for u in mods if '?v=3.2.1' not in u]
            check(f'[{theme}] hi-lo: every internal JS module requested with ?v=3.2.1 (no stale scene.js/audio.js)', len(mods) >= 20 and len(stale) == 0, {'n': len(mods), 'stale': stale[:3]})
            check(f'[{theme}] hi-lo flow: zero page/console errors', len(eH) == 0, eH[:3])
            pg.close(); ctxH.close()

    if want('R'):
        print('== R. #37067 SHELL RACK decal + shell alignment + #37099 crate item lock ==', flush=True)
        ctxR = b.new_context(viewport={'width': 1024, 'height': 768}); eR = []
        pg = newpage(ctxR, 'RACK', eR, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 90)
        pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player'||d.phase==='dealer'||d.phase==='draw') ? true : null; }", 60)
        time.sleep(0.5)
        scen = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const d=s.rackDecal; const c=s.rackFeltCover; return { decal: !!d, decalName: d && d.name, order: d && d.renderOrder, y: d && +d.position.y.toFixed(4), dw: d && d.material && !!d.material.map, dwrite: d && d.material && d.material.depthWrite, po: d && d.material && d.material.polygonOffset, coverTransparent: !!(c && c.material && c.material.transparent), coverAlphaMap: !!(c && c.material && c.material.alphaMap), coverSharedMat: !!(c && s.slabR && c.material === s.slabR.material) }; }")
        check('#37067 scene: SHELL RACK decal plane (renderOrder 5 · depthWrite:false · polygonOffset · y +4 mm above grid) + rack cover opaque & sharing slab felt material', scen['decal'] and scen['order'] == 5 and scen['y'] >= 0.0085 and scen['dwrite'] is False and scen['po'] is True and scen['dw'] and scen['coverTransparent'] is False and scen['coverAlphaMap'] is False and scen['coverSharedMat'] is True, scen)
        pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.cancelShellReveal(); s.playShellReveal({ live: 1, blank: 2 }); }")
        time.sleep(0.9)
        pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const r=s.reveal; if (r) { r._paused = true; r.shells.forEach(x => { x.visible = true; x.scale.copy(x.userData._rScale0); x.position.copy(x.userData._rBase); }); }
          s._paused = true; cancelAnimationFrame(s._raf);
          s.camera.up.set(0, 0, -1); s.camera.position.set(0.43, 1.05, 0.0403); s.camera.lookAt(0.43, 0, 0.0403); s.camera.fov = 28; s.camera.updateProjectionMatrix();
          if (!s._qtick) { s._qtick = true; const tick = () => { if (s._paused) { s.renderer.render(s.scene, s.camera); requestAnimationFrame(tick); } }; requestAnimationFrame(tick); }
          s.renderer.render(s.scene, s.camera); }""")
        time.sleep(0.4)
        geom = pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const r=s.reveal; if (!r) return { err: 'no reveal' };
          const out = [];
          for (let i = 0; i < r.shells.length; i++) { const sh = r.shells[i]; sh.updateMatrixWorld(true);
            let minx=1e9,maxx=-1e9,miny=1e9,maxy=-1e9,minz=1e9,maxz=-1e9;
            sh.traverse(o => { if (o.isMesh && o.geometry) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone(); b.applyMatrix4(o.matrixWorld);
              minx=Math.min(minx,b.min.x); maxx=Math.max(maxx,b.max.x); miny=Math.min(miny,b.min.y); maxy=Math.max(maxy,b.max.y); minz=Math.min(minz,b.min.z); maxz=Math.max(maxz,b.max.z); } });
            out.push({ i, type: sh.userData._rType, cx: +((minx+maxx)/2).toFixed(4), cz: +((minz+maxz)/2).toFixed(4), sx: +(maxx-minx).toFixed(4), sz: +(maxz-minz).toFixed(4), sy: +(maxy-miny).toFixed(4) }); }
          return { out, slotX: out.map(o => +(0.234 + o.i * 0.0574).toFixed(4)) }; }""")
        shot(pg, f'{OUT}/v321_shell_rack_topdown.png', min_lum=10)
        out = geom.get('out', [])
        aligned = len(out) == 3 and all(o['sz'] > o['sx'] * 1.25 and abs(o['cx'] - geom['slotX'][i]) < 0.0015 and abs(o['cz'] - 0.0403) < 0.0015 for i, o in enumerate(out))
        check('#37067 topdown 1L 2B: every shell long axis straight along Z (sz > 1.25·sx → blank shells no longer skewed) & centred in its slot', aligned, out)
        lock = pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const prev = s.cratePhase;
          s.cratePhase = 'waiting'; const blockedWait = s._crateBlocksItems();
          s._pickAt(0.05, 0.05); const h1 = s.hover ? s.hover.tipKey : null;
          s.cratePhase = 'opened'; const blockedOpen = s._crateBlocksItems();
          s.cratePhase = 'hidden'; const blockedIdle = s._crateBlocksItems();
          s.cratePhase = prev; return { blockedWait, blockedOpen, blockedIdle, hoverDuringWait: h1 }; }""")
        check('#37099 scene: crate waiting/opened → _crateBlocksItems() true · idle → false · _pickAt during wait never hovers an item (crate only)', lock['blockedWait'] is True and lock['blockedOpen'] is True and lock['blockedIdle'] is False and lock['hoverDuringWait'] in (None, 'crate'), lock)
        bs_txt = open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
        check('#37099 solo view: crateBlock + interactive false while crateWaiting/drawActive and canUseItem refuses items', 'crateBlock: !!(B.crateWaiting || B.drawActive)' in bs_txt and 'if (B.crateWaiting || B.drawActive) return false;' in bs_txt)
        check('#37067/#37099 solo flow: zero page/console errors', len(eR) == 0, eR[:3])
        pg.close(); ctxR.close()

    b.close()

print('\n===== v3.2.1 QA SUMMARY =====', flush=True)
print(f'PASS {len(PASS)} · FAIL {len(FAIL)}', flush=True)
for f in FAIL: print('  FAILED:', f)
sys.exit(1 if FAIL else 0)
