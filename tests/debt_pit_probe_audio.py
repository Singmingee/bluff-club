import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9598
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL=f'http://127.0.0.1:{PORT}/debt-pit/'

INIT = r'''
(() => {
  const W = window;
  W.__aud = { els: [], plays: [], taps: {}, fails: [] };
  const _A = W.Audio;
  function A(src) { const el = new _A(src); el.__src = src; W.__aud.els.push(el); return el; }
  A.prototype = _A.prototype;
  W.Audio = A;
  const _play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const rec = { src: (this.src || '').split('/').pop(), vol: this.volume, rate: this.playbackRate, t: Math.round(performance.now()), rs: this.readyState, err: this.error ? this.error.code : 0 };
    W.__aud.plays.push(rec);
    const p = _play.apply(this, arguments);
    if (p && p.then) p.then(() => { rec.ok = true; }).catch((e) => { rec.ok = false; rec.errTxt = String(e && e.name || e); W.__aud.fails.push((this.src || '').split('/').pop() + ':' + rec.errTxt); });
    return p;
  };
  W.__audTap = async () => {
    const A = W.__aud;
    if (!A.ctx) {
      const AC = W.AudioContext || W.webkitAudioContext;
      A.ctx = new AC();
      A.analysers = new Map();
    }
    for (const el of A.els) {
      if (A.analysers.has(el)) continue;
      try {
        const src = A.ctx.createMediaElementSource(el);
        const an = A.ctx.createAnalyser(); an.fftSize = 2048;
        src.connect(an); an.connect(A.ctx.destination);
        A.analysers.set(el, an);
      } catch (e) { A.fails.push('tap:' + String(e && e.message || e)); }
    }
    if (A.ctx.state !== 'running') { try { await A.ctx.resume(); } catch (_) {} }
    return { n: A.els.length, ctx: A.ctx.state };
  };
  W.__audMeasure = (ms) => new Promise((resolve) => {
    const A = W.__aud; const buf = new Float32Array(2048);
    let peak = 0, rmsSum = 0, n = 0; const t0 = performance.now();
    const tick = () => {
      for (const [el, an] of A.analysers) {
        if (el.paused) continue;
        an.getFloatTimeDomainData(buf);
        for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > peak) peak = v; }
        rmsSum += 1; n++;
      }
      if (performance.now() - t0 < ms) setTimeout(tick, 20);
      else resolve({ peak: +peak.toFixed(4), peakDb: peak > 0 ? +(20 * Math.log10(peak)).toFixed(1) : -999, samples: n, ctx: A.ctx ? A.ctx.state : 'none' });
    };
    tick();
  });
})();
'''

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768}); pg=ctx.new_page(); pg.set_default_timeout(60000)
    bad=[]; pg.on('response', lambda r: bad.append((r.status, r.url.split('/')[-1])) if r.status >= 400 else None)
    pg.add_init_script(INIT)
    pg.goto(URL, wait_until='domcontentloaded'); t=time.time()
    while time.time()-t<120 and not pg.evaluate("()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}"):
        time.sleep(0.2)
    pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(1); d.renderAll(); d.updateRoomDisplays(); }")
    time.sleep(0.3)
    # unlock like a real first gesture
    pg.evaluate("()=>window.__DP__.unlockAudio()")
    time.sleep(0.3)
    print('tap:', pg.evaluate("()=>window.__audTap()"))
    # 1) direct plays
    for key, opts in [('leverPull',{'vol':0.9}), ('leverClack',{'vol':0.92}), ('mech',{'vol':0.66}), ('reelTick',{'vol':0.6}), ('reelStop',{'vol':0.8}), ('stopHeavy',{'vol':0.9}), ('bell2',{'vol':0.84}), ('fanfare',{'vol':0.95}), ('jackpot',{'vol':0.9}), ('impact',{'vol':0.8})]:
        pg.evaluate("(k)=>{ return import('./js/audio.js?v=2.4.0').then(m=>{ window.__lastPlay = m.audio.play(k, {vol: 0.9}); }); }", key)
        res = pg.evaluate("(ms)=>window.__audMeasure(ms)", 500)
        st = pg.evaluate("()=>{ const a=window.__aud.plays[window.__aud.plays.length-1]; const el=window.__aud.els.find(e=>(e.src||'').endsWith('/'+(a?a.src:''))); return { a, el: el ? { rs: el.readyState, dur: +el.duration?.toFixed(2), paused: el.paused, ct: +el.currentTime.toFixed(2), vol: el.volume, err: el.error?el.error.code:0, muted: el.muted, vol0: el.defaultMuted } : null }; }")
        print(f'{key:10s} peak={res["peakDb"]:6.1f}dB samples={res["samples"]:3d} | {json.dumps(st, ensure_ascii=False)[:220]}')
    # 2) real spin flow at speed 0.3 s
    pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.35); const r=d.state(); r.coins=5000; d.startRound('most'); }")
    time.sleep(0.2)
    pg.evaluate("()=>{ const d=window.__DP__; window.__measP = window.__audMeasure(2600); d.doSpin(); }")
    res = pg.evaluate("()=>window.__measP")
    print('REAL SPIN (speed .35):', res)
    stats = pg.evaluate("()=>{ const A=window.__aud; const bySrc={}; for (const p of A.plays) { const s=p.src; bySrc[s]=bySrc[s]||{n:0,ok:0,fail:0}; bySrc[s].n++; if(p.ok) bySrc[s].ok++; if(p.ok===false) bySrc[s].fail++; } return { totalPlays: A.plays.length, bySrc, fails: A.fails.slice(0,10), els: A.els.length }; }")
    print('plays:', json.dumps(stats, ensure_ascii=False)[:1500])
    print('bad responses:', bad[:10])
    print('bgm state:', json.dumps(pg.evaluate("()=>window.__DP__.bgmState()"), ensure_ascii=False)[:500])
    b.close()
