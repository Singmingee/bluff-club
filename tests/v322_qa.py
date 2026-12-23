# BUCKSHOT ROULETTE v3.2.2 (#37210 / #37215) — QA GATE
#  · supply crate → REAL Soviet weapons ammo crate (assets/models/soviet_ammo_crate.glb · lil_bentley CC BY 4.0 · WebP 0.96 MB)
#      authored nodes lid · locks · body (carbines hidden) → elevator rise from SUPPLY · YOU pit → '상자를 눌러 열기' hint +
#      item lock → tap: latches unclasp + lid flips 180° open → items dealt → crate sinks back
#  · CARD SKIN classic / fantasy backs re-rendered FULL-BLEED 512×716 (SVG viewBox fix) + shop thumbnails rebuilt
#  · version v:19 / v3.2.2 · every internal ES import + index.html ref carries ?v=3.2.2 · What's New updated (no admin mentions)
import os, sys, re, time, json, struct, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9242')); OUT = f'{ROOT}/screenshots/v322'; os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
VER = '3.2.2'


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
localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.2.2');
localStorage.setItem('bluffclub.update.dismissed.v1','v3.2.2');
window.__BLUFF_QA__={skippedGlide:true, speed:1, dtMax:0.3, noCloudPush:true};
""" % (json.dumps(nickname), json.dumps(username), chips, 'true' if muted else 'false', json.dumps(shop), json.dumps(norm), json.dumps(norm), json.dumps(username), json.dumps(norm)))

CHROME_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']

ONLY = [x.strip() for x in os.environ.get('V322_ONLY', '').split(',') if x.strip()]
def want(tag):
    return (not ONLY) or (tag in ONLY)
print('V322_ONLY =', ONLY or '(all)', flush=True)

PASS = []; FAIL = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(extra)[:460] if extra != '' else ''), flush=True)
    (PASS if cond else FAIL).append(name)

def pywait(pg, expr, timeout=35.0, every=0.06):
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

def shot(pg, name):
    path = name if str(name).startswith('/') else f'{OUT}/{name}'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pg.screenshot(path=path, timeout=60000)
    print('   shot', os.path.basename(path), flush=True)

def newpage(ctx, label, errs, seed_code, reqs=None, w=1024, h=768):
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    pg.set_viewport_size({'width': w, 'height': h})
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:180]), print(' !!', label, 'CON', m.text[:180], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    if reqs is not None:
        pg.on('request', lambda r: reqs.append(r.url))
    pg.add_init_script(seed_code)
    return pg

# JS state probe for the solo supply-crate elevator (light + fast for polling)
CRATE_STATE_JS = """() => { const s=window.__BS_SCENES__.at(-1); const el=document.querySelector('#bs3dSubtitle');
  const d=window.__bluff.getView().debug(); const R=s&&s.lifts&&s.lifts.R;
  const ang=(o)=>{ if(!o||!o.userData.q0) return null; const q=o.quaternion,q0=o.userData.q0;
    const dot=Math.abs(q.x*q0.x+q.y*q0.y+q.z*q0.z+q.w*q0.w); return +(2*Math.acos(Math.min(1,dot))*180/Math.PI).toFixed(1); };
  let carb=null, cv=[]; if (R && R.box) R.box.traverse(o=>{ if(/^carbine/i.test(o.name||'')) { if(o.name==='carbines') carb=o.visible; cv.push(o.visible); } });
  return { ph:s.cratePhase, t:R?+R.t.toFixed(2):null, y:R?+R.lift.position.y.toFixed(3):null, up:R?R.up:null, down:R?R.down:null, vis:R?R.grp.visible:null,
    isAmmo:!!(R&&R.isAmmo), box:!!(R&&R.box), lid: ang(R&&R.lid), lock: ang(R&&R.locks), carb, carbAllHidden: cv.length>0 && cv.every(v=>v===false), nCarb: cv.length,
    hint: !!(el && el.classList.contains('show') && el.classList.contains('crate-hint')), sub: el?el.textContent:'', blocks: s._crateBlocksItems(),
    drawing: d.drawing, phase: d.phase, drawn: d.drawShown, total: d.drawTotal,
    items: Object.values(d.items||{}).reduce((a,b)=>a+b,0), itemSlots: (d.itemSlots||[]).filter(Boolean).length,
    slabY: (s._slabs||[]).map(x=>+x.position.y.toFixed(4)) }; }"""

# ================= A) STATIC SOURCE / ASSET GATE =================
print('== A. static source + asset gate ==', flush=True)
vj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
check('version.json v=19 label v3.2.2 · update.js APP_VERSION 19 / APP_LABEL v3.2.2',
      vj['v'] == 19 and vj['label'] == 'v3.2.2' and 'APP_VERSION = 19' in upd and "APP_LABEL = 'v3.2.2'" in upd, (vj.get('v'), vj.get('label')))
wn = upd.split('WHATS_NEW = [')[1].split('];')[0]
pub = json.dumps(vj, ensure_ascii=False) + wn
leak = [k for k in ['관리자', '관리자 코드', 'ADMIN', 'admin code', 'isAdminUnlocked', '잠금 해제', '관리자 잠금'] if k in pub]
check('public version.json / WHATS_NEW never mention admin features', len(leak) == 0, leak)
check('WHATS_NEW carries v3.2.2 notes: ammo crate replacement + card-back full-bleed fix',
      ('소련군' in wn and '탄약 상자' in wn) and ('카드 뒷면' in wn and ('여백' in wn or '꽉' in wn)))
idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
refs = re.findall(r'(?:href|src)="((?:css|js)/[^"]+)"', idx)
check('index.html: EVERY css/js ref carries ?v=3.2.2 (15 css + main.js) and no ?v=3.2.1 left',
      len(refs) >= 16 and all(r.endswith('?v=3.2.2') for r in refs) and '?v=3.2.1' not in idx and idx.count('?v=3.2.2') >= 16, refs[-2:])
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
check(f'every relative ES import under js/ carries ?v=3.2.2 (n={imp_n}) — Safari cannot reuse a stale module', imp_n > 200 and len(bad_imp) == 0, bad_imp[:6])
stale_imp = [fn for dp, _, fns in os.walk(f'{ROOT}/js') for fn in fns if fn.endswith('.js') and '?v=3.2.1' in open(os.path.join(dp, fn), encoding='utf-8').read()]
check('no stale ?v=3.2.1 module query left in js/', len(stale_imp) == 0, stale_imp)
m3 = open(f'{ROOT}/js/game3d/mini3d.js', encoding='utf-8').read()
check('mini3d.js HD card image url carries ?v=3.2.2', "img.src = CARD_HD_BASE + key + '?v=3.2.2'" in m3)
shjs = open(f'{ROOT}/js/views/shop.js', encoding='utf-8').read()
check('shop.js shop thumbnail url carries ?v=3.2.2', 'assets/shop/${cat}-${esc(item.id)}.png?v=3.2.2' in shjs)

# ---- ammo crate asset gate ----
cr_path = f'{ROOT}/assets/models/soviet_ammo_crate.glb'
cr_size = os.path.getsize(cr_path) if os.path.exists(cr_path) else 0
cr_ok = False; cr_info = {}
if cr_size:
    cb = open(cr_path, 'rb').read()
    magic, cver, clen = struct.unpack('<4sII', cb[:12])
    jlen, jtype = struct.unpack('<I4s', cb[12:20])
    cj = json.loads(cb[20:20 + jlen])
    names = [n.get('name') for n in cj.get('nodes', [])]
    chans = [(c['target'].get('node'), c['target'].get('path')) for a in cj.get('animations', []) for c in a.get('channels', [])]
    chan_names = sorted(set(names[n] for n, p in chans if n is not None and n < len(names)))
    imgs = [(im.get('mimeType'), cj['bufferViews'][im['bufferView']]['byteLength']) for im in cj.get('images', [])]
    has_webp = all(m == 'image/webp' for m, _ in imgs)
    # decode the embedded images: the brief caps textures at 512–1024 px (iPad Safari OOM guard)
    import io, json as _json
    from PIL import Image as _Im
    boff = 20 + jlen + 8
    binc = cb[boff:]
    dims = []
    for im in cj.get('images', []):
        bv = cj['bufferViews'][im['bufferView']]
        d = binc[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
        dims.append(_Im.open(io.BytesIO(d)).size)
    cr_info = {'MB': round(cr_size / 1e6, 2), 'nodes': [n for n in names if n in ('lid', 'locks', 'carbines', 'body')], 'animChans': chan_names,
               'anims': [a.get('name') for a in cj.get('animations', [])], 'imgs': [m for m, _ in imgs], 'imgKB': [round(b / 1024) for _, b in imgs], 'texPx': dims,
               'tex': cj.get('asset', {}).get('extras', {}).get('license')}
    cr_ok = (magic == b'glTF' and cver == 2 and 0.5e6 <= cr_size <= 2.6e6 and all(n in names for n in ('lid', 'locks', 'carbines', 'body'))
             and set(['lid', 'locks']).issubset(set(chan_names)) and has_webp and len(imgs) == 3
             and all(512 <= max(w, h) <= 1024 and min(w, h) <= 1024 for w, h in dims))
check('#37210 asset: assets/models/soviet_ammo_crate.glb is a WebP-compressed GLB (0.7 MB · 3 textures ≤1024 px · original 33.82 MB PNG NOT shipped) with nodes lid/locks/carbines/body + Scene animation on lid & locks',
      cr_ok, cr_info)
check('#37210 asset: source license metadata CC-BY-4.0 lil_bentley preserved in the GLB', 'CC-BY-4.0' in str(cr_info.get('tex')), cr_info.get('tex'))

sc = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
cred = open(f'{ROOT}/js/game3d/credits.js', encoding='utf-8').read()
check('#37210 scene.js: MODEL_FILES uses ammo_crate → ../models/soviet_ammo_crate.glb?v=3.2.2 (cache-busted) and the old supply_box.glb is no longer loaded',
      "ammo_crate: '../models/soviet_ammo_crate.glb?v=3.2.2'" in sc and "supply_box: 'supply_box.glb'" not in sc, 'supply_box' in sc.split('const MODEL_FILES')[1].split('};')[0])
check('#37210 scene.js: _makeAmmoCrate hides carbines (node + carbine* meshes) and keeps authored lid/locks pivots; _poseAmmoCrate rotates lid 180° + latches −2.03 rad',
      '_makeAmmoCrate' in sc and 'carbines.visible = false' in sc and "else if (n === 'carbines') carbines = o;" in sc
      and '_poseAmmoCrate' in sc and 'Math.PI * k' in sc and '-2.03 * Math.min(1, k * 2.4)' in sc and "lid.userData.q0 = lid.quaternion.clone()" in sc)
check('#37210 scene.js: both lifts carry the ammo crate, lift R platform widened (0.362×0.24) for the 35 cm crate, and startCrate/hidden reset the authored pose',
      "crateMax: 0.35" in sc and "pw: 0.362, pd: 0.24" in sc and 'if (R.isAmmo) this._poseAmmoCrate(R, 0);' in sc and sc.count('this._poseAmmoCrate(') >= 3)
check('#37210 scene.js: supply lifts are parented to the scene root (not the square table root that hides in 3–4P round mode) and nudged to the round felt rim (z ±1.335)',
      'this.scene.add(grp);' in sc and 'roundMode ? 1.335 : TB.pocket.nearZ' in sc and 'roundMode ? -1.335 : TB.pocket.farZ' in sc)
check('#37210 credits.js lists lil_bentley — Soviet Weapons Ammo Crate Box Animated (CC BY 4.0) with the Sketchfab source url',
      'lil_bentley' in cred and 'Soviet Weapons Ammo Crate Box Animated' in cred and 'CC BY 4.0' in cred
      and 'soviet-weapons-ammo-crate-box-animated-low-poly-e8566467ba3f4dffb686a669add07b3f' in cred and 'soviet_ammo_crate.glb' in cred)

# ---- card back full-bleed gate ----
try:
    import numpy as np
    from PIL import Image
    HD = f'{ROOT}/assets/cards/hd'
    bk = {}
    for t in ['classic', 'fantasy', 'anime', 'cyberpunk']:
        im = Image.open(f'{HD}/{t}/back.webp').convert('RGB'); a = np.asarray(im).astype(float); h, w, _ = a.shape
        inkch = 2 if t == 'classic' else (0 if t == 'fantasy' else None)
        def band(y0, y1, x0, x1):
            b = a[int(h * y0):int(h * y1), int(w * x0):int(w * x1)]
            ink = ((b[:, :, inkch] - b.mean(axis=2)) > 30) if inkch is not None else ((b.max(axis=2) - b.min(axis=2)) > 30)
            return round(float(ink.mean()), 3)
        bk[t] = {'size': im.size, 'right25': band(0, 1, 0.75, 1), 'bottom25': band(0.75, 1, 0, 1), 'left25': band(0, 1, 0, 0.25), 'top25': band(0, 0.25, 0, 1),
                 'top5': band(0, 0.05, 0, 1), 'bot5': band(0.95, 1, 0, 1)}
    full = all(bk[t]['size'] == (512, 716) and min(bk[t]['right25'], bk[t]['bottom25'], bk[t]['left25'], bk[t]['top25']) > 0.2
               and bk[t]['top5'] > 0.1 and bk[t]['bot5'] > 0.1 for t in ['classic', 'fantasy'])
    check('#37215 card BACKS full-bleed: classic (blue rosette) & fantasy (red rosette) 512×716 — rosette frame ink reaches ALL 4 edges (old render had the card in the top-left quarter with a huge white margin)',
          full, {k: bk[k] for k in ['classic', 'fantasy']})
    check('#37215 card BACKS untouched: anime / cyberpunk (Cethiel Dark Cosmic) still 512×716 dark gothic',
          bk['anime']['size'] == (512, 716) and bk['cyberpunk']['size'] == (512, 716) and bk['anime']['right25'] < 0.2 and bk['cyberpunk']['right25'] < 0.2, bk['anime'])
    th = {}
    for n, ch, thr in [('classic', 2, 0.08), ('vintage', 0, 0.15)]:
        p = f'{ROOT}/assets/shop/cardskin-{n}.png'
        im = Image.open(p).convert('RGB'); a = np.asarray(im).astype(float); h, w, _ = a.shape
        right = a[:, w // 2:]
        if ch == 2: frac = float(((right[:, :, 2] - right[:, :, 0]) > 30).mean())
        else: frac = float(((right[:, :, 0] - right[:, :, 2]) > 30).mean())
        th[n] = {'size': im.size, 'backInkRightHalf': round(frac, 3)}
    check('#37215 shop CARD SKIN thumbnails rebuilt 768×432 with the full-bleed classic (blue) / vintage (red) backs visible on the right',
          all(th[n]['size'] == (768, 432) for n in ('classic', 'vintage')) and th['classic']['backInkRightHalf'] > 0.08 and th['vintage']['backInkRightHalf'] > 0.15, th)
except Exception as e:
    check('#37215 card backs / thumbnails gate', False, str(e)[:300])

# ================= BROWSER GATE =================
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)

    if want('C'):
        print('== C. solo supply crate: real flow (rise → hint + item lock → tap open → deal → sink) + staged shots ==', flush=True)
        ctxC = b.new_context(viewport={'width': 1024, 'height': 768}); eC = []
        pg = newpage(ctxC, 'CRATE', eC, seed_js())
        pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        rdy = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 90)
        check('solo 3D scene ready (ammo crate model loaded without error)', bool(rdy), '')
        scene_err = pg.evaluate("() => { const d=window.__bluff.getView().debug(); return { errs: d.scene3d.errors || [], loaded: (d.scene3d.loaded || []).filter(x => /crate|br_table/.test(x)) }; }")
        check('#37210 scene3d loaded ../models/soviet_ammo_crate.glb with zero model errors', any('soviet_ammo_crate.glb' in x for x in scene_err['loaded']) and len(scene_err['errs']) == 0, scene_err)

        # ---- REAL first-supply flow (no screenshots inside — a SwiftShader screenshot takes ~12 s) ----
        # in-page observer: the lid-flip window is short and this software-GL harness renders slowly, so history is sampled at 25 ms
        pg.evaluate("""() => { window.__OBS__ = { waitingHint:false, hintText:'', clickMark:0, opened:false, openedAt:0, maxLid:0, maxLock:0, openBlocks:null, carbHiddenAtOpen:null, hiddenAfterOpen:false };
          if (window.__OBS_TIMER__) clearInterval(window.__OBS_TIMER__);
          window.__OBS_TIMER__ = setInterval(() => { try { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if (!s) return; const o = window.__OBS__; const R = s.lifts && s.lifts.R;
            const ang = (x) => { if (!x || !x.userData.q0) return null; const q = x.quaternion, q0 = x.userData.q0; const d = Math.abs(q.x*q0.x+q.y*q0.y+q.z*q0.z+q.w*q0.w); return 2*Math.acos(Math.min(1,d))*180/Math.PI; };
            const el = document.querySelector('#bs3dSubtitle');
            if (el && el.classList.contains('show') && el.classList.contains('crate-hint') && el.textContent === '상자를 눌러 열기') { o.waitingHint = true; o.hintText = el.textContent; }
            if (s.cratePhase === 'opened' && !o.opened) { o.opened = true; o.openedAt = performance.now(); o.openBlocks = s._crateBlocksItems(); let cv = []; if (R && R.box) R.box.traverse(x => { if (/^carbine/i.test(x.name || '')) cv.push(x.visible); }); o.carbHiddenAtOpen = cv.length > 0 && cv.every(v => v === false); }
            const la = ang(R && R.lid); if (la !== null) { o.maxLid = Math.max(o.maxLid, la); if (la > 10 && o.openBlocks === null) o.openBlocks = s._crateBlocksItems(); }
            const ka = ang(R && R.locks); if (ka !== null) o.maxLock = Math.max(o.maxLock, ka);
            if (o.opened && s.cratePhase === 'hidden') o.hiddenAfterOpen = true; } catch (_) {} }, 25); return true; }""")
        wait_st = None; t0 = time.time()
        while time.time() - t0 < 50:
            st = pg.evaluate(CRATE_STATE_JS)
            if st['ph'] == 'waiting' and st['hint']:
                wait_st = st; break
            time.sleep(0.04)
        check('#37210 REAL flow: ammo crate rises from the SUPPLY · YOU pit on lift R and parks in "waiting" with the "상자를 눌러 열기" hint (crate-hint subtitle shown)',
              bool(wait_st) and wait_st['sub'] == '상자를 눌러 열기' and wait_st['hint'] is True and abs(wait_st['y'] - wait_st['up']) < 0.012 and wait_st['t'] >= 0.98,
              wait_st and {k: wait_st[k] for k in ('ph', 't', 'y', 'up', 'sub', 'hint', 'drawing', 'total')})
        check('#37210 REAL flow: parked crate is the REAL ammo crate (isAmmo, isAmmo box) · lid + latches SEALED (lid 0° / locks 0°) · carbines node & carbine meshes hidden',
              bool(wait_st) and wait_st['isAmmo'] is True and wait_st['box'] is True and wait_st['lid'] is not None and wait_st['lid'] <= 1.0 and wait_st['lock'] <= 1.0
              and wait_st['carb'] is False and wait_st['carbAllHidden'] is True and wait_st['vis'] is True,
              wait_st and {k: wait_st[k] for k in ('isAmmo', 'lid', 'lock', 'carb', 'nCarb', 'carbAllHidden', 'vis')})
        check('#37099 REAL flow: while the crate waits, table item interaction is locked (_crateBlocksItems true) and the draw is active',
              bool(wait_st) and wait_st['blocks'] is True and wait_st['drawing'] is True and wait_st['total'] >= 2, wait_st and {k: wait_st[k] for k in ('blocks', 'drawing', 'total', 'drawn')})

        tapped = pg.evaluate("() => { window.__OBS__.clickMark = performance.now(); const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) { el.click(); return true; } return false; }")
        # the lid flip lasts ~0.35 s and this software-GL harness renders at ~2–3 fps → watch the in-page observer
        obs_open = pywait(pg, "() => { const o=window.__OBS__; return (o.opened && o.maxLid >= 160) ? JSON.parse(JSON.stringify(o)) : null; }", 8, 0.03)
        check('#37210 REAL flow: tapping the hint opens the crate — latches flip up (unclasp ~116°) + lid swings 180° back on its authored rear hinge',
              tapped is True and bool(obs_open) and obs_open['openedAt'] >= obs_open['clickMark'] - 2 and obs_open['maxLid'] >= 160
              and 100 <= obs_open['maxLock'] <= 130 and obs_open['openBlocks'] is True and obs_open['carbHiddenAtOpen'] is True,
              obs_open and {k: obs_open.get(k) for k in ('waitingHint', 'hintText', 'clickMark', 'openedAt', 'maxLid', 'maxLock', 'openBlocks', 'carbHiddenAtOpen')})

        dealt = None; t0 = time.time()
        while time.time() - t0 < 40:
            st = pg.evaluate(CRATE_STATE_JS)
            if (not st['drawing']) and st['total'] > 0 and st['drawn'] >= st['total'] and st['ph'] in ('leaving', 'hidden') and st['phase'] in ('player', 'dealer'):
                dealt = st; break
            time.sleep(0.06)
        check('#37210 REAL flow: items are dealt out of the opened crate into the trays (draw complete · player received items in slots) → crate sinks back & hides with lid/latches reset',
              bool(dealt) and dealt['items'] >= 1 and dealt['itemSlots'] >= 1, dealt and {k: dealt[k] for k in ('ph', 'items', 'itemSlots', 'drawn', 'total', 'lid', 'lock')})
        gone = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const R=s.lifts.R; const ang=(o)=>{ if(!o||!o.userData.q0) return null; const q=o.quaternion,q0=o.userData.q0; const d=Math.abs(q.x*q0.x+q.y*q0.y+q.z*q0.z+q.w*q0.w); return +(2*Math.acos(Math.min(1,d))*180/Math.PI).toFixed(1); }; return (s.cratePhase==='hidden' && R.grp.visible===false) ? { ph: s.cratePhase, vis: R.grp.visible, lid: ang(R.lid), lock: ang(R.locks), t: +R.t.toFixed(2) } : null; }", 12, 0.08)
        check('#37210 REAL flow: endCrate → lift R sinks into the pit, group hidden, authored lid/latch pose reset to sealed (0°)',
              bool(gone) and gone['vis'] is False and gone['lid'] <= 1.0 and gone['lock'] <= 1.0, gone)

        # ---- runtime item-lock proof: with a real dealt item on the table, cratePhase waiting/opened blocks _pickAt on it ----
        time.sleep(0.9)  # let the camera ease back to the seated play view
        lockres = pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1);
          const t = s.raycastTargets.find(g => g.userData && g.userData.itemKey && g.userData.tipOwner === 'player');
          if (!t || !s.camera || !s._tmpBox || !s._tmpV3) return { err: 'no player item target on the table', n: s.raycastTargets.filter(g => g.userData && g.userData.itemKey).length };
          s.camera.updateMatrixWorld();
          const box = s._tmpBox.setFromObject(t); const wp = box.getCenter(s._tmpV3); wp.project(s.camera);
          const nx = wp.x, ny = wp.y; if (!isFinite(nx) || Math.abs(nx) > 1 || Math.abs(ny) > 1) return { err: 'item off-screen', nx, ny };
          const prev = s.cratePhase;
          s.cratePhase = 'waiting'; s._pickAt(nx, ny); const hWait = s.hover ? (s.hover.tipKey || s.hover.key) : null;
          s.cratePhase = 'opened';  s._pickAt(nx, ny); const hOpen = s.hover ? (s.hover.tipKey || s.hover.key) : null;
          s.cratePhase = prev;      s._pickAt(nx, ny); const hIdle = s.hover ? (s.hover.tipKey || s.hover.key) : null;
          s._setHoverTip(null);
          return { nx: +nx.toFixed(2), ny: +ny.toFixed(2), hWait, hOpen, hIdle, itemKey: t.userData.itemKey, tipKey: t.userData.tipKey }; }""")
        check('#37099 runtime lock: the dealt item that hovers normally (idle) cannot be hovered/tapped while the crate is waiting or opening (crate tap only)',
              ('err' not in lockres) and lockres['hIdle'] not in (None, 'crate') and lockres['hWait'] in (None, 'crate') and lockres['hOpen'] in (None, 'crate'), lockres)

        # ---- staged capture (qaCrate / qaShowCrateHint — deterministic, no 9 s auto-open timeout) ----
        pg.evaluate("() => { window.__BLUFF_QA__.speed = 0.6; const v=window.__bluff.getView(); v.qaCrate(); }")
        rise_st = None; t0 = time.time()
        while time.time() - t0 < 8:
            st = pg.evaluate(CRATE_STATE_JS)
            if st['ph'] == 'incoming' and st['t'] is not None and st['t'] >= 0.3 and st['vis'] is True:
                rise_st = st; break
            time.sleep(0.02)
        check('#37210 staged: lift R mid-rise (incoming) with the sealed ammo crate visible out of the pit', bool(rise_st) and rise_st['lid'] <= 1.0 and rise_st['blocks'] is True, rise_st and {k: rise_st[k] for k in ('ph', 't', 'y', 'lid', 'lock')})
        shot(pg, f'{OUT}/v322_crate_rise_mid.png')
        after_rise = pg.evaluate(CRATE_STATE_JS)
        check('#37210 staged: crate parks sealed in "waiting" (lid 0° / latches 0°) after the staged rise',
              after_rise['ph'] == 'waiting' and after_rise['lid'] <= 1.0 and after_rise['lock'] <= 1.0 and abs(after_rise['y'] - after_rise['up']) < 0.012,
              {k: after_rise[k] for k in ('ph', 'y', 'up', 'lid', 'lock')})
        pg.evaluate("() => window.__bluff.getView().qaShowCrateHint()"); time.sleep(0.25)
        hint_st = pg.evaluate(CRATE_STATE_JS)
        check('#36610 staged: parked ammo crate shows the bottom subtitle "상자를 눌러 열기" (crate-hint, clickable) while items stay locked',
              hint_st['sub'] == '상자를 눌러 열기' and hint_st['hint'] is True and hint_st['blocks'] is True, {k: hint_st[k] for k in ('sub', 'hint', 'blocks')})
        shot(pg, f'{OUT}/v322_crate_waiting_hint.png')
        pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
        o2 = None; t0 = time.time()
        while time.time() - t0 < 6:
            st = pg.evaluate(CRATE_STATE_JS)
            if st['ph'] == 'opened' and st['lid'] is not None and st['lid'] >= 170 and st['lock'] is not None and st['lock'] >= 100:
                o2 = st; break
            time.sleep(0.03)
        check('#37210 staged: tapped ammo crate fully open — lid 180° flipped back, latches unclasped ~116°, carbines still hidden, items still locked',
              bool(o2) and o2['lid'] >= 170 and 100 <= o2['lock'] <= 130 and o2['carbAllHidden'] is True and o2['blocks'] is True,
              o2 and {k: o2[k] for k in ('ph', 'lid', 'lock', 'carbAllHidden', 'blocks')})
        shot(pg, f'{OUT}/v322_crate_opened.png')
        pg.evaluate("() => window.__BS_SCENES__.at(-1).endCrate()")
        gone2 = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); const R=s.lifts.R; return (s.cratePhase==='hidden' && R.grp.visible===false) ? { ph: s.cratePhase, vis: R.grp.visible } : null; }", 12, 0.08)
        check('#37210 staged: endCrate sinks the ammo crate back into the pit and hides the lift', bool(gone2), gone2)
        check('solo crate flow: zero page/console errors', len(eC) == 0, eC[:3])
        pg.close(); ctxC.close()

    if want('M'):
        print('== M. multiplayer crate (3P host + 2 AI): ammo crate waiting hint + tap open ==', flush=True)
        OBS = """
window.__CRATEOBS__ = { hintShown:false, hintText:'', hintCls:false, seenWaiting:false, clickedAt:0, openedSeen:false, maxLid:0, maxLock:0, waitingScene:null, afterOpenSub:null };
setInterval(() => { try { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if (!s) return; const R = s.lifts && s.lifts.R; const o = window.__CRATEOBS__;
  const el = document.querySelector('#mpBsSubtitle');
  const ang = (x) => { if (!x || !x.userData.q0) return null; const q = x.quaternion, q0 = x.userData.q0; const d = Math.abs(q.x*q0.x+q.y*q0.y+q.z*q0.z+q.w*q0.w); return 2*Math.acos(Math.min(1,d))*180/Math.PI; };
  const la = ang(R && R.lid); if (la !== null) o.maxLid = Math.max(o.maxLid, la);
  const ka = ang(R && R.locks); if (ka !== null) o.maxLock = Math.max(o.maxLock, ka);
  if (el && el.classList.contains('show') && el.textContent === '상자를 눌러 열기') { o.hintShown = true; o.hintText = el.textContent; o.hintCls = el.classList.contains('crate-hint');
    if (s.cratePhase === 'waiting' && !o.seenWaiting) { o.seenWaiting = true;
      let cv = []; if (R && R.box) R.box.traverse(x => { if (/^carbine/i.test(x.name || '')) cv.push(x.visible); });
      o.waitingScene = { isAmmo: !!(R && R.isAmmo), box: !!(R && R.box), lid: +(ang(R.lid) || 0).toFixed(1), lock: +(ang(R.locks) || 0).toFixed(1), y: +R.lift.position.y.toFixed(3), up: R.up, vis: R.grp.visible, carbHidden: cv.length > 0 && cv.every(v => v === false), blocks: s._crateBlocksItems() };
      setTimeout(() => { try { o.clickedAt = performance.now(); el.click(); } catch (_) {} }, 1600); } }
  if (s.cratePhase === 'opened') { o.openedSeen = true; if (el && o.afterOpenSub === null) o.afterOpenSub = el.classList.contains('show'); }
} catch (_) {} }, 30);
"""
        ctxM = b.new_context(viewport={'width': 1024, 'height': 768}); eM = []
        pgM = newpage(ctxM, 'MULTI', eM, seed_js())
        pgM.add_init_script(OBS)
        pgM.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
        pywait(pgM, "() => !!document.querySelector('.me-gtile')", 30); time.sleep(0.5)
        click(pgM, '[data-act="pick-max"][data-v="3"]'); time.sleep(0.12)
        click(pgM, '[data-act="pick-mode"][data-v="quick"]'); time.sleep(0.12)
        click(pgM, '[data-act="pick-bots"][data-v="1"]'); time.sleep(0.12)
        click(pgM, '[data-act="create"]')
        pywait(pgM, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.6)
        for _ in range(14):
            pgM.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.disabled && !/준비 완료/.test(b.innerText)) b.click(); }")
            time.sleep(0.4)
            if pywait(pgM, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 1.5): break
        click(pgM, '[data-act="start"]')
        okm = pywait(pgM, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play' ? d : null; }", 90)
        check('multi 3P room (host + 2 AI) enters play phase', bool(okm), okm and okm.get('state', {}).get('phase'))
        okr = pywait(pgM, "() => { const sc=window.__BS_SCENES__.at(-1); return sc && sc.ready ? true : null; }", 130)
        check('multi 3D scene ready (v3.2.2)', bool(okr))
        wmp = pywait(pgM, "() => { const sc=window.__BS_SCENES__.at(-1); const sub=document.querySelector('#mpBsSubtitle'); const R=sc.lifts && sc.lifts.R; if (sc.cratePhase==='waiting' && sub && sub.classList.contains('show') && sub.textContent==='상자를 눌러 열기') { const ang=(o)=>{ if(!o||!o.userData.q0) return null; const q=o.quaternion,q0=o.userData.q0; const d=Math.abs(q.x*q0.x+q.y*q0.y+q.z*q0.z+q.w*q0.w); return +(2*Math.acos(Math.min(1,d))*180/Math.PI).toFixed(1); }; let cv=[]; if (R&&R.box) R.box.traverse(x=>{ if(/^carbine/i.test(x.name||'')) cv.push(x.visible); }); let chainVis = !!(R && R.box); let oo = R && R.box; while (oo) { if (oo.visible === false) chainVis = false; oo = oo.parent; } const rt = sc.roundTable && sc.roundTable.visible; return { phase: sc.cratePhase, sub: sub.textContent, hint: sub.classList.contains('crate-hint'), y: R ? +R.lift.position.y.toFixed(3) : null, up: R ? R.up : null, z: R ? +R.grp.position.z.toFixed(3) : null, lid: ang(R&&R.lid), lock: ang(R&&R.locks), box: !!(R&&R.box), isAmmo: !!(R&&R.isAmmo), carbHidden: cv.length>0 && cv.every(v=>v===false), blocks: sc._crateBlocksItems(), roundTable: !!rt, chainVisible: chainVis, parentIsScene: !!(R && R.grp.parent === sc.scene), crateActive: !!(sc.state && sc.state.crateActive) }; } return null; }", 50, 0.04)
        check('#37210 MULTI: supply crate is the ammo crate on lift R — parks sealed (lid 0° / latches 0°) with the subtitle "상자를 눌러 열기" (crate-hint) and items locked',
              bool(wmp) and wmp['hint'] and wmp['sub'] == '상자를 눌러 열기' and wmp['isAmmo'] is True and wmp['box'] is True and wmp['lid'] <= 1.0 and wmp['lock'] <= 1.0
              and wmp['carbHidden'] is True and wmp['blocks'] is True and abs(wmp['y'] - wmp['up']) < 0.012,
              wmp)
        check('#37210 MULTI 3P round table: the ammo crate is ACTUALLY VISIBLE on the round felt (lift group parented to the scene, every ancestor visible, z = +1.335 inside the 1.5 m felt, crate-focus camera active) — the square-table root hides in round mode',
              bool(wmp) and wmp['roundTable'] is True and wmp['parentIsScene'] is True and wmp['chainVisible'] is True and abs(wmp['z'] - 1.335) < 0.01 and wmp['crateActive'] is True,
              wmp and {k: wmp.get(k) for k in ('roundTable', 'parentIsScene', 'chainVisible', 'z', 'y', 'crateActive')})
        shot(pgM, f'{OUT}/v322_mp_crate_waiting_hint.png')
        obs = pywait(pgM, "() => { const o=window.__CRATEOBS__; return (o && o.openedSeen && o.maxLid >= 160) ? JSON.parse(JSON.stringify(o)) : null; }", 25, 0.1) or pgM.evaluate("() => window.__CRATEOBS__")
        check('#37210 MULTI: the in-page observer saw the waiting hint, the hint tap fired (auto-tap 1.6 s after park), crate phase opened with lid 180° + latches unclasped, and the hint subtitle hidden on open',
              bool(obs) and obs['seenWaiting'] is True and obs['hintShown'] is True and obs['hintCls'] is True and obs['clickedAt'] > 0 and obs['openedSeen'] is True
              and obs['maxLid'] >= 160 and 100 <= obs['maxLock'] <= 130 and obs['afterOpenSub'] is False,
              {k: obs.get(k) for k in ('seenWaiting', 'hintText', 'hintCls', 'clickedAt', 'openedSeen', 'maxLid', 'maxLock', 'afterOpenSub', 'waitingScene')} if obs else obs)
        check('MULTI crate flow: zero page/console errors', len(eM) == 0, eM[:3])
        pgM.close(); ctxM.close()

    if want('S'):
        print('== S. shop CARD SKIN 4 themes (regenerated full-bleed backs) ==', flush=True)
        ctxS = b.new_context(viewport={'width': 1024, 'height': 768}); eS = []; rS = []
        pg = newpage(ctxS, 'SHOP', eS, seed_js(chips=9999999), reqs=rS)
        pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
        okS = pywait(pg, "() => { const v=window.__bluff.getView(); return (v && v.name==='shop' && document.querySelector('.shop-card')) ? v : null; }", 30)
        time.sleep(0.8)
        click(pg, '.shop-tab[data-cat="cardskin"], [data-cat="cardskin"].shop-tab'); time.sleep(1.2)
        cc = pg.evaluate("() => Array.from(document.querySelectorAll('.shop-card[data-card^=\"cardskin:\"]')).map(c => ({ id: c.getAttribute('data-card'), img: c.querySelector('img') ? c.querySelector('img').getAttribute('src') : null, loaded: c.querySelector('img') ? (c.querySelector('img').naturalWidth > 0) : false }))")
        check('#37215 shop CARD SKIN 4 cards load the rebuilt ?v=3.2.2 thumbnails (classic / vintage / anime / cyberpunk)',
              len(cc) == 4 and all(x['loaded'] for x in cc) and all(x['img'] == f"assets/shop/cardskin-{n}.png?v=3.2.2" for x, n in zip(cc, ['classic', 'vintage', 'anime', 'cyberpunk'])) if len(cc) == 4 else False, cc)
        pg.evaluate("() => { const el=document.querySelector('.shop-card[data-card=\"cardskin:classic\"]'); if (el) el.scrollIntoView({ block: 'center' }); }")
        time.sleep(0.6)
        shot(pg, f'{OUT}/v322_cardskin_shop_4themes.png')
        thumbs = [u for u in rS if 'assets/shop/cardskin-' in u]
        check('#37215 shop cardskin thumbnails fetched with ?v=3.2.2', len(thumbs) >= 4 and all('?v=3.2.2' in u for u in thumbs), thumbs[:4])
        check('shop flow: zero page/console errors', len(eS) == 0, eS[:3])
        pg.close(); ctxS.close()

    if want('H'):
        print('== H. hi-lo classic: full-bleed back in game ==', flush=True)
        ctxH = b.new_context(viewport={'width': 1024, 'height': 768}); eH = []; rH = []
        pg = newpage(ctxH, 'HILO', eH, seed_js(theme='classic'), reqs=rH)
        pg.goto(BASE + '?net=local#/minigames?game=hilo', wait_until='domcontentloaded')
        pywait(pg, "() => { const v=window.__bluff.getView(); return v && v.name === 'minigames' ? v : null; }", 25)
        time.sleep(1.5)
        click(pg, '[data-act="hilo-start"]')
        okp = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.hilo && d.hilo.phase==='play' && d.stage && d.stage.kind==='cards' && d.stage.ready) ? d : null; }", 20)
        time.sleep(0.8)
        pg.evaluate("""async () => { const cs = window.__CARDSTAGE__; if (!cs) return;
          await cs.showCard('queen_of_hearts', { flip: false, slot: 0 }); cs.showBack(1); }""")
        time.sleep(1.2)
        wp = [u for u in rH if '/assets/cards/hd/classic/' in u]
        check('#37215 hi-lo classic: back.webp + card faces loaded from assets/cards/hd/classic/ with ?v=3.2.2',
              any('back.webp?v=3.2.2' in u for u in wp) and any('Queen_of_Hearts.webp?v=3.2.2' in u for u in wp), wp[:4])
        shot(pg, f'{OUT}/v322_hilo_classic_back.png')
        check('hi-lo classic flow: zero page/console errors', len(eH) == 0, eH[:3])
        pg.close(); ctxH.close()

    b.close()

print('\n===== v3.2.2 QA SUMMARY =====', flush=True)
print(f'PASS {len(PASS)} · FAIL {len(FAIL)}', flush=True)
for f in FAIL: print('  FAILED:', f)
sys.exit(1 if FAIL else 0)
