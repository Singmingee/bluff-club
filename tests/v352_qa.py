# v3.5.2 reel-fix regression QA (version-adapted to v3.5.3 / v:32) —
#   A) static gates (version v31/v3.5.2 · update.js · ?v=3.5.2 stale 0 · createOscillator 0 · jackpot markers · save/restore balance)
#   B) reel strip texture: all 6 symbol cells drawn (no transparent / black cells · alpha 255 · luminance + contrast per cell)
#   C) 6 symbols × 3 reels stopped states on iPhone 390×844: every spin lands on the forced symbols (exact angle) and every pane
#      shows a visible symbol (pixel luminance mean/std → zero black / empty reels) + contact sheet
#   D) 20 consecutive spins (rapid repeated clicks + re-entry while busy): all 3 reels show a visible symbol after every spin
#   E) phone 390×844 & 360×780 layout: whole 3D machine (Play Nickels sign → both coin cups) inside the free band → 0px overlap with
#      .jp-top pills · .jp-bottom · 미니게임 무료 패스 banner · spin button
#   F) iPad 1024×768 regression: 6 symbols × 3 reels visible · machine inside band · no overlap · screenshots
#   G) screenshots: v352_jackpot_phone_390x844.png · v352_jackpot_ipad_1024x768.png · v352_jackpot_all_symbols_check.png
import os, re, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
import numpy as np

ROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9461'))
OUT = f'{ROOT}/screenshots/v352'; os.makedirs(OUT, exist_ok=True)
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
_T0 = time.time()
def ck(name, ok, detail=''):
    R['checks'].append({'name': name, 'ok': bool(ok), 'detail': str(detail)[:700]})
    R['pass' if ok else 'fail'] += 1
    print(f'[{time.time() - _T0:6.1f}s] ' + ('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)[:340]) if detail and not ok else ''), flush=True)

# ============================================================ A) static
V = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
jp = open(f'{ROOT}/js/views/jackpot.js', encoding='utf-8').read()

ck('A1 version.json v==32 label==v3.5.3 (v3.5.2 notes kept as history) + public notes (reel black fix · marquee lamps · phone jackpot framing)',
   V.get('v') == 32 and V.get('label') == 'v3.5.3' and all(any(k in n for n in V.get('notes', [])) for k in ['잭팟 777 릴 검정 오류', '잭팟 777 상단 전구 정리', '휴대폰 잭팟 777 화면 정리']), (V.get('v'), V.get('label')))
wn = upd.split('WHATS_NEW = [')[1].split('];')[0]
ck('A2 update.js APP_VERSION 32 / APP_LABEL v3.5.3 + WHATS_NEW mirrors the v3.5.2 notes as history',
   'export const APP_VERSION = 32;' in upd and "export const APP_LABEL = 'v3.5.3';" in upd and all(k in wn for k in ['잭팟 777 릴 검정 오류', '잭팟 777 상단 전구 정리', '휴대폰 잭팟 777 화면 정리']))
pub = json.dumps(V, ensure_ascii=False) + wn[:3000]
leaks = [k for k in ['관리자', 'ADMIN', 'admin', '다시 돌려보기', '운영자'] if k in pub]
ck('A3 public notes: no admin-only words', len(leaks) == 0, leaks)
stale = []; osc = []; qv352 = 0
for root, dirs, files in os.walk(ROOT):
    dirs[:] = [d for d in dirs if d not in ('.git', 'tests', 'screenshots', 'assets', 'videos', 'tools')]
    for f in files:
        if not f.endswith(('.js', '.html', '.css')): continue
        p = os.path.join(root, f); s = open(p, encoding='utf-8', errors='ignore').read()
        if '?v=3.5.3' in s: qv352 += 1
        if 'createOscillator' in s: osc.append(os.path.relpath(p, ROOT))
        if re.search(r'\?v=3\.(?!5\.3)\d*(\.\d+)?\b', s): stale.append(os.path.relpath(p, ROOT))
ck('A4 stale ?v=<3.5.3 == 0 · ?v=3.5.3 in all 54 files · createOscillator == 0 · index.html + jackpot.js carry 3.5.3',
   len(stale) == 0 and qv352 == 54 and len(osc) == 0 and '?v=3.5.3' in idx and "from '../core/jackpot.js?v=3.5.3'" in jp, {'stale': stale[:5], 'qv352': qv352, 'osc': osc[:3]})

# save/restore balance of every symbol draw function (the v3.5.2 root cause: _symSkull leaked a save)
lines = jp.split('\n')
fn_start = {}
for i, l in enumerate(lines):
    m = re.match(r'function (\w+)\(', l)
    if m: fn_start[m.group(1)] = i
names = ['_reelBackdrop', '_symSeven', '_symDiamond', '_symSkull', '_symBar', '_symShell', '_symChip', 'drawSymbolCell']
order = sorted(((n, fn_start[n]) for n in names if n in fn_start), key=lambda x: x[1])
bal = {}
for i, (n, st) in enumerate(order):
    en = order[i + 1][1] if i + 1 < len(order) else fn_start['makeReelTexture']
    body = '\n'.join(lines[st:en])
    bal[n] = [body.count('g.save()'), body.count('g.restore()')]
ck('A5 every symbol draw function has balanced save/restore (incl. _symSkull — the leaked save that pushed bar/shell/chip off-canvas)',
   all(a == b for a, b in bal.values()) and bal.get('_symSkull') == [4, 4] and 'balance the top-level save' in jp, bal)
ck('A6 makeReelTexture: each cell drawn on its own reset+cleared scratch canvas then copied (drawImage) — isolated from state leaks',
   "const scratch = document.createElement('canvas')" in jp and 'cg.reset()' in jp and 'g.drawImage(scratch, i * cell, 0)' in jp and 'clearRect(0, 0, cell, cell)' in jp and 'try { drawSymbolCell(' in jp)
ck('A7 marquee lamps moved onto the Play Nickels sign top bezel (tiny brass row · no floating dots across the text)',
   '-0.524 + i * 0.105, 2.234, -0.084' in jp and 'new THREE.SphereGeometry(0.011, 12, 10)' in jp and 'MACHINE_Y + 0.80, 0.47' not in jp)
ck('A8 phone band-fit camera: hull sample · band from .jp-top/.jp-bottom · view offset · repaint hook',
   all(k in jp for k in ['_bandPx()', '_screenExtent()', '_buildHull()', 'camera.setViewOffset(w, h, 0, shift, w, h)', 'if (scene && scene.ready) scene.resize();', 'this._hull = new Float32Array(pts)']) and "camera.clearViewOffset()" in jp)

# ============================================================ helpers
owned = {'title': ['rookie', 'deadeye', 'legend'], 'finish': ['gunmetal', 'gold'], 'crt': ['emerald'], 'mask': ['gas_black'], 'gunmodel': ['base'], 'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': {}, 'theme': [], 'avatar': []}
eq = {'title': 'deadeye', 'finish': 'gold', 'crt': 'emerald', 'mask': 'gas_black', 'gunmodel': 'base', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': {}}
def seed_js(chips=999999, minigame=1, spin=0, discount=0, skin=0):
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': chips, 'bestChips': 999999, 'streak': 0, 'bestStreak': 0, 'lastDaily': None, 'lastBailout': 0, 'muted': True, 'wildOn': True,
            'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal', 'diffCleared': {}, 'history': [], 'stats': {},
            'lbMe': {'net': 0, 'wins': 0, 'played': 0}, 'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0}, 'lastRoomPass': '',
            'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0}, 'shop': {'owned': owned, 'equipped': eq},
            'settings': {'autoOpenCrate': False, 'roomTheme': 'basement', 'lightMood': 'tungsten'},
            'jackpot': {'lastFree': None, 'tickets': {'spin': spin, 'skin': skin, 'discount': discount, 'minigame': minigame}, 'lossStreak': 0, 'totalSpins': 0, 'bestWin': 0, 'lastResult': None}, 'updatedAt': 123}
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': False, 'profile': prof}}
    return ("localStorage.clear();sessionStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.5.3');localStorage.setItem('bluffclub.update.dismissed.v1','v3.5.3');"
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason.message||e.reason)).slice(0,200));}catch(_){window.__rej.push('rej');}});"
SYMS = ['seven', 'diamond', 'skull', 'bar', 'shell', 'chip']
KOR = {'seven': '7', 'diamond': '다이아', 'skull': '해골', 'bar': 'BAR', 'shell': '탄피', 'chip': '칩'}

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

def shot(pg, name):
    path = name if str(name).startswith('/') else f'{OUT}/{name}'
    for _ in range(4):
        try:
            pg.screenshot(path=path, timeout=60000); return path
        except Exception:
            time.sleep(0.5)
    return path

def newpage(b, w, h, seed, mobile=False, label='pg'):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(45000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'[{label}] PAGEERR ' + str(e)[:240]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: errs.append(f'[{label}] CON ' + m.text[:200]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
    pg.add_init_script(REJ + seed)
    return ctx, pg, errs

def noerrs(pg, errs):
    try: rej = pg.evaluate('() => window.__rej')
    except Exception: rej = ['rej-eval-failed']
    return len(errs) == 0 and len(rej) == 0

READY = "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return d.screen === 'jackpot' && d.scene3d && d.scene3d.ready; }"

PANE_JS = """() => {
  const s = window.__JP_SCENE__; const hr = s.host.getBoundingClientRect();
  const V3 = s.camera.position.constructor; const v = new V3();
  const out = [];
  for (let i = 0; i < 3; i++) {
    const cx = -0.112 + (i - 1) * 0.192, cy = 1.2 + 0.288;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const dx of [-0.070, 0.070]) for (const dy of [-0.072, 0.072]) {
      v.set(cx + dx, cy + dy, 0.535).project(s.camera);
      const px = (v.x * 0.5 + 0.5) * s._w + hr.left, py = (1 - (v.y * 0.5 + 0.5)) * s._h + hr.top;
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    out.push([Math.round(x0) + 2, Math.round(y0) + 2, Math.round(x1) - 2, Math.round(y1) - 2]);
  }
  return out;
}"""

def pane_stats(path, rois):
    im = Image.open(path).convert('L'); a = np.asarray(im, dtype=np.float32)
    out = []
    for (x0, y0, x1, y1) in rois:
        c = a[max(0, y0):max(1, y1), max(0, x0):max(1, x1)]
        out.append({'mean': round(float(c.mean()), 1), 'std': round(float(c.std()), 1), 'max': float(c.max()), 'px': [x0, y0, x1, y1], 'n': int(c.size)})
    return out

def visible(st):
    # a blank/black reel has almost no light and no contrast; a stopped symbol plaque/emblem has both.
    # (a flat pure-white frame is a software-GL compositor flake, not a symbol)
    if st['mean'] >= 235.0 and st['std'] < 8.0: return False
    return st['mean'] >= 22.0 and st['std'] >= 12.0 and st['max'] >= 90.0

def region_ok(a, m):
    sub = a[max(0, int(m['t'])):int(m['b']), max(0, int(m['l'])):int(m['r'])]
    mean, std = round(float(sub.mean()), 1), round(float(sub.std()), 1)
    return (25.0 <= mean <= 205.0 and std >= 18.0), mean, std


def shot_reels(pg, path, rois, tries=4):
    """Screenshot the stopped reels. Software-GL (SwiftShader) occasionally hands the screenshot a compositor
    frame without the WebGL layer (the same flake v3.5.1 H1 hit) — retake while the pane is black, but never
    accept a retake as a pass on its own: if a reel is really black every retry stays black and the check fails."""
    sts = None
    for _ in range(tries):
        full = shot(pg, path)
        sts = pane_stats(full, rois)
        if all(visible(s) for s in sts): return full, sts
        time.sleep(0.4)
    return full, sts

LAYOUT_JS = """() => {
  const s = window.__JP_SCENE__; const hr = s.host.getBoundingClientRect();
  const ext = s._screenExtent();
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return (r.width > 1 && r.height > 1) ? { l: +r.left.toFixed(1), t: +r.top.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1) } : null; };
  const stage = s.host.parentElement;
  const q = (sel) => R(stage.querySelector(sel));
  const m = ext ? { l: +(ext.xMin + hr.left).toFixed(1), t: +(ext.yMin + hr.top).toFixed(1), r: +(ext.xMax + hr.left).toFixed(1), b: +(ext.yMax + hr.top).toFixed(1) } : null;
  const inter = (a, b) => (a && b) ? Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t)) : 0;
  const els = { gbar: q('.gbar'), top: q('.jp-top'), bottom: q('.jp-bottom'), banner: q('.jp-pass-banner'), spin: q('#jpSpinBtn'), tickets: q('.jp-tickets'), note: q('.jp-note') };
  const ov = {}; for (const k in els) ov[k] = Math.round(inter(m, els[k]));
  return { host: { l: hr.left, t: hr.top, w: hr.width, h: hr.height }, machine: m, els, overlapArea: ov, cam: [s.camera.position.x, s.camera.position.y, s.camera.position.z].map(v => +v.toFixed(2)), view: s.camera.view ? { y: s.camera.view.offsetY } : null };
}"""

def spin_and_check(pg, reels, tag, collect=None):
    """force reels → spin → wait idle → verify landing angle & pane pixels; returns (ok, detail, shotpath)"""
    pg.evaluate("(r) => { window.__bluff.getView().qaForceReels(r); }", reels)
    pg.evaluate("() => { window.__bluff.getView().qaSpin(); }")
    ok_idle = pywait(pg, "() => window.__bluff.getView().debug().busy === false", 16, 0.08)
    if not ok_idle:
        return False, {'err': 'timeout busy'}, None
    time.sleep(0.55)  # settle bounce finishes (≤ 0.5 s) + a rendered frame
    info = pg.evaluate("""() => { const d = window.__bluff.getView().debug(); const s = window.__JP_SCENE__;
      const ang = (k) => (2 * Math.PI * (k + 0.5)) / 6; const ids = ['seven','diamond','skull','bar','shell','chip'];
      const rot = s.reels.map(r => ((r.group.rotation.x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
      const want = d.lastSpin ? d.lastSpin.reels.map(id => ang(Math.max(0, ids.indexOf(id)))) : null;
      const dAng = want ? rot.map((a, i) => +Math.min(Math.abs(a - want[i]), Math.PI * 2 - Math.abs(a - want[i])).toFixed(4)) : null;
      return { last: d.lastSpin ? d.lastSpin.reels : null, tier: d.lastTierId, busy: d.busy, dAng, spinning: d.scene3d.spinning }; }""")
    rois = pg.evaluate(PANE_JS)
    pth, sts = shot_reels(pg, f'{tag}.png', rois)
    vis = [visible(s) for s in sts]
    good = bool(ok_idle) and info['last'] == reels and all(x is not None and x <= 0.03 for x in (info['dAng'] or [9])) and all(vis) and not info['spinning']
    if collect is not None: collect.append({'reels': reels, 'info': info, 'stats': sts, 'vis': vis, 'shot': pth, 'rois': rois})
    return good, {'last': info['last'], 'dAng': info['dAng'], 'stats': [{k: s[k] for k in ('mean', 'std', 'max')} for s in sts], 'vis': vis}, pth

HIDE_RESULT = "(() => { const st = document.createElement('style'); st.id = '__qaHideRes'; st.textContent = '#jpResult{display:none!important}'; document.head.appendChild(st); })()"
SHOW_RESULT = "(() => { const e = document.getElementById('__qaHideRes'); if (e) e.remove(); })()"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

    # ======================================================== B + C + D) iPhone 390×844
    ctx, pg, errs = newpage(b, 390, 844, seed_js(), True, 'PHONE')
    pg.goto(BASE + '?net=local#/jackpot', wait_until='domcontentloaded')
    okP = pywait(pg, READY, 70, 0.15)
    time.sleep(1.0)
    ck('B1 iPhone 390×844: #/jackpot 3D scene ready · no errors', bool(okP) and noerrs(pg, errs), errs[:2])

    # ---- B) reel strip texture cells
    cells = pg.evaluate("""() => { const s = window.__JP_SCENE__; const cv = s.reelTex.image; const g = cv.getContext('2d'); const cell = cv.height; const out = [];
      for (let i = 0; i < 6; i++) { const d = g.getImageData(i * cell, 0, cell, cell).data; let n = 0, sum = 0, sum2 = 0, amin = 255, mx = 0;
        for (let k = 0; k < d.length; k += 4) { const l = 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]; n++; sum += l; sum2 += l * l; if (d[k + 3] < amin) amin = d[k + 3]; if (l > mx) mx = l; }
        const mean = sum / n; out.push({ i, w: cv.width, h: cv.height, alphaMin: amin, mean: +mean.toFixed(1), std: +Math.sqrt(Math.max(0, sum2 / n - mean * mean)).toFixed(1), max: +mx.toFixed(1) }); }
      return out; }""")
    ck('B2 reel strip texture 3072×512: all 6 cells fully drawn (alpha 255 · mean ≥ 20 · std ≥ 15 · max ≥ 120) — no transparent/black cell',
       len(cells) == 6 and all(c['w'] == 3072 and c['h'] == 512 and c['alphaMin'] == 255 and c['mean'] >= 20 and c['std'] >= 15 and c['max'] >= 120 for c in cells), cells)

    # ---- C) 6 symbols × 3 reels (forced stops)
    pg.evaluate(HIDE_RESULT)
    cols = []
    all_ok = True; detail = []
    for k in range(6):
        reels = [SYMS[k], SYMS[(k + 1) % 6], SYMS[(k + 2) % 6]]
        good, d, pth = spin_and_check(pg, reels, f'_qa_c_k{k}', cols)
        detail.append({'k': k, 'reels': reels, 'dAng': d.get('dAng'), 'vis': d.get('vis'), 'stats': d.get('stats')})
        if not good: all_ok = False
    ck('C1 iPhone 390×844: 6 forced spins cover all 6 symbols on all 3 reels — exact landing angle (|Δ| ≤ 0.03 rad) and every pane shows a visible symbol (0 black/empty reels)',
       all_ok and len(cols) == 6, [x for x in detail if not (x['vis'] and all(x['vis']))] or detail[-1])
    # the user's exact screenshot case: left reel on a non-diamond symbol with two diamonds (pair) → must show a symbol, not black
    goodU, dU, pU = spin_and_check(pg, ['bar', 'diamond', 'diamond'], '_qa_c_user_bar', cols)
    goodU2, dU2, pU2 = spin_and_check(pg, ['shell', 'diamond', 'diamond'], '_qa_c_user_shell', cols)
    ck('C2 IMG_8840 case reproduced: [BAR · 다이아 · 다이아] and [탄피 · 다이아 · 다이아] → left reel shows its symbol (not black) · 3 panes visible',
       goodU and goodU2, {'bar': dU, 'shell': dU2})

    # ---- contact sheet helper: 3 reels × 6 symbols (built later from the sharp iPad captures)
    def make_sheet(collect, sheet_path, scale=2):
        cellw, cellh = 120, 150
        sheet = Image.new('RGB', (cellw * 6 * scale + 140, cellh * 3 * scale + 46), (10, 8, 15)); dr = ImageDraw.Draw(sheet)
        # collect[k] is spin k with reels [S[k], S[k+1], S[k+2]] → symbol (reel r, S[k]) appears in spin (k - r) mod 6 at reel r
        for r in range(3):
            dr.text((10, 46 + r * cellh * scale + cellh * scale // 2), f'REEL {r + 1}', fill=(255, 220, 120))
            for c in range(6):
                spin = collect[(c - r) % 6]
                im = Image.open(spin['shot']).convert('RGB'); roi = spin['rois'][r]
                crop = im.crop((roi[0] - 4, roi[1] - 4, roi[2] + 4, roi[3] + 4)).resize((cellw * scale - 16, cellh * scale - 26), Image.LANCZOS)
                x = 130 + c * cellw * scale + 8; y = 36 + r * cellh * scale + 10
                sheet.paste(crop, (x, y))
                dr.rectangle([x - 2, y - 2, x + crop.width + 2, y + crop.height + 2], outline=(90, 70, 30))
        for c in range(6):
            dr.text((130 + c * cellw * scale + cellw * scale // 2 - 34, 12), f'{SYMS[c]} ({KOR[SYMS[c]]})', fill=(255, 230, 160))
        sheet.save(sheet_path)

    # ---- D) 20 consecutive spins with rapid clicks / re-entry while busy
    rapid = [['bar', 'shell', 'chip'], ['shell', 'bar', 'chip'], ['chip', 'shell', 'bar'], ['skull', 'bar', 'shell'], ['diamond', 'chip', 'bar'], ['shell', 'skull', 'chip'],
             ['bar', 'bar', 'bar'], ['shell', 'shell', 'shell'], ['chip', 'chip', 'chip'], ['seven', 'diamond', 'skull'], ['bar', 'diamond', 'shell'], ['chip', 'bar', 'shell'],
             ['skull', 'shell', 'bar'], ['bar', 'chip', 'shell'], ['shell', 'bar', 'chip'], ['chip', 'skull', 'bar'], ['bar', 'shell', 'shell'], ['chip', 'chip', 'shell'],
             ['shell', 'bar', 'shell'], ['bar', 'shell', 'chip']]
    fails = []; nvis = 0; cams = []
    for j, reels in enumerate(rapid):
        pg.evaluate("(r) => { window.__bluff.getView().qaForceReels(r); }", reels)
        # rapid triple click on the real SPIN button + immediate re-entry (2nd/3rd clicks and qaSpin must be swallowed by the busy guard)
        pg.evaluate("() => { const btn = document.querySelector('#jpSpinBtn'); btn.click(); btn.click(); btn.click(); window.__bluff.getView().qaSpin(); }")
        ok_idle = pywait(pg, "() => window.__bluff.getView().debug().busy === false", 16, 0.08)
        if not ok_idle: fails.append({'j': j, 'err': 'busy-timeout'}); continue
        time.sleep(0.25)
        info = pg.evaluate("""() => { const d = window.__bluff.getView().debug(); const s = window.__JP_SCENE__; const ang = (k) => (2 * Math.PI * (k + 0.5)) / 6; const ids = ['seven','diamond','skull','bar','shell','chip'];
          const rot = s.reels.map(r => ((r.group.rotation.x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
          const last = d.lastSpin ? d.lastSpin.reels : null; const want = last ? last.map(id => ang(Math.max(0, ids.indexOf(id)))) : null;
          return { last, dAng: want ? rot.map((a, i) => +Math.min(Math.abs(a - want[i]), Math.PI * 2 - Math.abs(a - want[i])).toFixed(4)) : null, spinning: d.scene3d.spinning, camDist: +s.camDist.toFixed(3), view: s.camera.view ? s.camera.view.offsetY : null, band: s._bandFloor ? +s._bandFloor.b.toFixed(1) : null }; }""")
        rois = pg.evaluate(PANE_JS)
        pth, sts = shot_reels(pg, f'_qa_d_{j}.png', rois); vis = [visible(s) for s in sts]
        cams.append((info['camDist'], info['view'], info['band']))
        if all(vis) and info['last'] == reels and all(a <= 0.03 for a in info['dAng']) and not info['spinning']: nvis += 1
        else:
            dg = pg.evaluate("""() => { const s = window.__JP_SCENE__; const gl = s.renderer.getContext(); s.renderer.render(s.scene, s.camera);
              const W = s.renderer.domElement.width, H = s.renderer.domElement.height; const b = new Uint8Array(4); gl.readPixels(W >> 1, H >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
              const cs = (sel) => { const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e); return [c.opacity, c.display, String(e.className).slice(0, 40), c.animationName]; };
              return { px: Array.from(b), glErr: gl.getError(), lost: gl.isContextLost(), frames: s.renderer.info.render.frame, view: s.camera.view ? s.camera.view.offsetY : null, camDist: +s.camDist.toFixed(2), winFlash: +s.winFlash.toFixed(2), winPoint: s.winPoint ? +s.winPoint.intensity.toFixed(2) : null, flash: cs('#jpFlash'), result: cs('#jpResult'), canvas: cs('.jp-canvas') }; }""")
            time.sleep(1.0)
            rp = shot(pg, f'_qa_d_{j}_retry.png')
            sts2 = pane_stats(rp if rp.startswith('/') else f'{OUT}/{rp}', rois)
            print('   D1-FAIL-DIAG j=%d' % j, json.dumps(dg), 'retryVis', [visible(s) for s in sts2], flush=True)
            fails.append({'j': j, 'reels': reels, 'info': info, 'vis': vis, 'stats': [{k: s[k] for k in ('mean', 'std', 'max')} for s in sts], 'diag': dg, 'retryVis': [visible(s) for s in sts2]})
    ck(f'D1 iPhone 390×844: 20 consecutive spins (rapid triple-click + re-entry) — {nvis}/20 landed on target with all 3 reels showing a visible symbol (0 black/empty, 0 half-landed)',
       nvis == 20 and len(fails) == 0, fails[:3])
    pump = [i for i in range(1, len(cams)) if cams[i][0] < cams[i - 1][0] - 1e-3 or cams[i][2] > cams[i - 1][2] + 0.05]
    ck('D2 camera does not pump between spins: as ticket pills come and go the fitted band floor only shrinks (distance never zooms back in) — zoom steps only when more tickets take room',
       len(pump) == 0 and len(cams) == 20, {'cams': cams, 'pump': pump})

    # ---- E) phone 390×844 layout (banner shown · machine fully inside band)
    pg.evaluate(SHOW_RESULT)
    res_hidden = pywait(pg, "() => { const r = document.querySelector('#jpResult'); return !r || !r.classList.contains('show'); }", 9, 0.2)
    lay = pg.evaluate(LAYOUT_JS)
    mrect = lay['machine']; els = lay['els']
    inside_band = mrect and els['top'] and els['bottom'] and mrect['t'] >= els['top']['b'] - 1 and mrect['b'] <= els['bottom']['t'] + 1
    oz = lay['overlapArea']
    ck('E1 iPhone 390×844: whole 3D machine (Play Nickels sign → both coin cups) sits between the title pills and the bottom panel — 0px² overlap with banner · tags · SPIN · bottom panel',
       bool(inside_band) and all(v == 0 for v in oz.values()) and els['banner'] is not None and mrect['t'] >= lay['host']['t'] and mrect['b'] <= lay['host']['t'] + lay['host']['h'],
       {'machine': mrect, 'top': els['top'], 'bottom': els['bottom'], 'banner': els['banner'], 'overlap': oz, 'cam': lay['cam'], 'view': lay['view']})
    def shot_clean(path, m, tries=6):
        mean, std = 0, 0; okf = False
        for t in range(tries):
            full = shot(pg, path)
            a = np.asarray(Image.open(full).convert('L'), dtype=np.float32)
            okf, mean, std = region_ok(a, m)
            if okf: break
            if t >= 1: pg.evaluate("() => window.dispatchEvent(new Event('resize'))")  # nudge a recomposite after a software-GL blank capture
            time.sleep(0.5)
        return mean, std, okf
    ck('E3 iPhone 390×844: no page/console errors · no unhandled rejections after 28 spins', noerrs(pg, errs), (errs + pg.evaluate('() => window.__rej'))[:2])
    pg.close(); ctx.close()

    # ======================================================== E2) final phone screenshot on a fresh page (same ticket row as IMG_8840)
    ctx, pg, errs = newpage(b, 390, 844, seed_js(chips=999999, minigame=1, spin=1, discount=1, skin=1), True, 'PHONE-SHOT')
    pg.goto(BASE + '?net=local#/jackpot', wait_until='domcontentloaded')
    okPS = pywait(pg, READY, 70, 0.15)
    time.sleep(1.0)
    pg.evaluate(HIDE_RESULT)
    gPS, dPS, _ = spin_and_check(pg, ['bar', 'shell', 'chip'], '_qa_shot_spin', None)
    pg.evaluate(SHOW_RESULT)
    hidPS = pywait(pg, "() => { const r = document.querySelector('#jpResult'); return !r || !r.classList.contains('show'); }", 9, 0.2)
    layPS = pg.evaluate(LAYOUT_JS)
    mPS = layPS['machine']; ePS = layPS['els']
    inPS = mPS and ePS['top'] and ePS['bottom'] and mPS['t'] >= ePS['top']['b'] - 1 and mPS['b'] <= ePS['bottom']['t'] + 1 and all(v == 0 for v in layPS['overlapArea'].values())
    mm, ms, okmm = shot_clean('v352_jackpot_phone_390x844.png', mPS)
    ck('E2 v352_jackpot_phone_390x844.png (fresh 390×844 page · 미니게임 무료 패스 banner + ticket pills): machine fully inside the band (0px² overlap) · result closed · machine rendered on the final frame (25 ≤ mean ≤ 205 · std ≥ 18)',
       bool(okPS) and bool(gPS) and bool(hidPS) and bool(inPS) and os.path.getsize(f'{OUT}/v352_jackpot_phone_390x844.png') > 50000 and okmm and noerrs(pg, errs),
       {'mean': mm, 'std': ms, 'ok': okmm, 'inBand': inPS, 'ov': layPS['overlapArea'], 'spin': dPS.get('vis'), 'errs': (errs + pg.evaluate('() => window.__rej'))[:2]})
    pg.close(); ctx.close()

    # ======================================================== E4) phone 360×780 layout + 2 spins
    ctx, pg, errs = newpage(b, 360, 780, seed_js(), True, 'P360')
    pg.goto(BASE + '?net=local#/jackpot', wait_until='domcontentloaded')
    okS = pywait(pg, READY, 70, 0.15)
    time.sleep(1.0)
    pg.evaluate(HIDE_RESULT)
    g1, d1, _ = spin_and_check(pg, ['chip', 'bar', 'shell'], '_qa_s1', None)
    g2, d2, _ = spin_and_check(pg, ['bar', 'diamond', 'diamond'], '_qa_s2', None)
    layS = pg.evaluate(LAYOUT_JS)
    mS = layS['machine']; eS = layS['els']
    inS = mS and eS['top'] and eS['bottom'] and mS['t'] >= eS['top']['b'] - 1 and mS['b'] <= eS['bottom']['t'] + 1 and all(v == 0 for v in layS['overlapArea'].values())
    ck('E4 iPhone 360×780: machine fully visible above the 미니게임 무료 패스 banner (0px² overlap) · forced [칩·BAR·탄피] + [BAR·다이아·다이아] spins show all reels',
       bool(okS) and inS and g1 and g2, {'machine': mS, 'top': eS['top'], 'bottom': eS['bottom'], 'banner': eS['banner'], 'ov': layS['overlapArea'], 'd1': d1, 'd2': d2})
    pg.evaluate(SHOW_RESULT); time.sleep(0.3)
    pywait(pg, "() => { const r = document.querySelector('#jpResult'); return !r || !r.classList.contains('show'); }", 9, 0.2)
    layS2 = pg.evaluate(LAYOUT_JS)
    for _ in range(8):
        fullS = shot(pg, 'v352_jackpot_phone_360x780.png')
        a = np.asarray(Image.open(fullS).convert('L'), dtype=np.float32)
        okS2, _, _ = region_ok(a, layS2['machine'])
        if okS2: break
        pg.evaluate("() => window.dispatchEvent(new Event('resize'))")
        time.sleep(0.5)
    ck('E5 iPhone 360×780: no errors', noerrs(pg, errs), (errs + pg.evaluate('() => window.__rej'))[:2])
    pg.close(); ctx.close()

    # ======================================================== F) iPad 1024×768 regression
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(), False, 'IPAD')
    pg.goto(BASE + '?net=local#/jackpot', wait_until='domcontentloaded')
    okI = pywait(pg, READY, 70, 0.15)
    time.sleep(1.0)
    pg.evaluate(HIDE_RESULT)
    icols = []; iok = True; idet = []
    for k in range(6):
        reels = [SYMS[k], SYMS[(k + 1) % 6], SYMS[(k + 2) % 6]]
        good, d, pth = spin_and_check(pg, reels, f'_qa_i_k{k}', icols)
        idet.append({'k': k, 'vis': d.get('vis'), 'dAng': d.get('dAng'), 'stats': d.get('stats')})
        if not good: iok = False
    ck('F1 iPad 1024×768: 6 forced spins cover all 6 symbols on all 3 reels — every pane shows a visible symbol (0 black reels) · exact landing angle',
       bool(okI) and iok and len(icols) == 6, [x for x in idet if not all(x['vis'] or [])] or idet[-1])
    pg.evaluate(SHOW_RESULT); time.sleep(0.4)
    pywait(pg, "() => { const r = document.querySelector('#jpResult'); return !r || !r.classList.contains('show'); }", 9, 0.2)
    layI = pg.evaluate(LAYOUT_JS)
    mI = layI['machine']; eI = layI['els']
    inI = mI and eI['top'] and eI['bottom'] and mI['t'] >= eI['top']['b'] - 1 and mI['b'] <= eI['bottom']['t'] + 1 and all(v == 0 for v in layI['overlapArea'].values())
    ck('F2 iPad 1024×768 regression: machine inside the band (below title pills · above bottom panel/buttons) · 0px² overlap · side held-bonus card untouched',
       bool(inI), {'machine': mI, 'top': eI['top'], 'bottom': eI['bottom'], 'ov': layI['overlapArea'], 'cam': layI['cam']})
    mmI = 0; okI2 = False
    for tI in range(8):
        fullI = shot(pg, 'v352_jackpot_ipad_1024x768.png')
        a = np.asarray(Image.open(fullI).convert('L'), dtype=np.float32)
        okI2, mmI, _ = region_ok(a, mI)
        if okI2: break
        if tI >= 1: pg.evaluate("() => window.dispatchEvent(new Event('resize'))")
        time.sleep(0.5)
    ck('F3 v352_jackpot_ipad_1024x768.png saved (machine rendered on frame · 25 ≤ mean ≤ 205 · std ≥ 18)', os.path.getsize(f'{OUT}/v352_jackpot_ipad_1024x768.png') > 50000 and okI2, {'mean': mmI})
    make_sheet(icols[:6], f'{OUT}/v352_jackpot_all_symbols_check.png')
    ck('F4 symbol check sheet built — 6 symbols × 3 reels (all 18 cells) cropped from the live iPad 1024×768 captures', os.path.getsize(f'{OUT}/v352_jackpot_all_symbols_check.png') > 60000)
    ck('F5 iPad 1024×768: no errors', noerrs(pg, errs), (errs + pg.evaluate('() => window.__rej'))[:2])
    pg.close(); ctx.close()

    b.close()

# ============================================================ G) screenshot sanity (bright machine + reels present on the final shots)
def img_mean(path):
    a = np.asarray(Image.open(path).convert('L'), dtype=np.float32); return round(float(a.mean()), 1)
ph = img_mean(f'{OUT}/v352_jackpot_phone_390x844.png'); ip = img_mean(f'{OUT}/v352_jackpot_ipad_1024x768.png')
ck('G1 final screenshots are not black frames (phone / iPad mean luminance ≥ 10)', ph >= 10 and ip >= 10, {'phone': ph, 'ipad': ip})

print(f"\n==== v3.5.2 QA: {R['pass']} PASS / {R['fail']} FAIL ====", flush=True)
json.dump(R, open(f'{ROOT}/tests/results/v352_qa.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
sys.exit(1 if R['fail'] else 0)
