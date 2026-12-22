import os, sys, time, subprocess, json, shutil
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
SHOTS = '/workspace/bluff-club/screenshots'
TMP = '/workspace/bluff-club/tests/tmp'
PORT = 8951
CHROME = os.environ.get('CHROME_PATH', '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell')
ENV = dict(os.environ)
ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')

VIEWPORTS = [(1024, 768, '1024x768'), (390, 844, '390x844')]
RESULTS = []


def note(msg):
    print(msg, flush=True)
    RESULTS.append(msg)


def debug(pg):
    return pg.evaluate("window.__bluff.getView().debug()")


def check_layout(pg, label, game=False):
    res = pg.evaluate("""() => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const doc = document.documentElement;
      const bad = [];
      const els = document.querySelectorAll('#app *');
      for (const el of els) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        if (r.right > vw + 1.5 || r.left < -1.5) {
          const cls = (el.className && el.className.toString) ? el.className.toString().slice(0, 44) : el.tagName;
          bad.push({ cls, left: Math.round(r.left), right: Math.round(r.right) });
          if (bad.length > 10) break;
        }
      }
      return { vw, vh, scrollW: doc.scrollWidth, scrollH: doc.scrollHeight, bodyW: document.body.scrollWidth, bad };
    }""")
    assert res['scrollW'] <= res['vw'] + 1, f'{label}: horizontal scroll {res["scrollW"]} > {res["vw"]}'
    assert res['bodyW'] <= res['vw'] + 1, f'{label}: body scroll {res["bodyW"]} > {res["vw"]}'
    if res['bad']:
        note(f'  WARN overflow elements in {label}: {res["bad"][:6]}')
    if game:
        assert res['scrollH'] <= res['vh'] + 2, f'{label}: game screen scrolls vertically ({res["scrollH"]} > {res["vh"]})'
    return res


def new_page(b, w, h):
    ctx = b.new_context(viewport={'width': w, 'height': h})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERR: ' + str(e)[:400]))
    pg.on('console', lambda m: errs.append('CONSOLE: ' + m.text[:300]) if m.type == 'error' else None)
    return ctx, pg, errs


def assert_no_errors(errs, label):
    if errs:
        raise AssertionError(f'{label}: console/page errors: {errs[:5]}')


# ---------------------------------------------------------------- solo games

def play_liars(pg, shot_dir=None):
    pg.evaluate("window.__BLUFF_QA__.speed = 0.16")
    for i in range(320):
        d = debug(pg)
        if d['phase'] == 'gameOver':
            return d
        if d['phase'] == 'bid' and d['turn'] == 0:
            liar = pg.locator('[data-act="liar"]')
            if d['currentBid'] and liar.is_enabled():
                liar.click()
            else:
                bidbtn = pg.locator('[data-act="bid"]')
                if bidbtn.is_enabled():
                    bidbtn.click()
                else:
                    cp = pg.locator('[data-act="cnt+"]')
                    if cp.is_enabled():
                        cp.click()
                    else:
                        # pick an allowed face
                        for f in [2, 3, 4, 5, 6, 1]:
                            fb = pg.locator(f'[data-act="face"][data-face="{f}"]')
                            if fb.count() and fb.is_enabled():
                                fb.click()
                                break
            pg.wait_for_timeout(60)
        elif d['phase'] == 'roundEnd':
            nxt = pg.locator('[data-act="next-round"]')
            if nxt.count() and nxt.is_enabled():
                if shot_dir and d.get('reveal') and d['reveal'].get('done'):
                    pg.screenshot(path=os.path.join(shot_dir, 'liars-reveal.png'))
                nxt.click()
                pg.wait_for_timeout(140)
        else:
            pg.wait_for_timeout(90)
    return debug(pg)


def play_hilo(pg, shot_dir=None):
    # path 1: win a couple and cash out
    d = debug(pg)
    assert d['phase'] == 'play'
    for _ in range(8):
        d = debug(pg)
        if d['phase'] != 'play' or d['correct'] >= 2:
            break
        if d['correct'] >= 1 and (d['higher'] == 0 or d['lower'] == 0):
            break  # next card is an edge (A/K) — bank the win instead of pushing luck
        dirn = 'high' if d['higher'] >= d['lower'] else 'low'
        pg.click(f'[data-act="guess"][data-dir="{dirn}"]')
        pg.wait_for_timeout(90)
        pg.wait_for_function("['play','bust','cashed'].includes(window.__bluff.getView().debug().phase)", timeout=8000)
    d = debug(pg)
    if d['phase'] == 'play' and d['correct'] >= 1:
        pg.wait_for_function("window.__bluff.getView().debug().phase === 'play' && !document.querySelector('[data-act=\"cash\"]').disabled", timeout=5000)
        pg.click('[data-act="cash"]')
        pg.wait_for_function("['cashed','bust'].includes(window.__bluff.getView().debug().phase)", timeout=5000)
    d = debug(pg)
    print('   hilo after cash:', d['phase'], d['over'], flush=True)
    assert d['phase'] in ('cashed', 'bust'), f'hilo after cash: {d["phase"]} over={d.get("over")}'
    if shot_dir:
        pg.screenshot(path=os.path.join(shot_dir, 'hilo-result.png'))
    # path 2: bust deliberately
    pg.click('[data-act="replay"]')
    pg.wait_for_timeout(200)
    for _ in range(30):
        d = debug(pg)
        if d['phase'] == 'bust':
            break
        if d['phase'] == 'play':
            choices = []
            if d['higher'] > 0:
                choices.append(('high', d['higher']))
            if d['lower'] > 0:
                choices.append(('low', d['lower']))
            choices.sort(key=lambda x: x[1])
            pg.click(f'[data-act="guess"][data-dir="{choices[0][0]}"]')
            pg.wait_for_timeout(90)
            pg.wait_for_function("['play','bust','cashed'].includes(window.__bluff.getView().debug().phase)", timeout=8000)
        else:
            pg.wait_for_timeout(80)
    assert debug(pg)['phase'] == 'bust', 'never busted'
    if shot_dir:
        pg.screenshot(path=os.path.join(shot_dir, 'hilo-bust.png'))
    return debug(pg)


def indian_wait_my_turn(pg, timeout=25000):
    t0 = time.time()
    while (time.time() - t0) * 1000 < timeout:
        d = debug(pg)
        if d['phase'] == 'bet' and d['turn'] == 0 and not d['players'][0]['folded']:
            return d
        if d['phase'] == 'roundEnd':
            # AI folded before we acted — deal the next hand
            pg.evaluate("() => { const e = document.querySelector('[data-act=\"next-hand\"]'); if (e && !e.disabled) e.click(); }")
            time.sleep(0.25)
            continue
        time.sleep(0.07)
    raise AssertionError('indian: never reached my turn')


def wait_liars_turn(pg, timeout=45000):
    t0 = time.time()
    while (time.time() - t0) * 1000 < timeout:
        d = debug(pg)
        if d['phase'] == 'bid' and d['turn'] == 0:
            return d
        if d['phase'] == 'roundEnd':
            pg.evaluate("() => { const b = document.querySelector('[data-act=\"next-round\"]'); if (b && !b.disabled) b.click(); }")
        elif d['phase'] == 'gameOver':
            pg.evaluate("() => { const b = document.querySelector('[data-act=\"rematch\"]'); if (b && !b.disabled) b.click(); }")
        time.sleep(0.06)
    raise AssertionError('liars: never reached human bid turn')


def play_indian(pg, shot_dir=None):
    pg.evaluate("window.__BLUFF_QA__.speed = 0.16")
    indian_wait_my_turn(pg)
    d = debug(pg)
    assert d['phase'] == 'bet'
    # snapshot of the betting UI
    if shot_dir:
        pg.screenshot(path=os.path.join(shot_dir, 'indian-bet.png'))
    # hand 1: fold
    pg.click('[data-act="fold"]')
    pg.wait_for_function("window.__bluff.getView().debug().phase === 'roundEnd'", timeout=8000)
    d = debug(pg)
    assert d['result'] and d['result']['reason'] == 'fold', 'fold hand did not end by fold'
    if shot_dir:
        pg.screenshot(path=os.path.join(shot_dir, 'indian-fold.png'))
    # hand 2: call/check to showdown
    pg.click('[data-act="next-hand"]')
    for _ in range(80):
        d = debug(pg)
        if d['phase'] == 'roundEnd':
            break
        if d['phase'] == 'bet' and d['turn'] == 0 and not d['players'][0]['folded']:
            if pg.locator('[data-act="call"]').count() and pg.locator('[data-act="call"]').is_enabled():
                pg.click('[data-act="call"]')
            elif pg.locator('[data-act="check"]').count() and pg.locator('[data-act="check"]').is_enabled():
                pg.click('[data-act="check"]')
            pg.wait_for_timeout(80)
        else:
            pg.wait_for_timeout(90)
    d = debug(pg)
    assert d['phase'] == 'roundEnd' and d['result'], 'indian showdown not reached'
    if shot_dir:
        pg.screenshot(path=os.path.join(shot_dir, 'indian-showdown.png'))
    assert d['result']['reason'] == 'showdown' or any(d['result']['winners']), 'unexpected indian result'
    return d


def play_buckshot(pg, shot_dir=None):
    pg.evaluate("window.__BLUFF_QA__.speed = 0.16")
    used_items = set()
    for i in range(400):
        d = debug(pg)
        if d['phase'] == 'gameOver':
            return d, used_items
        if d['phase'] == 'player':
            changed = False
            for item in ['magnifier', 'saw', 'cuffs', 'beer']:
                if d['items'].get(item, 0) <= 0:
                    continue
                btn = pg.locator(f'[data-act="item"][data-item="{item}"]')
                if not btn.count() or not btn.is_enabled():
                    continue
                shells = d['shells']
                if item == 'magnifier' and d['peeked'] is None and shells:
                    btn.click(); used_items.add('magnifier'); changed = True
                elif item == 'saw' and not d['sawed'] and shells and shells[0] == 'L':
                    btn.click(); used_items.add('saw'); changed = True
                elif item == 'cuffs' and not d['cuffed']:
                    btn.click(); used_items.add('cuffs'); changed = True
                elif item == 'beer' and shells and shells[0] == 'L':
                    btn.click(); used_items.add('beer'); changed = True
                if changed:
                    pg.wait_for_timeout(70)
                    break
            if changed:
                continue
            shells = d['shells']
            if not shells:
                pg.wait_for_timeout(100); continue
            target = 'dealer' if shells[0] == 'L' else 'self'
            sb = pg.locator(f'[data-act="shoot"][data-target="{target}"]')
            if sb.is_enabled():
                if shot_dir and d['hp']['player'] == 3 and d['hp']['dealer'] == 3:
                    pg.screenshot(path=os.path.join(shot_dir, 'buckshot-start.png'))
                sb.click()
            pg.wait_for_timeout(90)
        else:
            pg.wait_for_timeout(110)
    return debug(pg), used_items


def play_russian(pg, shot_dir=None):
    pg.evaluate("window.__BLUFF_QA__.speed = 0.16")
    seen_cash = False
    seen_bust = False
    cash_mults = []
    for _ in range(120):
        d = debug(pg)
        if d['phase'] == 'spin':
            pg.wait_for_timeout(70); continue
        if d['phase'] == 'ready':
            if d['survived'] >= 1:
                assert abs(d['mult'] - d['curve'][d['survived'] - 1]) < 1e-6
            if d['survived'] >= 1 and (not seen_cash or d['next'] == 'L'):
                cash_mults.append(d['mult'])
                pg.click('[data-act="cash"]')
                pg.wait_for_timeout(140)
                seen_cash = True
                if shot_dir:
                    pg.screenshot(path=os.path.join(shot_dir, 'russian-cashed.png'))
                if seen_bust:
                    break
            elif d['survived'] >= 1 and d['next'] != 'B':
                pg.click('[data-act="cash"]'); pg.wait_for_timeout(140); seen_cash = True
            elif d['next'] == 'B':
                pg.click('[data-act="pull"]'); pg.wait_for_timeout(120)
            else:
                pg.click('[data-act="pull"]'); pg.wait_for_timeout(120)
            continue
        if d['phase'] == 'bust':
            seen_bust = True
            if shot_dir:
                pg.screenshot(path=os.path.join(shot_dir, 'russian-bust.png'))
            if seen_cash:
                break
            pg.click('[data-act="replay"]'); pg.wait_for_timeout(150); continue
        if d['phase'] == 'cashed':
            if seen_bust:
                break
            pg.click('[data-act="replay"]'); pg.wait_for_timeout(150); continue
        pg.wait_for_timeout(70)
    return seen_cash, seen_bust, debug(pg)


# ---------------------------------------------------------------- main viewport pass

def run_viewport(b, w, h, tag):
    note(f'== VIEWPORT {tag} ==')
    ctx, pg, errs = new_page(b, w, h)
    base = f'http://127.0.0.1:{PORT}/'
    shot_dir = os.path.join(SHOTS, tag)
    os.makedirs(shot_dir, exist_ok=True)
    pg.goto(base + '#/lobby', wait_until='load')
    pg.wait_for_selector('.gcard[data-game="russian-roulette"]', timeout=15000)
    pg.wait_for_timeout(500)
    assert pg.locator('.gcard[data-game]').count() == 5, 'expected 5 game cards in lobby'
    check_layout(pg, f'{tag} lobby')
    pg.screenshot(path=os.path.join(shot_dir, 'lobby.png'))
    chips0 = pg.evaluate("window.__bluff.state.chips")
    assert chips0 == 10000, f'start chips {chips0}'
    note(f'  lobby OK (5 games, chips {chips0})')

    # daily bonus
    pg.click('#dailyBtn')
    pg.wait_for_timeout(300)
    assert pg.evaluate("window.__bluff.state.chips") == 12500, 'daily bonus not applied'
    assert pg.locator('#dailyBtn').is_disabled(), 'daily button should be disabled after claim'
    note('  daily bonus OK (+2,500)')

    # nickname edit
    pg.click('#nickBtn')
    pg.wait_for_selector('#nickInput')
    pg.fill('#nickInput', '승민')
    pg.click('#nickSave')
    pg.wait_for_timeout(200)
    assert pg.evaluate("window.__bluff.state.nickname") == '승민'

    # mute toggle
    pg.click('#muteBtn')
    pg.wait_for_timeout(120)
    assert pg.evaluate("window.__bluff.state.muted") is True
    pg.click('#muteBtn')
    pg.wait_for_timeout(120)
    assert pg.evaluate("window.__bluff.state.muted") is False

    # ---- SHOP ----
    pg.evaluate("location.hash = '#/shop'")
    pg.wait_for_selector('.shop-card', timeout=8000)
    pg.wait_for_timeout(300)
    check_layout(pg, f'{tag} shop')
    pg.screenshot(path=os.path.join(shot_dir, 'shop.png'), full_page=True)
    # buy black diamond cardback (4,000)
    pg.click('[data-card="cardBack:diamond"] [data-act="buy"]')
    pg.wait_for_timeout(250)
    assert pg.evaluate("window.__bluff.state.chips") == 8500, 'shop purchase chips wrong'
    assert pg.evaluate("window.__bluff.state.profile.shop.owned.cardBack.includes('diamond')")
    assert pg.locator('[data-card="cardBack:diamond"] [data-act="equip"]').count() == 1
    pg.click('[data-card="cardBack:diamond"] [data-act="equip"]')
    pg.wait_for_timeout(200)
    assert pg.evaluate("document.body.dataset.cardback") == 'diamond', 'cardback cosmetic not applied'
    # buy & equip 'heart' title (6,000)
    pg.click('[data-card="title:heart"] [data-act="buy"]')
    pg.wait_for_timeout(250)
    assert pg.evaluate("window.__bluff.state.chips") == 2500
    pg.click('[data-card="title:heart"] [data-act="equip"]')
    pg.wait_for_timeout(200)
    assert pg.evaluate("document.body.dataset.title") == 'heart'
    assert '강심장' in (pg.locator('#titleChip').text_content() or ''), 'header title chip not updated'
    assert pg.locator('[data-card="title:legend"] [data-act="buy"]').is_disabled(), 'legend should be unaffordable/disabled'
    assert pg.locator('[data-card="title:heart"] .shop-btn').is_disabled(), 'equipped button should be disabled'
    assert '장착중' in (pg.locator('[data-card="title:heart"] .shop-btn').text_content() or '')
    note('  shop buy/equip OK (diamond cardback + 강심장 title, chips 2,500)')

    # reload persistence of shop cosmetics
    pg.reload(wait_until='load')
    pg.wait_for_timeout(700)
    pg.evaluate("location.hash = '#/lobby'")
    pg.wait_for_timeout(500)
    assert pg.evaluate("document.body.dataset.cardback") == 'diamond', 'cosmetic lost after reload'
    assert pg.evaluate("document.body.dataset.title") == 'heart'
    assert '강심장' in (pg.locator('.lb-row.me .title-chip').text_content() or ''), 'title not shown in leaderboard'
    note('  shop persistence after reload OK')

    # ---- LIAR'S DICE ----
    pg.evaluate("location.hash = '#/liars-dice'")
    pg.wait_for_selector('.setup-card', timeout=8000)
    pg.wait_for_timeout(250)
    check_layout(pg, f'{tag} liars-setup', game=False)
    # rules modal
    pg.click('.gbar-help')
    pg.wait_for_selector('.modal-rules', timeout=5000)
    assert pg.locator('.rule-step').count() >= 4, 'rules steps missing'
    pg.screenshot(path=os.path.join(shot_dir, 'liars-rules.png'))
    pg.click('.modal-actions .btn')
    pg.wait_for_timeout(200)
    pg.click('[data-act="instant"]')
    pg.evaluate("window.__BLUFF_QA__.speed = 0.16")
    wait_liars_turn(pg)
    pg.evaluate("window.__BLUFF_QA__.speed = 0.05")
    pg.wait_for_timeout(200)
    # make sure no overlapping and take a shot while it's our turn
    check_layout(pg, f'{tag} liars-game', game=True)
    # peek toggle works
    peek_before = debug(pg)['peek']
    pg.click('[data-act="peek"]')
    pg.wait_for_timeout(120)
    assert debug(pg)['peek'] != peek_before, 'peek toggle did nothing'
    pg.click('[data-act="peek"]')
    pg.wait_for_timeout(120)
    pg.screenshot(path=os.path.join(shot_dir, 'liars-dice.png'))
    liars_d = play_liars(pg, shot_dir)
    assert liars_d['phase'] == 'gameOver' and liars_d.get('over'), 'liars game did not finish'
    pg.wait_for_timeout(700)
    check_layout(pg, f'{tag} liars-over', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'liars-over.png'))
    hist = pg.evaluate("window.__bluff.state.history[0]")
    assert hist['game'] == 'liars-dice' and hist['delta'] == liars_d['over']['net'], 'liars history mismatch'
    note(f"  liars dice OK (over net {liars_d['over']['net']}, phase {liars_d['phase']})")
    pg.click('[data-act="lobby"]')
    pg.wait_for_timeout(400)

    # ---- HI-LO RUSH ----
    pg.evaluate("location.hash = '#/hi-lo'")
    pg.wait_for_selector('.setup-card', timeout=8000)
    pg.wait_for_timeout(200)
    check_layout(pg, f'{tag} hilo-setup', game=False)
    pg.click('[data-act="instant"]')
    pg.wait_for_timeout(500)
    check_layout(pg, f'{tag} hilo-game', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'hi-lo.png'))
    hilo_d = play_hilo(pg, shot_dir)
    pg.wait_for_timeout(600)
    check_layout(pg, f'{tag} hilo-bust', game=True)
    note(f"  hi-lo OK (bust net {hilo_d['over']['net']})")
    pg.click('[data-act="changebet"]')
    pg.wait_for_timeout(200)
    assert debug(pg)['phase'] == 'setup'
    pg.click('[data-act="back"]')
    pg.wait_for_timeout(300)

    # ---- INDIAN POKER ----
    pg.evaluate("location.hash = '#/indian-poker'")
    pg.wait_for_selector('.setup-card', timeout=8000)
    pg.wait_for_timeout(200)
    check_layout(pg, f'{tag} indian-setup', game=False)
    pg.click('[data-act="instant"]')
    pg.wait_for_timeout(300)
    check_layout(pg, f'{tag} indian-game', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'indian-poker.png'))
    indian_d = play_indian(pg, shot_dir)
    pg.wait_for_timeout(500)
    check_layout(pg, f'{tag} indian-result', game=True)
    note(f"  indian poker OK (showdown winners {indian_d['result']['winners']})")
    pg.click('[data-act="lobby"]')
    pg.wait_for_timeout(400)

    # ---- BUCKSHOT ROULETTE ----
    pg.evaluate("location.hash = '#/buckshot'")
    pg.wait_for_selector('.setup-card', timeout=8000)
    pg.wait_for_timeout(200)
    check_layout(pg, f'{tag} buckshot-setup', game=False)
    pg.click('[data-act="instant"]')
    pg.wait_for_function("window.__bluff.getView().debug().phase === 'player'", timeout=15000)
    pg.wait_for_timeout(200)
    check_layout(pg, f'{tag} buckshot-game', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'buckshot.png'))
    bs_d, used = play_buckshot(pg, shot_dir)
    assert bs_d['phase'] == 'gameOver' and bs_d.get('over'), 'buckshot did not finish'
    pg.wait_for_timeout(600)
    check_layout(pg, f'{tag} buckshot-over', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'buckshot-over.png'))
    note(f"  buckshot OK (over {bs_d['over']}, items used {sorted(used)})")
    pg.click('[data-act="lobby"]')
    pg.wait_for_timeout(400)

    # ---- RUSSIAN ROULETTE ----
    pg.evaluate("location.hash = '#/russian-roulette'")
    pg.wait_for_selector('.setup-card', timeout=8000)
    pg.wait_for_timeout(200)
    check_layout(pg, f'{tag} russian-setup', game=False)
    # 2 LIVE curve preview
    pg.click('[data-act="setlives"][data-v="2"]')
    pg.wait_for_timeout(120)
    assert pg.evaluate("window.__bluff.getView().debug().settings.lives") == 2
    pg.click('[data-act="instant"]')
    pg.wait_for_function("window.__bluff.getView().debug().phase === 'ready'", timeout=15000)
    pg.wait_for_timeout(150)
    check_layout(pg, f'{tag} russian-game', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'russian-roulette.png'))
    cur = debug(pg)['curve']
    assert cur == [1.18, 1.48, 1.98, 2.97, 5.94], f'1 LIVE curve wrong: {cur}'
    seen_cash, seen_bust, rr_d = play_russian(pg, shot_dir)
    assert seen_bust and seen_cash, f'russian paths not both seen (cash {seen_cash}, bust {seen_bust})'
    pg.wait_for_timeout(600)
    check_layout(pg, f'{tag} russian-over', game=True)
    note(f'  russian roulette OK (curve {cur}; cash & bust both exercised)')
    pg.click('[data-act="lobby"]')
    pg.wait_for_timeout(300)

    # lobby state summary
    hist_all = pg.evaluate("window.__bluff.state.history")
    games_logged = sorted(set(x['game'] for x in hist_all))
    note(f'  history games: {games_logged}')
    assert 'liars-dice' in games_logged and 'hi-lo' in games_logged and 'indian-poker' in games_logged and 'buckshot' in games_logged and 'russian-roulette' in games_logged

    assert_no_errors(errs, f'{tag} viewport')
    note(f'  zero console errors @ {tag}')
    ctx.close()


# ---------------------------------------------------------------- auth / account pass

def run_auth(b):
    note('== AUTH / ACCOUNT ==')
    ctx, pg, errs = new_page(b, 1024, 768)
    base = f'http://127.0.0.1:{PORT}/'
    pg.goto(base + '#/lobby', wait_until='load')
    pg.wait_for_selector('.gcard', timeout=10000)
    pg.wait_for_timeout(400)
    # guest sees no admin panel
    assert pg.locator('#adminPanel').count() == 0, 'admin panel visible to guest!'

    # signup
    pg.click('#acctBtn')
    pg.wait_for_selector('.modal-auth', timeout=5000)
    pg.screenshot(path=os.path.join(TMP, 'auth-modal.png'))
    pg.click('.auth-tab[data-tab="signup"]')
    pg.fill('#authUser', 'TestPlayer')
    pg.fill('#authPin', '1234')
    pg.click('#authSubmit')
    pg.wait_for_timeout(700)
    assert pg.evaluate("window.__bluff.state.isLoggedIn") is True, 'signup did not log in'
    assert pg.evaluate("window.__bluff.state.username") == 'TestPlayer'
    assert 'TestPlayer' in (pg.locator('#acctBtn').text_content() or '')
    assert pg.evaluate("window.__bluff.state.chips") == 10000, 'new account chips should be 10000'
    # duplicate signup error
    pg.evaluate("window.__bluff.state.logout()")
    pg.wait_for_timeout(300)
    pg.click('#acctBtn')
    pg.wait_for_selector('.modal-auth')
    pg.click('.auth-tab[data-tab="signup"]')
    pg.fill('#authUser', 'testplayer')
    pg.fill('#authPin', '9999')
    pg.click('#authSubmit')
    pg.wait_for_timeout(400)
    assert pg.locator('#authErr').is_visible() and '이미' in pg.locator('#authErr').text_content()
    # wrong pin
    pg.click('.auth-tab[data-tab="login"]')
    pg.fill('#authUser', 'TestPlayer')
    pg.fill('#authPin', '0000')
    pg.click('#authSubmit')
    pg.wait_for_timeout(500)
    assert pg.locator('#authErr').is_visible() and '일치' in pg.locator('#authErr').text_content()
    # correct login
    pg.fill('#authPin', '1234')
    pg.click('#authSubmit')
    pg.wait_for_timeout(700)
    assert pg.evaluate("window.__bluff.state.isLoggedIn") is True
    note('  signup / duplicate / wrong-PIN / login OK')

    # play a quick hi-lo round on this account -> chip change
    pg.evaluate("window.__BLUFF_QA__.speed = 0.2")
    pg.evaluate("location.hash = '#/hi-lo?instant=1'")
    pg.wait_for_timeout(600)
    d = debug(pg)
    assert d['phase'] == 'play'
    dirn = 'high' if d['higher'] >= d['lower'] else 'low'
    pg.click(f'[data-act="guess"][data-dir="{dirn}"]')
    pg.wait_for_timeout(600)
    d = debug(pg)
    if d['phase'] == 'play' and d['correct'] >= 1:
        pg.click('[data-act="cash"]')
        pg.wait_for_timeout(300)
    d = debug(pg)
    assert d['phase'] in ('cashed', 'bust')
    chips_after = pg.evaluate("window.__bluff.state.chips")
    assert chips_after != 10000, 'chips did not change after playing'
    pg.evaluate("location.hash = '#/lobby'")
    pg.wait_for_timeout(500)

    # reload → auto login + saved chips
    pg.reload(wait_until='load')
    pg.wait_for_timeout(800)
    assert pg.evaluate("window.__bluff.state.isLoggedIn") is True, 'session not restored after reload'
    assert pg.evaluate("window.__bluff.state.username") == 'TestPlayer'
    assert pg.evaluate("window.__bluff.state.chips") == chips_after, f'saved chips mismatch after reload ({pg.evaluate("window.__bluff.state.chips")} vs {chips_after})'
    assert pg.evaluate("window.__bluff.state.history.length") >= 1, 'history not persisted per account'
    note(f'  reload auto-login + chips persisted OK ({chips_after})')

    # password hash check: no plaintext PIN in localStorage, hash is sha256
    stored = pg.evaluate("""() => { const a = JSON.parse(localStorage.getItem('bluffclub.accounts.v1')); return { keys: Object.keys(a), acc: a['testplayer'] }; }""")
    assert stored['acc']['hash'].startswith('sha256$'), 'PIN hash is not sha256'
    assert '1234' not in json.dumps({k: v for k, v in stored['acc'].items() if k != 'profile'}), 'plaintext PIN leaked into account record'
    # logout → guest profile isolated
    pg.click('#acctBtn')
    pg.wait_for_selector('.modal-acct', timeout=5000)
    pg.click('#acctLogout')
    pg.wait_for_timeout(500)
    assert pg.evaluate("window.__bluff.state.isLoggedIn") is False
    assert pg.evaluate("window.__bluff.state.chips") == 10000, 'guest profile should be separate'
    note('  logout → guest isolation OK; PIN stored as salted SHA-256')

    # ---- ADMIN: Singmingee ----
    pg.click('#acctBtn')
    pg.wait_for_selector('.modal-auth')
    pg.click('.auth-tab[data-tab="signup"]')
    pg.fill('#authUser', 'Singmingee')
    pg.fill('#authPin', '3080')
    pg.click('#authSubmit')
    pg.wait_for_timeout(800)
    assert pg.evaluate("window.__bluff.state.isAdmin") is True, 'Singmingee not recognized as admin'
    assert pg.locator('#adminPanel').count() == 1, 'admin panel missing for Singmingee'
    assert 'ADMIN' in (pg.locator('#acctBtn').text_content() or ''), 'ADMIN badge missing in header'
    pg.screenshot(path=os.path.join(TMP, 'admin-lobby.png'))
    pg.click('[data-admin="10000"]')
    pg.wait_for_timeout(300)
    assert pg.evaluate("window.__bluff.state.chips") == 20000, 'admin refill failed'
    pg.reload(wait_until='load')
    pg.wait_for_timeout(800)
    assert pg.evaluate("window.__bluff.state.isAdmin") is True and pg.evaluate("window.__bluff.state.chips") == 20000
    assert pg.locator('#adminPanel').count() == 1
    # log out to guest: panel gone
    pg.evaluate("window.__bluff.state.logout()")
    pg.wait_for_timeout(400)
    assert pg.locator('#adminPanel').count() == 0, 'admin panel leaked to guest after logout'
    note('  admin (Singmingee): crown/ADMIN badge + operator panel + refill persist; hidden from guest')
    assert_no_errors(errs, 'auth')
    note('  zero console errors @ auth pass')
    ctx.close()


def main():
    os.makedirs(SHOTS, exist_ok=True)
    os.makedirs(TMP, exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.7)
    ok = False
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME, headless=True, env=ENV, args=['--no-sandbox', '--disable-dev-shm-usage'])
            run_auth(b)
            for (w, h, tag) in VIEWPORTS:
                run_viewport(b, w, h, tag)
            b.close()
        ok = True
        print('\nALL SOLO E2E CHECKS PASSED', flush=True)
    finally:
        srv.terminate()
    if not ok:
        sys.exit(1)


if __name__ == '__main__':
    main()
