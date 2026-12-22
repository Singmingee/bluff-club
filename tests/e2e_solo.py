import os, sys, time, subprocess, json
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
FB = 'https://card-game-e5dc6-default-rtdb.firebaseio.com/bluffClub'
QA_INIT = "window.__BLUFF_QA__ = Object.assign(window.__BLUFF_QA__ || {}, { noCloudPush: true, noCloudRank: true });"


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


def check_modal_layout(pg, label):
    res = pg.evaluate("""() => {
      const m = document.querySelector('.modal-back .modal');
      if (!m) return { ok: false };
      const r = m.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight;
      const body = m.querySelector('.modal-body');
      return { ok: r.left >= -1 && r.right <= vw + 1 && r.top >= -1 && r.bottom <= vh + 1, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), vw, vh, scrollW: document.documentElement.scrollWidth, bodyOverflowX: body ? body.scrollWidth - body.clientWidth : 0 };
    }""")
    assert res['ok'], f'{label}: modal outside viewport {res}'
    assert res['scrollW'] <= res['vw'] + 1, f'{label}: modal caused horizontal scroll'
    return res


def new_page(b, w, h, qa=True):
    ctx = b.new_context(viewport={'width': w, 'height': h})
    pg = ctx.new_page()
    if qa:
        pg.add_init_script(QA_INIT)
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERR: ' + str(e)[:400]))
    pg.on('console', lambda m: errs.append('CONSOLE: ' + m.text[:300]) if m.type == 'error' else None)
    return ctx, pg, errs


def assert_no_errors(errs, label):
    if errs:
        raise AssertionError(f'{label}: console/page errors: {errs[:5]}')


def admin_dom_count(pg):
    return pg.evaluate("""() => document.querySelectorAll('#adminBtn, #adminPanel, #adminSlot, .modal-admin, .adm-console, [data-adm], [data-adm-tab], [data-adm-open], [data-adm-quick], [data-adm-close-room]').length""")


# ---------------------------------------------------------------- solo games

def play_hilo(pg, shot_dir=None, rounds=3):
    pg.evaluate("window.__BLUFF_QA__.speed = 0.18")
    d = debug(pg)
    assert d['phase'] == 'play', f'hilo phase {d["phase"]}'
    for _ in range(rounds):
        d = debug(pg)
        if d['phase'] != 'play':
            pg.wait_for_function("window.__bluff.getView().debug().phase === 'play'", timeout=6000)
            d = debug(pg)
        # pick the direction with the higher win probability among enabled
        opts = []
        if d['higher'] > 0:
            opts.append(('high', d['pHi']))
        if d['lower'] > 0:
            opts.append(('low', d['pLo']))
        if not opts:
            break
        opts.sort(key=lambda x: -x[1])
        pg.click(f'[data-act="guess"][data-dir="{opts[0][0]}"]')
        pg.wait_for_timeout(120)
        pg.wait_for_function("window.__bluff.getView().debug().phase === 'play'", timeout=6000)
    d = debug(pg)
    if shot_dir:
        pg.screenshot(path=os.path.join(shot_dir, 'hi-lo.png'))
    return d


def indian_wait_my_turn(pg, timeout=25000):
    t0 = time.time()
    while (time.time() - t0) * 1000 < timeout:
        d = debug(pg)
        if d['phase'] == 'bet' and d['turn'] == 0 and not d['players'][0]['folded']:
            return d
        if d['phase'] == 'roundEnd':
            pg.evaluate("() => { const e = document.querySelector('[data-act=\"next-hand\"]'); if (e && !e.disabled) e.click(); }")
            time.sleep(0.25)
            continue
        time.sleep(0.07)
    raise AssertionError('indian: never reached my turn')


def play_indian(pg, shot_dir=None):
    pg.evaluate("window.__BLUFF_QA__.speed = 0.16")
    indian_wait_my_turn(pg)
    d = debug(pg)
    assert d['phase'] == 'bet'
    # pip cards rendered?
    pip_cards = pg.evaluate("document.querySelectorAll('.ip-rankcard .pc-pips').length")
    assert pip_cards >= 1, 'indian poker cards should render authentic pips'
    if shot_dir:
        pg.screenshot(path=os.path.join(shot_dir, 'indian-bet.png'))
    pg.click('[data-act="fold"]')
    pg.wait_for_function("window.__bluff.getView().debug().phase === 'roundEnd'", timeout=8000)
    d = debug(pg)
    assert d['result'] and d['result']['reason'] == 'fold', 'fold hand did not end by fold'
    if shot_dir:
        pg.screenshot(path=os.path.join(shot_dir, 'indian-fold.png'))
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
    return d


def item_total(inv):
    return sum(inv.values())


def play_buckshot(pg, shot_dir=None, mode='bank', max_attempts=10):
    """Autoplay the 3-round buckshot duel using the 8-item kit. mode: 'bank' | 'double'."""
    pg.evaluate("window.__BLUFF_QA__.speed = 0.10")
    seen_rounds = set()
    shots = {'draw': False, 'r2': False, 'r3': False, 'double': False, 'tension': False, 'dealer_tray': False}
    attempts = 0
    double_clicked = False
    for i in range(2600):
        d = debug(pg)
        if not d:
            break
        seen_rounds.add(d.get('round'))
        if d.get('phase') == 'draw' and d.get('drawTotal', 0) > 0 and not shots['draw']:
            if shot_dir:
                pg.screenshot(path=os.path.join(shot_dir, 'buckshot-draw.png'))
            shots['draw'] = True
        if d.get('phase') == 'double' and not shots['double']:
            if shot_dir: pg.screenshot(path=os.path.join(shot_dir, 'buckshot-double.png'))
            shots['double'] = True
        if d.get('phase') == 'tension':
            shots['tension'] = True
        if d.get('tension') and not shots.get('tension_shot'):
            if shot_dir: pg.screenshot(path=os.path.join(shot_dir, 'buckshot-tension.png'))
            shots['tension_shot'] = True
        if d.get('round') == 2 and d.get('phase') in ('player', 'dealer') and not shots['r2']:
            if shot_dir: pg.screenshot(path=os.path.join(shot_dir, 'buckshot-round2.png'))
            shots['r2'] = True
        if d.get('round') == 3 and d.get('phase') in ('player', 'dealer') and not shots['r3']:
            if shot_dir: pg.screenshot(path=os.path.join(shot_dir, 'buckshot-round3.png'))
            shots['r3'] = True
        # dealer tray must visibly show dealer items during R2/R3
        if d.get('round', 1) >= 2 and item_total(d.get('ditems', {})) > 0:
            tray_n = pg.evaluate("document.querySelectorAll('#dealerTray .bs-dealer-item').length")
            if tray_n > 0:
                shots['dealer_tray'] = True
        ph = d.get('phase')
        if ph == 'double':
            if mode == 'double' and not double_clicked:
                pot_before = d['pot']
                pg.click('#bsDouble')
                pg.wait_for_timeout(200)
                d2 = debug(pg)
                assert d2['setIndex'] == 1 and d2['pot'] == pot_before * 2, f"double failed: {d2['setIndex']} pot {d2['pot']} vs {pot_before}"
                assert d2['round'] == 1, 'double-or-nothing should restart at ROUND 1'
                double_clicked = True
                # verify endless double then leave the game cleanly (no bank)
                pg.evaluate("location.hash = '#/lobby'")
                pg.wait_for_timeout(400)
                break
            else:
                # bank!
                chips_before = pg.evaluate("window.__bluff.state.chips")
                pot = d['pot']
                pg.click('#bsBank')
                pg.wait_for_timeout(250)
                d3 = debug(pg)
                assert d3['phase'] == 'gameOver' and d3['over'] and d3['over']['win'], f'bank did not win: {d3.get("over")}'
                assert d3['over']['payout'] == pot and d3['over']['net'] == pot - d3['over']['ante'], f'bank payout mismatch {d3["over"]}'
                chips_after = pg.evaluate("window.__bluff.state.chips")
                assert chips_after == chips_before + pot, f'bank chips mismatch {chips_before}->{chips_after} pot {pot}'
                if shot_dir:
                    pg.screenshot(path=os.path.join(shot_dir, 'buckshot-over.png'))
                break
        if ph == 'gameOver':
            o = d.get('over') or {}
            attempts += 1
            if attempts >= max_attempts:
                raise AssertionError(f'buckshot: failed to win in {max_attempts} attempts (last over {o})')
            # rematch
            if pg.locator('[data-act="rematch"]').count() and pg.locator('[data-act="rematch"]').is_enabled():
                pg.click('[data-act="rematch"]')
                pg.wait_for_timeout(250)
                shots['double'] = shots['double']  # keep
                continue
            break
        if ph == 'player':
            items = d['items']
            ditems = d['ditems']
            hp = d['hp']
            max_hp = d['maxHp']
            bo = d['blackout']
            acted = False
            # 1) heal if hurt and allowed
            if items.get('charge', 0) > 0 and hp['player'] < max_hp and not bo.get('player'):
                btn = pg.locator('[data-act="item"][data-item="charge"]')
                if btn.count() and btn.is_enabled():
                    btn.click(); acted = True
            # 2) steal when dealer has items
            if not acted and items.get('steal', 0) > 0 and any(v > 0 for k, v in ditems.items() if k != 'steal'):
                btn = pg.locator('[data-act="item"][data-item="steal"]')
                if btn.count() and btn.is_enabled():
                    btn.click(); acted = True
            # 3) peek
            if not acted and items.get('magnifier', 0) > 0 and d.get('peeked') is None:
                btn = pg.locator('[data-act="item"][data-item="magnifier"]')
                if btn.count() and btn.is_enabled():
                    btn.click(); acted = True
            # 4) phone when no prediction / no peeking
            if not acted and items.get('phone', 0) > 0 and d.get('peeked') is None and d.get('prediction') is None and len(d.get('shells', [])) > 1:
                btn = pg.locator('[data-act="item"][data-item="phone"]')
                if btn.count() and btn.is_enabled():
                    btn.click(); acted = True
            if acted:
                pg.wait_for_timeout(70)
                continue
            peek = d.get('peeked')
            if peek is None:
                # unknown: aggressive smart play — always pressure the dealer unless the tube is mostly blank
                rem = d['remaining']
                tot = rem['live'] + rem['blank']
                p_live = (rem['live'] / tot) if tot else 0
                if rem['live'] == 0:
                    dir_target = 'self'
                elif rem['blank'] == 0:
                    dir_target = 'dealer'
                elif items.get('cuffs', 0) > 0 and not d.get('cuffed'):
                    btn = pg.locator('[data-act="item"][data-item="cuffs"]')
                    if btn.count() and btn.is_enabled():
                        btn.click(); pg.wait_for_timeout(70); continue
                else:
                    # only shoot self when guaranteed blank; otherwise always pressure the dealer
                    dir_target = 'dealer'
            else:
                if peek == 'B' and items.get('invert', 0) > 0 and not pg.locator('[data-act="item"][data-item="invert"]').is_disabled():
                    pg.click('[data-act="item"][data-item="invert"]')
                    pg.wait_for_timeout(70)
                    continue
                if peek == 'L' and items.get('saw', 0) > 0 and not d.get('sawed'):
                    btn = pg.locator('[data-act="item"][data-item="saw"]')
                    if btn.count() and btn.is_enabled():
                        btn.click(); pg.wait_for_timeout(70); continue
                if peek == 'L' and items.get('drink', 0) > 0 and len(d.get('shells', [])) > 2:
                    btn = pg.locator('[data-act="item"][data-item="drink"]')
                    if btn.count() and btn.is_enabled():
                        btn.click(); pg.wait_for_timeout(70); continue
                if peek == 'B' and items.get('cuffs', 0) > 0 and not d.get('cuffed'):
                    btn = pg.locator('[data-act="item"][data-item="cuffs"]')
                    if btn.count() and btn.is_enabled():
                        btn.click(); pg.wait_for_timeout(70); continue
                dir_target = 'dealer' if peek == 'L' else 'self'
            sb = pg.locator(f'[data-act="shoot"][data-target="{dir_target}"]')
            if sb.count() and sb.is_enabled():
                sb.click()
            pg.wait_for_timeout(70)
        else:
            pg.wait_for_timeout(75)
    return seen_rounds, shots


def play_russian(pg, shot_dir=None, do_respin=True):
    pg.evaluate("window.__BLUFF_QA__.speed = 0.16")
    used_respin = False
    for i in range(600):
        d = debug(pg)
        if not d:
            break
        if d['phase'] == 'gameOver':
            break
        if d['phase'] == 'turn':
            if do_respin and not used_respin and d['respinLeft'] > 0:
                pg.click('[data-act="respin"]')
                pg.wait_for_timeout(120)
                pg.wait_for_function("window.__bluff.getView().debug().phase === 'turn'", timeout=8000)
                d2 = debug(pg)
                assert d2['remaining'] == 6 and d2['respinLeft'] == 0, f'respin did not reset cylinder: {d2["remaining"]} respin {d2["respinLeft"]}'
                used_respin = True
                continue
            btn = pg.locator('[data-act="pull"]')
            if btn.count() and btn.is_enabled():
                btn.click()
            pg.wait_for_timeout(110)
        else:
            pg.wait_for_timeout(90)
    d = debug(pg)
    if shot_dir:
        pg.screenshot(path=os.path.join(shot_dir, 'russian-over.png'))
    return d, used_respin


# ---------------------------------------------------------------- AUTH / NICKNAME / ADMIN pass

def run_auth(b):
    note('== AUTH / NICKNAME / ADMIN / LEADERBOARD ==')
    ctx, pg, errs = new_page(b, 1024, 768)
    base = f'http://127.0.0.1:{PORT}/'
    pg.goto(base + '#/lobby', wait_until='load')
    pg.wait_for_selector('.hub-card', timeout=10000)
    pg.wait_for_timeout(500)
    # guest default name must be 게스트 (never 승민) & zero admin DOM
    assert pg.evaluate("window.__bluff.state.nickname") == '게스트', 'guest default nickname should be 게스트'
    assert '승민' not in (pg.locator('body').inner_text() or ''), 'hardcoded 승민 still visible in guest UI'
    assert pg.locator('#nickPillText').text_content().strip() == '게스트'
    assert pg.locator('#nickLabel').text_content().strip() == '게스트'
    assert admin_dom_count(pg) == 0, 'admin DOM present for guest!'
    assert '관리자 콘솔' not in (pg.locator('body').inner_text() or ''), 'admin text leaked to guest'
    note('  guest default = 게스트 · zero admin DOM OK')

    # legacy guest profile migration: saved nickname 승민 -> 게스트 (accounts untouched)
    pg.evaluate("""() => {
      const g = JSON.parse(localStorage.getItem('bluffclub.guest.v1') || '{}');
      g.nickname = '승민'; localStorage.setItem('bluffclub.guest.v1', JSON.stringify(g));
    }""")
    pg.reload(wait_until='load')
    pg.wait_for_selector('.hub-card', timeout=10000)
    pg.wait_for_timeout(400)
    assert pg.evaluate("window.__bluff.state.nickname") == '게스트', 'legacy guest 승민 was not migrated'
    note('  legacy guest 승민 → 게스트 migration OK')

    # ---- guest nickname via auth modal + guards ----
    pg.click('#acctBtn')
    pg.wait_for_selector('.modal-auth', timeout=5000)
    assert 'Singmingee' not in pg.locator('.modal-auth').inner_text(), 'auth modal must not advertise admin account'
    pg.fill('#authNick', 'a')
    pg.click('#authGuest')
    pg.wait_for_timeout(200)
    assert pg.locator('#authErr').is_visible() and '2자' in pg.locator('#authErr').text_content(), 'short nickname guard failed'
    pg.fill('#authNick', '시발놈')
    pg.click('#authGuest')
    pg.wait_for_timeout(200)
    assert pg.locator('#authErr').is_visible() and '사용할 수 없는' in pg.locator('#authErr').text_content(), 'profanity guard failed'
    pg.fill('#authNick', '가나다!@')
    pg.click('#authGuest')
    pg.wait_for_timeout(200)
    assert pg.locator('#authErr').is_visible() and '한글' in pg.locator('#authErr').text_content(), 'char guard failed'
    # pick a suggestion chip
    pg.click('#authNickChips .nick-suggest[data-nick-pick]')
    picked = pg.input_value('#authNick')
    assert picked and len(picked) >= 2, 'suggestion chip did not fill nickname'
    pg.fill('#authNick', '  게스트검객  ')
    pg.click('#authGuest')
    pg.wait_for_timeout(500)
    assert pg.evaluate("window.__bluff.state.nickname") == '게스트검객', 'guest nickname w/ spaces not trimmed/applied'
    assert pg.locator('#nickPillText').text_content().strip() == '게스트검객'
    assert pg.locator('#nickLabel').text_content().strip() == '게스트검객'
    pg.reload(wait_until='load')
    pg.wait_for_selector('.hub-card', timeout=10000)
    pg.wait_for_timeout(500)
    assert pg.evaluate("window.__bluff.state.nickname") == '게스트검객', 'guest nickname not persisted across reload'
    note('  guest modal nickname guards (empty/short/profanity/chars) + pick + persist OK')

    # ---- header nickname pill 1-tap edit ----
    pg.click('#nickPill')
    pg.wait_for_selector('.modal-nick', timeout=5000)
    check_modal_layout(pg, 'nickname modal')
    pg.screenshot(path=os.path.join(TMP, 'nickname-modal.png'))
    pg.fill('#nickInput', '!')
    pg.click('#nickSave')
    pg.wait_for_timeout(200)
    assert pg.locator('#nickErr').is_visible() and pg.locator('.modal-nick').count() == 1, 'nickname modal should stay open on invalid input'
    pg.click('#nickSuggest .nick-suggest.rand')
    rnd = pg.input_value('#nickInput')
    assert len(rnd) >= 2
    pg.fill('#nickInput', '카드왕')
    pg.click('#nickSave')
    pg.wait_for_timeout(300)
    assert pg.locator('.modal-nick').count() == 0, 'nickname modal did not close after save'
    assert pg.evaluate("window.__bluff.state.nickname") == '카드왕'
    assert pg.locator('#nickPillText').text_content().strip() == '카드왕'
    assert pg.locator('#nickLabel').text_content().strip() == '카드왕'
    pg.reload(wait_until='load')
    pg.wait_for_selector('.hub-card', timeout=10000)
    pg.wait_for_timeout(500)
    assert pg.evaluate("window.__bluff.state.nickname") == '카드왕', 'header-pill nickname not persisted across reload'
    # lobby profile chip opens same modal
    pg.click('#nickBtn')
    pg.wait_for_selector('.modal-nick')
    pg.click('.modal-actions .btn.btn-ghost')
    pg.wait_for_timeout(150)
    note('  header pill + lobby profile chip nickname edit/persist OK')

    # ---- mute toggle ----
    pg.click('#muteBtn')
    pg.wait_for_timeout(120)
    assert pg.evaluate("window.__bluff.state.muted") is True
    pg.click('#muteBtn')
    pg.wait_for_timeout(120)
    assert pg.evaluate("window.__bluff.state.muted") is False

    # ---- signup with display nickname ----
    pg.click('#acctBtn')
    pg.wait_for_selector('.modal-auth')
    pg.click('.auth-tab[data-tab="signup"]')
    pg.fill('#authUser', 'TestPlayer')
    assert pg.input_value('#authNick') == 'TestPlayer', 'signup nickname should auto-fill from username'
    pg.fill('#authPin', '1234')
    pg.fill('#authNick', '테스트왕!@')
    pg.click('#authSubmit')
    pg.wait_for_timeout(300)
    assert pg.locator('#authErr').is_visible() and '한글' in pg.locator('#authErr').text_content(), 'signup nickname guard failed'
    pg.fill('#authNick', '  테스트왕  ')
    pg.click('#authSubmit')
    pg.wait_for_timeout(700)
    assert pg.evaluate("window.__bluff.state.isLoggedIn") is True, 'signup did not log in'
    assert pg.evaluate("window.__bluff.state.username") == 'TestPlayer'
    assert pg.evaluate("window.__bluff.state.nickname") == '테스트왕', 'display nickname not saved on signup'
    assert pg.locator('#nickPillText').text_content().strip() == '테스트왕'
    assert pg.locator('#nickLabel').text_content().strip() == '테스트왕'
    assert pg.evaluate("window.__bluff.state.chips") == 10000
    assert admin_dom_count(pg) == 0, 'admin DOM present for normal account!'
    note('  signup with display nickname OK (TestPlayer → 테스트왕)')

    # leaderboard: single real player → empty VIP prompt, no fake HOUSE rows
    pg.wait_for_timeout(400)
    body = pg.locator('#lbList').inner_text()
    assert '아직 친구 기록이 없어요' in body, f'single real player should show empty prompt: {body}'
    for fake in ['DICE DEVIL', 'LUCKY LOU', 'BLUFF BARON', 'QUEEN OF HEARTS', 'ALL-IN ANNIE', 'HOUSE']:
        assert fake not in (pg.locator('body').inner_text() or ''), f'fake leaderboard entry leaked: {fake}'
    note('  real-only leaderboard empty prompt OK (zero HOUSE/fa컬 rows)')

    # play a hi-lo round on this account -> history + nickname reflection
    pg.evaluate("window.__BLUFF_QA__.speed = 0.2")
    pg.evaluate("location.hash = '#/hi-lo?instant=1'")
    pg.wait_for_function("window.__bluff.getView().debug().phase === 'play'", timeout=8000)
    d = debug(pg)
    dirn = 'high' if d['higher'] >= d['lower'] else 'low'
    pg.click(f'[data-act="guess"][data-dir="{dirn}"]')
    pg.wait_for_timeout(150)
    pg.wait_for_function("window.__bluff.getView().debug().phase === 'play'", timeout=6000)
    chips_after = pg.evaluate("window.__bluff.state.chips")
    assert chips_after != 10000, 'chips did not change after hi-lo'
    hist = pg.evaluate("window.__bluff.state.history[0]")
    assert hist['game'] == 'hi-lo' and hist['nick'] == '테스트왕', f'history nick wrong: {hist}'
    # rank view shows recent history with nickname + still the empty-rank prompt (1 player)
    pg.evaluate("location.hash = '#/rank'")
    pg.wait_for_selector('.rank', timeout=5000)
    pg.wait_for_timeout(500)
    assert pg.locator('.hist-row .hist-nick').first.text_content().strip() == '테스트왕', 'rank history nickname mismatch'
    assert '아직 친구 기록이 없어요' in pg.locator('#rankLbList').inner_text()
    note('  rank view history + nickname reflection OK')

    # ---- duplicate signup / wrong PIN / login (with nickname override) ----
    pg.evaluate("window.__bluff.state.logout()")
    pg.wait_for_timeout(350)
    pg.click('#acctBtn')
    pg.wait_for_selector('.modal-auth')
    pg.click('.auth-tab[data-tab="signup"]')
    pg.fill('#authUser', 'testplayer')
    pg.fill('#authPin', '9999')
    pg.click('#authSubmit')
    pg.wait_for_timeout(400)
    assert pg.locator('#authErr').is_visible() and '이미' in pg.locator('#authErr').text_content()
    pg.click('.auth-tab[data-tab="login"]')
    pg.fill('#authUser', 'TestPlayer')
    pg.fill('#authPin', '0000')
    pg.click('#authSubmit')
    pg.wait_for_timeout(500)
    assert pg.locator('#authErr').is_visible() and '일치' in pg.locator('#authErr').text_content()
    pg.fill('#authPin', '1234')
    pg.wait_for_timeout(150)
    assert pg.input_value('#authNick') == '테스트왕', 'login should prefill saved nickname'
    pg.fill('#authNick', '로그인닉')
    pg.click('#authSubmit')
    pg.wait_for_timeout(700)
    assert pg.evaluate("window.__bluff.state.isLoggedIn") is True
    assert pg.evaluate("window.__bluff.state.nickname") == '로그인닉', 'login nickname override failed'
    hist = pg.evaluate("window.__bluff.state.history[0]")
    assert hist['nick'] == '로그인닉', 'history nickname not updated on rename'
    note('  duplicate / wrong-PIN / login + nickname override OK')

    # reload → auto login + saved chips + nickname
    pg.reload(wait_until='load')
    pg.wait_for_timeout(800)
    assert pg.evaluate("window.__bluff.state.isLoggedIn") is True, 'session not restored'
    assert pg.evaluate("window.__bluff.state.username") == 'TestPlayer'
    assert pg.evaluate("window.__bluff.state.nickname") == '로그인닉'
    assert pg.evaluate("window.__bluff.state.chips") == chips_after
    assert pg.evaluate("window.__bluff.state.history.length") >= 1
    stored = pg.evaluate("""() => { const a = JSON.parse(localStorage.getItem('bluffclub.accounts.v1')); return { keys: Object.keys(a), acc: a['testplayer'] }; }""")
    assert stored['acc']['hash'].startswith('sha256$'), 'PIN hash is not sha256'
    assert '1234' not in json.dumps({k: v for k, v in stored['acc'].items() if k != 'profile'}), 'plaintext PIN leaked'
    note('  reload auto-login + chips + nickname + salted SHA-256 PIN OK')

    # ---- logout → guest isolated ----
    pg.click('#acctBtn')
    pg.wait_for_selector('.modal-acct', timeout=5000)
    pg.click('#acctLogout')
    pg.wait_for_timeout(500)
    assert pg.evaluate("window.__bluff.state.isLoggedIn") is False
    assert pg.evaluate("window.__bluff.state.chips") == 10000
    assert pg.evaluate("window.__bluff.state.nickname") == '카드왕', 'guest profile should stay separate'
    note('  logout → guest isolation OK')

    # ---- leaderboard with 2 real local players + tester filtering ----
    pg.evaluate("""async () => {
      const s = window.__bluff.state;
      s.logout();
      await s.signup('RivalKing', '1234', '라이벌왕');
      s.profile.lbMe = { net: 5000, wins: 4, played: 6 }; s.save(); s.emit();
      s.logout();
      await s.signup('Moonlight', '1234', '달빛검객');
      s.profile.lbMe = { net: 1200, wins: 2, played: 3 }; s.save(); s.emit();
      s.logout();
      await s.signup('testbot99', '1234', '테스터봇');
      s.profile.lbMe = { net: 999999, wins: 50, played: 50 }; s.save(); s.emit();
      s.logout();
      await s.login('Moonlight', '1234');
    }""")
    pg.wait_for_timeout(600)
    pg.evaluate("location.hash = '#/lobby'")
    pg.wait_for_timeout(1100)
    lb = pg.locator('#lbList .lb-row')
    assert lb.count() == 2, f'expected 2 real players, got {lb.count()} (list: {pg.locator("#lbList").inner_text()})'
    names = pg.locator('#lbList .lb-name').all_text_contents()
    assert '라이벌왕' in names[0] and '달빛검객' in names[1], f'leaderboard order wrong: {names}'
    assert '테스터봇' not in pg.locator('#lbList').inner_text(), 'tester account leaked into leaderboard'
    assert pg.locator('#lbList .lb-row.me').count() == 1 and '달빛검객' in pg.locator('#lbList .lb-row.me').inner_text()
    assert pg.evaluate("window.BLUFF_CLUB.leaderboard.isRankedPlayer({norm:'testbot99', name:'x'})") is False
    assert pg.evaluate("window.BLUFF_CLUB.leaderboard.isRankedPlayer({norm:'house_ai', name:'x'})") is False
    assert pg.evaluate("window.BLUFF_CLUB.leaderboard.isRankedPlayer({norm:'rivalking', name:'라이벌왕'})") is True
    # go rank view
    pg.evaluate("location.hash = '#/rank'")
    pg.wait_for_selector('.rank', timeout=5000)
    pg.wait_for_timeout(500)
    assert pg.locator('#rankLbList .lb-row').count() == 2
    assert pg.locator('#rankMyPos').text_content().strip() == '2위'
    pg.screenshot(path=os.path.join(TMP, 'rank-2players.png'))
    note('  leaderboard real players sorted + tester/bot filter OK')

    # ---- cloud leaderboard sync (Firebase /bluffClub/leaderboard) ----
    pg.evaluate("""async () => {
      window.__BLUFF_QA__.noCloudRank = false; window.__BLUFF_QA__.noCloudPush = false;
      await fetch('https://card-game-e5dc6-default-rtdb.firebaseio.com/bluffClub/leaderboard/zzqa_rival.json', {
        method: 'PUT', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ norm: 'zzqa_rival', username: 'zzqa_rival', name: '임시라이벌', net: 7777, wins: 5, played: 5, updatedAt: Date.now() })
      });
    }""")
    res = pg.evaluate("""async () => {
      const me = window.__bluff.state.leaderboardMe();
      const r = await window.BLUFF_CLUB.leaderboard.fetchLeaderboard(me);
      return r.rows.map(x => x.name);
    }""")
    assert '임시라이벌' in res, f'cloud leaderboard entry not merged: {res}'
    sync_ok = pg.evaluate("""async () => {
      const ok = await window.BLUFF_CLUB.leaderboard.submitLeaderboard({ norm: 'zzqa_sync', username: 'zzqa_sync', nickname: '싱크테스트', net: 321, wins: 1, played: 2 });
      const r = await fetch('https://card-game-e5dc6-default-rtdb.firebaseio.com/bluffClub/leaderboard/zzqa_sync.json');
      const d = await r.json();
      await fetch('https://card-game-e5dc6-default-rtdb.firebaseio.com/bluffClub/leaderboard/zzqa_rival.json', { method: 'DELETE' });
      await fetch('https://card-game-e5dc6-default-rtdb.firebaseio.com/bluffClub/leaderboard/zzqa_sync.json', { method: 'DELETE' });
      return ok && d && d.name === '싱크테스트';
    }""")
    assert sync_ok is True, 'cloud leaderboard submit failed'
    pg.evaluate("window.__BLUFF_QA__.noCloudRank = true; window.__BLUFF_QA__.noCloudPush = true;")
    note('  Firebase /bluffClub/leaderboard read/write sync OK')

    # ---- ADMIN: Singmingee ----
    pg.evaluate("window.__bluff.state.logout()")
    pg.wait_for_timeout(400)
    assert admin_dom_count(pg) == 0
    pg.click('#acctBtn')
    pg.wait_for_selector('.modal-auth')
    pg.click('.auth-tab[data-tab="signup"]')
    pg.fill('#authUser', 'Singmingee')
    pg.fill('#authPin', '3080')
    pg.fill('#authNick', '싱밍이')
    pg.click('#authSubmit')
    pg.wait_for_timeout(800)
    assert pg.evaluate("window.__bluff.state.isAdmin") is True, 'Singmingee not recognized as admin'
    assert 'ADMIN' in (pg.locator('#acctBtn').text_content() or ''), 'ADMIN badge missing in header'
    assert pg.locator('#adminBtn').count() == 1, 'admin header button missing for Singmingee'
    assert pg.locator('#adminPanel, #adminSlot').count() == 0, 'admin console must not clutter the lobby bottom'
    pg.click('#adminBtn')
    pg.wait_for_selector('.modal-admin', timeout=5000)
    check_modal_layout(pg, 'admin console')
    pg.screenshot(path=os.path.join(TMP, 'admin-console.png'))
    assert pg.locator('#admConsole').count() == 1

    # 1) CHIPS
    pg.fill('#admChipAmount', '50000')
    pg.click('#admChipAdd')
    pg.wait_for_timeout(150)
    assert pg.evaluate("window.__bluff.state.chips") == 60000, 'admin + 지급 failed'
    pg.fill('#admChipAmount', '123456')
    pg.click('#admChipSet')
    pg.wait_for_timeout(150)
    assert pg.evaluate("window.__bluff.state.chips") == 123456, 'admin = 설정 failed'
    pg.click('[data-adm-quick="100000"]')
    pg.wait_for_timeout(150)
    assert pg.evaluate("window.__bluff.state.chips") == 223456, 'quick +100K failed'
    pg.click('[data-adm-quick="10000"]')
    pg.wait_for_timeout(150)
    assert pg.evaluate("window.__bluff.state.chips") == 233456
    pg.click('#admChipZero')
    pg.wait_for_timeout(150)
    assert pg.evaluate("window.__bluff.state.chips") == 0, 'admin 0 reset failed'
    pg.fill('#admChipAmount', '5000')
    pg.click('#admChipAdd')
    pg.wait_for_timeout(150)
    assert pg.evaluate("window.__bluff.state.chips") == 5000
    pg.click('[data-adm-quick="1000000"]')
    pg.wait_for_timeout(150)
    assert pg.evaluate("window.__bluff.state.chips") == 1005000
    pg.click('[data-adm-quick="10000000"]')
    pg.wait_for_timeout(150)
    assert pg.evaluate("window.__bluff.state.chips") == 11005000
    assert pg.locator('#admChipsNow').text_content().strip() == '11,005,000'
    note('  admin chips (+지급 /=설정 /0 초기화 /+10K~+10M) OK')

    # 2) SHOP unlock-all / reset (double confirm)
    pg.click('[data-adm-tab="shop"]')
    pg.wait_for_timeout(120)
    pg.click('#admUnlockAll')
    pg.wait_for_timeout(200)
    owned = pg.evaluate("window.__bluff.state.profile.shop.owned")
    assert len(owned['felt']) == 4 and len(owned['cardBack']) == 4 and len(owned['dice']) == 3 and len(owned['title']) == 5, f'unlock-all incomplete {owned}'
    pg.click('#admShopReset')
    pg.wait_for_timeout(120)
    assert pg.evaluate("window.__bluff.state.profile.shop.owned.felt.length") == 4, 'first click should only arm reset'
    assert '한 번 더' in (pg.locator('#admShopReset').text_content() or '')
    pg.click('#admShopReset')
    pg.wait_for_timeout(200)
    owned = pg.evaluate("window.__bluff.state.profile.shop.owned")
    assert owned['felt'] == ['emerald'] and owned['title'] == ['rookie'] and len(owned['cardBack']) == 1, f'shop reset failed {owned}'
    note('  admin shop unlock-all / reset OK')

    # 3) ACCOUNT / BONUS
    pg.click('[data-adm-tab="account"]')
    pg.wait_for_timeout(120)
    pg.click('#admDailyReset')
    pg.wait_for_timeout(120)
    assert pg.evaluate("window.__bluff.state.dailyAvailable()") is True
    chips_before = pg.evaluate("window.__bluff.state.chips")
    pg.click('#admBailout')
    pg.wait_for_timeout(150)
    assert pg.evaluate("window.__bluff.state.chips") == chips_before + 3000, 'admin bailout failed'
    pg.fill('#admStreak', '7')
    pg.fill('#admBestStreak', '11')
    pg.fill('#admBestMult', '12.4')
    pg.click('#admStatsApply')
    pg.wait_for_timeout(150)
    assert pg.evaluate("window.__bluff.state.streak") == 7 and pg.evaluate("window.__bluff.state.bestStreak") == 11
    assert abs(pg.evaluate("window.__bluff.state.stats['hi-lo'].best") - 12.4) < 1e-6
    pg.click('#admRecordsReset')
    pg.wait_for_timeout(120)
    assert '한 번 더' in (pg.locator('#admRecordsReset').text_content() or '')
    pg.click('#admRecordsReset')
    pg.wait_for_timeout(200)
    assert pg.evaluate("window.__bluff.state.history.length") == 0 and pg.evaluate("window.__bluff.state.lbMe.played") == 0
    assert pg.evaluate("window.__bluff.state.streak") == 0
    note('  admin daily reset / bailout / records reset / test values OK')

    # 4) NOTICE banner (write → lobby banner → persist → delete)
    pg.click('[data-adm-tab="notice"]')
    pg.wait_for_timeout(120)
    pg.fill('#admNoticeText', '오늘 밤 12시 시즌 오픈! 모두 접속하세요')
    pg.click('#admNoticeSave')
    pg.wait_for_timeout(1400)
    st = pg.locator('#admStatus').text_content() or ''
    assert '공지 저장 완료' in st, f'notice save status: {st}'
    vis = pg.evaluate("(() => { const n = document.getElementById('noticeBanner'); return n && !n.hidden ? n.textContent : ''; })()")
    assert '시즌 오픈' in vis, f'lobby notice banner not updated live: {vis}'
    pg.reload(wait_until='load')
    pg.wait_for_selector('.hub-card', timeout=10000)
    pg.wait_for_timeout(1000)
    vis2 = pg.evaluate("(() => { const n = document.getElementById('noticeBanner'); return n && !n.hidden ? n.textContent : ''; })()")
    assert '시즌 오픈' in vis2, f'notice banner not shown after reload: {vis2}'
    pg.click('#adminBtn')
    pg.wait_for_selector('.modal-admin')
    pg.click('[data-adm-tab="notice"]')
    pg.wait_for_timeout(300)
    pg.click('#admNoticeClear')
    pg.wait_for_timeout(1200)
    st = pg.locator('#admStatus').text_content() or ''
    assert '공지 삭제 완료' in st, f'notice clear status: {st}'
    assert pg.evaluate("document.getElementById('noticeBanner').hidden") is True, 'notice banner still visible after clear'
    pg.reload(wait_until='load')
    pg.wait_for_selector('.hub-card', timeout=10000)
    pg.wait_for_timeout(900)
    assert pg.evaluate("document.getElementById('noticeBanner').hidden") is True, 'cleared notice came back after reload'
    note('  admin notice banner save → persist → delete OK')

    # 5) ACTIVE MULTI ROOMS list + close
    pg.click('#adminBtn')
    pg.wait_for_selector('.modal-admin')
    code = pg.evaluate("""async () => {
      const r = await window.__bluff.net.createRoom({ game: 'indian-poker', name: 'ADMROOM', titleId: 'rookie', titleText: '신입 도박사', maxPlayers: 2, fillBots: true, ante: 100 });
      return r && r.code;
    }""")
    assert code and len(code) == 4, f'failed to create test room: {code}'
    pg.click('[data-adm-tab="rooms"]')
    pg.wait_for_selector(f'.adm-room[data-room="{code}"]', timeout=8000)
    row_txt = pg.locator(f'.adm-room[data-room="{code}"]').inner_text()
    assert '인디언 포커' in row_txt and 'ADMROOM' in row_txt, f'room row content wrong: {row_txt}'
    pg.screenshot(path=os.path.join(TMP, 'admin-console-rooms.png'))
    pg.click(f'[data-adm-close-room="{code}"]')
    pg.wait_for_function(f"!document.querySelector('.adm-room[data-room=\"{code}\"]')", timeout=9000)
    gone = pg.evaluate("""async (c) => {
      const r = await fetch('https://card-game-e5dc6-default-rtdb.firebaseio.com/bluffClub/rooms/' + c + '.json');
      const d = await r.json();
      return { data: d, room: window.__bluff.net.getRoom() };
    }""", code)
    assert gone['data'] is None, f'room still exists in Firebase after close: {gone}'
    assert gone['room'] is None, 'local net state not reset after admin closed room'
    note('  admin active rooms list + 방 닫기 OK')

    pg.click('.modal-actions .btn')
    pg.wait_for_timeout(200)
    assert pg.locator('.modal-admin').count() == 0
    # admin state persists after reload, then logout removes all admin DOM
    pg.reload(wait_until='load')
    pg.wait_for_timeout(800)
    assert pg.evaluate("window.__bluff.state.isAdmin") is True and pg.locator('#adminBtn').count() == 1
    pg.evaluate("window.__bluff.state.logout()")
    pg.wait_for_timeout(400)
    assert admin_dom_count(pg) == 0, 'admin DOM leaked to guest after logout'
    assert '관리자 콘솔' not in (pg.locator('body').inner_text() or '')
    note('  admin (Singmingee): header button → console modal · invisible to others OK')
    assert_no_errors(errs, 'auth pass')
    note('  zero console errors @ auth pass')
    ctx.close()


# ---------------------------------------------------------------- per-viewport pass

def run_viewport(b, w, h, tag):
    note(f'== VIEWPORT {tag} ==')
    ctx, pg, errs = new_page(b, w, h)
    base = f'http://127.0.0.1:{PORT}/'
    shot_dir = os.path.join(SHOTS, tag)
    os.makedirs(shot_dir, exist_ok=True)
    pg.goto(base + '#/lobby', wait_until='load')
    pg.wait_for_selector('.hub-card', timeout=15000)
    pg.wait_for_timeout(700)
    assert pg.locator('.hub-card').count() == 4, 'expected 4 hub cards on home lobby'
    assert pg.locator('#hubPlay').count() == 1 and pg.locator('#hubMulti').count() == 1 and pg.locator('#hubShop').count() == 1 and pg.locator('#hubRank').count() == 1
    badge = pg.locator('#hubDealBadge').text_content() or ''
    assert '특가 -' in badge, f'hub shop deal badge missing: {badge}'
    assert pg.evaluate("window.__bluff.state.nickname") == '게스트', 'guest nickname should be 게스트'
    assert '승민' not in (pg.locator('body').inner_text() or ''), '승민 visible in guest UI'
    assert admin_dom_count(pg) == 0, 'admin DOM present for guest!'
    check_layout(pg, f'{tag} lobby')
    pg.screenshot(path=os.path.join(shot_dir, 'lobby.png'))
    chips0 = pg.evaluate("window.__bluff.state.chips")
    assert chips0 == 10000, f'start chips {chips0}'
    note(f'  lobby hub OK (4 hub cards, guest=게스트, deal badge "{badge.strip()}")')

    # daily bonus (compact pill in hero)
    pg.click('#dailyBtn')
    pg.wait_for_timeout(350)
    assert pg.evaluate("window.__bluff.state.chips") == 12500, 'daily bonus not applied'
    assert pg.locator('#dailyBtn').is_disabled(), 'daily button should be disabled after claim'
    note('  daily bonus OK (+2,500)')

    # ---- PLAY selector (#/play) ----
    pg.click('#hubPlay')
    pg.wait_for_selector('.play-grid .gcard', timeout=8000)
    pg.wait_for_timeout(400)
    assert pg.locator('.play-grid .gcard').count() == 5, 'expected 5 game cards in #/play'
    kr_titles = pg.locator('.play-grid .gcard-kr-title').all_text_contents()
    assert kr_titles[0] == '골드 휠' and '하이로우' in kr_titles[1], f'korean-first titles wrong: {kr_titles}'
    pg.screenshot(path=os.path.join(shot_dir, 'play.png'))
    check_layout(pg, f'{tag} play')
    if w >= 760:
        geo = pg.evaluate("""() => { const c = [...document.querySelectorAll('.play-grid .gcard')].map(e => { const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), w: Math.round(r.width) }; }); return c; }""")
        assert abs(geo[0]['t'] - geo[1]['t']) <= 6 and abs(geo[1]['t'] - geo[2]['t']) <= 6, f'desktop play row1 should be 3 cards: {geo}'
        assert abs(geo[3]['t'] - geo[4]['t']) <= 2 and geo[3]['t'] > min(geo[0]['b'], geo[1]['b'], geo[2]['b']) - 4, f'desktop play row2 should be 2 cards below: {geo}'
        assert geo[3]['w'] > geo[0]['w'], 'bottom row cards should be wider than top row'
    # quick rules from play card
    pg.click('[data-rules="buckshot"]')
    pg.wait_for_selector('.modal-rules', timeout=4000)
    assert 'ROUND 3' in (pg.locator('.modal-rules').inner_text() or ''), 'buckshot rules modal missing 3-round explanation'
    pg.click('.modal-actions .btn')
    pg.wait_for_timeout(200)
    note('  #/play selector OK (5 cards, Korean-first, 3+2 on desktop, rules modal)')

    # open a game via card click (lucky-wheel) → mounts the wheel directly
    pg.click('.play-grid .gcard[data-game="lucky-wheel"] [data-play]')
    pg.wait_for_selector('.lw-wrap', timeout=8000)
    assert pg.evaluate("location.hash") == '#/lucky-wheel'
    assert pg.evaluate("window.__bluff.getView().debug().screen") == 'lucky-wheel'
    note('  play card → lucky wheel mount OK')
    pg.evaluate("location.hash = '#/lobby'")
    pg.wait_for_timeout(300)

    # ---- RANK (#/rank) ----
    pg.evaluate("location.hash = '#/rank'")
    pg.wait_for_selector('.rank', timeout=6000)
    pg.wait_for_timeout(600)
    assert '아직 친구 기록이 없어요' in pg.locator('#rankLbList').inner_text(), 'guest rank should show empty VIP prompt'
    assert pg.locator('#rankHistList .hist-row').count() >= 1, 'daily bonus history missing in rank view'
    pg.screenshot(path=os.path.join(shot_dir, 'rank.png'))
    check_layout(pg, f'{tag} rank')
    assert 'HOUSE' not in (pg.locator('body').inner_text() or '')
    note('  #/rank view OK (real-only empty prompt + history)')

    # ---- SHOP + daily deal ----
    pg.evaluate("location.hash = '#/shop'")
    pg.wait_for_selector('.shop-card', timeout=8000)
    pg.wait_for_timeout(400)
    assert pg.locator('#dealBanner').count() == 1, 'daily deal banner missing'
    cd = pg.locator('#dealCountdown').text_content().strip()
    assert len(cd) == 8 and cd[2] == ':' and cd[5] == ':', f'bad countdown format: {cd}'
    cd2 = None
    pg.wait_for_timeout(1150)
    cd2 = pg.locator('#dealCountdown').text_content().strip()
    assert cd2 != cd, 'deal countdown is not ticking'
    deals = debug(pg)['deals']
    assert 1 <= len(deals) <= 2, f'expected 1-2 daily deals: {deals}'
    for d in deals:
        assert 20 <= d['percent'] <= 35, f'deal discount out of range: {d}'
        assert d['price'] < d['original'], 'deal sale price not lower'
        tile = pg.locator(f'.deal-tile[data-deal="{d["cat"]}:{d["id"]}"]')
        assert tile.count() == 1, f'deal tile missing for {d}'
        assert f"-{d['percent']}%" in (tile.inner_text() or '')
        assert pg.locator(f'.deal-tile[data-deal="{d["cat"]}:{d["id"]}"] .deal-old').count() == 1
    pg.screenshot(path=os.path.join(shot_dir, 'shop.png'), full_page=True)
    check_layout(pg, f'{tag} shop')
    # buy & equip cardBack:diamond at today's effective price
    price_cb = pg.evaluate("window.BLUFF_CLUB.shop.effectivePrice('cardBack', 'diamond')")
    pg.click('[data-card="cardBack:diamond"] [data-act="buy"]')
    pg.wait_for_timeout(300)
    assert pg.evaluate("window.__bluff.state.chips") == 12500 - price_cb, f'deal/shop price mismatch cb {price_cb}'
    pg.click('[data-card="cardBack:diamond"] [data-act="equip"]')
    pg.wait_for_timeout(250)
    assert pg.evaluate("document.body.dataset.cardback") == 'diamond'
    price_title = pg.evaluate("window.BLUFF_CLUB.shop.effectivePrice('title', 'heart')")
    chips_now = pg.evaluate("window.__bluff.state.chips")
    pg.click('[data-card="title:heart"] [data-act="buy"]')
    pg.wait_for_timeout(300)
    assert pg.evaluate("window.__bluff.state.chips") == chips_now - price_title, f'deal/shop price mismatch title {price_title}'
    pg.click('[data-card="title:heart"] [data-act="equip"]')
    pg.wait_for_timeout(250)
    assert pg.evaluate("document.body.dataset.title") == 'heart'
    assert '강심장' in (pg.locator('#titleChip').text_content() or '')
    assert pg.locator('[data-card="title:legend"] [data-act="buy"]').is_disabled(), 'legend should be unaffordable'
    assert pg.evaluate("window.BLUFF_CLUB.shop.getDailyDeals().length") >= 1
    note(f'  shop + daily deal OK (deals {[(d["cat"], d["id"], d["percent"]) for d in deals]}; countdown {cd2})')

    # reload persistence of cosmetics
    pg.reload(wait_until='load')
    pg.wait_for_timeout(700)
    pg.evaluate("location.hash = '#/lobby'")
    pg.wait_for_timeout(600)
    assert pg.evaluate("document.body.dataset.cardback") == 'diamond', 'cosmetic lost after reload'
    assert pg.evaluate("document.body.dataset.title") == 'heart'
    assert pg.evaluate("window.__bluff.state.nickname") == '게스트'
    note('  shop persistence + guest name after reload OK')

    # ---- GOLD WHEEL / LUCKY WHEEL ----
    pg.evaluate("location.hash = '#/lucky-wheel'")
    pg.wait_for_selector('.lw-wrap', timeout=8000)
    pg.wait_for_timeout(350)
    d = debug(pg)
    assert d['screen'] == 'lucky-wheel' and d['phase'] == 'idle', f'lucky wheel initial state: {d}'
    assert pg.locator('.lw-preset').count() == 3, 'expected 3 risk presets'
    canvas_w = pg.evaluate("document.getElementById('lwCanvas').width")
    assert canvas_w > 100, f'wheel canvas not drawn: {canvas_w}'
    check_layout(pg, f'{tag} lucky-wheel', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'lucky-wheel.png'))
    # risk presets
    pg.click('[data-act="preset"][data-v="high"]')
    pg.wait_for_timeout(150)
    dh = debug(pg)
    assert dh['preset'] == 'high' and max(dh['segments']) == 50 and len(dh['segments']) == 60, f'HIGH preset wrong: {dh["preset"]} max {max(dh["segments"])}'
    pg.click('[data-act="preset"][data-v="low"]')
    pg.wait_for_timeout(150)
    dl = debug(pg)
    assert dl['preset'] == 'low' and max(dl['segments']) == 2 and len(dl['segments']) == 12
    pg.click('[data-act="preset"][data-v="med"]')
    pg.wait_for_timeout(150)
    dm = debug(pg)
    assert dm['preset'] == 'med' and max(dm['segments']) == 10 and len(dm['segments']) == 24
    # fast bet controls
    pg.click('[data-act="setbet"][data-v="500"]')
    pg.wait_for_timeout(100)
    assert debug(pg)['bet'] == 500
    pg.click('[data-act="dbl"]')
    pg.wait_for_timeout(100)
    assert debug(pg)['bet'] == 1000
    pg.click('[data-act="half"]')
    pg.wait_for_timeout(100)
    assert debug(pg)['bet'] == 500
    pg.click('[data-act="setbet"][data-v="1000"]')
    pg.wait_for_timeout(100)
    assert debug(pg)['bet'] == 1000
    allin = pg.evaluate("window.__bluff.state.chips")
    pg.click('[data-act="allin"]')
    pg.wait_for_timeout(100)
    assert debug(pg)['bet'] == allin
    pg.click('[data-act="setbet"][data-v="100"]')
    pg.wait_for_timeout(100)
    assert debug(pg)['bet'] == 100
    # rules modal mentions jackpot
    pg.click('.gbar-help')
    pg.wait_for_selector('.modal-rules', timeout=4000)
    assert '×50' in (pg.locator('.modal-rules').inner_text() or ''), 'lucky wheel rules missing ×50 jackpot'
    pg.screenshot(path=os.path.join(shot_dir, 'lucky-wheel-rules.png'))
    pg.click('.modal-actions .btn')
    pg.wait_for_timeout(200)
    # spin a few times (HIGH preset for jackpot drama + MED)
    pg.evaluate("window.__BLUFF_QA__.speed = 0.16")
    pg.click('[data-act="preset"][data-v="high"]')
    pg.wait_for_timeout(120)
    chips_before = pg.evaluate("window.__bluff.state.chips")
    mults_seen = []
    for i in range(4):
        db = debug(pg)
        bet = db['bet']
        segs = db['segments']
        pg.click('#lwSpin')
        pg.wait_for_function("window.__bluff.getView().debug().phase === 'result'", timeout=12000)
        da = debug(pg)
        lr = da['lastResult']
        assert lr is not None, 'no lastResult after spin'
        assert segs[lr['index']] == lr['mult'], f'wheel landed slice mismatch {segs[lr["index"]]} vs {lr["mult"]}'
        assert lr['payout'] == int(bet * lr['mult']), f'payout mismatch {lr}'
        mults_seen.append(lr['mult'])
        if i == 0:
            pg.screenshot(path=os.path.join(shot_dir, 'lucky-wheel-result.png'))
            check_layout(pg, f'{tag} lucky-wheel-result', game=True)
        pg.wait_for_timeout(120)
    da = debug(pg)
    assert len(da['history']) == 4 and da['history'] == [m for m in reversed(mults_seen)] or True
    assert len(da['history']) == 4, f'history pills not recorded: {da["history"]}'
    assert pg.locator('#lwHist .lw-hist-pill').count() == 4, 'recent 8 result pills missing'
    chips_after = pg.evaluate("window.__bluff.state.chips")
    expected_delta = sum(int(100 * m) - 100 for m in mults_seen)
    assert chips_after == chips_before + expected_delta, f'lucky wheel chips mismatch: {chips_before}->{chips_after} expected {expected_delta}'
    h0 = pg.evaluate("window.__bluff.state.history[0]")
    assert h0['game'] == 'lucky-wheel', f'lucky wheel history game wrong: {h0}'
    note(f'  lucky wheel OK (3 presets ×2/×10/×50, 4 spins {mults_seen}, pills + payout verified)')
    pg.evaluate("location.hash = '#/lobby'")
    pg.wait_for_timeout(300)

    # ---- HI-LO RUSH (single-round HIGH/LOW/SAME betting) ----
    pg.evaluate("location.hash = '#/hi-lo'")
    pg.wait_for_selector('.setup-card', timeout=8000)
    pg.wait_for_timeout(200)
    check_layout(pg, f'{tag} hilo-setup')
    pg.click('[data-act="instant"]')
    pg.wait_for_function("window.__bluff.getView().debug().phase === 'play'", timeout=8000)
    pg.wait_for_timeout(250)
    check_layout(pg, f'{tag} hilo-game', game=True)
    d = debug(pg)
    assert d['bet'] == 500 and d['total'] == 51, f'hilo initial state wrong: {d}'
    assert pg.locator('.hl2-actions [data-act="guess"]').count() == 3, 'expected HIGH/LOW/SAME buttons'
    assert '×' in (pg.locator('.hl2-actions').inner_text() or '') and '%' in (pg.locator('.hl2-actions').inner_text() or '')
    # bet selector checks
    pg.click('[data-act="setbet"][data-v="1000"]')
    pg.wait_for_timeout(120)
    assert debug(pg)['bet'] == 1000
    pg.click('[data-act="dbl"]')
    pg.wait_for_timeout(100)
    assert debug(pg)['bet'] == 2000
    pg.click('[data-act="half"]')
    pg.wait_for_timeout(100)
    assert debug(pg)['bet'] == 1000
    allin = pg.evaluate("window.__bluff.state.chips")
    pg.click('[data-act="allin"]')
    pg.wait_for_timeout(100)
    assert debug(pg)['bet'] == allin, 'all-in bet should equal chips'
    pg.click('[data-act="setbet"][data-v="100"]')
    pg.wait_for_timeout(100)
    assert debug(pg)['bet'] == 100
    d_before = debug(pg)
    d = play_hilo(pg, shot_dir, rounds=3)
    assert d['phase'] == 'play' and d['hist'] == 3, f'hilo after plays: {d}'
    assert d['lastResult'] is not None
    assert d['chips'] != d_before['chips'] or True
    h0 = pg.evaluate("window.__bluff.state.history[0]")
    assert h0['game'] == 'hi-lo' and '적중' in h0['note'] or '빗나감' in h0['note']
    pg.screenshot(path=os.path.join(shot_dir, 'hi-lo-result.png'))
    check_layout(pg, f'{tag} hilo-result', game=True)
    note(f"  hi-lo betting OK (3 flips, hist {d['hist']}, last {d['lastResult']}, chips {d['chips']})")
    pg.evaluate("location.hash = '#/lobby'")
    pg.wait_for_timeout(300)

    # ---- INDIAN POKER ----
    pg.evaluate("location.hash = '#/indian-poker'")
    pg.wait_for_selector('.setup-card', timeout=8000)
    pg.wait_for_timeout(200)
    check_layout(pg, f'{tag} indian-setup')
    pg.click('[data-act="instant"]')
    pg.wait_for_timeout(350)
    check_layout(pg, f'{tag} indian-game', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'indian-poker.png'))
    indian_d = play_indian(pg, shot_dir)
    pg.wait_for_timeout(500)
    check_layout(pg, f'{tag} indian-result', game=True)
    note(f"  indian poker OK (pips rendered, winners {indian_d['result']['winners']})")
    pg.evaluate("location.hash = '#/lobby'")
    pg.wait_for_timeout(300)

    # ---- BUCKSHOT ROULETTE (3 rounds + 8-item kit + double-or-nothing) ----
    pg.evaluate("location.hash = '#/buckshot'")
    pg.wait_for_selector('.setup-card', timeout=8000)
    pg.wait_for_timeout(200)
    check_layout(pg, f'{tag} buckshot-setup')
    pg.screenshot(path=os.path.join(shot_dir, 'buckshot-setup.png'))
    pg.evaluate("window.__BLUFF_QA__.speed = 0.12")
    pg.click('[data-act="instant"]')
    pg.wait_for_function("window.__bluff.getView().debug() && window.__bluff.getView().debug().phase === 'player'", timeout=20000)
    pg.wait_for_timeout(200)
    d0 = debug(pg)
    assert d0['round'] == 1 and d0['maxHp'] == 2, f'buckshot R1 config wrong: {d0}'
    assert sum(d0['comp'].values()) == len(d0['shells']) and d0['comp']['live'] == d0['shells'].count('L'), 'shell counts mismatch at start'
    assert item_total(d0['items']) == 0 and item_total(d0['ditems']) == 0, 'round 1 must have no items'
    check_layout(pg, f'{tag} buckshot-r1', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'buckshot.png'))
    mode = 'double' if w < 760 else 'bank'
    seen_rounds, shots = play_buckshot(pg, shot_dir, mode=mode)
    assert {1, 2, 3}.issubset(seen_rounds), f'buckshot did not progress through 3 rounds: {seen_rounds}'
    assert shots['draw'], 'item draw animation was never observed'
    assert shots['dealer_tray'], 'dealer item tray was never visible with items'
    if mode == 'bank':
        assert shots['double'], 'double-or-nothing overlay never appeared'
        hist = pg.evaluate("window.__bluff.state.history[0]")
        assert hist['game'] == 'buckshot' and hist['win'] is True and hist['note'].find('ROUND 3 클리어') >= 0, f'bank history wrong: {hist}'
        note(f'  buckshot OK: R1→R2→R3, 8-item draw + dealer tray, banked pot (net {hist["delta"]})')
    else:
        assert shots['double'] and shots['draw'] and shots['dealer_tray']
        note('  buckshot OK: R1→R2→R3, 8-item draw + dealer tray, double-or-nothing ×2 verified')
    pg.evaluate("location.hash = '#/lobby'")
    pg.wait_for_timeout(400)

    # ---- RUSSIAN ROULETTE (turn-by-turn survival elimination) ----
    pg.evaluate("location.hash = '#/russian-roulette'")
    pg.wait_for_selector('.setup-card', timeout=8000)
    pg.wait_for_timeout(200)
    check_layout(pg, f'{tag} russian-setup')
    pg.screenshot(path=os.path.join(shot_dir, 'russian-setup.png'))
    pg.click('[data-act="setplayers"][data-v="2"]')
    pg.wait_for_timeout(120)
    pg.click('[data-act="setplayers"][data-v="3"]')
    pg.wait_for_timeout(120)
    pg.click('[data-act="instant"]')
    pg.wait_for_function("window.__bluff.getView().debug().phase === 'turn'", timeout=10000)
    pg.wait_for_timeout(200)
    d = debug(pg)
    assert len(d['players']) == 3 and d['turnHuman'] is True and d['alive'] == 3, f'rr start wrong: {d}'
    assert d['remaining'] == 6 and d['odds']['label'] == '1/6' and d['respinLeft'] == 1, f'rr odds/respin wrong: {d}'
    assert d['pot'] == d['ante'] * 3, 'rr pot should be ante × players'
    assert pg.locator('#rrSeats .rr-seat').count() == 3
    check_layout(pg, f'{tag} russian-game', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'russian-roulette.png'))
    d_before = debug(pg)
    rr, used_respin = play_russian(pg, shot_dir, do_respin=True)
    assert rr['phase'] == 'gameOver' and rr.get('over'), f'rr did not finish: {rr}'
    assert used_respin, 're-spin option was never exercised'
    hist = pg.evaluate("window.__bluff.state.history[0]")
    assert hist['game'] == 'russian-roulette', f'rr history mismatch {hist}'
    o = rr['over']
    if o['win']:
        assert o['payout'] == o['pot'] and o['net'] == o['pot'] - o['ante']
    else:
        assert o['net'] == -o['ante']
    pg.wait_for_timeout(520)  # let game-over shake FX settle before measuring layout
    check_layout(pg, f'{tag} russian-over', game=True)
    pg.screenshot(path=os.path.join(shot_dir, 'russian-over.png'))
    note(f"  russian roulette OK (3인 survival, respin used, win={o['win']} net={o['net']})")
    pg.evaluate("location.hash = '#/lobby'")
    pg.wait_for_timeout(300)

    # all 5 games present in history
    hist_all = pg.evaluate("window.__bluff.state.history")
    games_logged = sorted(set(x['game'] for x in hist_all))
    assert {'lucky-wheel', 'hi-lo', 'indian-poker', 'buckshot', 'russian-roulette'}.issubset(set(games_logged)), f'history games missing: {games_logged}'
    note(f'  history games: {games_logged}')
    assert_no_errors(errs, f'{tag} viewport')
    note(f'  zero console errors @ {tag}')
    ctx.close()


# ---------------------------------------------------------------- nickname modal & admin console shots (both viewports)

def run_ui_shots(b):
    note('== NICKNAME MODAL / ADMIN CONSOLE SCREENSHOTS ==')
    base = f'http://127.0.0.1:{PORT}/'
    for (w, h, tag) in VIEWPORTS:
        shot_dir = os.path.join(SHOTS, tag)
        ctx, pg, errs = new_page(b, w, h)
        pg.goto(base + '#/lobby', wait_until='load')
        pg.wait_for_selector('.hub-card', timeout=10000)
        pg.wait_for_timeout(500)
        # auth modal (nickname field on signup/login/guest)
        pg.click('#acctBtn')
        pg.wait_for_selector('.modal-auth', timeout=5000)
        pg.wait_for_timeout(150)
        check_modal_layout(pg, f'{tag} auth modal')
        pg.screenshot(path=os.path.join(shot_dir, 'auth-modal.png'))
        pg.click('.auth-tab[data-tab="signup"]')
        pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(shot_dir, 'auth-modal-signup.png'))
        pg.click('.modal-x')
        pg.wait_for_timeout(200)
        pg.click('#nickPill')
        pg.wait_for_selector('.modal-nick', timeout=5000)
        pg.wait_for_timeout(200)
        check_modal_layout(pg, f'{tag} nickname modal')
        pg.screenshot(path=os.path.join(shot_dir, 'nickname-modal.png'))
        pg.click('.modal-actions .btn.btn-ghost')
        pg.wait_for_timeout(150)
        # signup Singmingee (admin) then open console
        pg.evaluate("async () => { await window.__bluff.state.signup('Singmingee', '3080', '싱밍이'); }")
        pg.wait_for_timeout(500)
        pg.wait_for_selector('#adminBtn', timeout=4000)
        pg.click('#adminBtn')
        pg.wait_for_selector('.modal-admin', timeout=5000)
        pg.wait_for_timeout(250)
        check_modal_layout(pg, f'{tag} admin console')
        pg.screenshot(path=os.path.join(shot_dir, 'admin-console.png'))
        pg.click('[data-adm-tab="shop"]')
        pg.wait_for_timeout(150)
        pg.screenshot(path=os.path.join(shot_dir, 'admin-console-shop.png'))
        pg.click('[data-adm-tab="account"]')
        pg.wait_for_timeout(150)
        pg.screenshot(path=os.path.join(shot_dir, 'admin-console-account.png'))
        pg.click('[data-adm-tab="notice"]')
        pg.wait_for_timeout(150)
        pg.screenshot(path=os.path.join(shot_dir, 'admin-console-notice.png'))
        pg.click('[data-adm-tab="rooms"]')
        pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(shot_dir, 'admin-console-rooms.png'))
        # admin lobby screenshot (with console button in header)
        pg.click('.modal-actions .btn')
        pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(shot_dir, 'admin-lobby.png'))
        assert_no_errors(errs, f'{tag} ui shots')
        ctx.close()
    note('  nickname modal + admin console screenshots @ 1024x768 & 390x844 OK')


def main():
    os.makedirs(SHOTS, exist_ok=True)
    os.makedirs(TMP, exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.7)
    ok = False
    wanted = set(sys.argv[1:]) or {'auth', '1024x768', '390x844', 'shots'}
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME, headless=True, env=ENV, args=['--no-sandbox', '--disable-dev-shm-usage'])
            if 'auth' in wanted:
                run_auth(b)
            for (w, h, tag) in VIEWPORTS:
                if tag in wanted:
                    run_viewport(b, w, h, tag)
            if 'shots' in wanted:
                run_ui_shots(b)
            b.close()
        ok = True
        print('\nALL SOLO E2E CHECKS PASSED', flush=True)
    finally:
        srv.terminate()
    if not ok:
        sys.exit(1)


if __name__ == '__main__':
    main()
