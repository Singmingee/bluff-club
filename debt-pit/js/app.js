// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.0 — 1인칭 3D 독방 · UI orchestration
//   홈 화면(3D 시네마틱) → 3D 독방 플레이 → 3D 도감
//   engine.js / data.js / audio.js / reels.js (v1.0 검증 엔진) 100% 그대로 사용
// ─────────────────────────────────────────────────────────────────────────────
import * as DATA from './data.js?v=2.0.0';
import * as ENG from './engine.js?v=2.0.0';
import { audio } from './audio.js?v=2.0.0';
import { Reels } from './reels.js?v=2.0.0';
import { createRoom } from './room3d.js?v=2.0.0';

const {
  LS, DP_VERSION, DP_LABEL, SYMB, SYMBOLS, SYMBOL_IDS, CHARM, CHARMS, CHARM_IDS, RARITY, PATTERN, PATTERN_IDS,
  CALL_BY_ID, CALL_META, DEADLINES, spinCostFor, deadlineDebt, BASE_INTEREST,
} = DATA;
const { Game, fmtNum, findPatterns, defaultRecords } = ENG;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(1, ms)));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Sketchfab 출처 (CC BY 4.0)
const CREDIT_URL = {
  room: 'https://sketchfab.com/3d-models/the-room-b7e2af229435406782cd0103a22e53ce',
  slot: 'https://sketchfab.com/3d-models/jennings-four-star-chief-slot-machine-five-cents-f59bf60c4e2c4159bc7ff8e51f1c00c6',
  atm: 'https://sketchfab.com/3d-models/game-ready-dystopian-gritty-cash-machine-5c16f0a06c0b43e09435186c65dc227f',
  phone: 'https://sketchfab.com/3d-models/vintage-telephone-5b5d2f1ece3745279f2129fff13933d5',
  drawer: 'https://sketchfab.com/3d-models/wooden-drawer-1b98e3b2106d4a319cef7281ca02e7a8',
  hatch: 'https://sketchfab.com/3d-models/hatch-7401eee8948147d398c5dae5de78ebac',
  door: 'https://sketchfab.com/3d-models/door-of-the-solitary-cell-of-the-prison-14mb-23db3362debb4d98a56856416e1e9c58',
  skull: 'https://sketchfab.com/3d-models/skull-salazar-downloadable-eeed09437afb4e1ea8a6ff3b0e9964ad',
  cthulhu: 'https://sketchfab.com/3d-models/ancient-bronze-cthulhu-artifact-fc229b393319446dae3a8c69916c4828',
  coins: 'https://sketchfab.com/3d-models/roman-coins-ea59329cf7204686b0b4a6badd70754d',
  lantern: 'https://sketchfab.com/3d-models/skull-lantern-492e96b19abc41aeb28d1114a23684ff',
  dice: 'https://sketchfab.com/3d-models/free-hq-pbr-game-model-metallic-sapphire-dice-f4e12f278ea74f648eeaaaec245a4a44',
  horseshoe: 'https://sketchfab.com/3d-models/horse-shoe-17d5d6160f3f4b5abe6a6915b7f8db4f',
  skey: 'https://sketchfab.com/3d-models/key-99ee9ff58fd14cb19309da81d0b098c9',
  goldbar: 'https://sketchfab.com/3d-models/fine-gold-bar-0d1ff6b3e6d045cba78889caf7f5bc6e',
  diamond: 'https://sketchfab.com/3d-models/diamond-1ab1e8de5a604b4081c15326eaa5682b',
  bell: 'https://sketchfab.com/3d-models/reception-bell-wood-shiny-copper-5d754602e590417b889e500a06b67146',
  lockkey: 'https://sketchfab.com/3d-models/old-lock-and-key-4db4428ca1944142a5185b0223474631',
  goldcoin: 'https://sketchfab.com/3d-models/cc0-gold-coin-blank-79453f714c0e46ce98fdb4f145e06462',
};

// ── storage ──────────────────────────────────────────────────────────────────
function loadJSON(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; }
}
function loadRecords() {
  const rec = Object.assign(defaultRecords(), loadJSON(LS.records, {}) || {});
  if (!rec.charmsSeen) rec.charmsSeen = {};
  return rec;
}

const game = new Game(loadRecords());
let reels = null;
let room = null;
let roomReady = false;
let screenState = 'home';      // 'home' | 'room' | 'gallery'
let hasSave = false;
let busy = false;
let animState = 'idle';
let speed = 1;
let activeTab = 'charms';
let sidebarOpen = false;
let modalKind = null;
let toastSeq = 0;
let triggerSeq = 0;
let tickTimer = null;
let gallerySel = 'slot';
let elapsed = 0;

function validSavedRun() {
  const saved = loadJSON(LS.run, null);
  return !!(saved && saved.v === 1 && saved.alive !== false && saved.phase !== 'gameover' && (saved.totalSpins || 0) > 0);
}

function bootState() {
  const saved = loadJSON(LS.run, null);
  if (validSavedRun()) {
    game.loadRun(saved);
    if (game.run.phase === 'playing') { game.run.phase = 'roundChoice'; game.run.spinsLeft = 0; }
    hasSave = true;
  } else {
    game.newRun();
    hasSave = false;
  }
  save();
}

function save() {
  try {
    game.syncRecords();
    localStorage.setItem(LS.run, JSON.stringify(game.run));
    localStorage.setItem(LS.records, JSON.stringify(game.records));
  } catch (_) {}
}

// ── toasts / triggers ────────────────────────────────────────────────────────
function toast(text, tone = '') {
  const root = $('#dpToastRoot');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `dp-toast ${tone ? 'tone-' + tone : ''}`;
  el.dataset.id = String(++toastSeq);
  el.textContent = text;
  root.appendChild(el);
  while (root.children.length > 4) root.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 280); }, 2100);
}

// ── cinematic bottom subtitle bar (BUCKSHOT ROULETTE style) ─────────────────
const HOVER_HINT = {
  slot: '슬롯머신 · 5×3 릴 — 클릭하면 레버 당기기',
  atm: 'ATM · 입출금 / 복리 이자',
  phone: '전화기 · 3지선다 계약',
  drawer: '서랍장 · 보유 유물',
  hatch: '바닥 해치 · 실패 시 추락',
  door: '독방 철문 · D9 탈출 (1,000,000)',
};
let subHoldTimer = null;
let subCurrent = { text: '', tone: '', hint: false };
let hintOn = false;
function subtitle(text, opts = {}) {
  const el = $('#dpSubtitle');
  if (!el) return;
  const { hold = 2600, tone = 'gold', hint = false } = opts;
  if (!text) { el.classList.remove('show'); subCurrent = { text: '', tone: '', hint: false }; return; }
  if (hintOn && !hint && hold > 0) return;        // keep a hover rule hint until the pointer leaves
  if (subHoldTimer) { clearTimeout(subHoldTimer); subHoldTimer = null; }
  el.textContent = text;
  el.className = 'dp-subtitle show' + (tone ? ' tone-' + tone : '') + (hint ? ' tone-hint' : '');
  subCurrent = { text, tone, hint };
  if (hold > 0) {
    subHoldTimer = setTimeout(() => {
      subHoldTimer = null;
      if (subCurrent.hint) return;                 // hint stays until pointer leaves
      el.classList.remove('show');
    }, hold);
  }
}
function hoverHint(id) {
  if (id && HOVER_HINT[id]) {
    if (subCurrent.hint && subCurrent.text === HOVER_HINT[id]) return;
    hintOn = true;
    subtitle(HOVER_HINT[id], { hold: 0, tone: 'hint', hint: true });
  } else if (hintOn) {
    hintOn = false;
    if (subCurrent.hint) { subtitle(''); }
  }
}
function focusHint(name) {
  if (hintOn) return;
  const t = HOVER_HINT[name];
  if (t) subtitle(t, { hold: 1900, tone: 'hint' });
}

function showTriggers(list) {
  if (!list || !list.length) return;
  const root = $('#dpTriggerRoot');
  if (!root) return;
  for (const t of list.slice(0, 6)) {
    const el = document.createElement('div');
    el.className = 'dp-trig' + (t.charm ? '' : ' dp-trig-sys');
    el.dataset.id = String(++triggerSeq);
    el.innerHTML = `<span class="dp-trig-ic">${esc(t.emoji || '✦')}</span><span class="dp-trig-txt">${t.name ? `<b>${esc(t.name)}</b>` : ''}<small>${esc(t.text || '')}</small></span>`;
    root.appendChild(el);
    while (root.children.length > 5) root.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 2800);
  }
}

// ── modal ────────────────────────────────────────────────────────────────────
function openModal(kind, html, cls = '') {
  modalKind = kind;
  hintOn = false; try { subtitle(''); } catch (_) {}
  const root = $('#dpModalRoot');
  root.innerHTML = `<div class="dp-modal-back ${cls}" id="dpModalBack" role="dialog" aria-modal="true">
    <div class="dp-modal">${html}</div></div>`;
  requestAnimationFrame(() => { const b = $('#dpModalBack'); if (b) b.classList.add('open'); });
}
function closeModal() {
  const root = $('#dpModalRoot');
  if (root) root.innerHTML = '';
  const prev = modalKind;
  modalKind = null;
  if (prev === 'phone') { try { room && room.setPhone(null); } catch (_) {} }
  audio.stopAllLoops();
  if (screenState === 'room' && room && roomReady) {
    if (game.run.phase === 'playing' || game.run.phase === 'roundChoice') {
      if (prev === 'phone' || prev === 'ending') { /* keep the current focus */ }
    }
  }
  const fade = $('#dpFade');
  if (fade && prev !== 'gameover') fade.classList.remove('on');
}

function showCreditsModal() {
  const rows = (room && room.gallery ? room.gallery : []).map((g) => `
      <div class="dp-credit-row"><b>3D · ${esc(g.en)}</b><span>${esc(g.by)} — Sketchfab · <em>CC BY 4.0</em></span>
      <a href="${CREDIT_URL[g.id] || ''}" target="_blank" rel="noopener">${esc((CREDIT_URL[g.id] || '').replace('https://', ''))}</a>
      <small>${esc(g.ko)} — ${esc(g.role)} · WebP 텍스처 경량화 · 형태 유지</small></div>`).join('');
  openModal('credits', `
    <div class="dp-modal-head">
      <small class="dp-mk en">CREDITS · 에셋 출처</small>
      <h3>DEBT PIT 크레딧</h3>
      <button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button>
    </div>
    <div class="dp-credit-body">
      <div class="dp-credit-row"><b>실사 3D 모델 19종 — 전부 DEBT PIT 전용 · CC BY 4.0</b><span>Sketchfab 무료 CC BY 4.0 저작자 표기 (형태 무변형 · 텍스처 WebP 경량화)</span></div>
      ${rows}
      <div class="dp-credit-row"><b>효과음 — OpenGameArt · Kenney · CC0</b><span>StarNinjas (12 Coin SFX) · Aeva (Gold Coin) · Amarikah (Sack of Gold) · Spring Spring (Purchasing Bell) · qubodup (Doorbell trill) · cyberdyne (Crank telephone ring) · LordTomorrow (Coin Splash) · Vinrax (Coin Drop) · yd · EZduzziteh · Frenchyboy · themightyglider · Cough-E (Alarm · Buzz · Shutdown) · rubberduck (100 &amp; 75 CC0 metal / wood / falling hit SFX) · PWL (Bell dings) · Fupi (Correct Bell) · HaelDB (Completion) · congusbongus (New thing get · Abandoned passages horror ambience loop) · wobbleboxx (Level up, power up) · Kenney (Casino Audio — dice)</span><small>모든 소리는 DEBT PIT v2.0을 위해 새로 받은 CC0 실녹음입니다 — 코드로 소리를 만들지 않습니다 · 벅샷 룰렛과 공유하지 않습니다</small></div>
      <div class="dp-credit-row"><b>폰트 · 엔진</b><span>Galmuri11 · IBM Plex Mono · Oswald · three.js r160 (MIT)</span></div>
      <div class="dp-credit-row"><b>게임</b><span>DEBT PIT v2.0.0 — 100% 오리지널 독립 서브 게임 · 100% 가상 코인 전용</span></div>
    </div>
    <div class="dp-modal-actions"><button type="button" class="dp-btn dp-btn-gold" data-close="1">닫기</button></div>
  `, 'dp-modal-credits');
}

function showRecordsModal() {
  const rec = game.records;
  const seen = Object.keys(rec.charmsSeen || {}).length;
  openModal('records', `
    <div class="dp-modal-head">
      <small class="dp-mk en">RECORDS · 기록</small>
      <h3>지하실의 기록</h3>
      <button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button>
    </div>
    <div class="dp-rec-grid">
      <div class="dp-rec"><small>최고 데드라인</small><b>${rec.bestDeadline > DEADLINES.length ? 'ENDLESS D' + rec.bestDeadline : 'D' + (rec.bestDeadline || 0)}</b></div>
      <div class="dp-rec"><small>최고 1스핀 폭발</small><b>${fmtNum(rec.bestSingleSpin || 0)}</b></div>
      <div class="dp-rec"><small>최고 자산</small><b>${fmtNum(rec.bestAssets || 0)}</b></div>
      <div class="dp-rec"><small>탈출 횟수</small><b>${rec.escapes || 0}</b></div>
      <div class="dp-rec"><small>도전 횟수</small><b>${rec.runs || 0}</b></div>
      <div class="dp-rec"><small>총 스핀</small><b>${fmtNum(rec.totalSpins || 0)}</b></div>
      <div class="dp-rec"><small>666 목격</small><b>${fmtNum(rec.totalCurse || 0)}</b></div>
      <div class="dp-rec"><small>유물 도감</small><b>${seen} / ${CHARMS.length}</b></div>
    </div>
    <p class="dp-modal-note">모든 기록은 이 기기의 <code>debtPit_v1_*</code> 저장소에만 보관됩니다 — 벅샷 룰렛의 칩 · 상점 · 전적과는 완전히 분리되어 있습니다.</p>
    <p class="dp-modal-note">3D 실사 모델 19종 — Sketchfab · CC BY 4.0 (저작자 표기는 크레딧에서 확인)</p>
    <div class="dp-modal-actions"><button type="button" class="dp-btn dp-btn-ghost" data-credits="1">크레딧</button><button type="button" class="dp-btn dp-btn-gold" data-close="1">닫기</button></div>
  `, 'dp-modal-records');
}

function showHelpModal() {
  try { localStorage.setItem(LS.help, '1'); } catch (_) {}
  openModal('help', `
    <div class="dp-modal-head">
      <small class="dp-mk en">HOW TO PLAY · 규칙</small>
      <h3>빚을 갚고 해치를 탈출하라</h3>
      <button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button>
    </div>
    <div class="dp-help-body">
      <p><b>1.</b> 데드라인마다 <b>3라운드</b>가 주어지고, 라운드 시작마다 <b>7스핀(티켓 +1)</b> 또는 <b>3스핀(티켓 +2)</b>을 고릅니다. 코인이 없으면 <b>무료 1스핀</b>.</p>
      <p><b>2.</b> 독방 정면의 <b>Jennings 슬롯머신</b>을 클릭하거나 <b>레버 당기기</b>를 누르면 5×3 릴이 돌고, 같은 심볼의 <b>패턴</b>이 완성되면 <code>심볼값 × 심볼배수 × 패턴값 × 패턴배수</code>만큼 코인을 벌어들입니다.</p>
      <p><b>3.</b> 패턴: LINE-3 ×1 · LINE-4 ×2 · FULL-5 ×3 · V/역V ×4 · X자 ×6 · 산/골 ×7 · EYE ×8 · <b>JACKPOT ×10</b>. 큰 패턴이 작은 패턴을 덮으면 작은 패턴은 발동하지 않습니다(잭팟 예외).</p>
      <p><b>4.</b> <b>Luck</b>은 같은 심볼 n개를 강제로 맞춥니다. D1은 ILS, D2부터 OLS 자연 행운이 주기적으로 터지고, 4연속 꽝이면 천장 <b>Luck +5</b>(이후 +1씩). Luck 15 이상은 <b>잭팟 확정</b>.</p>
      <p><b>5.</b> <b>붉은 6</b>은 D3부터 1.5% — 666이 터지면 흑금 해골이 나타나 D3~6은 이번 라운드 수익, D7부터는 보유 코인 전액을 몰수합니다. <b>ATM에 넣은 예치금은 안전</b>합니다.</p>
      <p><b>6.</b> 좌측 <b>이자 ATM</b>에 입금하면 라운드 종료마다 복리 <b>10%</b>(유물로 강화)가 붙습니다. 모은 돈(보유+예치)이 목표 빚을 넘으면 데드라인 클리어!</p>
      <p><b>7.</b> 클리어할 때마다 우측 <b>비밀 전화</b>가 울립니다 — 3지선다 계약. D3·D7·직전 666에는 <b>붉은 전화</b>, 붉은 전화를 3번 거절하면 <b>백색 전화(성역)</b>가 찾아와 666을 999로 뒤집고 <b>S형 2연(×0.5)</b> 패턴을 열어 줍니다.</p>
      <p><b>8.</b> 우측 <b>유물 서랍장</b>과 상점의 <b>행운 유물</b>을 티켓으로 사서 슬롯에 장착하세요(기본 5칸). 유물은 스핀 · Luck · 배수 · 이자를 폭발적으로 바꿉니다.</p>
      <p><b>9.</b> 화면 왼쪽/아래의 <b>카메라 버튼</b>으로 슬롯 · ATM · 전화 · 서랍 · 해치를 오가고, 3D 방 안의 물건을 직접 클릭해도 카메라가 이동합니다.</p>
      <p class="dp-help-credit">실사 3D 19종 — Sketchfab CC BY 4.0 · 효과음 — OpenGameArt · Kenney CC0 실녹음 · <button type="button" class="dp-inline-link" data-credits="1">전체 크레딧 보기</button></p>
    </div>
    <div class="dp-modal-actions"><button type="button" class="dp-btn dp-btn-gold" data-close="1">알겠다</button></div>
  `, 'dp-modal-help');
}

// ── HUD ──────────────────────────────────────────────────────────────────────
function buildHud() {
  const hud = $('#dpHud');
  if (!hud) return;
  hud.innerHTML = `
    <div class="dp-hud-deadline">
      <div class="dp-dl-top">
        <span class="dp-dl-k en">DEADLINE <b id="dpDeadlineNo">1</b><i id="dpEndlessTag" hidden>ENDLESS</i></span>
        <span class="dp-dl-goal">목표 <b id="dpDebtGoal" class="tabular">75</b></span>
      </div>
      <div class="dp-debt-bar" id="dpDebtBar"><i id="dpDebtFill"></i></div>
      <div class="dp-dl-bot">
        <span>모은 돈 <b id="dpDebtHave" class="tabular">0</b></span>
        <span id="dpDebtLeft" class="tabular">남은 빚 75</span>
      </div>
    </div>
    <div class="dp-hud-round">
      <div class="dp-hud-row"><span class="dp-hr-k en">ROUND</span><span class="dp-round-pips" id="dpRoundPips"></span></div>
      <div class="dp-hud-row"><span class="dp-hr-k en">SPINS</span><span class="dp-spin-pips" id="dpSpinPips"></span></div>
      <div class="dp-hud-flags" id="dpHudFlags"></div>
    </div>
    <div class="dp-hud-stats">
      <div class="dp-stat dp-stat-coin"><small>코인</small><b id="dpCoins" class="tabular">13</b></div>
      <div class="dp-stat dp-stat-atm"><small>ATM <i id="dpRate">10%</i></small><b id="dpAtm" class="tabular">0</b></div>
      <div class="dp-stat dp-stat-ticket"><small>티켓</small><b id="dpTickets" class="tabular">2</b></div>
      <div class="dp-stat dp-stat-slot"><small>유물</small><b id="dpSlots" class="tabular">0/5</b></div>
    </div>`;
}

function renderHud() {
  const r = game.run;
  if (!r) return;
  const idxEl = $('#dpDeadlineNo'); if (idxEl) idxEl.textContent = String(r.deadlineIdx);
  const et = $('#dpEndlessTag'); if (et) et.hidden = r.deadlineIdx <= DEADLINES.length;
  const goal = $('#dpDebtGoal'); if (goal) goal.textContent = fmtNum(r.debt);
  const have = r.coins + r.atm;
  const haveEl = $('#dpDebtHave'); if (haveEl) haveEl.textContent = fmtNum(have);
  const fill = $('#dpDebtFill'); if (fill) fill.style.width = Math.min(100, Math.max(0, (have / r.debt) * 100)).toFixed(1) + '%';
  const left = $('#dpDebtLeft');
  if (left) {
    if (have >= r.debt) { left.textContent = '목표 달성 — 빚 납부 가능!'; left.classList.add('ok'); }
    else { left.textContent = `남은 빚 ${fmtNum(r.debt - have)}`; left.classList.remove('ok'); }
  }
  const rp = $('#dpRoundPips');
  if (rp) {
    let html = '';
    const total = Math.min(r.roundsTotal, 14);
    for (let i = 1; i <= total; i++) html += `<i class="${i < r.round ? 'done' : i === r.round ? 'now' : ''}"></i>`;
    if (r.roundsTotal > 14) html += `<em>+${r.roundsTotal - 14}</em>`;
    rp.innerHTML = html;
    rp.title = `라운드 ${Math.min(r.round, r.roundsTotal)} / ${r.roundsTotal}`;
  }
  const sp = $('#dpSpinPips');
  if (sp) {
    let html = '';
    const n = Math.max(0, Math.min(r.spinsLeft, 14));
    for (let i = 0; i < n; i++) html += '<i></i>';
    if (r.spinsLeft > 14) html += `<em>+${r.spinsLeft - 14}</em>`;
    if (!n) html = `<em class="dp-nospin">${r.phase === 'playing' ? '0' : '—'}</em>`;
    sp.innerHTML = html;
    sp.title = `남은 스핀 ${r.spinsLeft}`;
  }
  const fl = $('#dpHudFlags');
  if (fl) {
    let html = '';
    if (r.sacredMode) html += '<span class="dp-flag dp-flag-sacred">성역 · 6→9</span>';
    if (r.redRejected > 0 && !r.acceptedRed) html += `<span class="dp-flag dp-flag-red">붉은 전화 거절 ${Math.min(3, r.redRejected)}/3</span>`;
    if (r.curseShield > 0) html += `<span class="dp-flag dp-flag-shield">저주 방어 ×${r.curseShield}</span>`;
    if (r.contractSpins > 0) html += `<span class="dp-flag">스핀 +${r.contractSpins}</span>`;
    if (r.deadlineIdx >= 3 && !r.sacredMode) html += '<span class="dp-flag dp-flag-curse">붉은 6 · ' + Math.min(DATA.CURSE_CAP, DATA.CURSE_BASE * r.curseChanceMult + r.curseChanceAdd).toFixed(1) + '%</span>';
    fl.innerHTML = html;
  }
  const c = $('#dpCoins'); if (c) c.textContent = fmtNum(r.coins);
  const a = $('#dpAtm'); if (a) a.textContent = fmtNum(r.atm);
  const rate = $('#dpRate'); if (rate) rate.textContent = `${Math.max(0, r.interestRate)}%`;
  const t = $('#dpTickets'); if (t) t.textContent = fmtNum(r.tickets);
  const s = $('#dpSlots'); if (s) s.textContent = `${r.charms.length}/${r.slots}`;
  const cc = $('#dpCharmCount'); if (cc) cc.textContent = `${r.charms.length}/${r.slots}`;
  const am = $('#dpAtmMini'); if (am) am.textContent = fmtNum(r.atm);
  const sb = $('#dpShopBadge'); if (sb) sb.textContent = String((r.shopOffers || []).filter((o) => !o.sold).length);
  // 3D: roman coins pile grows with wealth ratio
  if (room && roomReady) { try { room.setWealth(have / Math.max(1, r.debt)); } catch (_) {} }
  renderRoundChoice();
  renderControls();
}

function renderRoundChoice() {
  const r = game.run;
  const ov = $('#dpRoundChoice');
  if (!ov) return;
  const show = screenState === 'room' && r.phase === 'roundChoice' && !busy && !modalKind && !sidebarOpen;
  ov.hidden = !show;
  if (!show) return;
  const cost = spinCostFor(r.deadlineIdx);
  const canPay = r.coins >= cost;
  const rcRound = $('#dpRcRound'); if (rcRound) rcRound.textContent = String(Math.min(r.round, r.roundsTotal));
  const rcTotal = $('#dpRcTotal'); if (rcTotal) rcTotal.textContent = String(r.roundsTotal);
  const bMost = ov.querySelector('[data-mode="most"]');
  const bFewer = ov.querySelector('[data-mode="fewer"]');
  const bFree = ov.querySelector('[data-mode="free"]');
  if (bMost) { bMost.disabled = !canPay; bMost.classList.toggle('is-off', !canPay); }
  if (bFewer) { bFewer.disabled = !canPay; bFewer.classList.toggle('is-off', !canPay); }
  if (bFree) { bFree.hidden = canPay; bFree.disabled = canPay; }
  const hint = $('#dpRcHint');
  if (hint) hint.textContent = canPay ? `레버 1회 ${fmtNum(cost)}코인 · 7스핀 총 ${fmtNum(cost * 7)}코인` : `코인이 부족하다 — 최후의 무료 스핀 1회가 남아 있다`;
}

function renderControls() {
  const r = game.run;
  const spinBtn = $('#dpSpinBtn');
  const freeBtn = $('#dpFreeSpinBtn');
  const endBtn = $('#dpEndRoundBtn');
  if (!spinBtn) return;
  const cost = spinCostFor(r.deadlineIdx);
  const playing = r.phase === 'playing' && !busy;
  const lbl = spinBtn.querySelector('.dp-spin-lbl');
  const sub = $('#dpSpinSub');
  if (r.phase === 'playing') {
    if (lbl) lbl.textContent = r.spinsLeft > 0 ? '레버 당기기' : '스핀 종료';
    if (sub) sub.textContent = r.spinsLeft > 0 ? (r.freeSpinActive ? '무료 스핀' : `-${fmtNum(cost)} 코인 · 남은 ${r.spinsLeft}스핀`) : '라운드 종료 대기';
    spinBtn.disabled = !playing;
    spinBtn.classList.toggle('is-free', !!r.freeSpinActive);
  } else if (r.phase === 'roundChoice') {
    if (lbl) lbl.textContent = '스핀을 골라라';
    if (sub) sub.textContent = '위 카드에서 7 / 3 스핀 선택';
    spinBtn.disabled = true;
    spinBtn.classList.remove('is-free');
  } else {
    if (lbl) lbl.textContent = 'DEBT PIT';
    if (sub) sub.textContent = r.phase === 'gameover' ? '해치가 열렸다' : '전화를 기다리는 중…';
    spinBtn.disabled = true;
  }
  const canFree = r.phase === 'playing' && !busy && !r.freeSpinUsed && r.coins < cost && (r.spinsLeft > 0 || r.spinsLeft === 0);
  if (freeBtn) { freeBtn.hidden = !canFree; freeBtn.disabled = !canFree; }
  if (endBtn) { const canEnd = r.phase === 'playing' && !busy; endBtn.hidden = !canEnd; endBtn.disabled = !canEnd; }
  // camera buttons state
  const focus = room && roomReady ? room.state().focus : 'overview';
  $$('#dpCamBar .dp-cam').forEach((b) => b.classList.toggle('on', b.dataset.cam === focus));
  const tip = $('#dpFocusTip');
  if (tip) {
    const tips = { overview: '방 안의 물건을 클릭하거나 왼쪽 버튼으로 시점을 옮겨 보세요', slot: '슬롯머신 클릭 = 레버 당기기', atm: 'ATM 클릭 → 예치·출금·빚 납부', phone: '전화가 울리면 클릭해 계약하세요', drawer: '서랍 클릭 → 보유 유물 · ATM · 상점', hatch: '마감 실패 시 이 해치가 열립니다' };
    tip.textContent = screenState === 'room' && !modalKind ? (tips[focus] || '') : '';
  }
}

function renderReadoutIdle() {
  const w = $('#dpWinAmount');
  if (w) { w.textContent = '+0'; w.classList.remove('neg', 'lit'); }
  const pl = $('#dpPatternList');
  if (pl) pl.innerHTML = `<span class="dp-pat-empty">레버를 당겨 패턴을 터뜨려라</span>`;
  const lb = $('#dpLuckBadge');
  if (lb) { lb.textContent = 'LUCK 0'; lb.classList.remove('spark'); }
  const jp = $('#dpJackpotBurst');
  if (jp) jp.classList.remove('show');
}

// ── charm buttons ────────────────────────────────────────────────────────────
function renderCharmButtons() {
  const root = $('#dpCharmButtons');
  if (!root) return;
  const r = game.run;
  const btns = r.charms.map((c, i) => ({ c, i })).filter(({ c }) => CHARM[c.id] && CHARM[c.id].type === 'button');
  if (!btns.length) { root.innerHTML = ''; return; }
  root.innerHTML = btns.map(({ c, i }) => {
    const def = CHARM[c.id];
    const ready = (c.charge || 0) > 0 && r.phase === 'playing' && !busy;
    return `<button type="button" class="dp-cbtn ${ready ? 'ready' : ''}" data-use="${i}" ${ready ? '' : 'disabled'} title="${esc(def.desc)}">
      <span class="dp-cbtn-ic">${def.emoji}</span><span class="dp-cbtn-name">${esc(def.name)}</span>
      <i class="dp-cbtn-charge">${(c.charge || 0) > 0 ? 'CHARGE' : '…'}</i></button>`;
  }).join('');
}

// ── side panes ───────────────────────────────────────────────────────────────
function isMobileSheet() { return window.matchMedia('(max-width: 759px)').matches; }

function openSide(tab) {
  if (tab) activeTab = tab;
  sidebarOpen = true;
  const side = $('#dpSide');
  if (side) side.classList.add('open');
  document.body.classList.add('side-open');
  setTab(activeTab, { keepOpen: true });
}
function closeSide() {
  sidebarOpen = false;
  const side = $('#dpSide');
  if (side) side.classList.remove('open');
  document.body.classList.remove('side-open');
  if (room && roomReady) { try { room.setDrawer(false); } catch (_) {} }
  renderRoundChoice(); renderControls();
}

function setTab(tab, opts = {}) {
  activeTab = tab;
  $$('#dpTabs .dp-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.dp-pane').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
  if (!opts.keepOpen && isMobileSheet()) { openSide(tab); return; }
  renderSide();
  if (room && roomReady && screenState === 'room' && !modalKind) {
    if (tab === 'atm') { room.focus('atm'); room.setDrawer(false); }
    else if (tab === 'charms') { room.focus('drawer'); room.setDrawer(true); }
    else if (tab === 'shop') { /* keep view */ }
  }
}

function renderSide() {
  renderCharmsPane();
  renderAtmPane();
  renderShopPane();
}

function rarityTag(rar) {
  const r = RARITY[rar] || RARITY.normal;
  return `<span class="dp-rar ${r.cls}">${r.label}</span>`;
}

function renderCharmsPane() {
  const el = $('#dpPaneCharms');
  if (!el || !game.run) return;
  const r = game.run;
  const cards = r.charms.map((c, i) => {
    const def = CHARM[c.id];
    if (!def) return '';
    const isBtn = def.type === 'button';
    return `<article class="dp-charm ${RARITY[def.rarity].cls}" data-charm="${def.id}">
      <div class="dp-charm-ic">${def.emoji}</div>
      <div class="dp-charm-body">
        <div class="dp-charm-top"><b>${esc(def.name)}</b>${rarityTag(def.rarity)}</div>
        <small class="dp-charm-en en">${esc(def.en)}</small>
        <p>${esc(def.desc)}</p>
        <div class="dp-charm-tags">${(def.tags || []).map((t) => `<i>${esc(t)}</i>`).join('')}</div>
        <div class="dp-charm-actions">
          ${isBtn ? `<button type="button" class="dp-mini ${((c.charge || 0) > 0 && r.phase === 'playing' && !busy) ? 'dp-mini-gold' : ''}" data-use="${i}" ${((c.charge || 0) > 0 && r.phase === 'playing' && !busy) ? '' : 'disabled'}>${(c.charge || 0) > 0 ? '발동' : '충전 대기'}</button>` : ''}
          <button type="button" class="dp-mini dp-mini-ghost" data-sell="${i}">폐기 +1T</button>
        </div>
      </div>
    </article>`;
  }).join('');
  el.innerHTML = `
    <div class="dp-pane-head"><b>보유 유물 <span class="tabular">${r.charms.length}/${r.slots}</span></b><small>서랍장을 연다 · 티켓으로 상점에서 구매 · 슬롯이 가득 차면 폐기하세요</small></div>
    <div class="dp-charm-list">
      ${cards || `<div class="dp-empty"><span>🪝</span><b>아직 유물이 없다</b><small>라운드를 끝내면 티켓이 생긴다 — 상점 탭에서 첫 유물을 사 보자</small></div>`}
    </div>`;
}

function ensureAtmShell() {
  const el = $('#dpPaneAtm');
  if (!el) return null;
  if (el.dataset.built === '1') return el;
  el.dataset.built = '1';
  el.innerHTML = `
    <div class="dp-pane-head"><b>이자 ATM <span class="tabular" id="dpAtmRate">+10%</span></b><small>라운드 종료마다 예치금에 복리 이자가 붙는다</small></div>
    <div class="dp-atm-card">
      <div class="dp-atm-screen">
        <div class="dp-atm-line"><small>예치금</small><b class="tabular" id="dpAtmBig">0</b></div>
        <div class="dp-atm-line"><small>이번 라운드 이자</small><b class="tabular dp-gold" id="dpAtmEst">+0</b></div>
        <div class="dp-atm-line"><small>보유 코인</small><b class="tabular" id="dpAtmCoins">0</b></div>
      </div>
      <div class="dp-atm-btns">
        <button type="button" class="dp-mini" data-atm="dep25">+25% 입금</button>
        <button type="button" class="dp-mini" data-atm="dep50">+50% 입금</button>
        <button type="button" class="dp-mini dp-mini-gold" data-atm="depmax">전액 입금</button>
        <button type="button" class="dp-mini dp-mini-ghost" data-atm="wd25">-25% 출금</button>
        <button type="button" class="dp-mini dp-mini-ghost" data-atm="wdmax">전액 출금</button>
      </div>
      <button type="button" class="dp-paydebt" id="dpPayDebt" data-atm="pay" disabled>
        <span>빚 납부하고 탈출</span><small id="dpPaySmall">보유 + 예치 ≥ 목표</small>
      </button>
      <p class="dp-atm-note">예치금은 <b>666 저주에도 몰수되지 않습니다.</b> 데드라인 클리어 시 빚은 예치금 → 보유 코인 순서로 차감됩니다. 단, 이자 계산에는 예치금만 포함됩니다.</p>
    </div>`;
  return el;
}

function renderAtmPane() {
  const el = ensureAtmShell();
  if (!el || !game.run) return;
  const r = game.run;
  const rate = Math.max(0, r.interestRate);
  const est = Math.floor(r.atm * rate / 100);
  const canPay = r.phase === 'playing' && !busy && r.coins + r.atm >= r.debt;
  const set = (sel, txt) => { const n = $(sel, el); if (n) n.textContent = txt; };
  set('#dpAtmRate', `+${rate}%`);
  set('#dpAtmBig', fmtNum(r.atm));
  set('#dpAtmEst', `+${fmtNum(est)}`);
  set('#dpAtmCoins', fmtNum(r.coins));
  set('#dpPaySmall', `보유 + 예치 ≥ 목표 ${fmtNum(r.debt)} · 즉시 데드라인 클리어`);
  const pay = $('#dpPayDebt', el);
  if (pay) pay.disabled = !canPay;
  const dBtns = $$('[data-atm]', el).filter((b) => b.dataset.atm !== 'pay');
  for (const b of dBtns) {
    const a = b.dataset.atm;
    b.disabled = busy || (a.startsWith('dep') ? r.coins <= 0 : r.atm <= 0);
  }
}

function renderShopPane() {
  const el = $('#dpPaneShop');
  if (!el || !game.run) return;
  const r = game.run;
  const offers = r.shopOffers || [];
  const restockCost = game.restockCost();
  const freeN = r.freeRestocks || 0;
  const cards = offers.map((o, i) => {
    const def = CHARM[o.id];
    if (!def) return '';
    const sold = o.sold;
    const afford = r.tickets >= o.price;
    const slotFull = def.type !== 'instant' && r.charms.length >= r.slots;
    const canBuy = !sold && afford && !slotFull && !busy;
    const reason = sold ? '판매 완료' : !afford ? `티켓 부족 (${o.price}T 필요)` : slotFull ? '슬롯이 가득 찼다' : `${o.price}티켓으로 구매`;
    return `<article class="dp-offer ${RARITY[def.rarity].cls} ${sold ? 'sold' : ''}" data-offer="${i}">
      <div class="dp-offer-glow" aria-hidden="true"></div>
      <div class="dp-offer-top"><div class="dp-offer-ic">${def.emoji}</div><div class="dp-offer-name"><b>${esc(def.name)}</b><small class="en">${esc(def.en)}</small><div>${rarityTag(def.rarity)}${def.type === 'instant' ? '<span class="dp-rar r-instant">즉발 · 슬롯 0</span>' : def.type === 'button' ? '<span class="dp-rar r-instant">버튼 · 충전형</span>' : ''}</div></div></div>
      <p class="dp-offer-desc">${esc(def.desc)}</p>
      <div class="dp-offer-tags">${(def.tags || []).map((t) => `<i>${esc(t)}</i>`).join('')}</div>
      <button type="button" class="dp-buy ${canBuy ? 'ready' : ''}" data-buy="${i}" ${canBuy ? '' : 'disabled'}>
        ${sold ? '판매 완료' : `<span>구매</span><b>${o.price === 0 ? '무료' : o.price + 'T'}</b>`}
      </button>
      <small class="dp-offer-hint">${esc(reason)}</small>
    </article>`;
  }).join('');
  el.innerHTML = `
    <div class="dp-pane-head">
      <b>행운 유물 상점 <span class="tabular dp-tix">🎟 ${fmtNum(r.tickets)}T</span></b>
      <button type="button" class="dp-reroll ${freeN > 0 ? 'free' : ''}" data-reroll="1" ${(freeN > 0 || r.coins >= restockCost) && !busy ? '' : 'disabled'}>
        ${freeN > 0 ? `무료 리롤 ×${freeN}` : `리롤 · ${fmtNum(restockCost)} 코인`}
      </button>
    </div>
    <div class="dp-offers">${cards || '<div class="dp-empty"><span>🛒</span><b>진열대가 비었다</b><small>리롤해 보세요</small></div>'}</div>
    <p class="dp-shop-note">티켓은 라운드 종료 보상(7스핀 +1 · 3스핀 +2)과 전화 계약으로 얻습니다. 같은 데드라인에서 유료 리롤은 1.2배씩 비싸집니다.</p>`;
}

// ── reel result animation ────────────────────────────────────────────────────
function setWinAmount(text, cls = '') {
  const w = $('#dpWinAmount');
  if (!w) return;
  w.textContent = text;
  w.className = 'tabular ' + cls;
}

function addPatternChip(h, i) {
  const pl = $('#dpPatternList');
  if (!pl) return;
  if (pl.querySelector('.dp-pat-empty')) pl.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'dp-chip' + (h.retrig ? ' retrig' : '') + (h.id === 'jackpot' ? ' jackpot' : '') + (h.doubleLedger ? ' dbl' : '');
  const sym = SYMB[h.symbol];
  el.innerHTML = `<i class="dp-chip-sym" style="color:${sym ? sym.color : '#fff'}">${esc(sym ? sym.name : h.symbol)}</i>
    <b>${esc(h.name)}</b><small>${h.size}칸 ×${fmtNum(Number(h.pv.toFixed(2)))}</small><u>+${fmtNum(h.score)}</u>`;
  pl.appendChild(el);
  while (pl.children.length > 8) pl.firstChild.remove();
}

function showJackpotBurst(label) {
  const jp = $('#dpJackpotBurst');
  if (!jp) return;
  jp.querySelector('b').textContent = label;
  jp.classList.remove('show');
  void jp.offsetWidth;
  jp.classList.add('show');
  setTimeout(() => jp.classList.remove('show'), 1600);
}

function shake() {
  const app = $('#dpApp');
  if (!app) return;
  app.classList.remove('dp-shake');
  void app.offsetWidth;
  app.classList.add('dp-shake');
  setTimeout(() => app.classList.remove('dp-shake'), 460);
}

function startSpinTicks(totalMs) {
  stopSpinTicks();
  const t0 = performance.now();
  const step = () => {
    const p = Math.min(1, (performance.now() - t0) / Math.max(120, totalMs));
    if (p >= 1) { tickTimer = null; return; }
    audio.play('tick', { rate: 1.35 - p * 0.5, vol: 0.26 + (1 - p) * 0.12 });
    const interval = 46 + p * p * 215;
    tickTimer = setTimeout(step, interval);
  };
  step();
}
function stopSpinTicks() {
  if (tickTimer) clearTimeout(tickTimer);
  tickTimer = null;
}

function updateLuckBadge(luck, spark) {
  const lb = $('#dpLuckBadge');
  if (!lb) return;
  lb.textContent = `LUCK ${luck}`;
  lb.classList.toggle('spark', !!spark);
  lb.classList.toggle('hot', luck >= 7);
  lb.classList.toggle('max', luck >= 15);
}

async function playResultSequence(res) {
  const r = game.run;
  if (res.spark) { audio.play('tick', { rate: 1.6, vol: 0.5 }); }
  updateLuckBadge(res.luck, res.spark || res.luck >= 7);
  if (!res.curse && res.luck >= 15) subtitle('Luck 15 달성 — 확정 잭팟!', { tone: 'gold', hold: 2400 });
  else if (!res.curse && res.spark && res.luck > 0) subtitle(`자연 행운 ${res.luck >= 7 ? 'OLS' : 'ILS'} 발동 — 같은 심볼 ${res.luck}개 강제 일치`, { tone: 'green', hold: 2200 });

  if (res.curse) {
    // 666 — 흑금 해골 살라자르 + 청동 우상, 붉은 조명
    if (room && roomReady) { try { room.focus('curse'); room.curse(true); } catch (_) {} }
    reels.highlight(res.curseCells, { color: '#ff2a3c', dim: true, persist: true });
    reels.burstCells(res.curseCells, 8, { kinds: ['ember', 'spark'], color: '#ff3349' });
    audio.play('alarm', { vol: 0.55 });
    audio.play('buzz', { vol: 0.45, delay: 140 });
    shake();
    showJackpotBurst('666');
    subtitle(`666 저주 — ${res.curse.mode === 'round' ? '이번 라운드 수익' : '보유 코인'} ${fmtNum(res.curse.forfeited)} 몰수! ATM 예치금은 안전`, { tone: 'red', hold: 3200 });
    setWinAmount(`-${fmtNum(res.curse.forfeited)}`, 'neg lit');
    const pl = $('#dpPatternList');
    if (pl) pl.innerHTML = `<div class="dp-curse-text">666 — 흑금 해골이 깨어났다! ${res.curse.mode === 'round' ? '이번 라운드 수익' : '보유 코인'} ${fmtNum(res.curse.forfeited)} 몰수! ATM 예치금은 안전하다</div>`;
    await sleep(1250 * speed);
    if (room && roomReady) { try { room.curse(false); room.focus('slot'); } catch (_) {} }
    showTriggers(res.triggers);
    await sleep(420 * speed);
    return;
  }

  if (res.sacred999) {
    reels.fountain(46, { color: '#fff3c4' });
    audio.play('chime', { vol: 0.6 });
    audio.play('bell', { vol: 0.55, delay: 90 });
    showJackpotBurst('999');
    subtitle(`성역 발동 — 666이 999로 뒤집혔다! +${fmtNum(res.sacredBonus)}`, { tone: 'gold', hold: 3000 });
    toast(`성역 발동 — 666이 999로 뒤집혔다 · +${fmtNum(res.sacredBonus)}`, 'gold');
    await sleep(520 * speed);
  }

  const hits = res.hits || [];
  const pl = $('#dpPatternList');
  if (pl) pl.innerHTML = '';
  if (!hits.length) {
    audio.play('lose', { vol: 0.42 });
    setWinAmount('MISS');
    if (pl) pl.innerHTML = `<span class="dp-pat-empty">꽝… ${r.blankStreak >= 3 && !game.has('black_curtain') ? `천장까지 ${blankStreakToPity(r)}스핀` : '다음 스핀을 노려라'}</span>`;
    updateLuckBadge(0, false);
    await sleep(420 * speed);
    showTriggers(res.triggers);
    return;
  }

  let shown = 0;
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    reels.highlight(h.cells, { color: h.retrig ? '#8be3ff' : h.id === 'jackpot' ? '#fff0a8' : '#ffd15c', dim: true, persist: true });
    reels.burstCells(h.cells, h.id === 'jackpot' ? 20 : Math.min(16, 4 + h.size), {});
    audio.coin(i, { vol: 0.5 });
    addPatternChip(h, i);
    if (h.id === 'jackpot' || h.size >= 7) { shake(); }
    if (h.id === 'jackpot') {
      const jpCount = (game.recjackpot = (game.recjackpot || 0) + 1);
      const names = ['JACKPOT', 'SUPER JACKPOT', 'MEGA JACKPOT', 'ULTRA JACKPOT', 'ULTIMATE JACKPOT'];
      showJackpotBurst(names[Math.min(names.length - 1, jpCount - 1)]);
      subtitle(`${names[Math.min(names.length - 1, jpCount - 1)]} — 15칸 전체 ${SYMB[h.symbol] ? SYMB[h.symbol].name : ''} · 패턴 ×10!`, { tone: 'gold', hold: 2600 });
      audio.play('jackpot', { vol: 0.72 });
      audio.play('metalRing', { vol: 0.5, delay: 140 });
      audio.play('bell2', { vol: 0.5, delay: 320 });
      setTimeout(() => reels.fountain(60), 220);
      setTimeout(() => { if (room && roomReady) room.burstCoins(86, 1.1); }, 120);
    }
    const prev = shown;
    shown += h.score;
    setWinAmount(`+${fmtNum(shown)}`, 'lit');
    if (speed >= 0.3) await sleep((i >= 5 ? 130 : 330) * speed);
    if (i === hits.length - 1 && i >= 5) await sleep(120 * speed);
  }
  const allCells = Array.from(new Set(hits.flatMap((h) => h.cells)));
  reels.highlight(allCells, { color: res.comboMult > 1 ? '#ffe9a8' : '#ffd15c', dim: true, persist: true });
  reels.fountain(Math.min(90, 24 + hits.length * 8));
  audio.play('chime', { vol: 0.5 });
  const bigWin = res.comboMult > 1 || hits.length >= 2 || hits.some((h) => h.size >= 5);
  if (bigWin) {
    const count = res.comboMult > 1 ? 96 : hits.some((h) => h.id === 'jackpot') ? 72 : 46;
    if (room && roomReady) room.burstCoins(count, res.comboMult > 1 ? 1.2 : 1.0);
  }
  if (res.comboMult > 1) {
    setWinAmount(`+${fmtNum(res.total)} ×${res.comboMult}`, 'lit combo');
    subtitle(`콤보 ×${res.comboMult} — ${hits.length}패턴 동시 발동! 최종 +${fmtNum(res.total)}`, { tone: 'gold', hold: 2600 });
    shake();
    audio.play('combo', { vol: 0.62 });
    audio.play('fx', { vol: 0.45, delay: 80 });
  } else {
    setWinAmount(`+${fmtNum(res.total)}`, 'lit');
    if (res.total >= 500) { audio.play('rise', { vol: 0.5 }); }
  }
  await sleep(620 * speed);
  const ct = (res.triggers || []).find((t) => t.charm);
  if (ct && res.comboMult <= 1) subtitle(`${ct.name} 발동 — ${ct.text}`, { tone: 'gold', hold: 2200 });
  showTriggers(res.triggers);
  await sleep(260 * speed);
}

function blankStreakToPity() {
  return Math.max(0, 4 - (game.run.blankStreak || 0));
}

// ── main actions ─────────────────────────────────────────────────────────────
function startRound(mode) {
  if (busy) return;
  const res = game.startRound(mode);
  if (res && res.error) {
    if (res.error === 'NO_COINS') toast('코인이 부족하다 — 무료 스핀을 선택하라', 'red');
    return;
  }
  audio.play('mech', { vol: 0.6 });
  audio.play('lever', { vol: 0.45, delay: 90 });
  if (room && roomReady) { room.focus('slot'); room.leverPull(); }
  renderAll();
  save();
}

async function doSpin() {
  if (busy) return;
  const r = game.run;
  if (!r || r.phase !== 'playing') return;
  if (r.spinsLeft <= 0) { await finishRound(); return; }
  if (sidebarOpen) closeSide();
  if (room && roomReady && room.state().focus !== 'slot') room.focus('slot');
  const res = game.spin();
  if (res && res.error) {
    if (res.error === 'NO_COINS') {
      toast('코인 부족 — 최후의 무료 스핀을 쓰거나 라운드 종료', 'red');
      renderControls();
    }
    return;
  }
  busy = true;
  animState = 'spinning';
  audio.play('lever', { vol: 0.6 });
  if (room && roomReady) room.leverPull();
  const spinDurMs = (0.95 + 0.16 * 4) * 1000 * speed;
  startSpinTicks(spinDurMs + 40);
  renderHud(); renderCharmButtons(); renderSide(); save();

  if (room && roomReady) room.setReelsSpinning(true);
  await reels.spinTo(res.grid, { duration: 0.95 * speed, stagger: 0.16 * speed });
  stopSpinTicks();
  animState = 'result';
  await sleep(120 * speed);
  await playResultSequence(res);
  if (room && roomReady) room.setReelsSpinning(false);
  animState = 'idle';
  busy = false;
  renderAll();
  save();

  const rr = game.run;
  if (rr.phase === 'playing' && rr.spinsLeft <= 0) {
    await sleep(480 * speed);
    if (!busy && game.run.phase === 'playing' && game.run.spinsLeft <= 0) await finishRound();
  }
}

async function finishRound() {
  if (busy) return;
  busy = true;
  const out = game.endRound();
  if (out && out.error) { busy = false; return; }
  busy = false;
  renderAll();
  save();
  if (out.interest > 0) audio.play('coinGold', { vol: 0.5 });
  if (out.type === 'roundEnd') {
    subtitle(`라운드 종료 — 완료 티켓 +${out.ticket}${out.interest ? ` · ATM 이자 +${fmtNum(out.interest)} 입금` : ''}`, { tone: 'gold', hold: 2400 });
    toast(`라운드 종료 · 티켓 +${out.ticket}${out.interest ? ` · 이자 +${fmtNum(out.interest)}` : ''}`, 'gold');
    audio.play('bell', { vol: 0.4, delay: 60 });
    showTriggers(out.triggers);
    audio.play('ticket', { vol: 0.5 });
  } else if (out.type === 'anchor') {
    toast('녹슨 닻이 해치를 붙잡았다! 라운드 +2', 'gold');
    showTriggers(out.triggers);
    audio.play('ding2');
  } else if (out.type === 'gameover') {
    openGameOverModal();
  } else if (out.type === 'deadlineClear' || out.type === 'deadlineClearEarly') {
    await handleDeadlineClear(out);
  }
}

async function handleDeadlineClear(out) {
  audio.play('chime', { vol: 0.6 });
  audio.play('cashSack', { vol: 0.55, delay: 120 });
  const bonusTxt = `데드라인 클리어! 빚 ${fmtNum(out.paid)} 상환${out.ticketsBonus ? ` · 스킵 보너스 티켓 +${out.ticketsBonus}` : ''} · 코인 +${fmtNum(out.coinBonus)}`;
  subtitle(out.ticketsBonus ? `조기 납부 보너스 — 스킵 라운드 ×${out.ticketsBonus} 티켓 · 빚 ${fmtNum(out.paid)} 상환!` : `데드라인 클리어 — 빚 ${fmtNum(out.paid)} 상환!`, { tone: 'gold', hold: 3000 });
  toast(bonusTxt, 'gold');
  showTriggers(out.triggers);
  await sleep(520 * speed);
  if (out.ending) { openEndingModal(); return; }
  if (game.run.phase === 'phone') { openPhoneModal(); return; }
  renderAll();
}

function useFreeSpin() {
  const res = game.useFreeSpin();
  if (res.error) return;
  audio.play('ticket');
  toast('최후의 무료 스핀 · 티켓 +1', 'gold');
  renderAll(); save();
}

function endRoundNow() {
  if (busy) return;
  if (game.run.phase !== 'playing') return;
  finishRound();
}

function atmAction(act) {
  if (busy) return;
  const r = game.run;
  let moved = 0;
  if (act === 'dep25') moved = game.depositPct(0.25);
  else if (act === 'dep50') moved = game.depositPct(0.5);
  else if (act === 'depmax') moved = game.depositPct(1);
  else if (act === 'wd25') moved = game.withdrawPct(0.25);
  else if (act === 'wdmax') moved = game.withdrawPct(1);
  else if (act === 'pay') {
    const out = game.payDebtNow();
    if (out.error) { toast('아직 빚을 다 갚을 수 없다', 'red'); return; }
    renderAll(); save();
    handleDeadlineClear(out);
    return;
  }
  if (moved > 0) {
    audio.play(act.startsWith('dep') ? 'coinSplash' : 'coin', { vol: 0.5 });
    if (room && roomReady) room.bumpAtm();
    subtitle(act.startsWith('dep') ? `ATM 입금 +${fmtNum(moved)} — 복리 이자 ${Math.max(0, r.interestRate)}% 적용` : `ATM 출금 +${fmtNum(moved)} — 예치 이자 중단`, { tone: act.startsWith('dep') ? 'green' : 'hint', hold: 2200 });
    toast(act.startsWith('dep') ? `ATM 입금 +${fmtNum(moved)}` : `ATM 출금 +${fmtNum(moved)}`);
  }
  renderAll(); save();
}

function buyOffer(i) {
  if (busy) return;
  const res = game.buyCharm(i);
  if (res.error) {
    if (res.error === 'NO_TICKETS') toast('티켓이 부족하다', 'red');
    else if (res.error === 'NO_SLOT') toast('유물 슬롯이 가득 찼다 — 유물 탭에서 폐기하라', 'red');
    return;
  }
  audio.play('purchase', { vol: 0.6 });
  audio.play('charmGet', { vol: 0.42, delay: 90 });
  toast(`${res.charm.emoji} ${res.charm.name} 획득!`, 'gold');
  showTriggers(res.triggers);
  renderAll(); save();
}

function sellCharm(i) {
  if (busy) return;
  const res = game.sellCharm(i);
  if (res.error) return;
  audio.play('ticket', { vol: 0.5 });
  toast(`${CHARM[res.id].name} 폐기 · 티켓 +1`);
  showTriggers(res.triggers);
  renderAll(); save();
}

function useCharm(i) {
  if (busy) return;
  const res = game.useButtonCharm(i);
  if (res.error) {
    if (res.error === 'NO_TARGET') toast('이번 라운드에 득점한 심볼이 아직 없다', 'red');
    return;
  }
  audio.play('ding3', { vol: 0.55 });
  audio.play('charmGet', { vol: 0.35 });
  toast(`${res.emoji} ${res.name} 발동 — ${res.text}`, 'gold');
  showTriggers([{ charm: res.id, name: res.name, emoji: res.emoji, text: res.text }]);
  renderAll(); save();
}

function rerollShop() {
  if (busy) return;
  const res = game.refreshShop(false);
  if (res && res.error === 'NO_COINS') { toast('코인이 부족하다', 'red'); return; }
  audio.play('diceThrow', { vol: 0.55 });
  audio.play('mech', { vol: 0.3, delay: 60 });
  renderAll(); save();
}

// ── phone modal (the 3D vintage telephone is zoomed in the room behind) ──────
function openPhoneModal() {
  const r = game.run;
  const tone = r.pendingCall;
  if (!tone) return;
  const meta = CALL_META[tone];
  const opts = r.callOptions.map((id) => CALL_BY_ID[id]).filter(Boolean);
  const cards = opts.map((c) => `
    <button type="button" class="dp-call-opt tone-${tone}" data-call="${esc(c.id)}">
      <span class="dp-call-q">${esc(c.q)}</span>
      <span class="dp-call-d">${esc(c.desc)}</span>
      <span class="dp-call-tag">${esc(c.tag)}${c.risk ? ' · 위험' : ''}</span>
      <i class="dp-call-pick">계약하기 →</i>
    </button>`).join('');
  const redLine = tone === 'red'
    ? `<div class="dp-call-decline-row"><button type="button" class="dp-call-decline" data-decline="1">끊는다 — 거절 (${Math.min(3, r.redRejected)}/3${Math.min(3, r.redRejected) >= 3 ? ' · 다음 붉은 전화는 백색!' : ''})</button></div>`
    : '';
  openModal('phone', `
    <div class="dp-phone tone-${tone}" id="dpPhoneCard">
      <div class="dp-phone-head">
        <small class="dp-mk en">${esc(meta.en)} · DEADLINE ${r.callForDeadline || r.deadlineIdx + 1}</small>
        <h3>${esc(meta.title)}</h3>
        <p>${esc(meta.sub)}</p>
      </div>
      ${tone === 'red' && r.redRejected > 0 ? `<div class="dp-red-callout">붉은 전화 거절 ${Math.min(3, r.redRejected)}/3 — 세 번 거절하면 다음 붉은 전화가 <b>백색 전화(성역)</b>로 바뀐다</div>` : ''}
      ${tone === 'white' ? `<div class="dp-white-callout">성역 모드 진입 — 이번 런에서 붉은 6은 <b>999</b>로 뒤집히고 라운드 수익이 2배, <b>S형 2연(×0.5)</b> 보너스 패턴이 열린다</div>` : ''}
      <div class="dp-call-opts">${cards}</div>
      ${redLine}
    </div>
  `, `dp-modal-phone tone-${tone}`);
  audio.loop(tone === 'red' ? 'phoneRed' : 'phoneRing', { vol: tone === 'red' ? 0.55 : 0.45 });
  setTimeout(() => { if (modalKind === 'phone') audio.play('phoneBeep', { vol: 0.5 }); }, 60);
  if (room && roomReady && screenState === 'room') {
    try { room.focus('phone'); room.setPhone(tone); } catch (_) {}
  }
}

function chooseCall(id) {
  const res = game.chooseCall(id);
  if (res.error) return;
  closeModal();
  audio.play('phoneBeep', { vol: 0.5 });
  audio.play('charmGet', { vol: 0.4, delay: 80 });
  const toneTxt = res.tone === 'red' ? '붉은 전화 계약' : res.tone === 'white' ? '백색 전화 — 성역 계약' : '저당 전화 계약';
  subtitle(`${toneTxt} — ${res.applied.text}`, { tone: res.tone === 'red' ? 'red' : 'gold', hold: 3200 });
  toast(`${toneTxt} · ${res.applied.text}`, res.tone === 'red' ? 'red' : 'gold');
  const r = game.run;
  renderAll(); save();
  if (room && roomReady) room.focus('overview');
  if (r.deadlineIdx > 9) showEndlessSplash();
}

function declineCall() {
  const res = game.declineCall();
  if (res.error) return;
  closeModal();
  audio.play('slam', { vol: 0.5 });
  subtitle(`붉은 전화 거절 ${Math.min(3, res.redRejected)}/3 — 세 번 거절하면 백색 전화(성역)가 온다`, { tone: 'red', hold: 2800 });
  toast(`붉은 전화를 끊었다 · 거절 ${Math.min(3, res.redRejected)}/3`);
  renderAll(); save();
  if (room && roomReady) room.focus('overview');
}

function showEndlessSplash() {
  toast(`ENDLESS D${game.run.deadlineIdx} — 빚 ${fmtNum(game.run.debt)}`, 'red');
  audio.play('alarm', { vol: 0.4 });
}

// ── ending · game over ───────────────────────────────────────────────────────
function openEndingModal() {
  const r = game.run;
  const rec = game.records;
  if (room && roomReady) { try { room.setPhone(null); room.escape(); } catch (_) {} }
  subtitle('탈출 — 1,000,000 상환 완료! 독방 철문이 열렸다', { tone: 'gold', hold: 4200 });
  audio.play('chime', { vol: 0.6 });
  audio.play('lockOpen', { vol: 0.55, delay: 80 });
  audio.play('doorCreak', { vol: 0.6, delay: 260 });
  audio.play('doorIron', { vol: 0.5, delay: 700 });
  audio.play('jackpot', { vol: 0.5, delay: 900 });
  setTimeout(() => {
    if (game.run.phase !== 'ending' && modalKind) return;
    openModal('ending', `
      <div class="dp-ending">
        <div class="dp-ending-glow" aria-hidden="true"></div>
        <small class="dp-mk en">ESCAPE · 독방 철문 개방</small>
        <h3>1,000,000 <em>— 빚을 다 갚았다</em></h3>
        <p>철문이 열리고 차가운 바깥 공기가 밀실로 쏟아진다. 구덩이는 조용해졌다.<br>그런데… 바닥 너머에서 더 큰 기계 소리가 들린다.</p>
        <div class="dp-end-stats">
          <div><small>도달 데드라인</small><b>D${r.deadlineIdx}</b></div>
          <div><small>최고 1스핀</small><b>${fmtNum(r.bestSpin)}</b></div>
          <div><small>누적 획득</small><b>${fmtNum(r.totalEarned)}</b></div>
          <div><small>탈출</small><b>${rec.escapes || 1}회</b></div>
        </div>
        <div class="dp-modal-actions">
          <button type="button" class="dp-btn dp-btn-red" data-ending="endless">무한 모드 계속 · ENDLESS ${r.deadlineIdx + 1} →</button>
          <button type="button" class="dp-btn dp-btn-ghost" data-ending="restart">새 런 시작</button>
        </div>
      </div>`, 'dp-modal-ending');
  }, 950);
}
function endingAction(act) {
  if (room && roomReady) { try { room.resetDoor(); room.setPhone(null); } catch (_) {} }
  if (act === 'endless') {
    closeModal();
    game.continueEndless();
    toast(`ENDLESS D${game.run.deadlineIdx} — 빚 ${fmtNum(game.run.debt)}`, 'red');
    if (room && roomReady) room.focus('overview');
    renderAll(); save();
  } else {
    closeModal();
    newRun();
  }
}

function newRun() {
  closeModal();
  game.newRun();
  hasSave = true;
  if (room && roomReady) { try { room.curse(false); room.resetHatch(); room.resetDoor(); room.setPhone(null); room.focus('overview'); } catch (_) {} }
  renderReadoutIdle();
  if (reels) reels.setGrid(randGrid());
  renderAll(); save();
  audio.play('powerOff', { vol: 0.35 });
  audio.play('mech', { vol: 0.4, delay: 120 });
}

function openGameOverModal() {
  const r = game.run;
  if (room && roomReady) { try { room.setPhone(null); room.curse(false); room.gameOver(); } catch (_) {} }
  subtitle(`마감 실패 — 목표 ${fmtNum(r.debt)} 미달, 해치가 열렸다!`, { tone: 'red', hold: 4200 });
  audio.play('hatchLid', { vol: 0.5, delay: 90 });
  audio.play('hatch', { vol: 0.68, delay: 60 });
  audio.play('slam', { vol: 0.5, delay: 520 });
  audio.play('falling1', { vol: 0.55, delay: 700 });
  audio.play('shutdown', { vol: 0.45, delay: 1050 });
  const fade = $('#dpFade');
  const qaFade = Number(window.__DP_QA_FADE_DELAY__ || 0);
  const qaModal = Number(window.__DP_QA_MODAL_DELAY__ || 0);
  setTimeout(() => { if (fade) fade.classList.add('on'); }, qaFade || 1080);
  setTimeout(() => {
    if (game.run.phase !== 'gameover') return;
    openModal('gameover', `
      <div class="dp-gameover">
        <small class="dp-mk en">DEADLINE FAILED · D${r.deadlineIdx}</small>
        <h3>해치가 열렸다</h3>
        <p>목표 빚 <b>${fmtNum(r.debt)}</b> — 모은 돈 <b>${fmtNum(r.coins + r.atm)}</b>. 구덩이 아래로 떨어졌다.</p>
        <div class="dp-end-stats">
          <div><small>도달 데드라인</small><b>D${r.deadlineIdx}</b></div>
          <div><small>최고 1스핀</small><b>${fmtNum(r.bestSpin)}</b></div>
          <div><small>누적 획득</small><b>${fmtNum(r.totalEarned)}</b></div>
          <div><small>666 목격</small><b>${r.curseCount}</b></div>
        </div>
        <p class="dp-gameover-best">최고 기록 · D${game.records.bestDeadline || r.deadlineIdx} · 1스핀 ${fmtNum(game.records.bestSingleSpin || 0)} · 자산 ${fmtNum(game.records.bestAssets || 0)}</p>
        <div class="dp-modal-actions"><button type="button" class="dp-btn dp-btn-gold" data-ending="restart">다시 도전</button></div>
      </div>`, 'dp-modal-gameover');
  }, qaModal || 1500);
}

// ── screens: home / room / gallery ───────────────────────────────────────────
function refreshHomeButtons() {
  const cont = $('#dpHomeContinue');
  const sub = $('#dpHomeContinueSub');
  if (!cont) return;
  cont.disabled = !hasSave;
  if (sub) sub.textContent = hasSave && game.run ? `D${game.run.deadlineIdx} · ${fmtNum(game.run.coins + game.run.atm)}/${fmtNum(game.run.debt)}` : 'NO SAVE';
  const st = $('#dpHomeStatus');
  if (st) st.textContent = roomReady ? `3D CELL READY · ${room ? room.loaded().length : 0}/19 MODELS` : '3D CELL LOADING…';
}

function goHome() {
  screenState = 'home';
  hintOn = false; try { subtitle(''); } catch (_) {}
  closeModal();
  closeSide();
  if (room && roomReady) { try { room.setScreen('home'); room.setPhone(null); room.curse(false); } catch (_) {} }
  const g = $('#dpGame'); if (g) g.hidden = true;
  const gal = $('#dpGallery'); if (gal) gal.hidden = true;
  const home = $('#dpHome'); if (home) home.hidden = false;
  audio.stopAllLoops();
  audio.stopLoop('amb');
  refreshHomeButtons();
}

function enterRoom(opts = {}) {
  screenState = 'room';
  const home = $('#dpHome'); if (home) home.hidden = true;
  const gal = $('#dpGallery'); if (gal) gal.hidden = true;
  const g = $('#dpGame'); if (g) g.hidden = false;
  if (room && roomReady) { room.setScreen('room'); room.focus('overview'); }
  audio.loop('amb', { vol: 0.2 });
  if (!opts.resume) renderReadoutIdle();
  renderAll();
  const r = game.run;
  if (r.phase === 'phone') openPhoneModal();
  else if (r.phase === 'ending') openEndingModal();
  else if (r.phase === 'gameover') openGameOverModal();
}

function homeNewGame() {
  audio.play('mech', { vol: 0.5 });
  newRun();
  enterRoom();
}

function homeContinue() {
  if (!hasSave) return;
  audio.play('mech', { vol: 0.5 });
  const r = game.run;
  if (r.phase === 'playing') { r.phase = 'roundChoice'; r.spinsLeft = 0; }
  enterRoom({ resume: true });
}

// ── 3D SHOWCASE (도감) ───────────────────────────────────────────────────────
function buildGalleryList() {
  const list = $('#dpGalList');
  if (!list || !room) return;
  list.innerHTML = room.gallery.map((g) => `<button type="button" class="dp-gal-chip ${g.id === gallerySel ? 'on' : ''}" data-gal="${g.id}">${esc(g.ko)}</button>`).join('');
}
function setGalleryItem(id) {
  if (!room) return;
  const g = room.gallery.find((x) => x.id === id) || room.gallery[0];
  gallerySel = g.id;
  room.setGallery(g.id);
  $$('#dpGalList .dp-gal-chip').forEach((b) => b.classList.toggle('on', b.dataset.gal === g.id));
  const nameEl = $('#dpGalName'); if (nameEl) nameEl.textContent = g.ko;
  const info = $('#dpGalInfo');
  if (info) {
    info.innerHTML = `<b>${esc(g.ko)}</b><small class="en">${esc(g.en)} · ${esc(g.role)}</small>
      <p>${esc(g.note)}</p>
      <small>3D 모델 · ${esc(g.by)} — Sketchfab · CC BY 4.0 (WebP 경량화)</small>
      <a href="${CREDIT_URL[g.id] || ''}" target="_blank" rel="noopener">${esc(CREDIT_URL[g.id] || '')}</a>`;
  }
}
function showGallery() {
  screenState = 'gallery';
  audio.play('ding1', { vol: 0.45 });
  const home = $('#dpHome'); if (home) home.hidden = true;
  const g = $('#dpGame'); if (g) g.hidden = true;
  const gal = $('#dpGallery'); if (gal) gal.hidden = false;
  if (room && roomReady) { room.setScreen('gallery'); }
  buildGalleryList();
  setGalleryItem(gallerySel);
}

// ── 3D picking ───────────────────────────────────────────────────────────────
function handlePick(id) {
  if (!id || screenState !== 'room' || modalKind) return;
  const r = game.run;
  if (id === 'slot') {
    focusHint('slot');
    if (r.phase === 'playing' && !busy) { doSpin(); return; }
    if (room && roomReady) room.focus('slot');
    audio.play('tick', { vol: 0.3 });
    return;
  }
  if (id === 'atm') { audio.play('ding1', { vol: 0.4 }); openSide('atm'); if (room && roomReady) room.focus('atm'); focusHint('atm'); return; }
  if (id === 'phone') {
    audio.play('ding1', { vol: 0.4 }); focusHint('phone');
    if (room && roomReady) room.focus('phone');
    if (r.phase === 'phone') { /* modal is already open */ } else toast('전화가 울리지 않는다 — 데드라인을 클리어하면 비밀 전화가 걸려온다');
    return;
  }
  if (id === 'drawer') { audio.play('ding1', { vol: 0.4 }); openSide('charms'); focusHint('drawer'); return; }
  if (id === 'hatch') { audio.play('tick', { vol: 0.35 }); if (room && roomReady) room.focus('hatch'); focusHint('hatch'); return; }
  if (id === 'door') { audio.play('tick', { vol: 0.35 }); if (room && roomReady) room.focus('door'); focusHint('door'); return; }
}

// ── render orchestration ─────────────────────────────────────────────────────
function randGrid() {
  const pool = SYMBOL_IDS;
  return Array.from({ length: 15 }, () => pool[Math.floor(Math.random() * pool.length)]);
}

function renderAll() {
  if (!game.run) return;
  renderHud();
  renderCharmButtons();
  renderSide();
  renderControls();
}

// ── events ───────────────────────────────────────────────────────────────────
function bindEvents() {
  const app = $('#dpApp');
  app.addEventListener('click', (e) => {
    const t = e.target;
    const closeBtn = t.closest('[data-close]');
    if (closeBtn) { closeModal(); return; }
    const credBtn = t.closest('[data-credits]');
    if (credBtn) { audio.play('ding1', { vol: 0.4 }); showCreditsModal(); return; }
    const endingBtn = t.closest('[data-ending]');
    if (endingBtn) { endingAction(endingBtn.getAttribute('data-ending')); return; }
    const callBtn = t.closest('[data-call]');
    if (callBtn) { chooseCall(callBtn.getAttribute('data-call')); return; }
    if (t.closest('[data-decline]')) { declineCall(); return; }
    if (t.id === 'dpModalBack') { if (['records', 'help', 'credits'].includes(modalKind)) closeModal(); return; }

    // home
    if (t.closest('#dpHomeNew')) { homeNewGame(); return; }
    if (t.closest('#dpHomeContinue')) { homeContinue(); return; }
    if (t.closest('#dpHomeGallery')) { showGallery(); return; }
    if (t.closest('#dpHomeRecords')) { audio.play('ding1', { vol: 0.4 }); showRecordsModal(); return; }
    if (t.closest('#dpHomeHelp')) { showHelpModal(); return; }
    if (t.closest('#dpHomeCredits')) { audio.play('ding1', { vol: 0.4 }); showCreditsModal(); return; }

    // top bar
    if (t.closest('#dpToHome')) { audio.play('tick', { vol: 0.4 }); goHome(); return; }
    if (t.closest('#dpMute')) { audio.setMuted(!audio.muted); updateMuteBtn(); if (!audio.muted && screenState === 'room') audio.loop('amb', { vol: 0.2 }); return; }
    if (t.closest('#dpRecords')) { audio.play('ding1', { vol: 0.4 }); showRecordsModal(); return; }
    if (t.closest('#dpHelp')) { showHelpModal(); return; }

    // camera bar
    const camBtn = t.closest('.dp-cam');
    if (camBtn) {
      const cam = camBtn.dataset.cam;
      audio.play('tick', { vol: 0.42 });
      if (cam === 'atm') { openSide('atm'); return; }
      if (cam === 'drawer') { openSide('charms'); return; }
      if (sidebarOpen) closeSide();
      if (cam === 'phone') { if (room && roomReady) room.focus('phone'); focusHint('phone'); if (game.run.phase === 'phone' && !modalKind) openPhoneModal(); return; }
      if (room && roomReady) room.focus(cam);
      focusHint(cam);
      renderControls();
      return;
    }
    if (t.closest('#dpSideToggle')) { audio.play('tick', { vol: 0.4 }); openSide(activeTab); return; }
    if (t.closest('#dpSideX')) { audio.play('tick', { vol: 0.35 }); closeSide(); return; }

    // tabs
    const tab = t.closest('.dp-tab');
    if (tab) { audio.play('tick', { vol: 0.35 }); setTab(tab.dataset.tab); return; }

    // round choice
    const modeBtn = t.closest('[data-mode]');
    if (modeBtn && !modeBtn.disabled) { audio.play('tick', { vol: 0.45 }); startRound(modeBtn.getAttribute('data-mode')); return; }

    // spin
    if (t.closest('#dpSpinBtn')) { doSpin(); return; }
    if (t.closest('#dpFreeSpinBtn')) { useFreeSpin(); return; }
    if (t.closest('#dpEndRoundBtn')) { endRoundNow(); return; }

    // ATM
    const atmBtn = t.closest('[data-atm]');
    if (atmBtn && !atmBtn.disabled) { atmAction(atmBtn.getAttribute('data-atm')); return; }

    // shop
    const buyBtn = t.closest('[data-buy]');
    if (buyBtn && !buyBtn.disabled) { buyOffer(Number(buyBtn.getAttribute('data-buy'))); return; }
    if (t.closest('[data-reroll]')) { rerollShop(); return; }

    // charms
    const useBtn = t.closest('[data-use]');
    if (useBtn && !useBtn.disabled) { useCharm(Number(useBtn.getAttribute('data-use'))); return; }
    const sellBtn = t.closest('[data-sell]');
    if (sellBtn && !sellBtn.disabled) { sellCharm(Number(sellBtn.getAttribute('data-sell'))); return; }

    // gallery
    if (t.closest('#dpGalBack')) { audio.play('tick', { vol: 0.4 }); goHome(); return; }
    const galBtn = t.closest('[data-gal]');
    if (galBtn) { audio.play('tick', { vol: 0.4 }); setGalleryItem(galBtn.dataset.gal); return; }
  });

  // 3D room canvas picking
  const cv = $('#dpRoom');
  let downX = 0, downY = 0, downT = 0;
  cv.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; downT = performance.now(); });
  cv.addEventListener('pointerup', (e) => {
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (dist > 12 || performance.now() - downT > 600) return;
    if (!room || !roomReady) return;
    const id = room.pickAt(e.clientX, e.clientY);
    if (id) handlePick(id);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!room || !roomReady || screenState !== 'room') return;
    try {
      const id = room.pickAt(e.clientX, e.clientY);
      cv.style.cursor = id ? 'pointer' : 'default';
      if (!modalKind) hoverHint(id);
    } catch (_) {}
  });
  cv.addEventListener('pointerleave', () => { try { hoverHint(null); } catch (_) {} });

  document.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      if (document.activeElement && ['INPUT', 'TEXTAREA', 'BUTTON', 'A'].includes(document.activeElement.tagName)) return;
      if (screenState === 'room' && game.run && game.run.phase === 'playing' && !busy) { e.preventDefault(); doSpin(); }
    }
    if (e.key === 'Escape') {
      if (['records', 'help', 'credits'].includes(modalKind)) closeModal();
      else if (sidebarOpen) closeSide();
    }
  });
}

function updateMuteBtn() {
  const b = $('#dpMute');
  if (b) { b.textContent = audio.muted ? '🔇' : '🔊'; b.setAttribute('aria-pressed', audio.muted ? 'true' : 'false'); }
}

// ── boot ─────────────────────────────────────────────────────────────────────
function init() {
  buildHud();
  const canvas = $('#dpReels');
  const fx = $('#dpFx');
  reels = new Reels({
    canvas, fxCanvas: fx,
    onColumnStop: (c) => { audio.play(`stop${(c % 3) + 1}`, { vol: 0.5 }); },
  });
  bindEvents();
  updateMuteBtn();
  bootState();
  renderReadoutIdle();
  reels.setGrid(randGrid());
  refreshHomeButtons();

  // 3D room — single WebGL context, priority-loads the 19 exclusive GLBs
  createRoom($('#dpRoom'), {
    onProgress: (id, n, total) => { const st = $('#dpHomeStatus'); if (st) st.textContent = `3D CELL LOADING… ${n}/${total}`; },
    onLoaded: (ids) => {
      roomReady = true;
      try { if (reels) room.attachReelsCanvas($('#dpReels')); } catch (_) {}
      if (screenState === 'home') { try { room.setScreen('home'); } catch (_) {} }
      refreshHomeButtons();
      buildGalleryList(); setGalleryItem(gallerySel);
      if (screenState === 'gallery') { try { room.setScreen('gallery'); room.setGallery(gallerySel); } catch (_) {} }
      renderAll();
    },
  }).then((ctl) => {
    room = ctl;
    roomReady = true;
    try { if (reels) room.attachReelsCanvas($('#dpReels')); } catch (_) {}
    room.setScreen(screenState === 'room' ? 'room' : screenState === 'gallery' ? 'gallery' : 'home');
    refreshHomeButtons();
    buildGalleryList(); setGalleryItem(gallerySel);
    renderAll();
  }).catch((e) => {
    try { console.warn('[dp-room init]', e && e.message); } catch (_) {}
    const st = $('#dpHomeStatus'); if (st) st.textContent = '3D CELL UNAVAILABLE — 2D FALLBACK';
  });

  // QA / debug hooks
  window.__DP__ = {
    version: DP_VERSION, label: DP_LABEL, game, data: DATA, engine: ENG, reels,
    room: () => room,
    state: () => game.run,
    records: () => game.records,
    screen: () => screenState,
    save, renderAll, setTab, closeModal, doSpin, startRound, finishRound, handleDeadlineClear,
    setSpeed: (x) => { speed = Math.max(0.02, Number(x) || 1); return speed; },
    forceNext: (o) => { game.force = o; },
    animState: () => animState,
    isBusy: () => busy,
    modalKind: () => modalKind,
    grantTickets: (n) => { game.run.tickets += Number(n) || 0; renderAll(); save(); },
    grantCoins: (n) => { game.run.coins += Number(n) || 0; game.trackAssets(); renderAll(); save(); },
    setDeadline: (idx) => {
      const i = Math.max(1, Math.floor(Number(idx) || 1));
      game.run.deadlineIdx = i; game.run.deadlineReached = Math.max(game.run.deadlineReached || 1, i);
      game.run.debt = deadlineDebt(i); game.run.round = 1; game.run.roundsTotal = 3; game.run.phase = 'roundChoice';
      game.run.spinsLeft = 0; game.run.restockPaidCount = 0; game.refreshShop(true); renderAll(); save();
    },
    giveCharm: (id) => {
      if (!CHARM[id]) return false;
      if (CHARM[id].type === 'instant') { game.applyInstantCharm(id, () => {}); }
      else { game.run.charms.push({ id, charge: CHARM[id].type === 'button' ? 1 : 0 }); game.applyCharmOnAcquire(id); }
      game.records.charmsSeen[id] = true;
      renderAll(); save(); return true;
    },
    setTickets: (n) => { game.run.tickets = Math.max(0, Number(n) || 0); renderAll(); save(); },
    goHome, enterRoom, showGallery, setGalleryItem, openSide, closeSide, handlePick, subtitle, hoverHint, focusHint,
    subtitleText: () => { const el = $('#dpSubtitle'); return el ? el.textContent : ''; },
    openPhoneModal, openGameOverModal, openEndingModal, showRecordsModal, showCreditsModal, showHelpModal,
    roomReady: () => roomReady,
    coinsActive: () => !!(room && room.coinsActive && room.coinsActive()),
    burstCoins: (n = 80) => { if (room) room.burstCoins(n, 1); },
  };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
