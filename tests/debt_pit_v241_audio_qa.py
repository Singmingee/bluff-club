# DEBT PIT v2.4.1 — 잭팟기계 SFX 실제 재생 검증 (Web Audio 경로 · peak dBFS · HTMLAudio 폴백 0)
import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9605'))
RES = f'{ROOT}/tests/results/debt_pit_v241_audio.json'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']

TAP = r'''
(() => {
  const W = window;
  W.__tap = { ok: false };
  W.__audTapSetup = async () => {
    const m = await import('./js/audio.js?v=2.4.1');
    const bg = m.bgm, au = m.audio;
    W.__au = au; W.__bg = bg;
    const ctx = bg._ensureCtx();
    if (!ctx) return { err: 'no ctx' };
    if (ctx.state !== 'running') { try { await ctx.resume(); } catch (_) {} }
    if (!W.__tap.an) { W.__tap.an = ctx.createAnalyser(); W.__tap.an.fftSize = 2048; bg.master.connect(W.__tap.an); }
    W.__tap.ok = true;
    return { state: ctx.state, an: !!W.__tap.an };
  };
  W.__audMeasure = (ms) => new Promise((resolve) => {
    const an = W.__tap.an; if (!an) return resolve({ err: 'no an' });
    const buf = new Float32Array(2048); let peak = 0, n = 0; const t0 = performance.now();
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > peak) peak = v; }
      n++;
      if (performance.now() - t0 < ms) setTimeout(tick, 16);
      else resolve({ peak: +peak.toFixed(4), peakDb: peak > 0 ? +(20 * Math.log10(peak)).toFixed(1) : -999, polls: n });
    };
    tick();
  });
})();
'''

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass

socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/debt-pit/'

KEYS = [('leverPull', 0.90), ('leverClack', 0.92), ('leverClack2', 0.80), ('mech', 0.66), ('reelTick', 0.60), ('reelStop', 0.80), ('stopHeavy', 0.90), ('fanfare', 0.95), ('bell2', 0.84), ('impact', 0.80)]

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}); pg = ctx.new_page(); pg.set_default_timeout(60000)
    pg.add_init_script(TAP)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(URL, wait_until='domcontentloaded')
    t = time.time()
    while time.time() - t < 90:
        if pg.evaluate("()=>{const d=window.__DP__; return !!(d && d.roomReady() && d.room());}"): break
        time.sleep(0.3)
    pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll(); }")
    time.sleep(0.4)
    pg.evaluate("()=>window.__DP__.unlockAudio()")          # 첫 제스처 모사 → _ensureCtx + _preloadAll
    time.sleep(0.2)
    tap = pg.evaluate("()=>window.__audTapSetup()")
    # 프리로드 대기 (SFX 버퍼 디코드 완료)
    t = time.time(); ready = 0
    while time.time() - t < 20:
        st = pg.evaluate("()=>window.__DP__.audioDebug ? window.__DP__.audioDebug() : null")
        st2 = pg.evaluate("()=>window.__audState ? window.__audState() : (window.__dpDebug && window.__dpDebug.audioState ? window.__dpDebug.audioState() : null)")
        if st2:
            ready = st2.get('sfxReady', 0)
            if ready >= 55: break
        time.sleep(0.3)
    st_after_preload = pg.evaluate("()=>window.__dpDebug.audioState()")
    rows = []
    for key, vol in KEYS:
        pg.evaluate("([k,v])=>window.__au.play(k, { vol: v })", [key, vol])
        m = pg.evaluate("()=>window.__audMeasure(420)")
        st = pg.evaluate("()=>window.__dpDebug.audioState()")
        rows.append({'key': key, 'peakDb': m.get('peakDb'), 'polls': m.get('polls'), 'htmlPlays': st.get('sfxHtmlPlays'), 'active': st.get('activeSfx')})
        time.sleep(0.15)
    # 실제 스핀 흐름: 레버→릴→정지 소리가 Web Audio 로 나는지
    pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.35); d.startRound('most'); }"); time.sleep(0.25)
    pg.evaluate("()=>{ window.__m2 = window.__audMeasure(2600); window.__DP__.doSpin(); }")
    spin = pg.evaluate("()=>window.__m2")
    st_end = pg.evaluate("()=>{ const d=window.__DP__; return { audio: window.__dpDebug.audioState(), bgm: d.bgmState() }; }")
    pg.evaluate("()=>window.__DP__.goHome()"); time.sleep(4.2)
    st_home = pg.evaluate("()=>window.__dpDebug.audioState()")
    b.close()

html0 = st_after_preload.get('sfxHtmlPlays', 0)
ok = (st_after_preload.get('wa') is True and st_after_preload.get('sfxReady', 0) >= 55 and st_after_preload.get('sfxFailed', 0) == 0
      and all(r['peakDb'] > -30 for r in rows) and spin.get('peakDb', -999) > -30
      and all(r['htmlPlays'] == html0 for r in rows) and st_end['audio'].get('sfxHtmlPlays') == html0
      and st_home.get('activeSfx') == 0 and len(errs) == 0)
out = {'ok': bool(ok), 'tap': tap, 'preload': st_after_preload, 'keys': rows, 'spin': spin, 'spin_audio': st_end, 'home_audio': {k: st_home.get(k) for k in ('activeSfx', 'sfxPlays', 'sfxHtmlPlays', 'wa', 'waState')}, 'errs': errs}
os.makedirs(os.path.dirname(RES), exist_ok=True)
json.dump(out, open(RES, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('TAP', json.dumps(tap)); print('PRELOAD', json.dumps(st_after_preload))
for r in rows: print(f"{r['key']:12s} peak={r['peakDb']:7.1f} dBFS  htmlPlays={r['htmlPlays']} active={r['active']}")
print('SPIN', json.dumps(spin), '| audio', json.dumps({k: st_end['audio'].get(k) for k in ('sfxPlays', 'sfxHtmlPlays', 'activeSfx', 'wa')}))
print('HOME activeSfx after stop:', st_home.get('activeSfx'), 'errs', errs[:2])
print('AUDIO QA:', 'PASS' if ok else 'FAIL')
sys.exit(0 if ok else 1)
