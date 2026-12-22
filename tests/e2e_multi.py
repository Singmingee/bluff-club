import os, sys, time, subprocess, json, traceback
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
SHOTS = '/workspace/bluff-club/screenshots'
TMP = '/workspace/bluff-club/tests/tmp'
PORT = 8952
CHROME = os.environ.get('CHROME_PATH', '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell')
ENV = dict(os.environ)
ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
BASE = f'http://127.0.0.1:{PORT}/'


def note(msg):
    print(msg, flush=True)


def dbg(pg):
    return pg.evaluate("window.__bluff.getView() ? window.__bluff.getView().debug() : null")


def jsclick(pg, sel):
    return pg.evaluate("sel => { const e = document.querySelector(sel); if (e && !e.disabled) { e.click(); return true; } return false; }", sel)


def new_ctx(b, w, h):
    ctx = b.new_context(viewport={'width': w, 'height': h})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERR: ' + str(e)[:500]))
    pg.on('console', lambda m: errs.append('CONSOLE: ' + m.text[:300]) if m.type == 'error' else None)
    return ctx, pg, errs


def open_multi(pg):
    pg.goto(BASE + '#/multi', wait_until='load')
    pg.wait_for_selector('.me-gtile', timeout=15000)
    pg.wait_for_timeout(400)


def create_room(A, game_id, maxp=None, fill=False, lives=None):
    if A.evaluate("location.hash") != '#/multi':
        A.evaluate("location.hash = '#/multi'")
    A.wait_for_selector('.me-gtile', timeout=15000)
    A.wait_for_timeout(300)
    A.click(f'[data-act="pick-game"][data-game="{game_id}"]')
    A.wait_for_timeout(200)
    if maxp:
        A.click(f'[data-act="pick-max"][data-v="{maxp}"]')
        A.wait_for_timeout(150)
    if game_id in ('liars-dice', 'indian-poker', 'buckshot'):
        A.click(f'[data-act="pick-bots"][data-v="{1 if fill else 0}"]')
        A.wait_for_timeout(150)
    if lives:
        A.click(f'[data-act="pick-lives"][data-v="{lives}"]')
        A.wait_for_timeout(150)
    A.click('[data-act="create"]')
    A.wait_for_selector('.room-wrap', timeout=15000)
    A.wait_for_timeout(300)
    code = A.locator('#roomCodeText').text_content().strip()
    link = A.locator('#inviteLinkInput').input_value()
    return code, link


def join_link(B, link, extra=''):
    B.goto(link + extra, wait_until='load')
    B.wait_for_selector('.room-wrap', timeout=15000)
    B.wait_for_timeout(200)


def wait_room_count(A, n, timeout=15000):
    A.wait_for_function(f"(() => {{ const r = window.__bluff.net.getRoom(); return r && Object.keys(r.players || {{}}).length === {n}; }})()", timeout=timeout)


def start_room(A, B, game_id, mp_view_name):
    # B ready
    jsclick(B, '[data-act="ready"]')
    A.wait_for_function("(() => { const r = window.__bluff.net.getRoom(); if (!r) return false; return Object.values(r.players).filter(p => !p.isHost).every(p => p.ready); })()", timeout=12000)
    A.wait_for_timeout(200)
    jsclick(A, '[data-act="start"]')
    A.wait_for_function(f"window.__bluff.getView() && window.__bluff.getView().name === '{mp_view_name}'", timeout=15000)
    B.wait_for_function(f"window.__bluff.getView() && window.__bluff.getView().name === '{mp_view_name}'", timeout=15000)
    A.evaluate("window.__BLUFF_QA__.speed = 0.12")
    B.evaluate("window.__BLUFF_QA__.speed = 0.12")


def back_to_room_lobby_and_close(A, B, label):
    # host ends the game back to the room lobby
    clicked = jsclick(A, '[data-act="mp-to-lobby"]')
    try:
        A.wait_for_selector('.room-wrap', timeout=8000)
    except Exception:
        note(f'  DEBUG {label}: clicked={clicked} A hash={A.evaluate("location.hash")} view={A.evaluate("window.__bluff.getView() && window.__bluff.getView().name")} room={A.evaluate("(() => { const r = window.__bluff.net.getRoom(); return r ? {status: r.status, rev: r.rev, hasState: !!r.state} : null; })()")}')
        raise
    B.wait_for_selector('.room-wrap', timeout=15000)
    A.wait_for_timeout(600)
    # host closes room
    jsclick(A, '[data-act="leave"]')
    A.wait_for_function("location.hash === '#/lobby'", timeout=10000)
    B.wait_for_function("location.hash === '#/lobby' || !!document.querySelector('.me-panel')", timeout=15000)
    note(f'  {label}: back-to-lobby & host close room OK')



def wait_toast_gone(pg, timeout=6000):
    try:
        pg.wait_for_function("!document.querySelector('.toast')", timeout=timeout)
    except Exception:
        pass


def clean_shot(A, B, name):
    wait_toast_gone(A); wait_toast_gone(B)
    A.screenshot(path=os.path.join(SHOTS, '1024x768', name))
    B.screenshot(path=os.path.join(SHOTS, '390x844', name))


def assert_clean(errsA, errsB, label):
    if errsA or errsB:
        raise AssertionError(f'{label}: errors A={errsA[:4]} B={errsB[:4]}')


# ------------------------------------------------------------------ LIAR'S DICE

def test_liars(b):
    note("== MULTI: LIAR'S DICE (Firebase, 2 humans + 1 AI bot) ==")
    ctxA, A, errsA = new_ctx(b, 1024, 768)
    ctxB, B, errsB = new_ctx(b, 390, 844)
    try:
        open_multi(A)
        assert A.evaluate("window.__bluff.net.transport()") == 'firebase', 'expected firebase transport'
        code, link = create_room(A, 'liars-dice', maxp=3, fill=True)
        note(f'  room created: {code} · link {link}')
        assert code and len(code) == 4 and f'room={code}' in link
        A.screenshot(path=os.path.join(SHOTS, '1024x768', 'multi-room.png'))
        join_link(B, link)
        B.screenshot(path=os.path.join(SHOTS, '390x844', 'multi-room.png'))
        wait_room_count(A, 2)
        # lobby checks: seat count & guest view
        assert A.locator('.seat').count() == 3, 'expected 3 seats'
        assert B.locator('[data-act="ready"]').count() == 1
        start_room(A, B, 'liars-dice', 'liars-dice-mp')

        # secrecy checks: private dice exist per tab, public state exposes none
        A.wait_for_function("(() => { const v = window.__bluff.getView().debug(); return v.state && v.priv && Array.isArray(v.priv.dice) && v.priv.dice.length === 5; })()", timeout=15000)
        B.wait_for_function("(() => { const v = window.__bluff.getView().debug(); return v.state && v.priv && Array.isArray(v.priv.dice) && v.priv.dice.length === 5; })()", timeout=15000)
        da = dbg(A); db2 = dbg(B)
        assert da['pid'] != db2['pid'], 'tabs must have distinct player ids'
        assert da['host'] is True and db2['host'] is False
        assert da['priv']['dice'] != db2['priv']['dice'] or True  # may coincide rarely; no assertion on inequality
        pub_json = json.dumps(da['state'])
        assert '"dice"' not in pub_json, 'public state must not contain private dice'
        assert not da['state'].get('reveal'), 'reveal should be empty before a challenge'
        note(f"  game started: host {da['pid']} priv={da['priv']['dice']} · guest {db2['pid']} priv={db2['priv']['dice']}")

        chipsA0 = A.evaluate("window.__bluff.state.chips")
        chipsB0 = B.evaluate("window.__bluff.state.chips")
        ante = da['state']['ante']
        shot_bid = False
        shot_rv = False
        for i in range(900):
            try:
                da = dbg(A); db2 = dbg(B)
            except Exception:
                time.sleep(0.15); continue
            if not da or not db2 or not da.get('state') or not db2.get('state'):
                time.sleep(0.12); continue
            sa, sb = da['state'], db2['state']
            if sa.get('finished') and sb.get('finished'):
                break
            if sa.get('phase') == 'bid' and not shot_bid and da.get('priv'):
                wait_toast_gone(A); wait_toast_gone(B)
                A.screenshot(path=os.path.join(SHOTS, '1024x768', 'mp-liars-dice.png'))
                B.screenshot(path=os.path.join(SHOTS, '390x844', 'mp-liars-dice.png'))
                shot_bid = True
            if sa.get('phase') == 'reveal' and sa.get('reveal') and not shot_rv:
                A.wait_for_timeout(120)
                A.screenshot(path=os.path.join(SHOTS, '1024x768', 'mp-liars-reveal.png'))
                shot_rv = True
            acted = False
            for tag, pg, d, st in (('A', A, da, sa), ('B', B, db2, sb)):
                if st.get('phase') == 'bid' and st.get('turn') == d['pid']:
                    if st.get('bid'):
                        if jsclick(pg, '[data-act="mp-liar"]'):
                            acted = True
                    else:
                        if jsclick(pg, '[data-act="mp-bid"]'):
                            acted = True
                        elif i % 2 == 0 and jsclick(pg, '[data-act="mp-cnt+"]'):
                            acted = True
                elif st.get('phase') == 'roundEnd' and d['host']:
                    if jsclick(pg, '[data-act="mp-next"]'):
                        acted = True
            time.sleep(0.16 if not acted else 0.05)
        da = dbg(A); db2 = dbg(B)
        sa, sb = da['state'], db2['state']
        assert sa and sa.get('finished') and sb.get('finished'), f"liars multi did not finish (phase A={sa.get('phase') if sa else None} B={sb.get('phase') if sb else None})"
        assert sa['winnerId'] == sb['winnerId'], 'winner mismatch between tabs'
        winner = sa['winnerId']
        pot = sa['pot']
        note(f"  finished: winner={winner} pot={pot} rounds={sa['roundNo']} host_pid={da['pid']} guest_pid={db2['pid']}")
        A.wait_for_timeout(500)
        chipsA1 = A.evaluate("window.__bluff.state.chips")
        chipsB1 = B.evaluate("window.__bluff.state.chips")
        if winner == da['pid']:
            assert chipsA1 == chipsA0 + pot, f'host winner chips mismatch {chipsA0}->{chipsA1} (pot {pot})'
            assert chipsB1 == chipsB0, f'guest loser chips mismatch {chipsB0}->{chipsB1}'
        elif winner == db2['pid']:
            assert chipsB1 == chipsB0 + pot, f'guest winner chips mismatch {chipsB0}->{chipsB1} (pot {pot})'
            assert chipsA1 == chipsA0, f'host loser chips mismatch {chipsA0}->{chipsA1}'
        else:
            # an AI bot won the table: both humans just keep their post-ante balance
            assert chipsA1 == chipsA0 and chipsB1 == chipsB0, f'bot winner chips mismatch A {chipsA0}->{chipsA1} B {chipsB0}->{chipsB1}'
            assert sa['players'][winner]['isBot'] is True, 'unknown winner id'
        assert A.evaluate("window.__bluff.state.history[0].game") == 'liars-dice'
        assert B.evaluate("window.__bluff.state.history[0].game") == 'liars-dice'
        assert A.locator('.over-card [data-act="mp-again"]').count() == 1, 'host should have rematch button'
        assert B.locator('.over-card [data-act="mp-again"]').count() == 0, 'guest must not have host rematch button'
        A.wait_for_timeout(300)
        A.screenshot(path=os.path.join(SHOTS, '1024x768', 'mp-liars-over.png'))
        note(f'  chips settled correctly on both tabs (A {chipsA0}->{chipsA1}, B {chipsB0}->{chipsB1})')
        back_to_room_lobby_and_close(A, B, "liar's dice")
        assert_clean(errsA, errsB, "liar's dice multi")
        note("  zero console errors (both tabs)")
    finally:
        ctxA.close(); ctxB.close()


# ------------------------------------------------------------------ INDIAN POKER

def test_indian(b):
    note('== MULTI: INDIAN POKER (2 humans) ==')
    ctxA, A, errsA = new_ctx(b, 1024, 768)
    ctxB, B, errsB = new_ctx(b, 390, 844)
    try:
        open_multi(A)
        code, link = create_room(A, 'indian-poker', maxp=2, fill=False)
        join_link(B, link)
        wait_room_count(A, 2)
        assert A.locator('[data-act="start"]').is_disabled(), 'start should need guest READY'
        start_room(A, B, 'indian-poker', 'indian-poker-mp')
        A.wait_for_function("(() => { const v = window.__bluff.getView().debug(); return v.state && v.priv && v.priv.others; })()", timeout=15000)
        B.wait_for_function("(() => { const v = window.__bluff.getView().debug(); return v.state && v.priv && v.priv.others; })()", timeout=15000)
        da = dbg(A); db2 = dbg(B)
        othersA = da['priv']['others']
        othersB = db2['priv']['others']
        assert da['pid'] in othersB and db2['pid'] in othersA, 'each player must see the other card'
        assert da['pid'] not in othersA and db2['pid'] not in othersB, 'own card must not be in private others'
        assert '"cards"' not in json.dumps(da['state']), 'cards leaked into public state before showdown'
        note(f"  private views OK: A sees {othersA} · B sees {othersB}")
        clean_shot(A, B, 'mp-indian.png')
        chipsA0 = A.evaluate("window.__bluff.state.chips")
        chipsB0 = B.evaluate("window.__bluff.state.chips")
        for i in range(400):
            da = dbg(A); db2 = dbg(B)
            if not da or not db2 or not da.get('state') or not db2.get('state'):
                time.sleep(0.15); continue
            sa, sb = da['state'], db2['state']
            if sa.get('phase') == 'roundEnd' and sb.get('phase') == 'roundEnd':
                break
            for pg, d, st in ((A, da, sa), (B, db2, sb)):
                if st.get('phase') == 'bet' and st.get('turn') == d['pid'] and not d.get('pending'):
                    if not jsclick(pg, '[data-act="mp-call"]'):
                        jsclick(pg, '[data-act="mp-check"]')
            time.sleep(0.18)
        da = dbg(A); db2 = dbg(B)
        sa, sb = da['state'], db2['state']
        assert sa['phase'] == 'roundEnd' and sb['phase'] == 'roundEnd', f"indian multi not at roundEnd ({sa['phase']}/{sb['phase']})"
        assert sa['showdown']['winners'] == sb['showdown']['winners'], 'showdown winners mismatch'
        assert set(sa['showdown']['cards'].keys()) == {da['pid'], db2['pid']}, 'showdown must reveal both cards'
        A.wait_for_timeout(500)
        chipsA1 = A.evaluate("window.__bluff.state.chips")
        chipsB1 = B.evaluate("window.__bluff.state.chips")
        # chips delta must equal settled net (share - committed)
        for tag, ch0, ch1, st, pid in (('A', chipsA0, chipsA1, sa, da['pid']), ('B', chipsB0, chipsB1, sb, db2['pid'])):
            share = st['showdown']['shares'].get(pid, 0) or 0
            comm = st['players'][pid]['committed']
            assert ch1 - ch0 == share - comm, f'{tag} chips delta wrong: {ch0}->{ch1}, share {share}, committed {comm}'
        assert A.locator('.over-card').count() == 0
        A.screenshot(path=os.path.join(SHOTS, '1024x768', 'mp-indian-result.png'))
        note(f"  showdown OK: winners {sa['showdown']['winners']} · cards {sa['showdown']['cards']} · chips A {chipsA0}->{chipsA1}, B {chipsB0}->{chipsB1}")
        back_to_room_lobby_and_close(A, B, 'indian poker')
        assert_clean(errsA, errsB, 'indian poker multi')
        note('  zero console errors (both tabs)')
    finally:
        ctxA.close(); ctxB.close()


# ------------------------------------------------------------------ BUCKSHOT

def test_buckshot(b):
    note('== MULTI: BUCKSHOT ROULETTE (2 humans duel) ==')
    ctxA, A, errsA = new_ctx(b, 1024, 768)
    ctxB, B, errsB = new_ctx(b, 390, 844)
    try:
        open_multi(A)
        code, link = create_room(A, 'buckshot', maxp=None, fill=False)
        join_link(B, link)
        wait_room_count(A, 2)
        start_room(A, B, 'buckshot', 'buckshot-mp')
        A.wait_for_function("window.__bluff.getView().debug().state && window.__bluff.getView().debug().state.phase === 'play'", timeout=15000)
        B.wait_for_function("window.__bluff.getView().debug().state && window.__bluff.getView().debug().state.phase === 'play'", timeout=15000)
        da = dbg(A)
        assert '"shells"' not in json.dumps(da['state']), 'shell order leaked into public state'
        clean_shot(A, B, 'mp-buckshot.png')
        chipsA0 = A.evaluate("window.__bluff.state.chips")
        chipsB0 = B.evaluate("window.__bluff.state.chips")
        shot = False
        for i in range(800):
            da = dbg(A); db2 = dbg(B)
            if not da or not db2 or not da.get('state') or not db2.get('state'):
                time.sleep(0.12); continue
            sa, sb = da['state'], db2['state']
            if sa.get('finished') and sb.get('finished'):
                break
            for pg, d, st in ((A, da, sa), (B, db2, sb)):
                if st.get('phase') == 'play' and st.get('turn') == d['pid'] and not d.get('pending'):
                    priv = d.get('priv') or {}
                    peek = priv.get('peek')
                    rem = st['remaining']
                    if peek == 'L':
                        target = 'dealer'
                    elif peek == 'B':
                        target = 'self'
                    else:
                        target = 'self' if rem['blank'] > rem['live'] else 'dealer'
                    jsclick(pg, f'[data-act="mp-shoot"][data-target="{target}"]')
            time.sleep(0.16)
        da = dbg(A); db2 = dbg(B)
        sa, sb = da['state'], db2['state']
        assert sa.get('finished') and sb.get('finished'), f"buckshot multi did not finish ({sa.get('phase')}/{sb.get('phase')})"
        assert sa['winnerId'] == sb['winnerId'], 'buckshot winner mismatch'
        winner = sa['winnerId']
        pot = sa['pot']; ante = sa['ante']
        A.wait_for_timeout(500)
        chipsA1 = A.evaluate("window.__bluff.state.chips")
        chipsB1 = B.evaluate("window.__bluff.state.chips")
        if winner == da['pid']:
            assert chipsA1 == chipsA0 + pot and chipsB1 == chipsB0, f'chips mismatch A {chipsA0}->{chipsA1} B {chipsB0}->{chipsB1} pot {pot}'
        else:
            assert chipsB1 == chipsB0 + pot and chipsA1 == chipsA0, f'chips mismatch A {chipsA0}->{chipsA1} B {chipsB0}->{chipsB1} pot {pot}'
        assert A.evaluate("window.__bluff.state.history[0].game") == 'buckshot'
        assert B.evaluate("window.__bluff.state.history[0].game") == 'buckshot'
        note(f'  duel finished: winner {winner} · chips A {chipsA0}->{chipsA1}, B {chipsB0}->{chipsB1}')
        back_to_room_lobby_and_close(A, B, 'buckshot')
        assert_clean(errsA, errsB, 'buckshot multi')
        note('  zero console errors (both tabs)')
    finally:
        ctxA.close(); ctxB.close()


# ------------------------------------------------------------------ HI-LO LIVE

def test_hilo_live(b):
    note('== MULTI: HI-LO LIVE (2 humans survival) ==')
    ctxA, A, errsA = new_ctx(b, 1024, 768)
    ctxB, B, errsB = new_ctx(b, 390, 844)
    try:
        open_multi(A)
        code, link = create_room(A, 'hi-lo', maxp=2)
        join_link(B, link)
        wait_room_count(A, 2)
        start_room(A, B, 'hi-lo', 'hi-lo-mp')
        A.wait_for_function("window.__bluff.getView().debug().state && window.__bluff.getView().debug().state.phase === 'play'", timeout=15000)
        B.wait_for_function("window.__bluff.getView().debug().state && window.__bluff.getView().debug().state.phase === 'play'", timeout=15000)
        clean_shot(A, B, 'mp-hilo-live.png')
        chipsA0 = A.evaluate("window.__bluff.state.chips")
        chipsB0 = B.evaluate("window.__bluff.state.chips")
        for i in range(400):
            da = dbg(A); db2 = dbg(B)
            if not da or not db2 or not da.get('state') or not db2.get('state'):
                time.sleep(0.12); continue
            sa, sb = da['state'], db2['state']
            if sa.get('finished') and sb.get('finished'):
                break
            for pg, d, st in ((A, da, sa), (B, db2, sb)):
                if st.get('phase') == 'play' and st.get('turn') == d['pid'] and st['alive'].get(d['pid']) and not d.get('pending'):
                    cur = st['currentCard']['r']
                    seen = {}
                    for c in st['seen']:
                        seen[c['r']] = seen.get(c['r'], 0) + 1
                    hi = sum(4 - seen.get(r, 0) for r in range(cur + 1, 14))
                    lo = sum(4 - seen.get(r, 0) for r in range(1, cur))
                    dirn = 'high' if hi >= lo else 'low'  # majority side (fewer ties)
                    # deliberately pick the minority side to end the duel quickly
                    dirn = 'low' if dirn == 'high' else 'high'
                    jsclick(pg, f'[data-act="mp-guess"][data-dir="{dirn}"]')
            time.sleep(0.16)
        da = dbg(A); db2 = dbg(B)
        sa, sb = da['state'], db2['state']
        assert sa.get('finished') and sb.get('finished'), f"hi-lo live did not finish ({sa.get('phase')}/{sb.get('phase')})"
        assert sa['winnerId'] == sb['winnerId'] and sa['winnerId'] is not None
        winner = sa['winnerId']; pot = sa['pot']; ante = sa['ante']
        A.wait_for_timeout(500)
        chipsA1 = A.evaluate("window.__bluff.state.chips")
        chipsB1 = B.evaluate("window.__bluff.state.chips")
        if winner == da['pid']:
            assert chipsA1 == chipsA0 + pot and chipsB1 == chipsB0, f'chips mismatch A {chipsA0}->{chipsA1} B {chipsB0}->{chipsB1} pot {pot}'
        else:
            assert chipsB1 == chipsB0 + pot and chipsA1 == chipsA0, f'chips mismatch A {chipsA0}->{chipsA1} B {chipsB0}->{chipsB1} pot {pot}'
        assert A.evaluate("window.__bluff.state.history[0].game") == 'hi-lo'
        note(f'  hi-lo live finished: winner {winner} · rounds {sa["seen"].__len__() if isinstance(sa["seen"], list) else "?"} · chips A {chipsA0}->{chipsA1}, B {chipsB0}->{chipsB1}')
        A.screenshot(path=os.path.join(SHOTS, '1024x768', 'mp-hilo-live-over.png'))
        back_to_room_lobby_and_close(A, B, 'hi-lo live')
        assert_clean(errsA, errsB, 'hi-lo live multi')
        note('  zero console errors (both tabs)')
    finally:
        ctxA.close(); ctxB.close()


# ------------------------------------------------------------------ RUSSIAN ROULETTE LIVE

def test_russian_live(b):
    note('== MULTI: RUSSIAN ROULETTE LIVE (2 humans survival) ==')
    ctxA, A, errsA = new_ctx(b, 1024, 768)
    ctxB, B, errsB = new_ctx(b, 390, 844)
    try:
        open_multi(A)
        code, link = create_room(A, 'russian-roulette', maxp=2, lives=1)
        join_link(B, link)
        wait_room_count(A, 2)
        start_room(A, B, 'russian-roulette', 'russian-roulette-mp')
        A.wait_for_function("window.__bluff.getView().debug().state && window.__bluff.getView().debug().state.phase === 'play'", timeout=15000)
        B.wait_for_function("window.__bluff.getView().debug().state && window.__bluff.getView().debug().state.phase === 'play'", timeout=15000)
        clean_shot(A, B, 'mp-russian-live.png')
        chipsA0 = A.evaluate("window.__bluff.state.chips")
        chipsB0 = B.evaluate("window.__bluff.state.chips")
        for i in range(400):
            da = dbg(A); db2 = dbg(B)
            if not da or not db2 or not da.get('state') or not db2.get('state'):
                time.sleep(0.12); continue
            sa, sb = da['state'], db2['state']
            if sa.get('finished') and sb.get('finished'):
                break
            for pg, d, st in ((A, da, sa), (B, db2, sb)):
                if st.get('phase') == 'play' and st.get('turn') == d['pid'] and st['alive'].get(d['pid']) and not d.get('pending'):
                    jsclick(pg, '[data-act="mp-pull"]')
            time.sleep(0.16)
        da = dbg(A); db2 = dbg(B)
        sa, sb = da['state'], db2['state']
        assert sa.get('finished') and sb.get('finished'), f"russian live did not finish ({sa.get('phase')}/{sb.get('phase')})"
        assert sa['winnerId'] == sb['winnerId'] and sa['winnerId'] is not None
        winner = sa['winnerId']; pot = sa['pot']; ante = sa['ante']
        A.wait_for_timeout(500)
        chipsA1 = A.evaluate("window.__bluff.state.chips")
        chipsB1 = B.evaluate("window.__bluff.state.chips")
        if winner == da['pid']:
            assert chipsA1 == chipsA0 + pot and chipsB1 == chipsB0, f'chips mismatch A {chipsA0}->{chipsA1} B {chipsB0}->{chipsB1} pot {pot}'
        else:
            assert chipsB1 == chipsB0 + pot and chipsA1 == chipsA0, f'chips mismatch A {chipsA0}->{chipsA1} B {chipsB0}->{chipsB1} pot {pot}'
        assert A.evaluate("window.__bluff.state.history[0].game") == 'russian-roulette'
        note(f'  russian live finished: winner {winner} · chips A {chipsA0}->{chipsA1}, B {chipsB0}->{chipsB1}')
        back_to_room_lobby_and_close(A, B, 'russian live')
        assert_clean(errsA, errsB, 'russian live multi')
        note('  zero console errors (both tabs)')
    finally:
        ctxA.close(); ctxB.close()


# ------------------------------------------------------------------ LOCAL (BroadcastChannel) fallback

def test_local_fallback(b):
    note('== MULTI: LOCAL BroadcastChannel fallback (?net=local) ==')
    ctx, A, errsA = new_ctx(b, 1024, 768)
    B = ctx.new_page()
    errsB = []
    B.on('pageerror', lambda e: errsB.append('PAGEERR: ' + str(e)[:400]))
    B.on('console', lambda m: errsB.append('CONSOLE: ' + m.text[:300]) if m.type == 'error' else None)
    try:
        A.goto(BASE + '?net=local#/multi', wait_until='load')
        A.wait_for_selector('.me-gtile', timeout=15000)
        A.wait_for_timeout(400)
        assert A.evaluate("window.__bluff.net.transport()") == 'local', 'transport should be forced to local'
        assert A.locator('.conn-badge.local').count() == 1, 'LOCAL badge missing'
        A.click('[data-act="create"]')
        A.wait_for_selector('.room-wrap', timeout=10000)
        code = A.locator('#roomCodeText').text_content().strip()
        link = A.locator('#inviteLinkInput').input_value()
        note(f'  local room created: {code}')
        B.goto(link + '&net=local', wait_until='load')
        B.wait_for_selector('.room-wrap', timeout=12000)
        wait_room_count(A, 2)
        jsclick(B, '[data-act="ready"]')
        A.wait_for_function("(() => { const r = window.__bluff.net.getRoom(); return r && Object.values(r.players).filter(p => !p.isHost).every(p => p.ready); })()", timeout=8000)
        jsclick(A, '[data-act="start"]')
        A.wait_for_function("window.__bluff.getView() && window.__bluff.getView().name === 'liars-dice-mp'", timeout=10000)
        B.wait_for_function("window.__bluff.getView() && window.__bluff.getView().name === 'liars-dice-mp'", timeout=10000)
        A.wait_for_function("(() => { const v = window.__bluff.getView().debug(); return v.state && v.priv && Array.isArray(v.priv.dice); })()", timeout=10000)
        B.wait_for_function("(() => { const v = window.__bluff.getView().debug(); return v.state && v.priv && Array.isArray(v.priv.dice); })()", timeout=10000)
        da = dbg(A); db2 = dbg(B)
        assert da['state']['phase'] in ('bid', 'roundEnd', 'reveal', 'finished') and db2['state']['roundNo'] == da['state']['roundNo']
        assert B.locator('.gbar-title').count() == 1
        # leave room (host closes) → both back out cleanly
        A.evaluate("window.__bluff.net.leaveRoom().then(()=>window.__bluff.go('#/lobby'))")
        A.wait_for_timeout(500)
        B.wait_for_function("location.hash === '#/lobby' || (window.__bluff.getView() && window.__bluff.getView().name === 'multi-lobby')", timeout=8000)
        assert A.evaluate("window.__bluff.net.transport()") == 'local'
        assert_clean(errsA, errsB, 'local fallback')
        note('  local fallback: create → join → start → private dice synced over BroadcastChannel, zero errors')
    finally:
        ctx.close()


TESTS = {
    'liars': test_liars,
    'indian': test_indian,
    'buckshot': test_buckshot,
    'hilo': test_hilo_live,
    'russian': test_russian_live,
    'local': test_local_fallback,
}


def main():
    args = sys.argv[1:] or list(TESTS.keys())
    os.makedirs(TMP, exist_ok=True)
    for tag in ('1024x768', '390x844'):
        os.makedirs(os.path.join(SHOTS, tag), exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.7)
    failed = []
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME, headless=True, env=ENV, args=['--no-sandbox', '--disable-dev-shm-usage'])
            for name in args:
                try:
                    TESTS[name](b)
                except Exception as e:
                    failed.append(name)
                    note(f'!! {name} FAILED: {e}')
                    traceback.print_exc()
            b.close()
    finally:
        srv.terminate()
    if failed:
        note(f'FAILED: {failed}')
        sys.exit(1)
    note('\nALL MULTI E2E CHECKS PASSED')


if __name__ == '__main__':
    main()
