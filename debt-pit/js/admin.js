// DEBT PIT v2.5.0 — hidden operator (ADMIN) console.
// Hidden entry only: 5 quick taps on the home version label (≤2.5 s) · URL #admin (consumed once) · Ctrl+Shift+A.
// Nothing is mounted into the DOM and no global exists before the SHA-256 code gate is passed.
// Never mentioned in public help / credits / patch notes.

import { isAdminUnlocked, verifyAdminCode, setAdminUnlocked } from './admin-lock.js?v=3.0.0';
import { presenceState, getOnline, countOnline, subscribePresence, listAdminLogs, clearAdminLogs } from './presence.js?v=3.0.0';

let H = null;              // hooks from app.js
let root = null;           // #dpAdminRoot
let fab = null;            // floating ADMIN chip (only after unlock)
let unlocked = false;
let panelOpen = false;
let tab = 'status';
let statusMsg = '';
let statusKind = '';
let gateErr = '';
let failCount = 0;
let lockUntil = 0;
let armed = null;          // { key, until }
let charmQuery = '';
let charmKind = 'all';
let charmRarity = 'all';
let charmCap = 80;
let forceGrid = null;      // 15-symbol force grid
let keyTypeSel = 'skull';
let tapTimes = [];
let hashHandled = false;
// v3.0.0 — 접속자(presence) + 유저 로그(adminLogs) 상태 (관리자 콘솔 전용)
const LOG = { loaded: false, loading: false, ok: null, list: [], reason: '', q: '', type: 'all', hideOps: false, cap: 60, error: '', ts: 0 };

const $ = (s, r) => (r || root || document).querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => { const v = Number(n) || 0; return Math.round(v).toLocaleString('en-US'); };

const TABS = [
  ['status', '상태'],
  ['presence', '접속자'],
  ['logs', '유저 로그'],
  ['economy', '코인 · 티켓 · ATM'],
  ['deadline', '데드라인'],
  ['charms', '유물 208'],
  ['test', '테스트 · 카드'],
];

function D() { return H.data; }
function G() { return H.game; }
function R() { return H.game.run; }
function REC() { return H.game.records; }
function kindOf(d) { return d ? (d.kind || d.type || 'passive') : 'passive'; }
function isBtn(d) { return !!d && (d.kind === 'button' || d.type === 'button'); }
function kindLabel(d) {
  const k = kindOf(d);
  return ({ passive: '패시브', button: '버튼', instant: '즉발', sacred: '성역', corpse: '시체', curse: '저주' })[k] || k;
}
function rarityLabel(d) { const r = D().RARITY[d.rarity]; return r ? r.label : (d.rarity || '일반'); }

// ── status / footer ──────────────────────────────────────────────────────────
function setStatus(msg, kind) { statusMsg = String(msg || ''); statusKind = kind || ''; paintStatus(); }
function paintStatus() {
  const el = $('#dpAdmStatus');
  if (el) { el.textContent = statusMsg || '관리자 콘솔 준비됨'; el.className = 'dpa-status' + (statusKind ? ' ' + statusKind : ''); }
}

// ── guards ───────────────────────────────────────────────────────────────────
function guardRun() {
  const r = R();
  if (!r) { setStatus('런이 없습니다.', 'err'); return false; }
  if (H.api.isBusy && H.api.isBusy()) { setStatus('지금 스핀·연출 중입니다 — 끝난 뒤 다시 시도하세요.', 'err'); return false; }
  if (H.api.screen() === 'home' && !H.api.hasSave()) {
    setStatus('아직 저장된 런이 없습니다 — [새 런 시작]을 누른 뒤 조작하세요.', 'err');
    return false;
  }
  return true;
}
function after(msg, kind) {
  try { G().syncRecords(); } catch (_) {}
  try { H.save(); } catch (_) {}
  try { H.renderAll(); } catch (_) {}
  try { H.refreshHomeButtons(); } catch (_) {}
  try { H.refreshSlotScreen(); } catch (_) {}
  try { H.updateRoomDisplays && H.updateRoomDisplays(); } catch (_) {}
  statusMsg = msg || ''; statusKind = kind || 'ok';
  if (panelOpen) renderPanel();
}
function armOrRun(key, label, run) {
  if (armed && armed.key === key && Date.now() < armed.until) { armed = null; run(); return; }
  armed = { key, until: Date.now() + 2600 };
  setStatus(`한 번 더 누르면 실행됩니다: ${label}`, 'warn');
  if (panelOpen) renderPanel();
}

// ── gate (code modal) ────────────────────────────────────────────────────────
function ensureRoot() {
  if (!root) root = document.getElementById('dpAdminRoot');
  if (!root) { root = document.createElement('div'); root.id = 'dpAdminRoot'; document.body.appendChild(root); }
  if (!root._dpAdmBound) {
    root._dpAdmBound = true;
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('input', onInput);
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target && e.target.id === 'dpAdmCode') { e.preventDefault(); submitGate(); }
    });
  }
  return root;
}

function showGate() {
  ensureRoot();
  gateErr = '';
  const locked = Date.now() < lockUntil;
  root.innerHTML = `<div class="dpa-back" id="dpAdmBack">
    <div class="dpa-gate" role="dialog" aria-modal="true" aria-label="admin gate">
      <small class="dpa-kicker">RESTRICTED · OPERATOR ONLY</small>
      <b class="dpa-gate-title">관리자 코드</b>
      <p class="dpa-gate-sub">${locked ? `너무 많이 틀렸습니다 — ${Math.ceil((lockUntil - Date.now()) / 1000)}초 뒤 다시 시도하세요.` : '코드를 입력하세요.'}</p>
      <input type="password" id="dpAdmCode" class="dpa-input" autocomplete="off" spellcheck="false" maxlength="64" ${locked ? 'disabled' : ''} placeholder="관리자 코드">
      <div class="dpa-gate-row">
        <button type="button" class="dpa-btn gold" data-admact="gate-go" ${locked ? 'disabled' : ''}>확인</button>
        <button type="button" class="dpa-btn ghost" data-admact="gate-close">닫기</button>
      </div>
      <div class="dpa-gate-err" id="dpAdmGateErr">${esc(gateErr)}</div>
    </div>
  </div>`;
  setTimeout(() => { const inp = $('#dpAdmCode'); if (inp) { try { inp.focus(); } catch (_) {} } }, 60);
}

async function submitGate() {
  const inp = $('#dpAdmCode');
  const errEl = $('#dpAdmGateErr');
  if (Date.now() < lockUntil) { if (errEl) errEl.textContent = `잠시 후 다시 시도하세요 (${Math.ceil((lockUntil - Date.now()) / 1000)}초)`; return; }
  const val = inp ? String(inp.value || '') : '';
  if (!val.trim()) { if (errEl) errEl.textContent = '코드를 입력하세요.'; return; }
  const ok = await verifyAdminCode(val);
  if (inp) inp.value = '';
  if (!ok) {
    failCount += 1;
    let msg = '관리자 코드가 올바르지 않습니다.';
    if (failCount >= 5) { lockUntil = Date.now() + 30000; failCount = 0; msg = '관리자 코드가 올바르지 않습니다. — 30초 동안 입력이 잠깁니다.'; showGate(); return; }
    gateErr = msg;
    if (errEl) errEl.textContent = msg;
    return;
  }
  failCount = 0;
  setAdminUnlocked();
  unlockAndOpen();
}

function closeGate() { if (root && !panelOpen) root.innerHTML = ''; }

// ── unlock + panel ───────────────────────────────────────────────────────────
function unlockAndOpen() {
  unlocked = true;
  ensureRoot();
  if (!fab) {
    fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'dpAdminFab';
    fab.className = 'dpa-fab';
    fab.textContent = 'ADMIN';
    fab.setAttribute('aria-label', '관리자 콘솔 열기');
    fab.addEventListener('click', () => { if (panelOpen) closePanel(); else openPanel(); });
    document.body.appendChild(fab);
  }
  fab.hidden = true; // hidden while the panel itself is open
  window.__DP_ADMIN__ = {
    open: () => openPanel(), close: () => closePanel(), isOpen: () => panelOpen, tab: (t) => setTab(t),
    state: () => R(), records: () => REC(), unlocked: () => true,
    giveCharm: (id, trait) => giveCharm(id, trait), setForce: (o) => { G().force = o || null; return G().force; },
    forceGrid: () => (forceGrid ? forceGrid.slice() : null),
  };
  openPanel();
}

function openPanel() {
  if (!isAdminUnlocked() && !unlocked) { showGate(); return; }
  unlocked = true;
  ensureRoot();
  panelOpen = true;
  if (fab) fab.hidden = true;
  renderPanel();
}

function closePanel() {
  panelOpen = false;
  if (root) root.innerHTML = '';
  if (fab && unlocked) fab.hidden = false;
}

function setTab(t) {
  tab = t;
  charmCap = 80;
  if (panelOpen) renderPanel();
  if (t === 'logs' && !LOG.loaded && !LOG.loading) loadLogs(true);
}

// ── panel shell ──────────────────────────────────────────────────────────────
function renderPanel() {
  if (!panelOpen || !root) return;
  const prevBody = $('#dpAdmBody');
  const sc = prevBody ? prevBody.scrollTop : 0;
  root.innerHTML = `<div class="dpa-back" id="dpAdmBack">
    <div class="dpa-panel" role="dialog" aria-modal="true" aria-label="DEBT PIT admin console">
      <div class="dpa-head">
        <div class="dpa-head-l">
          <small class="dpa-kicker">DEBT PIT · ADMIN CONSOLE</small>
          <b>v${esc(D().DP_VERSION || '3.0.0')} · ${esc(panelSub())}</b>
        </div>
        <span class="dpa-live-badge" id="dpAdmLiveBadge" title="실시간 접속자 (90초 TTL)"><i class="dpa-live-dot"></i><b class="tabular">${(() => { try { return countOnline(); } catch (_) { return 0; } })()}</b>명 접속 중</span>
        <button type="button" class="dpa-x" data-admact="panel-close" aria-label="닫기">✕</button>
      </div>
      <div class="dpa-tabs" role="tablist">
        ${TABS.map(([id, label]) => `<button type="button" class="dpa-tab ${tab === id ? 'on' : ''}" data-admtab="${id}" role="tab">${esc(label)}</button>`).join('')}
      </div>
      <div class="dpa-body" id="dpAdmBody">${tabHTML()}</div>
      <div class="dpa-status" id="dpAdmStatus">${esc(statusMsg || '관리자 콘솔 준비됨')}</div>
    </div>
  </div>`;
  const st = $('#dpAdmStatus');
  if (st) { st.textContent = statusMsg || '관리자 콘솔 준비됨'; st.className = 'dpa-status' + (statusKind ? ' ' + statusKind : ''); }
  const body = $('#dpAdmBody');
  if (body) body.scrollTop = sc;
  if (tab === 'charms') paintCharmList();
}

function panelSub() {
  const r = R();
  if (!r) return 'no run';
  return `D${r.deadlineIdx} · R${Math.min(r.round, r.roundsTotal)}/${r.roundsTotal} · ${r.phase} · ${fmt(r.coins + r.atm)}/${fmt(r.debt)}`;
}

// ── tab: status ──────────────────────────────────────────────────────────────
function card(label, value) { return `<div class="dpa-card"><small>${esc(label)}</small><b>${esc(value)}</b></div>`; }

function tabStatus() {
  const r = R(), rec = REC();
  const cdLeft = r.phase === 'countdown' ? Math.max(0, Math.ceil(G().countdownLeft() / 1000)) : 0;
  const forceTxt = G().force ? JSON.stringify(G().force) : '없음';
  const hist = Array.isArray(r.callHistory) ? r.callHistory : [];
  const keysEarned = Array.isArray(r.keysEarned) ? r.keysEarned : [];
  const corpse = r.corpseFound ? Object.keys(r.corpseFound).filter((k) => r.corpseFound[k]) : [];
  let raw = '';
  try { raw = JSON.stringify(r, null, 1); } catch (_) { raw = '{}'; }
  const drawerKeys = Array.isArray(rec.drawerKeys) ? rec.drawerKeys : [false, false, false, false];
  return `
    <div class="dpa-sec">
      <h4>런 상태</h4>
      <div class="dpa-cards">
        ${card('데드라인', `D${r.deadlineIdx} (최고 D${r.deadlineReached || 1})`)}
        ${card('라운드', `${r.round} / ${r.roundsTotal}`)}
        ${card('phase', String(r.phase))}
        ${card('코인', fmt(r.coins))}
        ${card('ATM', fmt(r.atm))}
        ${card('빚', fmt(r.debt))}
        ${card('티켓', String(r.tickets))}
        ${card('슬롯', `${r.charms.length} / ${r.slots}`)}
        ${card('기억 카드', r.card || '없음')}
        ${card('하드', r.hard ? 'ON' : 'OFF')}
        ${card('666 누적', String(r.curseCount || 0))}
        ${card('카운트다운', r.phase === 'countdown' ? `${cdLeft}초` : '—')}
        ${card('열쇠 제안', String(r.keyOffer || '—'))}
        ${card('열쇠', r.keyTaken ? `${r.keyType || '?'} (보유)` : '—')}
        ${card('엔딩', r.endingKind || '—')}
        ${card('다음 스핀 강제', forceTxt.length > 70 ? forceTxt.slice(0, 70) + '…' : forceTxt)}
      </div>
    </div>
    <div class="dpa-sec">
      <h4>기록 (records)</h4>
      <div class="dpa-cards">
        ${card('도전', String(rec.runs || 0))}
        ${card('탈출', String(rec.escapes || 0))}
        ${card('최고 D', String(rec.bestDeadline || 0))}
        ${card('최고 1스핀', fmt(rec.bestSingleSpin || 0))}
        ${card('굿 · 배드', `${rec.goodEndings || 0} · ${rec.badEndings || 0}`)}
        ${card('하드 해금', rec.hardUnlocked ? '해금' : '잠김')}
        ${card('메모리 팩', String(rec.packs || 0))}
        ${card('서랍 열쇠', drawerKeys.map((b) => (b ? '🔓' : '🔒')).join(' '))}
        ${card('기억 카드', `${Object.keys(rec.cards || {}).length} / ${D().MEMORY_CARDS.length}`)}
        ${card('유물 도감', `${Object.keys(rec.charmsSeen || {}).length} / ${D().CHARMS.length}`)}
      </div>
    </div>
    <div class="dpa-sec">
      <h4>런 로그</h4>
      <div class="dpa-log">
        <div><span>전화 이력</span><b>${hist.length ? esc(hist.join(' → ')) : '—'}</b></div>
        <div><span>획득 열쇠</span><b>${keysEarned.length ? esc(keysEarned.join(', ')) : '—'}</b></div>
        <div><span>발견 시체</span><b>${corpse.length ? esc(corpse.join(', ')) : '—'}</b></div>
        <div><span>스핀 횟수</span><b>${fmt(r.spinNum || 0)} · 누적 획득 ${fmt(r.totalEarned || 0)}</b></div>
      </div>
    </div>
    <div class="dpa-sec">
      <details class="dpa-json"><summary>RAW JSON (game.run)</summary><pre id="dpAdmRaw">${esc(raw)}</pre></details>
      <div class="dpa-row">
        <button type="button" class="dpa-btn" data-admact="copy-json">복사</button>
        <button type="button" class="dpa-btn" data-admact="export-json">JSON 내보내기</button>
        <button type="button" class="dpa-btn" data-admact="refresh">새로고침</button>
      </div>
    </div>
    <div class="dpa-sec">
      <h4>런 · 기록 초기화</h4>
      <div class="dpa-row">
        <button type="button" class="dpa-btn gold" data-admact="new-run">새 런 시작 (방 입장)</button>
        <button type="button" class="dpa-btn red" data-admact="reset-records">${armed && armed.key === 'reset-records' ? '한 번 더 누르기' : '기록 기본값으로 초기화'}</button>
      </div>
    </div>`;
}

// ── tab: economy ─────────────────────────────────────────────────────────────
function tabEconomy() {
  const r = R();
  const remain = Math.max(0, r.debt - r.atm - r.coins);
  const blocked = H.api.screen() === 'home' && !H.api.hasSave();
  return `${blocked ? `<div class="dpa-warn">아직 저장된 런이 없습니다. <button type="button" class="dpa-btn gold sm" data-admact="new-run">새 런 시작</button> 후 조작할 수 있습니다.</div>` : ''}
    <div class="dpa-sec">
      <h4>현재</h4>
      <div class="dpa-cards">
        ${card('코인', fmt(r.coins))}${card('ATM', fmt(r.atm))}${card('빚', fmt(r.debt))}${card('남은 빚', fmt(remain))}${card('티켓', String(r.tickets))}
      </div>
    </div>
    <div class="dpa-sec">
      <h4>코인</h4>
      <div class="dpa-row">
        <input type="number" class="dpa-input sm" id="dpAdmCoinAmt" placeholder="수량" min="0" step="1">
        <button type="button" class="dpa-btn gold" data-admact="coin-add">+ 지급</button>
        <button type="button" class="dpa-btn" data-admact="coin-set">= 설정</button>
        <button type="button" class="dpa-btn red" data-admact="coin-zero">0</button>
      </div>
      <div class="dpa-quick">
        ${[75, 200, 666, 2222, 100000].map((n) => `<button type="button" class="dpa-btn sm" data-admact="coin-add" data-amt="${n}">+${fmt(n)}</button>`).join('')}
      </div>
    </div>
    <div class="dpa-sec">
      <h4>티켓</h4>
      <div class="dpa-row">
        <input type="number" class="dpa-input sm" id="dpAdmTicketAmt" placeholder="수량" min="0" step="1">
        <button type="button" class="dpa-btn gold" data-admact="ticket-add">+ 지급</button>
        <button type="button" class="dpa-btn" data-admact="ticket-set">= 설정</button>
        <button type="button" class="dpa-btn red" data-admact="ticket-zero">0</button>
      </div>
      <div class="dpa-quick">
        ${[1, 5, 20].map((n) => `<button type="button" class="dpa-btn sm" data-admact="ticket-add" data-amt="${n}">+${n}</button>`).join('')}
      </div>
    </div>
    <div class="dpa-sec">
      <h4>ATM · 빚</h4>
      <div class="dpa-row">
        <input type="number" class="dpa-input sm" id="dpAdmAtmAmt" placeholder="ATM 수량" min="0" step="1">
        <button type="button" class="dpa-btn gold" data-admact="atm-set">ATM = 설정</button>
        <button type="button" class="dpa-btn" data-admact="atm-dep">입금(코인→ATM)</button>
        <button type="button" class="dpa-btn" data-admact="atm-wd">출금(ATM→코인)</button>
        <button type="button" class="dpa-btn red" data-admact="atm-zero">ATM 0</button>
      </div>
      <div class="dpa-row">
        <input type="number" class="dpa-input sm" id="dpAdmDebtAmt" placeholder="빚" min="1" step="1">
        <button type="button" class="dpa-btn" data-admact="debt-set">빚 = 설정</button>
        <button type="button" class="dpa-btn" data-admact="debt-target">빚 = 데드라인 기본값</button>
      </div>
      <p class="dpa-hint">ATM 은 0 ~ 빚 범위로 맞춰집니다. 빚을 바꾸면 남은 빚·ATM·포스터 숫자가 즉시 갱신됩니다.</p>
    </div>`;
}

// ── tab: deadline ────────────────────────────────────────────────────────────
function tabDeadline() {
  const r = R();
  const blocked = H.api.screen() === 'home' && !H.api.hasSave();
  const chips = [];
  for (let i = 1; i <= 9; i++) chips.push(`<button type="button" class="dpa-btn sm ${r.deadlineIdx === i ? 'gold' : ''}" data-admact="dl-jump" data-dl="${i}">D${i}</button>`);
  chips.push(`<button type="button" class="dpa-btn sm ${r.deadlineIdx >= 10 ? 'gold' : ''}" data-admact="dl-jump" data-dl="10">D10+</button>`);
  return `${blocked ? `<div class="dpa-warn">아직 저장된 런이 없습니다. <button type="button" class="dpa-btn gold sm" data-admact="new-run">새 런 시작</button> 후 조작할 수 있습니다.</div>` : ''}
    <div class="dpa-sec">
      <h4>현재</h4>
      <div class="dpa-cards">
        ${card('데드라인', `D${r.deadlineIdx}`)}${card('빚', fmt(r.debt))}${card('라운드', `${r.round} / ${r.roundsTotal}`)}${card('남은 스핀', String(r.spinsLeft || 0))}${card('phase', String(r.phase))}
      </div>
    </div>
    <div class="dpa-sec">
      <h4>데드라인 점프</h4>
      <div class="dpa-quick dl">${chips.join('')}</div>
      <div class="dpa-row">
        <input type="number" class="dpa-input sm" id="dpAdmDlIdx" placeholder="D 번호" min="1" max="99" step="1">
        <button type="button" class="dpa-btn" data-admact="dl-set">입력한 D로 이동</button>
        <button type="button" class="dpa-btn gold" data-admact="dl-next">다음 데드라인 →</button>
      </div>
      <p class="dpa-hint">이동 시 빚 = 기본 빚(카드·하드·시체 보정 반영) · 라운드 1 · phase roundChoice · 상점 새로고침.</p>
    </div>
    <div class="dpa-sec">
      <h4>라운드 · 스핀 · phase</h4>
      <div class="dpa-row">
        <input type="number" class="dpa-input sm" id="dpAdmRound" value="${r.round}" min="1" step="1">
        <input type="number" class="dpa-input sm" id="dpAdmRoundsTotal" value="${r.roundsTotal}" min="1" step="1">
        <button type="button" class="dpa-btn" data-admact="round-set">라운드 / 총라운드 설정</button>
        <button type="button" class="dpa-btn" data-admact="round-one">라운드 1로</button>
      </div>
      <div class="dpa-row">
        <input type="number" class="dpa-input sm" id="dpAdmSpins" value="${r.spinsLeft || 0}" min="0" max="21" step="1">
        <button type="button" class="dpa-btn" data-admact="spins-set">남은 스핀 설정 (0~21)</button>
        <button type="button" class="dpa-btn" data-admact="phase-roundchoice">phase → roundChoice</button>
        <button type="button" class="dpa-btn" data-admact="phase-playing">phase → playing</button>
      </div>
    </div>`;
}

// ── tab: charms ──────────────────────────────────────────────────────────────
function tabCharms() {
  const r = R(), rec = REC();
  const blocked = H.api.screen() === 'home' && !H.api.hasSave();
  const eq = (r.charms || []).map((c, i) => {
    const d = D().CHARM[c.id] || {};
    const extra = isBtn(d) ? ` <small>충전 ${c.charge || 0}/${d.charges || 1}</small>` : '';
    const tr = c.trait && D().TRAITS[c.trait] ? ` <span class="dpa-badge trait">${esc(D().TRAITS[c.trait].name)}</span>` : '';
    return `<li class="dpa-eq"><span>${esc(d.emoji || '✦')}</span><b>${esc(d.name || c.id)}</b> <small>${esc(c.id)}</small>${tr}${extra}
      <span class="dpa-eq-btns">
        ${isBtn(d) ? `<button type="button" class="dpa-btn sm" data-admact="charge-full" data-i="${i}">충전 가득</button>` : ''}
        <button type="button" class="dpa-btn sm red" data-admact="unequip" data-i="${i}">제거</button>
      </span></li>`;
  }).join('');
  const drawers = [0, 1, 2, 3].map((i) => {
    const ds = (r.drawers && r.drawers[i]) || [];
    const label = ds.map((c) => { const d = D().CHARM[c.id]; return d ? d.name : c.id; }).join(', ') || '비어 있음';
    const unlocked = rec.drawerKeys && rec.drawerKeys[i];
    return `<li class="dpa-eq"><span>▤</span><b>서랍 #${i + 1}</b> <small>${unlocked ? '열림' : '잠김'}</small> <span class="dpa-drawer-txt">${esc(label)}</span>
      <span class="dpa-eq-btns"><button type="button" class="dpa-btn sm red" data-admact="drawer-clear" data-i="${i}" ${ds.length ? '' : 'disabled'}>비우기</button></span></li>`;
  }).join('');
  const modRows = D().SYMBOLS.map((s) => `<tr><th>${esc(s.name)}</th>${D().MODIFIER_IDS.map((m) => {
    const v = (r.symMod && r.symMod[s.id] && r.symMod[s.id][m]) || 0;
    return `<td><input type="number" class="dpa-input xs" data-admmod="${s.id}|${m}" value="${v}" min="0" max="100" step="5"></td>`;
  }).join('')}</tr>`).join('');
  const kindChips = [['all', '전체'], ['general', '일반'], ['sacred', '성역'], ['corpse', '시체']].map(([k, l]) => `<button type="button" class="dpa-chip ${charmKind === k ? 'on' : ''}" data-admckind="${k}">${l}</button>`).join('');
  const rarOpts = ['all', 'normal', 'advanced', 'rare', 'legend'].map((k) => `<option value="${k}" ${charmRarity === k ? 'selected' : ''}>${k === 'all' ? '전체 등급' : esc(D().RARITY[k].label)}</option>`).join('');
  return `${blocked ? `<div class="dpa-warn">아직 저장된 런이 없습니다. <button type="button" class="dpa-btn gold sm" data-admact="new-run">새 런 시작</button> 후 유물을 지급할 수 있습니다. (유물 지급 외 도감·서랍 키는 지금도 가능)</div>` : ''}
    <div class="dpa-sec">
      <h4>장착 유물 · 슬롯 ${r.charms.length} / ${r.slots}</h4>
      <div class="dpa-row">
        <button type="button" class="dpa-btn sm" data-admact="slot-add">슬롯 +1</button>
        <button type="button" class="dpa-btn sm" data-admact="slot-set" data-n="7">슬롯 7</button>
        <button type="button" class="dpa-btn sm" data-admact="slot-set" data-n="33">슬롯 33</button>
        <button type="button" class="dpa-btn sm" data-admact="slot-sub">슬롯 -1</button>
        <button type="button" class="dpa-btn sm red" data-admact="unequip-all">${armed && armed.key === 'unequip-all' ? '한 번 더 누르기' : '전부 제거'}</button>
      </div>
      <ul class="dpa-eqlist">${eq || '<li class="dpa-empty">장착된 유물 없음</li>'}</ul>
    </div>
    <div class="dpa-sec">
      <h4>서랍 4칸</h4>
      <ul class="dpa-eqlist">${drawers}</ul>
    </div>
    <div class="dpa-sec">
      <h4>도감 해금</h4>
      <div class="dpa-row">
        <button type="button" class="dpa-btn gold" data-admact="codex-all">도감 전체 해금 (유물 208 · 시체 5 · 각인 7)</button>
        <button type="button" class="dpa-btn red" data-admact="codex-reset">도감 초기화</button>
      </div>
    </div>
    <div class="dpa-sec">
      <h4>심볼 수정자 6종 (run.symMod)</h4>
      <div class="dpa-modwrap"><table class="dpa-modtable">
        <thead><tr><th>심볼</th>${D().MODIFIER_IDS.map((m) => `<th>${esc(D().MODIFIERS[m].name)}</th>`).join('')}</tr></thead>
        <tbody>${modRows}</tbody>
      </table></div>
      <div class="dpa-row"><button type="button" class="dpa-btn sm red" data-admact="mod-zero">수정자 전부 0</button><span class="dpa-hint">값을 바꾸면 바로 적용됩니다 (% 단위).</span></div>
    </div>
    <div class="dpa-sec">
      <h4>유물 208종 검색 · 지급</h4>
      <div class="dpa-row dpa-charmtool">
        <input type="text" class="dpa-input" id="dpAdmCharmQ" placeholder="이름 · 영문 · ID · 설명 검색" value="${esc(charmQuery)}" autocomplete="off" spellcheck="false">
        <select class="dpa-input sm" id="dpAdmCharmRar">${rarOpts}</select>
      </div>
      <div class="dpa-row dpa-chips">${kindChips}<span class="dpa-hint" id="dpAdmCharmCount"></span></div>
      <div id="dpAdmCharmList" class="dpa-charmlist"></div>
    </div>`;
}

function filteredCharms() {
  const Dd = D();
  const q = String(charmQuery || '').trim().toLowerCase();
  const list = Dd.CHARMS.filter((d) => {
    const k = kindOf(d);
    if (charmKind === 'general' && !(k !== 'sacred' && k !== 'corpse' && k !== 'curse')) return false;
    if (charmKind === 'sacred' && k !== 'sacred') return false;
    if (charmKind === 'corpse' && k !== 'corpse') return false;
    if (charmRarity !== 'all' && d.rarity !== charmRarity) return false;
    if (q) {
      const hay = `${d.id} ${d.name || ''} ${d.en || ''} ${d.desc || ''} ${d.rarity || ''} ${k}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  return list;
}

function paintCharmList() {
  const box = $('#dpAdmCharmList');
  if (!box) return;
  const Dd = D();
  const all = filteredCharms();
  const r = R();
  const cnt = $('#dpAdmCharmCount');
  if (cnt) cnt.textContent = `${all.length}종 · 표시 ${Math.min(charmCap, all.length)}종 (전체 ${Dd.CHARMS.length}종)`;
  const shown = all.slice(0, charmCap);
  const eqIds = {};
  for (const c of (r.charms || [])) eqIds[c.id] = (eqIds[c.id] || 0) + 1;
  const traitOpts = '<option value="">각인 없음</option>' + Dd.TRAIT_IDS.map((t) => `<option value="${t}">${esc(Dd.TRAITS[t].name)} — ${esc(Dd.TRAITS[t].desc)}</option>`).join('');
  box.innerHTML = shown.map((d) => {
    const k = kindOf(d);
    const owned = eqIds[d.id] ? `<span class="dpa-owned">장착 ${eqIds[d.id]}</span>` : '';
    return `<div class="dpa-charm k-${esc(k)} ${owned ? 'on' : ''}">
      <div class="dpa-charm-ic">${esc(d.emoji || '✦')}</div>
      <div class="dpa-charm-main">
        <b>${esc(d.name || d.id)} <small>${esc(d.id)}</small></b>
        <div class="dpa-charm-badges"><span class="dpa-badge">${esc(kindLabel(d))}</span><span class="dpa-badge r-${esc(d.rarity || 'normal')}">${esc(rarityLabel(d))}</span>${d.price ? `<span class="dpa-badge">${d.price}T</span>` : ''}${owned}</div>
        <p>${esc(d.desc || '')}</p>
      </div>
      <div class="dpa-charm-acts">
        <select class="dpa-input xs" data-admtr="${esc(d.id)}">${traitOpts}</select>
        <div class="dpa-charm-btns">
          <button type="button" class="dpa-btn sm gold" data-admgive="${esc(d.id)}">지급</button>
          <button type="button" class="dpa-btn sm" data-admgiveplus="${esc(d.id)}">+각인</button>
        </div>
      </div>
    </div>`;
  }).join('') || '<div class="dpa-empty">검색 결과가 없습니다.</div>';
  if (all.length > charmCap) {
    box.insertAdjacentHTML('beforeend', `<div class="dpa-more"><button type="button" class="dpa-btn" data-admact="charm-more">더 보기 (+80종 · 남은 ${all.length - charmCap}종)</button></div>`);
  }
}

// ── tab: test triggers / memory cards ────────────────────────────────────────
const GRID_PRESETS = {
  jackpot: () => { const g = mixGrid(); for (let i = 0; i < 15; i++) g[i] = 'seven'; return g; },   // v2.5.0: JACKPOT 패턴 = 15칸 전부 동일 심볼(ALL15)
  full5: () => { const g = mixGrid(); for (let c = 0; c < 5; c++) g[5 + c] = 'diamond'; return g; },
  eye: () => { const g = mixGrid(); for (const i of [1, 2, 3, 5, 6, 8, 9, 11, 12, 13]) g[i] = 'vault'; return g; },
  empty: () => mixGrid(),
};
function mixGrid() {
  // row-shifted cycle so no row / column / diagonal has 3 equal symbols
  const rows = D().SYMBOL_IDS.slice(0, 5);
  const g = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) g.push(rows[(c + r) % 5]);
  return g;
}
function getForceGrid() { if (!forceGrid || forceGrid.length !== 15) forceGrid = mixGrid(); return forceGrid; }

function tabTest() {
  const r = R(), rec = REC();
  const g = getForceGrid();
  const symOpts = [...D().SYMBOL_IDS, 'six', 'nine'].map((id) => ({ id, name: (D().SYMB[id] && D().SYMB[id].name) || id }));
  const gridSel = g.map((v, i) => `<select class="dpa-input xs dpa-gsel" data-grididx="${i}" aria-label="cell ${i}">${symOpts.map((s) => `<option value="${s}" ${v === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`).join('');
  const cardsOwned = rec.cards || {};
  const cards = D().MEMORY_CARDS.map((c) => {
    const info = cardsOwned[c.id];
    const on = !!info;
    const sel = (() => { try { return localStorage.getItem('debtPit_v1_card') === c.id; } catch (_) { return false; } })();
    const hardOn = H.api.hardModeOn ? H.api.hardModeOn() : false;
    return `<div class="dpa-card2 ${on ? 'on' : ''}">
      <div class="dpa-card2-t"><b>${esc(c.name)}</b><small>${esc(c.id)} · ${esc(c.grade)} · ${esc(c.en)}</small>${sel ? '<span class="dpa-owned">선택됨</span>' : ''}</div>
      <p>${esc(c.desc)}</p>
      <div class="dpa-card2-b">
        <button type="button" class="dpa-btn sm ${on ? 'red' : 'gold'}" data-admcardtoggle="${c.id}">${on ? '잠금' : '해금'}</button>
        <button type="button" class="dpa-btn sm ${info && info.golden ? 'gold' : ''}" data-admcardgold="${c.id}" ${on ? '' : 'disabled'}>✨ 홀로</button>
        <button type="button" class="dpa-btn sm ${info && info.rainbow ? 'gold' : ''}" data-admcardrain="${c.id}" ${on ? '' : 'disabled'}>🌈 레인보우</button>
        <button type="button" class="dpa-btn sm" data-admcardsel="${c.id}" ${on ? '' : 'disabled'}>선택</button>
      </div>
    </div>`;
  }).join('');
  const curForce = G().force ? JSON.stringify(G().force) : '없음';
  const tones = [['normal', '일반'], ['red', '붉은'], ['white', '백색']];
  return `
    <div class="dpa-sec">
      <h4>666 · 다음 스핀 1회 강제 <small class="dpa-inline">현재: ${esc(curForce.length > 60 ? curForce.slice(0, 60) + '…' : curForce)}</small></h4>
      <div class="dpa-quick">
        <button type="button" class="dpa-btn sm red" data-admforce="curse">666 강제</button>
        <button type="button" class="dpa-btn sm" data-admforce="double">66 강제</button>
        <button type="button" class="dpa-btn sm" data-admforce="single">6 강제</button>
        <button type="button" class="dpa-btn sm" data-admforce="none">6 없음</button>
        <button type="button" class="dpa-btn sm" data-admforce="curseoff">curse:false</button>
        <button type="button" class="dpa-btn sm gold" data-admforce="luck15">Luck 15 (잭팟 확정)</button>
        <button type="button" class="dpa-btn sm" data-admforce="luck0">Luck 0</button>
        <button type="button" class="dpa-btn sm" data-admforce="clear">강제 해제</button>
      </div>
      <p class="dpa-hint">다음 스핀 1회에만 적용됩니다 (spin() 이 force 를 즉시 비움).</p>
    </div>
    <div class="dpa-sec">
      <h4>5×3 그리드 강제</h4>
      <div class="dpa-row">
        <button type="button" class="dpa-btn sm" data-admgridpreset="jackpot">JACKPOT (전체 7)</button>
        <button type="button" class="dpa-btn sm" data-admgridpreset="full5">FULL-5 (다이아)</button>
        <button type="button" class="dpa-btn sm" data-admgridpreset="eye">EYE (금고)</button>
        <button type="button" class="dpa-btn sm" data-admgridpreset="empty">빈판(패턴 없음)</button>
      </div>
      <div class="dpa-grid15">${gridSel}</div>
      <div class="dpa-row">
        <button type="button" class="dpa-btn gold" data-admact="grid-apply">이 그리드로 다음 스핀 강제</button>
        <button type="button" class="dpa-btn sm" data-admact="grid-clear">그리드 초기화</button>
      </div>
    </div>
    <div class="dpa-sec">
      <h4>전화</h4>
      <div class="dpa-cards sm">
        ${card('ringing', String(!!r.ringing))}${card('pendingCall', String(r.pendingCall || '—'))}${card('callForDeadline', String(r.callForDeadline || 0))}${card('deadlineIdx', String(r.deadlineIdx))}${card('callHeld', String(!!r.callHeld))}${card('callOptions', (r.callOptions || []).join(',') || '—')}
      </div>
      <div class="dpa-row">
        <button type="button" class="dpa-btn" data-admact="phone-ring">전화 울리게</button>
        <button type="button" class="dpa-btn gold" data-admact="phone-pickup">전화 받기</button>
        <button type="button" class="dpa-btn" data-admact="phone-skip">닫기 / 스킵</button>
        <button type="button" class="dpa-btn" data-admact="phone-reroll">리롤</button>
        <button type="button" class="dpa-btn" data-admact="phone-hold">보류</button>
      </div>
      <div class="dpa-row">
        ${tones.map(([t, l]) => `<button type="button" class="dpa-btn sm ${t === 'red' ? 'red' : ''}" data-admact="phone-tone" data-tone="${t}">강제 톤: ${l}</button>`).join('')}
      </div>
    </div>
    <div class="dpa-sec">
      <h4>카운트다운</h4>
      <div class="dpa-row">
        <button type="button" class="dpa-btn red" data-admact="cd-start">카운트다운 시작 (12초)</button>
        <button type="button" class="dpa-btn" data-admact="cd-add">남은 시간 +12초</button>
        <button type="button" class="dpa-btn" data-admact="cd-anchor">녹슨 닻 구제</button>
        <button type="button" class="dpa-btn sm" data-admact="cd-giveanchor">녹슨 닻 지급</button>
        <button type="button" class="dpa-btn gold" data-admact="cd-pay">빚 납부 (ATM)</button>
        <button type="button" class="dpa-btn" data-admact="cd-stop">카운트다운 종료</button>
      </div>
    </div>
    <div class="dpa-sec">
      <h4>엔딩 · 열쇠</h4>
      <div class="dpa-row">
        <button type="button" class="dpa-btn red" data-admact="end-gameover">게임오버</button>
        <button type="button" class="dpa-btn" data-admact="end-bad">배드 엔딩</button>
        <button type="button" class="dpa-btn gold" data-admact="end-readygood">굿 엔딩 조건 채우기</button>
        <button type="button" class="dpa-btn gold" data-admact="end-good">굿 엔딩</button>
      </div>
      <div class="dpa-row">
        <select class="dpa-input sm" id="dpAdmKeyType">
          <option value="skull" ${keyTypeSel === 'skull' ? 'selected' : ''}>해골 열쇠 (배드)</option>
          <option value="holy" ${keyTypeSel === 'holy' ? 'selected' : ''}>신성한 열쇠 (굿)</option>
        </select>
        <button type="button" class="dpa-btn" data-admact="key-offer">열쇠 제안 모달</button>
        <button type="button" class="dpa-btn" data-admact="key-door">열쇠로 문 열기</button>
      </div>
    </div>
    <div class="dpa-sec">
      <h4>연출 · 속도</h4>
      <div class="dpa-row">
        <button type="button" class="dpa-btn sm" data-admact="fx-mega">메가 잭팟 연출</button>
        <button type="button" class="dpa-btn sm" data-admact="fx-disk666">666 디스크</button>
        <button type="button" class="dpa-btn sm" data-admact="fx-slotwin">슬롯 JACKPOT 표시</button>
        ${[1, 1.5, 2, 4].map((n) => `<button type="button" class="dpa-btn sm ${H.api.userSpeed() === n ? 'gold' : ''}" data-admact="speed" data-n="${n}">속도 ${n}×</button>`).join('')}
      </div>
    </div>
    <div class="dpa-sec">
      <h4>기억 카드 20종 · 하드 모드</h4>
      <div class="dpa-row">
        <button type="button" class="dpa-btn gold" data-admact="card-all">전체 해금</button>
        <button type="button" class="dpa-btn" data-admact="card-none">카드 빼기 (기본)</button>
        <button type="button" class="dpa-btn red" data-admact="card-clear">전체 잠금</button>
        <button type="button" class="dpa-btn ${rec.hardUnlocked ? 'gold' : ''}" data-admact="hard-unlock">하드 모드 해금: ${rec.hardUnlocked ? 'ON' : 'OFF'}</button>
        <button type="button" class="dpa-btn" data-admact="hard-on" ${rec.hardUnlocked ? '' : 'disabled'}>하드 모드 사용: ${H.api.hardModeOn() ? 'ON' : 'OFF'}</button>
        <button type="button" class="dpa-btn sm" data-admact="claim-pack">메모리 팩 수령 테스트</button>
      </div>
      <div class="dpa-cardgrid">${cards}</div>
    </div>
    <div class="dpa-sec">
      <h4>서랍 키 4칸 · 시체 도감 · 메모리 팩</h4>
      <div class="dpa-row">
        ${[0, 1, 2, 3].map((i) => `<button type="button" class="dpa-btn sm ${rec.drawerKeys && rec.drawerKeys[i] ? 'gold' : ''}" data-admdrawerkey="${i}">서랍 #${i + 1} 열쇠: ${rec.drawerKeys && rec.drawerKeys[i] ? 'ON' : 'OFF'}</button>`).join('')}
        <button type="button" class="dpa-btn sm" data-admact="corpse-all">시체 도감 전체 해금</button>
        <button type="button" class="dpa-btn sm" data-admact="packs-add">메모리 팩 +1 (${rec.packs || 0})</button>
      </div>
    </div>`;
}

function tabHTML() {
  if (tab === 'presence') return tabPresence();
  if (tab === 'logs') return tabLogs();
  if (tab === 'economy') return tabEconomy();
  if (tab === 'deadline') return tabDeadline();
  if (tab === 'charms') return tabCharms();
  if (tab === 'test') return tabTest();
  return tabStatus();
}

// ── v3.0.0 tab: 접속자 (실시간 presence · /debtPit/presence) ─────────────────
function fmtAgo(ts) {
  const d = Math.max(0, Date.now() - (Number(ts) || 0));
  if (d < 10000) return '방금';
  if (d < 60000) return Math.round(d / 1000) + '초 전';
  return Math.round(d / 60000) + '분 전';
}
function tabPresence() {
  let list = [], st = {};
  try { list = getOnline(); st = presenceState(); } catch (_) {}
  const rows = list.map((p) => {
    const devTxt = p.device === 'pad' ? '패드' : p.device === 'phone' ? '폰' : 'PC';
    const scr = p.screen === 'room' ? `독방 · D${p.deadline || 1} · ${esc(p.phase || '')}` : p.screen === 'gallery' ? '3D 도감' : '홈';
    return `<tr><td><b>${esc(p.name || p.id)}</b><small>${esc(String(p.id || '').slice(0, 12))}${p.isGuest ? ' · 게스트' : ''}</small></td><td><i class="dpa-dev dpa-dev-${esc(p.device || 'pc')}">${devTxt}</i></td><td>${scr}</td><td class="tabular">${fmtAgo(p.lastSeen)}</td></tr>`;
  }).join('');
  return `
    <div class="dpa-sec">
      <div class="dpa-live" id="dpAdmLive">
        <span class="dpa-live-big"><i class="dpa-live-dot"></i><b class="tabular">${list.length}</b>명 접속 중</span>
        <small>하트비트 ${Math.round((st.heartbeatMs || 25000) / 1000)}초 · TTL ${Math.round((st.ttlMs || 90000) / 1000)}초 · ${st.base === 'off' ? '오프라인(목)' : esc(String(st.base || '').replace('https://', '').slice(0, 40))}</small>
        <button type="button" class="dpa-btn sm" data-admact="presence-refresh">지금 새로고침</button>
      </div>
      <table class="dpa-table dpa-live-table"><thead><tr><th>접속자 (닉네임 · 계정명)</th><th>기기</th><th>현재 화면 · 기한</th><th>마지막 활동</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="dpa-empty">현재 접속 중인 플레이어가 없습니다.</td></tr>'}</tbody></table>
      <p class="dpa-hint">모든 유저의 홈 화면에는 <b>● N명 접속 중</b> 1줄 배지로만 표시됩니다. 이 상세 목록·기기·기한은 관리자 콘솔에만 나타납니다.</p>
    </div>`;
}
// ── v3.0.0 tab: 유저 로그 (/debtPit/adminLogs · 타임아웃 12s · 재시도 · 필터 · 검색 · 더 보기) ──
const LOG_TYPES = { all: '전체', run_start: '새 게임', run_continue: '이어하기', round_end: '라운드 정산', deadline_clear: '기한 클리어', deadline_fail: '기한 실패', shop_buy: '상점 구매', shop_reroll: '상점 리롤', atm_dep5: 'ATM 입금', atm_wd5: 'ATM 출금', atm_pay: '빚 납부', drawer_store: '서랍 보관', drawer_take: '서랍 꺼내기', call_choose: '전화 선택', ending: '엔딩', error: '에러' };
function filteredLogs() {
  const q = String(LOG.q || '').trim().toLowerCase();
  let out = LOG.list.filter((r) => {
    if (LOG.type !== 'all' && String(r.type) !== LOG.type) return false;
    if (LOG.hideOps && (r.isGuest === false || /admin|운영/i.test(String(r.name || '') + String(r.detail || '')))) return false;
    if (q && !(String(r.name || '') + ' ' + String(r.detail || '') + ' ' + String(r.type || '') + ' ' + String(r.uid || '')).toLowerCase().includes(q)) return false;
    return true;
  });
  if (LOG.hideOps) out = out.slice(0, 1);   // 운영자/내 기록 숨김 토글 ON 이면 최신 1건만 유지(본인 기록 숨김)
  return out;
}
function tabLogs() {
  const f = filteredLogs(); const shown = f.slice(0, LOG.cap);
  const rows = shown.map((r) => `<tr><td class="tabular">${new Date(Number(r.ts) || 0).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td><td><b>${esc(r.name || r.uid || '-')}</b><small>${esc(String(r.device || '').toUpperCase())}</small></td><td><i class="dpa-logtype">${esc(LOG_TYPES[r.type] || r.type || '')}</i></td><td>${esc(r.detail || '')}${r.deadline ? `<small> · D${esc(r.deadline)}</small>` : ''}${r.delta ? `<small> · Δ${esc(r.delta)}</small>` : ''}</td></tr>`).join('');
  const typeOpts = Object.keys(LOG_TYPES).map((k) => `<option value="${k}" ${LOG.type === k ? 'selected' : ''}>${LOG_TYPES[k]}</option>`).join('');
  const stateTxt = LOG.loading ? '불러오는 중…' : LOG.ok === false ? `불러오기 실패 (${esc(LOG.reason || 'unknown')}) — 다시 시도해 주세요` : LOG.ok ? `총 ${LOG.list.length}건 · 표시 ${shown.length}건` : '아직 불러오지 않음';
  return `
    <div class="dpa-sec">
      <div class="dpa-logbar">
        <input type="search" id="dpAdmLogQ" class="dpa-inp" placeholder="닉네임 · 내용 · 타입 검색" value="${esc(LOG.q)}">
        <select id="dpAdmLogType" class="dpa-inp">${typeOpts}</select>
        <button type="button" class="dpa-btn sm ${LOG.hideOps ? 'gold' : ''}" data-admact="logs-hideops">${LOG.hideOps ? '운영자 숨김 ON' : '운영자 숨김 OFF'}</button>
        <button type="button" class="dpa-btn sm" data-admact="logs-refresh">새로고침</button>
        <button type="button" class="dpa-btn sm red" data-admact="logs-clear">전체 삭제</button>
      </div>
      <p class="dpa-hint" id="dpAdmLogState">${stateTxt}${LOG.ts ? ` · 마지막 갱신 ${new Date(LOG.ts).toLocaleTimeString('ko-KR')}` : ''}</p>
      <table class="dpa-table dpa-log-table"><thead><tr><th>시각</th><th>플레이어</th><th>이벤트</th><th>내용</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="4" class="dpa-empty">${LOG.loading ? '불러오는 중…' : '기록이 없습니다.'}</td></tr>`}</tbody></table>
      ${f.length > shown.length ? `<button type="button" class="dpa-btn gold" data-admact="logs-more">더 보기 (+60 · 남은 ${f.length - shown.length}건)</button>` : ''}
    </div>`;
}
async function loadLogs(force) {
  if (LOG.loading) return;
  LOG.loading = true; LOG.error = '';
  try { if (panelOpen && tab === 'logs') { const st = $('#dpAdmLogState'); if (st) st.textContent = '불러오는 중… (최대 12초)'; } } catch (_) {}
  const res = await listAdminLogs();
  LOG.loading = false; LOG.loaded = true; LOG.ok = !!res.ok; LOG.list = res.list || []; LOG.reason = res.reason || ''; LOG.ts = Date.now();
  if (res.ok) LOG.cap = Math.max(LOG.cap, 60);
  if (panelOpen) renderPanel();
  setStatus(res.ok ? `유저 로그 ${LOG.list.length}건을 불러왔습니다.` : `유저 로그 불러오기 실패: ${res.reason}`, res.ok ? 'ok' : 'err');
}

// ── actions ──────────────────────────────────────────────────────────────────
function giveCharm(id, trait) {
  const Dd = D(), g = G(), r = R();
  const d = Dd.CHARM[id];
  if (!d || !r) return false;
  const k = kindOf(d);
  let note = '';
  if (!isBtn(d) && k === 'instant') {
    g.applyInstantCharm(id, () => {});
  } else {
    if (r.charms.length >= r.slots) {
      if (r.slots >= Dd.MAX_SLOTS) { setStatus(`슬롯이 이미 최대(${Dd.MAX_SLOTS})입니다 — [전부 제거] 후 지급하세요.`, 'err'); return false; }
      r.slots = Math.min(Dd.MAX_SLOTS, r.charms.length + 1);
      note = `슬롯 +1 자동 확장 → ${r.slots} `;
    }
    r.charms.push({ id, charge: isBtn(d) ? (d.charges || 1) : 0, trait: trait || null, uses: 0 });
    if (trait && Dd.TRAITS[trait]) { g.records.traitsSeen[trait] = true; }
    try { g.applyCharmOnAcquire(id); } catch (_) {}
  }
  if (k === 'corpse' && g._markCorpseFound) { try { g._markCorpseFound(id); } catch (_) {} }
  g.records.charmsSeen[id] = true;
  after(`${note}${d.emoji || ''} ${d.name} 지급 완료${trait && Dd.TRAITS[trait] ? ' · 각인 ' + Dd.TRAITS[trait].name : ''} (${r.charms.length}/${r.slots})`, 'ok');
  return true;
}

function removeCharm(i) {
  const g = G(), r = R();
  const c = r.charms[i];
  if (!c) return;
  const d = D().CHARM[c.id] || {};
  try { g._unequipPassives(c.id); } catch (_) {}
  r.charms.splice(i, 1);
  if (kindOf(d) === 'corpse' && r.corpseFound) delete r.corpseFound[c.id];
  if (c.id === 'gran_pouch') r.pouchBonus = 0;
  after(`${d.name || c.id} 제거 (${r.charms.length}/${r.slots})`, 'ok');
}

function numVal(sel, fallback) {
  const el = $(sel);
  const v = el ? Number(el.value) : NaN;
  return Number.isFinite(v) ? v : fallback;
}

async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch (_) {}
  try {
    const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (_) { return false; }
}

function runByData(act, el) {
  const g = G(), r = R(), api = H.api, Dd = D();
  const rv = R();
  switch (act) {
    // ── panel / gate ──
    case 'gate-go': submitGate(); return;
    case 'gate-close': gateErr = ''; closeGate(); return;
    case 'panel-close': closePanel(); return;
    case 'refresh': renderPanel(); setStatus('새로고침됨', 'ok'); renderPanel(); return;
    case 'presence-refresh': renderPanel(); setStatus(`접속자 ${countOnline()}명`, 'ok'); return;
    case 'logs-refresh': loadLogs(true); return;
    case 'logs-more': LOG.cap += 60; renderPanel(); return;
    case 'logs-hideops': LOG.hideOps = !LOG.hideOps; renderPanel(); return;
    case 'logs-clear': {
      if (!armed || armed.key !== 'logs-clear' || Date.now() > armed.until) { armed = { key: 'logs-clear', until: Date.now() + 4000 }; renderPanel(); setStatus('전체 삭제 — 4초 안에 한 번 더 누르면 /debtPit/adminLogs 를 지웁니다.', 'warn'); return; }
      armed = null; clearAdminLogs().then((ok) => { LOG.list = []; LOG.ts = Date.now(); renderPanel(); setStatus(ok ? '유저 로그를 모두 삭제했습니다.' : '삭제 실패', ok ? 'ok' : 'err'); }); return;
    }
    case 'copy-json': {
      let txt = '{}'; try { txt = JSON.stringify(R(), null, 1); } catch (_) {}
      copyText(txt).then((ok) => setStatus(ok ? 'RAW JSON 을 클립보드에 복사했습니다.' : '복사 실패 — 브라우저가 클립보드를 막았습니다.', ok ? 'ok' : 'err'));
      return;
    }
    case 'export-json': {
      try {
        const txt = JSON.stringify({ at: new Date().toISOString(), version: Dd.DP_VERSION, run: R(), records: REC() }, null, 1);
        const blob = new Blob([txt], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `debtpit-D${r.deadlineIdx}-${Date.now()}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch (_) {} }, 3000);
        setStatus('JSON 파일을 내보냈습니다.', 'ok');
      } catch (_) { setStatus('내보내기 실패', 'err'); }
      return;
    }
    case 'reset-records':
      armOrRun('reset-records', '기록 초기화', () => {
        const fresh = Dd && H.api.engine.defaultRecords ? H.api.engine.defaultRecords() : null;
        if (fresh) Object.assign(REC(), fresh);
        after('기록을 기본값으로 초기화했습니다.', 'ok');
      });
      return;
    case 'new-run':
      closePanel();
      try { H.newRun(); H.enterRoom(); } catch (_) {}
      return;

    // ── economy ──
    case 'coin-add': {
      if (!guardRun()) return;
      const amt = el && el.dataset.amt !== undefined ? Number(el.dataset.amt) : numVal('#dpAdmCoinAmt', NaN);
      if (!Number.isFinite(amt)) { setStatus('코인 수량을 입력하세요.', 'err'); return; }
      api.grantCoins(Math.floor(amt));
      after(`코인 +${fmt(amt)} → ${fmt(r.coins)}`, 'ok');
      return;
    }
    case 'coin-set': {
      if (!guardRun()) return;
      const v = numVal('#dpAdmCoinAmt', NaN);
      if (!Number.isFinite(v) || v < 0) { setStatus('0 이상의 코인 수량을 입력하세요.', 'err'); return; }
      r.coins = Math.floor(v); g.trackAssets();
      after(`코인 = ${fmt(r.coins)}`, 'ok');
      return;
    }
    case 'coin-zero':
      if (!guardRun()) return;
      r.coins = 0;
      after('코인 0', 'ok');
      return;
    case 'ticket-add': {
      if (!guardRun()) return;
      const amt = el && el.dataset.amt !== undefined ? Number(el.dataset.amt) : numVal('#dpAdmTicketAmt', NaN);
      if (!Number.isFinite(amt)) { setStatus('티켓 수량을 입력하세요.', 'err'); return; }
      api.grantTickets(Math.floor(amt));
      after(`티켓 +${amt} → ${r.tickets}`, 'ok');
      return;
    }
    case 'ticket-set': {
      if (!guardRun()) return;
      const v = numVal('#dpAdmTicketAmt', NaN);
      if (!Number.isFinite(v) || v < 0) { setStatus('0 이상의 티켓 수량을 입력하세요.', 'err'); return; }
      api.setTickets(Math.floor(v));
      after(`티켓 = ${r.tickets}`, 'ok');
      return;
    }
    case 'ticket-zero':
      if (!guardRun()) return;
      api.setTickets(0);
      after('티켓 0', 'ok');
      return;
    case 'atm-set': {
      if (!guardRun()) return;
      const v = numVal('#dpAdmAtmAmt', NaN);
      if (!Number.isFinite(v) || v < 0) { setStatus('0 이상의 ATM 수량을 입력하세요.', 'err'); return; }
      r.atm = Math.max(0, Math.min(Math.floor(v), Math.max(0, Math.floor(r.debt))));
      g.trackAssets();
      after(`ATM = ${fmt(r.atm)} (빚 ${fmt(r.debt)} 이하로 보정)`, 'ok');
      return;
    }
    case 'atm-zero':
      if (!guardRun()) return;
      r.atm = 0;
      after('ATM 0', 'ok');
      return;
    case 'atm-dep': {
      if (!guardRun()) return;
      const amt = numVal('#dpAdmAtmAmt', NaN);
      if (!Number.isFinite(amt) || amt <= 0) { setStatus('입금할 수량을 입력하세요.', 'err'); return; }
      const moved = g.deposit(Math.floor(amt));
      after(moved ? `입금 ${fmt(moved)} → ATM ${fmt(r.atm)}` : '입금 불가 (코인 부족 또는 빚 초과)', moved ? 'ok' : 'err');
      return;
    }
    case 'atm-wd': {
      if (!guardRun()) return;
      const amt = numVal('#dpAdmAtmAmt', NaN);
      if (!Number.isFinite(amt) || amt <= 0) { setStatus('출금할 수량을 입력하세요.', 'err'); return; }
      const moved = g.withdraw(Math.floor(amt));
      after(moved ? `출금 ${fmt(moved)} → 코인 ${fmt(r.coins)}` : '출금 불가 (ATM 비어 있음)', moved ? 'ok' : 'err');
      return;
    }
    case 'debt-set': {
      if (!guardRun()) return;
      const v = numVal('#dpAdmDebtAmt', NaN);
      if (!Number.isFinite(v) || v < 1) { setStatus('1 이상의 빚을 입력하세요.', 'err'); return; }
      r.debt = Math.floor(v);
      after(`빚 = ${fmt(r.debt)}`, 'ok');
      return;
    }
    case 'debt-target':
      if (!guardRun()) return;
      r.debt = g.debtFor(r.deadlineIdx);
      after(`빚 = 데드라인 D${r.deadlineIdx} 기본값 ${fmt(r.debt)}`, 'ok');
      return;

    // ── deadline ──
    case 'dl-jump': {
      if (!guardRun()) return;
      const idx = Math.max(1, Math.floor(Number(el.dataset.dl) || 1));
      api.setDeadline(idx);
      after(`D${r.deadlineIdx} 로 이동 · 빚 ${fmt(r.debt)} · 라운드 1`, 'ok');
      return;
    }
    case 'dl-set': {
      if (!guardRun()) return;
      const v = numVal('#dpAdmDlIdx', NaN);
      if (!Number.isFinite(v) || v < 1) { setStatus('1 이상의 D 번호를 입력하세요.', 'err'); return; }
      api.setDeadline(Math.floor(v));
      after(`D${r.deadlineIdx} 로 이동 · 빚 ${fmt(r.debt)}`, 'ok');
      return;
    }
    case 'dl-next': {
      if (!guardRun()) return;
      api.setDeadline(r.deadlineIdx + 1);
      after(`다음 데드라인 D${r.deadlineIdx} · 빚 ${fmt(r.debt)}`, 'ok');
      return;
    }
    case 'round-set': {
      if (!guardRun()) return;
      const rd = numVal('#dpAdmRound', 1), tot = numVal('#dpAdmRoundsTotal', 3);
      if (!Number.isFinite(rd) || rd < 1 || !Number.isFinite(tot) || tot < 1) { setStatus('라운드 값이 올바르지 않습니다.', 'err'); return; }
      r.round = Math.floor(rd); r.roundsTotal = Math.floor(tot);
      after(`라운드 ${r.round} / ${r.roundsTotal}`, 'ok');
      return;
    }
    case 'round-one':
      if (!guardRun()) return;
      r.round = 1;
      after('라운드 1로 되돌렸습니다.', 'ok');
      return;
    case 'spins-set': {
      if (!guardRun()) return;
      const v = numVal('#dpAdmSpins', 0);
      r.spinsLeft = Math.max(0, Math.min(21, Math.floor(v)));
      after(`남은 스핀 = ${r.spinsLeft}`, 'ok');
      return;
    }
    case 'phase-roundchoice':
      if (!guardRun()) return;
      r.phase = 'roundChoice'; r.spinsLeft = r.spinsLeft || 0;
      after('phase → roundChoice', 'ok');
      return;
    case 'phase-playing':
      if (!guardRun()) return;
      r.phase = 'playing'; if (!(r.spinsLeft > 0)) r.spinsLeft = 1;
      after('phase → playing', 'ok');
      return;

    // ── charms ──
    case 'charm-more': charmCap += 80; paintCharmList(); return;
    case 'slot-add':
      if (!guardRun()) return;
      r.slots = Math.min(Dd.MAX_SLOTS, r.slots + 1);
      after(`슬롯 ${r.slots}`, 'ok');
      return;
    case 'slot-sub':
      if (!guardRun()) return;
      r.slots = Math.max(0, r.slots - 1);
      after(`슬롯 ${r.slots}`, 'ok');
      return;
    case 'slot-set':
      if (!guardRun()) return;
      r.slots = Math.max(0, Math.min(Dd.MAX_SLOTS, Math.floor(Number(el.dataset.n) || 7)));
      after(`슬롯 ${r.slots}`, 'ok');
      return;
    case 'unequip': {
      if (!guardRun()) return;
      removeCharm(Number(el.dataset.i));
      return;
    }
    case 'charge-full': {
      if (!guardRun()) return;
      const c = r.charms[Number(el.dataset.i)];
      if (c) { const d = Dd.CHARM[c.id]; c.charge = (d && d.charges) || 1; after(`${d ? d.name : c.id} 충전 가득 (${c.charge})`, 'ok'); }
      return;
    }
    case 'unequip-all':
      if (!guardRun()) return;
      armOrRun('unequip-all', '장착 유물 전부 제거', () => {
        for (const c of r.charms.slice()) { try { g._unequipPassives(c.id); } catch (_) {} }
        r.charms = [];
        after('장착 유물을 전부 제거했습니다.', 'ok');
      });
      return;
    case 'drawer-clear': {
      if (!guardRun()) return;
      const i = Number(el.dataset.i);
      if (r.drawers && r.drawers[i]) r.drawers[i] = [];
      after(`서랍 #${i + 1} 비움`, 'ok');
      return;
    }
    case 'codex-all': {
      const rec = REC();
      for (const id of Dd.CHARM_IDS) rec.charmsSeen[id] = true;
      for (const id of Dd.CORPSE_IDS) rec.corpseSeen[id] = true;
      for (const t of Dd.TRAIT_IDS) rec.traitsSeen[t] = true;
      after('도감 전체 해금 완료 (유물 208 · 시체 5 · 각인 7)', 'ok');
      return;
    }
    case 'codex-reset': {
      const rec = REC();
      rec.charmsSeen = {}; rec.corpseSeen = {}; rec.traitsSeen = {};
      after('도감을 초기화했습니다.', 'ok');
      return;
    }
    case 'mod-zero':
      if (!guardRun()) return;
      for (const s of Dd.SYMBOL_IDS) for (const m of Dd.MODIFIER_IDS) api.setMod(s, m, 0);
      after('심볼 수정자 전부 0', 'ok');
      return;

    // ── test: 666 / grid / force ──
    case 'grid-apply': {
      api.forceNext({ grid: getForceGrid().slice() });
      setStatus('다음 스핀에 이 5×3 그리드가 강제 적용됩니다 (1회).', 'warn');
      if (panelOpen) renderPanel();
      return;
    }
    case 'grid-clear':
      forceGrid = mixGrid();
      if (panelOpen) renderPanel();
      setStatus('그리드를 빈판으로 되돌렸습니다.', 'ok');
      return;

    // ── phone ──
    case 'phone-ring': {
      if (!guardRun()) return;
      g.prepareCall(r.deadlineIdx);
      r.ringing = true; r.callForDeadline = r.deadlineIdx; r.callHeld = false; r.pendingCall = null; r.callOptions = [];
      if (r.phase !== 'playing' && r.phase !== 'phone') r.phase = 'roundChoice';
      after('전화가 울립니다 — [전화 받기] 또는 전화기 클릭', 'ok');
      return;
    }
    case 'phone-pickup':
      if (!guardRun()) return;
      if (!(g.canPickUpCall && g.canPickUpCall()) && !r.pendingCall) { setStatus('전화가 울리지 않습니다 — 먼저 [전화 울리게]를 누르세요.', 'err'); return; }
      closePanel();
      try { api.openPhoneModal(); } catch (_) {}
      return;
    case 'phone-tone': {
      if (!guardRun()) return;
      const tone = el.dataset.tone || 'normal';
      r.pendingCall = tone; r.callOptions = g.drawCallOptions(tone); r.callViewed = true; r.phase = 'phone'; r.callHeld = false;
      if (!r.callForDeadline) r.callForDeadline = r.deadlineIdx;
      saveAndRender();
      closePanel();
      try { api.openPhoneModal(); } catch (_) {}
      return;
    }
    case 'phone-skip': {
      if (!guardRun()) return;
      const out = api.skipCall();
      if (out && out.error) { setStatus('스킵할 전화가 없습니다 (보류 중인 전화만 스킵 가능).', 'err'); return; }
      after('전화를 스킵했습니다.', 'ok');
      return;
    }
    case 'phone-reroll': {
      if (!guardRun()) return;
      if (!r.pendingCall) { setStatus('보류/수신 중인 전화가 없습니다.', 'err'); return; }
      closePanel();
      try { api.rerollPhone(); } catch (_) {}
      return;
    }
    case 'phone-hold': {
      if (!guardRun()) return;
      const out = api.holdCall();
      if (out && out.error) { setStatus('보류할 전화가 없습니다 (전화가 울리는 중이어야 합니다).', 'err'); return; }
      after('전화를 보류했습니다.', 'ok');
      return;
    }

    // ── countdown ──
    case 'cd-start': {
      if (!guardRun()) return;
      saveAndRender();
      closePanel();
      try {
        if (H.api.screen() !== 'room') { setStatus('카운트다운 상태로 전환 — 게임 화면에서 표시됩니다.', 'warn'); }
        const out = api.startCountdownNow();
        if (!out || out.type !== 'countdown') { r.phase = 'countdown'; r.countdownUntil = Date.now() + 12000; api.startCountdownUI(); }
      } catch (e) { setStatus('카운트다운 시작 실패: ' + (e && e.message), 'err'); }
      return;
    }
    case 'cd-add':
      if (!guardRun()) return;
      if (r.phase !== 'countdown') { r.phase = 'countdown'; r.countdownUntil = Date.now() + 12000; api.startCountdownUI(); after('카운트다운 시작 +12초', 'ok'); return; }
      r.countdownUntil = Math.max(r.countdownUntil || Date.now(), Date.now()) + 12000;
      after(`카운트다운 남은 시간 +12초 (${Math.ceil(g.countdownLeft() / 1000)}초)`, 'ok');
      return;
    case 'cd-giveanchor':
      if (!guardRun()) return;
      giveCharm('rusty_anchor', null);
      return;
    case 'cd-anchor':
      if (!guardRun()) return;
      if (!g.has('rusty_anchor')) { setStatus('녹슨 닻이 없습니다 — [녹슨 닻 지급]을 먼저 누르세요.', 'err'); return; }
      if (r.phase !== 'countdown') { setStatus('카운트다운 중이 아닙니다.', 'err'); return; }
      api.useAnchorNow();
      after('녹슨 닻 구제 — 라운드 +2', 'ok');
      return;
    case 'cd-pay': {
      if (!guardRun()) return;
      if (r.coins + r.atm < r.debt) { setStatus(`빚 납부 불가 — 모은 돈 ${fmt(r.coins + r.atm)} < 빚 ${fmt(r.debt)} (코인·ATM 을 먼저 올리세요)`, 'err'); return; }
      closePanel();
      try { api.atmAction('pay'); } catch (_) {}
      return;
    }
    case 'cd-stop':
      if (!guardRun()) return;
      api.stopCountdownUI();
      if (r.phase === 'countdown') r.phase = 'roundChoice';
      after('카운트다운을 종료했습니다.', 'ok');
      return;

    // ── endings ──
    case 'end-gameover': {
      if (!guardRun()) return;
      r.phase = 'gameover'; r.alive = false;
      saveAndRender();
      closePanel();
      try { api.openGameOverNow(); } catch (_) {}
      return;
    }
    case 'end-bad': {
      if (!guardRun()) return;
      try { g.finishEnding('bad'); } catch (_) {}
      saveAndRender();
      closePanel();
      try { H.openEndingModal('bad'); } catch (_) {}
      return;
    }
    case 'end-readygood': {
      if (!guardRun()) return;
      const ok = readyGood();
      after(ok ? '굿 엔딩 조건 충족 — 서랍 4칸 해금 · 시체 5종 장착 · 성역 모드' : '굿 엔딩 조건 채우기 실패', ok ? 'ok' : 'err');
      return;
    }
    case 'end-good': {
      if (!guardRun()) return;
      readyGood();
      try { g.finishEnding('good'); } catch (_) {}
      saveAndRender();
      closePanel();
      try { H.openEndingModal('good'); } catch (_) {}
      return;
    }
    case 'key-offer': {
      if (!guardRun()) return;
      r.keyOffer = keyTypeSel; r.keyTaken = false;
      saveAndRender();
      closePanel();
      try { H.openKeyOfferModal(keyTypeSel); } catch (_) {}
      return;
    }
    case 'key-door': {
      if (!guardRun()) return;
      r.keyType = keyTypeSel; r.keyTaken = true; r.keyOffer = null;
      saveAndRender();
      closePanel();
      try { H.openDoorWithKey(); } catch (_) {}
      return;
    }

    // ── fx / speed ──
    case 'fx-mega': saveAndRender(); closePanel(); try { api.megaDemo(); } catch (_) {} return;
    case 'fx-disk666': try { api.draw666Disk(); } catch (_) {} setStatus('666 디스크 갱신 요청', 'ok'); renderPanel(); return;
    case 'fx-slotwin': try { api.setSlotWin('JACKPOT', 'gold', 1500); } catch (_) {} setStatus('슬롯 화면 JACKPOT 표시', 'ok'); renderPanel(); return;
    case 'speed': api.setUserSpeed(Number(el.dataset.n) || 1); after(`전환 속도 ${api.userSpeed()}×`, 'ok'); return;

    // ── memory cards / hard / drawer keys ──
    case 'card-all': {
      const rec = REC();
      for (const c of Dd.MEMORY_CARDS) rec.cards[c.id] = rec.cards[c.id] || { owned: true };
      after('기억 카드 20종 전체 해금', 'ok');
      return;
    }
    case 'card-clear': {
      REC().cards = {};
      try { localStorage.removeItem('debtPit_v1_card'); } catch (_) {}
      after('기억 카드 전체 잠금', 'ok');
      return;
    }
    case 'card-none':
      try { localStorage.removeItem('debtPit_v1_card'); } catch (_) {}
      after('선택한 기억 카드를 뺐습니다 (기본 카드).', 'ok');
      return;
    case 'hard-unlock': {
      const rec = REC();
      rec.hardUnlocked = !rec.hardUnlocked;
      if (!rec.hardUnlocked) { try { localStorage.setItem('debtPit_v1_hard', '0'); } catch (_) {} }
      after(`하드 모드 해금: ${rec.hardUnlocked ? 'ON' : 'OFF'}`, 'ok');
      return;
    }
    case 'hard-on': {
      const rec = REC();
      if (!rec.hardUnlocked) { setStatus('하드 모드가 잠겨 있습니다 — 먼저 해금하세요.', 'err'); return; }
      let on = false; try { on = localStorage.getItem('debtPit_v1_hard') === '1'; } catch (_) {}
      try { localStorage.setItem('debtPit_v1_hard', on ? '0' : '1'); } catch (_) {}
      after(`하드 모드 사용: ${on ? 'OFF' : 'ON'}`, 'ok');
      return;
    }
    case 'claim-pack':
      if (!guardRun()) return;
      closePanel();
      try { api.claimPack(); } catch (_) {}
      return;
    case 'corpse-all': {
      const rec = REC();
      for (const id of Dd.CORPSE_IDS) rec.corpseSeen[id] = true;
      after('시체 도감 5종 해금', 'ok');
      return;
    }
    case 'packs-add': {
      const rec = REC();
      rec.packs = (rec.packs || 0) + 1;
      after(`메모리 팩 수령 횟수 = ${rec.packs}`, 'ok');
      return;
    }
    default: break;
  }
  function saveAndRender() { try { g.syncRecords(); } catch (_) {} try { H.save(); } catch (_) {} try { H.renderAll(); } catch (_) {} try { H.refreshHomeButtons(); } catch (_) {} try { H.refreshSlotScreen(); } catch (_) {} try { H.updateRoomDisplays && H.updateRoomDisplays(); } catch (_) {} }
  function readyGood() {
    const rec = REC();
    rec.drawerKeys = [true, true, true, true];
    for (const id of Dd.CORPSE_IDS) if (!g.has(id)) { try { giveCharm(id, null); } catch (_) {} }
    r.sacredMode = true; r.whiteSeen = true;
    return g.canGoodEnding ? g.canGoodEnding() : true;
  }
}

function onClick(e) {
  const t = e.target;
  const tabBtn = t.closest('[data-admtab]');
  if (tabBtn) { setTab(tabBtn.getAttribute('data-admtab')); return; }
  const give = t.closest('[data-admgive]');
  if (give) { const id = give.getAttribute('data-admgive'); if (!guardRun()) return; const sel = root.querySelector(`[data-admtr="${id}"]`); giveCharm(id, null); return; }
  const giveP = t.closest('[data-admgiveplus]');
  if (giveP) {
    const id = giveP.getAttribute('data-admgiveplus');
    if (!guardRun()) return;
    const sel = root.querySelector(`[data-admtr="${id}"]`);
    const tr = sel ? sel.value : '';
    if (!tr) { setStatus('각인을 고른 뒤 [+각인]을 누르세요.', 'err'); return; }
    giveCharm(id, tr); return;
  }
  const ck = t.closest('[data-admckind]');
  if (ck) { charmKind = ck.getAttribute('data-admckind'); charmCap = 80; if (panelOpen) renderPanel(); return; }
  const cp = t.closest('[data-admgridpreset]');
  if (cp) { const k = cp.getAttribute('data-admgridpreset'); forceGrid = (GRID_PRESETS[k] || GRID_PRESETS.empty)(); if (panelOpen) renderPanel(); setStatus('그리드 프리셋 적용 — [이 그리드로 다음 스핀 강제]를 누르세요.', 'ok'); return; }
  const fo = t.closest('[data-admforce]');
  if (fo) {
    const k = fo.getAttribute('data-admforce');
    if (!guardRun()) return;
    const map = { curse: { curse: true }, double: { six: 'double' }, single: { six: 'single' }, none: { six: 'none' }, curseoff: { curse: false }, luck15: { luck: 15 }, luck0: { luck: 0 } };
    if (k === 'clear') { G().force = null; setStatus('다음 스핀 강제를 해제했습니다.', 'ok'); }
    else { G().force = map[k] || null; setStatus(`다음 스핀에 ${JSON.stringify(G().force)} 강제 적용됩니다 (1회).`, 'warn'); }
    if (panelOpen) renderPanel();
    return;
  }
  const ct = t.closest('[data-admcardtoggle]');
  if (ct) {
    const id = ct.getAttribute('data-admcardtoggle'); const rec = REC(); rec.cards = rec.cards || {};
    if (rec.cards[id]) { delete rec.cards[id]; try { if (localStorage.getItem('debtPit_v1_card') === id) localStorage.removeItem('debtPit_v1_card'); } catch (_) {} }
    else rec.cards[id] = { owned: true };
    after(`${id} 기억 카드 ${rec.cards[id] ? '해금' : '잠금'}`, 'ok'); return;
  }
  const cg = t.closest('[data-admcardgold]');
  if (cg) { const id = cg.getAttribute('data-admcardgold'); const rec = REC(); const c = rec.cards && rec.cards[id]; if (c) { c.golden = !c.golden; after(`${id} 홀로그래픽 ${c.golden ? 'ON' : 'OFF'}`, 'ok'); } return; }
  const cr = t.closest('[data-admcardrain]');
  if (cr) { const id = cr.getAttribute('data-admcardrain'); const rec = REC(); const c = rec.cards && rec.cards[id]; if (c) { c.rainbow = !c.rainbow; after(`${id} 레인보우 ${c.rainbow ? 'ON' : 'OFF'}`, 'ok'); } return; }
  const cs = t.closest('[data-admcardsel]');
  if (cs) { const id = cs.getAttribute('data-admcardsel'); const rec = REC(); if (rec.cards && rec.cards[id]) { try { localStorage.setItem('debtPit_v1_card', id); } catch (_) {} after(`기억 카드 선택: ${D().MEMORY_CARD[id].name}`, 'ok'); } return; }
  const dk = t.closest('[data-admdrawerkey]');
  if (dk) { const i = Number(dk.getAttribute('data-admdrawerkey')); const rec = REC(); rec.drawerKeys = (rec.drawerKeys || [false, false, false, false]).slice(); rec.drawerKeys[i] = !rec.drawerKeys[i]; after(`서랍 #${i + 1} 열쇠 ${rec.drawerKeys[i] ? 'ON' : 'OFF'}`, 'ok'); return; }
  const actEl = t.closest('[data-admact]');
  if (actEl) { runByData(actEl.getAttribute('data-admact'), actEl); return; }
}

function onChange(e) {
  const t = e.target;
  if (!t) return;
  if (t.id === 'dpAdmLogType') { LOG.type = t.value || 'all'; LOG.cap = 60; renderPanel(); return; }
  if (t.id === 'dpAdmCharmRar') { charmRarity = t.value || 'all'; charmCap = 80; paintCharmList(); return; }
  if (t.id === 'dpAdmCharmQ') return;
  if (t.id === 'dpAdmKeyType') { keyTypeSel = t.value === 'holy' ? 'holy' : 'skull'; return; }
  if (t.dataset && t.dataset.grididx !== undefined) { const i = Number(t.dataset.grididx); const g = getForceGrid(); g[i] = t.value; return; }
  if (t.dataset && t.dataset.admmod) {
    if (!guardRun()) { renderPanel(); return; }
    const [sym, mod] = t.dataset.admmod.split('|');
    H.api.setMod(sym, mod, Math.max(0, Number(t.value) || 0));
    after(`수정자 ${sym}.${mod} = ${Math.max(0, Number(t.value) || 0)}%`, 'ok');
    return;
  }
}

function onInput(e) {
  const t = e.target;
  if (t && t.id === 'dpAdmCharmQ') { charmQuery = t.value || ''; charmCap = 80; paintCharmList(); return; }
  if (t && t.id === 'dpAdmLogQ') { LOG.q = t.value || ''; LOG.cap = 60; if (panelOpen && tab === 'logs') { const b = $('#dpAdmBody'); const sc = b ? b.scrollTop : 0; const st = $('#dpAdmLogState'); /* 입력 중 재렌더는 포커스를 잃으므로 tbody만 교체 */ try { const tmp = document.createElement('div'); tmp.innerHTML = tabLogs(); const nb = tmp.querySelector('.dpa-log-table tbody'); const ob = $('.dpa-log-table tbody'); if (nb && ob) ob.innerHTML = nb.innerHTML; if (st) st.textContent = `총 ${LOG.list.length}건 · 검색 ${filteredLogs().length}건`; } catch (_) {} } return; }
}

// ── hidden entry points ──────────────────────────────────────────────────────
function bindEntry() {
  const ver = document.querySelector('#dpHome .dp-home-ver');
  if (ver && !ver._dpAdmBound) {
    ver._dpAdmBound = true;
    ver.addEventListener('click', () => {
      const now = Date.now();
      tapTimes = tapTimes.filter((x) => now - x < 2500);
      tapTimes.push(now);
      if (tapTimes.length >= 5) { tapTimes = []; enterGate(); }
    });
  }
  window.addEventListener('hashchange', () => { maybeHashEntry(); });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a')) { e.preventDefault(); enterGate(); }
  });
  maybeHashEntry();
}

function maybeHashEntry() {
  const h = String(location.hash || '');
  if (!h || hashHandled) return;
  if (!/(^|[#&])admin(=|$|&)/i.test(h)) return;
  hashHandled = true;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (_) { try { location.hash = ''; } catch (_2) {} }
  setTimeout(enterGate, 250);
}

function enterGate() {
  if (isAdminUnlocked()) { unlockAndOpen(); return; }
  showGate();
}

// ── init ─────────────────────────────────────────────────────────────────────
export function initAdmin(hooks) {
  H = hooks;
  ensureRoot();
  bindEntry();
  try { subscribePresence(() => { if (!panelOpen) return; try { const b = $('#dpAdmLiveBadge b'); if (b) b.textContent = String(countOnline()); if (tab === 'presence') renderPanel(); } catch (_) {} }); } catch (_) {}
  if (isAdminUnlocked()) {
    // Same-tab unlock from BUCKSHOT carries over — expose the panel + a small ADMIN chip, but do not force it open.
    unlocked = true;
    ensureRoot();
    fab = document.createElement('button');
    fab.type = 'button'; fab.id = 'dpAdminFab'; fab.className = 'dpa-fab'; fab.textContent = 'ADMIN';
    fab.setAttribute('aria-label', '관리자 콘솔 열기');
    fab.addEventListener('click', () => { if (panelOpen) closePanel(); else openPanel(); });
    document.body.appendChild(fab);
    window.__DP_ADMIN__ = {
      open: () => openPanel(), close: () => closePanel(), isOpen: () => panelOpen, tab: (t) => setTab(t),
      logs: () => ({ ok: LOG.ok, loading: LOG.loading, count: LOG.list.length, reason: LOG.reason, shown: filteredLogs().length }), loadLogs: () => loadLogs(true), presence: () => ({ online: countOnline(), list: getOnline() }),
      state: () => R(), records: () => REC(), unlocked: () => true,
      giveCharm: (id, trait) => giveCharm(id, trait), setForce: (o) => { G().force = o || null; return G().force; },
      forceGrid: () => (forceGrid ? forceGrid.slice() : null),
    };
  }
  return true;
}
