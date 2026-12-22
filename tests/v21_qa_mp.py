# BUCKSHOT ROULETTE v2.1 — MULTIPLAYER QA GATE: 2-tab room list auto-appear + guest join + 4P seated table
import os, sys, threading, http.server, socketserver, functools, json, time
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = 8984; OUT = '/workspace/bluff-club/tests/tmp'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'
FAILS = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + ((' :: ' + str(extra)[:300]) if extra != '' else ''), flush=True)
    if not cond: FAILS.append(name)
def dbg(pg): return pg.evaluate("window.__bluff.getView() ? window.__bluff.getView().debug() : null")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctxA = b.new_context(viewport={'width': 1024, 'height': 768}); A = ctxA.new_page(); A.set_default_timeout(25000)
    # second tab in the SAME browser context (net=local uses localStorage room registry + BroadcastChannel across tabs)
    B = ctxA.new_page(); B.set_default_timeout(25000)
    ctxB = ctxA
    errsA, errsB = [], []
    for pg, errs, tag in ((A, errsA, 'A'), (B, errsB, 'B')):
        pg.on('pageerror', lambda e, errs=errs, tag=tag: (errs.append('PAGEERR ' + str(e)[:300]), print(f'!! {tag} PAGEERR', str(e)[:300], flush=True)))
        pg.on('console', lambda m, errs=errs, tag=tag: (errs.append('CON ' + m.text[:300]), print(f'!! {tag} CON-ERR', m.text[:200], flush=True)) if m.type == 'error' else None)
        pg.add_init_script("localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.1'); window.__BLUFF_QA__={skippedGlide:true, speed:1, noCloudPush:true};")
    try:
        # ---------- HOST creates 4P room (bots fill ON) ----------
        A.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
        A.wait_for_selector('.me-gtile', timeout=20000); A.wait_for_timeout(500)
        A.click('[data-act="pick-game"][data-game="buckshot"]'); A.wait_for_timeout(200)
        A.click('[data-act="pick-max"][data-v="4"]'); A.wait_for_timeout(200)
        A.click('[data-act="pick-bots"][data-v="1"]'); A.wait_for_timeout(200)
        A.click('[data-act="create"]'); A.wait_for_selector('.room-wrap', timeout=15000); A.wait_for_timeout(500)
        code = A.locator('#roomCodeText').text_content().strip()
        print('host room code:', code, flush=True)
        # ---------- GUEST opens #/multi and waits for the room to APPEAR AUTOMATICALLY (no refresh click) ----------
        B.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
        B.wait_for_selector('.me-gtile', timeout=20000)
        t0 = time.time()
        appeared = False
        try:
            B.wait_for_selector(f'.me-room[data-code="{code}"]', timeout=8000)
            appeared = True
        except Exception:
            pass
        print('room appeared on guest list after', round(time.time() - t0, 1), 's →', appeared, flush=True)
        B.wait_for_timeout(400)
        B.screenshot(path=f'{OUT}/v21-qa-mp-rooms.png')
        room_txt = B.evaluate("(document.querySelector('.me-room') || {}).textContent || ''")
        check('newly created room automatically appears in the room list on the other tab (no manual refresh)', appeared and code in room_txt, room_txt[:120])
        # ---------- GUEST joins by tapping the room in the list ----------
        if appeared:
            B.click(f'[data-act="join-room"][data-code="{code}"]')
        B.wait_for_selector('.room-wrap', timeout=15000); B.wait_for_timeout(400)
        B.screenshot(path=f'{OUT}/v21-qa-mp-room-lobby.png')
        A.wait_for_function("(() => { const r = window.__bluff.net.getRoom(); return r && Object.keys(r.players || {}).length >= 2; })()", timeout=12000)
        n_players = A.evaluate("(() => { const r = window.__bluff.net.getRoom(); return Object.keys(r.players || {}).length; })()")
        print('players in room after guest join:', n_players, flush=True)
        check('guest joined cleanly via room list (host sees 2 players)', n_players >= 2, n_players)
        # guest READY → host START
        try:
            B.click('[data-act="ready"]', timeout=5000); B.wait_for_timeout(400)
        except Exception as e:
            print('ready click err', str(e)[:120], flush=True)
        A.wait_for_function("(() => { const r = window.__bluff.net.getRoom(); if (!r) return false; return Object.values(r.players || {}).filter(p => !p.isHost).every(p => p.ready); })()", timeout=12000)
        A.wait_for_timeout(300)
        A.click('[data-act="start"]')
        A.wait_for_function("window.__bluff.getView() && window.__bluff.getView().name === 'buckshot-mp'", timeout=15000)
        B.wait_for_function("window.__bluff.getView() && window.__bluff.getView().name === 'buckshot-mp'", timeout=15000)
        A.evaluate("window.__BLUFF_QA__.speed = 0.4"); B.evaluate("window.__BLUFF_QA__.speed = 0.4")
        # wait for the 4P round table scene to be ready and the match to be in play
        A.wait_for_function("(() => { const v = window.__bluff.getView(); const d = v && v.debug && v.debug(); return d && d.state && d.state.phase === 'play' && d.scene3d && d.scene3d.ready === true; })()", timeout=45000, polling=150)
        B.wait_for_function("(() => { const v = window.__bluff.getView(); const d = v && v.debug && v.debug(); return d && d.state && d.state.phase === 'play'; })()", timeout=30000)
        A.wait_for_timeout(3200)  # let the seated camera + labels settle
        B.screenshot(path=f'{OUT}/v21-qa-mp-4p-guest.png')
        A.screenshot(path=f'{OUT}/v21-qa-mp-4p.png')
        # ---------- assertions on host A ----------
        mp = A.evaluate("""() => {
          const v = window.__bluff.getView(); const d = v.debug(); const st = d.state || {};
          const s = (window.__BS_SCENES__ || []).at(-1);
          const seats = (st.seats || []).map(x => x.name || x.id);
          const camp = s && s.camera ? s.camera.position.toArray().map(n => +n.toFixed(2)) : null;
          const rd = s && s.roundDisplays ? s.roundDisplays.map(x => ({ p: x.mesh.position.toArray().map(n => +n.toFixed(2)), vis: x.mesh.visible })) : [];
          const trays = s && s.trayGroups ? s.trayGroups.map(g => +Math.hypot(g.position.x, g.position.z).toFixed(2)) : [];
          const shells = (s && (s.shellBarItems || []).length ? s.shellBarItems : []).map(x => { const bx = new (s.camera.position.constructor)(); return 0; });
          const shellSizes = [];
          if (s && s.shellBarItems) s.shellBarItems.forEach(x => { x.updateMatrixWorld(true); let mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9]; x.traverse(o=>{ if(!o.isMesh) return; if(!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb=o.geometry.boundingBox; const e=o.matrixWorld.elements; for(const X of [bb.min.x,bb.max.x]) for(const Y of [bb.min.y,bb.max.y]) for(const Z of [bb.min.z,bb.max.z]) { const wx=e[0]*X+e[4]*Y+e[8]*Z+e[12], wy=e[1]*X+e[5]*Y+e[9]*Z+e[13], wz=e[2]*X+e[6]*Y+e[10]*Z+e[14]; mn=[Math.min(mn[0],wx),Math.min(mn[1],wy),Math.min(mn[2],wz)]; mx=[Math.max(mx[0],wx),Math.max(mx[1],wy),Math.max(mx[2],wz)]; } }); shellSizes.push(+Math.max(mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]).toFixed(3)); });
          const labels = [...document.querySelectorAll('.bs3d-seatlabel')].map(e => ({ t: (e.textContent || '').replace(/\\s+/g,' ').trim().slice(0, 24), cls: e.className }));
          const cue = (document.querySelector('#mpBsTurnCue') || {}).textContent || '';
          const seatCount = s && s.seats ? s.seats.length : 0;
          const roundTableVisible = !!(s && s.roundTable && s.roundTable.visible);
          // ceiling plank check: any visible mesh with big flat area hanging low (y between 1.3 and 2.6) above the table centre
          let lowPlank = null;
          if (s) s.scene.traverse(o => { if (!o.isMesh || !s._isVisibleChain(o)) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; const szx = bb.max.x-bb.min.x, szy = bb.max.y-bb.min.y, szz = bb.max.z-bb.min.z; const wp = o.getWorldPosition(s.gunPivot.position.clone()); if (szx > 0.8 && szz > 0.5 && szy < 0.2 && wp.y > 1.3 && wp.y < 2.6 && Math.abs(wp.x) < 1 && Math.abs(wp.z) < 1) lowPlank = { y: +wp.y.toFixed(2), sx: +szx.toFixed(2), sz: +szz.toFixed(2) }; });
          return { seats, seatCount, roundTableVisible, camp, lookAt: s && s.camLookTarget ? s.camLookTarget.toArray().map(n => +n.toFixed(2)) : null,
                   rd, trays, shellSizes, labels, cue, lowPlank, maxPlayers: st.maxPlayers, phase: st.phase,
                   ceilingObjs: s ? s.scene.children.filter(c => c.visible && c.position && c.position.y > 1.2 && c.position.y < 3.2).map(c => (c.name || c.type) + '@' + c.position.y.toFixed(1)).slice(0, 8) : [] };
        }""")
        print('MP scene:', json.dumps(mp, ensure_ascii=False)[:1200], flush=True)
        check('4P match seated: 4 seats at the round table', mp['seatCount'] == 4 and mp['roundTableVisible'], (mp['seatCount'], mp['seats']))
        check('4P seated 1st-person eye-level camera (cam y≈1.3, z≥2.4)', mp['camp'] and 1.1 <= mp['camp'][1] <= 1.5 and mp['camp'][2] >= 2.4, mp['camp'])
        check('NO low ceiling plank blocking the top/mask', mp['lowPlank'] is None, mp['lowPlank'])
        check('compact ⚡ HP panels sit OUTSIDE the item trays (roundDisplays at 1.335 rim, trays < 1.3)',
              len(mp['rd']) == 4 and all(max(abs(r['p'][0]), abs(r['p'][2])) >= 1.3 for r in mp['rd']) and all(t < 1.3 for t in mp['trays']),
              (mp['rd'], mp['trays'][:6]))
        check('overhead nickname labels render (name + ⚡ HP) for all opponents', len(mp['labels']) == 3 and all('⚡' in l['t'] or '탈락' in l['t'] for l in mp['labels']), mp['labels'])
        # take one shot from the host: tap shotgun → aim labels → pick an opponent → turn passes → ▶ indicator on that seat label
        def mp_click_gun(pg):
            p = pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const r=s.renderer.domElement.getBoundingClientRect(); const v = s.gunHit.getWorldPosition(s.gunPivot.position.clone()); v.project(s.camera); return {x:r.left+(v.x*0.5+0.5)*r.width, y:r.top+(-v.y*0.5+0.5)*r.height}; }""")
            pg.mouse.move(p['x'], p['y']); pg.wait_for_timeout(150); pg.mouse.click(p['x'], p['y'])
        mp_click_gun(A)
        A.wait_for_function("[...document.querySelectorAll('.aim-label')].length > 0", timeout=8000, polling=80)
        A.wait_for_timeout(800)
        tgt = A.evaluate("(() => { const e=[...document.querySelectorAll('.aim-label')].find(x => x.getAttribute('data-aim-target') !== 'self'); if(!e) return null; const r=e.getBoundingClientRect(); return { id: e.getAttribute('data-aim-target'), x: r.x+r.width/2, y: r.y+r.height/2 }; })()")
        print('mp aim target:', tgt, flush=True)
        if tgt:
            A.mouse.click(tgt['x'], tgt['y'])
        try:
            A.wait_for_function("(() => { const d=window.__bluff.getView().debug(); const st=d.state||{}; return st.turn && st.turn !== window.__BLUFF_ME_PID__; })()".replace('window.__BLUFF_ME_PID__', '"' + str(A.evaluate('window.__bluff.getView().debug().pid')) + '"'), timeout=25000, polling=150)
        except Exception as _e:
            print('turn did not pass:', str(_e)[:120], flush=True)
        A.wait_for_timeout(700)
        labels2 = A.evaluate("[...document.querySelectorAll('.bs3d-seatlabel')].map(e => ({ t: (e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,24), cls: e.className }))")
        print('labels after shot:', labels2, flush=True)
        check('overhead ▶ turn indicator highlights the active opponent seat', any('▶' in l['t'] and 'active' in l['cls'] for l in labels2), labels2)
        A.screenshot(path=f'{OUT}/v21-qa-mp-4p-turn.png')
        check('bottom 1-line turn cue shown', len(mp['cue'].strip()) > 0 and '\n' not in mp['cue'].strip(), mp['cue'])
        check('multiplayer shells normalized to ~0.12 m', len(mp['shellSizes']) == 0 or all(0.08 <= sh <= 0.16 for sh in mp['shellSizes']), mp['shellSizes'])
        # ---------- room chat ----------
        A.evaluate("(() => { const dr=document.querySelector('#mpBsChat'); if (dr && !dr.classList.contains('open')) document.querySelector('.gbar-chat').click(); })()"); A.wait_for_timeout(500)
        A.fill('#mpChatInput', 'QA 채팅 테스트!'); A.press('#mpChatInput', 'Enter'); A.wait_for_timeout(900)
        got = B.evaluate("(() => { const st = window.__bluff.getView().debug().state || {}; return (st.chat || []).map(m => (m.name||'') + ':' + (m.text||'')).join(' | '); })()")
        B.evaluate("(() => { const dr=document.querySelector('#mpBsChat'); if (dr && !dr.classList.contains('open')) document.querySelector('.gbar-chat').click(); })()"); B.wait_for_timeout(600)
        logtxt = B.evaluate("(document.querySelector('#mpChatLog') || {}).textContent || ''")
        print('guest chat state:', got[:120], '| log:', logtxt[:120], flush=True)
        check('room chat works: guest receives host message & drawer shows it', 'QA 채팅 테스트!' in got and 'QA 채팅 테스트!' in logtxt, (got[:80], logtxt[:80]))
        B.fill('#mpChatInput', 'ㅋㅋ 잘된다'); B.press('#mpChatInput', 'Enter'); B.wait_for_timeout(900)
        gotA = A.evaluate("(() => { const st = window.__bluff.getView().debug().state || {}; return (st.chat || []).map(m => (m.text||'')).join('|'); })()")
        check('room chat works both ways (host sees guest reply)', 'ㅋㅋ 잘된다' in gotA, gotA[:100])
        A.screenshot(path=f'{OUT}/v21-qa-mp-4p-chat.png')
        # ---------- console errors ----------
        realA = [e for e in errsA if 'WEBGL' not in e]
        realB = [e for e in errsB if 'WEBGL' not in e]
        check('zero console/page errors (host + guest)', len(realA) == 0 and len(realB) == 0, (realA[:3], realB[:3]))
    except Exception as e:
        import traceback; traceback.print_exc()
        FAILS.append('exception: ' + str(e)[:100])
    finally:
        ctxA.close(); ctxB.close(); b.close()
srv.shutdown()
print('\nRESULT[mp]:', 'ALL PASS' if not FAILS else ('FAILS: ' + ', '.join(FAILS)), flush=True)
sys.exit(1 if FAILS else 0)
