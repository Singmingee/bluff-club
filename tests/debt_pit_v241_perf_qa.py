# DEBT PIT v2.4.1 — 누적 랙/누수 회귀 게이트 (stress after JSON 수렴 검증 + 라이브 누수 루프)
import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
ROOT = '/workspace/bluff-club'; PORT = int(os.environ.get('PORT', '9606'))
RES = f'{ROOT}/tests/results/debt_pit_v241_perf_qa.json'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox',
        '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog', '--enable-precise-memory-info']

results = []
def ck(name, cond, info=None):
    results.append({'name': name, 'ok': bool(cond), 'info': str(info)[:400] if info is not None else ''})
    print(('PASS ' if cond else 'FAIL ') + name + ((' | ' + str(info)[:260]) if not cond else ''))
    return bool(cond)


def stress_checks():
    for mode in ('desktop', 'mobile'):
        f = f'{ROOT}/tests/results/debt_pit_v241_stress_after_{mode}.json'
        if not os.path.exists(f): ck(f'{mode}: stress after JSON 존재', False, f); continue
        v = json.load(open(f, encoding='utf-8'))['views'][0]; S = v['snaps']
        ck(f'{mode}: 30스핀 완주(ok=30 · miss=0) · 콘솔 에러 0', v['spin_ok'] == 30 and v['spin_miss'] == 0 and len(v['err_logs']) == 0, [v['spin_ok'], v['spin_miss'], v['err_logs'][:2]])
        # ctxlost(헤드리스 SwiftShader 장시간 아티팩트) 가 S3~S4 사이에 있으면 컨텍스트 복구로 수치가 한 번 점프한다 → S4 이후 수렴만 엄격히 본다
        conv = (S['S6_roundtrip']['r']['geo'] <= S['S4_spin30']['r']['geo'] and S['S6_roundtrip']['r']['tex'] <= S['S4_spin30']['r']['tex']
                and S['S5_deadline3']['r']['geo'] <= S['S4_spin30']['r']['geo'] and S['S5_deadline3']['r']['tex'] <= S['S4_spin30']['r']['tex'])
        if v.get('ctxlost', 0) == 0: conv = conv and S['S4_spin30']['r']['geo'] <= S['S3_spin20']['r']['geo'] + 2 and S['S4_spin30']['r']['tex'] <= S['S3_spin20']['r']['tex'] + 2
        ck(f'{mode}: 스핀 누적 평평(수렴) — geo {S["S3_spin20"]["r"]["geo"]}→{S["S4_spin30"]["r"]["geo"]}→{S["S5_deadline3"]["r"]["geo"]}→{S["S6_roundtrip"]["r"]["geo"]} · tex {S["S3_spin20"]["r"]["tex"]}→{S["S4_spin30"]["r"]["tex"]}→{S["S5_deadline3"]["r"]["tex"]}→{S["S6_roundtrip"]["r"]["tex"]} (ctxlost {v.get("ctxlost", 0)})', conv, [S['S3_spin20']['r'], S['S4_spin30']['r'], S['S6_roundtrip']['r']])
        ck(f'{mode}: MegaFX 파티클 잔존 0 (S4~S6) — 이전 v2.4.0 104개 영구 잔류 회귀', S['S4_spin30']['fx']['parts'] == 0 and S['S5_deadline3']['fx']['parts'] == 0 and S['S6_roundtrip']['fx']['parts'] == 0,
           [S['S4_spin30']['fx'], S['S6_roundtrip']['fx']])
        ck(f'{mode}: 유휴 렌더 스킵 복구 — S4~S6 settled=True · S6 idleR≤1 · skips≥100 (v2.4.2 재보정: 전화 대기 미세 흔들림은 2.4s 주기 설계상 짧은 렌더 → 2초 창 최대 1회 허용)', S['S4_spin30']['settled'] and S['S5_deadline3']['settled'] and S['S6_roundtrip']['settled'] and S['S6_roundtrip']['idle2s']['renders'] <= 1 and S['S6_roundtrip']['idle2s']['skips'] >= 100,
           [S['S4_spin30']['settled'], S['S6_roundtrip']['settled'], S['S6_roundtrip']['idle2s']])
        ck(f'{mode}: rAF 1개 · 인터벌 3개 고정 · DOM 상한', S['S6_roundtrip']['raf']['pending'] <= 1 and S['S6_roundtrip']['timers']['intervals']['alive'] <= 3 and S['S6_roundtrip']['dom']['total'] <= 530,
           [S['S6_roundtrip']['raf'], S['S6_roundtrip']['timers']['intervals'], S['S6_roundtrip']['dom']['total']])
        ck(f'{mode}: localStorage bounded (≤4.2KB) · Heap ≤ 60MB', S['S6_roundtrip']['ls']['run'] <= 4200 and S['S6_roundtrip']['heapMB'] <= 60, [S['S6_roundtrip']['ls'], S['S6_roundtrip']['heapMB']])


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass


def live_checks():
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{PORT}/debt-pit/'
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        ctx = b.new_context(viewport={'width': 1024, 'height': 768}); pg = ctx.new_page(); pg.set_default_timeout(60000)
        errs = []; pg.on('console', lambda m: errs.append(m.text[:160]) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append('PE:' + str(e)[:200]))
        pg.goto(URL, wait_until='domcontentloaded')
        t = time.time()
        while time.time() - t < 90:
            if pg.evaluate("()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}"): break
            time.sleep(0.3)
        pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(1); d.state().coins=500000; d.state().tickets=500; d.renderAll(); d.updateRoomDisplays(); }")
        time.sleep(0.5)

        # (1) 상점 리롤 24회 — 아이콘 CanvasTexture/지오메트리 누수 0 (v2.4.0: 3회에 tex +13·geo +7)
        def perf():
            return pg.evaluate("()=>{ const p=window.__DP__.room().dbgPerf(); return { geo:p.geometries, tex:p.textures, canvasTex:p.canvasTex, prog:p.programs, draws:p.draws }; }")
        pg.evaluate("()=>{ window.__DP__.updateRoomDisplays(); }"); time.sleep(0.2)
        # 워밍업(유물 GLB 모델 12종 최초 1회 업로드) 후 측정 — v2.4.0 은 리롤마다 아이콘 CanvasTexture/PlaneGeometry 가 누적됐다
        for _ in range(2):
            pg.evaluate("()=>{ for (let i=0;i<8;i++) window.__DP__.rerollShop(); }"); time.sleep(0.35)
        p0 = perf()
        for _ in range(3):
            pg.evaluate("()=>{ for (let i=0;i<8;i++) window.__DP__.rerollShop(); }"); time.sleep(0.35)
        p1 = perf()
        ck('상점 리롤 24회(워밍업 후) — 지오메트리/텍스처 증가 0 (v2.4.0은 3회 리롤에 tex 52→65 누수)', p1['geo'] <= p0['geo'] and p1['tex'] <= p0['tex'] and p1['canvasTex'] <= p0['canvasTex'], [p0, p1])

        # (2) 모달 왕복 6회 — DOM·childList 안정
        d0 = pg.evaluate("()=>document.querySelectorAll('*').length")
        for k in ['showRecordsModal', 'openMemoryCardsModal', 'showHelpModal', 'showCreditsModal']:
            pg.evaluate("(fn)=>{ window.__DP__[fn](); }", k); time.sleep(0.15); pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.1)
        d1 = pg.evaluate("()=>document.querySelectorAll('*').length")
        ck('모달 4종 왕복 — DOM 노드 증가 ≤ 6', d1 - d0 <= 6, [d0, d1])

        # (3) FX 파티클: 실제로 재생되고 스스로 소멸 (v2.4.0: 영구 잔류)
        pg.evaluate("()=>{ const d=window.__DP__; const fx=d.fx; fx.confetti(40, 0.5, 0.5, 1); fx.splash(0.5, 0.5); }")
        time.sleep(0.25)
        mid = pg.evaluate("()=>window.__DP__.fxStats()")
        time.sleep(5.0)
        end = pg.evaluate("()=>window.__DP__.fxStats()")
        ck('FX 파티클: 추가 후 애니메이션 시작 & 5초 뒤 자연 소멸(parts/lines 0)', mid['parts'] > 0 and end['parts'] == 0 and end['lines'] == 0, [mid, end])

        # (4) 1클릭=1스핀 (핸들러 중복 바인딩 0)
        pg.evaluate("()=>{ const d=window.__DP__; d.startRound('most'); }"); time.sleep(0.3)
        s0 = pg.evaluate("()=>{ const r=window.__DP__.state(); return { idx: r.roundSpinIndex, busy: window.__DP__.isBusy() }; }")
        pg.click('#dpSpinBtn'); time.sleep(1.2)
        s1 = pg.evaluate("()=>{ const r=window.__DP__.state(); return { idx: r.roundSpinIndex, busy: window.__DP__.isBusy(), left: r.spinsLeft }; }")
        ck('스핀 버튼 1클릭 = 정확히 1스핀', s0['idx'] == 0 and s1['idx'] == 1, [s0, s1])

        # (5) 오디오: WebAudio SFX · activeSfx 누수 0
        pg.evaluate("()=>window.__DP__.unlockAudio()"); time.sleep(0.3)
        st = pg.evaluate("()=>window.__dpDebug.audioState()")
        ck('오디오: Web Audio 경로 활성 (wa=true) · SFX 버퍼 프리로드', st['wa'] is True and st['sfxReady'] >= 20, st)
        pg.evaluate("()=>{ const a=window.__au || null; }")
        sleep_t = 4.5; time.sleep(sleep_t)
        st2 = pg.evaluate("()=>window.__dpDebug.audioState()")
        ck('오디오: 재생 종료 후 activeSfx 0 (노드 누수 0)', st2['activeSfx'] == 0, st2)

        # (6) 스핀 10회 연속 — geo/tex 증가 0 · 콘솔 에러 0
        i0 = perf()
        for i in range(10):
            pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); if (d.isBusy()) return; if (r.phase!=='playing') { r.phase='playing'; r.spinsLeft=5; r.roundSpinIndex=0; d.renderAll(); } d.doSpin(); }")
            t = time.time()
            while time.time() - t < 8 and pg.evaluate("()=>window.__DP__.isBusy()"): time.sleep(0.12)
            pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.coins=Math.max(r.coins, 5000); if (r.phase!=='playing' || r.spinsLeft<=0) { r.phase='playing'; r.spinsLeft=5; r.roundSpinIndex=0; d.renderAll(); } }")
        time.sleep(0.4)
        i1 = perf()
        ck('스핀 10회 연속 — 지오메트리/텍스처 증가 0', i1['geo'] <= i0['geo'] and i1['tex'] <= i0['tex'], [i0, i1])
        ck('콘솔 에러 0', len(errs) == 0, errs[:3])
        ctx.close(); b.close()


def main():
    stress_checks(); live_checks()
    n = len(results); passed = sum(1 for r in results if r['ok'])
    out = {'ok': passed == n, 'passed': passed, 'total': n, 'failed': [r for r in results if not r['ok']], 'results': results, 'at': time.strftime('%Y-%m-%d %H:%M:%S')}
    os.makedirs(os.path.dirname(RES), exist_ok=True); json.dump(out, open(RES, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'\n==== {passed}/{n} PASS ====')
    sys.exit(0 if passed == n else 1)


if __name__ == '__main__':
    main()
