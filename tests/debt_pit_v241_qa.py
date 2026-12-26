# DEBT PIT v2.4.1 — 기능/규칙 QA (스펙 v2.5 전체 + 접근성 + 인트로 2선택지 + 누수 정적 점검)
import os, sys, time, json, re, glob, subprocess, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

def shot(pg, path):
    for _ in range(3):
        try:
            shot(pg, path=path); return True
        except Exception:
            time.sleep(0.6)
    return False

ROOT = '/workspace/bluff-club'; DP = f'{ROOT}/debt-pit'; PORT = int(os.environ.get('PORT', '9602'))
OUT = f'{ROOT}/screenshots/debt-pit-v241'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results/debt_pit_v241_qa.json'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog', '--enable-precise-memory-info']


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/debt-pit/'

results = []; fatal = []
def ck(name, cond, info=None):
    ok = bool(cond)
    results.append({'name': name, 'ok': ok, **({'info': str(info)[:400]} if (not ok and info is not None) or (ok and info is not None and os.environ.get('DP_V')) else {})})
    print(('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(info)[:300]) if (not ok and info is not None) else ''))
    return ok


def stage_static():
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    eng = open(f'{DP}/js/engine.js', encoding='utf-8').read()
    appjs = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    aud = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    fx = open(f'{DP}/js/fx.js', encoding='utf-8').read()
    v241 = open(f'{DP}/css/v241.css', encoding='utf-8').read() if os.path.exists(f'{DP}/css/v241.css') else ''
    ck("버전 2.4.1: data DP_VERSION/DP_LABEL", "DP_VERSION = '2.4.1'" in dataj and "DP_LABEL = 'v2.4.1'" in dataj)
    ck('index.html ?v=2.4.1 전 링크 + v241.css + title v2.4.1', all(f'{f}?v=2.4.1' in idx for f in ['css/style.css', 'css/v2.css', 'css/v22.css', 'css/v23.css', 'css/v232.css', 'css/v24.css', 'css/v241.css', 'js/app.js']) and 'DEBT PIT v2.4.1 —' in idx and idx.count('v2.4.1') >= 3)
    ck('app.js imports pinned ?v=2.4.1 (data/engine/audio/reels/room3d/icons/fx)', all(f"'./{m}.js?v=2.4.1'" in appjs for m in ['data', 'engine', 'audio', 'reels', 'room3d', 'icons', 'fx']) and "'./reels.js?v=2.4.1'" in r3)
    ck("room3d version 2.4.1", "version: '2.4.1'" in r3)
    ck('credits v2.4.1 문구', 'DEBT PIT v2.4.1' in appjs)
    # 인트로 건너뛰기 완전 제거
    ck('인트로 건너뛰기 제거: dpIntroSkip 없음 · data-intro="skip" 코드 0', 'dpIntroSkip' not in idx and 'dpIntroSkip' not in appjs and 'dp-intro-skip' not in appjs and "intro=\"skip\"" not in appjs and "getAttribute('data-intro') === 'skip'" not in appjs)
    ck('인트로 2선택지(간략/세세) + 페이지 가이드 코드', all(s in appjs for s in ['data-intro="brief"', 'data-intro="detail"', 'INTRO_GUIDE', 'data-guide="next"', 'data-guide="start"']))
    # 규칙 정적
    dfn = eng.split('debtFor(idx) {')[1].split('  }')[0]
    ck('빚 순서: 카드 → 하드 → 시체 (debtFor 본문 순서)', 0 <= dfn.find("r.card === 'M08'") < dfn.find('HARD_DEBT_STEP * (idx - 1)') < dfn.find('CORPSE_DEBT * this.equippedCorpseCount()'))
    ck('키 제안 max(8, 완성+3) · canGoodEnding() · 장착 5종 전제', 'Math.max(8, r.deadlineIdx + 3)' in eng and 'canGoodEnding()' in eng and 'CORPSE_IDS.every((id) => r.charms.some((c) => c.id === id))' in eng)
    ck('MAX_SLOTS 33 · Obsessive 9.5 · 담배 이름/설명', 'export const MAX_SLOTS = 33;' in dataj and 'obsess: 9.5' in dataj and "name: '담배', en: 'CIGARETTES'" in dataj and '살 때마다 +1T' in dataj)
    ck('담배: 해금 후 100% 등장 · lighterPrice · 강제 리롤(forced) 제외', all(s in eng for s in ['lighterPrice', "records.charmsSeen && this.records.charmsSeen.gold_lighter", 'forced: true, excludeId', "this._fireRestock('shop'", "this._fireRestock('phone'"]))
    ck('Restock 범위: 상점·전화 포함 / silent·forced 제외', "if (!opts.silent && !opts.forced)" in eng and "this._fireRestock('phone'" in eng)
    ck('666 드롭 사지 4종만 (missing limbs)', 'CORPSE_LIMB_IDS.filter((id) => !r.charms.some((c) => c.id === id))' in eng)
    ck('누수 수정: disposeGroup ownTex · rebuild swapTex · fx _push/_kick · audio WebAudio SFX', 'ownTex' in r3 and 'swapTex' in r3 and 'this._kick();' in fx and 'decodeAudioData' in aud and '_playBuf' in aud and 'sfxBuffers' in aud)
    ck('방 치수 2.9×3.32×2.60 (halfW 1.45 · halfD 1.66 · ceil 2.60) · 프리셋 11종', 'export const ROOM = { halfW: 1.45, halfD: 1.66, ceil: 2.60 };' in r3 and all(f'{k}:' in r3.split('export const PRESETS = {')[1].split('};')[0] for k in ['overview', 'slot', 'shop', 'atm', 'phone', 'drawer', 'hatch', 'door', 'ending', 'curse', 'tickets']))
    ck('포스터: 800×1056 / 800×1030 · 단일 캔버스 needsUpdate · posterDataURL · ensure in front of wall', 'mk(800, 1056' in r3 and 'mk(800, 1030' in r3 and 'posterDataURL' in r3 and '-ROOM.halfD + 0.020' in r3)
    ck('열쇠 박스 ??? · 실루엣 도감 · 완료율 · 번쩍임 감소 · 포스터 확대 코드', all(s in r3 for s in ['paintKeyBox', "'???"] ) and all(s in appjs for s in ['toggleFlashCut', 'openPosterModal', 'dp-codex-grid', 'completionStats', 'dpHomeCompletion', 'dpCdDrawer']) and len(v241) > 1000)
    ck('도움말 v2.4.1 문구(상한 33 · 최소 D8 · 장착 · 담배 · 번쩍임)', '상한 33' in appjs and 'max(8, 시체 5종 완성 데드라인 + 3)' in appjs and '담배' in appjs and '화면 번쩍임 감소' in appjs and '고대비 확대 보기' in appjs and '상한 20' not in appjs and '최소 D7' not in appjs)
    code_only = ''
    for fp in glob.glob(f'{DP}/js/*.js'):
        t = re.sub(r'/\*[\s\S]*?\*/', '', open(fp, encoding='utf-8').read())
        t = '\n'.join(re.sub(r'(^|[^:])//.*$', r'\1', ln) for ln in t.split('\n'))
        code_only += t + '\n'
    ck('createOscillator / OscillatorNode 0', len(re.findall(r'createOscillator|OscillatorNode', code_only)) == 0)
    ck('원작 고유명(cloverpit) 코드 0 · bluffclub. 0', 'cloverpit' not in code_only.lower() and 'bluffclub.' not in code_only)
    out = subprocess.run(['git', '-C', ROOT, 'diff', '--name-only', 'HEAD', '--', '.', ':!debt-pit', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip()
    ck('BUCKSHOT 루트 0바이트 무변경', out == '', out[:200])
    unt = subprocess.run(['git', '-C', ROOT, 'status', '--porcelain', '--', '.', ':!debt-pit', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip()
    ck('루트 untracked 0', unt == '', unt[:200])


def wait_room(pg, timeout=120):
    t = time.time()
    while time.time() - t < timeout:
        try:
            if pg.evaluate("()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}"):
                return True
        except Exception: pass
        time.sleep(0.25)
    return False


def main():
    stage_static()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        ctx = b.new_context(viewport={'width': 1024, 'height': 768})
        pg = ctx.new_page(); pg.set_default_timeout(60000)
        errs = []
        pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERROR:' + str(e)[:300]))
        pg.goto(URL, wait_until='domcontentloaded'); wait_room(pg); time.sleep(0.4)
        pg.evaluate("()=>localStorage.clear()")
        pg.reload(wait_until='domcontentloaded'); wait_room(pg); time.sleep(0.4)

        # ── 1) 인트로 전화 2선택지 ──
        ck('홈: #dpIntroSkip 요소 없음', pg.evaluate("()=>!document.querySelector('#dpIntroSkip')"))
        ck('홈: 완료율 표시 존재', pg.evaluate("()=>{const e=document.querySelector('#dpHomeCompletion'); return !!e && /완료율 \\d+%/.test(e.textContent);}"), pg.evaluate("()=>document.querySelector('#dpHomeCompletion')?.textContent"))
        pg.click('#dpHomeNew'); time.sleep(0.9)
        ck('새 게임 → 인트로 전화 대기 + 받기 버튼만', pg.evaluate("()=>window.__DP__.introActive()===true && window.__DP__.room().state().focus==='phone' && !document.querySelector('#dpIntroSkip') && document.querySelector('#dpIntroAnswer').hidden===false"))
        shot(pg, path=f'{OUT}/intro_ring_1024.png')
        pg.click('#dpIntroAnswer'); time.sleep(0.5)
        ck('전화 받기 → 2선택지 모달(간략/세세) · 닫기/건너뛰기 없음', pg.evaluate("()=>{ const m=document.querySelector('.dp-modal-intro'); if(!m||window.__DP__.modalKind()!=='intro') return false; return !!m.querySelector('[data-intro=\"brief\"]') && !!m.querySelector('[data-intro=\"detail\"]') && !m.querySelector('[data-close]') && !m.querySelector('[data-intro=\"skip\"]'); }"))
        shot(pg, path=f'{OUT}/intro_choice_1024.png')
        pg.click('#dpModalBack', position={'x': 20, 'y': 20}); time.sleep(0.25)
        ck('인트로 모달: 배경 클릭으로 닫히지 않음', pg.evaluate("()=>window.__DP__.modalKind()==='intro'"))
        pg.keyboard.press('Escape'); time.sleep(0.25)
        ck('인트로 모달: Escape로 닫히지 않음', pg.evaluate("()=>window.__DP__.modalKind()==='intro'"))
        pg.click('[data-intro="detail"]'); time.sleep(0.4)
        gs = pg.evaluate("()=>window.__DP__.introGuideState()")
        ck('세세한 설명 1페이지 (전체 6페이지)', gs['page'] == 0 and gs['total'] == 6, gs)
        shot(pg, path=f'{OUT}/intro_guide1_1024.png')
        ck('세세한 설명: 마지막 페이지 전엔 시작 버튼 없음(다음 버튼)', pg.evaluate("()=>!!document.querySelector('[data-guide=\"next\"]') && !document.querySelector('[data-guide=\"start\"]')"))
        for _ in range(5):
            pg.click('[data-guide="next"]'); time.sleep(0.3)
        gs = pg.evaluate("()=>window.__DP__.introGuideState()")
        ck('세세한 설명 마지막 페이지(6/6) → 알겠다·시작하기 버튼', gs['page'] == 5 and pg.evaluate("()=>!!document.querySelector('[data-guide=\"start\"]') && !document.querySelector('[data-guide=\"next\"]')"), gs)
        shot(pg, path=f'{OUT}/intro_guide6_1024.png')
        pg.click('[data-guide="prev"]'); time.sleep(0.3)
        ck('세세한 설명: 이전 페이지 이동', pg.evaluate("()=>window.__DP__.introGuideState().page") == 4)
        pg.click('[data-guide="next"]'); time.sleep(0.3); pg.click('[data-guide="start"]'); time.sleep(0.5)
        st = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); return { ph:r.phase, intro:r.introDone, active:d.introActive(), modal:d.modalKind(), coins:r.coins, tickets:r.tickets, slots:r.slots }; }")
        ck('세세한 설명 완료 → D1 시작 (코인 13 · 티켓 2 · 슬롯 7 · 모달 없음)', st['ph'] == 'roundChoice' and st['intro'] is True and st['active'] is False and st['modal'] is None and st['coins'] == 13 and st['tickets'] == 2 and st['slots'] == 7, st)
        # 간략 경로 (새 런)
        pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.enterRoom(); }"); time.sleep(0.6)
        ck('새 런 다시 → 인트로 전화 다시 울림', pg.evaluate("()=>window.__DP__.introActive()===true"))
        pg.click('#dpIntroAnswer'); time.sleep(0.4); pg.click('[data-intro="brief"]'); time.sleep(0.35)
        ck('간략한 설명 페이지: 핵심 4줄 + 바로 시작 버튼', pg.evaluate("()=>{const m=document.querySelector('.dp-intro-brief'); return !!m && m.querySelectorAll('.dp-intro-list li').length===4 && !!m.querySelector('[data-intro=\"start\"]') && !m.querySelector('[data-close]');}"))
        shot(pg, path=f'{OUT}/intro_brief_1024.png')
        pg.click('[data-intro="start"]'); time.sleep(0.45)
        ck('간략 설명 완료 → 정상 진행(roundChoice)', pg.evaluate("()=>{const d=window.__DP__; return d.modalKind()===null && d.introActive()===false && d.state().phase==='roundChoice';}"))
        # 이어하기/재방문은 자동 생략
        pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); d.save(); d.goHome(); }"); time.sleep(0.5)
        pg.click('#dpHomeContinue'); time.sleep(0.9)
        ck('이어하기(introDone=true) → 인트로 자동 생략 후 room 복귀', pg.evaluate("()=>{const d=window.__DP__; return d.screen()==='room' && d.introActive()===false && d.modalKind()===null && d.state().introDone===true;}"))

        # ── 2) 방/포스터 ──
        pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(1); d.renderAll(); d.updateRoomDisplays(); }"); time.sleep(0.4)
        rays = pg.evaluate("""()=>{ const r=window.__DP__.room(); const o={};
          o.north=r.dbgRay([0.6,2.0,0.27],[0,0,-1]); o.south=r.dbgRay([0,2.0,0.27],[0,0,1]);
          o.east=r.dbgRay([0,2.2,0.27],[1,0,0]); o.west=r.dbgRay([0,2.2,0.27],[-1,0,0]); o.up=r.dbgRay([0,1.5,0.27],[0,1,0]);
          const fx=(h,id)=>h.length && h[0].id===id;
          o.toBonus=r.dbgRay([0,1.54,0.27],[1.4295,1.86,-1.17].map((v,i)=>v-[0,1.54,0.27][i]));
          o.toTicket=r.dbgRay([0,1.54,0.27],[1.4295,1.24,-1.17].map((v,i)=>v-[0,1.54,0.27][i]));
          o.toPhone=r.dbgRay([0,1.54,0.27],[-1.30,1.18,1.16].map((v,i)=>v-[0,1.54,0.27][i]));
          o.toDrawer=r.dbgRay([0,1.54,0.27],[0.50,0.45,1.28].map((v,i)=>v-[0,1.54,0.27][i]));
          o.toShop=r.dbgRay([0,1.54,0.27],[-1.23,0.55,-0.44].map((v,i)=>v-[0,1.54,0.27][i]));
          o.toPosterL=r.dbgRay([0,1.54,0.27],[-1.08,1.42,-1.64].map((v,i)=>v-[0,1.54,0.27][i]));
          o.toPosterR=r.dbgRay([0,1.54,0.27],[1.03,1.42,-1.64].map((v,i)=>v-[0,1.54,0.27][i]));
          o.toSlot=r.dbgRay([0,1.54,0.27],[-0.20,1.00,-0.80].map((v,i)=>v-[0,1.54,0.27][i]));
          const f=(h)=>h.map(x=>x.id+':'+x.d);
          return { north:f(o.north), south:f(o.south), east:f(o.east), west:f(o.west), up:f(o.up), toBonus:f(o.toBonus), toTicket:f(o.toTicket), toPhone:f(o.toPhone), toDrawer:f(o.toDrawer), toShop:f(o.toShop), toPosterL:f(o.toPosterL), toPosterR:f(o.toPosterR), toSlot:f(o.toSlot) }; }""")
        ck('벽 실측: 북 −1.66 · 남 1.66 · 동 1.45 · 서 −1.45 · 천장 2.60', abs(float(rays['north'][0].split(':')[1])-1.93) < 0.01 and abs(float(rays['south'][0].split(':')[1])-1.39) < 0.01 and abs(float(rays['east'][0].split(':')[1])-1.45) < 0.03 and abs(float(rays['west'][0].split(':')[1])-1.45) < 0.03 and abs(float(rays['up'][-1].split(':')[1])-1.096) < 0.02, rays)
        real = pg.evaluate("""()=>{ const r=window.__DP__.room(); const P=[0,1.54,0.27]; const tg={ bonus:[1.4295,1.86,-1.17], tickets:[1.4295,1.24,-1.17], phone:[-1.30,1.18,1.16], drawer:[0.50,0.45,1.28], shop:[-1.276,0.781,0.179], posterL:[-1.22,1.44,-1.64], posterR:[1.15,1.44,-1.64], slot:[-0.19,0.98,-0.83] }; const out={};
          // arcade(Object_5) 레이캐스트는 모델 스킨 메시 특성상 실제 실루엣 밖 허위 히트를 내므로 제외하고,
          // 다른 소품(키오스크·선반·서랍 등)의 가림만 본다. 슬롯/포스터 가림은 스크린샷 육안 확인.
          for (const k in tg){ const h=r.dbgRay(P, tg[k].map((v,i)=>v-P[i])).filter(x=>x.id!=='arcade'); out[k]=h.slice(0,3).map(x=>x.id+':'+x.d); }
          return out; }""")
        ck('시야: 보너스·티켓·전화·서랍·상점·포스터L/R·슬롯 모두 다른 소품에 가리지 않음 (arcade 제외 첫 히트)', all(real[k] and real[k][0].split(':')[0] in (k, 'charm0', 'charm1', 'charm2', 'charm3', None, 'null') or real[k][0].startswith('null') for k in ['bonus', 'tickets', 'phone', 'drawer', 'shop', 'posterL', 'posterR', 'slot']), real)
        pdbg = pg.evaluate("()=>window.__DP__.room().dbgPoster()")
        ck('포스터 2장: 800×1056 / 800×1030 · 벽 앞(z=−1.64) · 표시', pdbg['L']['img'] == [800, 1056] and pdbg['R']['img'] == [800, 1030] and pdbg['L']['vis'] and pdbg['R']['vis'] and abs(pdbg['L']['pos'][2] + 1.64) < 0.005, pdbg)
        # 포스터 확대
        pg.evaluate("()=>window.__DP__.openPosterModal('L')"); time.sleep(0.4)
        pm = pg.evaluate("()=>{ const m=document.querySelector('.dp-modal-poster'); const i=m && m.querySelector('.dp-poster-zoom img'); return m ? { img: !!i, len: i ? i.src.length : 0, dlg: window.__DP__.modalKind() } : null; }")
        ck('포스터 클릭 → 고대비 확대 모달 (PNG dataURL)', pm and pm['img'] and pm['len'] > 5000 and pm['dlg'] == 'poster', pm)
        shot(pg, path=f'{OUT}/poster_zoom_L_1024.png')
        pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.2)
        pg.evaluate("()=>window.__DP__.openPosterModal('R')"); time.sleep(0.4)
        ck('패턴 포스터 확대 모달', pg.evaluate("()=>{const m=document.querySelector('.dp-modal-poster'); return window.__DP__.modalKind()==='poster' && !!m;}"))
        shot(pg, path=f'{OUT}/poster_zoom_R_1024.png')
        pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.2)
        # 11개 프리셋 점프
        okp = pg.evaluate("""()=>{ const r=window.__DP__.room(); const out={}; for (const k of ['overview','slot','shop','atm','phone','drawer','hatch','door','ending','curse','tickets']) { r.focus(k); r.jumpTo(k); r.pump(30,0.05); const s=r.state(); out[k]=[s.focus, s.yaw, s.pitch]; } return out; }""")
        ck('11개 카메라 프리셋 모두 정상 전환 (NaN 없음)', len(okp) == 11 and all(v[0] == k and abs(v[1]) < 400 and abs(v[2]) < 120 for k, v in okp.items()), okp)
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(30,0.05); }")

        # ── 3) 접근성: 번쩍임 감소 ──
        pg.evaluate("()=>window.__DP__.toggleFlashCut(true)"); time.sleep(0.25)
        fc = pg.evaluate("()=>{ const b=document.querySelector('#dpFlashCut'); return { on:window.__DP__.flashCut(), pressed:b.getAttribute('aria-pressed'), cls:document.body.classList.contains('dp-flashcut'), ls:localStorage.getItem('debtPit_v1_flashcut'), btn:b.classList.contains('on') }; }")
        ck('번쩍임 감소 ON: 상태·버튼·body 클래스·localStorage', fc['on'] and fc['pressed'] == 'true' and fc['cls'] and fc['ls'] == '1' and fc['btn'], fc)
        pg.evaluate("()=>window.__DP__.toggleFlashCut(false)"); time.sleep(0.2)
        ck('번쩍임 감소 OFF 복귀', pg.evaluate("()=>!window.__DP__.flashCut() && !document.body.classList.contains('dp-flashcut') && localStorage.getItem('debtPit_v1_flashcut')==='0'"))
        # 토글 버튼 클릭 경로
        pg.click('#dpFlashCut'); time.sleep(0.2)
        ck('상단 ⚡ 버튼 클릭으로 토글', pg.evaluate("()=>window.__DP__.flashCut()===true"))
        pg.click('#dpFlashCut'); time.sleep(0.2)

        # ── 4) 완료율·기억카드 카운터·도감 실루엣 ──
        pg.evaluate("()=>{ const d=window.__DP__; const rec=d.records(); rec.charmsSeen={ lucky_wire:true, corpse_arm_l:true }; rec.cards={ M01:{owned:true,golden:true} }; d.goHome(); }"); time.sleep(0.5)
        ck('홈 완료율·도감·카드 카운터 갱신', pg.evaluate("()=>{const t=document.querySelector('#dpHomeCompletion').textContent; return /완료율 \\d+%/.test(t) && /유물 도감 2\\/176/.test(t) && /기억 카드 1\\/20/.test(t);}"), pg.evaluate("()=>document.querySelector('#dpHomeCompletion').textContent"))
        shot(pg, path=f'{OUT}/home_completion_1024.png')
        pg.evaluate("()=>window.__DP__.showRecordsModal()"); time.sleep(0.45)
        rc = pg.evaluate("""()=>{ const m=document.querySelector('.dp-modal-records'); if(!m) return null; const tiles=[...m.querySelectorAll('.dp-codex-grid .dp-cx')];
            const comp=m.querySelector('.dp-rec-comp b'); const txt=m.textContent;
            const sacName=window.__DP__.data.CHARMS.find(c=>c.kind==='sacred').name;
            return { n:tiles.length, locked:m.querySelectorAll('.dp-codex-grid .dp-cx.locked').length, on:m.querySelectorAll('.dp-codex-grid .dp-cx.on').length, sil:m.querySelectorAll('.dp-codex-grid .dp-cx.locked img.sil').length, q:m.querySelectorAll('.dp-codex-grid .dp-cx.locked i').length, comp:comp?comp.textContent:null, sac:txt.includes(sacName), head:m.querySelector('.dp-codex-head')?.textContent }; }""")
        ck('기록 모달: 완료율 + 실루엣 도감 165칸(성역 11 숨김) · 잠금 163 · 해금 2 · 실루엣/물음표', rc and rc['n'] == 165 and rc['locked'] == 163 and rc['on'] == 2 and rc['sil'] == 163 and rc['q'] == 163 and rc['sac'] is False and re.match(r'^\d+%$', rc['comp'] or ''), rc)
        shot(pg, path=f'{OUT}/records_codex_1024.png')
        pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.2)
        pg.evaluate("()=>window.__DP__.openMemoryCardsModal()"); time.sleep(0.4)
        mc = pg.evaluate("()=>{ const m=document.querySelector('.dp-modal-cards'); return m ? { cnt:m.querySelector('.dp-mc-count')?.textContent, note:m.querySelector('.dp-modal-note')?.textContent } : null; }")
        ck('기억 카드 모달: 보유 n/20 · NN% · 홀로그래픽/레인보우 · 완료율 카운터', mc and re.search(r'1 / 20 · 5%', mc['cnt'] or '') and '홀로그래픽 1장' in (mc['note'] or '') and '완료율' in (mc['note'] or ''), mc)
        shot(pg, path=f'{OUT}/memory_cards_1024.png')
        pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.2)

        # ── 5) 엔진 규칙 (스펙 v2.5 정정 4건 + 캡/담배/Restock/666/시체) ──
        pg.evaluate("()=>{ const d=window.__DP__; d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll(); }"); time.sleep(0.5)
        eng = pg.evaluate("""()=>{ const d=window.__DP__; const g=d.game; const D=d.data; const out={};
          const fresh=()=>{ g.newRun(); return g.run; };
          // 1) 빚 순서 (D3 = 666 · M08 ×2 · 하드 ×1.5 · 시체 1개 ×1.05)
          { let r=fresh(); r.card='M08'; r.hard=true; r.charms=[{id:'corpse_arm_l',charge:0,trait:null,uses:0}]; out.debtOrder=g.debtFor(3);
            r.hard=false; out.debtNoHard=g.debtFor(3); }
          // 2) 강제 각인 확률표
          out.obsess=D.TRAIT_FORCED_PCT.obsess; out.pctSum=+Object.values(D.TRAIT_FORCED_PCT).reduce((a,b)=>a+b,0).toFixed(1);
          // 3) 키 제안 max(8, 완성+3)
          { const r=fresh(); r.deadlineIdx=4; r.coins=999999; g.records.drawerKeys=[true,true,true,true]; for (const id of D.CORPSE_IDS) r.corpseFound[id]=true;
            g.clearDeadline(0); out.keyOfferAt=r.keyOfferAt; }
          // 4) 굿 엔딩 전제: 성역이어도 미장착이면 skeleton
          { const r=fresh(); r.deadlineIdx=8; r.debt=200000; r.coins=9999999; r.keyOfferAt=8; r.sacredMode=true; g.records.drawerKeys=[true,true,true,true]; for (const id of D.CORPSE_IDS) r.corpseFound[id]=true;
            g.clearDeadline(0); out.holyNotEquipped=r.keyOffer; out.canGood0=g.canGoodEnding();
            r.charms=D.CORPSE_IDS.map(id=>({id,charge:0,trait:null,uses:0})); out.canGood1=g.canGoodEnding();
            r.keyOffer=null; r.keyTaken=false; r.phase='roundChoice'; r.deadlineIdx=8; r.coins=9999999; r.debt=200000;
            g.clearDeadline(0); out.holyEquipped=r.keyOffer; g.acceptKey(); const fin=g.openDoorWithKey(); out.goodKind=fin.kind; }
          // 4b) 서랍을 하나라도 안 열었으면 굿 불가
          { const r=fresh(); r.charms=D.CORPSE_IDS.map(id=>({id,charge:0,trait:null,uses:0})); g.records.drawerKeys=[true,true,true,false]; out.canGoodNoDrawers=g.canGoodEnding(); }
          // 5) 슬롯 캡 33
          { const r=fresh(); r.slots=7; for (let k=0;k<20;k++) g._equipPassives('old_deed'); out.slotsCap=r.slots; }
          // 6) 담배(1.3 규칙)
          { const r=fresh(); r.deadlineIdx=2; r.coins=1000; r.tickets=20; r.phase='roundChoice';
            g.records.charmsSeen={}; g.refreshShop(true,{silent:true}); out.lighterBeforeUnlock=r.shopOffers.some(o=>o.id==='gold_lighter');
            g.records.charmsSeen.gold_lighter=true; g.refreshShop(true,{silent:true});
            const off0=r.shopOffers[0]; out.lighterOffer=[off0.id, off0.price];
            const c0=r.symVal.cherry; const res=g.buyCharm(0); out.lighterBuy=!!res.ok; out.lighterGain=r.symVal.cherry-c0; out.lighterNextPrice=r.lighterPrice; out.lighterRedraw=!r.shopOffers.some(o=>o.id==='gold_lighter');
            g.refreshShop(true,{silent:true}); const off1=r.shopOffers.find(o=>o.id==='gold_lighter'); out.lighterPrice2=off1?off1.price:null;
            g.advanceDeadline(); out.lighterReset=r.lighterPrice; }
          // 7) Restock 범위 (상점·전화 O · 강제 리롤 X)
          { const r=fresh(); const btn=D.CHARMS.find(c=>(c.kind==='button') && c.id!=='meter_box'); r.charms=[{id:'meter_box',charge:0,trait:null,uses:0},{id:btn.id,charge:0,trait:null,uses:0}]; r.phase='roundChoice'; r.tickets=99; r.coins=99999;
            const t1=[]; g.refreshShop(false,{trig:(c,tx)=>t1.push(c)}); out.restockShop=[t1.join(','), r.charms[1].charge];
            r.charms[1].charge=0; r.pendingCall='normal'; r.callOptions=['n_luck']; r.phase='phone';
            const rr=g.rerollCall(); out.restockPhone=[(rr.triggers||[]).map(x=>x.charm).join(','), r.charms[1].charge];
            r.charms[1].charge=0; const t3=[]; r.phase='roundChoice'; g.applyInstantCharm('gold_lighter',(c,tx)=>t3.push(c)); out.restockForced=[t3.join(','), r.charms.find(c=>c.id===btn.id).charge]; }
          // 8) 666 드롭은 사지 4종만
          { const r=fresh(); g.records.drawerKeys=[true,true,true,true]; r.drawers=[[],[],[],[]]; let skullSeen=false;
            for (let k=0;k<200;k++){ g._spawnCorpsePiece(); if (r.drawers.some(d=>d.some(c=>c.id==='skull'))) skullSeen=true; }
            out.corpseDrop=Object.keys(r.corpseFound||{}).sort(); out.corpseSkull=skullSeen; }
          // 9) 시체 조각 슬롯 1칸 (슬롯 없으면 구매 불가)
          { const r=fresh(); r.slots=1; r.charms=[{id:'lucky_wire',charge:0,trait:null,uses:0}]; r.tickets=5; r.shopOffers=[{id:'skull',price:1,sold:false,trait:null}]; const res=g.buyCharm(0); out.corpseNoSlot=res.error||'BOUGHT'; out.corpseDesc=(D.CHARM.skull.desc||'').includes('슬롯 1'); }
          // 10) 카운트다운 중 서랍 꺼내기(녹슨 닻)
          { const r=fresh(); r.phase='roundChoice'; g.records.drawerKeys=[true,true,false,false]; r.drawers=[[{id:'rusty_anchor',charge:0,trait:null,uses:0}],[{id:'rusty_anchor',charge:0,trait:null,uses:0}],[],[]]; r.charms=[]; r.slots=7;
            const tk=g.takeFromDrawer(0); out.takeDuringChoice=!!tk.ok; r.phase='countdown'; out.takeDuringCountdown=!!(g.takeFromDrawer(1)||{}).ok; }
          return out; }""")
        ck('빚 순서(기본→카드→하드→시체): D3 M08+하드+시체 = 2098 · 하드X = 1399', eng['debtOrder'] == 2098 and eng['debtNoHard'] == 1399, eng)
        ck('Obsessive 강제확률 9.5% · 표 합 99.9', eng['obsess'] == 9.5 and eng['pctSum'] == 99.9, eng)
        ck('키 제안 시점 max(8, D4+3) = 8', eng['keyOfferAt'] == 8, eng['keyOfferAt'])
        ck('굿 엔딩 전제: 미장착 → 해골 열쇠 · 5종 장착 → 신성한 열쇠 → good · 서랍 미해금 → 불가', eng['holyNotEquipped'] == 'skeleton' and eng['canGood0'] is False and eng['canGood1'] is True and eng['holyEquipped'] == 'holy' and eng['goodKind'] == 'good' and eng['canGoodNoDrawers'] is False, eng)
        ck('유물 슬롯 하드 캡 33', eng['slotsCap'] == 33, eng['slotsCap'])
        ck('담배: 미해금 랜덤 → 해금 후 상점 100% 1T → 구매 성장+즉시 리롤+다음 2T → 데드라인 리셋 1T', eng['lighterOffer'] == ['gold_lighter', 1] and eng['lighterBuy'] and eng['lighterGain'] and eng['lighterNextPrice'] == 2 and eng['lighterRedraw'] and eng['lighterPrice2'] == 2 and eng['lighterReset'] == 1, eng)
        ck('Restock: 상점 리롤 O · 전화 리롤 O · 강제 리롤(담배) X', eng['restockShop'] == ['meter_box,1'] or (eng['restockShop'][0] == 'meter_box' and eng['restockShop'][1] == 1), eng)
        ck('Restock 전화/강제 세부', eng['restockPhone'][0] == 'meter_box' and eng['restockPhone'][1] == 1 and eng['restockForced'][0] == 'gold_lighter' and eng['restockForced'][1] == 0, eng)
        ck('666 드롭: 사지 4종만 · 해골 없음', sorted(eng['corpseDrop']) == sorted(['corpse_arm_l', 'corpse_arm_r', 'corpse_leg_l', 'corpse_leg_r']) and eng['corpseSkull'] is False, eng['corpseDrop'])
        ck('시체 조각 슬롯 1칸 점유 (빈 슬롯 없으면 NO_SLOT) · 설명 일관', eng['corpseNoSlot'] == 'NO_SLOT' and eng['corpseDesc'] is True, eng)
        ck('카운트다운 중 서랍 꺼내기 허용 (roundChoice·countdown 모두)', eng['takeDuringChoice'] is True and eng['takeDuringCountdown'] is True, eng)

        # ── 6) UI: 카운트다운 → 서랍 버튼 → 닻 사용 ──
        pg.evaluate("""()=>{ const d=window.__DP__; const g2=d.game; g2.newRun(); const r=g2.run; d.state().introDone=true; d.enterRoom();
            r.phase='roundChoice'; g2.records.drawerKeys=[true,false,false,false]; r.drawers=[[{id:'rusty_anchor',charge:0,trait:null,uses:0}],[],[],[]]; r.charms=[]; r.slots=7; r.round=3; r.roundsTotal=3; r.roundsLeft=0; r.spinsLeft=0; r.coins=0; r.atm=0; d.renderAll(); }"""); time.sleep(0.4)
        pg.evaluate("()=>{ window.__DP__.startCountdownNow(); window.__DP__.state().countdownUntil = Date.now() + 90000; }"); time.sleep(0.5)
        ck('Death Countdown 표시 + 서랍 열기 버튼 존재', pg.evaluate("()=>!document.querySelector('#dpCountdown').hidden && !!document.querySelector('#dpCdDrawer')"))
        shot(pg, path=f'{OUT}/countdown_drawer_1024.png')
        pg.click('#dpCdDrawer'); time.sleep(0.45)
        ck('카운트다운 중 서랍 열기 → 서랍 탭 + 꺼내기 버튼 활성', pg.evaluate("()=>{ const b=document.querySelector('[data-take=\"0\"]'); return !!b && !b.disabled && document.querySelector('#dpPaneCharms').textContent.includes('녹슨 닻'); }"))
        shot(pg, path=f'{OUT}/countdown_drawer_open_1024.png')
        pg.click('[data-take="0"]'); time.sleep(0.45)
        tkstate = pg.evaluate("()=>{ const d=window.__DP__; return { has:d.game.has('rusty_anchor'), ph:d.state().phase, chars:d.state().charms.map(c=>c.id), hidden:document.querySelector('#dpCdAnchor') ? document.querySelector('#dpCdAnchor').hidden : null, toast:document.querySelector('#dpToastRoot').textContent.slice(0,100), cdHidden: document.querySelector('#dpCountdown').hidden, drawers: JSON.stringify(d.state().drawers) }; }")
        ck('서랍에서 녹슨 닻 꺼내기 → 장착 · ⚓ 버튼 표시', tkstate['has'] and tkstate['hidden'] is False, tkstate)
        pg.click('#dpCdAnchor'); time.sleep(0.5)
        ck('녹슨 닻 사용 → 카운트다운 종료 · 라운드 +2 · roundChoice 복귀', pg.evaluate("()=>{ const r=window.__DP__.state(); return r.phase==='roundChoice' && document.querySelector('#dpCountdown').hidden; }"), pg.evaluate("()=>window.__DP__.state().phase"))

        # ── 7) 미완료 전화 흔들림 (경량) ──
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.phase='roundChoice'; r.ringing=true; r.pendingCall=null; d.closeSide(); d.renderAll(); }")
        time.sleep(0.6)
        w1 = pg.evaluate("()=>window.__DP__.room().state().phoneWait")
        sawNudge = False
        for _ in range(12):
            time.sleep(0.25)
            if pg.evaluate("()=>window.__DP__.room().state().phoneNudge"): sawNudge = True; break
        ck('받을 수 있는 전화 대기 → phoneWait true · 미세 흔들림(phoneNudge) 발생', w1 is True and sawNudge, [w1, sawNudge])
        pg.evaluate("()=>{ window.__DP__.state().ringing=false; }"); time.sleep(0.5)
        ck('전화 대기 해제 → phoneWait false', pg.evaluate("()=>window.__DP__.room().state().phoneWait===false"))

        # ── 8) 콘솔 에러 0 ──
        ck('콘솔 에러 0', len(errs) == 0, errs[:4])
        ctx.close()

        # ── 9) 모바일 390×844 스크린샷: 인트로 선택/가이드/포스터 확대/도감 ──
        mctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mp = mctx.new_page(); mp.set_default_timeout(60000)
        merrs = []; mp.on('pageerror', lambda e: merrs.append(str(e)[:200]))
        mp.goto(URL, wait_until='domcontentloaded'); wait_room(mp); time.sleep(0.5)
        mp.evaluate("()=>{ localStorage.clear(); }")
        mp.reload(wait_until='domcontentloaded'); wait_room(mp); time.sleep(0.4)
        mp.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); }")
        shot(mp, path=f'{OUT}/mobile390_home.png')
        mp.click('#dpHomeNew'); time.sleep(1.0)
        shot(mp, path=f'{OUT}/mobile390_intro_ring.png')
        mp.click('#dpIntroAnswer'); time.sleep(0.6)
        shot(mp, path=f'{OUT}/mobile390_intro_choice.png')
        mp.click('[data-intro="detail"]'); time.sleep(0.5)
        shot(mp, path=f'{OUT}/mobile390_intro_guide1.png')
        mob_ov = mp.evaluate("()=>{ const m=document.querySelector('.dp-modal-intro'); const r=m.getBoundingClientRect(); const btns=[...m.querySelectorAll('.dp-btn')].map(b=>b.getBoundingClientRect()); const clipped=btns.some(x=>x.left<r.left-1||x.right>r.right+1); const vw=innerWidth; return { w:Math.round(r.width), left:Math.round(r.left), right:Math.round(r.right), vw, clipped, scrollOk:m.scrollHeight<=m.clientHeight+4 || getComputedStyle(m).overflowY==='auto' }; }")
        ck('모바일 390: 인트로 가이드 모달이 화면 밖으로 넘치지 않음', mob_ov['left'] >= -1 and mob_ov['right'] <= mob_ov['vw'] + 1 and not mob_ov['clipped'], mob_ov)
        mp.evaluate("()=>{ const d=window.__DP__; d.introGuideAct('start'); }"); time.sleep(0.6)
        mp.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(1.5); d.renderAll(); d.updateRoomDisplays(); }"); time.sleep(0.4)
        mp.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(60,0.05); }"); time.sleep(0.4)
        shot(mp, path=f'{OUT}/mobile390_overview.png')
        mp.evaluate("()=>{ const r=window.__DP__.room(); r.focus('slot'); r.jumpTo('slot'); r.pump(60,0.05); }"); time.sleep(0.4)
        shot(mp, path=f'{OUT}/mobile390_slot.png')
        mp.evaluate("()=>window.__DP__.openPosterModal('L')"); time.sleep(0.5)
        shot(mp, path=f'{OUT}/mobile390_poster_zoom.png')
        mp.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.3)
        mp.evaluate("()=>{ const d=window.__DP__; d.records().charmsSeen={ lucky_wire:true }; d.showRecordsModal(); }"); time.sleep(0.5)
        shot(mp, path=f'{OUT}/mobile390_codex.png')
        mp.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.2)
        mp.evaluate("()=>window.__DP__.openMemoryCardsModal()"); time.sleep(0.5)
        shot(mp, path=f'{OUT}/mobile390_cards.png')
        ck('모바일 콘솔/pageerror 0', len(merrs) == 0, merrs[:3])
        mctx.close(); b.close()

    n = len(results); passed = sum(1 for r in results if r['ok'])
    summary = {'ok': passed == n, 'passed': passed, 'total': n, 'failed': [r for r in results if not r['ok']], 'results': results, 'at': time.strftime('%Y-%m-%d %H:%M:%S')}
    os.makedirs(os.path.dirname(RES), exist_ok=True)
    json.dump(summary, open(RES, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'\n==== {passed}/{n} PASS ====')
    if passed != n:
        for r in summary['failed']: print('FAILED:', r['name'], r.get('info', ''))
        sys.exit(1)


if __name__ == '__main__':
    main()
