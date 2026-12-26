# DEBT PIT v2.4.1 — 누적 랙·누수 스트레스 프로파일러 (before/after 동일 시나리오)
#   usage: python3 tests/debt_pit_v241_stress.py <tag> [views]
#     → tests/results/debt_pit_v241_stress_<tag>.json
#   시나리오(뷰포트마다 동일):
#     S0_init → 모달 5회 열기/닫기 → S1_modals → 스핀 1~10 → S2_spin10
#     → 데드라인 전환 #1 → 스핀 11~20 → S3_spin20 → 데드라인 전환 #2 → 상점 리롤/구매 5회
#     → 스핀 21~30 → S4_spin30 → 데드라인 전환 #3 → S5_deadline3 → < 홈 → 이어하기 왕복 ×3 → S6_roundtrip
#     → 스핀 3회 구간 프레임 샘플
#   각 스냅샷: renderer.info.memory(geometries/textures) · render(calls/tris) · JS Heap ·
#     DOM 노드(전체/토스트/트리거/패턴칩/모달/메가/사이드) · 파티클/컨페티 · rAF pending ·
#     setInterval alive / setTimeout 누적 · WebAudio Gain/Source 생성·해제 · localStorage 크기 ·
#     정지 2초 renderer.render() 횟수/스킵 수 · rAF 간격(avg/p50/p95/max)
import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('DP_ROOT', '/workspace/bluff-club')
PORT = int(os.environ.get('PORT', '9591'))
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
TAG = sys.argv[1] if len(sys.argv) > 1 else 'run'
VIEWS = (sys.argv[2] if len(sys.argv) > 2 else 'desktop,mobile').split(',')
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog',
        '--enable-precise-memory-info', '--js-flags=--expose-gc']


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/debt-pit/'

PROF_INIT = r'''
(() => {
  const P = window.__prof = {
    raf: { sched: 0, fired: 0 },
    intervals: { created: 0, alive: 0 },
    timeouts: { created: 0 },
    audio: { gainCreated: 0, gainDisconnected: 0, srcCreated: 0, srcStopped: 0, srcEnded: 0 },
    sample: null,
  };
  const _raf = window.requestAnimationFrame.bind(window);
  const _caf = window.cancelAnimationFrame.bind(window);
  const pending = new Set();
  window.__profPendingRaf = () => pending.size;
  window.requestAnimationFrame = (cb) => {
    P.raf.sched++;
    const id = _raf((t) => { pending.delete(id); P.raf.fired++; cb(t); });
    pending.add(id);
    return id;
  };
  window.cancelAnimationFrame = (id) => { pending.delete(id); _caf(id); };
  const _st = window.setTimeout.bind(window), _si = window.setInterval.bind(window), _ci = window.clearInterval.bind(window);
  window.setTimeout = (fn, ms, ...a) => { P.timeouts.created++; return _st(fn, ms, ...a); };
  const live = new Set();
  window.setInterval = (fn, ms, ...a) => { P.intervals.created++; const id = _si(fn, ms, ...a); live.add(id); P.intervals.alive = live.size; return id; };
  window.clearInterval = (id) => { live.delete(id); P.intervals.alive = live.size; return _ci(id); };
  function patchAC() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || AC.prototype.__profPatched) return;
    AC.prototype.__profPatched = true;
    const og = AC.prototype.createGain, os = AC.prototype.createBufferSource;
    AC.prototype.createGain = function () {
      const n = og.apply(this, arguments);
      P.audio.gainCreated++;
      const od = n.disconnect.bind(n); let done = false;
      n.disconnect = function () { if (!done) { done = true; P.audio.gainDisconnected++; } return od.apply(n, arguments); };
      return n;
    };
    AC.prototype.createBufferSource = function () {
      const n = os.apply(this, arguments);
      P.audio.srcCreated++;
      try { n.addEventListener('ended', () => { P.audio.srcEnded++; }); } catch (_) {}
      const ost = n.stop.bind(n); let stopped = false;
      n.stop = function () { if (!stopped) { stopped = true; P.audio.srcStopped++; } return ost.apply(n, arguments); };
      return n;
    };
  }
  patchAC();
  window.__profStartFrames = () => {
    P.sample = { gaps: [], on: true };
    let last = 0;
    const tick = (t) => {
      if (!P.sample || !P.sample.on) return;
      if (last) P.sample.gaps.push(t - last);
      last = t;
      _raf(tick);
    };
    _raf(tick);
  };
  window.__profStopFrames = () => {
    const s = P.sample; if (!s) return null;
    s.on = false;
    const g = s.gaps.slice().sort((a, b) => a - b);
    const n = g.length;
    const avg = n ? g.reduce((a, b) => a + b, 0) / n : 0;
    const p95 = n ? g[Math.min(n - 1, Math.floor(n * 0.95))] : 0;
    return { n, avg: +avg.toFixed(2), p50: n ? +g[Math.floor(n * 0.5)].toFixed(2) : 0, p95: +p95.toFixed(2), max: n ? +g[n - 1].toFixed(2) : 0 };
  };
  window.__rej = []; window.addEventListener('unhandledrejection', (e) => { try { window.__rej.push(String(e.reason && (e.reason.stack || e.reason)).slice(0, 200)); } catch (_) { window.__rej.push('rej'); } });
  window.__ctxlost = 0; window.addEventListener('webglcontextlost', () => { window.__ctxlost++; }, true);
  window.__errs = []; window.addEventListener('error', (e) => { try { window.__errs.push(String(e.message).slice(0, 200)); } catch (_) {} });
})();
'''

SNAP_JS = r'''() => {
  const d = window.__DP__; const room = d.room(); const rp = room.dbgPerf();
  const P = window.__prof;
  const q = (s) => document.querySelectorAll(s).length;
  const mem = performance.memory ? performance.memory.usedJSHeapSize : null;
  const lsLen = (s) => { try { const v = localStorage.getItem(s); return v ? v.length : 0; } catch (_) { return -1; } };
  let lsTotal = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); lsTotal += (localStorage.getItem(k) || '').length; } } catch (_) {}
  const bg = d.bgmState();
  const ad = (window.__dpDebug && window.__dpDebug.audioState) ? window.__dpDebug.audioState() : null;
  const subEl = document.querySelector('#dpSubtitle');
  const r = d.state();
  return {
    version: d.version,
    heapMB: mem != null ? +(mem / 1048576).toFixed(2) : null,
    r: { geo: rp.geometries, tex: rp.textures, prog: rp.programs, calls: rp.draws, tris: rp.tris, canvasTex: rp.canvasTex, texUploads: rp.texUploads, perfFrames: rp.perfFrames, msAvg: rp.msAvg, renders: rp.renders, frames: rp.frames, idleSkips: rp.idleSkips },
    dom: { total: q('*'), toast: q('#dpToastRoot > *'), trig: q('#dpTriggerRoot > *'), patternList: q('#dpPatternList > *'), modalRoot: q('#dpModalRoot *'), modal: d.modalKind(), mega: q('#dpMega *'), side: q('#dpSide *'), charmCards: q('#dpPaneCharms .dp-charm'), offerCards: q('#dpPaneShop .dp-offer'), drawSlots: q('#dpPaneCharms .dp-drawer-slot'), gallery: q('#dpGalList *'), imgTags: q('img'), subClass: subEl ? subEl.className : '' },
    fx: d.fxStats(), particles: d.reels.particles.length, anim: room.whyAnimating(),
    raf: { sched: P.raf.sched, fired: P.raf.fired, pending: window.__profPendingRaf() },
    timers: { intervals: { ...P.intervals }, timeouts: { ...P.timeouts } },
    audio: { gainCreated: P.audio.gainCreated, gainDisconnected: P.audio.gainDisconnected, srcCreated: P.audio.srcCreated, srcStopped: P.audio.srcStopped, srcEnded: P.audio.srcEnded, bgmActive: bg.activeCount, bgmScenes: bg.sceneCount, bgmMode: bg.mode, audioLoops: ad ? ad.loops : null, pools: ad ? ad.pools : null },
    ls: { run: lsLen('debtPit_v1_run'), records: lsLen('debtPit_v1_records'), total: lsTotal },
    runState: r ? { dl: r.deadlineIdx, round: r.round, spinNum: r.spinNum, coins: r.coins, tickets: r.tickets, phase: r.phase, charms: r.charms.length, shop: (r.shopOffers || []).map(o => o.id + (o.sold ? '!' : '')).join(',') } : null,
    ctxlost: window.__ctxlost, rej: (window.__rej || []).length, errs: (window.__errs || []).length,
  };
}'''

READY_JS = "()=>{ const d=window.__DP__; if(!d) return false; const r=d.state(); return !d.isBusy() && d.animState()==='idle' && d.modalKind()===null && ((r.phase==='roundChoice') || (r.phase==='playing' && r.spinsLeft>0)); }"


def pywait(pg, js, timeout=12.0, every=0.04):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if pg.evaluate(js): return True
        except Exception:
            pass
        time.sleep(every)
    return False


def wait_room(pg, timeout=120):
    return pywait(pg, '() => { const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s && s.ready && s.props && s.lazy); }', timeout, 0.2)


def settle(pg, timeout=6.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if pg.evaluate("()=>{ const d=window.__DP__; if(d.isBusy()) return false; const w=d.room().whyAnimating(); return !Object.entries(w).some(([k,v])=>k!=='screen' && v); }"):
                return True
        except Exception:
            pass
        time.sleep(0.1)
    return False


def sample(pg, idle_sec=2.0):
    st = settle(pg, 6.0)
    snap = pg.evaluate(SNAP_JS)
    snap['settled'] = st
    a = pg.evaluate("()=>{ const s=window.__DP__.room().idleStats(); return [s.renders, s.skips]; }")
    pg.evaluate("()=>window.__profStartFrames()")
    time.sleep(idle_sec)
    fr = pg.evaluate("()=>window.__profStopFrames()")
    b = pg.evaluate("()=>{ const s=window.__DP__.room().idleStats(); return [s.renders, s.skips]; }")
    snap['idle2s'] = {'renders': b[0] - a[0], 'skips': b[1] - a[1], 'frames': fr}
    snap['puppet'] = st
    return snap


def do_spin(pg):
    st = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); return {ph:r.phase, left:r.spinsLeft, n:r.spinNum}; }")
    if st['ph'] == 'roundChoice':
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); if (r.coins < 2000) r.coins += 100000; if (r.phase==='roundChoice' && !d.isBusy()) d.startRound('most'); }")
        pywait(pg, "()=>window.__DP__.state().phase==='playing' && window.__DP__.state().spinsLeft>0", 5)
    pg.evaluate("()=>{ try { window.__DP__.doSpin(); } catch(e) {} }")
    ok = pywait(pg, READY_JS, 25)
    n2 = pg.evaluate("()=>window.__DP__.state().spinNum")
    return ok, (n2 - st['n'])


def act_modals_5(pg):
    order = [("help", "()=>window.__DP__.showHelpModal()"),
             ("records", "()=>window.__DP__.showRecordsModal()"),
             ("memory", "()=>window.__DP__.openMemoryCardsModal()"),
             ("credits", "()=>window.__DP__.showCreditsModal()"),
             ("exit", "()=>window.__DP__.requestExitHome()")]
    for nm, js in order:
        pg.evaluate(js); time.sleep(0.18)
        if nm == 'exit': pg.evaluate("()=>window.__DP__.exitAction('cancel')")
        else: pg.evaluate("()=>window.__DP__.closeModal()")
        time.sleep(0.08)


def act_deadline_pay(pg):
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.coins = Math.max(r.coins, r.debt * 2 + 1000); d.atmAction('pay'); }")
    pywait(pg, "()=>{ const d=window.__DP__; const r=d.state(); return !d.isBusy() && r.phase==='roundChoice' && d.modalKind()===null; }", 12)
    time.sleep(0.2)


def act_shop_5(pg):
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.coins = Math.max(r.coins, 500000); r.tickets = Math.max(r.tickets, 80); r.slots = 20; d.closeModal(); d.openSide('shop'); d.renderAll(); }")
    time.sleep(0.2)
    for i in range(5):
        pg.evaluate("()=>window.__DP__.rerollShop()")
        time.sleep(0.24)
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); const i=(r.shopOffers||[]).findIndex(o=>o && !o.sold); if(i>=0) d.buyOffer(i); }")
        time.sleep(0.24)
    pg.evaluate("()=>window.__DP__.closeSide()")
    time.sleep(0.12)


def act_home_roundtrip(pg, n=3):
    for _ in range(n):
        pg.evaluate("()=>window.__DP__.requestExitHome()")
        time.sleep(0.16)
        pg.evaluate("()=>{ const b=document.querySelector('[data-exit=\"save\"]'); if (b) b.click(); else window.__DP__.goHome(); }")
        time.sleep(0.3)
        pg.evaluate("()=>{ const b=document.querySelector('#dpHomeContinue'); if (b && !b.disabled) b.click(); else window.__DP__.homeContinue(); }")
        time.sleep(0.5)


def run_view(b, w, h, mobile, label, dsf):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dsf, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(60000)
    logs = []
    pg.on('console', lambda m: logs.append(m.text[:160]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'favicon'))) else None)
    pg.on('pageerror', lambda e: logs.append('PAGEERR ' + str(e)[:200]))
    pg.add_init_script(PROF_INIT)
    pg.goto(URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.5)
    dpr = '1.5' if mobile else '1'
    pg.evaluate('''() => { const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll();
        const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(''' + dpr + '''); d.state().coins=100000; d.renderAll(); d.updateRoomDisplays(); }''')
    time.sleep(0.4)
    out = {'label': label, 'vp': [w, h], 'mobile': mobile, 'model': pg.evaluate("()=>{ const p=window.__DP__.room().dbgPerf(); return {q:p.q, dpr:p.dpr}; }"), 'snaps': {}, 'spin_ok': 0, 'spin_miss': 0}
    out['snaps']['S0_init'] = sample(pg)
    act_modals_5(pg)
    out['snaps']['S1_modals'] = sample(pg)
    for _ in range(10):
        ok, dn = do_spin(pg); out['spin_ok'] += int(bool(ok and dn == 1)); out['spin_miss'] += int(not (ok and dn == 1))
    out['snaps']['S2_spin10'] = sample(pg)
    act_deadline_pay(pg)
    for _ in range(10):
        ok, dn = do_spin(pg); out['spin_ok'] += int(bool(ok and dn == 1)); out['spin_miss'] += int(not (ok and dn == 1))
    out['snaps']['S3_spin20'] = sample(pg)
    act_deadline_pay(pg)
    act_shop_5(pg)
    for _ in range(10):
        ok, dn = do_spin(pg); out['spin_ok'] += int(bool(ok and dn == 1)); out['spin_miss'] += int(not (ok and dn == 1))
    out['snaps']['S4_spin30'] = sample(pg)
    act_deadline_pay(pg)
    out['snaps']['S5_deadline3'] = sample(pg)
    act_home_roundtrip(pg, 3)
    out['snaps']['S6_roundtrip'] = sample(pg)
    # 3-spin frame window
    pg.evaluate("()=>window.__profStartFrames()")
    for _ in range(3):
        do_spin(pg)
    out['spin_frames'] = pg.evaluate("()=>window.__profStopFrames()")
    out['final'] = pg.evaluate(SNAP_JS)
    out['final']['spin_frames'] = out['spin_frames']
    out['err_logs'] = logs[:10]
    out['rej'] = pg.evaluate("()=>window.__rej")
    out['ctxlost'] = pg.evaluate("()=>window.__ctxlost")
    ctx.close()
    return out


def main():
    res = {'tag': TAG, 'views': []}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        if 'desktop' in VIEWS:
            res['views'].append(run_view(b, 1024, 768, False, 'desktop_1024x768', 1))
        if 'mobile' in VIEWS:
            res['views'].append(run_view(b, 390, 844, True, 'mobile_390x844', 2))
        b.close()
    json.dump(res, open(f'{RES}/debt_pit_v241_stress_{TAG}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for v in res['views']:
        print(f"=== {v['label']} model={v['model']} spins ok={v['spin_ok']} miss={v['spin_miss']} ctxlost={v['ctxlost']} rej={len(v['rej'])} errs={len(v['err_logs'])}")
        for k, s in v['snaps'].items():
            fr = s['idle2s']['frames']
            print(f"  {k:15s} heap={s['heapMB']} geo={s['r']['geo']} tex={s['r']['tex']} prog={s['r']['prog']} draws={s['r']['calls']} tris={s['r']['tris']} dom={s['dom']['total']} toast/trig/pat={s['dom']['toast']}/{s['dom']['trig']}/{s['dom']['patternList']} fxP/L={s['fx']['parts']}/{s['fx']['lines']} rp={s['particles']} rafPend={s['raf']['pending']} intAlive={s['timers']['intervals']['alive']} toCreated={s['timers']['timeouts']['created']} audG/S={s['audio']['gainCreated']}-{s['audio']['gainDisconnected']}/{s['audio']['srcCreated']}-{s['audio']['srcEnded']} bgmAct={s['audio']['bgmActive']} runLS={s['ls']['run']} idleR={s['idle2s']['renders']} skips={s['idle2s']['skips']} fr(avg/p95/max)={fr['avg'] if fr else None}/{fr['p95'] if fr else None}/{fr['max'] if fr else None} settled={s['settled']}")


if __name__ == '__main__':
    main()
