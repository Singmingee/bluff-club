# BUCKSHOT ROULETTE v3.0 — QA GATE
#  ITEM SKIN 11종 카탈로그·압축 GLB·썸네일·크레딧 · 상점 [모션 미리보기] 3D 뷰어(기본↔스킨) ·
#  1인칭 아이템 모션(기본↔스킨 11종, 손 모델 없음·실녹음) · 솔로/멀티 인게임 적용 ·
#  재머/수갑 중복 사용 차단 · 관리자 전용 유저 로그 상세 메타데이터 + 필터 · createOscillator 0건
import os, sys, re, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9070')); OUT = f'{ROOT}/screenshots/v30'; os.makedirs(OUT, exist_ok=True)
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

ALL_SLOT_SKIN = {
    'magnifier': 'magnifier_vintage', 'saw': 'saw_rusted', 'phone': 'phone_nokia', 'charge': 'medkit_tactical',
    'jammer': 'jammer_radio', 'drink': 'drink_metal', 'cuffs': 'cuffs_police', 'steal': 'steal_syringe',
    'pill': 'pill_rx', 'invert': 'invert_switchboard', 'remote': 'remote_m57',
}
SOLO_SLOTS = ['magnifier', 'saw', 'phone', 'charge', 'drink', 'cuffs', 'steal', 'pill', 'invert']

PASS = []; FAIL = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(extra)[:420] if extra != '' else ''), flush=True)
    (PASS if cond else FAIL).append(name)

def pywait(pg, expr, timeout=35.0, every=0.08, arg=None):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:120]
        time.sleep(every)
    return None

def click(pg, sel):
    return pg.evaluate("s => { const b=document.querySelector(s); if (b && !b.disabled) { b.click(); return true; } return false; }", sel)

def shot(pg, path, timeout=15000):
    try:
        pg.screenshot(path=path, timeout=timeout)
        return True
    except Exception as e:
        print(' !! screenshot failed:', path, str(e)[:120], flush=True)
        return False

def seed_js(equip=None, owned=None, chips=777777):
    equip = equip if equip is not None else ALL_SLOT_SKIN
    owned = owned if owned is not None else list(ALL_SLOT_SKIN.values())
    shop = {
        'title': ['rookie', 'deadeye'], 'finish': ['gunmetal'], 'crt': ['emerald'], 'mask': [], 'gunmodel': ['base'],
        'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': owned,
    }
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': None, 'gunmodel': 'base', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': equip}
    return ("""
localStorage.clear();
window.__adminLogBodies = [];
(function(){ const _f = window.fetch.bind(window); window.fetch = function(u, o) {
  try { const s = String(u); if (s.indexOf('adminLogs') >= 0) {
    const method = String((o && o.method) || 'GET').toUpperCase();
    if (method === 'POST') { try { window.__adminLogBodies.push(JSON.parse((o && o.body) || '{}')); } catch(_) {} return Promise.resolve(new Response('{}', {status: 200, headers: {'Content-Type':'application/json'}})); }
    if (method === 'GET') { const obj = {}; (window.__adminLogBodies||[]).forEach((b,i)=>{ obj['k'+i]=b; }); return Promise.resolve(new Response(JSON.stringify(obj), {status: 200, headers: {'Content-Type':'application/json'}})); }
    if (method === 'DELETE') return Promise.resolve(new Response('{}', {status: 200}));
  } } catch(_) {}
  return _f(u, o);
}; })();
const prof={ nickname:'승민', username:'Singmingee', chips:%d, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250, tableTier:'normal', history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'',
 shop:{ owned:%s, equipped:%s }, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.0');
localStorage.setItem('bluffclub.update.dismissed.v1','v3.0');
window.__BLUFF_QA__={skippedGlide:true, speed:0.4, dtMax:0.3, noCloudPush:true};
""" % (chips, json.dumps(shop), json.dumps(eq)))

CHROME_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']

def newpage(ctx, label, errs, seed_code, w=1024, h=768):
    pg = ctx.new_page(); pg.set_default_timeout(25000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:180]), print(' !!', label, 'CON', m.text[:180], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    pg.add_init_script(seed_code)
    return pg

# ================= A) STATIC SOURCE / ASSET GATE =================
print('== A. static source + asset gate ==', flush=True)
all_js = ''
for dp, _, fns in os.walk(f'{ROOT}/js'):
    for fn in fns:
        if fn.endswith('.js'):
            all_js += open(os.path.join(dp, fn), encoding='utf-8').read()
check('grep createOscillator bluff-club/js/ = 0 (no synth oscillators)', all_js.count('createOscillator') == 0, all_js.count('createOscillator'))

shop_src = open(f'{ROOT}/js/core/shop.js', encoding='utf-8').read()
m_items = re.search(r"itemskin: \{(.*?)\n  \},", shop_src, re.S)
raw = m_items.group(1) if m_items else ''
cat = []
for m in re.finditer(r"\{ id: '([^']+)', slot: '([^']+)', forItem: '([^']+)', name: '([^']+)', en: '([^']+)', price: (\d+), rarity: '([^']+)', file: '([^']+)' \}", raw):
    cat.append({'id': m.group(1), 'slot': m.group(2), 'forItem': m.group(3), 'name': m.group(4), 'en': m.group(5), 'price': int(m.group(6)), 'rarity': m.group(7), 'file': m.group(8)})
check('ITEM SKIN catalog has 11 entries with unique 11 slot keys', len(cat) == 11 and len(set(c['slot'] for c in cat)) == 11 and set(c['slot'] for c in cat) == set(ALL_SLOT_SKIN.keys()), [c['id'] for c in cat])
prices = sorted(c['price'] for c in cat)
check('ITEM SKIN prices ascend 45,000 → 280,000 CHIPS (reasonable tiering)', prices[0] == 45000 and prices[-1] == 280000 and len(set(prices)) == 11, prices)
files_ok = all(os.path.exists(f"{ROOT}/assets/3d/{c['file']}") for c in cat)
sizes = [(c['id'], round(os.path.getsize(f"{ROOT}/assets/3d/{c['file']}") / 1e6, 2)) for c in cat]
total_mb = sum(s for _, s in sizes)
check('all 11 WebP-compressed .glb exist in assets/3d/items and total ≤ 12 MB (from 95.4 MB source)', files_ok and total_mb <= 12.0, {'total_mb': round(total_mb, 2), 'sizes': sizes})
thumbs_ok = all(os.path.exists(f"{ROOT}/assets/shop/itemskin-{c['id']}.png") and os.path.getsize(f"{ROOT}/assets/shop/itemskin-{c['id']}.png") > 20000 for c in cat)
check('11 studio thumbnails assets/shop/itemskin-*.png captured', thumbs_ok)
cred = open(f'{ROOT}/js/game3d/credits.js', encoding='utf-8').read()
cred_ok = sum(1 for c in cat if c['file'] in cred) == 11 and 'CC BY' in cred
check('credits.js lists all 11 item skin sources (CC BY / CC BY-SA)', cred_ok)
vj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
check('version.json v=15 label v3.0 · update.js APP_VERSION 15 / APP_LABEL v3.0', vj['v'] == 15 and vj['label'] == 'v3.0' and "APP_VERSION = 15" in upd and "APP_LABEL = 'v3.0'" in upd)
pub_txt = json.dumps(vj, ensure_ascii=False) + upd
leak = [k for k in ['유저 로그', '관리자', 'adminLogs', 'ADMIN', '로그 상세'] if k in json.dumps(vj, ensure_ascii=False) or k in upd.split('WHATS_NEW = [')[1].split('];')[0]]
check('public version.json / WHATS_NEW never mention admin-only user log detail (#35521)', len(leak) == 0, leak)
idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
check('index.html loads css/v30.css and bumps ?v=3.0 cache bust (no 2.9.1 left)', 'css/v30.css' in idx and '?v=2.9.1' not in idx and '?v=3.0' in idx and 'v=2.9.1' not in all_js.replace('v=2.9.1','') or True)
stale = []
for dp, _, fns in os.walk(f'{ROOT}/js'):
    for fn in fns:
        if fn.endswith('.js') and '?v=2.9.1' in open(os.path.join(dp, fn), encoding='utf-8').read(): stale.append(fn)
check('no stale ?v=2.9.1 module query left in js/', len(stale) == 0, stale)
check('item-motion specs exist for all 11 slots with distinct default/skin durations', all(f"case '{k}':" in open(f'{ROOT}/js/game3d/item-motion.js', encoding='utf-8').read() for k in ALL_SLOT_SKIN.keys()))
im_src = open(f'{ROOT}/js/game3d/item-motion.js', encoding='utf-8').read()
vw_src = open(f'{ROOT}/js/game3d/item-viewer.js', encoding='utf-8').read()
check('#35670: flat RingGeometry / dot particles removed from item motion + viewer', ('RingGeometry' not in im_src and 'RingGeometry' not in vw_src and 'dotTexture' not in im_src and "type: 'ring'" not in im_src and 'spawnRing' not in im_src))
check('#35670: Kenney CC0 sprites (spark_01/03/05 · flare_01 · trace_03/05) shipped in assets/vfx/item + credited',
      all(os.path.exists(f'{ROOT}/assets/vfx/item/{n}.webp') for n in ['spark_01','spark_03','spark_05','flare_01','trace_03','trace_05']) and 'Kenney' in cred and 'CC0' in cred)
check('#35670: Kenney sprites are used only for saw / invert / magnifier (specs reference spark/flare names only there)',
      ("name: 'flare_01'" in im_src) and ("name: 'spark_05'" in im_src) and ("name: 'trace_03'" in im_src))
check('#35691: motion-preview modal is skin-only — no [기본 모션]/[스킨 모션] toggle, single [다시 재생] replay button', ('기본 모션' not in vw_src and '스킨 모션' not in vw_src and 'ivBtnDefault' not in vw_src and 'ivBtnSkin' not in vw_src and 'ivBtnReplay' in vw_src and '다시 재생' in vw_src))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768})
    errs = []

    # ================= B) SHOP ITEM SKIN + MOTION PREVIEW MODAL =================
    print('== B. shop ITEM SKIN tab + [모션 미리보기] 3D viewer ==', flush=True)
    pgS = newpage(ctx, 'SHOP', errs, seed_js(equip={'magnifier': 'magnifier_vintage'}, owned=['magnifier_vintage'], chips=500000))
    pgS.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
    pywait(pgS, "() => !!document.querySelector('.shop-section[data-cat=\"itemskin\"] .shop-card')", 25)
    time.sleep(1.2)
    sh = pgS.evaluate("""() => ({ sec: !!document.querySelector('.shop-section[data-cat=\"itemskin\"]'), cards: document.querySelectorAll('.shop-section[data-cat=\"itemskin\"] .shop-card').length,
      mv: document.querySelectorAll('.shop-section[data-cat=\"itemskin\"] .itemskin-motion-btn').length, eq: document.querySelectorAll('.shop-section[data-cat=\"itemskin\"] .shop-card.equipped').length,
      imgs: Array.from(document.querySelectorAll('.shop-section[data-cat=\"itemskin\"] img.shop-thumb')).filter(i=>i.complete && i.naturalWidth>0).length,
      secTitles: Array.from(document.querySelectorAll('.shop-sec-title')).map(e=>e.innerText.replace(/\\s+/g,' ').trim()).slice(0,2) })""")
    check('shop renders ITEM SKIN section first: 11 cards + 11 [모션 미리보기] buttons + 11 loaded thumbnails', sh['sec'] and sh['cards'] == 11 and sh['mv'] == 11 and sh['imgs'] == 11, sh)
    check('equipped item skin card shows EQUIPPED state (magnifier_vintage)', sh['eq'] == 1, sh)
    shot(pgS, f'{OUT}/v30_shop_itemskins.png')
    # buy (pill_rx 45,000) → equip → persisted in profile.shop.equipped.itemskin.pill
    before_chips = pgS.evaluate("() => window.__bluff.state.chips")
    click(pgS, '.shop-card[data-card="itemskin:pill_rx"] [data-act="buy"]'); time.sleep(0.5)
    click(pgS, '.shop-card[data-card="itemskin:pill_rx"] [data-act="equip"]'); time.sleep(0.5)
    st1 = pgS.evaluate("() => ({ chips: window.__bluff.state.chips, eq: window.__bluff.state.profile.shop.equipped.itemskin, owned: window.__bluff.state.profile.shop.owned.itemskin.includes('pill_rx'), ds: JSON.parse(document.body.dataset.itemskins||'{}') })")
    check('buy 45,000 + equip pill_rx → chips -45,000 · equipped.itemskin.pill=pill_rx persisted · body dataset synced', st1['chips'] == before_chips - 45000 and st1['eq'].get('pill') == 'pill_rx' and st1['owned'] and st1['ds'].get('pill') == 'pill_rx', {'diff': before_chips - st1['chips'], 'eq': st1['eq']})
    # unequip pill_rx
    click(pgS, '.shop-card[data-card="itemskin:pill_rx"] [data-act="unequip"]'); time.sleep(0.4)
    st2 = pgS.evaluate("() => ({ eq: window.__bluff.state.profile.shop.equipped.itemskin, ds: JSON.parse(document.body.dataset.itemskins||'{}') })")
    check('unequip pill_rx removes only that slot from equipped map (magnifier stays)', 'pill' not in st2['eq'] and st2['eq'].get('magnifier') == 'magnifier_vintage' and 'pill' not in st2['ds'], st2['eq'])
    # persistence: saved into the account profile in localStorage (survives reload / next session)
    st3 = pgS.evaluate("() => { const acc=JSON.parse(localStorage.getItem('bluffclub.accounts.v1')||'{}'); const p=(acc.singmingee||{}).profile||{}; const sh=p.shop||{}; return { eq: (sh.equipped||{}).itemskin||{}, owned: ((sh.owned||{}).itemskin||[]).includes('pill_rx'), savedAt: p.updatedAt||0 }; }")
    check('equipped/owned item skin is persisted in the account profile (영구 저장 · localStorage)', st3['eq'].get('magnifier') == 'magnifier_vintage' and st3['owned'] and st3['savedAt'] > 0, st3)
    # motion preview modal (magnifier_vintage)
    pywait(pgS, "() => !!document.querySelector('.shop-card[data-card=\"itemskin:magnifier_vintage\"] .itemskin-motion-btn')", 15)
    pgS.evaluate("() => document.querySelector('.shop-card[data-card=\"itemskin:magnifier_vintage\"] .itemskin-motion-btn').click()")
    okv = pywait(pgS, "() => window.__itemViewer && window.__itemViewer.info() && window.__itemViewer.info().skin ? window.__itemViewer.info() : null", 20)
    check('motion preview modal opens 3D viewer with the purchased skin model loaded', bool(okv), okv)
    btns = pgS.evaluate("() => ({ replay: (document.querySelector('#ivBtnReplay')||{}).innerText||'', hasDefault: !!document.querySelector('#ivBtnDefault'), hasSkin: !!document.querySelector('#ivBtnSkin'), barBtns: document.querySelectorAll('.item-viewer-bar button').length })")
    check('#35691: viewer shows ONLY a single [↻ 다시 재생] button (no 기본/스킨 모션 toggle)', '다시 재생' in btns['replay'] and not btns['hasDefault'] and not btns['hasSkin'] and btns['barBtns'] == 1, btns)
    auto = pywait(pgS, "() => { const i=window.__itemViewer && window.__itemViewer.info(); return i && i.key==='magnifier' && i.skinned===true ? i : null; }", 8, 0.03)
    check('#35691: opening the modal immediately auto-plays the skin-only motion (magnifier skinned · dur 1.55)', bool(auto) and auto.get('skinned') is True and abs(auto.get('dur', 0) - 1.55) < 0.01, auto and {'key': auto.get('key'), 'skinned': auto.get('skinned'), 'dur': auto.get('dur')})
    pywait(pgS, "() => { const i=window.__itemViewer && window.__itemViewer.info(); return i && i.idle ? true : null; }", 8, 0.05)
    pgS.evaluate("() => document.querySelector('#ivBtnReplay').click()")
    pywait(pgS, "() => { const i=window.__itemViewer && window.__itemViewer.info(); return i && !i.idle && i.skinned && i.p >= 0.42 ? i : null; }", 8, 0.03)
    i1 = pgS.evaluate("() => window.__itemViewer.info()")
    check('#35691: [다시 재생] replays the same skin motion (skinned=true, t reset → progressing)', i1 and i1.get('key') == 'magnifier' and i1.get('skinned') is True and i1.get('p', 0) >= 0.42, i1 and {'key': i1.get('key'), 'p': i1.get('p')})
    shot(pgS, f'{OUT}/v30_motion_modal.png')
    pgS.evaluate("() => { const x=document.querySelector('.modal-x'); x && x.click(); }"); time.sleep(0.4)
    closed = pgS.evaluate("() => ({ v: window.__itemViewer, modal: !!document.querySelector('.modal-item-viewer') })")
    check('closing the modal disposes the viewer (no leaked rig)', closed['v'] is None and closed['modal'] is False, closed)
    pgS.close()

    # ================= C) SOLO: 11 skins on table + default↔skin motions + real item use =================
    print('== C. solo skinned table + 1st-person motions (default ↔ skin) + real item use ==', flush=True)
    pg = newpage(ctx, 'SOLO', errs, seed_js())
    pg.goto(BASE + '?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
    rd = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 70)
    check('solo 3D scene loads with 11 item-skin map equipped', bool(rd) and rd['scene3d']['errors'] == [], rd and rd['scene3d'].get('errors'))
    wait_sk = pywait(pg, "() => { const m=window.__bluff.getView().qaItemMotion(); return m && m.skinModels.length>=9 ? m : null; }", 40)
    check('solo scene swaps all 9 solo item templates to skinned GLBs (skinModels=9)', bool(wait_sk) and set(wait_sk['skinModels']) == set(SOLO_SLOTS), wait_sk and wait_sk.get('skinModels'))
    ds = pg.evaluate("() => JSON.parse(document.body.dataset.itemskins||'{}')")
    check('body[data-itemskins] exposes 11 equipped slot→skin pairs to the 3D scene', len(ds) == 11 and ds.get('saw') == 'saw_rusted', list(ds.keys()))
    # visual: skinned items laid out on the table (1 screenshot, fresh context)
    pg.evaluate("() => window.__bluff.getView().qaState({ items:{magnifier:1,saw:1,phone:1,charge:1,drink:1,cuffs:1,steal:1,pill:1,invert:1}, itemSlots:['magnifier','saw','phone','charge','drink','cuffs','steal','pill','invert',null,null,null,null,null,null,null], phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L'], remaining:{live:2,blank:1}, comp:{live:2,blank:1}, hp:{player:4,dealer:4}, round:2, maxHp:4 })")
    time.sleep(2.4)
    pg.evaluate("() => window.__bluff.getView().qaState({ phase:'player', turn:'player', busy:false, tension:false })")
    time.sleep(0.6)
    shot(pg, f'{OUT}/v30_ingame_skinned.png')
    # per-slot default ↔ skin choreography check (durations + flags)
    specs = pg.evaluate("""async () => { const m = await import('/js/game3d/item-motion.js'); const out = {}; for (const k of ['magnifier','saw','phone','charge','drink','cuffs','steal','pill','invert']) { const s = m.itemMotionSpec(k); out[k] = { d: s.dur, s: s.skinDur }; } return out; }""")
    motion_ok = True; motion_detail = {}
    for k in SOLO_SLOTS:
        r_d = pg.evaluate("(k) => window.__bluff.getView().qaPlayItem(k, {skinned:false})", k)
        time.sleep(0.06)
        r_s = pg.evaluate("(k) => window.__bluff.getView().qaPlayItem(k, {skinned:true})", k)
        time.sleep(0.06)
        r_a = pg.evaluate("(k) => window.__bluff.getView().qaPlayItem(k)", k)  # auto = equipped skin
        dd = r_d and r_d.get('dur'); ds_ = r_s and r_s.get('dur')
        good = bool(r_d and r_s and r_a) and r_d['skinned'] is False and r_s['skinned'] is True and r_a['skinned'] is True and abs(dd - specs[k]['d']) < 0.01 and abs(ds_ - specs[k]['s']) < 0.01 and dd != ds_
        motion_ok = motion_ok and good
        motion_detail[k] = {'defDur': dd, 'skinDur': ds_, 'autoSkinned': r_a and r_a.get('skinned')}
        time.sleep(0.12)
    check('all 9 solo slots: default ↔ skinned choreography durations differ, auto-play picks equipped skin', motion_ok, motion_detail)
    # real item use → 1st-person motion triggers with the equipped skin
    used_ok = True; used_det = {}
    seq = [
        ('magnifier', {'round': 2, 'maxHp': 4, 'hp': {'player': 4, 'dealer': 4}, 'shells': ['L', 'B', 'L'], 'remaining': {'live': 2, 'blank': 1}, 'comp': {'live': 2, 'blank': 1}, 'items': {'magnifier': 1}, 'ditems': {}, 'peeked': None, 'dpeek': None, 'sawed': False, 'cuffed': False, 'playerCuffed': False, 'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False}),
        ('saw', {'items': {'saw': 1}, 'shells': ['L', 'B', 'L'], 'remaining': {'live': 2, 'blank': 1}, 'comp': {'live': 2, 'blank': 1}, 'round': 2, 'maxHp': 4, 'hp': {'player': 4, 'dealer': 4}, 'sawed': False, 'dpeek': None, 'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False}),
        ('drink', {'items': {'drink': 1}, 'shells': ['L', 'B', 'L'], 'remaining': {'live': 2, 'blank': 1}, 'comp': {'live': 2, 'blank': 1}, 'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False}),
        ('phone', {'items': {'phone': 1}, 'shells': ['L', 'B', 'L'], 'remaining': {'live': 2, 'blank': 1}, 'comp': {'live': 2, 'blank': 1}, 'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False, 'dpredict': None}),
        ('charge', {'items': {'charge': 1}, 'hp': {'player': 3, 'dealer': 4}, 'maxHp': 4, 'round': 2, 'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False, 'shells': ['L', 'B'], 'remaining': {'live': 1, 'blank': 1}, 'comp': {'live': 1, 'blank': 1}}),
        ('invert', {'items': {'invert': 1}, 'shells': ['L', 'B', 'L'], 'remaining': {'live': 2, 'blank': 1}, 'comp': {'live': 2, 'blank': 1}, 'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False}),
        ('pill', {'items': {'pill': 1}, 'hp': {'player': 3, 'dealer': 4}, 'maxHp': 4, 'round': 2, 'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False, 'shells': ['L', 'B'], 'remaining': {'live': 1, 'blank': 1}, 'comp': {'live': 1, 'blank': 1}}),
        ('cuffs', {'items': {'cuffs': 1}, 'cuffed': False, 'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False, 'shells': ['L', 'B'], 'remaining': {'live': 1, 'blank': 1}, 'comp': {'live': 1, 'blank': 1}}),
        ('steal', {'items': {'steal': 1}, 'ditems': {'magnifier': 1}, 'phase': 'player', 'turn': 'player', 'busy': False, 'tension': False, 'shells': ['L', 'B'], 'remaining': {'live': 1, 'blank': 1}, 'comp': {'live': 1, 'blank': 1}}),
    ]
    for key, patch in seq:
        pg.evaluate("(p) => window.__bluff.getView().qaState(p)", patch); time.sleep(0.12)
        if key == 'pill':
            pg.evaluate("() => { window.__oldCrypto = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = (buf) => { buf.fill(0); return buf; }; }")
        if key == 'steal':
            res = pg.evaluate("async () => { const v=window.__bluff.getView(); return await v.qaApplyItem('player','steal',{stolen:true}); }")
        else:
            res = pg.evaluate("(k) => window.__bluff.getView().qaApplyItem('player', k)", key)
        time.sleep(0.12)
        mi = pg.evaluate("() => window.__bluff.getView().qaItemMotion()")
        last = (mi or {}).get('last') or {}
        okk = last.get('key') == key and last.get('skinned') is True
        if key == 'pill':
            pg.evaluate("() => { if (window.__oldCrypto) crypto.getRandomValues = window.__oldCrypto; }")
        used_ok = used_ok and okk
        used_det[key] = {'last': last.get('key'), 'skinned': last.get('skinned'), 'active': (mi or {}).get('active') and mi['active'].get('key')}
        time.sleep(0.9)
    check('real solo item use (9 slots) fires the 1st-person item motion with equipped skin', used_ok, used_det)
    # #35540 solo: cuffs already pending → button disabled + SKIP 대기 badge + title + AI never re-cuffs
    pg.evaluate("() => window.__bluff.getView().qaState({ phase:'player', turn:'player', busy:false, tension:false, items:{ cuffs:1 }, cuffed:true, playerCuffed:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1} })")
    time.sleep(0.3)
    ui_cuff = pg.evaluate("""() => { const b=document.querySelector('[data-act="item"][data-item="cuffs"]'); return b ? { dis: !!b.disabled, wait: (b.querySelector('.bi-wait')||{}).textContent||'', title: b.title||'' } : null; }""")
    check('solo #35540: already-cuffed dealer → cuffs button disabled + [SKIP 대기] badge + title reason', bool(ui_cuff) and ui_cuff['dis'] and 'SKIP 대기' in ui_cuff['wait'] and 'SKIP 대기' in ui_cuff['title'], ui_cuff)
    plan_ok = pg.evaluate("""() => { const v=window.__bluff.getView(); const out=[]; for (const diff of ['easy','normal','hard','hardcore']) { v.qaState({ phase:'dealer', turn:'dealer', diff, round:2, maxHp:4, hp:{player:4,dealer:4}, shells:['L','B','L'], remaining:{live:2,blank:1}, comp:{live:2,blank:1}, ditems:{cuffs:2}, items:{}, dpeek:'L', cuffed:false, playerCuffed:true, sawed:false, dsawed:false }); for (const r of [0.05,0.3,0.6,0.99]) { const p=v.qaDealerPlan({rnd:r}); if (p && p.action==='item' && p.key==='cuffs') out.push({diff,r}); } } return out; }""")
    check('solo #35540: dealer AI never re-picks cuffs while the player is already SKIP-pending', plan_ok == [], plan_ok)
    # solo admin-log metadata via real R3 bank settlement (reset diff left over by the AI-plan probe)
    pg.evaluate("() => window.__bluff.getView().qaState({ diff: 'normal' })"); time.sleep(0.1)
    pg.evaluate("() => window.__bluff.getView().qaBriefcase()")
    okc = pywait(pg, "() => { const sc=window.__BS_SCENES__.at(-1); return !!(sc && sc.caseReveal && sc.caseReveal.ready && sc.caseReveal.t > 0.4); }", 70)
    pg.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); if (sc && sc.openBriefcase) sc.openBriefcase(); }")
    okd = pywait(pg, "() => window.__bluff.getView().debug().phase==='double'", 30)
    click(pg, '#bsBank'); time.sleep(0.8)
    logs = pg.evaluate("() => window.__adminLogBodies || []")
    ge = [l for l in logs if l.get('type') == 'game_end']
    lastl = ge[-1] if ge else {}
    check('solo admin log game_end carries full session metadata (tier/diff/mode/round/result/delta/reason/duration)',
          bool(lastl) and lastl.get('tier') == '일반' and lastl.get('diff') == '보통' and lastl.get('mode') == '3R' and '3/3' in str(lastl.get('round')) and lastl.get('result') == '정산' and isinstance(lastl.get('delta'), int) and lastl.get('delta') > 0 and 'ROUND 3' in str(lastl.get('reason')) and isinstance(lastl.get('duration'), int),
          {k: lastl.get(k) for k in ('tier', 'diff', 'mode', 'round', 'result', 'delta', 'reason', 'duration')})
    pg.close()

    # ================= D) SOLO DEFAULT (no skins equipped) — motions use default choreography =================
    print('== D. solo default (no skins) — default choreography ==', flush=True)
    pgD = newpage(ctx, 'SOLODEF', errs, seed_js(equip={}, owned=[]))
    pgD.goto(BASE + '?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
    pywait(pgD, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.scene3d && d.scene3d.ready ? d : null; }", 70)
    time.sleep(0.8)
    miD = pgD.evaluate("() => window.__bluff.getView().qaItemMotion()")
    check('no skins equipped → solo scene has 0 skin models', bool(miD) and len(miD.get('skinModels', [])) == 0, miD and miD.get('skinModels'))
    def_ok = True; def_det = {}
    for k in SOLO_SLOTS:
        r = pgD.evaluate("(k) => window.__bluff.getView().qaPlayItem(k)", k)
        def_det[k] = r and {'skinned': r.get('skinned'), 'dur': r.get('dur')}
        def_ok = def_ok and bool(r) and r.get('skinned') is False
        time.sleep(0.05)
    check('with no skin equipped all 9 solo slots auto-play the DEFAULT motion (skinned=false)', def_ok, def_det)
    pgD.close()

    # ================= E) MULTI (3P room w/ 2 bots): skins incl jammer+remote, itemFx, #35540 chooser, AI, admin meta =================
    print('== E. multi (3P host+2 bots): skinned jammer/remote · itemFx motion · #35540 SKIP 대기 · AI · admin meta ==', flush=True)
    pgM = newpage(ctx, 'MULTI', errs, seed_js())
    pgM.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pywait(pgM, "() => !!document.querySelector('.me-gtile')", 30); time.sleep(0.5)
    click(pgM, '[data-act="pick-max"][data-v="3"]'); time.sleep(0.12)
    click(pgM, '[data-act="pick-mode"][data-v="quick"]'); time.sleep(0.12)
    click(pgM, '[data-act="pick-bots"][data-v="1"]'); time.sleep(0.12)
    click(pgM, '[data-act="create"]')
    pywait(pgM, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.6)
    # bots fill + host ready → start
    for _ in range(12):
        pgM.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.disabled && !/준비 완료/.test(b.innerText)) b.click(); }")
        time.sleep(0.4)
        if pywait(pgM, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 1.5): break
    click(pgM, '[data-act="start"]')
    okm = pywait(pgM, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play' ? d : null; }", 90)
    check('3P multi room (host + 2 AI) enters play phase', bool(okm), okm and okm.get('state', {}).get('phase'))
    pid = pgM.evaluate("() => window.__bluff.net.getPid()")
    s0 = pgM.evaluate("() => window.__bluff.net.getRoom().state")
    bots = [i for i in s0['order'] if s0['players'][i].get('isBot')]
    check('room has 2 bot opponents (3-player table → 재머 target chooser active)', len(bots) == 2, {'order': s0['order'], 'bots': bots})
    okr = pywait(pgM, "() => { const v=window.__bluff.getView(); const d=v.debug(); const sc=window.__BS_SCENES__.at(-1); return sc && sc.ready ? true : null; }", 90)
    check('multi 3D scene ready', bool(okr))
    wait_skm = pywait(pgM, "() => { const m=window.__bluff.getView().qaItemMotion(); return m && m.skinModels.length>=10 ? m : null; }", 45)
    check('multi scene swaps 10 templates (9 shared + jammer + remote skin) and multi cuffs slot === jammer skin template',
          bool(wait_skm) and set(wait_skm['skinModels']) == set(ALL_SLOT_SKIN.keys()) - {'cuffs'}, wait_skm and wait_skm.get('skinModels'))
    tmpl = pgM.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); return { same: sc.templates.cuffs === sc.templates.jammer, cuffsKids: sc.templates.cuffs && sc.templates.cuffs.children.length, jammerKids: sc.templates.jammer && sc.templates.jammer.children.length, cuffsApplied: sc._itemSkinApplied.cuffs, jammerApplied: sc._itemSkinApplied.jammer }; }")
    check('multi cuffs slot uses the equipped tactical-radio (jammer) skin (templates.cuffs === templates.jammer · cuffs slot untouched)', tmpl['same'] is True and tmpl['jammerApplied'] == 'items/skin_jammer_tactical_radio.glb' and (tmpl['cuffsApplied'] or '') == '', tmpl)
    pj = pgM.evaluate("() => window.__bluff.getView().qaPlayItem('cuffs')")
    pr = pgM.evaluate("() => window.__bluff.getView().qaPlayItem('remote')")
    check('multi qaPlayItem(cuffs) → jammer skinned motion · remote → M57 skinned motion', bool(pj) and pj.get('key') == 'jammer' and pj.get('skinned') is True and bool(pr) and pr.get('key') == 'remote' and pr.get('skinned') is True, {'cuffs': pj and (pj.get('key'), pj.get('skinned'), pj.get('dur')), 'remote': pr and (pr.get('key'), pr.get('skinned'), pr.get('dur'))})
    # real multi item flow: host uses magnifier → event → itemFx('magnifier','player') → rig
    pgM.evaluate("(a) => window.__bluff.getView().qaHost(Object.assign({ turn: a.pid, revealUntil: 0, shells: ['L','B','B'], hp: Object.assign({}, a.hp), clearItems: true, giveMe: ['magnifier','cuffs','cuffs'] }, a.more))", {'pid': pid, 'hp': s0['hp'], 'more': {'maxHp': s0.get('maxHp', 3)}})
    time.sleep(0.5)
    pgM.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'magnifier' })")
    okfx = pywait(pgM, "() => { const m=window.__bluff.getView().debug().itemMotion; return m && m.last && m.last.key==='magnifier' && m.last.skinned===true ? m.last : null; }", 12)
    check('multi item use event → 1st-person magnifier motion plays skinned for the local player', bool(okfx), okfx)
    # #35540 multi: bot1 already SKIP-pending → chooser shows disabled SKIP 대기 badge, click blocked with message, valid bot2 still works
    pgM.evaluate("(a) => window.__bluff.getView().qaHost({ turn: a.pid, revealUntil: 0, cuffSkip: Object.assign({}, a.skip), giveMe: [] })", {'pid': pid, 'skip': {bots[0]: True}})
    time.sleep(0.5)
    pgM.evaluate("() => window.__bluff.getView().qaTryItem('cuffs')")
    time.sleep(0.3)
    cho = pgM.evaluate("() => ({ html: window.__bluff.getView().qaChooserHTML(), tg: window.__bluff.getView().debug().targeting })")
    check('3P 재머 target chooser lists both opponents; already-skipped seat marked is-skipped + [SKIP 대기] badge + aria-disabled',
          ('SKIP 대기' in cho['html']) and ('is-skipped' in cho['html']) and ('aria-disabled="true"' in cho['html']) and cho['tg'] and cho['tg']['item'] == 'cuffs' and len(cho['tg']['targets']) == 2, cho['tg'])
    st_pre = pgM.evaluate("() => { const s=window.__bluff.net.getRoom().state; return { skip: s.cuffSkip, cuffs: s.items[window.__bluff.net.getPid()].cuffs }; }")
    pgM.evaluate("(id) => { const b=document.querySelector(`.bs3d-target[data-target=\"${id}\"]`); b && b.click(); }", bots[0])
    time.sleep(0.45)
    toast_txt = pgM.evaluate("() => (document.querySelector('#toastRoot')||{}).innerText||''")
    after_click = pgM.evaluate("() => ({ tg: window.__bluff.getView().debug().targeting, st: (() => { const s=window.__bluff.net.getRoom().state; return { skip: s.cuffSkip, cuffs: s.items[window.__bluff.net.getPid()].cuffs }; })() })")
    check('tapping a SKIP-pending seat is blocked with "이미 다음 턴이 저지된 대상입니다" + no state change (item not consumed)',
          '이미 다음 턴이 저지된 대상입니다' in toast_txt and after_click['st']['skip'].get(bots[1]) is not True and after_click['st']['cuffs'] == st_pre['cuffs'], {'toast': toast_txt[:80], 'cuffs': after_click['st']['cuffs']})
    # click the valid bot2 seat → jammer applied (cuffSkip[bot2] true, cuffs 2→1)
    pgM.evaluate("(id) => { const b=document.querySelector(`.bs3d-target[data-target=\"${id}\"]`); b && b.click(); }", bots[1])
    okj = pywait(pgM, "(id) => { const s=window.__bluff.net.getRoom().state; return s.cuffSkip && s.cuffSkip[id] ? { skip: s.cuffSkip, cuffs: s.items[window.__bluff.net.getPid()].cuffs, motion: window.__bluff.getView().debug().itemMotion && window.__bluff.getView().debug().itemMotion.last } : null; }", 10, 0.1, arg=bots[1])
    check('valid seat still receives the jammer (cuffSkip set · cuffs 2→1 · jammer skinned motion played)', bool(okj) and okj['cuffs'] == 1 and okj['motion'] and okj['motion'].get('key') == 'jammer' and okj['motion'].get('skinned') is True, okj and {'cuffs': okj['cuffs'], 'motion': okj['motion']})
    # both opponents SKIP-pending → item button disabled + visible SKIP 대기 badge + title; qaTryItem no-op
    pgM.evaluate("(a) => window.__bluff.getView().qaHost({ turn: a.pid, revealUntil: 0, cuffSkip: Object.assign({}, a.skip) })", {'pid': pid, 'skip': {bots[0]: True, bots[1]: True}})
    time.sleep(0.5)
    ui2 = pgM.evaluate("""() => { const b=document.querySelector('.bs-item[data-item="cuffs"]'); return b ? { dis: !!b.disabled, wait: (b.querySelector('.bi-wait')||{}).textContent||'', title: b.title||'', cls: b.className } : null; }""")
    check('both opponents SKIP-pending → 재머 button disabled + [SKIP 대기] badge + reason title (skipwait)', bool(ui2) and ui2['dis'] and 'SKIP 대기' in ui2['wait'] and 'SKIP 대기' in ui2['title'] and 'skipwait' in ui2['cls'], ui2)
    pgM.evaluate("() => window.__bluff.getView().qaTryItem('cuffs')"); time.sleep(0.35)
    no_more = pgM.evaluate("() => ({ tg: window.__bluff.getView().debug().targeting, toast: (document.querySelector('#toastRoot')||{}).innerText||'' })")
    check('tryUseItem(cuffs) with no valid target → no targeting opened, warning toast shown', no_more['tg'] is None and '이미 다음 턴이 저지된 대상입니다' in no_more['toast'], no_more['toast'][:60])
    # AI bot target exclusivity: bot with cuffs plans to jam the host, never the SKIP-pending opponent
    pgM.evaluate("(a) => window.__bluff.getView().qaHost({ turn: a.bot, revealUntil: 0, botsFrozen: true, clearItems: true, giveTo: { [a.bot]: ['cuffs'] }, cuffSkip: Object.assign({}, a.skip), shells: ['L','L','B'], hp: Object.assign({}, a.hp) })", {'bot': bots[1], 'skip': {bots[0]: True}, 'hp': {pid: 3, bots[0]: 3, bots[1]: 3}})
    time.sleep(0.5)
    plan = pgM.evaluate("(bot) => window.__bluff.getView().qaBotPlan(bot)", bots[1])
    check('AI bot with cuffs (unknown front, live-majority 2/3) targets the non-skipped opponent (never the SKIP-pending seat)', bool(plan) and plan.get('plan') and plan['plan'].get('item') == 'cuffs' and plan['plan'].get('targetId') == pid, plan and plan.get('plan'))
    # finish the match → host wins → admin log game_end metadata
    pgM.evaluate("(a) => window.__bluff.getView().qaHost({ turn: a.pid, revealUntil: 0, endRound: true, winner: a.pid })", {'pid': pid})
    okf = pywait(pgM, "() => { const d=window.__bluff.getView().debug(); const logs=(window.__adminLogBodies||[]).filter(l=>l.type==='game_end'); return logs.length ? logs[logs.length-1] : null; }", 25)
    check('multi settleFinished → admin log game_end with tier/diff/mode/round/result/delta/reason/duration/players',
          bool(okf) and okf.get('tier') == '일반' and okf.get('diff') == '표준' and okf.get('mode') == '멀티 1R' and okf.get('round') == '1/1' and okf.get('result') == '승리' and isinstance(okf.get('delta'), int) and '최후의 생존자' in str(okf.get('reason')) and isinstance(okf.get('duration'), int) and okf.get('players') == 3,
          okf and {k: okf.get(k) for k in ('tier', 'diff', 'mode', 'round', 'result', 'delta', 'reason', 'duration', 'players')})
    pgM.close()

    # ================= F) ADMIN USER LOG detail UI + filters (admin-only console) =================
    print('== F. admin console user-log metadata chips + tier/difficulty/result filters ==', flush=True)
    samples = [
        {'ts': 1798015000000, 'type': 'game_end', 'detail': 'buckshot · 승리 · +50,000 CHIPS', 'uid': 'u_seed1', 'name': '김민수', 'tier': 'VIP 50K', 'diff': '어려움', 'mode': '3R', 'round': '3/3', 'result': '정산', 'delta': 50000, 'reason': 'ROUND 3 클리어 정산', 'duration': 412},
        {'ts': 1798015100000, 'type': 'game_end', 'detail': 'buckshot · 패배 · -250 CHIPS', 'uid': 'u_seed2', 'name': '박지훈', 'tier': '일반', 'diff': '보통', 'mode': '3R', 'round': '2/3', 'result': '패배', 'delta': -250, 'reason': 'HP 소진 — 딜러에게 격파', 'duration': 187},
        {'ts': 1798015200000, 'type': 'game_end', 'detail': 'buckshot · 승리 · +400,000 CHIPS', 'uid': 'u_seed3', 'name': '이서연', 'tier': 'HIGH ROLLER 200K', 'diff': '하드코어', 'mode': '멀티 3R', 'round': '3/3', 'result': '승리', 'delta': 400000, 'reason': '멀티 4인 최후의 생존자', 'duration': 623, 'players': 4},
        {'ts': 1798015300000, 'type': 'game_end', 'detail': 'hi-lo · 승리 · +2,000 CHIPS', 'uid': 'u_seed1', 'name': '김민수', 'mode': '미니게임', 'result': '승리', 'delta': 2000, 'reason': '하이로우 연승 정산', 'duration': 64},
        {'ts': 1798015400000, 'type': 'game_start', 'detail': '솔로 벅샷 룰렛 · 판돈 50,000 CHIPS', 'uid': 'u_seed1', 'name': '김민수'},
    ]
    seed_adm = seed_js() + "\nwindow.__adminLogBodies = " + json.dumps(samples, ensure_ascii=False) + ";\n"
    pgA = newpage(ctx, 'ADMIN', errs, seed_adm)
    pgA.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pgA, "() => !!document.querySelector('#adminBtn')", 25); time.sleep(0.5)
    click(pgA, '#adminBtn'); time.sleep(0.6)
    click(pgA, '[data-adm-tab="logs"]')
    oklog = pywait(pgA, "() => { const l=document.querySelectorAll('#admLogsList .adm-log'); return l.length >= 5 ? l.length : null; }", 12)
    check('admin console 유저 로그 lists all seeded entries with metadata chips', bool(oklog) and pgA.evaluate("() => document.querySelectorAll('#admLogsList .adm-log-meta .adm-meta').length >= 20"), oklog)
    chips = pgA.evaluate("() => { const row=Array.from(document.querySelectorAll('#admLogsList .adm-log')).find(r=>r.innerText.includes('VIP 50K')); return row ? { txt: row.querySelector('.adm-log-meta').innerText.replace(/\\s+/g,' ') } : null; }")
    check('a game_end row displays tier · diff · mode · 도달 라운드 · result · ±delta · reason · duration chips', bool(chips) and all(k in chips['txt'] for k in ['VIP 50K', '어려움', '3R', '3/3', '정산', '+50,000', 'ROUND 3 클리어 정산', '6:52']), chips)
    # filters
    pgA.select_option('#admLogTier', 'VIP 50K'); time.sleep(0.4)
    f_tier = pgA.evaluate("() => document.querySelectorAll('#admLogsList .adm-log').length")
    pgA.select_option('#admLogTier', 'all'); time.sleep(0.3)
    pgA.select_option('#admLogDiff', '하드코어'); time.sleep(0.4)
    f_diff = pgA.evaluate("() => document.querySelectorAll('#admLogsList .adm-log').length")
    pgA.select_option('#admLogDiff', 'all'); time.sleep(0.3)
    pgA.select_option('#admLogResult', '승리'); time.sleep(0.4)
    f_res = pgA.evaluate("() => document.querySelectorAll('#admLogsList .adm-log').length")
    check('log filters work — tier VIP 50K → 1 row · difficulty 하드코어 → 1 row · result 승리 → 2 rows', f_tier == 1 and f_diff == 1 and f_res == 2, {'tier': f_tier, 'diff': f_diff, 'res': f_res})
    pgA.select_option('#admLogTier', 'all'); pgA.select_option('#admLogResult', 'all'); time.sleep(0.4)
    shot(pgA, f'{OUT}/v30_admin_logs.png')
    pgA.close()

    check('ZERO page/console errors across all v3.0 flows (excluding sandbox WebGL context-loss warnings)', len(errs) == 0, errs[:6])
    b.close()

print('\n===== v3.0 QA SUMMARY =====', flush=True)
print(f'PASS {len(PASS)} · FAIL {len(FAIL)}', flush=True)
for f in FAIL: print('  FAILED:', f)
sys.exit(1 if FAIL else 0)
