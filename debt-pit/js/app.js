// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.4 — 1인칭 3D 독방 · UI orchestration (공식 위키 1:1 완전체)
//   v2.5.2: 유물 208종(일반 192 · 성역 11 · 시체 5) · 서랍 4칸 · 기억 카드 20 + 메모리 팩 + 하드 모드
//         · 엔딩 배드/굿 분기 + ENDLESS · 심볼 수정자 6종 획득 경로 · 전화 종류는 집는 순간 결정
// ─────────────────────────────────────────────────────────────────────────────
import * as DATA from './data.js?v=3.0.1';
import * as ENG from './engine.js?v=3.0.1';
import { audio, bgm } from './audio.js?v=3.0.1';
import { Reels } from './reels.js?v=3.0.1';
import { createRoom, GALLERY } from './room3d.js?v=3.0.1';
import { charmIcon, charmIconTag } from './icons.js?v=3.0.1';
import { MegaFX } from './fx.js?v=3.0.1';
import { initPresence, setPresenceInfo, subscribePresence, countOnline, getOnline, logEvent, listAdminLogs, clearAdminLogs, presenceState } from './presence.js?v=3.0.1';

const {
  LS, DP_VERSION, DP_LABEL, SYMB, SYMBOLS, SYMBOL_IDS, CHARM, CHARMS, CHARM_IDS, RARITY, PATTERN, PATTERNS, PATTERN_IDS, BASE_PATTERN_IDS,
  CALL_BY_ID, CALL_META, DEADLINES, spinCostFor, deadlineDebt, BASE_INTEREST, TRAITS, TRAIT_IDS, MODIFIERS, COUNTDOWN_MS, KEY_DROPS, fmtBig,
  MEMORY_CARDS, MEMORY_CARD, GENERAL_CHARMS, SACRED_CHARM_IDS, CORPSE_IDS, CORPSE_CHARMS, S2_IDS, isButtonCharm, MAX_SLOTS, BASE_SLOTS, SPINS_MOST, SPINS_FEWER, ORIGINAL_SACRED_IDS,
} = DATA;
const { Game, fmtNum, findPatterns, defaultRecords, remainingRounds } = ENG;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(1, ms)));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// v2.6.0 기호·색 통일 — 티켓 ♣ = 초록(#7ee89a) · 코인 Φ = 노랑(#ffd15c). HTML 안의 티켓 금액은 tk()로 감싼다.
const tk = (n) => `<i class="dp-tk">${n}♣</i>`;

// Sketchfab 출처 (CC BY 4.0)
const CREDIT_URL = {
  room: 'https://sketchfab.com/3d-models/the-room-b7e2af229435406782cd0103a22e53ce',
  arcade: 'https://sketchfab.com/3d-models/clover-pit-arcade-62c65f58f52d45b383e492d6973c73fc',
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
  kiosk: '',
  cabinet: '',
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
let speed = 1;                        // effective time scale (smaller = faster)
let qaSpeed = 1;
let userSpeed = (() => { try { const v = Number(localStorage.getItem(LS.speed)); return [1, 1.5, 2, 4].includes(v) ? v : 1; } catch (_) { return 1; } })();
function recomputeSpeed() { speed = Math.max(0.02, qaSpeed / userSpeed); try { if (fx) fx.setSpeed(userSpeed); } catch (_) {} }
function updateSpeedBtn() { const b = $('#dpSpeed'); if (b) b.textContent = `${userSpeed}×`; }
function cycleSpeed() { const arr = [1, 1.5, 2, 4]; userSpeed = arr[(arr.indexOf(userSpeed) + 1) % arr.length]; try { localStorage.setItem(LS.speed, String(userSpeed)); } catch (_) {} recomputeSpeed(); updateSpeedBtn(); audio.play('tick', { vol: 0.4 }); toast(`전환 속도 ${userSpeed}×`); }
let activeTab = 'charms';
let sidebarOpen = false;
let modalKind = null;
let toastSeq = 0;
let triggerSeq = 0;
let tickTimer = null;
let gallerySel = 'arcade';
let elapsed = 0;
// v2.1 state
let introActive = false;              // 새 게임 첫 인트로 전화 (#40125)
let introLockTimer = 0;               // v2.3.2 (#41352): 인트로 전화기 시점 고정 타이머
let suppressAutoSave = false;         // v2.3.2 (#41428): '끝내기' 직후 자동저장 금지 가드
let slotUi = { mode: 'reels', win: null, led: '+0', ledTone: 'gold', hover: 0 };
let roundSummary = null;   // v2.4.2 (#42020): 라운드 정산 요약(CRT + 오버레이 카드) — { open, data, onNext }
let roundCostSum = 0;      // v2.4.2 (#42001): 이번 라운드 스핀 비용 합계(Φ) — 마지막 스핀 후 자동 정산 요약에 표시
let slotHitEl = null, slotHitL = null, slotHitR = null;
let camSyncTimer = null;
let retroOn = true;
try { retroOn = localStorage.getItem('debtPit_v1_retro') !== '0'; } catch (_) {}
let flashCut = false;                  // v2.4.1 (1.3 접근성): 화면 번쩍임 감소
let introGuidePage = 0;              // v2.4.1 (#41767): 인트로 세세한 설명 페이지
try { flashCut = localStorage.getItem('debtPit_v1_flashcut') === '1'; } catch (_) {}
function fl(v) { return flashCut ? v * 0.12 : v; }     // 전체화면 플래시(방 플래시·카메라 ±노출·화면 흔들림) 완화용 스케일
let lastCamOn = '';
let lastOverlayFocus = null;   // v2.4.2: 120ms 하트비트에서 시점 변경 감지 → 잔류 오버레이 즉시 정리
// ── v2.5.0 (#42325): 정면 줌인 고정 UI — ← 뒤로 버튼 · 회전/드래그/스크롤 잠금 · Esc/뒤로가기 → overview ──
let focusHistPushed = false;
function syncFocusUi(fz) {
  const inRoom = screenState === 'room' && !!room && roomReady;
  const f = fz || (inRoom ? room.state().focus : 'overview');
  const on = !!(inRoom && f && f !== 'overview' && f !== 'home');
  try { document.documentElement.classList.toggle('dp-focuslock', on); } catch (_) {}
  const bh = document.querySelector('#dpToHome'), bb = document.querySelector('#dpBackOv');
  if (bh) bh.hidden = on; if (bb) bb.hidden = !on;
  if (on && !focusHistPushed) { focusHistPushed = true; try { history.pushState({ dpFocus: f }, ''); } catch (_) {} }
  if (!on) focusHistPushed = false;
  try { renderControls(); } catch (_) {}
}
function exitFocusBack() {
  if (!room || !roomReady || screenState !== 'room') return;
  if (modalKind) { try { closeModal(); } catch (_) {} return; }
  if (sidebarOpen) { try { closeSide(); } catch (_) {} }
  if (typeof tourSkip === 'function' && tourActive) { try { tourSkip(); } catch (_) {} }
  try { cancelIntroLock(); } catch (_) {}
  focusHistPushed = false;
  try { room.focus('overview'); room.resetLook && room.resetLook(); } catch (_) {}
  audio.play('tick', { vol: 0.35 });
  syncFocusUi('overview'); try { renderAll(); } catch (_) {}
}
window.addEventListener('popstate', () => {
  if (screenState === 'room' && room && roomReady && !modalKind && !introActive && room.state().focus !== 'overview') {
    focusHistPushed = false;
    try { room.focus('overview'); room.resetLook && room.resetLook(); } catch (_) {}
    syncFocusUi('overview'); try { renderAll(); } catch (_) {}
  }
});
// 정면 줌인 중 사파리 스크롤 바운스/touchmove 차단 (패널·모달 스크롤은 허용)
window.addEventListener('touchmove', (e) => {
  try {
    if (screenState !== 'room' || !room || !roomReady || !room.focusLocked || !room.focusLocked()) return;
    const t = e.target;
    if (t && t.closest && t.closest('.dp-side, .modal, .modal-back, .dpa-panel, .dp-cam, .dp-controls, #dpReadout, .dp-side-toggle')) return;
    if (e.cancelable) e.preventDefault();
  } catch (_) {}
}, { passive: false });
let shopSel = -1;
let fx = null;
try { fx = new MegaFX(); } catch (_) { fx = null; }

function validSavedRun() {
  const saved = loadJSON(LS.run, null);
  if (!saved || saved.v !== 1 || saved.alive === false || saved.phase === 'gameover') return false;
  // v2.1: 실제로 진행한 런만 '이어하기' 대상 (스핀 1회 이상 or 라운드/데드라인 진행 or 획득)
  return (saved.spinNum || 0) > 0 || (saved.round || 1) > 1 || (saved.deadlineIdx || 1) > 1 || (saved.totalEarned || 0) > 0 || (saved.atm || 0) > 0;
}

function bootState() {
  const saved = loadJSON(LS.run, null);
  if (validSavedRun()) {
    game.loadRun(saved);
    if (game.run.introDone === undefined) game.run.introDone = true;   // v2.0 저장 → 인트로는 이미 지난 것으로
    if (game.run.phase === 'playing') { game.run.phase = 'roundChoice'; game.run.spinsLeft = 0; }
    hasSave = true;
    save();
  } else {
    game.newRun();
    hasSave = false;
    // v2.3.2 (#41420): 유효한 저장이 없을 때(끝내기 직후 재접속 등) 가짜 런을 저장하지 않는다 — '이어하기' 비활성 유지
    try { localStorage.removeItem(LS.run); game.syncRecords(); localStorage.setItem(LS.records, JSON.stringify(game.records)); } catch (_) {}
  }
}

function save() {
  try {
    game.syncRecords();
    localStorage.setItem(LS.run, JSON.stringify(game.run));
    localStorage.setItem(LS.records, JSON.stringify(game.records));
  } catch (_) {}
}

// ══════════════════════════════════════════════════════════════════════════════
// v2.1 — 3D 슬롯 스크린 오버레이 (7/3 선택 · 당첨 플래시 · LED) · 실시간 디스플레이
// ══════════════════════════════════════════════════════════════════════════════
function roundChoiceVisible() {
  const r = game.run;
  return !!(screenState === 'room' && r && r.phase === 'roundChoice' && !busy && !modalKind && !sidebarOpen && !introActive && !(roundSummary && roundSummary.open));
}
function refreshSlotScreen() {
  try { if (reels && reels.draw) reels.draw(); } catch (_) {}
  try { if (room && roomReady) room.screenRefresh(); } catch (_) {}
}
function setSlotWin(text, tone = 'gold', dur = 1500) {
  slotUi.win = { text, tone, dur, until: performance.now() + dur };
  refreshSlotScreen();
}
function setSlotLed(text, tone = 'gold') {
  slotUi.led = text; slotUi.ledTone = tone;
  if (room && roomReady) { try { room.setLed(text, tone); } catch (_) {} }
}
function drawChoiceHalf(g, x, y, w, h, title, sub, tag, hot, col, costLine, badge) {
  // v2.4.2 (#42079): 제목은 숫자+' SPINS' 만 — 동적 폰트 축소 + maxWidth 로 어떤 자릿수에도 박스 밖으로 안 삐져나옴
  g.fillStyle = hot ? 'rgba(70,46,10,.92)' : 'rgba(18,14,9,.92)';
  g.fillRect(x, y, w, h);
  g.lineWidth = hot ? 4 : 2;
  g.strokeStyle = hot ? '#ffe066' : col;
  g.strokeRect(x + 2, y + 2, w - 4, h - 4);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const maxW = w - 22;
  let fs = Math.round(h * 0.27);
  g.font = `900 ${fs}px Oswald, monospace`;
  try { while (fs > 10 && g.measureText(title).width > maxW) { fs = Math.round(fs * 0.9); g.font = `900 ${fs}px Oswald, monospace`; } } catch (_) {}
  g.fillStyle = hot ? '#fff6c4' : '#ffd15c';
  g.fillText(title, x + w / 2, y + h * (badge ? 0.27 : 0.30), maxW);
  if (badge) {
    // 언더스핀 여부는 제목 아래 작은 배지로 분리 (겹침 0)
    const bf = Math.round(h * 0.07);
    g.font = `900 ${bf}px "Galmuri11", sans-serif`;
    g.fillStyle = hot ? '#ffd9b0' : '#ff9a66';
    g.fillText(badge, x + w / 2, y + h * 0.42, maxW);
  }
  g.fillStyle = '#f2e2b8'; g.font = `900 ${Math.round(h * 0.082)}px "Galmuri11", sans-serif`;
  g.fillText(sub, x + w / 2, y + h * 0.555, maxW);
  // v2.4.2 (#42001): 스핀당 비용 · 총 필요 코인 — 선택 전에 또렷하게
  if (costLine) { g.fillStyle = hot ? '#ffe066' : '#ffb21e'; g.font = `900 ${Math.round(h * 0.086)}px "Galmuri11", sans-serif`; g.fillText(costLine, x + w / 2, y + h * 0.71, maxW); }
  g.fillStyle = hot ? '#ff5c3a' : '#8a7d63'; g.font = `900 ${Math.round(h * 0.075)}px Oswald, sans-serif`;
  g.fillText(tag, x + w / 2, y + h * 0.875, maxW);
}
function drawSpinChoice(g, W, H, r) {
  const cost = spinCostFor(r.deadlineIdx);
  const canPay = r.coins >= cost;
  g.fillStyle = '#070605'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#ff8a1e'; g.lineWidth = 3; g.strokeRect(5, 5, W - 10, H - 10);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffb21e'; g.font = '900 15px Oswald, "Galmuri11", sans-serif';
  g.fillText(`ROUND ${Math.min(r.round, r.roundsTotal)} / ${r.roundsTotal} · SPINS?`, W / 2, 21);
  // v2.5.1 (P0-5): M03(1스핀·Most 전용)·M04(최대 21스핀) 선택 CRT를 엔진 실제 want/mode와 일치
  const isM03 = r.card === 'M03', isM04 = r.card === 'M04';
  if (isM03) {
    drawChoiceHalf(g, 12, 36, W - 24, H - 74, '1 SPIN', 'Most Spins 전용 · 완료 티켓 +1', 'MOST', true, '#ffd15c', `한 번에 ${fmtNum(cost)}Φ 선불 · 스핀당 ${fmtNum(cost)}Φ`, '');
    g.fillStyle = '#9a8a6c'; g.font = '900 12px "Galmuri11", sans-serif';
    g.fillText(`보유 ${fmtNum(r.coins)}Φ · 화면을 탭해 시작`, W / 2, H - 18, W - 30);
    return;
  }
  if (canPay) {
    const hov = slotUi.hover || 0;
    const wantMax = isM04 ? 21 : SPINS_MOST;
    const maxSpins = Math.min(wantMax, Math.floor(r.coins / cost));
    const n7 = Math.min(wantMax, maxSpins), n3 = Math.min(SPINS_FEWER, maxSpins);
    const under7 = n7 < wantMax, under3 = n3 < SPINS_FEWER;
    // v2.5.0 (#42389): 라운드 시작 순간 전액 선불 결제 (스핀당 차감 없음)
    const c7 = `한 번에 ${fmtNum(cost * n7)}Φ 선불 · 스핀당 ${fmtNum(cost)}Φ`;
    const c3 = `한 번에 ${fmtNum(cost * n3)}Φ 선불 · 스핀당 ${fmtNum(cost)}Φ`;
    const b7 = under7 ? `언더스핀 · 잔액 맞춤 (최대 ${maxSpins})` : '';
    const b3 = under3 ? `언더스핀 · 잔액 맞춤 (최대 ${maxSpins})` : '';
    drawChoiceHalf(g, 12, 36, W / 2 - 16, H - 74, `${n7} SPINS`, under7 ? '코인 부족 · 자동 언더스핀' : (isM04 ? '기본 · 완료 티켓 +3' : '기본 · 완료 티켓 +1'), under7 ? 'UNDER' : 'MAX', hov === 1, '#ffd15c', c7, b7);
    drawChoiceHalf(g, W / 2 + 4, 36, W / 2 - 16, H - 74, `${n3} SPINS`, under3 ? '코인 부족 · 자동 언더스핀' : '완료 티켓 +2', under3 ? 'UNDER' : 'FEWER', hov === 2, '#ffd15c', c3, b3);
    g.fillStyle = '#9a8a6c'; g.font = '900 12px "Galmuri11", sans-serif';
    g.fillText(`선택 순간 한 번에 선불 결제 · 보유 ${fmtNum(r.coins)}Φ → 최대 ${maxSpins}스핀 · 좌/우 절반 탭!`, W / 2, H - 18, W - 30);
  } else {
    g.fillStyle = 'rgba(60,10,10,.9)'; g.fillRect(16, 44, W - 32, H - 96);
    g.strokeStyle = '#ff5c3a'; g.lineWidth = 3; g.strokeRect(18, 46, W - 36, H - 100);
    g.fillStyle = '#ffd15c'; g.font = '900 30px Oswald, monospace'; g.fillText('1 SPIN', W / 2, H * 0.38, W - 50);
    g.fillStyle = '#f2e2b8'; g.font = '900 14px "Galmuri11", sans-serif';
    g.fillText('무료 1스핀 (0Φ 선불) · 완료 티켓 +1 · 최후의 한 번', W / 2, H * 0.58, W - 44);
    g.fillStyle = '#ff8a5a'; g.font = '900 12px "Galmuri11", sans-serif';
    g.fillText('언더스핀 · 잔액 맞춤 (무료 1스핀)', W / 2, H * 0.68, W - 44);
    g.fillStyle = '#ff8a1e'; g.font = '900 13px "Galmuri11", sans-serif'; g.fillText('화면을 탭해 시작', W / 2, H * 0.80, W - 44);
  }
}
function drawWinFlash(g, W, H, win) {
  const k = Math.max(0, Math.min(1, (win.until - performance.now()) / (win.dur || 1500)));
  const pop = 1 + Math.sin((1 - k) * Math.PI) * 0.16;
  const txt = String(win.text);
  const big = txt.length <= 6 ? 76 : txt.length <= 9 ? 54 : 40;
  g.save();
  g.translate(W / 2, H * 0.44); g.scale(pop, pop);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${big}px Oswald, monospace`;
  const edge = win.tone === 'red' ? '#ff2030' : win.tone === 'gold' ? '#ff2fd0' : '#ffb21e';
  g.lineWidth = 11; g.strokeStyle = edge; g.strokeText(txt, 0, 0);
  g.lineWidth = 4; g.strokeStyle = '#140a02'; g.strokeText(txt, 0, 0);
  g.fillStyle = win.tone === 'red' ? '#ffd7d7' : '#fff6a8'; g.fillText(txt, 0, 0);
  if (win.sub) {
    g.lineWidth = 5; g.strokeStyle = '#140a02'; g.font = '900 22px Oswald, monospace';
    g.strokeText(String(win.sub), 0, big * 0.62);
    g.fillStyle = '#ffe066'; g.fillText(String(win.sub), 0, big * 0.62);
  }
  g.restore();
}
function drawScreenLedStrip(g, W, H, r) {
  if (r.phase === 'gameover' || r.phase === 'ending') return;
  const show = r.phase === 'playing' || r.phase === 'phone' || (r.roundEarned || 0) > 0;
  if (!show) return;
  const bh = 26, y = H - bh - 2;
  g.fillStyle = 'rgba(4,3,2,.78)'; g.fillRect(2, y, W - 4, bh);
  g.fillStyle = 'rgba(255,150,30,.45)'; g.fillRect(2, y, W - 4, 2);
  g.textBaseline = 'middle'; g.font = '900 16px Oswald, monospace';
  g.textAlign = 'left'; g.fillStyle = '#ffb21e';
  g.fillText(`R${Math.min(r.round, r.roundsTotal)}  SPINS ${Math.max(0, r.spinsLeft)}`, 10, y + bh / 2 + 1);
  g.textAlign = 'right'; g.fillStyle = (r.roundEarned || 0) > 0 ? '#fff0a8' : '#a08a62';
  g.fillText(`ROUND +${fmtNum(r.roundEarned || 0)}`, W - 10, y + bh / 2 + 1);
}
function drawCrtFinish(g, W, H) {
  // 레트로 브라운관 마감: 스캔라인 + 번인 비네트 + 미세 노이즈 — v2.4.2 (#42090) 글자 가독성 우선으로 대폭 완화
  g.fillStyle = 'rgba(0,0,0,.045)';
  for (let yy = 0; yy < H; yy += 4) g.fillRect(0, yy, W, 1);
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.48, W / 2, H / 2, Math.max(W, H) * 0.74);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.82, 'rgba(0,0,0,.06)'); vg.addColorStop(1, 'rgba(4,2,0,.34)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  let s0 = 1234567;
  const rnd = () => { s0 = (s0 * 9301 + 49297) % 233280; return s0 / 233280; };
  for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,240,200' : '0,0,0'},${0.015 + rnd() * 0.025})`; g.fillRect(rnd() * W, rnd() * H, 1.2 + rnd() * 1.4, 1.2 + rnd() * 1.4); }
}
// v2.3.2 (#41480): 슬롯 CRT 상단 좌측 — 666 디스크 + 붉은 전화 거절 X 스트라이크 (0~3)
function draw666Disk(g, W, H, r) {
  if (!r || r.sacredMode || r.acceptedRed) return;
  const n = Math.max(0, Math.min(3, r.redRejected || 0));
  if (n <= 0) return;
  const cx = 30, cy = 34, rad = 17;
  g.save();
  g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2);
  g.fillStyle = 'rgba(10,2,2,.92)'; g.fill();
  g.lineWidth = 2.2; g.strokeStyle = '#ff2a3c'; g.stroke();
  g.fillStyle = '#ff5c6a'; g.font = '900 13px Oswald, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('666', cx, cy + 1);
  for (let i = 0; i < 3; i++) {
    const x = cx + 26 + i * 14, y = cy;
    g.lineWidth = 2.2; g.strokeStyle = i < n ? '#ff2a3c' : 'rgba(255,42,60,.25)';
    g.beginPath(); g.moveTo(x - 4.5, y - 4.5); g.lineTo(x + 4.5, y + 4.5); g.moveTo(x + 4.5, y - 4.5); g.lineTo(x - 4.5, y + 4.5); g.stroke();
  }
  g.restore();
}
function drawRoundSummaryCrt(g, W, H, d) {
  // v2.4.2 (#42020): 마지막 스핀 후 자동 전환되는 슬롯 CRT 정산 화면
  g.fillStyle = '#070605'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#ffb21e'; g.lineWidth = 3; g.strokeRect(5, 5, W - 10, H - 10);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffb21e'; g.font = '900 16px Oswald, "Galmuri11", sans-serif';
  g.fillText(d.last ? `DEADLINE ${d.deadline} · 마지막 라운드 종료` : `DEADLINE ${d.deadline} · ROUND ${d.round} / ${d.roundsTotal} 종료`, W / 2, 26);
  g.fillStyle = '#d9c9a5'; g.font = '900 13px "Galmuri11", sans-serif';
  g.fillText('이번 라운드 획득', W / 2, H * 0.175);
  g.fillStyle = '#fff0a8'; g.font = `900 ${Math.round(H * 0.20)}px Oswald, monospace`;
  g.fillText(`+${fmtNum(d.won)}Φ`, W / 2, H * 0.315);
  g.fillStyle = '#f2e2b8'; g.font = '900 16px "Galmuri11", sans-serif';
  g.fillText(`스핀 비용 −${fmtNum(d.cost)}Φ · 순이익 ${d.net >= 0 ? '+' : '−'}${fmtNum(Math.abs(d.net))}Φ`, W / 2, H * 0.50);
  g.fillStyle = '#c8b88e'; g.font = '900 15px "Galmuri11", sans-serif';
  { // v2.6.0: ♣만 초록(#59e07a)으로 분리 렌더
    const pre = `이자 +${fmtNum(d.interest)}Φ (${d.rate}%) · 티켓 +${d.ticket}`;
    const full = pre + '♣'; const fw = g.measureText(full).width, pw = g.measureText(pre).width;
    g.textAlign = 'left'; g.fillText(pre, W / 2 - fw / 2, H * 0.635);
    g.fillStyle = '#59e07a'; g.fillText('♣', W / 2 - fw / 2 + pw, H * 0.635);
    g.textAlign = 'center';
  }
  g.fillStyle = d.canPay ? '#8dffb5' : '#e8d7b0'; g.font = '900 15px "Galmuri11", sans-serif';
  g.fillText(`보유 ${fmtNum(d.coins)}Φ${d.atm > 0 ? ` · 예치 ${fmtNum(d.atm)}Φ` : ''} · 남은 빚 ${fmtNum(Math.max(0, d.debt - d.coins - d.atm))}Φ`, W / 2, H * 0.755);
  if (d.canPay) { g.fillStyle = '#8dffb5'; g.font = '900 17px "Galmuri11", sans-serif'; g.fillText('빚 납부 가능!', W / 2, H * 0.85); }
  g.fillStyle = '#ffb21e'; g.font = '900 13px "Galmuri11", sans-serif';
  g.fillText(d.last ? '▶ ATM 납부 · 결산' : '▶ 다음 라운드', W / 2, H - 20);
}
function drawSlotOverlay(g, W, H) {
  const r = game.run; if (!r) return;
  if (roundSummary && roundSummary.open) drawRoundSummaryCrt(g, W, H, roundSummary.data);
  else if (slotUi.mode === 'choice' && roundChoiceVisible()) drawSpinChoice(g, W, H, r);
  else if (slotUi.win && performance.now() < slotUi.win.until) drawWinFlash(g, W, H, slotUi.win);
  drawScreenLedStrip(g, W, H, r);
  draw666Disk(g, W, H, r);
  drawCrtFinish(g, W, H);
}
function updateSlotHitOverlay() {
  if (!slotHitEl) return;
  const hide = () => { if (slotHitEl.classList.contains('on')) slotHitEl.classList.remove('on'); };
  const show = roundChoiceVisible() && slotUi.mode === 'choice';
  if (!show) { hide(); return; }
  if (!room || !roomReady) return;
  // v2.2: 카메라가 슬롯을 보고 있을 때만(전체/슬롯 프리셋) 오버레이를 띄운다 — 상점·ATM 등을 볼 때 클릭을 가로채지 않게
  const fz = room.state().focus;
  if (fz !== 'slot') { hide(); return; }   // v2.5.0 (#42427): 7/3 SPINS 선택 오버레이는 슬롯 정면 줌인에서만
  let q = null; try { q = room.screenQuad(); } catch (_) {}
  if (!q || q.length < 4) { hide(); return; }
  const xs = q.map((p) => p.x), ys = q.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const vw = window.innerWidth, vh = window.innerHeight;
  if (!isFinite(x0 + x1 + y0 + y1) || x1 < 4 || y1 < 4 || x0 > vw - 4 || y0 > vh - 4 || (x1 - x0) > vw * 1.4 || (y1 - y0) > vh * 1.4) { hide(); return; }
  slotHitEl.style.left = Math.round(x0) + 'px'; slotHitEl.style.top = Math.round(y0) + 'px';
  slotHitEl.style.width = Math.round(x1 - x0) + 'px'; slotHitEl.style.height = Math.round(y1 - y0) + 'px';
  slotHitEl.classList.add('on');
  // v2.5.1 (P0-5): 선택 오버레이 라벨도 카드별 실제 스핀 수와 일치 (M03 = 1 SPIN 단일 · M04 = 21 SPINS)
  try {
    const rr2 = game.run;
    if (rr2 && slotHitL && slotHitR) {
      const lblL = rr2.card === 'M03' ? '1 SPIN' : rr2.card === 'M04' ? '21 SPINS' : '7 SPINS';
      const lblR = rr2.card === 'M04' ? '3 SPINS' : '3 SPINS';
      if (slotHitL.dataset.lbl !== lblL) { slotHitL.dataset.lbl = lblL; slotHitL.innerHTML = `<i>${lblL}</i>`; }
      if (slotHitR.dataset.lbl !== lblR) { slotHitR.dataset.lbl = lblR; slotHitR.innerHTML = `<i>${lblR}</i>`; }
      slotHitR.style.visibility = rr2.card === 'M03' ? 'hidden' : '';
      slotHitL.style.width = rr2.card === 'M03' ? '100%' : '';
    }
  } catch (_) {}
}
// ── v2.3.2(#41274): 좌/우 화살표 360° 스테이션 회전 (북=슬롯 → 전화 → 상점 → 서랍 → 철문 → ATM → 슬롯) ──
const STATION_ORDER = ['slot', 'phone', 'shop', 'drawer', 'door', 'atm'];
function lookDragGuard() { try { return !!(room && roomReady && room.lastDragEnd && performance.now() - room.lastDragEnd() < 350); } catch (_) { return false; } }
function rotateRoom(dir) {
  if (!room || !roomReady || screenState !== 'room' || modalKind) return null;   // 통화 중 회전/기기 전환도 잠금
  if (room.state().focus && room.state().focus !== 'overview') return null;   // v2.5.0 (#42325): 정면 줌인 중 ‹/› 회전 잠금 — ← 뒤로 / Esc 로만 해제
  cancelIntroLock();
  if (typeof tourSkip === 'function' && tourActive) { try { tourSkip(); } catch (_) {} }
  const cur = room.state().focus || 'overview';
  const cy = ((room.presetYawDeg(cur) % 360) + 360) % 360;
  let best = null;
  for (const st of STATION_ORDER) {
    const sy = room.presetYawDeg(st);
    let d = dir > 0 ? (sy - cy) : (cy - sy);
    d = ((d % 360) + 360) % 360;
    if (d < 1.5) d += 360;
    if (!best || d < best.d) best = { st, d };
  }
  if (!best) return null;
  if (sidebarOpen) closeSide();
  audio.play('tick', { vol: 0.42 });
  room.focus(best.st);
  focusHint(best.st);
  renderControls();
  try { syncCamBar(true); } catch (_) {}
  try { updateSlotHitOverlay(); } catch (_) {}
  return best.st;
}
function syncCamBar(force) {
  if (screenState !== 'room' || !room || !roomReady) { lastCamOn = ''; return; }
  const focus = room.state().focus;
  try { if (introActive) syncIntroButtons(); } catch (_) {}
  const on = ({ overview: 'overview', slot: 'slot', atm: 'atm', phone: 'phone', drawer: 'drawer', hatch: 'hatch', shop: 'shop', tickets: 'atm', curse: 'slot', ending: 'overview' })[focus] || '';
  if (!force && on === lastCamOn) return;
  lastCamOn = on;
  $$('#dpCamBar .dp-cam').forEach((b) => b.classList.toggle('on', b.dataset.cam === on));
  try { updateSlotHitOverlay(); } catch (_) {}
}
function updateRoomDisplays() {
  if (!room || !roomReady || !game.run || !game.run.symVal) return;
  const r = game.run;
  try {
    const w = game.weights();
    let tot = 0; for (const id of SYMBOL_IDS) tot += Math.max(0, w[id]);
    const symMultEff = game.symMultEff();
    const patMultEff = game.patMultEff();
    const symbols = SYMBOLS.map((sy) => ({ id: sy.id, name: sy.name, en: sy.en || sy.id, color: sy.color, unit: Math.max(0, Math.round(r.symVal[sy.id])), prob: tot > 0 ? (Math.max(0, w[sy.id]) / tot) * 100 : 0 }));
    // v2.5.0: 포스터 패턴 배율 = 엔진 실제 득점식과 동일 — (patVal × (1+roundPatBaseAdd) + roundPatAdd) × roundPatDouble × roundPatMul
    // (v2.4.2 시그니처에는 roundPatBaseAdd · roundPatMul 이 빠져 있어 갈비뼈/구부러진 왕관/기본값 보너스가 포스터에 즉시 반영되지 않았음)
    const patterns = PATTERNS.map((p) => ({ id: p.id, name: p.name, kr: p.kr, mult: +(((r.patVal[p.id] * (1 + (r.roundPatBaseAdd || 0)) + (r.roundPatAdd || 0)) * (r.roundPatDouble || 1) * (r.roundPatMul || 1))).toFixed(1), locked: !!p.sacredOnly && !r.sacredMode }));
    const cursePct = game.curseChance();
    // v2.5.1 (P2-6): 릴 위 666 확률 마퀴 (D3+ · 성역이면 999)
    try { if (reels && reels.setMarquee) reels.setMarquee(r.deadlineIdx >= 3 ? `${r.sacredMode ? '999' : '666'} ◆ ${(+Number(cursePct).toFixed(1))}%` : ''); } catch (_) {}
    room.updatePosters({ symbols, patterns, deadline: r.deadlineIdx, cursePct: +Number(cursePct).toFixed(1), symMult: +Number(symMultEff).toFixed(2), patMult: +Number(patMultEff).toFixed(2), s2: (r.s2Unlocked || []).slice() });
    const roundsLeft = Math.max(0, r.roundsTotal - r.round + 1);
    const rate = game.effInterestRate();
    const est = game.interestEstimate();
    const nextIdx = r.deadlineIdx + 1;
    const bonusCoin = 3 * spinCostFor(nextIdx);
    const bonusTicket = remainingRounds(r) * (r.card === 'M03' ? 2 : 4);   // v2.5.1 (P0-1): 남은 라운드 ×4 (M03 ×2)
    room.updateAtm({ roundsLeft, debt: fmtNum(r.debt), atm: fmtNum(r.atm), rate: rate.toFixed(1), est: '+' + fmtNum(est), deadline: r.deadlineIdx, bonusCoin: fmtNum(bonusCoin), bonusTicket, tickets: r.tickets });
    // v2.5.1: Key Box 동적 표시 · 666 디스크 3D · 토이폰 표시
    try { room.updateKeyBox(keyBoxState(r)); } catch (_) {}
    try { room.update666Disk({ n: Math.min(3, r.redRejected || 0), sacred: !!r.sacredMode, red: !!r.acceptedRed }); } catch (_) {}
    try { room.setToyPhoneVisible((r.callHistory || []).length > 0); } catch (_) {}
    // v2.2 — 유물 상점 4칸 진열장 · 유물 보관 LED · 벽 시계
    try { room.updateShop({ offers: r.shopOffers || [], tickets: r.tickets, rerollCost: game.restockCost(), freeRestocks: r.freeRestocks || 0 }); } catch (_) {}
    try { room.setCharmLed(r.charms.length, r.slots); } catch (_) {}
    try {
      const used = Math.max(0, r.roundSpinIndex || 0);
      let tot = used + Math.max(0, r.spinsLeft || 0);
      if (!tot) tot = 7;
      room.updateSpinLed(used, tot);
    } catch (_) {}
    try {
      const totSpins = Math.max(1, (r.roundSpinIndex || 0) + (r.spinsLeft || 0));
      const spinFrac = r.phase === 'playing' ? Math.max(0, Math.min(1, (r.spinsLeft || 0) / totSpins)) : 0;
      const roundFrac = Math.max(0, Math.min(1, (r.roundsTotal - r.round + 1) / Math.max(1, r.roundsTotal)));
      room.updateClock(spinFrac, roundFrac);
    } catch (_) {}
  } catch (_) {}
}

// ── v2.1 인트로 전화 튜토리얼 (#40125) · v2.3.2 (#41352) 카메라 고정 / 비전화 뷰 코너 배지 ──
function cancelIntroLock() { if (introLockTimer) { clearTimeout(introLockTimer); introLockTimer = 0; } }
function syncIntroButtons() {
  const root = $('#dpIntroBtns'); if (!root) return;
  const ia = $('#dpIntroAnswer');
  const f = (room && roomReady && room.state) ? room.state().focus : 'phone';
  const compact = !!introActive && f !== 'phone';
  root.classList.toggle('compact', compact);
  if (compact) {
    // v2.6.0: .dp-hud 는 inset:0 전체 오버레이 → 실제 HUD 카드(.dp-hud-tl)의 아래끝을 기준으로 (전체 높이를 재면 버튼이 화면 밖으로 밀려남)
    const card = document.querySelector('.dp-hud-tl') || document.querySelector('.dp-hud'); const hb = card ? Math.round(card.getBoundingClientRect().bottom) : 0;
    if (hb > 0 && root.dataset.top !== String(hb + 8)) { root.dataset.top = String(hb + 8); root.style.top = (hb + 8) + 'px'; }   // HUD 바로 아래 배지
  } else if (root.dataset.top) { delete root.dataset.top; root.style.top = ''; }
  if (ia) { const t = compact ? '☎ 전화 울림 · 받기' : '☎ 전화 받기'; if (ia.textContent !== t) ia.textContent = t; }
}
function ensureIntroFocus(tries = 0) {
  if (!introActive || screenState !== 'room') return;
  if (room && roomReady) {
    try {
      if (room.state().focus !== 'phone') room.focus('phone');    // 뒤따르는 focus('overview') 경쟁 조건 제거
      room.setPhone('normal');
    } catch (_) {}
    syncIntroButtons();
    return;
  }
  if (tries < 30) introLockTimer = setTimeout(() => ensureIntroFocus(tries + 1), 180);   // 방 로딩 완료 대기
}
function lockIntroCamera() {
  cancelIntroLock();
  ensureIntroFocus();
  // 직후 몇 프레임 동안 들어오는 경쟁 focus 호출 방어 (사용자가 시점을 돌리면 cancelIntroLock 으로 해제)
  let n = 0;
  const again = () => {
    introLockTimer = 0;
    if (!introActive || screenState !== 'room') return;
    ensureIntroFocus();
    if (++n < 3) introLockTimer = setTimeout(again, 110);
  };
  introLockTimer = setTimeout(again, 110);
}
function startIntro() {
  introActive = true;
  introGuidePage = 0;
  document.body.classList.add('dp-intro-on');
  lockIntroCamera();
  audio.loop('phoneRing', { vol: 0.44 });
  subtitle('전화가 울린다... 받아 보라', { tone: 'gold', hold: 0 });
  const ia = $('#dpIntroAnswer'); if (ia) ia.hidden = false;
  syncIntroButtons();
  slotUi.mode = 'reels';
  renderControls(); updateSlotHitOverlay(); refreshSlotScreen();
}
function stopIntroRing() {
  cancelIntroLock();
  audio.stopLoop('phoneRing'); audio.stopLoop('phoneRed');
  if (room && roomReady) { try { room.setPhone(null); } catch (_) {} }
  document.body.classList.remove('dp-intro-on');
  const ia = $('#dpIntroAnswer'); if (ia) ia.hidden = true;
  const root = $('#dpIntroBtns'); if (root) root.classList.remove('compact');
}
// v2.4.1 (#41767): 인트로 전화 — '건너뛰기' 완전 제거. 반드시 [간략한 설명] 또는 [세세한 설명] 중 하나를 고른다
function answerIntro() {
  if (!introActive || modalKind) return;
  stopIntroRing();
  if (room && roomReady) { try { room.focus('phone'); } catch (_) {} }
  audio.play('phoneBeep', { vol: 0.5 });
  const r = game.run;
  const debt = fmtNum(r.debt), rounds = r.roundsTotal;
  introGuidePage = 0;
  openModal('intro', `
    <div class="dp-intro dp-intro-choice">
      <div class="dp-intro-bubble">
        <small class="en dp-intro-who">☎ 수화기 너머 — 감시자</small>
        <p>“빚 <b>${debt} 코인</b>을 <b>${rounds}라운드</b> 안에 모아라. 실패하면 발밑 <b>해치</b>가 열린다.”</p>
        <p>“어떻게 굴러가는 구덩이인지 — 간략하게 들을 테냐, 속속들이 알려 줄까?”</p>
      </div>
      <div class="dp-modal-actions dp-intro-actions">
        <button type="button" class="dp-btn dp-btn-gold dp-intro-opt" data-intro="brief"><b>간략한 설명</b><small>핵심만 빠르게 · 바로 시작</small></button>
        <button type="button" class="dp-btn dp-btn-red dp-intro-opt" data-intro="detail"><b>세세한 설명</b><small>처음이면 이쪽 · 단계별 안내</small></button>
      </div>
    </div>`, 'dp-modal-intro');
  renderControls();
}
function openIntroBrief() {
  introGuidePage = 0;
  openModal('intro', `
    <div class="dp-intro dp-intro-brief">
      <div class="dp-guide-head"><small class="dp-mk en">BRIEF · 간략한 설명</small><h3>빚을 갚고 철문을 열어라</h3></div>
      <ul class="dp-intro-list">
        <li><b>스핀 · 패턴</b> — 라운드마다 <b>7스핀</b> 또는 <b>3스핀</b>을 골라 레버를 당긴다. 같은 심볼이 <b>패턴</b>(가로·세로·대각·V·산·EYE·잭팟)으로 이어지면 코인 획득.</li>
        <li><b>기한 내 ATM 상환</b> — 데드라인 3라운드 안에 목표 코인을 모아 <b>ATM</b>(우측 벽)에서 빚을 납부한다. <b>예치금은 매 라운드 이자 7%</b>(현금) — 다시 입금해야 복리.</li>
        <li><b>유물 상점 · 티켓</b> — 라운드 종료 티켓으로 <b>유리 진열장</b> 유물을 사고, 코인으로 리롤한다. <b>버튼 유물</b>은 충전되면 <b>[발동]</b>.</li>
        <li><b>666 주의</b> — D3부터 붉은 6이 끼어들면 수익·코인을 몰수당한다. 서랍 · 전화 계약 · 성역으로 대비하라.</li>
      </ul>
      <div class="dp-modal-actions">
        <button type="button" class="dp-btn dp-btn-ghost" data-intro="detail">세세한 설명 보기</button>
        <button type="button" class="dp-btn dp-btn-gold" data-intro="start">알겠다 · 바로 시작</button>
      </div>
    </div>`, 'dp-modal-intro');
}
const INTRO_GUIDE = [
  { t: '① 목표와 기한 (DEADLINE)', html: `
    <p>당신은 콘크리트 독방에 갇혔다. <b>빚을 전부 갚으면 철문이 열리고 탈출</b>한다.</p>
    <ul class="dp-gi-list">
      <li>화면 왼쪽 위 <b>기한 #1</b> 아래 <b>목표 <i class="dp-phi">Φ</i>75</b> — 이번 기한까지 갚아야 할 빚이다.</li>
      <li><b>보유 <i class="dp-phi">Φ</i></b>(손에 든 돈) + <b>ATM <i class="dp-phi">Φ</i></b>(맡긴 돈) 합계가 목표 이상이면 <b>납부 가능!</b> 로 바뀐다.</li>
      <li>기한은 3라운드로 이루어져 있다. 3라운드가 끝날 때까지 빚을 못 갚으면 <b>해치</b>가 열린다.</li>
    </ul>
    <p class="dp-gi-ex">예) 기한 #1 목표 75Φ · 보유 13Φ + ATM 30Φ = 모은 금액 43Φ → <b>남은 32Φ</b></p>` },
  { t: '② 돈 Φ 와 티켓 ♣ 의 차이', html: `
    <p>두 화폐를 구분하자. 헷갈리면 화면의 <b>색</b>을 보면 된다.</p>
    <ul class="dp-gi-list">
      <li><b><i class="dp-phi">Φ</i> 코인(노란색)</b> — 빚 납부 · 스핀(레버) 비용 · 상점 리롤에 쓴다. 슬롯 당첨으로 번다.</li>
      <li><b>♣ 티켓(초록색)</b> — 상점에서 <b>유물</b>을 살 때만 쓴다. 라운드를 끝내면 받는다(7 SPINS 완료 <b>♣+1</b> · 3 SPINS 완료 <b>♣+2</b>).</li>
      <li>오른쪽 위 <b>♣ 2</b> = 지금 가진 티켓, <b>유물 0/7</b> = 장착 칸(기본 7칸, 최대 33칸).</li>
    </ul>
    <p class="dp-gi-ex">예) 상점 유물 가격이 <b>2♣</b>면 티켓 2장을 내고 산다. 코인 Φ로는 못 산다.</p>` },
  { t: '③ 7 SPINS · 3 SPINS — 선불 레버 비용', html: `
    <p>라운드를 시작할 때 슬롯 화면에서 <b>7 SPINS</b>(왼쪽) 또는 <b>3 SPINS</b>(오른쪽)를 고른다.</p>
    <ul class="dp-gi-list">
      <li>고르는 <b>순간</b> 레버 비용을 <b>한꺼번에 선불</b>로 낸다 — 7 SPINS = 스핀값×7, 3 SPINS = 스핀값×3.</li>
      <li>그 뒤 릴을 돌릴 때는 <b>추가 비용 0Φ</b>! 남은 스핀만큼 마음껏 당긴다.</li>
      <li><b>3 SPINS</b>는 스핀이 적은 대신 <b>티켓 보너스가 크다(♣+2)</b> — 고위험·고보상 선택.</li>
      <li>코인이 모자라면 <b>언더스핀</b>(가진 코인으로 살 수 있는 만큼) · 0코인이면 <b>무료 1스핀</b>.</li>
    </ul>
    <p class="dp-gi-ex">예) 기한 #1 스핀값 1Φ → 7 SPINS = <b>7Φ 선불</b> (스핀당 1Φ) · 기한 #4 스핀값 6Φ → 7 SPINS = <b>42Φ 선불</b></p>
    <p><b>주의</b> — 슬롯은 <b>정면으로 줌인된 상태에서만</b> 고를 수 있다. 멀리서(overview) 슬롯을 누르면 결제 없이 화면만 가까이 다가간다.</p>` },
  { t: '④ 당첨 & 포스터 읽는 법', html: `
    <p>5×3 릴에 같은 심볼이 <b>패턴</b> 모양으로 놓이면 당첨이다.</p>
    <ul class="dp-gi-list">
      <li>당첨 금액 = <code>심볼값 × 패턴 배율 × 심볼 배수 × 패턴 배수</code></li>
      <li>왼쪽 벽 <b>SYMBOLS 포스터</b> — 심볼마다 <b>확률 %</b>와 <b>기본 가치 ×N</b>.</li>
      <li>오른쪽 벽 <b>PATTERNS 포스터</b> — LINE-3 ×1 · LINE-4 ×2 · FULL-5 ×3 · V/역V ×4 · 산/골 ×7 · EYE ×8 · <b>JACKPOT ×10</b>.</li>
      <li>유물을 사면 두 포스터의 숫자가 <b>실시간으로 바뀐다</b>. 포스터를 클릭하면 확대해서 볼 수 있다.</li>
    </ul>
    <p class="dp-gi-ex">예) 체리(가치 2) LINE-3(×1) = 2Φ · 7(가치 7) JACKPOT(×10) = 70Φ</p>` },
  { t: '⑤ 슬롯 전면 버튼 & 유물 발동', html: `
    <p>유물 중에는 <b>[버튼] 유물</b>이 있다 — 라운드가 끝날 때마다 충전이 +1 된다.</p>
    <ul class="dp-gi-list">
      <li>충전이 가득 차서 <b>발동 가능</b>해지면 슬롯 오른쪽 위 <b>붉은 버튼이 금색으로 깜빡인다</b>.</li>
      <li>그때 버튼을 누르면(정면 줌인 상태) 충전된 [버튼] 유물 효과가 발동하고 충전이 소모된다.</li>
      <li>발동할 수 없을 때는 원래 붉은색으로 조용히 있다. 유물 탭의 [발동] 버튼으로도 쓸 수 있다.</li>
      <li>화면 번쩍임 감소(⚡)를 켜면 깜빡임 대신 <b>은은한 금색 테두리</b>로 표시된다.</li>
    </ul>` },
  { t: '⑥ ATM · 이자 7% · 기한 보너스 · Key Box', html: `
    <p>오른쪽 벽 <b>ATM</b>(키오스크)에서 빚을 갚고 돈을 맡긴다.</p>
    <ul class="dp-gi-list">
      <li><b>입금</b>한 돈은 안전하다(666 저주에도 안전). 라운드가 끝날 때마다 예치금의 <b>7% 이자</b>가 현금으로 들어온다 — 다시 입금해야 복리.</li>
      <li><b>빚 납부</b>는 예치금 → 보유 코인 순서. 모두 갚으면 다음 기한으로 넘어가고 <b>기한 보너스</b>(다음 스핀값×3 코인 + 남은 라운드×4 티켓)를 받는다. 일찍 낼수록 티켓을 더 받는다.</li>
      <li>키오스크 옆 <b>Key Box</b> — 표시된 조건(빚 목표 · 열쇠 상자)을 달성하면 <b>서랍 열쇠</b>를 받는다.</li>
    </ul>
    <p class="dp-gi-ex">예) ATM 30Φ · 이자 7% → 30 × 0.07 = <b>+2Φ</b> 가 라운드마다 현금으로 들어온다.</p>` },
  { t: '⑦ 상점 · 서랍 · 시체 조각', html: `
    <p>남쪽 벽 <b>LUCKY CHARMS</b> 진열장에서 <b>♣ 티켓</b>으로 유물을 산다.</p>
    <ul class="dp-gi-list">
      <li>유물 4칸이 매 기한마다 새로 진열된다. 마음에 안 들면 <b>리롤</b>(코인 Φ)로 재고를 바꾼다 — 같은 기한에서 할수록 비싸진다.</li>
      <li>구매는 <b>2단계</b> — 한 번 누르면 설명이 뜨고, <b>구매 확인</b>을 눌러야 결제된다.</li>
      <li><b>서랍 4칸</b> — 열쇠로 하나씩 열면 유물을 보관(교체)할 수 있다. 라운드 중에는 열 수 없고 기한 진행 중에만 연다.</li>
      <li><b>시체 조각 5종</b>은 슬롯 1칸을 차지하고 빚이 +5% 늘지만, 엔딩 열쇠 조건이 된다.</li>
    </ul>` },
  { t: '⑧ 666 저주 & 전화(백색 · 붉은)', html: `
    <p>기한 #3부터 <b>붉은 6</b>이 릴에 섞인다.</p>
    <ul class="dp-gi-list">
      <li><b>666</b>이 나오면 이번 라운드 수익(늦은 기한은 보유 코인)을 몰수한다. 기한 #3~6은 이번 라운드 수익, 기한 #7부터는 보유 코인. ATM 예치금은 안전하다.</li>
      <li>666 디스크의 붉은 <b>X</b>가 적립된다. <b>붉은 전화</b>를 거절하면 X가 1개 쌓이고, 3개가 되면 다음 붉은 전화가 <b>백색 전화(성역)</b>로 바뀐다.</li>
      <li>전화는 <b>집는 순간</b> 종류가 정해진다. 3장의 카드 중 하나를 계약하거나, <b>"잠시만요"</b>로 보류하거나, <b>받지 않고 넘긴다</b>.</li>
      <li><b>백색 전화(성역)</b>에서는 666이 <b>999</b>로 뒤집혀 수익이 2배가 된다.</li>
    </ul>
    <p class="dp-gi-ex">주의) 붉은 전화를 보류("잠시만요")한 채 기한이 끝나도 <b>X가 1개 적립</b>된다.</p>` },
  { t: '⑨ 조작법', html: `
    <p>모든 것은 <b>실제 3D 독방</b> 안에서 손으로 클릭/탭해서 조작한다.</p>
    <ul class="dp-gi-list">
      <li>방 안의 기기(슬롯 · ATM · 전화 · 상점 · 서랍 · 해치 · 철문 · 포스터)를 <b>한 번 누르면 정면으로 줌인</b>된다.</li>
      <li>줌인된 상태에서 <b>다시 누르면</b> 그 기기의 실제 동작(스핀 선택 · 레버 · 입금 · 구매 · 전화 받기)이 실행된다.</li>
      <li><b>← 뒤로</b> 버튼(또는 Esc)으로 방 전체(overview)로 돌아온다.</li>
      <li>화면 좌우의 <b>‹ / ›</b> 화살표로 방을 한 바퀴 돌며 다음 기기로 이동한다.</li>
      <li>아래 <b>시점 바</b>(전체 · 슬롯 · ATM · 전화 · 상점 · 서랍 · 해치)로 어디든 바로 이동할 수 있다.</li>
    </ul>` },
];
function openIntroGuide(page) {
  const n = INTRO_GUIDE.length;
  introGuidePage = Math.max(0, Math.min(n - 1, Number(page) | 0));
  const pg = INTRO_GUIDE[introGuidePage];
  const dots = INTRO_GUIDE.map((_, i) => `<i class="${i === introGuidePage ? 'on' : ''}"></i>`).join('');
  openModal('intro', `
    <div class="dp-intro dp-intro-guide">
      <div class="dp-guide-head"><small class="dp-mk en">HOW THE PIT WORKS · ${introGuidePage + 1} / ${n}</small><h3>${pg.t}</h3></div>
      <div class="dp-guide-body">${pg.html}</div>
      <div class="dp-guide-foot">
        <span class="dp-guide-dots" aria-hidden="true">${dots}</span>
        <div class="dp-modal-actions">
          ${introGuidePage > 0 ? '<button type="button" class="dp-btn dp-btn-ghost" data-guide="prev">‹ 이전</button>' : ''}
          ${introGuidePage < n - 1 ? '<button type="button" class="dp-btn dp-btn-gold" data-guide="next">다음 ›</button>' : '<button type="button" class="dp-btn dp-btn-gold" data-guide="start">알겠다 · 시작하기</button>'}
        </div>
      </div>
    </div>`, 'dp-modal-intro');
}
function introGuideAct(act) {
  if (act === 'prev') openIntroGuide(introGuidePage - 1);
  else if (act === 'next') openIntroGuide(introGuidePage + 1);
  else if (act === 'start') finishIntro(false);
}
function finishIntro(skipped) {
  if (!introActive && !modalKind) return;
  stopIntroRing();
  introActive = false;
  if (game.run) game.run.introDone = true;
  if (modalKind === 'intro') { const root = $('#dpModalRoot'); if (root) root.innerHTML = ''; modalKind = null; }
  if (room && roomReady) { try { room.focus('overview'); } catch (_) {} }
  if (!skipped) {
    subtitle(`DEADLINE ${game.run.deadlineIdx} — 빚 ${fmtNum(game.run.debt)} 코인을 모아라`, { tone: 'gold', hold: 3600 });
    audio.play('ding2', { vol: 0.45 });
  } else {
    subtitle(`DEADLINE ${game.run.deadlineIdx} — 슬롯 화면에서 스핀 수를 골라라`, { tone: 'gold', hold: 2800 });
  }
  renderAll(); refreshSlotScreen(); updateSlotHitOverlay(); save();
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
  arcade: '슬롯머신 · 5×3 릴 — 클릭하면 레버 당기기',
  posterL: 'SYMBOLS 포스터 — 클릭하면 확대',
  posterR: 'PATTERNS 포스터 — 클릭하면 확대',
  slotbtn: '붉은 버튼 · 충전된 [버튼] 유물 발동',
  atm: 'ATM · 입출금 / 복리 이자',
  atm_deposit: 'ATM 입금 캡 · +25% 예치',
  atm_withdraw: 'ATM 출금 캡 · -25% 출금',
  shop: '유물 상점 · 티켓으로 구매, 코인으로 리롤',
  shop_reroll: '유물 상점 리롤',
  phone: '전화기 · 3지선다 계약',
  drawer: '서랍장 · 보유 유물',
  hatch: '바닥 해치 · 실패 시 추락',
  door: '독방 철문 · D9 탈출 (1,000,000)',
  tickets: '티켓 배출기 — 라운드를 마치면 완료 티켓이 나온다',
  bonus: '기한 보너스 — 남은 라운드만큼 추가 지급',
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
  list.slice(0, 6).forEach((t, i) => {
    if (t.charm) audio.play('ding3', { vol: 0.32, rate: 1.15 + i * 0.04, delay: 40 + i * 55 });
    const el = document.createElement('div');
    el.className = 'dp-trig' + (t.charm ? '' : ' dp-trig-sys');
    el.dataset.id = String(++triggerSeq);
    el.innerHTML = `<span class="dp-trig-ic">${esc(t.emoji || '◆')}</span><span class="dp-trig-txt">${t.name ? `<b>${esc(t.name)}</b>` : ''}<small>${esc(t.text || '')}</small></span>`;
    root.appendChild(el);
    while (root.children.length > 5) root.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 2800);
  });
}

// ── modal ────────────────────────────────────────────────────────────────────
function closeAuxOverlays(keepSide) {
  // v3.0.0: 전화 모달을 열기 전에 기존 오버레이(사이드 시트·정산 카드·툴팁·다른 모달)를 깔끔히 닫는다
  try { if (roundSummary && roundSummary.open) clearRoundSummarySilent(); } catch (_) {}
  try { if (sidebarOpen) closeSide(); } catch (_) {}
  try { hideShopTip(); } catch (_) {}
  try { if (modalKind && modalKind !== 'phone') closeModal(); } catch (_) {}
}
function openModal(kind, html, cls = '') {
  modalKind = kind;
  hintOn = false; try { subtitle(''); } catch (_) {}
  try { hideShopTip(); } catch (_) {}
  const root = $('#dpModalRoot');
  root.innerHTML = `<div class="dp-modal-back ${cls}" id="dpModalBack" role="dialog" aria-modal="true">
    <div class="dp-modal">${html}</div></div>`;
  requestAnimationFrame(() => { const b = $('#dpModalBack'); if (b) b.classList.add('open'); });
}
function closeModal(force) {
  // v3.0.0: 모달이 없으면 아무것도 하지 않는다 — 비동기 후속 호출이 방금 연 전화 모달을 지우던 경로 차단
  if (!modalKind && !force) return;
  const root = $('#dpModalRoot');
  if (root) root.innerHTML = '';
  const prev = modalKind;
  if (prev === 'whatsnew') markWhatsNewSeen();
  modalKind = null;
  if (prev === 'phone') { try { room && room.setPhone(null); } catch (_) {} audio.stopLoop('phoneRing'); audio.stopLoop('phoneRed'); try { room && roomReady && room.setPhoneWaiting(false); } catch (_) {} }
  audio.stopAllLoops();
  if (screenState === 'room' && room && roomReady) {
    if (game.run.phase === 'playing' || game.run.phase === 'roundChoice') {
      if (prev === 'phone' || prev === 'ending') { /* keep the current focus */ }
    }
  }
  const fade = $('#dpFade');
  if (fade && prev !== 'gameover') fade.classList.remove('on');
  if (prev === 'buyconfirm' && screenState === 'room' && game.run && shopSel >= 0) { try { updateShopTip('charm' + shopSel); } catch (_) {} }
  try { syncViewOverlays(); } catch (_) {}     // v2.4.2 (#41988): 확인 모달을 닫으면 선택 상태·구매 버튼을 즉시 복원
}

function showCreditsModal() {
  const glist = (room && room.gallery && room.gallery.length) ? room.gallery : GALLERY;
  const rows = glist.map((g) => `
      <div class="dp-credit-row"><b>3D · ${esc(g.en)}</b><span>${esc(g.by)} — Sketchfab · <em>CC BY 4.0</em></span>
      ${CREDIT_URL[g.id] ? `<a href="${CREDIT_URL[g.id]}" target="_blank" rel="noopener">${esc(CREDIT_URL[g.id].replace('https://', ''))}</a>` : `<small>저작자 표기 — ${esc(g.by)} · CC BY 4.0</small>`}
      <small>${esc(g.ko)} — ${esc(g.role)} · WebP 텍스처 경량화 · 형태 유지</small></div>`).join('');
  openModal('credits', `
    <div class="dp-modal-head">
      <small class="dp-mk en">CREDITS · 에셋 출처</small>
      <h3>DEBT PIT 크레딧</h3>
      <button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button>
    </div>
    <div class="dp-credit-body">
      <div class="dp-credit-row"><b>실사 3D 모델 ${glist.length}종 — 전부 DEBT PIT 전용 · CC BY 4.0</b><span>Sketchfab 무료 CC BY 4.0 저작자 표기 (형태·UV 무변형 · 텍스처 WebP 경량화)</span></div>
      ${rows}
      <div class="dp-credit-row"><b>효과음 — OpenGameArt · Kenney · CC0</b><span>StarNinjas (12 Coin SFX) · Aeva (Gold Coin) · Amarikah (Sack of Gold) · Spring Spring (Purchasing Bell) · qubodup (Doorbell trill) · cyberdyne (Crank telephone ring) · LordTomorrow (Coin Splash) · Vinrax (Coin Drop) · yd · EZduzziteh · Frenchyboy · themightyglider · Cough-E (Alarm · Buzz · Shutdown) · rubberduck (100 &amp; 75 CC0 metal / wood / falling hit SFX) · PWL (Bell dings) · Fupi (Correct Bell) · HaelDB (Completion) · congusbongus (New thing get · Abandoned passages horror ambience loop) · wobbleboxx (Level up, power up) · Kenney (Casino Audio — dice) · <b>CG Goldn (mechanical-sounds — 레버 철컥 · 릴 정지) · PFNienow (10 Clicks and Switches — 릴 탁탁)</b></span><small>모든 소리는 DEBT PIT을 위해 새로 받은 CC0 실녹음입니다 — 코드로 소리를 만들지 않습니다 · 벅샷 룰렛과 공유하지 않습니다</small></div>
      <div class="dp-credit-row"><b>BGM 3종 — home / ingame / escape</b><span>DEBT PIT 전용 오리지널 트랙 (90초 심리스 크로스페이드 루프)</span></div>
      <div class="dp-credit-row"><b>폰트 · 엔진</b><span>Galmuri11 · IBM Plex Mono · Oswald · three.js r160 (MIT)</span></div>
      <div class="dp-credit-row"><b>게임</b><span>DEBT PIT v2.6.0 — 100% 오리지널 독립 서브 게임 · 208종 유물(일반 192 + 성역 11 + 시체 5) · 기억 카드 20 · 100% 가상 코인 전용</span></div>
    </div>
    <div class="dp-modal-actions"><button type="button" class="dp-btn dp-btn-gold" data-close="1">닫기</button></div>
  `, 'dp-modal-credits');
}

function showRecordsModal() {
  const rec = game.records;
  const seen = Object.keys(rec.charmsSeen || {}).length;
  const comp = completionStats();
  // v2.4.1 (도감 실루엣): 잠긴 유물은 실루엣 + 해금 조건, 성역 유물은 목록에서 숨김
  const codexList = CHARMS.filter((c) => c.kind !== 'sacred');
  const sacredN = CHARMS.length - codexList.length;   // v2.6.0: 성역 유물 수 (실루엣 목록에서 제외된 종수)
  const seenMap = rec.charmsSeen || {};
  const hintOf = (c) => c.kind === 'corpse' ? (c.shop ? '상점에서 구매' : '666 저주 드롭 · 이전 런 서랍') : '상점 · 전화 · 서랍에서 발견';
  const codexTiles = codexList.map((c) => {
    const ok = !!seenMap[c.id];
    return ok
      ? `<span class="dp-cx on ${RARITY[c.rarity] ? RARITY[c.rarity].cls : ''}" title="${esc(c.name)}"><img class="dp-ci" src="${charmIcon(c.id)}" alt="${esc(c.name)}" width="30" height="30" draggable="false"></span>`
      : `<span class="dp-cx locked" title="잠김 — ${esc(hintOf(c))}"><img class="dp-ci sil" src="${charmIcon(c.id)}" alt="" width="30" height="30" draggable="false"><i>?</i></span>`;
  }).join('');
  const cxSeen = codexList.filter((c) => seenMap[c.id]).length;
  openModal('records', `
    <div class="dp-modal-head">
      <small class="dp-mk en">RECORDS · 기록</small>
      <h3>지하실의 기록</h3>
      <button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button>
    </div>
    <div class="dp-rec-grid">
      <div class="dp-rec dp-rec-comp"><small>완료율</small><b>${comp.pct}%</b></div>
      <div class="dp-rec"><small>최고 데드라인</small><b>${rec.bestDeadline > DEADLINES.length ? 'ENDLESS D' + rec.bestDeadline : 'D' + (rec.bestDeadline || 0)}</b></div>
      <div class="dp-rec"><small>최고 1스핀 폭발</small><b>${fmtNum(rec.bestSingleSpin || 0)}</b></div>
      <div class="dp-rec"><small>최고 자산</small><b>${fmtNum(rec.bestAssets || 0)}</b></div>
      <div class="dp-rec"><small>탈출 횟수</small><b>${rec.escapes || 0}</b></div>
      <div class="dp-rec"><small>도전 횟수</small><b>${rec.runs || 0}</b></div>
      <div class="dp-rec"><small>총 스핀</small><b>${fmtNum(rec.totalSpins || 0)}</b></div>
      <div class="dp-rec"><small>666 목격</small><b>${fmtNum(rec.totalCurse || 0)}</b></div>
      <div class="dp-rec"><small>유물 도감 · 성역 포함</small><b>${seen} / ${CHARMS.length}</b></div>
      <div class="dp-rec"><small>서랍 열쇠</small><b>${(rec.drawerKeys || []).filter(Boolean).length} / 4</b></div>
      <div class="dp-rec"><small>굿 · 배드 엔딩</small><b>${rec.goodEndings || 0} · ${rec.badEndings || 0}</b></div>
      <div class="dp-rec"><small>기억 카드</small><b>${Object.keys(rec.cards || {}).length} / ${MEMORY_CARDS.length}</b></div>
      <div class="dp-rec"><small>하드 모드</small><b>${rec.hardUnlocked ? '해금' : '잠김'}</b></div>
      <div class="dp-rec"><small>시체 조각 도감</small><b>${Object.keys(rec.corpseSeen || {}).length} / 5</b></div>
      <div class="dp-rec"><small>해치 추락</small><b>${rec.deaths || 0}</b></div>
    </div>
    <div class="dp-codex-head"><b>유물 도감 실루엣 · 성역 ${sacredN}종 제외</b><small>수집 ${cxSeen} / ${codexList.length} (${Math.round((cxSeen / Math.max(1, codexList.length)) * 100)}%) · 위 <b>유물 도감 ${CHARMS.length}</b> = 이 목록 <b>${codexList.length}</b>종 + 성역 <b>${sacredN}</b>종(목록에서 숨김) · 잠긴 유물은 상점·전화·서랍에서 발견하면 해금</small></div>
    <div class="dp-codex-grid">${codexTiles}</div>
    <p class="dp-modal-note">모든 기록은 이 기기의 <code>debtPit_v1_*</code> 저장소에만 보관됩니다 — 벅샷 룰렛의 칩 · 상점 · 전적과는 완전히 분리되어 있습니다.</p>
    <div class="dp-modal-actions"><button type="button" class="dp-btn dp-btn-ghost" data-credits="1">크레딧</button><button type="button" class="dp-btn dp-btn-gold" data-close="1">닫기</button></div>
  `, 'dp-modal-records');
}

// ── v2.4 기억 카드 · 하드 모드 선택 (홈) ──────────────────────────────
function cardOwned(id) { return !!(game.records.cards && game.records.cards[id]); }
function openMemoryCardsModal() {
  const rec = game.records;
  const owned = MEMORY_CARDS.filter((c) => cardOwned(c.id)).length;
  const sel = selectedCardId();
  const hard = hardModeOn();
  const rows = MEMORY_CARDS.map((c) => {
    const own = cardOwned(c.id);
    const info = rec.cards && rec.cards[c.id];
    const badge = info && info.rainbow ? '🌈' : info && info.golden ? '✨' : own ? '🎴' : '🔒';
    const on = sel === c.id;
    return `<button type="button" class="dp-card ${own ? '' : 'locked'} ${on ? 'on' : ''} g-${c.grade}" data-card="${c.id}" ${own ? '' : 'disabled'}>
      <span class="dp-card-badge">${badge}</span>
      <b>${esc(c.name)}</b>
      <small class="en">${esc(c.en)} · ${esc(c.grade.toUpperCase())}</small>
      <p>${esc(c.desc)}</p>
    </button>`;
  }).join('');
  const infoAll = rec.cards || {};
  const goldenN = Object.values(infoAll).filter((x) => x && x.golden).length;
  const rainbowN = Object.values(infoAll).filter((x) => x && x.rainbow).length;
  const cardPct = Math.round((owned / Math.max(1, MEMORY_CARDS.length)) * 100);
  openModal('cards', `
    <div class="dp-modal-head">
      <small class="dp-mk en">MEMORY CARDS · 기억 카드</small>
      <h3>기억 카드 <span class="dp-mc-count">${owned} / ${MEMORY_CARDS.length} · ${cardPct}%</span></h3>
      <button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button>
    </div>
    <p class="dp-modal-note">새 런을 시작할 때 기억 카드 <b>1장</b>을 끼고 하드 모드로 시작할 수 있다. 카드는 <b>서랍 #2 해금</b> 후 “메모리 팩”으로 획득한다 (코인+예치으로 빚을 완납할 수 있을 때 · 하드 모드 ×2 · 아직 홀로가 아닌 카드만). 카드를 끼고 엔딩에 도달하면 <b>하드 모드(+25% 누적)</b>가 해금된다.<br>✨ 홀로그래픽 ${goldenN}장 · 🌈 레인보우 ${rainbowN}장 · 완료율 ${completionStats().pct}%</p>
    <div class="dp-hard-row">
      <button type="button" class="dp-hard-toggle ${hard ? 'on' : ''}" id="dpHardToggle" ${hardAllowedFor(sel) ? '' : 'disabled'} data-hard="1">${!rec.hardUnlocked ? '하드 모드 잠김 — 카드로 엔딩 달성 시 해금' : !sel ? '하드 모드 — 골든 홀로그래픽 카드를 선택해야 켜진다' : !hardAllowedFor(sel) ? '하드 모드 잠김 — 이 카드는 아직 골든(레인보우)이 아니다' : (hard ? '하드 모드 ON — 데드라인마다 빚 +25% 누적' : '하드 모드 OFF — 켜기 (빚 +25% 누적)')}</button>
      <small>메모리 팩 수령 ${rec.packs || 0}회 · 선택 카드: ${sel ? esc(MEMORY_CARD[sel].name) : '없음 (기본)'}</small>
    </div>
    <div class="dp-card-grid">${rows}</div>
    <div class="dp-modal-actions">
      <button type="button" class="dp-btn dp-btn-ghost" data-card="__none__" ${sel ? '' : 'disabled'}>카드 빼기 (기본)</button>
      <button type="button" class="dp-btn dp-btn-gold" data-close="1">선택 완료</button>
    </div>`, 'dp-modal-cards');
}
function selectMemoryCard(id) {
  if (id === '__none__') { try { localStorage.removeItem('debtPit_v1_card'); } catch (_) {} }
  else if (id && MEMORY_CARD[id] && cardOwned(id)) { try { localStorage.setItem('debtPit_v1_card', id); } catch (_) {} }
  // v2.5.1 (P1-8): 골든이 아닌 카드를 고르면 하드 모드 자동 OFF
  if (!hardAllowedFor(selectedCardId())) { try { localStorage.setItem('debtPit_v1_hard', '0'); } catch (_) {} }
  audio.play('ding1', { vol: 0.45 });
  refreshHomeButtons();
  openMemoryCardsModal();
}
function toggleHardMode() {
  // v2.5.1 (P1-8): 하드 모드는 골든/레인보우 홀로그래픽 기억 카드에서만
  if (!hardAllowedFor(selectedCardId())) {
    toast('하드 모드는 골든(레인보우) 홀로그래픽 기억 카드에서만 켤 수 있다', 'red');
    openMemoryCardsModal();
    return;
  }
  const on = hardModeOn();
  try { localStorage.setItem('debtPit_v1_hard', on ? '0' : '1'); } catch (_) {}
  audio.play('tick', { vol: 0.45 });
  refreshHomeButtons();
  openMemoryCardsModal();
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
      <p><b>1.</b> 데드라인마다 <b>3라운드</b>가 주어지고, 라운드 시작마다 <b>7스핀(티켓 +1)</b> 또는 <b>3스핀(티켓 +2)</b>을 고릅니다. 코인이 모자라면 <b>언더스핀</b>(⌊코인÷스핀가⌋스핀 · 티켓 +1), 0코인이면 <b>무료 1스핀</b>.</p>
      <p><b>2.</b> 독방 정면의 <b>Jennings 슬롯머신</b>을 클릭하거나 <b>레버 당기기</b>를 누르면 5×3 릴이 돌고, 같은 심볼의 <b>패턴</b>이 완성되면 <code>심볼값 × 심볼배수 × 패턴값 × 패턴배수</code>만큼 코인을 벌어들입니다.</p>
      <p><b>3.</b> 패턴 11종: LINE-3(HOR·VER·DIAG) ×1 · LINE-4 ×2 · FULL-5 ×3 · V/역V ×4 · 산/골 ×7 · EYE ×8 · <b>JACKPOT ×10</b>. 큰 패턴이 작은 패턴을 덮으면 작은 패턴은 발동하지 않습니다(잭팟 예외). 성역 유물 <b>천사의 손</b> 버튼으로 <b>2칸 패턴 3종(×0.5)</b>을 1종씩 영구 개방합니다.</p>
      <p><b>4.</b> <b>Luck</b>은 무작위 칸 n개를 같은 심볼로 맞춥니다(모양 강제 없음). D1은 ILS, D2부터 OLS 자연 행운이 주기적으로 터지고, 4연속 꽝이면 천장 <b>Luck +5</b>(이후 +1씩). Luck 15 이상은 <b>잭팟 확정</b>.</p>
      <p><b>5.</b> <b>붉은 6</b>은 D3부터 1.5%(상한 30%) — 모든 판정 뒤 트리플 666 → <b>66(6%)</b> → <b>6(7.5%)</b> 순서로 굴립니다. 666이 터지면 D3~6은 이번 라운드 수익, D7부터는 보유 코인 전액을 몰수합니다. <b>ATM에 넣은 예치금은 안전</b>합니다. 666이 뜨면 <b>서랍에 시체 조각</b>이 생깁니다(슬롯 1 · 폐기 불가 · 빚 +5%).</p>
      <p><b>6.</b> 좌측 <b>이자 ATM</b>: 시작 시 D1 빚 75에 <b>30 선입금</b>. 라운드 종료마다 예치금의 <b>7%</b>(유물·각인으로 강화)를 <b>현금</b>으로 지급 — 다시 입금해야 복리! 입금은 <b>빚의 5% 단위</b>, 예치금은 빚을 넘을 수 없습니다. 납부는 <b>예치금 → 보유 코인</b> 순서, 조기 납부 시 남은 라운드×4티켓.</p>
      <p><b>7.</b> 데드라인마다 <b>비밀 전화</b>가 울립니다 — 전화기에서 <b>집는 순간</b> 종류가 정해집니다(일반 · D3·D7·666 목격 시 <b>붉은 전화</b> · 3번 거절하면 <b>백색 전화(성역)</b>). 3지선다 계약 + <b>티켓 리롤 · 보류 · 무시</b>. 성역에서는 666이 <b>999</b>로 뒤집혀 라운드 수익이 2배가 됩니다.</p>
      <p><b>8.</b> 유물 <b>208종</b>(일반 · 상점 192종 + 성역 11종 + 시체 조각 5종) · 상점엔 <b>각인(특성 7종)</b>이 10.5% 확률로 붙습니다. 슬롯은 기본 <b>7칸</b>(상한 33), 판매는 기본가+각인 보정(재판매가)을 돌려받습니다. <b>심볼 수정자 6종</b>(황금·징표·권표·반복·축전·연쇄)은 수정자 유물 32종이 부여합니다. <b>담배</b>는 한 번 해금하면 상점에 항상 나타나고(1♣로 시작해 살 때마다 +1♣ · 데드라인 종료 시 1♣ 리셋), 사면 모든 심볼을 기본값만큼 영구 성장시키고 상점을 즉시 리롤합니다.</p>
      <p><b>8b.</b> 실패 직후엔 <b>Death Countdown 12초</b> — 그 안에 상점 리롤 · 보류한 전화 · ATM 납부 · <b>녹슨 닻</b>(라운드 +2 · <b>서랍에서 꺼내 쓰기 가능</b>)으로 구제하세요. D5~D8 클리어 시 <b>서랍 열쇠</b>가 런당 1개 드롭됩니다(서랍 4칸 · 라운드 중엔 보관 불가). <b>Restock</b>(계량기 등)은 상점 리롤·전화 리롤에 발동하고 담배 같은 강제 리롤에는 발동하지 않습니다.</p>
      <p><b>8c.</b> 서랍 4칸을 영구 해금하고 시체 조각 5종을 모으면 <b>max(8, 시체 5종 완성 데드라인 + 3)</b> 데드라인에 열쇠가 제안됩니다 — 해골 열쇠로 문을 열면 <b>배드 엔딩</b>, <b>서랍 4칸 + 시체 조각 5종을 모두 장착</b>한 성역 상태에서 받은 <b>신성한 열쇠</b>로 열어야 <b>굿 엔딩</b>입니다. 기억 카드(20종)로도 엔딩에 도달하면 <b>하드 모드</b>(빚 +25% 누적)와 <b>메모리 팩</b>(서랍 #2 해금 후)이 열립니다.</p>
      <p><b>8d.</b> <b>붉은 버튼(버튼) 유물</b>은 충전이 요구치에 도달하면 유물 탭의 <b>[발동]</b> 버튼으로 쓸 수 있습니다. 발동 시 <b>충전 전부 소모</b> · 라운드 종료마다 +1 충전.</p>
      <p><b>8e.</b> <b>접근성</b>: 상단 <b>⚡</b> 버튼으로 <b>화면 번쩍임 감소</b>(잭팟·666 방 플래시·흔들림 완화)를 켜고 끌 수 있고, 슬롯머신 양옆 벽의 <b>심볼 확률·가치 포스터</b>와 <b>패턴 배율 포스터</b>를 클릭하면 <b>고대비 확대 보기</b>로 크게 읽을 수 있습니다. 빚 계산 순서: 기본 → 기억 카드 → 하드(+25% 누적) → 시체 조각 → 유물.</p>
      <p><b>8f.</b> <b>v2.5.1 정밀 규칙</b>: ① 조기 납부·메모리 팩 보너스 티켓 = <b>남은 라운드(이번 라운드 포함) ×4</b> (M03 ×2) ② <b>각인</b>은 3런 완료 · 서랍 1칸 해금 · D2 이후부터 등장(서랍 미해금 시 Devious 불가, 해골은 각인 가능) ③ 상점에 <b>보유 중인 유물도 재등장</b> ④ 사지 4종을 모두 장착하면 666 조각 드롭 중단 · 성역 999도 시체 조각 ⑤ <b>서랍</b>은 라운드 진행 중 열 수 없고, 런이 끝나면 서랍 속 유물이 다음 런 D1의 시체 조각으로 변환 ⑥ 전화 리롤 비용 <b>max(1, D−1) + 사용 횟수</b>(데드라인 종료 시 초기화) ⑦ <b>하드 모드</b>는 골든(레인보우) 홀로그래픽 기억 카드에서만 ⑧ 붉은 전화 판정은 <b>직전/진행 라운드의 666·999</b> 기준이고, 열어 본 붉은 전화를 무시하면 <b>거절 스트라이크 +1</b>(666 디스크 X) ⑨ Help! 성역 유물은 원작 10종 풀 ⑩ M17은 단일 심볼 전용 유물 29종(사진 앨범 포함)을 상점에서 영구 금지.</p>
      <p><b>8g.</b> <b>v2.5.2 추가</b>: 남은 원작 유물 32종을 모두 추가해 <b>208종 완전체</b>가 되었습니다 — 잭팟 인형·물감 통(노란/파란)·진통제 병·포춘 쿠키·깨진 계산기·찡그린 코·눈알 유리병·검은 연꽃·비료 자루·거대 버섯·검은 구덩이/소용돌이/지하 아가리·모래시계·과일 바구니·일곱 악마 조약돌·진주 목걸이·클로버 풍경 종·후추 3종·뒤집히는 십자가·씌인 휴대폰·수정 해골·악마의 계약서·굳은 서약 띠·사진 앨범·클로버/스페이드 카드·수상한 꼬마 인형·이십면체 주사위. <b>Key Box</b>는 어느 데드라인이든 다음 열쇠 조건을 <b>&gt; N Φ</b>·<b>해골/성스러운 열쇠</b>·<b>???</b>로 표시합니다.</p>
      <p><b>9.</b> 화면 왼쪽/아래의 <b>카메라 버튼</b>으로 슬롯 · ATM · 전화 · 서랍 · 해치를 오가고, 3D 방 안의 물건을 직접 클릭해도 카메라가 이동합니다.</p>
    </div>
    <div class="dp-modal-actions"><button type="button" class="dp-btn dp-btn-gold" data-close="1">알겠다</button></div>
  `, 'dp-modal-help');
}

// ── HUD ──────────────────────────────────────────────────────────────────────
function buildHud() {
  const hud = $('#dpHud');
  if (!hud) return;
  // v2.4.2 — CloverPit 식 극도로 절제한 블랙 HUD: 좌상단 = 데드라인·코인·스핀, 우상단 = 티켓
  hud.innerHTML = `
    <div class="dp-hud-tl">
      <div class="dp-tl-row dp-tl-top">
        <span class="dp-dl-k en">기한 <b id="dpDeadlineNo">1</b><i id="dpEndlessTag" hidden>ENDLESS</i></span>
        <span class="dp-dl-goal">목표 <b id="dpDebtGoal" class="tabular">75</b> <i class="dp-phi">Φ</i></span>
      </div>
      <div class="dp-tl-hold">
        <span class="dp-hold-lbl">보유</span>
        <b id="dpCoins" class="tabular">13</b><i class="dp-coin-sym" aria-hidden="true">Φ</i>
        <span class="dp-coin-delta" id="dpCoinDelta" aria-hidden="true"></span>
        <span class="dp-tl-atm"><small class="en">ATM</small><b id="dpAtm" class="tabular">0</b><i class="dp-coin-sym2" aria-hidden="true">Φ</i><i id="dpRate">7%</i></span>
      </div>
      <div class="dp-debt-bar" id="dpDebtBar"><i id="dpDebtFill"></i></div>
      <div class="dp-tl-row dp-tl-bot">
        <span class="dp-have-lbl">모은 금액 <b id="dpDebtHave" class="tabular">0</b><i class="dp-have-sep">/</i><b id="dpDebtGoal2" class="tabular">75</b> <i class="dp-phi">Φ</i></span>
        <span id="dpDebtLeft" class="tabular">남은 75 Φ</span>
      </div>
      <div class="dp-tl-row dp-tl-spins">
        <span class="dp-tl-spinlbl"><small>남은 스핀</small> <b id="dpSpinLeft" class="tabular">0</b></span>
        <span class="dp-spin-pips" id="dpSpinPips"></span>
        <span class="dp-round-pips" id="dpRoundPips"></span>
      </div>
      <div class="dp-hud-flags" id="dpHudFlags"></div>
    </div>
    <div class="dp-hud-tr">
      <div class="dp-tr-ticket"><i class="dp-ticket-sym" aria-hidden="true">♣</i><b id="dpTickets" class="tabular">2</b></div>
      <div class="dp-tr-slots">유물 <b id="dpSlots" class="tabular">0/7</b></div>
    </div>`;
}

let hudPrev = { coins: null, key: '' };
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
    if (have >= r.debt) { left.textContent = '납부 가능!'; left.classList.add('ok'); }
    else { left.textContent = `남은 ${fmtNum(r.debt - have)} Φ`; left.classList.remove('ok'); }
    const g2 = $('#dpDebtGoal2'); if (g2) g2.textContent = fmtNum(r.debt);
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
    if (r.deadlineIdx >= 3) html += '<span class="dp-flag dp-flag-curse">' + (r.sacredMode ? '성역 999 · ' : '붉은 6 · ') + game.curseChance().toFixed(1) + '%</span>';
    if (r.callHeld && r.pendingCall) html += '<span class="dp-flag dp-flag-call">☎ 전화 보류 중</span>';
    if (r.ringing && game.ringingNow() && r.callForDeadline === r.deadlineIdx) html += '<span class="dp-flag dp-flag-call dp-flag-ring">☎ 전화 울림 — 집어라</span>';
    if (r.card) html += `<span class="dp-flag dp-flag-card">기억 카드 · ${esc(MEMORY_CARD[r.card] ? MEMORY_CARD[r.card].name : r.card)}</span>`;
    if (r.hard) html += '<span class="dp-flag dp-flag-hard">하드 모드 · 빚 +25% 누적</span>';
    { const cps = r.charms.filter((c) => CHARM[c.id] && CHARM[c.id].kind === 'corpse').length;
      if (cps > 0) html += `<span class="dp-flag dp-flag-corpse">시체 ${cps} · 빚 +${cps * 5}%</span>`; }
    { const dOpen = game.drawerUnlockedCount();
      if (dOpen > 0) { const dUsed = [0, 1, 2, 3].filter((i) => r.drawers[i] && r.drawers[i].length).length; html += `<span class="dp-flag dp-flag-drawer">서랍 ${dUsed}/${dOpen}</span>`; } }
    if (r.keyTaken) html += `<span class="dp-flag dp-flag-key">${r.keyType === 'holy' ? '신성한 열쇠' : '해골 열쇠'} — 철문을 열어라</span>`;
    fl.innerHTML = html;
  }
  // v3.0.0: 보유 Φ 증가분 즉시 팝업 (+N Φ 플래시)
  { const hk = `${r.deadlineIdx}_${r.round}_${r.phase}`; if (hudPrev.coins != null && r.coins > hudPrev.coins && hudPrev.key === hk) showCoinDelta(r.coins - hudPrev.coins); hudPrev = { coins: r.coins, key: hk }; }
  const sl = $('#dpSpinLeft'); if (sl) sl.textContent = String(Math.max(0, r.spinsLeft | 0));
  const c = $('#dpCoins'); if (c) c.textContent = fmtNum(r.coins);
  const a = $('#dpAtm'); if (a) a.textContent = fmtNum(r.atm);
  const rate = $('#dpRate'); if (rate) rate.textContent = `${game.effInterestRate()}%`;
  const t = $('#dpTickets'); if (t) t.textContent = fmtNum(r.tickets);
  const s = $('#dpSlots'); if (s) s.textContent = `${r.charms.length}/${r.slots}`;
  const cc = $('#dpCharmCount'); if (cc) cc.textContent = `${r.charms.length}/${r.slots}`;
  const am = $('#dpAtmMini'); if (am) am.textContent = fmtNum(r.atm);
  const sb = $('#dpShopBadge'); if (sb) sb.textContent = String((r.shopOffers || []).filter((o) => !o.sold).length);
  // 3D: roman coins pile grows with wealth ratio
  if (room && roomReady) { try { room.setWealth(have / Math.max(1, r.debt)); } catch (_) {} }
  updateRoomDisplays();
  try { setPresenceInfo({ screen: screenState, deadline: r.deadlineIdx | 0, phase: String(r.phase || '') }); } catch (_) {}
  renderRoundChoice();
  renderControls();
}

function renderRoundChoice() {
  const r = game.run;
  const ov = $('#dpRoundChoice');
  if (ov) ov.hidden = true;                         // v2.1: 선택 UI 는 3D 슬롯 CRT 화면 내부에 직접 렌더링 (#40158)
  if (roundSummary && roundSummary.open) {          // v2.4.2 (#42020): 정산 요약이 떠 있는 동안엔 7/3 선택 화면으로 덮지 않는다
    if (slotUi.mode !== 'summary') { slotUi.mode = 'summary'; refreshSlotScreen(); }
    updateSlotHitOverlay();
    const fb = $('#dpFreeSpinBtn'); if (fb) fb.hidden = true;
    return;
  }
  const show = roundChoiceVisible();
  const mode = show ? 'choice' : 'reels';
  if (slotUi.mode !== mode) { slotUi.mode = mode; refreshSlotScreen(); }
  if (show) { slotUi.hover = 0; refreshSlotScreen(); }
  updateSlotHitOverlay();
  // v2.1: 무료 스핀 선택도 3D 슬롯 CRT 화면 안에서 클릭 — 하단 DOM 버튼은 사용하지 않음
  const freeBtn = $('#dpFreeSpinBtn');
  if (freeBtn) freeBtn.hidden = true;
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
  // v2.5.0 (#42427/#42438): 스핀/라운드 종료 버튼은 슬롯 정면 줌인 중에만 노출 (overview·다른 기기 줌인 중 숨김)
  const fzC = (room && roomReady && screenState === 'room') ? room.state().focus : 'overview';
  const inSlot = fzC === 'slot';
  const showCtl = screenState === 'room' && inSlot && !modalKind;
  if (r.phase === 'playing') {
    if (lbl) lbl.textContent = r.spinsLeft > 0 ? '레버 당기기' : '스핀 종료';
    if (sub) sub.textContent = r.spinsLeft > 0 ? (r.freeSpinActive ? '무료 스핀 (0Φ)' : `선불 완료 · 남은 ${r.spinsLeft}스핀`) : '라운드 종료 대기';
    spinBtn.disabled = !playing;
    spinBtn.classList.toggle('is-free', !!r.freeSpinActive);
  } else if (r.phase === 'roundChoice') {
    if (lbl) lbl.textContent = introActive ? '전화를 받아라' : '스핀을 골라라';
    if (sub) sub.textContent = introActive ? '☎ 전화가 울리고 있다' : '슬롯머신 화면 좌 / 우 절반을 탭';
    spinBtn.disabled = true;
    spinBtn.classList.remove('is-free');
  } else {
    if (lbl) lbl.textContent = 'DEBT PIT';
    if (sub) sub.textContent = r.phase === 'gameover' ? '해치가 열렸다' : '전화를 기다리는 중…';
    spinBtn.disabled = true;
  }
  spinBtn.hidden = !showCtl;
  const canFree = r.phase === 'roundChoice' && !busy && !r.freeSpinUsed && r.coins < cost && r.round <= r.roundsTotal;   // v2.5.1 (P0-4): 라운드 시작 선택 전용
  if (freeBtn) { freeBtn.hidden = !(canFree && showCtl); freeBtn.disabled = !canFree; }
  if (endBtn) { const canEnd = r.phase === 'playing' && !busy && !introActive && showCtl; endBtn.hidden = !canEnd; endBtn.disabled = !canEnd; }
  // camera buttons state — v2.1: 실제 3D 시점(focus)과 100% 동기화
  syncCamBar(true);
  try { syncViewOverlays(); } catch (_) {}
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
  if (pl) pl.innerHTML = `<span class="dp-pat-empty">레버를 당겨 패턴 완성</span>`;
  const lb = $('#dpLuckBadge');
  if (lb) { lb.textContent = 'LUCK 0'; lb.classList.remove('spark'); }
  const jp = $('#dpJackpotBurst');
  if (jp) jp.classList.remove('show');
}

// ── charm buttons ────────────────────────────────────────────────────────────
function charmKind(def) { if (def && (def.type === 'button' || def.kind === 'button')) return 'button'; return (def && (def.kind || def.type)) || 'passive'; }
function btnNeed() { return Math.max(1, (game.run && game.run.chargeCost) || 1); }
function renderCharmButtons() {
  const root = $('#dpCharmButtons');
  if (!root) return;
  const r = game.run;
  const need = btnNeed();
  const btns = r.charms.map((c, i) => ({ c, i })).filter(({ c }) => CHARM[c.id] && charmKind(CHARM[c.id]) === 'button');
  const anyReady = btns.some(({ c }) => (c.charge || 0) >= need) && r.phase === 'playing' && !busy;
  if (room && roomReady) { try { room.setButtonReady(anyReady); } catch (_) {} try { room.setReducedFlash && room.setReducedFlash(flashCut); } catch (_) {} }
  if (!btns.length) { root.innerHTML = ''; return; }
  root.innerHTML = btns.map(({ c, i }) => {
    const def = CHARM[c.id];
    const max = def.charges || 1;
    const ready = (c.charge || 0) >= need && r.phase === 'playing' && !busy;
    return `<button type="button" class="dp-cbtn ${ready ? 'ready' : ''}" data-use="${i}" ${ready ? '' : 'disabled'} title="${esc(def.desc)}">
      ${charmIconTag(def.id, 'dp-cbtn-ic')}<span class="dp-cbtn-name">${esc(def.name)}</span>
      <i class="dp-cbtn-charge">${ready ? `충전 ${c.charge}/${max}` : `${c.charge || 0}/${max}`}</i></button>`;
  }).join('');
}

// ── side panes ───────────────────────────────────────────────────────────────
function isMobileSheet() { return window.matchMedia('(max-width: 759px)').matches; }

function openSide(tab) {
  if (modalKind === 'phone') return;   // v3.0.0: 통화 중에는 ATM/상점/서랍 시트가 통화를 덮지 못한다
  // v2.5.0 (#42427): overview 에서 패널을 열면 해당 기기 정면으로 먼저 줌인
  if (room && roomReady && screenState === 'room' && !modalKind && room.state().focus === 'overview') {
    const m = { atm: 'atm', charms: 'drawer', shop: 'shop' }[tab];
    if (m) { room.focus(m); room.resetLook && room.resetLook(); }
  }
  if (tab) activeTab = tab;
  sidebarOpen = true;
  const side = $('#dpSide');
  if (side) side.classList.add('open');
  document.body.classList.add('side-open');
  setTab(activeTab, { keepOpen: true });
  hideShopTip();
  try { syncViewOverlays(); } catch (_) {}
}
function closeSide() {
  sidebarOpen = false;
  const side = $('#dpSide');
  if (side) side.classList.remove('open');
  document.body.classList.remove('side-open');
  if (room && roomReady) { try { room.setDrawer(false); } catch (_) {} }
  renderRoundChoice(); renderControls();
  try { syncViewOverlays(); } catch (_) {}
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
    else if (tab === 'shop') { room.focus('shop'); room.setDrawer(false); }
  }
  try { syncViewOverlays(); } catch (_) {}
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
  const need = btnNeed();
  const busyNow = r.phase === 'playing' || busy;
  const cards = r.charms.map((c, i) => {
    const def = CHARM[c.id];
    if (!def) return '';
    const kind = charmKind(def);
    const isBtn = kind === 'button';
    const max = def.charges || 1;
    const ready = isBtn && (c.charge || 0) >= need && r.phase === 'playing' && !busy;
    const tr = c.trait && TRAITS[c.trait] ? `<span class="dp-trait t-${c.trait}" title="${esc(TRAITS[c.trait].desc)}">◈ ${esc(TRAITS[c.trait].name)}</span>` : '';
    const sv = game.sellValue(c);
    const sellable = def.sellable !== false;
    const canStore = !busy && r.phase !== 'playing' && def.kind !== 'corpse';
    const empties = canStore ? [0, 1, 2, 3].filter((s) => game.drawerUnlocked(s) && !((r.drawers[s] || []).length)) : [];
    const storeBtns = empties.map((s) => `<button type="button" class="dp-mini dp-mini-ghost" data-store="${i}" data-slot="${s}">서랍 #${s + 1} 보관</button>`).join('');
    return `<article class="dp-charm ${RARITY[def.rarity].cls}" data-charm="${def.id}">
      <div class="dp-charm-ic">${charmIconTag(def.id)}</div>
      <div class="dp-charm-body">
        <div class="dp-charm-top"><b>${esc(def.name)}</b>${rarityTag(def.rarity)}${tr}</div>
        <small class="dp-charm-en en">${esc(def.en)}</small>
        <p>${esc(def.desc)}</p>
        <div class="dp-charm-tags">${(def.tags || []).map((t) => `<i>${esc(t)}</i>`).join('')}${isBtn ? `<i class="tag-charge">충전 ${c.charge || 0}/${max}</i>` : ''}</div>
        <div class="dp-charm-actions">
          ${isBtn ? `<button type="button" class="dp-mini ${ready ? 'dp-mini-gold' : ''}" data-use="${i}" ${ready ? '' : 'disabled'}>${ready ? '발동' : `충전 대기 ${c.charge || 0}/${max}`}</button>` : ''}
          ${sellable ? `<button type="button" class="dp-mini dp-mini-ghost" data-sell="${i}">폐기 +${tk(sv)}</button>` : ''}
          ${storeBtns}
        </div>
      </div>
    </article>`;
  }).join('');
  // v2.4: 서랍 4칸 (열쇠로 영구 해금 · 라운드 중 접근 불가 · 보관/꺼내기)
  const drawerHtml = [0, 1, 2, 3].map((s) => {
    const unlocked = game.drawerUnlocked(s);
    const ch = r.drawers[s] && r.drawers[s][0];
    const def = ch ? CHARM[ch.id] : null;
    const tr = ch && ch.trait && TRAITS[ch.trait] ? `<span class="dp-trait t-${ch.trait}">◈ ${esc(TRAITS[ch.trait].name)}</span>` : '';
    return `<div class="dp-drawer-slot ${unlocked ? '' : 'locked'} ${ch ? 'has' : ''}" data-drawer="${s}">
      <div class="dp-drawer-head"><b>서랍 #${s + 1}</b>${unlocked ? `<small>${ch ? '보관 중' : '비어 있음'}</small>` : `<small>잠김 — D${s + 5} 열쇠</small>`}</div>
      ${!unlocked ? '<div class="dp-drawer-lock">🔒</div>' : (ch && def ? `
        <div class="dp-drawer-item">${charmIconTag(def.id)}<span><b>${esc(def.name)}</b>${tr}<small>${esc(def.desc)}</small></span></div>
        <button type="button" class="dp-mini ${busyNow ? '' : 'dp-mini-gold'}" data-take="${s}" ${busyNow ? 'disabled' : ''}>꺼내기</button>`
      : `<div class="dp-drawer-empty">${busyNow ? '라운드 중에는 보관·꺼내기 불가' : '유물 카드의 “서랍 보관”으로 옮겨라'}</div>`)}
    </div>`;
  }).join('');
  el.innerHTML = `
    <div class="dp-pane-head"><b>보유 유물 <span class="tabular">${r.charms.length}/${r.slots}</span></b><small>서랍장을 연다 · 티켓으로 상점에서 구매 · 슬롯이 가득 차면 폐기하거나 서랍 보관</small></div>
    <div class="dp-charm-list">
      ${cards || `<div class="dp-empty"><span>🪝</span><b>아직 유물이 없다</b><small>라운드를 끝내면 티켓이 생긴다 — 상점 탭에서 첫 유물을 사 보자</small></div>`}
    </div>
    <div class="dp-drawer-block">
      <div class="dp-pane-head"><b>서랍 <span class="tabular">${[0, 1, 2, 3].filter((i) => r.drawers[i] && r.drawers[i].length).length} / ${game.drawerUnlockedCount()}칸 해금</span></b><small>열쇠로 영구 해금(D5~D8 · 런당 1개 제한) · 라운드 중 접근 불가 · 서랍 속 시체 조각은 데드라인 종료 시 삭제</small></div>
      <div class="dp-drawer-grid">${drawerHtml}</div>
    </div>`;
}

function ensureAtmShell() {
  const el = $('#dpPaneAtm');
  if (!el) return null;
  if (el.dataset.built === '1') return el;
  el.dataset.built = '1';
  el.innerHTML = `
    <div class="dp-pane-head"><b>이자 ATM <span class="tabular" id="dpAtmRate">+7%</span></b><small>라운드 종료마다 예치금의 7%를 <b>현금</b>으로 지급 — 다시 입금해야 복리!</small></div>
    <div class="dp-atm-card">
      <div class="dp-atm-screen">
        <div class="dp-atm-line"><small>예치금</small><b class="tabular" id="dpAtmBig">0</b></div>
        <div class="dp-atm-line"><small>이번 라운드 이자 (현금)</small><b class="tabular dp-gold" id="dpAtmEst">+0</b></div>
        <div class="dp-atm-line"><small>보유 코인</small><b class="tabular" id="dpAtmCoins">0</b></div>
      </div>
      <div class="dp-atm-btns">
        <button type="button" class="dp-mini dp-mini-gold" data-atm="dep5">+1단위 입금 <small id="dpDepUnit">5%</small></button>
        <button type="button" class="dp-mini" data-atm="dep25">+25% 입금</button>
        <button type="button" class="dp-mini" data-atm="dep50">+50% 입금</button>
        <button type="button" class="dp-mini" data-atm="depmax">빚 한도까지</button>
        <button type="button" class="dp-mini dp-mini-ghost" data-atm="wd5">-1단위 출금</button>
        <button type="button" class="dp-mini dp-mini-ghost" data-atm="wd25">-25% 출금</button>
        <button type="button" class="dp-mini dp-mini-ghost" data-atm="wdmax">전액 출금</button>
      </div>
      <button type="button" class="dp-paydebt" id="dpPayDebt" data-atm="pay" disabled>
        <span>빚 조기 납부</span><small id="dpPaySmall">보유 + 예치 ≥ 목표</small>
      </button>
      <div class="dp-pack" id="dpPackBox"></div>
      <p class="dp-atm-note">입금은 <b>빚의 5% 단위</b>이며 예치금은 현재 빚을 넘을 수 없습니다. <b>예치금은 666 저주에도 안전</b>(보유 코인만 몰수). 납부 시 <b>예치금 → 보유 코인</b> 순서로 차감하고 초과분은 그대로 남습니다. 남은 라운드 1개당 티켓 +4.</p>
    </div>`;
  return el;
}

function renderAtmPane() {
  const el = ensureAtmShell();
  if (!el || !game.run) return;
  const r = game.run;
  const rate = game.effInterestRate();
  const est = game.interestEstimate();
  const payOk = ['playing', 'roundChoice', 'countdown'].includes(r.phase) && r.coins + r.atm >= r.debt;
  const canPay = !busy && payOk;
  const set = (sel, txt) => { const n = $(sel, el); if (n) n.textContent = txt; };
  set('#dpAtmRate', `+${rate}%`);
  set('#dpAtmBig', fmtNum(r.atm));
  set('#dpAtmEst', `+${fmtNum(est)}`);
  set('#dpAtmCoins', fmtNum(r.coins));
  const unit = game.depositUnit();
  const unitEl = $('#dpDepUnit', el); if (unitEl) unitEl.textContent = `${unit}코인`;
  const skipped = remainingRounds(r);
  const perTicket = r.card === 'M03' ? 2 : 4;
  set('#dpPaySmall', `보유 + 예치 ≥ 목표 ${fmtNum(r.debt)} · 조기 납부 시 티켓 +${skipped * perTicket} (남은 라운드 ${skipped})`);
  const pay = $('#dpPayDebt', el);
  if (pay) pay.disabled = !canPay;
  const dBtns = $$('[data-atm]', el).filter((b) => b.dataset.atm !== 'pay');
  for (const b of dBtns) {
    const a = b.dataset.atm;
    const maxed = r.atm >= r.debt;
    b.disabled = busy || (a.startsWith('dep') ? (r.coins <= 0 || maxed) : r.atm <= 0);
  }
  // v2.4: 메모리 팩 (서랍 #2 해금 · 보유 코인만으로 이번 빚 완납 가능 시)
  const packBox = $('#dpPackBox', el);
  if (packBox) {
    const ok = game.canMemoryPack();
    packBox.innerHTML = `<div class="dp-pack-head"><b>메모리 팩</b><small>서랍 #2 해금 후 · 코인+예치으로 이번 빚을 완납할 수 있을 때 — 슬롯을 돌리지 않고 다음 데드라인으로 넘어가며 아직 홀로가 아닌 기억 카드 팩을 받는다(이미 가진 비홀로 카드도 중복 가능 · 전 카드 홀로면 종료)${r.hard ? ' (하드 ×2)' : ''}</small></div>
      <button type="button" class="dp-mini dp-mini-gold dp-pack-btn" id="dpPackBtn" ${ok && !busy ? '' : 'disabled'}>${ok ? `메모리 팩 받기 (수락 ${r.packAccepted || 0}회${r.hard ? ' · 하드 ×2' : ''})` : '메모리 팩 — 조건 미충족'}</button>`;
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
    const kind = charmKind(def);
    const slotFull = kind !== 'instant' && r.charms.length >= r.slots;
    const canBuy = !sold && afford && !slotFull && !busy;
    const reason = sold ? '판매 완료' : !afford ? `티켓 부족 (${o.price}♣ 필요)` : slotFull ? '슬롯이 가득 찼다' : `${o.price}♣으로 구매`;
    const otr = o.trait && TRAITS[o.trait] ? `<span class="dp-trait t-${o.trait}" title="${esc(TRAITS[o.trait].desc)}">◈ ${esc(TRAITS[o.trait].name)}</span>` : '';
    return `<article class="dp-offer ${RARITY[def.rarity].cls} ${sold ? 'sold' : ''}" data-offer="${i}">
      <div class="dp-offer-glow" aria-hidden="true"></div>
      <div class="dp-offer-top"><div class="dp-offer-ic">${charmIconTag(def.id)}</div><div class="dp-offer-name"><b>${esc(def.name)}</b><small class="en">${esc(def.en)}</small><div>${rarityTag(def.rarity)}${kind === 'instant' ? '<span class="dp-rar r-instant">즉발 · 슬롯 0</span>' : kind === 'button' ? '<span class="dp-rar r-instant">버튼 · 충전형</span>' : ''}${otr}</div></div></div>
      <p class="dp-offer-desc">${esc(def.desc)}${o.trait && TRAITS[o.trait] ? `<br><b class="dp-trait-desc">◈ ${esc(TRAITS[o.trait].name)} — ${esc(TRAITS[o.trait].desc)}</b>` : ''}</p>
      <div class="dp-offer-tags">${(def.tags || []).map((t) => `<i>${esc(t)}</i>`).join('')}</div>
      <button type="button" class="dp-buy ${canBuy ? 'ready' : ''}" data-buy="${i}" ${canBuy ? '' : 'disabled'}>
        ${sold ? '판매 완료' : `<span>구매</span><b>${o.price === 0 ? '무료' : tk(o.price)}</b>`}
      </button>
      <small class="dp-offer-hint">${esc(reason)}</small>
    </article>`;
  }).join('');
  el.innerHTML = `
    <div class="dp-pane-head">
      <b>행운 유물 상점 <span class="tabular dp-tix">♣ ${fmtNum(r.tickets)}</span></b>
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
  if (flashCut) return;                 // v2.4.1: 화면 번쩍임 감소 ON 이면 흔들림 생략
  const app = $('#dpApp');
  if (!app) return;
  app.classList.remove('dp-shake');
  void app.offsetWidth;
  app.classList.add('dp-shake');
  setTimeout(() => app.classList.remove('dp-shake'), 460);
}

function startSpinTicks(totalMs) {
  // v2.2 (#40793): 릴 회전 '탁탁탁' — 경쾌한 CC0 클릭 2종 교차, 점점 느려지며 간격·볼륨 자연 감쇠
  stopSpinTicks();
  const t0 = performance.now();
  let n = 0;
  const step = () => {
    const p = Math.min(1, (performance.now() - t0) / Math.max(120, totalMs));
    if (p >= 1) { tickTimer = null; return; }
    const k = (n++ % 2) ? 'reelTick2' : 'reelTick';
    // v2.3.2 (#41439): 빠르고 경쾌한 기계식 라치 연타 — 0.94~1.08 미세 피치 변조로 단조로움 제거
    const mod = 0.94 + ((n % 5) * 0.035);
    audio.play(k, { rate: (1.06 - p * 0.16) * mod, vol: 0.62 - p * 0.24 });
    const interval = 52 + p * p * 230;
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

// ── v2.1 CC0 실녹음 단계별 효과음 (#40136 · #40147) ─────────────────────────
function playReelStopSfx(c) {
  // v3.0.0: 레이어링(기계 릴 정지 + 탁 + 저역 펀치 + 금속 잔향) · 1→5 피치/강도 상승 · 5번째 묵직한 스냅
  audio.layered('reelStop', { step: (c | 0) + 1 });
}
function playPatternHitSfx(i, n) {
  // v2.3.2 (#41448): 콤보 단계별 피치 상승(+0.06/step) + 짧은 ding/coin_drop 적증 (고배당일수록 두껍고 찰지게)
  const step = Math.min(7, i);
  const rate = 1.0 + step * 0.06;
  audio.coin(i, { vol: 0.72 + step * 0.02, rate });
  audio.play('ding4', { vol: 0.5, rate: 1.05 + step * 0.05, delay: 4 });
  audio.play('coinDrop', { vol: 0.5, rate: 1.0 + step * 0.05, delay: 16 });
  if (i === 0) audio.play('ding1', { vol: 0.74, rate });
  else if (i === 1) { audio.play('ding2', { vol: 0.8, rate }); audio.play('chime', { vol: 0.66, rate }); }
  else if (i <= 3) { audio.play('bell', { vol: 0.78, rate }); audio.coin(i + 2, { vol: 0.66, rate: 1.05 }); audio.play('chime', { vol: 0.68, rate }); }
  else { audio.play('bell2', { vol: 0.84, rate }); audio.play('coinGold', { vol: 0.82, rate }); audio.coin(i + 1, { vol: 0.68, rate: 1.1 }); }
}
function playWinTierSfx(hits, res) {
  const n = hits.length;
  const jp = hits.some((h) => h.id === 'jackpot');
  const x10 = res.comboMult > 1 || jp || n >= 5 || hits.some((h) => h.size >= 10);
  // v3.0.0 레이어링 — T1 소 / T2 중 / T3 JACKPOT(고배율) / T4 메가: 확실히 다른 에너지 + 저역 펀치 + BGM 덕킹
  if (n === 1 && !x10) { audio.layered('winSmall'); return; }
  if (n === 2 && !x10) { audio.layered('winMedium', { step: 0 }); return; }
  if (!x10 && n >= 3 && n < 5) { audio.layered('winMedium', { step: 3 }); audio.play('ding3', { vol: 0.6, delay: 90 }); return; }
  if (jp || (x10 && n < 5)) { audio.layered('winBig'); return; }
  // T4 끝장난 잭팟
  audio.layered('winMega');
}

function reelsRect() {
  try {
    if (room && roomReady && room.screenQuad) {
      const q = room.screenQuad();
      if (q && q.length === 4 && isFinite(q[0].x) && q[1].x - q[0].x > 60) {
        return { x: q[0].x, y: q[0].y, width: q[1].x - q[0].x, height: q[3].y - q[0].y };
      }
    }
  } catch (_) {}
  const w = innerWidth, h = innerHeight;
  return { x: w * 0.3, y: h * 0.34, width: w * 0.4, height: h * 0.3 };
}
function showMegaText(title, amt, opts = {}) {
  const root = $('#dpMega'); if (!root) return;
  root.hidden = false;
  root.classList.remove('slam', 'red', 'pulse', 'final');
  const box = $('#dpMegaBox'), fin = $('#dpMegaFinal');
  if (fin) fin.hidden = true;
  if (box) box.hidden = false;
  const t = $('#dpMegaTitle'), a = $('#dpMegaAmt');
  if (t) t.textContent = title;
  if (a) a.textContent = amt;
  if (opts.red) root.classList.add('red');
  void root.offsetWidth;
  root.classList.add('slam');
  if (opts.pulse) root.classList.add('pulse');
}
function showMegaFinal(total) {
  const root = $('#dpMega'); if (!root) return;
  root.hidden = false;
  root.classList.remove('slam', 'red', 'pulse'); root.classList.add('final');
  const box = $('#dpMegaBox'), fin = $('#dpMegaFinal');
  if (box) box.hidden = true;
  if (fin) fin.hidden = false;
  const a = $('#dpMegaFinalAmt'); if (a) a.textContent = `+${fmtBig(total)}`;
  void root.offsetWidth;
}
function hideMega() {
  const root = $('#dpMega'); if (!root) return;
  root.hidden = true; root.classList.remove('slam', 'red', 'pulse', 'final');
  const box = $('#dpMegaBox'), fin = $('#dpMegaFinal');
  if (box) box.hidden = false; if (fin) fin.hidden = true;
}
function megaLowQ() { try { return !!(room && roomReady && room.quality && room.quality() <= 1); } catch (_) { return false; } }
function megaDemo(stage) {
  // QA 스크린샷용: 스테이지를 고정 재현 (pin 상태에서 수동 step)
  if (!fx) return false;
  const rect = reelsRect();
  if (stage === 'reset') { fx.pin(false); fx.clear(); hideMega(); if (room && roomReady) room.megaReset(); return true; }
  fx.setLowQ(megaLowQ()); fx.pin(true); fx.clear(); hideMega(); if (room && roomReady) room.megaReset();
  if (stage === 1) {
    for (let k = 0; k < 4; k++) { fx.splash(rect, 1, k + (k >= 2 ? 1 : 0), { stars: 8, n: 9 }); fx.step(0.05); }
    if (room && roomReady) room.mega(0.25, 0.1);
    fx.step(0.1);
  } else if (stage === 2) {
    for (let k = 0; k < 12; k++) fx.splash(rect, (k % 3), (k * 2) % 5, { big: true, stars: 9, n: 10 });
    fx.shapeFlash(rect, 'triangle'); fx.speedLines(0.7);
    for (let k = 0; k < 20; k++) fx.splash(rect, k % 3, (k * 3) % 5, { stars: 5, n: 4 });
    if (room && roomReady) room.mega(1.35, 0.9);
    fx.step(0.14);
  } else if (stage === 3) {
    for (let k = 0; k < 16; k++) fx.splash(rect, k % 3, (k * 2) % 5, { big: true, stars: 9, n: 10 });
    fx.burstOut(rect, 34); fx.speedLines(1.3); fx.confetti(100, 'burst');
    if (room && roomReady) room.mega(1.55, 1.2);
    showMegaText('끝장난 잭팟 ×6', '+1.1901E+013', { red: true, pulse: true });
    fx.step(0.12);
  } else if (stage === 4) {
    for (let k = 0; k < 20; k++) fx.splash(rect, k % 3, (k * 3) % 5, { big: true, stars: 10, n: 12 });
    fx.burstOut(rect, 40); fx.speedLines(1.6); fx.confetti(140, 'burst');
    if (room && roomReady) room.mega(1.6, 1.25);
    showMegaText('끝장난 잭팟 ×12', '+1.19E+015', { red: true, pulse: true });
    fx.step(0.22);
  } else if (stage === 5) {
    fx.confetti(80, 'burst'); fx.confetti(90, 'paper'); fx.speedLines(0.6);
    if (room && roomReady) room.mega(0.7, 0.1);
    showMegaFinal(425920000000000);
    fx.step(0.9);
  }
  if (fx.ctx) fx.draw();
  return fx.stats();
}

// v2.3(#41114): 4단계 티어 — T4(종결 메가)만 풀 연출. T1/T2/T3 는 절제.
function megaTierOf(res) {
  const hits = res.hits || []; const n = hits.length; const cm = res.comboMult || 1;
  const r = game.run; const debt = Math.max(1, r ? r.debt : 1); const total = res.total || 0;
  // T4 — 전체(15칸) 매치 OR ×10 이상 + 5연쇄 이상 시너지 OR 데드라인 ×10 이상 + 5연쇄
  if (hits.some((h) => h.id === 'jackpot') || (cm >= 10 && n >= 5) || (total >= debt * 10 && n >= 5)) return 4;
  // T3 — 5+패턴 또는 데드라인 ×5 이상 또는 콤보 ×5
  if (n >= 5 || cm >= 5 || total >= debt * 5) return 3;
  // T2 — 3~4패턴 또는 데드라인 ×1.5 이상
  if (n >= 3 || total >= debt * 1.5) return 2;
  // T1 — 일반 1~2패턴
  return 1;
}

async function playResultSequence(res) {
  if (screenState !== 'room') return;                 // v2.3.2: 홈으로 나간 뒤 스핀 연출·효과음이 뒤이어 터지지 않게
  const r = game.run;
  if (res.spark) {
    audio.play('tick', { rate: 1.6, vol: 0.5 });
    // v2.5.1 (P2-6): 레버 3D 스파크 + 작은 알림음 (ILS/OLS/천장 = res.spark일 때만 · Base Luck 보너스 제외)
    try { if (room && roomReady && room.luckSpark) room.luckSpark(); } catch (_) {}
    audio.play('ding2', { vol: 0.34, delay: 40, rate: 1.5 });
  }
  updateLuckBadge(res.luck, res.spark || res.luck >= 7);
  if (!res.curse && res.luck >= 15) subtitle('Luck 15 달성 — 확정 잭팟!', { tone: 'gold', hold: 2400 });
  else if (!res.curse && res.spark && res.luck > 0) subtitle(`자연 행운 ${res.luck >= 7 ? 'OLS' : 'ILS'} 발동 — 같은 심볼 ${res.luck}개 강제 일치`, { tone: 'green', hold: 2200 });

  if (res.curse) {
    // 666 — 흑금 해골 살라자르 + 청동 우상, 붉은 조명
    if (room && roomReady) { try { room.focus('curse'); room.curse(true); } catch (_) {} }
    reels.highlight(res.curseCells, { color: '#ff2a3c', dim: true, persist: true });
    reels.burstCells(res.curseCells, 8, { kinds: ['ember', 'spark'], color: '#ff3349' });
    audio.play('alarm', { vol: 0.72 });
    audio.play('buzz', { vol: 0.66, delay: 140 });
    shake();
    showJackpotBurst('666');
    setSlotWin('666!', 'red', 2400); setSlotLed('666!', 'red');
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
    audio.play('chime', { vol: 0.8 });
    audio.play('bell', { vol: 0.76, delay: 90 });
    showJackpotBurst('999');
    setSlotWin('999!', 'gold', 1600); setSlotLed(`+${fmtNum(res.sacredBonus)}`, 'gold');
    subtitle(`성역 발동 — 666이 999로 뒤집혔다! +${fmtNum(res.sacredBonus)}`, { tone: 'gold', hold: 3000 });
    toast(`성역 발동 — 666이 999로 뒤집혔다 · +${fmtNum(res.sacredBonus)}`, 'gold');
    await sleep(520 * speed);
  }

  if (res.negated) {
    subtitle(`${res.negateBy} — 666 저주 방어! 붉은 6이 일반 심볼로 치환됐다`, { tone: 'gold', hold: 2200 });
    toast(`${res.negateBy} · 저주 방어 — 일반 심볼로 변환`, 'gold');
  } else if (!res.curse && !res.sacred999 && (res.sixType === 'double' || res.sixType === 'single')) {
    subtitle(res.sixType === 'double' ? '66 — 붉은 6 두 칸이 끼어들었다' : '6 — 붉은 6 한 칸이 끼어들었다', { tone: 'red', hold: 1400 });
    if (res.sixCells && res.sixCells.length) reels.highlight(res.sixCells, { color: '#ff2a3c', dim: true, persist: true });
  }
  const hits = res.hits || [];
  const pl = $('#dpPatternList');
  if (pl) pl.innerHTML = '';
  if (!hits.length) {
    audio.play('lose', { vol: 0.7 });
    setWinAmount('MISS');
    setSlotWin('MISS', 'gold', 800); setSlotLed('MISS', 'gold');
    if (pl) pl.innerHTML = `<span class="dp-pat-empty">꽝… ${r.blankStreak >= 3 && !game.has('black_curtain') ? `천장까지 ${blankStreakToPity(r)}스핀` : '다음 스핀을 노려라'}</span>`;
    updateLuckBadge(0, false);
    await sleep(420 * speed);
    showTriggers(res.triggers);
    return;
  }

  // v2.3(#41114): 4단계 티어 — T4(전체 15칸 / ×10+5연쇄)만 폭죽·스피드라인·방 플래시·피날레
  const tier = megaTierOf(res);
  const isMega = tier >= 4;
  const fxRect = tier >= 2 ? reelsRect() : null;
  if (tier >= 2 && fx) { fx.setLowQ(megaLowQ()); fx.clear(); }
  // v2.3: 잭팟·대량 패턴 예고 정적 350ms (원작 dramatic pause)
  if (hits.some((h) => h.id === 'jackpot') || hits.length >= 5) {
    subtitle(hits.some((h) => h.id === 'jackpot') ? '잭팟 — …' : `${hits.length}패턴 동시 발동!`, { tone: 'gold', hold: 900 });
    await sleep(350 * speed);
  }
  let shown = 0;
  const revealT0 = performance.now();
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    reels.highlight(h.cells, { color: h.retrig ? '#8be3ff' : h.id === 'jackpot' ? '#fff0a8' : '#ffd15c', dim: true, persist: true });
    reels.burstCells(h.cells, h.id === 'jackpot' ? 20 : Math.min(16, 4 + h.size), {});
    playPatternHitSfx(i, hits.length);
    addPatternChip(h, i);
    if (h.id === 'jackpot' || h.size >= 7) { shake(); }
    if (h.id === 'jackpot') {
      const jpCount = (game.recjackpot = (game.recjackpot || 0) + 1);
      const names = ['JACKPOT', 'SUPER JACKPOT', 'MEGA JACKPOT', 'ULTRA JACKPOT', 'ULTIMATE JACKPOT'];
      showJackpotBurst(names[Math.min(names.length - 1, jpCount - 1)]);
      setSlotWin('JACKPOT!', 'gold', 2200); setSlotLed('JACKPOT!', 'gold');
      subtitle(`${names[Math.min(names.length - 1, jpCount - 1)]} — 15칸 전체 ${SYMB[h.symbol] ? SYMB[h.symbol].name : ''} · 패턴 ×10!`, { tone: 'gold', hold: 2600 });
      audio.play('jackpot', { vol: 0.9 });
      audio.play('metalRing', { vol: 0.66, delay: 140 });
      audio.play('bell2', { vol: 0.76, delay: 320 });
      setTimeout(() => reels.fountain(60), 220);
      setTimeout(() => { if (room && roomReady) room.burstCoins(86, 1.1); }, 120);
    }
    const prev = shown;
    shown += h.score;
    setWinAmount(`+${fmtNum(shown)}`, 'lit');
    setSlotWin(`+${fmtNum(h.score)}`, 'gold', 780); setSlotLed(shown >= 1e9 ? `+${fmtBig(shown)}` : `+${fmtNum(h.score)}`, 'gold');
    if (tier >= 2 && fx) {
      // T2: CRT 안 노란 원/핑크 별 소량 · T3: + 굵은 도형 플래시 + 별 몇 개 3D 튀어나옴 + 베젤 네온(방 플래시 X) · T4: 전부
      const isHuge = h.size >= 7 || h.id === 'x' || h.id === 'mtn' || h.id === 'valley' || h.id === 'eye' || h.id === 'jackpot';
      try {
        const sN = tier === 2 ? 4 + Math.min(4, h.size) : 7 + Math.min(8, h.size);
        const sStars = tier === 2 ? 3 + Math.min(3, h.size) : 4 + Math.min(8, h.size);
        for (let ci = 0; ci < h.cells.length && ci < 12; ci++) fx.splash(fxRect, Math.floor(h.cells[ci] / 5), h.cells[ci] % 5, { big: tier >= 3 && isHuge, stars: sStars, n: sN });
        if (tier >= 3 && isHuge) fx.shapeFlash(fxRect, h.id === 'jackpot' ? 'star' : h.id === 'x' ? 'x' : h.size >= 8 ? 'star' : 'triangle');
        if (tier >= 3) fx.burstOut(fxRect, tier >= 4 ? 8 + i * 3 : 2 + (i % 2));        // T3: 별 몇 개 / T4: 점점 늘어남
        if (tier >= 4 && i >= 2) fx.speedLines(0.5 + i * 0.09);
        if (tier >= 4 && i >= 3) fx.confetti(24 + i * 8, 'burst');
        if (tier >= 4 && i >= 4) showMegaText(`끝장난 잭팟 ×${Math.min(99, hits.length + (res.comboMult > 1 ? Math.round(res.comboMult) : 0))}`, `+${fmtBig(shown)}`, { red: i >= 5 || res.comboMult >= 5, pulse: i >= hits.length - 2 });
        // T3·T4: 슬롯 베젤 노란 네온 발광 (T3 는 베젤만, 방 전체 플래시는 T4 에서)
        if (tier >= 3 && room && roomReady) {
          if (tier >= 4) room.mega(Math.min(1.2, 0.18 + (i + 1) / hits.length * 0.75), fl(Math.min(0.9, 0.12 + (i + 1) / hits.length * 0.42)));
          else room.mega(Math.min(0.8, 0.30 + (i + 1) / hits.length * 0.42), 0.0);
        }
        if (tier >= 3) {
          audio.play('combo', { vol: tier >= 4 ? 0.36 : 0.26, rate: 1 + Math.min(0.5, i * 0.05) });
          if (tier >= 4 && i % 2 === 0) audio.play('bell2', { vol: 0.32, delay: 40, rate: 1.05 + i * 0.04 });
        }
      } catch (_) {}
    }
    // v2.3: 작은 값 → 가장 큰 값(오름차순) · 1~4번째 300ms · 5~8번째 160ms · 9+ 90ms · 총 2.4s 상한
    const gap = i < 4 ? 300 : i < 8 ? 160 : 90;
    if (speed >= 0.3 && performance.now() - revealT0 < 2400 * speed) await sleep(gap * speed);
  }
  if (tier === 3) {
    // T3 대박: 베젤 네온 + 별 몇 개 (스피드라인·콘페티·방 플래시·대형 텍스트 없음)
    try {
      if (room && roomReady) { room.mega(0.9, 0.0); room.burstCoins(48, 1.0); }
      if (fx) fx.burstOut(fxRect, 12);
      audio.play('metalRing', { vol: 0.3, delay: 40 });
    } catch (_) {}
  }
  if (tier >= 4) {
    // ③④ T4 종결 메가 잭팟 폭발 → 피날레 착지 (오직 T4 만)
    try {
      reels.fountain(80, { color: '#ffe14d' });
      if (fx) { fx.speedLines(1.5); fx.confetti(120, 'burst'); fx.burstOut(fxRect, 42); fx.confetti(80, 'paper'); }
      if (room && roomReady) { room.mega(1.5, fl(1.1)); room.burstCoins(110, 1.35); }
      showMegaText(`끝장난 잭팟 ×${Math.max(5, hits.length)}${res.comboMult > 1 ? ` · ×${res.comboMult}` : ''}`, `+${fmtBig(res.total)}`, { red: true, pulse: true });
      audio.play('fanfare', { vol: 1.0 });
      audio.play('jackpot', { vol: 0.86, delay: 120 });
      audio.play('impact', { vol: 0.92, delay: 24 });
      audio.play('bell2', { vol: 0.86, rate: 1.1, delay: 90 });
      for (let k = 0; k < 7; k++) audio.play('ding2', { vol: 0.72, rate: 1 + k * 0.06, delay: 50 + k * 55 });
      audio.play('coinSplash', { vol: 0.86, delay: 110 });
      audio.play('coinSplash', { vol: 0.78, delay: 260 });
      audio.play('coinSplash', { vol: 0.7, delay: 410 });
      audio.play('cashSack', { vol: 0.86, delay: 330 });
      audio.play('chime', { vol: 0.78, delay: 480 });
      audio.cascade(0, { count: 16, gap: 46, vol: 0.68, rate: 1.0 });
      shake();
      setSlotLed(`+${fmtBig(res.total)}`, 'gold');
    } catch (_) {}
    await sleep(520 * speed);
    try {
      showMegaFinal(res.total);
      if (fx) { fx.confetti(70, 'paper'); fx.speedLines(0.7); }
      audio.play('coinGold', { vol: 0.5, delay: 60 });
    } catch (_) {}
    await sleep(980 * speed);
    try { hideMega(); } catch (_) {}
  }
  const allCells = Array.from(new Set(hits.flatMap((h) => h.cells)));
  reels.highlight(allCells, { color: res.comboMult > 1 ? '#ffe9a8' : '#ffd15c', dim: true, persist: true });
  reels.fountain(Math.min(90, 24 + hits.length * 8));
  audio.play('chime', { vol: 0.74 });
  const bigWin = res.comboMult > 1 || hits.length >= 2 || hits.some((h) => h.size >= 5);
  if (bigWin) {
    const count = res.comboMult > 1 ? 96 : hits.some((h) => h.id === 'jackpot') ? 72 : 46;
    if (room && roomReady) room.burstCoins(count, res.comboMult > 1 ? 1.2 : 1.0);
  }
  playWinTierSfx(hits, res);
  setSlotLed(`+${fmtNum(res.total)}`, 'gold');
  if (res.comboMult > 1) {
    setWinAmount(`+${fmtNum(res.total)} ×${res.comboMult}`, 'lit combo');
    setSlotWin(`×${res.comboMult}!`, 'gold', 1700);
    subtitle(`콤보 ×${res.comboMult} — ${hits.length}패턴 동시 발동! 최종 +${fmtNum(res.total)}`, { tone: 'gold', hold: 2600 });
    shake();
    audio.play('fx', { vol: 0.78, delay: 80 });
  } else {
    setWinAmount(`+${fmtNum(res.total)}`, 'lit');
    setSlotWin(`+${fmtNum(res.total)}`, 'gold', 1500);
    if (res.total >= 500) { audio.play('rise', { vol: 0.78 }); }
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

// ── v2.2 자동 시선 투어 (§4.3 A~G) — 머리를 강제로 돌려 연출 순서를 보여준다 ──────────
let tourActive = false, tourTimers = [], tourSkipFn = null, tourSeq = 0;
function tourCancel() {
  tourActive = false; tourSkipFn = null; tourSeq++;
  for (const id of tourTimers) clearTimeout(id);
  tourTimers = [];
}
function tourRun(steps, opts = {}) {
  tourCancel();
  tourActive = true;
  const seq = tourSeq;
  const sp = Math.max(0.02, speed);
  let last = 0;
  for (const st of steps) {
    last = Math.max(last, st.at);
    tourTimers.push(setTimeout(() => { if (seq !== tourSeq) return; try { st.fn(); } catch (_) {} }, Math.round(st.at * sp)));
  }
  if (opts.until) last = Math.max(last, opts.until);
  tourTimers.push(setTimeout(() => {
    if (seq !== tourSeq) return;
    tourActive = false; tourSkipFn = null;
    if (opts.done) { try { opts.done(); } catch (_) {} }
  }, Math.round(last * sp)));
  return last;
}
function tourSkip() {
  if (!tourActive) return false;
  const fn = tourSkipFn;
  tourCancel();
  busy = false;
  try { fn && fn(); } catch (_) {}
  return true;
}
function tourState() { return { active: tourActive, busy }; }

// ── 유물 상점 3D 블랙 툴팁 (IMG_8849 — 순수 블랙 + 노란 테두리 + 구매: N) ─────────────
function shopTipEl() { return $('#dpShopTip'); }
function updateShopTip(id, x, y) {
  const el = shopTipEl(); if (!el) return;
  const r = game.run;
  if (!r || !id || id.indexOf('charm') !== 0) { if (!el.hidden) el.hidden = true; shopSel = -1; updateBuyNow(); return; }
  const i = parseInt(id.slice(5), 10);
  const off = (r.shopOffers || [])[i];
  const def = off && CHARM[off.id];
  if (!def) { el.hidden = true; return; }
  shopSel = i;
  try { if (room && roomReady && room.setShopSel) room.setShopSel(i); } catch (_) {}
  const sold = !!off.sold;
  const afford = r.tickets >= off.price;
  const kind0 = charmKind(def);
  const slotFull = kind0 !== 'instant' && r.charms.length >= r.slots;
  const rar = RARITY[def.rarity] || RARITY.normal;
  const priceTxt = sold ? '판매 완료' : !afford ? `티켓 부족 (${tk(off.price)} 필요)` : slotFull ? '유물 슬롯 가득 참' : `구매: ${off.price === 0 ? '무료' : tk(off.price)}`;
  const otr = off.trait && TRAITS[off.trait] ? `<div class="dst-trait">◈ ${esc(TRAITS[off.trait].name)} — ${esc(TRAITS[off.trait].desc)}</div>` : '';
  el.innerHTML = `<div class="dst-top">${charmIconTag(def.id, 'dst-ic')}<i class="dst-rar ${rar.cls}">${rar.label}</i><b>${esc(def.name)}</b><small class="en">${esc(def.en)}</small></div>
    <p class="dst-desc">${esc(def.desc)}</p>
    ${otr}
    <div class="dst-tags">${(def.tags || []).map((t) => `<i>${esc(t)}</i>`).join('')}</div>
    <div class="dst-state"><span>보유 티켓 <b>${tk(fmtNum(r.tickets))}</b>${!sold && off.price > 0 ? ` → <b class="${r.tickets - off.price < 0 ? 'no' : 'ok'}">${r.tickets - off.price < 0 ? '부족' : tk(fmtNum(r.tickets - off.price))}</b>` : ''}</span><span>유물 슬롯 <b>${r.charms.length}/${r.slots}</b>${!sold ? (kind0 === 'instant' ? ' (즉발 · 슬롯 0)' : slotFull ? ' <b class="no">가득 참</b>' : ` → <b class="ok">${r.charms.length + 1}/${r.slots}</b>`) : ''}</span></div>
    <div class="dst-buy ${sold ? 'off' : afford && !slotFull ? 'ok' : 'no'}">${priceTxt}</div>`;
  el.hidden = false;
  const pad = 14; const w = el.offsetWidth || 260, h = el.offsetHeight || 130;
  const vw = window.innerWidth, vh = window.innerHeight;
  // #41033: 진열장을 가리지 않게 — 진열장 머리 위 중앙에 띄운다
  let px = x + 18, py = y + 14;
  try {
    if (room && roomReady && room.dbgProject) {
      const p = room.dbgProject(-1.25, 0.98, 0.47);
      if (p && isFinite(p[0]) && isFinite(p[1])) {
        px = p[0] - w / 2;
        py = p[1] - h - 10;
        if (py < 86) py = 86;
      }
    }
  } catch (_) {}
  if (px + w + pad > vw) px = vw - w - pad;
  if (px < pad) px = pad; if (py < pad) py = pad; if (py + h > vh - pad) py = vh - h - pad;
  el.style.left = Math.round(px) + 'px'; el.style.top = Math.round(py) + 'px';
  try { updateBuyNow(); } catch (_) {}
}
function hideShopTip() { const el = shopTipEl(); if (el && !el.hidden) el.hidden = true; shopSel = -1; try { if (room && roomReady && room.setShopSel) room.setShopSel(-1); } catch (_) {} updateBuyNow(); }
// v2.4.2 (#42001): 스핀 비용 차감 순간 HUD 코인 옆에 -NΦ 플로팅 피드백
let coinDeltaTimer = 0;
function showCoinDelta(n) {
  // v3.0.0: HUD '보유 Φ' 옆에 +N Φ / −N Φ 팝업 플래시
  if (!n) return;
  const el = $('#dpCoinDelta'); if (!el) return;
  el.textContent = (n > 0 ? '+' : '−') + fmtNum(Math.abs(n)) + ' Φ';
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  if (coinDeltaTimer) clearTimeout(coinDeltaTimer);
  coinDeltaTimer = setTimeout(() => { try { el.classList.remove('show'); } catch (_) {} }, 1500);
}
function updateBuyNow() {
  const el = $('#dpBuyNow'); if (!el) return;
  const hideBuy = () => { el.hidden = true; document.body.classList.remove('dp-buy-on'); };
  const r = game.run;
  if (!r || screenState !== 'room') { hideBuy(); return; }
  const fz = room && roomReady ? room.state().focus : '';
  const inShop = fz === 'shop' || (sidebarOpen && activeTab === 'shop' && fz === 'shop');
  if (!inShop || modalKind) { hideBuy(); return; }
  const offers = r.shopOffers || [];
  let idx = shopSel;
  if (idx < 0 || !offers[idx] || offers[idx].sold) idx = offers.findIndex((o) => o && !o.sold);
  if (idx < 0 || !offers[idx]) { hideBuy(); return; }
  const off = offers[idx]; const def = CHARM[off.id]; if (!def) { hideBuy(); return; }
  const kind = charmKind(def);
  const slotFull = kind !== 'instant' && r.charms.length >= r.slots;
  const afford = r.tickets >= off.price;
  const can = afford && !slotFull && !busy;
  el.hidden = false;
  document.body.classList.toggle('dp-buy-on', true);     // v2.3.2: 모바일에서 구매 버튼과 자막 힌트 겹침 방지
  el.classList.toggle('ready', can);
  el.dataset.idx = String(idx);
  el.innerHTML = `<span>${off.sold ? '판매 완료' : `구매: ${off.price === 0 ? '무료' : tk(off.price)}`}</span><small>${def.name}${off.trait && TRAITS[off.trait] ? ` · ◈${TRAITS[off.trait].name}` : ''}${!afford ? ' · 티켓 부족' : slotFull ? ' · 슬롯 가득' : ''}</small>`;
}

// v2.4.2: 시점(focus)이 바뀌면 상점 툴팁·구매 버튼·조준 배지가 따라 사라진다 (ATM 뷰 '구매: 3T' 잔류 버그 완치)
function syncViewOverlays() {
  if (screenState !== 'room' || !room || !roomReady || modalKind) { hideShopTip(); updateShopReroll(); return; }
  const fz = room.state().focus || '';
  if (fz !== 'shop') {
    const tip = $('#dpShopTip');
    if (tip && !tip.hidden) tip.hidden = true;
    shopSel = -1;
    try { if (room.setShopSel) room.setShopSel(-1); } catch (_) {}
  }
  updateBuyNow();
  updateShopReroll();
}
// v2.4.2 (#42045): 상점 뷰 리롤 버튼 — 진열장 바로 아래 1탭 (≥40px)
function updateShopReroll() {
  const el = $('#dpShopReroll'); if (!el) return;
  const r = game.run; const fz = room && roomReady ? room.state().focus : '';
  const inShop = !!(r && screenState === 'room' && fz === 'shop' && !modalKind);
  if (!inShop) { el.hidden = true; return; }
  const freeN = r.freeRestocks || 0; const cost = game.restockCost();
  const can = !busy && (freeN > 0 || r.coins >= cost);
  el.hidden = false; el.disabled = !can;
  el.classList.toggle('free', freeN > 0);
  el.innerHTML = freeN > 0 ? `<span>무료 리롤 <b>×${freeN}</b></span>` : `<span>리롤 <b>${fmtNum(cost)}Φ</b></span>`;
}

// ── main actions ─────────────────────────────────────────────────────────────
function startRound(mode) {
  if (busy || introActive) return;
  if (roundSummary && roundSummary.open) dismissRoundSummary(true);   // v2.4.2: 정산 카드가 떠 있으면 먼저 닫고 시작
  const res = game.startRound(mode);
  if (res && res.error) {
    if (res.error === 'NO_COINS') toast('코인이 부족하다 — 최후의 무료 스핀을 쓰라', 'red');
    else if (res.error === 'NOT_NEEDED') toast('코인이 충분하다 — 7 / 3 SPINS 를 골라라');
    return;
  }
  roundCostSum = res.upfront || 0;   // v2.5.0 (#42389): 선불 레버 비용 — 정산 카드 '레버 비용(선불)'
  if ((res.upfront || 0) > 0) { showCoinDelta(-res.upfront); toast(`레버 비용 ${fmtNum(res.upfront)}Φ 선불 결제`, 'gold'); }
  audio.play('mech', { vol: 0.72 });
  audio.play('leverClack2', { vol: 0.74, delay: 70 });
  audio.play('leverPull2', { vol: 0.72, delay: 10 });
  // §4.3 G. 라운드 시작 — 슬롯 화면에서 레버를 당긴다
  if (room && roomReady) { try { room.focus('slot'); } catch (_) {} }
  slotUi.mode = 'reels'; slotUi.win = null; slotUi.hover = 0;
  setSlotLed('+0', 'gold');
  const label = res.under ? `언더스핀 ${res.spins} SPINS` : mode === 'fewer' ? '3 SPINS' : mode === 'free' ? '무료 1 SPIN' : '7 SPINS';
  const upTxt = (res.upfront || 0) > 0 ? `한 번에 ${fmtNum(res.upfront)}Φ 선불 결제${res.springSave ? ' (풀린 태엽 코일 -' + fmtNum(res.springSave) + 'Φ)' : ''} · ` : '';
  subtitle(res.under ? `${upTxt}${label} — 코인 부족으로 자동 축소 · 완료 티켓 +1 (남은 스핀 ${res.spins})` : `${upTxt}${label} — 슬롯머신을 눌러 레버를 당겨라 (남은 스핀 ${res.spins})`, { tone: 'gold', hold: 2600 });
  if (res.under) toast(`코인 부족 — 언더스핀 ${res.spins}회로 자동 시작`, 'gold');
  renderAll(); refreshSlotScreen(); updateSlotHitOverlay(); save();
}

async function doSpin() {
  if (busy) return;
  if (room && roomReady && screenState === 'room' && room.state().focus !== 'slot') { room.focus('slot'); syncFocusUi('slot'); return; }   // v2.5.0: 레버는 슬롯 정면 줌인에서만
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
  // v2.5.0 (#42389): 스핀 자체는 0Φ — 선불 결제이므로 여기서 코인 차감/플로팅 없음
  animState = 'spinning';
  slotUi.win = null; slotUi.mode = 'reels';
  setSlotLed('SPIN', 'gold');
  // v2.3.2 (#41439): 레버 당김 = lever_pull + leverClack + 짧은 mech 기어 찰칵 (묵직하게 3중 적층)
  audio.layered('leverPull');   // v3.0.0: 당김→홀드→스프링 복귀 3단 레이어링
  if (room && roomReady) { try { room.focus('slot'); room.leverPull(); } catch (_) {} }
  const spinDurMs = (0.95 + 0.16 * 4) * 1000 * speed;
  startSpinTicks(spinDurMs + 40);
  renderHud(); renderCharmButtons(); renderSide(); save();

  if (room && roomReady) room.setReelsSpinning(true);
  const slowSix = !!(res.curse || res.sacred999 || res.sixType === 'double' || res.sixType === 'single');
  await reels.spinTo(res.grid, { duration: 0.95 * speed, stagger: 0.16 * speed, slowSix });
  stopSpinTicks();
  refreshSlotScreen();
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
    // v2.4.2 (#42020): 마지막 스핀 연출 종료 후 약 1초(1× 기준) 뒤 자동 정산 요약으로 전환
    await sleep(1000 * speed);
    if (!busy && game.run.phase === 'playing' && game.run.spinsLeft <= 0) await finishRound();
  }
}

async function finishRound() {
  if (busy) return;
  busy = true;
  const r = game.run;
  try { logEvent('round_end', `기한 #${r.deadlineIdx} 라운드 ${r.round} 종료 · 획득 ${fmtNum(r.roundEarned || 0)}Φ`, { deadline: r.deadlineIdx, round: r.round, delta: Math.round(r.roundEarned || 0), coins: Math.round(r.coins) }); } catch (_) {}
  const pre = { round: r.round, roundsTotal: r.roundsTotal, dl: r.deadlineIdx, won: Math.max(0, r.roundEarned || 0), cost: Math.max(roundCostSum, r.roundSpinCostPaid || 0), rate: game.effInterestRate() };
  const out = game.endRound();
  if (out && out.error) { busy = false; return; }
  busy = false;
  roundCostSum = 0;
  renderAll();
  save();
  if (out.interest > 0) {
    audio.play('coinGold', { vol: 0.78 });
    try { if (room && roomReady && room.dispenseAtm) room.dispenseAtm(out.interest); } catch (_) {}
  }
  const post = game.run;
  const sum = { round: pre.round, roundsTotal: pre.roundsTotal, deadline: pre.dl, won: pre.won, cost: pre.cost, net: pre.won - pre.cost, interest: out.interest || 0, rate: pre.rate, ticket: out.ticket || 0, coins: post.coins, atm: post.atm, debt: post.debt, canPay: post.coins + post.atm >= post.debt, last: out.type !== 'roundEnd', type: out.type };
  if (out.type === 'roundEnd') {
    setSlotLed(`+${out.ticket}♣`, 'green'); setSlotWin(null);
    slotUi.win = null;
    subtitle(`라운드 종료 — 완료 티켓 +${out.ticket}${out.interest ? ` · ATM 이자 ${fmtNum(out.interest)} 현금 지급` : ''}`, { tone: 'gold', hold: 2400 });
    toast(`라운드 종료 · 티켓 +${out.ticket}${out.interest ? ` · 이자 +${fmtNum(out.interest)} (현금)` : ''}`, 'gold');
    audio.play('bell', { vol: 0.68, delay: 60 });
    showTriggers(out.triggers);
    showRoundSummary(sum, null);               // ★ v2.4.2 (#42020): 마지막 스핀 후 자동 정산 요약 (CRT + 카드)
    // §4.3 A. 라운드 종료 투어 (≈4.4s) : slot → atm → tickets → hatch → overview (건너뛰기 가능)
    if (room && roomReady) {
      busy = true;
      tourRun([
        { at: 0, fn: () => { room.focus('slot'); room.burstCoins(70, 1.05); audio.play('coinSplash', { vol: 0.8 }); audio.cascade(4, { count: 10, gap: 64, vol: 0.62 }); audio.play('ticket', { vol: 0.68, delay: 90 }); } },
        { at: 1450, fn: () => { room.focus('atm'); room.bumpAtm(); audio.play('cashSack', { vol: 0.82 }); } },
        { at: 2250, fn: () => { room.focus('tickets'); room.ticketPop(); audio.play('tick', { vol: 0.4 }); audio.play('ding2', { vol: 0.45 }); } },
        { at: 3250, fn: () => { room.focus('hatch'); room.rattleHatch(); audio.play('drawerSlam', { vol: 0.42 }); } },
        { at: 4050, fn: () => { room.focus('overview'); } },
      ], { until: 4450, done: () => { busy = false; renderAll(); save(); if (roundSummary && roundSummary.open) refreshSlotScreen(); } });
      tourSkipFn = () => { try { room.focus('overview'); } catch (_) {} renderAll(); save(); };
      renderControls();
      return;
    }
    try { room && roomReady && (room.focus('overview'), room.ticketPop()); } catch (_) {}
    audio.play('ticket', { vol: 0.68 });
  } else if (out.type === 'countdown') {
    // v2.3: Death Countdown — 해치 사망 직전 구원 창 (12초)
    startCountdownUI();
    audio.play('alarm', { vol: 0.72 });
    audio.play('alarm2', { vol: 0.7, delay: 300 });
    if (room && roomReady) { try { room.focus('hatch'); room.rattleHatch(); } catch (_) {} }
    { const fd = $('#dpFade'); if (fd) fd.classList.add('red'); }
  } else if (out.type === 'anchor') {
    toast('녹슨 닻이 해치를 붙잡았다! 라운드 +2', 'gold');
    showTriggers(out.triggers);
    audio.play('ding2');
  } else if (out.type === 'gameover') {
    stopCountdownUI(); openGameOverModal();
  } else if (out.type === 'deadlineClear' || out.type === 'deadlineClearEarly' || out.type === 'memoryPack') {
    // ★ 마지막 라운드(데드라인): 자동 정산 요약 → [ATM 납부 · 결산] 클릭 시 기존 클리어 연출 진행
    //   (빚 상환·보너스 지급은 endRound 안에서 이미 정확히 1회 처리됨 — 중복 지급 없음)
    showRoundSummary(Object.assign({}, sum, { last: true }), (opts) => { handleDeadlineClear(out, opts); });
    if (room && roomReady) { try { room.focus('overview'); } catch (_) {} }
  }
}

async function handleDeadlineClear(out, opts = {}) {
  try { logEvent('deadline_clear', `기한 #${(game.run && game.run.deadlineIdx) || 0} 클리어`, { deadline: (game.run && game.run.deadlineIdx) || 0 }); } catch (_) {}
  stopCountdownUI();
  audio.play('chime', { vol: 0.78 });
  audio.play('cashSack', { vol: 0.84, delay: 120 });
  const bonusTxt = `데드라인 클리어! 빚 ${fmtNum(out.paid)} 상환(예치 ${fmtNum(out.paidAtm || 0)} + 코인 ${fmtNum(out.paidCoins || 0)})${out.ticketsBonus ? ` · 스킵 보너스 티켓 +${out.ticketsBonus}` : ''} · 코인 +${fmtNum(out.coinBonus)}${out.key ? ` · 서랍 #${out.key} 열쇠` : ''}`;
  subtitle(out.ticketsBonus ? `조기 납부 보너스 — 스킵 라운드 ×${out.ticketsBonus} 티켓 · 빚 ${fmtNum(out.paid)} 상환!` : `데드라인 클리어 — 빚 ${fmtNum(out.paid)} 상환!`, { tone: 'gold', hold: 3000 });
  toast(bonusTxt, 'gold');
  if (out.type === 'memoryPack') {
    const names = (out.cards || []).map((id) => (MEMORY_CARD[id] ? MEMORY_CARD[id].name : id));
    toast(`메모리 팩 ×${out.packs || 0}${names.length ? ` — ${names.join(', ')}` : ' — 새 카드 없음 (전부 보유)'}`, 'gold');
  }
  showTriggers(out.triggers);
  renderAll(); save();
  const keyOffer = out.keyOffer || null;
  const toRing = !!out.ringing;
  // §4.3 B. 데드라인 클리어 투어 : atm → tickets → (열쇠 제안 / 전화 울림 안내) — 빠른 닫기(noTour)는 연출 생략
  if (room && roomReady && !(opts && opts.noTour)) {
    busy = true;
    const steps = [
      { at: 0, fn: () => { room.focus('atm'); room.bumpAtm(); audio.play('coinGold', { vol: 0.78 }); } },
      { at: 1000, fn: () => { room.focus('tickets'); room.ticketPop(); audio.play('coin10', { vol: 0.45 }); audio.play('chime', { vol: 0.45 }); } },
      { at: 1900, fn: () => { busy = false; tourCancel(); if (keyOffer) { openKeyOfferModal(keyOffer); } else if (toRing) { room.focus('phone'); subtitle('☎ 전화 벨이 울리고 있다 — 전화기를 눌러 받아라 (집는 순간 종류가 정해진다)', { tone: 'gold', hold: 3600 }); audio.loop('phoneRing', { vol: 0.3 }); setTimeout(() => { try { audio.stopLoop('phoneRing'); } catch (_) {} }, 2400); } else { room.focus('overview'); } renderControls(); } },
    ];
    tourRun(steps, { until: 1900, done: () => { busy = false; renderAll(); save(); } });
    tourSkipFn = () => { busy = false; renderAll(); if (keyOffer) openKeyOfferModal(keyOffer); else if (toRing) { room.focus('phone'); subtitle('☎ 전화 벨이 울리고 있다 — 전화기를 눌러 받아라 (집는 순간 종류가 정해진다)', { tone: 'gold', hold: 3600 }); } };
    renderControls();
    return;
  }
  await sleep(200 * speed);
  if (keyOffer) { openKeyOfferModal(keyOffer); return; }
  if (toRing) { subtitle('☎ 전화 벨이 울리고 있다 — 전화기를 눌러 받아라 (집는 순간 종류가 정해진다)', { tone: 'gold', hold: 3600 }); }
  renderAll();
}

function claimPack() {
  if (busy) return;
  const out = game.claimMemoryPack();
  if (out && out.error) { toast('메모리 팩을 받을 수 없다 — 서랍 #2 해금 · 코인+예치으로 빚 완납 가능 · 아직 홀로가 아닌 카드가 있어야 한다', 'red'); return; }
  audio.play('charmGet', { vol: 0.72 });
  stopCountdownUI();
  renderAll(); save();
  handleDeadlineClear(out);
}

function useFreeSpin() {
  // v2.5.1 (P0-4): 무료 1스핀은 라운드 선택 화면에서만 (startRound('free') 별칭)
  const res = game.useFreeSpin();
  if (res.error) return;
  audio.play('ticket');
  toast('최후의 무료 스핀 · 티켓 +1', 'gold');
  renderAll(); refreshSlotScreen(); save();
}

function endRoundNow() {
  if (busy) return;
  if (game.run.phase !== 'playing') return;
  finishRound();
}

function atmAction(act) {
  if (busy) return;
  try { logEvent('atm_' + act, 'ATM ' + act, { coins: Math.round(game.run.coins), deadline: game.run.deadlineIdx }); } catch (_) {}
  if (roundSummary && roundSummary.open) dismissRoundSummary(true);
  const r = game.run;
  let moved = 0;
  if (act === 'dep5') moved = game.depositStep();
  else if (act === 'dep25') moved = game.depositPct(0.25);
  else if (act === 'dep50') moved = game.depositPct(0.5);
  else if (act === 'depmax') moved = game.deposit(game.maxDeposit());
  else if (act === 'wd5') moved = game.withdrawStep();
  else if (act === 'wd25') moved = game.withdrawPct(0.25);
  else if (act === 'wdmax') moved = game.withdrawMax();
  else if (act === 'pay') {
    const out = game.payDebtNow();
    if (out.error) { toast(out.error === 'SHORT' ? '아직 빚을 다 갚을 수 없다' : '지금은 납부할 수 없다', 'red'); return; }
    stopCountdownUI();
    renderAll(); save();
    handleDeadlineClear(out);
    return;
  }
  if (act.startsWith('dep') && moved <= 0 && !busy) {
    if (r.atm >= r.debt) toast('예치금이 이미 빚 한도에 도달했다', 'red');
    else if (r.coins <= 0) toast('입금할 코인이 없다', 'red');
  }
  if (moved > 0) {
    if (act.startsWith('dep')) audio.layered('atmDeposit'); else if (act === 'wd') audio.layered('atmTray'); else audio.play('coin', { vol: 0.78, send: 0.12 });
    if (room && roomReady) room.bumpAtm();
    subtitle(act.startsWith('dep') ? `ATM 입금 +${fmtNum(moved)} — 예치금 ${fmtNum(r.atm)} / 빚 ${fmtNum(r.debt)} · 이자 ${game.effInterestRate()}%` : `ATM 출금 +${fmtNum(moved)} — 예치금 ${fmtNum(r.atm)}`, { tone: act.startsWith('dep') ? 'green' : 'hint', hold: 2200 });
    toast(act.startsWith('dep') ? `ATM 입금 +${fmtNum(moved)}` : `ATM 출금 +${fmtNum(moved)}`);
  }
  renderAll(); save();
}

// v2.4.2 (#41988): 상점 유물 칸 1차 클릭 — 선택 강조 + 상세 정보만 표시 (결제 없음)
function selectShopCell(i) {
  const r = game.run; const off = r && (r.shopOffers || [])[i]; const def = off && CHARM[off.id];
  if (!def) return;
  shopSel = i;
  try { if (room && roomReady && room.setShopSel) room.setShopSel(i); } catch (_) {}
  updateShopTip('charm' + i);
  audio.play('tick', { vol: 0.42 });
  updateBuyNow();
}
// v2.4.2 (#41988): 2단계 구매 확인 — 미니멀 순수 블랙 1px 모달. [구매] 를 눌러야 실제 결제.
function openBuyConfirm(i) {
  const r = game.run; const off = r && (r.shopOffers || [])[i]; const def = off && CHARM[off.id];
  if (!def || off.sold) { toast('판매 완료된 칸이다'); audio.play('buzz', { vol: 0.3 }); return; }
  if (busy) return;
  const kind = charmKind(def); const instant = kind === 'instant';
  const slotFull = !instant && r.charms.length >= r.slots;
  const afford = r.tickets >= off.price;
  const can = afford && !slotFull;
  const afterT = r.tickets - off.price; const afterSlots = r.charms.length + (instant ? 0 : 1);
  const otr = off.trait && TRAITS[off.trait] ? `<div class="dp-bc-trait">◈ ${esc(TRAITS[off.trait].name)} — ${esc(TRAITS[off.trait].desc)}</div>` : '';
  audio.play('tick', { vol: 0.5 });
  openModal('buyconfirm', `
    <div class="dp-bc">
      <small class="dp-bc-k en">CONFIRM PURCHASE · 구매 확인</small>
      <h3 class="dp-bc-title">「${esc(def.name)}」을(를) <b>${off.price === 0 ? '무료' : tk(off.price)}</b>에 구매할까요?</h3>
      <div class="dp-bc-sub">${rarityTag(def.rarity)}<span class="dp-bc-en en">${esc(def.en)}</span>${kind === 'button' ? '<span class="dp-rar r-instant">버튼 · 충전형</span>' : instant ? '<span class="dp-rar r-instant">즉발 · 슬롯 0</span>' : ''}</div>
      <p class="dp-bc-desc">${esc(def.desc)}</p>
      ${otr}
      <div class="dp-bc-state">
        <span>보유 티켓 <b>${tk(fmtNum(r.tickets))}</b> → <b class="${afford ? 'ok' : 'no'}">${afford ? tk(fmtNum(afterT)) : '부족 (' + off.price + '♣ 필요)'}</b></span>
        <span>유물 슬롯 <b>${r.charms.length}/${r.slots}</b> → <b class="${slotFull ? 'no' : 'ok'}">${instant ? '즉발 (슬롯 0)' : slotFull ? '가득 참' : afterSlots + '/' + r.slots}</b></span>
      </div>
      <div class="dp-modal-actions">
        <button type="button" class="dp-btn dp-btn-ghost" data-buyact="cancel">취소</button>
        <button type="button" class="dp-btn dp-btn-gold" data-buyact="ok" data-idx="${i}" ${can ? '' : 'disabled'}>구매</button>
      </div>
    </div>`, 'dp-modal-buyconfirm');
  // v2.4.2 (#41988): openModal→hideShopTip 이 선택을 지우므로 확인 모달 동안 선택 유지 — 취소 후 재클릭으로 다시 확인 가능
  shopSel = i;
  try { if (room && roomReady && room.setShopSel) room.setShopSel(i); } catch (_) {}
}

// v2.4.2 (#42020): 라운드 정산 요약 — CRT + 오버레이 카드 (자동 전환 · 지급은 endRound 에서 1회만)
function showRoundSummary(d, onNext) {
  roundSummary = { open: true, data: d, onNext: onNext || null };
  const el = $('#dpRoundSummary');
  if (el) {
    el.hidden = false;
    const netTxt = `${d.net >= 0 ? '+' : '−'}${fmtNum(Math.abs(d.net))}Φ`;
    el.innerHTML = `
      <small class="rs-k en">${d.last ? `DEADLINE ${d.deadline} · LAST ROUND` : `ROUND ${d.round} / ${d.roundsTotal} · SETTLEMENT`}</small>
      <h3 class="rs-title">${d.last ? `데드라인 ${d.deadline} 마지막 라운드 종료` : `ROUND ${d.round} 종료`}</h3>
      <div class="rs-won"><span>이번 라운드 획득</span><b>+${fmtNum(d.won)}Φ</b></div>
      <div class="rs-rows">
        <div><span>레버 비용(선불)</span><b class="neg">−${fmtNum(d.cost)}Φ</b></div>
        <div><span>순이익</span><b class="${d.net >= 0 ? 'pos' : 'neg'}">${netTxt}</b></div>
        <div><span>이자 (${d.rate}%)</span><b class="pos">+${fmtNum(d.interest)}Φ</b></div>
        <div><span>획득 티켓</span><b class="pos">+${tk(d.ticket)}</b></div>
      </div>
      <div class="rs-state">
        <span>보유 코인 <b>${fmtNum(d.coins)}Φ</b>${d.atm > 0 ? ` · 예치 ${fmtNum(d.atm)}Φ` : ''}</span>
        <span>남은 빚 <b>${fmtNum(Math.max(0, d.debt - d.coins - d.atm))}Φ</b>${d.canPay ? ' <em>빚 납부 가능!</em>' : ''}</span>
      </div>
      <button type="button" class="dp-rsum-btn" id="dpRoundSumNext">${d.last ? 'ATM 납부 · 결산' : '다음 라운드'}</button>`;
  }
  slotUi.win = null; slotUi.mode = 'summary';
  try { document.body.classList.add('dp-rsum-on'); } catch (_) {}   // v2.4.2: 정산 카드 위에 자막·토스트가 겹쳐 보이지 않게
  try { setSlotLed(`+${fmtNum(d.won)}Φ`, 'gold'); } catch (_) {}
  renderControls(); refreshSlotScreen(); updateSlotHitOverlay();
}
function dismissRoundSummary(quick) {
  if (!roundSummary || !roundSummary.open) return;
  const fn = roundSummary.onNext;
  roundSummary = { open: false, data: null, onNext: null };
  try { document.body.classList.remove('dp-rsum-on'); } catch (_) {}
  const el = $('#dpRoundSummary'); if (el) { el.hidden = true; el.innerHTML = ''; }
  audio.play('tick', { vol: 0.45 });
  slotUi.mode = 'reels'; slotUi.win = null;
  if (fn) { try { fn({ noTour: !!quick }); } catch (e) { try { console.warn(e); } catch (_) {} } }
  renderAll(); refreshSlotScreen(); updateSlotHitOverlay();
}
function clearRoundSummarySilent() {
  roundSummary = { open: false, data: null, onNext: null };
  try { document.body.classList.remove('dp-rsum-on'); } catch (_) {}
  const el = $('#dpRoundSummary'); if (el) { el.hidden = true; el.innerHTML = ''; }
}

function buyOffer(i) {
  if (busy) return;
  try { logEvent('shop_buy', `상점 구매 #${i}`, { deadline: game.run.deadlineIdx, tickets: game.run.tickets }); } catch (_) {}
  const res = game.buyCharm(i);
  if (res.error) {
    if (res.error === 'NO_TICKETS') toast('티켓이 부족하다', 'red');
    else if (res.error === 'NO_SLOT') toast('유물 슬롯이 가득 찼다 — 유물 탭에서 폐기하라', 'red');
    return;
  }
  audio.layered('shopBuy');   // v3.0.0 레이어링 (구매)
  toast(`${res.charm.name} 획득!${res.trait && TRAITS[res.trait] ? ` · ◈ ${TRAITS[res.trait].name}` : ''}`, 'gold');
  showTriggers(res.triggers);
  hideShopTip();
  if (room && roomReady) { try { room.setHoverId(null); } catch (_) {} }
  renderAll(); save();
}

function sellCharm(i) {
  if (busy) return;
  const res = game.sellCharm(i);
  if (res.error) { if (res.error === 'UNSELLABLE') toast('이 유물은 폐기할 수 없다', 'red'); return; }
  audio.play('ticket', { vol: 0.5 });
  toast(`${CHARM[res.id].name} 재판매 · 티켓 +${res.value}`);
  showTriggers(res.triggers);
  renderAll(); save();
}

function useCharm(i) {
  if (busy) return;
  const res = game.useButtonCharm(i);
  if (res.error) {
    if (res.error === 'NO_TARGET') toast('이번 라운드에 득점한 심볼이 아직 없다', 'red');
    else if (res.error === 'NO_CHARGE') toast(`충전이 부족하다 — 필요 충전 ${btnNeed()} (라운드를 끝내면 충전된다)`, 'red');
    else if (res.error === 'TOO_EARLY') toast('3번째 데드라인부터 사용할 수 있다', 'red');
    return;
  }
  if (room && roomReady) { try { room.pressButton(); } catch (_) {} }
  audio.play('impact', { vol: 0.5 });
  audio.play('ding3', { vol: 0.55 });
  audio.play('charmGet', { vol: 0.35, delay: 70 });
  subtitle(`${res.emoji} ${res.name} 발동 — ${res.text}`, { tone: 'gold', hold: 2600 });
  toast(`${res.emoji} ${res.name} 발동 — ${res.text}`, 'gold');
  showTriggers([{ charm: res.id, name: res.name, emoji: res.emoji, text: res.text }]);
  renderAll(); save();
}

function storeCharmToDrawer(i, slot) {
  try { logEvent('drawer_store', '서랍 보관', { deadline: game.run.deadlineIdx }); } catch (_) {}
  const res = game.storeToDrawer(i, slot);
  if (res.error) {
    toast(res.error === 'PLAYING' ? '라운드 중에는 서랍에 접근할 수 없다' : res.error === 'LOCKED' ? '잠긴 서랍이다 — D5~D8 클리어 열쇠로 해금' : res.error === 'FULL' ? '서랍이 가득 찼다' : res.error === 'CORPSE' ? '시체 조각은 서랍에 보관할 수 없다' : '보관할 수 없다', 'red');
    return;
  }
  audio.play('drawerOpen', { vol: 0.6 });
  toast(`${CHARM[res.id].name} → 서랍 #${slot + 1} 보관`);
  if (room && roomReady) { try { room.setDrawer(true); } catch (_) {} }
  try { audio.layered('drawerOpen'); } catch (_) {}
  renderAll(); save();
}
function takeCharmFromDrawer(slot) {
  try { logEvent('drawer_take', '서랍 꺼내기', { deadline: game.run.deadlineIdx }); } catch (_) {}
  const res = game.takeFromDrawer(slot);
  if (res.error) {
    toast(res.error === 'PLAYING' ? '라운드 중에는 서랍에 접근할 수 없다' : res.error === 'NO_SLOT' ? '유물 슬롯이 가득 찼다' : res.error === 'LOCKED' ? '잠긴 서랍이다' : '꺼낼 유물이 없다', 'red');
    return;
  }
  audio.play('charmGet', { vol: 0.6 });
  toast(`${CHARM[res.id].name} 장착 — 서랍 #${slot + 1}에서 꺼냈다`);
  renderAll(); save();
}

function rerollShop() {
  try { logEvent('shop_reroll', '상점 리롤', { deadline: game.run.deadlineIdx, coins: Math.round(game.run.coins) }); } catch (_) {}
  if (busy) return;
  const trigs = [];
  const res = game.refreshShop(false, { trig: (cid, tx) => { const c = CHARM[cid]; trigs.push({ charm: cid, name: c ? c.name : '', emoji: c ? c.emoji : '◆', text: tx }); } });
  if (res && res.error === 'NO_COINS') { toast('코인이 부족하다', 'red'); audio.play('buzz', { vol: 0.35 }); return; }
  if (room && roomReady) { try { room.pressReroll(); } catch (_) {} }
  audio.layered('shopReroll');   // v3.0.0 레이어링 (리롤)
  hideShopTip();
  if (trigs.length) showTriggers(trigs);
  renderAll(); save();
}

// ── phone modal (the 3D vintage telephone is zoomed in the room behind) ──────
// v2.3.2 (#41384/#41480 · IMG_8850): 순수 블랙 말풍선 + 선명한 붉은 대사 · 순수 블랙 1px 3장 카드(호버/선택 시 굵은 주황·노랑 테두리) · 하단 재배정(-N T) + "잠시만요" 보류
const CALL_GLYPH = { '각인': '✥', '도박': '✪', '돌발': '↻', '재발동': '↻', '저주': '✕', '거래': '⚖', '폭발': '✸', '상점': '◈', '충전': '⚡', '확률': '❖', '성장': '▲', '패턴': '▦', '축복': '✚', '능력': '✚', '저당': 'Φ', '보상': '★' };
// v2.5.1 (P2-7): 전화 종류별 첫 수령 5문장 · 끊은 뒤 재수령 3문장 (오리지널 대사 · IMG_8850 톤)
const CALL_PICKUP_LINES = {
  normal: ['좀 즐겨보시는 건 어때요?', '오늘은 꽤 잘 풀릴 것 같은데요.', '수화기 너머로 작은 목소리가 들린다…', '거절해도 괜찮아요. 다음이 있으니까요.', '지금 도와드릴까요?'],
  red: ['좀 즐겨보시는 건 어때요?', '여기 넘어오면 금세 풀릴 겁니다…', '겁나요? 그렇다면 끊으세요.', '값은 이미 정해져 있어요.', '하나만 받아도 벗어날 수 없는데요.'],
  white: ['세 번의 거절 끝에 당신이 듣습니다.', '조용한 곳으로 안내하지요…', '이제는 6이 9로 보일 겁니다.', '성역에 오신 것을 환영합니다.', '손을 내밀어 보세요…'],
};
const CALL_REPICK_LINES = {
  normal: ['또 오셨네요?', '역시 다시 받으실 줄 알았어요.', '아직 늦지 않았습니다.'],
  red: ['끊고 또 받으시네요?', '역시 욕심을 잃지 않으셨군요.', '다시 온 걸 보니 각오는 되신 것 같아요.'],
  white: ['다시 손을 내민 당신에게…', '기다리고 있었습니다.', '이번엔 끊지 않겠지요?'],
};
function callLineFor(tone, repick) {
  const src = repick ? (CALL_REPICK_LINES[tone] || CALL_REPICK_LINES.normal) : (CALL_PICKUP_LINES[tone] || CALL_PICKUP_LINES.normal);
  return src[Math.floor(Math.random() * src.length)];
}
function openPhoneModal() {
  const r = game.run;
  // v3.0.0: ATM/상점/서랍 시트·정산 카드·다른 모달이 열려 있어도 먼저 닫고 통화 모달을 연다 (스킵 0)
  if (modalKind !== 'phone') closeAuxOverlays();
  if (!r.pendingCall) {
    // v2.4 (P1 #9): 전화 종류(일반/붉은/백색)는 '집는 순간' 결정
    const res = game.pickUpCall();
    if (res && res.error) { toast('전화가 울리지 않는다', 'red'); return; }
    audio.play('phoneBeep', { vol: 0.5 });
  }
  const tone = r.pendingCall;
  if (!tone) return;
  try { if (game.viewCall) game.viewCall(); } catch (_) {}        // v2.3.2 (#41480): 전화를 집어 들었다(=본 것) 표시
  const meta = CALL_META[tone];
  const opts = r.callOptions.map((id) => CALL_BY_ID[id]).filter(Boolean);
  const cards = opts.map((c) => `
    <button type="button" class="dp-call-opt tone-${tone}" data-call="${esc(c.id)}">
      <span class="dp-call-top"><span class="dp-call-q">${esc(c.q)}</span><i class="dp-call-glyph" aria-hidden="true">${CALL_GLYPH[c.tag] || '◆'}</i></span>
      <span class="dp-call-d">${esc(c.desc)}</span>
      <span class="dp-call-foot"><span class="dp-call-tag">${esc(c.tag)}${c.risk ? ' · 위험' : ''}</span><i class="dp-call-pick">계약하기 →</i></span>
    </button>`).join('');
  const rerollCost = game.phoneRerollCost();
  const freeReroll = game.has('phone_booth_key') && !r.phoneFreeUsed;
  const rerollLabel = freeReroll ? '재배정 (무료)' : `재배정 (-${tk(rerollCost)})`;
  const redLine = tone === 'red'
    ? `<div class="dp-call-decline-row"><button type="button" class="dp-call-decline" data-decline="1">끊는다 — 거절 (스트라이크 ${Math.min(3, r.redRejected)}/3${Math.min(3, r.redRejected) + 1 >= 3 ? ' · 다음 붉은 전화는 백색!' : ''})</button><small class="dp-call-note">집어서 끊어야 스트라이크가 찍힌다 · 받아 보고 "잠시만요"로 보류한 채 데드라인이 끝나도 X 1개</small></div>`
    : '';
  const callLine = callLineFor(tone, !!r.callHungUp || !!r.callHeld);
  phoneSkipArmed = 0;
  openModal('phone', `
    <div class="dp-phone tone-${tone}" id="dpPhoneCard">
      <div class="dp-phone-bubble">
        <small class="dp-mk en">${esc(meta.en)} · DEADLINE ${r.callForDeadline || r.deadlineIdx + 1}${r.callHeld ? ' · 보류 중' : ''}</small>
        <h3 class="dp-phone-say">${esc(meta.title)}</h3>
        <p class="dp-phone-line tone-${tone}">“${esc(callLine)}”</p>
        <p class="dp-phone-sub">${esc(meta.sub)}</p>
      </div>
      ${tone === 'red' && r.redRejected > 0 ? `<div class="dp-red-callout">붉은 전화 거절 ${Math.min(3, r.redRejected)}/3 — 세 번 거절하면 다음 붉은 전화가 <b>백색 전화(성역)</b>로 바뀐다</div>` : ''}
      ${tone === 'white' ? `<div class="dp-white-callout">성역 모드 — 이번 런에서 붉은 6은 <b>999</b>로 뒤집히고 라운드 수익 2배. 성역 유물 <b>천사의 손</b> 버튼으로 2칸 패턴(×0.5)이 열린다</div>` : ''}
      <div class="dp-call-opts">${cards}</div>
      <div class="dp-call-tools">
        <button type="button" class="dp-call-tool dp-call-reroll" data-callreroll="1" ${(freeReroll || r.tickets >= rerollCost) ? '' : 'disabled'}>${rerollLabel}</button>
        <button type="button" class="dp-call-tool dp-call-hold" data-callhold="1">"잠시만요"</button>
        <button type="button" class="dp-call-tool dp-call-skip" data-callskip="1" title="전화를 받지 않고 넘긴다 (두 번 눌러 확인)">✕ 받지 않고 넘기기</button>
      </div>
      <small class="dp-call-note">재배정 비용은 같은 데드라인에서 1회마다 +1티켓 · "잠시만요"로 보류하면 전화기에서 언제든 다시 받을 수 있다 (데드라인 끝나면 사라짐)</small>
      ${redLine}
    </div>
  `, `dp-modal-phone tone-${tone}`);
  // v2.4.2 (#42068): 전화를 집은 순간 벨소리 루프 즉시 정지 + disconnect — 계속 울림 버그 완치
  audio.stopLoop('phoneRing'); audio.stopLoop('phoneRed');
  try { audio.layered('phonePickup'); } catch (_) {}
  try { if (room && roomReady) { room.setPhoneWaiting(false); } } catch (_) {}
  setTimeout(() => { if (modalKind === 'phone') audio.play('phoneBeep', { vol: 0.72 }); }, 60);
  if (room && roomReady && screenState === 'room') {
    try { room.focus('phone'); room.setPhone(tone); } catch (_) {}
  }
}

function chooseCall(id) {
  try { logEvent('call_choose', `전화 계약 ${id}`, { deadline: game.run.deadlineIdx }); } catch (_) {}
  const res = game.chooseCall(id);
  if (res.error) return;
  closeModal();
  audio.play('phoneBeep', { vol: 0.72 });
  audio.play('charmGet', { vol: 0.7, delay: 80 });
  audio.play('cashSack', { vol: 0.72, delay: 30 });
  const toneTxt = res.tone === 'red' ? '붉은 전화 계약' : res.tone === 'white' ? '백색 전화 — 성역 계약' : '저당 전화 계약';
  subtitle(`${toneTxt} — ${res.applied.text}`, { tone: res.tone === 'red' ? 'red' : 'gold', hold: 3200 });
  toast(`${toneTxt} · ${res.applied.text}`, res.tone === 'red' ? 'red' : 'gold');
  const r = game.run;
  renderAll(); save();
  if (room && roomReady) room.focus('overview');
}

function declineCall() {
  const res = game.declineCall();
  if (res.error) return;
  closeModal();
  audio.layered('phoneHangup');
  subtitle(`붉은 전화 거절 ${Math.min(3, res.redRejected)}/3 — 세 번 거절하면 백색 전화(성역)가 온다`, { tone: 'red', hold: 2800 });
  toast(`붉은 전화를 끊었다 · 거절 ${Math.min(3, res.redRejected)}/3`);
  renderAll(); save();
  if (room && roomReady) room.focus('overview');
}

function rerollPhone() {
  const res = game.rerollCall();
  if (res.error) { if (res.error === 'NO_TICKETS') toast(`티켓이 부족하다 (${res.cost}♣ 필요)`, 'red'); return; }
  audio.play('phoneBeep', { vol: 0.72, rate: 1.2 });
  audio.play('leverClack2', { vol: 0.62, delay: 50 });   // v2.3.2: 전화 리롤 = 수화기 다이얼 철컥 (주사위 소리 X)
  toast(res.free ? '전화 리롤 — 무료 (공중전화 열쇠)' : `전화 리롤 · 티켓 -${res.cost}`, 'gold');
  if (res.triggers && res.triggers.length) showTriggers(res.triggers);
  renderAll(); save();
  openPhoneModal();
}

function holdCall() {
  const res = game.holdCall();
  if (res.error) return;
  closeModal();
  audio.play('tick', { vol: 0.4 });
  subtitle('전화를 보류했다 — ☎ 전화기를 다시 누르면 언제든 받을 수 있다 (이번 데드라인까지)', { tone: 'hint', hold: 3000 });
  toast('전화 보류 — 전화기에서 다시 받기', 'gold');
  renderAll(); save();
}

let phoneSkipArmed = 0; let phoneSkipTimer = 0;
function skipCall(confirmStep) {
  // v3.0.0: 실수 스킵 방지 — 첫 클릭은 확인 단계(버튼이 '한 번 더 누르면 넘김'으로 바뀜 · 4초 뒤 원복)
  const btn = document.querySelector('#dpPhoneCard [data-callskip]');
  if (confirmStep !== true && btn && !btn.classList.contains('armed')) {
    btn.classList.add('armed'); btn.textContent = '한 번 더 누르면 넘김 ✕';
    audio.play('tick', { vol: 0.4 });
    if (phoneSkipTimer) clearTimeout(phoneSkipTimer);
    phoneSkipTimer = setTimeout(() => { try { btn.classList.remove('armed'); btn.textContent = '✕ 받지 않고 넘기기'; } catch (_) {} }, 4000);
    return;
  }
  const res = game.skipCall();
  if (res.error) return;
  closeModal();
  audio.play('tick', { vol: 0.4 });
  const toneTxt = res.redRejected != null
    ? `붉은 전화를 보지 않고 넘겼다 — 거절 스트라이크 ${Math.min(3, res.redRejected)}/3`
    : res.tone === 'red' ? '붉은 전화를 집지 않고 지나쳤다' : res.tone === 'white' ? '백색 전화를 지나쳤다' : '전화를 무시했다';
  subtitle(`${toneTxt} — DEADLINE ${game.run.deadlineIdx}`, { tone: res.tone === 'red' ? 'red' : 'hint', hold: 2600 });
  toast(res.redRejected != null ? `붉은 전화 거절 — 666 디스크 X ${Math.min(3, res.redRejected)}/3` : toneTxt);
  renderAll(); save();
  if (room && roomReady) room.focus('overview');
}

// ── v2.3 Death Countdown (해치 구원 창) UI ───────────────────────────────────
let cdTimer = null;
function stopCountdownUI() {
  if (cdTimer) { clearInterval(cdTimer); cdTimer = null; }
  const el = $('#dpCountdown'); if (el) el.hidden = true;
  const fd = $('#dpFade'); if (fd) fd.classList.remove('red');
}
function startCountdownUI() {
  stopCountdownUI();
  const el = $('#dpCountdown'); if (!el) return;
  el.hidden = false;
  const tick = () => {
    const r = game.run;
    if (!r || r.phase !== 'countdown') { stopCountdownUI(); return; }
    const left = Math.ceil(game.countdownLeft() / 1000);
    const sec = $('#dpCdSec'); if (sec) sec.textContent = String(Math.max(0, left));
    const anchorBtn = $('#dpCdAnchor'); if (anchorBtn) anchorBtn.hidden = !game.has('rusty_anchor');
    const payBtn = $('#dpCdPay'); if (payBtn) payBtn.hidden = !(r.coins + r.atm >= r.debt);
    const tickRes = game.tickCountdown();
    if (tickRes && tickRes.type === 'gameover') {
      stopCountdownUI();
      renderAll(); save();
      openGameOverModal();
    } else if (tickRes && tickRes.type === 'rescued') {
      stopCountdownUI();
      toast('빚을 다 채웠다 — 해치가 닫혔다! ATM에서 빚을 납부하라', 'gold');
      subtitle('구원 성공 — 보유 + 예치가 빚을 넘었다! 빚을 납부하라', { tone: 'gold', hold: 3000 });
      renderAll(); save();
    }
  };
  tick();
  cdTimer = setInterval(tick, 100);
  renderControls();
}
function useAnchorNow() {
  const res = game.useAnchorRescue();
  if (res.error) { toast('녹슨 닻이 없다', 'red'); return; }
  stopCountdownUI();
  audio.play('ding2', { vol: 0.55 }); audio.play('mech', { vol: 0.4, delay: 80 });
  toast('⚓ 녹슨 닻 — 라운드 +2로 해치를 붙잡았다!', 'gold');
  subtitle('녹슨 닻 발동 — 라운드 +2 후 폐기. 해치가 닫혔다', { tone: 'gold', hold: 2800 });
  showTriggers(res.triggers || []);
  if (room && roomReady) { try { room.resetHatch(); room.focus('overview'); } catch (_) {} }
  renderAll(); save();
}

function showEndlessSplash() {
  toast(`ENDLESS D${game.run.deadlineIdx} — 빚 ${fmtNum(game.run.debt)}`, 'red');
  audio.play('alarm', { vol: 0.4 });
}

// ── v2.4 엔딩 열쇠 · 배드/굿 엔딩 ───────────────────────────────────────────
function openKeyOfferModal(type) {
  const holy = type === 'holy';
  audio.play('lockOpen', { vol: 0.5 });
  openModal('key', `
    <div class="dp-key ${holy ? 'holy' : 'skeleton'}">
      <small class="dp-mk en">${holy ? 'SACRED KEY' : 'SKELETON KEY'} · 엔딩 열쇠 제안</small>
      <h3>${holy ? '신성한 열쇠가 빛난다' : '해골 열쇠가 제안된다'}</h3>
      <p>${holy ? '성역에 들어선 자에게만 열쇠가 성스럽게 변한다. 이 열쇠로 철문을 열면 <b>굿 엔딩</b> — 벽의 거대 숫자가 하나 오른다. (서랍 4칸 해금 + 시체 조각 5종 장착 상태일 때만)' : '해골 열쇠로 철문을 열면 <b>배드 엔딩</b> — 같은 방이 처음부터 다시 시작된다. 성역에 들어가고 시체 조각 5종을 모두 장착한 뒤 받으면 <b>신성한 열쇠</b>로 변한다.'}</p>
      <p class="dp-key-sub">열쇠 자격: 서랍 4칸 해금 + 시체 조각 5종 완성 → max(8, 완성+3) 데드라인 · 굿 엔딩은 서랍 4칸 + 시체 조각 5종 <b>장착</b> + 성역 상태일 때만 · D${game.run.deadlineIdx}</p>
      <div class="dp-modal-actions">
        <button type="button" class="dp-btn dp-btn-gold" data-key="accept">열쇠를 받는다</button>
        <button type="button" class="dp-btn dp-btn-red" data-key="accept-open">열쇠를 받고 철문을 연다</button>
        <button type="button" class="dp-btn dp-btn-ghost" data-key="decline">아직 받지 않는다</button>
      </div>
    </div>`, 'dp-modal-key');
}
function keyAction(act) {
  if (act === 'decline') { closeModal(); toast('열쇠를 받지 않았다 — 다음 데드라인에 다시 제안된다'); return; }
  const res = game.acceptKey();
  if (res.error) { closeModal(); return; }
  audio.play('charmGet', { vol: 0.7 });
  if (act === 'accept-open') { closeModal(); openDoorWithKey(); return; }
  closeModal();
  toast(`${res.keyType === 'holy' ? '신성한 열쇠' : '해골 열쇠'} 획득 — 철문을 눌러 나가라`, 'gold');
  subtitle('열쇠를 받았다 — 철문을 눌러 문을 열어라 (또는 계속 플레이해도 된다)', { tone: 'gold', hold: 3600 });
  if (room && roomReady) { try { room.focus('door'); } catch (_) {} }
  renderAll(); save();
}
function openDoorWithKey() {
  const res = game.openDoorWithKey();
  if (res && res.error) { toast('아직 문을 열 열쇠가 없다 — 서랍 4칸과 시체 조각 5종을 모아라', 'red'); return; }
  renderAll(); save();
  openEndingModal(res.kind);
}

function openEndingModal(kind) {
  try { logEvent('ending', kind === 'good' ? '굿 엔딩' : '배드 엔딩', { result: kind }); } catch (_) {}
  const r = game.run;
  const rec = game.records;
  const k = kind || r.endingKind || (r.keyType === 'holy' ? 'good' : 'bad');
  const good = k === 'good';
  setSlotWin(good ? 'GOOD ENDING' : 'BAD ENDING', good ? 'gold' : 'red', 2000);
  setSlotLed(good ? 'ASCEND' : 'ESCAPE', good ? 'gold' : 'red');
  subtitle(good ? '굿 엔딩 — 신성한 열쇠로 철문을 열었다. 벽의 거대 숫자가 하나 늘어난다' : '배드 엔딩 — 해골 열쇠로 문이 열렸다. 구덩이는 다시 처음으로 돌아간다', { tone: good ? 'gold' : 'red', hold: 4200 });
  audio.play('chime', { vol: 0.6 });
  audio.play('lockOpen', { vol: 0.55, delay: 60 });
  tourCancel();
  if (room && roomReady) { try { room.setPhone(null); room.resetDoor(); room.focus('door'); } catch (_) {} }
  busy = true;
  const cardInfo = r.card && MEMORY_CARD[r.card] ? `기억 카드 「${MEMORY_CARD[r.card].name}」${r.hard ? ' (하드)' : ''}` : '';
  const showEnding = () => {
    if (game.run.phase !== 'ending' && modalKind) return;
    openModal('ending', `
      <div class="dp-ending ${good ? 'is-good' : 'is-bad'}">
        <div class="dp-ending-glow" aria-hidden="true"></div>
        <small class="dp-mk en">${good ? 'GOOD ENDING · 신성한 열쇠' : 'BAD ENDING · 해골 열쇠'}</small>
        <h3>${good ? '구덩이를 <em>벗어났다 — 성역의 문</em>' : '문이 열렸다 <em>— 그리고 다시</em>'}</h3>
        <p>${good ? '신성한 열쇠가 철문을 녹이듯 열었다. 벽의 거대 숫자가 하나 올라간다. 구덩이는 조용해졌다.<br>서랍 4칸과 시체 조각 5개의 무게가 문 너머로 사라진다.' : '해골 열쇠로 철문이 열렸다. 차가운 바깥 공기가 밀실로 쏟아진다… 그러나 바닥 너머에서 더 큰 기계 소리가 들린다. 다시 처음부터.'}</p>
        <div class="dp-end-stats">
          <div><small>도달 데드라인</small><b>D${r.deadlineIdx}</b></div>
          <div><small>최고 1스핀</small><b>${fmtNum(r.bestSpin)}</b></div>
          <div><small>누적 획득</small><b>${fmtNum(r.totalEarned)}</b></div>
          <div><small>굿 · 배드</small><b>${rec.goodEndings || 0} · ${rec.badEndings || 0}</b></div>
        </div>
        ${cardInfo ? `<p class="dp-ending-card">${esc(cardInfo)} — 카드로 엔딩: 골든 홀로그래픽 + 하드 모드 해금</p>` : '<p class="dp-ending-card">기억 카드 없이 엔딩 — 카드를 끼고 엔딩에 도달하면 하드 모드가 해금된다</p>'}
        <div class="dp-modal-actions">
          <button type="button" class="dp-btn dp-btn-red" data-ending="endless">무한 모드 계속하기 (D${r.deadlineIdx + 1}+) →</button>
          <button type="button" class="dp-btn dp-btn-ghost" data-ending="restart">새 런 시작</button>
        </div>
      </div>`, 'dp-modal-ending');
  };
  let hideCut = null;
  if (room && roomReady) {
    tourRun([
      { at: 500, fn: () => { room.openDoor(); audio.play('doorCreak', { vol: 0.6 }); audio.play('doorIron', { vol: 0.45, delay: 420 }); } },
      { at: 2000, fn: () => { room.focus('ending'); try { bgm.play('escape'); } catch (_) {} audio.play('jackpot', { vol: 0.42, delay: 160 }); hideCut = showEndingCut(good ? 'good' : 'bad'); } },
    ], { until: 2300, done: () => { busy = false; showEnding(); } });
    tourSkipFn = () => { try { room.focus('ending'); room.openDoor(); room.pump(24, 0.06); } catch (_) {} if (hideCut) hideCut(); busy = false; showEnding(); };
  } else {
    try { bgm.play('escape'); } catch (_) {}
    setTimeout(showEnding, 950);
  }
}
function endingAction(act) {
  tourCancel(); busy = false;
  const ec = document.getElementById('dpEndCut'); if (ec) ec.remove();
  const lastKind = game.run && game.run.endingKind;
  if (room && roomReady) { try { room.resetDoor(); room.setPhone(null); } catch (_) {} }
  if (act === 'endless') {
    closeModal();
    game.continueEndless();
    try { bgm.play('ingame'); } catch (_) {}
    slotUi.win = null; setSlotLed('+0', 'gold');
    toast(`ENDLESS D${game.run.deadlineIdx} — 빚 ${fmtNum(game.run.debt)}`, 'red');
    if (room && roomReady) room.focus('overview');
    renderAll(); refreshSlotScreen(); save();
  } else {
    closeModal();
    newRun({ announcer: lastKind === 'bad' ? 'bad' : null });
    enterRoom();
  }
}

function selectedCardId() {
  try { const v = localStorage.getItem('debtPit_v1_card'); return (v && MEMORY_CARD[v] && game.records.cards && game.records.cards[v]) ? v : null; } catch (_) { return null; }
}
function hardAllowedFor(cardId) {
  if (!game.records.hardUnlocked) return false;
  if (!cardId) return false;
  const rec = game.records.cards && game.records.cards[cardId];
  return !!(rec && (rec.golden || rec.rainbow));
}
function hardModeOn() { try { return localStorage.getItem('debtPit_v1_hard') === '1' && hardAllowedFor(selectedCardId()); } catch (_) { return false; } }

function newRun(opts = {}) {
  try { logEvent('run_start', '새 게임 시작', { deadline: 1 }); } catch (_) {}
  closeModal();
  stopCountdownUI();
  tourCancel(); busy = false;
  suppressAutoSave = false;                  // v2.3.2: 새 런 시작 → 자동저장 재개
  const cid = opts.card !== undefined ? opts.card : selectedCardId();
  const hard = opts.hard !== undefined ? !!opts.hard : hardModeOn();
  clearRoundSummarySilent(); roundCostSum = 0;
  try { audio.stopLoop('phoneRing'); audio.stopLoop('phoneRed'); if (room && roomReady) room.setPhoneWaiting(false); } catch (_) {}
  game.newRun(cid, hard);
  if (game.run) { game.run.introDone = false; game.run.announcer = opts.announcer || null; }
  try { if (room && roomReady && room.setWallNumber) room.setWallNumber((game.records.goodEndings || 0)); } catch (_) {}
  introActive = false;
  slotUi.win = null; slotUi.mode = 'reels'; slotUi.hover = 0;
  hasSave = true;
  if (room && roomReady) { try { room.curse(false); room.resetHatch(); room.resetDoor(); room.setPhone(null); room.focus('overview'); } catch (_) {} }
  renderReadoutIdle();
  if (reels) reels.setGrid(randGrid());
  try { if (fx) fx.clear(); } catch (_) {}
  setSlotLed('+0', 'gold');
  renderAll(); save();
  audio.play('mech', { vol: 0.68 });                    // v2.3.2: 새 런 시작 = 기계 시동(꺼지는 소리 shutdown 이었던 것 교정)
  audio.play('leverClack2', { vol: 0.56, delay: 110 });
}

function openGameOverModal() {
  try { logEvent('deadline_fail', `기한 #${(game.run && game.run.deadlineIdx) || 0} 실패 — 해치`, { deadline: (game.run && game.run.deadlineIdx) || 0, result: 'fail' }); } catch (_) {}
  const r = game.run;
  const fade = $('#dpFade');
  const qaFade = Number(window.__DP_QA_FADE_DELAY__ || 0);
  const qaModal = Number(window.__DP_QA_MODAL_DELAY__ || 0);
  const sp = Math.max(0.02, speed);
  tourCancel();
  if (room && roomReady) { try { room.setPhone(null); room.curse(false); room.focus('atm'); } catch (_) {} }
  subtitle(`마감 실패 — 목표 ${fmtNum(r.debt)} 미달, 해치가 열렸다!`, { tone: 'red', hold: 4200 });
  busy = true;
  audio.play('alarm', { vol: 0.5 });
  audio.play('alarm2', { vol: 0.5, delay: Math.round(320 * sp) });
  audio.play('alarm3', { vol: 0.5, delay: Math.round(640 * sp) });
  if (fade) fade.classList.add('red');
  // §4.3 C. 실패 → 추락 : atm 0.6s → hatch 덜컥 0.45 + 스윙 0.60 → 직하강 1.5s → 암전 → 모달
  if (room && roomReady) {
    tourRun([
      { at: 600, fn: () => { room.gameOver(); audio.play('hatchLid', { vol: 0.5 }); audio.play('hatch', { vol: 0.6, delay: 120 }); } },
      { at: 600 + 450, fn: () => { audio.play('slam', { vol: 0.5 }); } },
      { at: 600 + 1100, fn: () => { audio.play('falling1', { vol: 0.55 }); audio.play('shutdown', { vol: 0.4, delay: 600 }); } },
    ], { until: 600 + 1050 + 1500, done: () => { busy = false; } });
    tourSkipFn = () => { try { room.dbgHatch(1); } catch (_) {} };
  } else { setTimeout(() => { try { room && room.gameOver(); } catch (_) {} }, 10); }
  setTimeout(() => { if (fade) { fade.classList.add('on'); fade.classList.remove('red'); } }, qaFade || Math.round((600 + 1100 + 950) * sp));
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
  }, qaModal || Math.round((600 + 1100 + 1500 + 140) * sp));
}

// ── screens: home / room / gallery ───────────────────────────────────────────
function refreshHomeButtons() {
  const cont = $('#dpHomeContinue');
  const sub = $('#dpHomeContinueSub');
  if (cont) cont.disabled = !hasSave;
  if (sub) {
    if (hasSave && game.run) {
      const r = game.run;
      sub.textContent = `D${r.deadlineIdx} · R${Math.min(r.round, r.roundsTotal)} · ${fmtNum(r.coins + r.atm)} 코인`;
    } else sub.textContent = 'NO SAVE';
  }
  const st = $('#dpHomeStatus');
  if (st) st.textContent = roomReady ? `3D CELL READY · ${room ? room.loaded().length : 0}/${room && room.gallery ? room.gallery.length : 20} MODELS` : '3D CELL LOADING…';
  const hc = $('#dpHomeCardsSub'); if (hc) hc.textContent = `${MEMORY_CARDS.filter((c) => cardOwned(c.id)).length} / ${MEMORY_CARDS.length}${game.records.hardUnlocked ? ' · HARD' : ''}`;
  const hs = $('#dpHomeRunMods');
  if (hs) { const sel = selectedCardId(); hs.textContent = `${sel ? `기억 카드: ${MEMORY_CARD[sel].name}` : '기본 카드 (효과 없음)'}${hardModeOn() ? ' · 하드 모드 (+25%)' : ''}${game.records.goodEndings ? ` · 굿 엔딩 ${game.records.goodEndings}` : ''}`; }
  const cp = $('#dpHomeCompletion');
  if (cp) { const c = completionStats(); cp.textContent = `완료율 ${c.pct}% · 유물 도감 ${c.charmSeen}/${c.charmTotal} · 기억 카드 ${c.cardsOwned}/${c.cardsTotal}`; }
}

function goHome() {
  try { setPresenceInfo({ screen: 'home', phase: 'home' }); } catch (_) {}
  screenState = 'home';
  tourCancel(); busy = false;
  try { stopSpinTicks(); } catch (_) {}
  try { stopCountdownUI(); } catch (_) {}
  introActive = false; stopIntroRing();
  try { if (fx) fx.clear(); } catch (_) {}
  hintOn = false; try { subtitle(''); } catch (_) {}
  clearRoundSummarySilent();
  closeModal();
  closeSide();
  if (room && roomReady) { try { room.setScreen('home'); room.setPhone(null); room.curse(false); room.setPhoneWaiting(false); } catch (_) {} }
  const g = $('#dpGame'); if (g) g.hidden = true;
  const gal = $('#dpGallery'); if (gal) gal.hidden = true;
  const home = $('#dpHome'); if (home) home.hidden = false;
  audio.stopAllLoops();
  try { bgm.play('home'); } catch (_) {}
  refreshHomeButtons();
  updateSlotHitOverlay();
}

function enterRoom(opts = {}) {
  tourCancel(); busy = false;
  screenState = 'room';
  const home = $('#dpHome'); if (home) home.hidden = true;
  const gal = $('#dpGallery'); if (gal) gal.hidden = true;
  const g = $('#dpGame'); if (g) g.hidden = false;
  const r = game.run;
  const introPending = !!r && !r.introDone && r.phase === 'roundChoice';
  if (room && roomReady) {
    room.setScreen('room');
    // v2.3.2 (#41352): 인트로 전화가 울릴 땐 뒤따르는 focus('overview') 로 덮지 않고 바로 전화기 프리셋으로 고정
    if (introPending) { room.focus('phone'); room.setPhone('normal'); }
    else room.focus('overview');
  }
  try { bgm.play(game.run && game.run.phase === 'ending' ? 'escape' : 'ingame'); } catch (_) {}
  try { if (room && roomReady && room.setWallNumber) room.setWallNumber((game.records.goodEndings || 0)); } catch (_) {}
  if (game.run && game.run.announcer === 'bad') {
    game.run.announcer = null;
    setTimeout(() => { subtitle('안내 방송 — “또 돌아오셨군요. 문 너머는… 여전히 여기였습니다.”', { tone: 'red', hold: 4200 }); }, 900);
  }
  if (!opts.resume) renderReadoutIdle();
  renderAll();
  if (introPending) { startIntro(); return; }
  if (r.phase === 'phone') openPhoneModal();
  else if (r.phase === 'ending') openEndingModal();
  else if (r.phase === 'gameover') openGameOverModal();
  else if (r.phase === 'countdown') { startCountdownUI(); }
  else if (r.phase === 'roundChoice') { subtitle(`DEADLINE ${r.deadlineIdx} — 빚 ${fmtNum(r.debt)} 코인을 모아라 (남은 빚 ${fmtNum(Math.max(0, r.debt - r.atm - r.coins))})`, { tone: 'gold', hold: 3000 }); }
  updateSlotHitOverlay(); refreshSlotScreen();
}

// ── v2.3.2 (#41420) < 홈 확인 모달 · (#41428) 창 닫힘 자동저장 ──────────────────
function runInProgress() {
  const r = game.run;
  return !!(r && ['roundChoice', 'playing', 'phone', 'countdown'].includes(r.phase));
}
function autosave() {
  if (suppressAutoSave) return false;
  if (!hasSave) return false;
  const r = game.run;
  if (!r || !runInProgress()) return false;
  try { save(); return true; } catch (_) { return false; }
}
function requestExitHome() {
  if (screenState !== 'room' || !runInProgress() || introActive || modalKind) { goHome(); return; }
  const r = game.run;
  audio.play('tick', { vol: 0.42 });
  openModal('exit', `
    <div class="dp-home-exit">
      <div class="dp-modal-head">
        <small class="dp-mk en">LEAVE RUN · 홈으로 나가기</small>
        <h3>홈으로 나갈까</h3>
        <button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button>
      </div>
      <p class="dp-modal-note">D${r.deadlineIdx} · R${Math.min(r.round, r.roundsTotal)} · ${fmtNum(r.coins + r.atm)} 코인 · 티켓 ${r.tickets}<br><b>저장하고 나가기</b> — 지금 상태를 저장한다. 홈의 <b>이어하기</b>로 돌아올 수 있다.<br><b>끝내기</b> — 이번 런과 저장을 지운다.</p>
      <div class="dp-exit-actions">
        <button type="button" class="dp-btn dp-btn-gold" data-exit="save">저장하고 나가기</button>
        <button type="button" class="dp-btn dp-btn-red" data-exit="discard">끝내기</button>
        <button type="button" class="dp-btn dp-btn-ghost" data-exit="cancel">계속하기</button>
      </div>
    </div>`, 'dp-modal-exit');
}
function exitAction(act) {
  if (act === 'cancel') { closeModal(); return; }
  if (act === 'save') {
    try { save(); } catch (_) {}
    hasSave = validSavedRun();
    closeModal();
    goHome();
    refreshHomeButtons();
    audio.play('ding2', { vol: 0.6 });
    return;
  }
  if (act === 'discard') {
    suppressAutoSave = true;                  // 끝내기 직후에는 pagehide/visibilitychange 자동저장이 다시 저장하지 않게
    try { localStorage.removeItem(LS.run); } catch (_) {}
    hasSave = false;
    closeModal();
    goHome();
    refreshHomeButtons();
    audio.play('tick', { vol: 0.45 });
  }
}

function confirmOverwrite() {
  const r = game.run;
  openModal('confirm', `
    <div class="dp-modal-head">
      <small class="dp-mk en">OVERWRITE · 덮어쓰기</small>
      <h3>저장된 런이 있다</h3>
      <button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button>
    </div>
    <p class="dp-modal-note">지금 <b>D${r.deadlineIdx} · R${Math.min(r.round, r.roundsTotal)} · ${fmtNum(r.coins + r.atm)} 코인 · 티켓 ${r.tickets}</b> 저장이 있다.<br>새 게임을 시작하면 이 저장을 덮어쓴다.</p>
    <div class="dp-modal-actions">
      <button type="button" class="dp-btn dp-btn-red" data-confirm="new">새 게임 시작</button>
      <button type="button" class="dp-btn dp-btn-ghost" data-confirm="cancel">취소</button>
    </div>`, 'dp-modal-confirm');
}

function homeNewGame() {
  if (hasSave && validSavedRun()) { confirmOverwrite(); return; }
  audio.play('mech', { vol: 0.68 });
  suppressAutoSave = false;
  newRun();
  enterRoom();
}

function homeContinue() {
  try { logEvent('run_continue', '이어하기', { deadline: (game.run && game.run.deadlineIdx) || 1 }); } catch (_) {}
  if (!hasSave) return;
  audio.play('mech', { vol: 0.68 });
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
    const cp = completionStats();
    info.innerHTML = `<b>${esc(g.ko)}</b><small class="en">${esc(g.en)} · ${esc(g.role)}</small>
      <p>${esc(g.note)}</p>
      <small>3D 모델 · ${esc(g.by)} — Sketchfab · CC BY 4.0 (WebP 경량화)</small>
      <small class="dp-gal-comp">도감 모델 ${room.loaded().length} / ${room.gallery.length} · 완료율 ${cp.pct}% · 유물 도감 ${cp.charmSeen}/${cp.charmTotal} · 기억 카드 ${cp.cardsOwned}/${cp.cardsTotal}</small>
      ${CREDIT_URL[g.id] ? `<a href="${CREDIT_URL[g.id]}" target="_blank" rel="noopener">${esc(CREDIT_URL[g.id])}</a>` : `<small>CC BY 4.0 — 저작자 표기 (${esc(g.by)})</small>`}`;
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
function chooseSpinsHalf(u) {
  if (introActive || busy || modalKind) return;
  // v3.0.0: 비줌인(overview 등)에서 호출되면 결제 없이 슬롯 정면 줌인만
  if (room && roomReady && screenState === 'room' && room.state().focus !== 'slot') { room.focus('slot'); room.resetLook && room.resetLook(); focusHint('slot'); renderControls(); syncFocusUi('slot'); return; }
  if (roundSummary && roundSummary.open) { dismissRoundSummary(true); return; }
  const r = game.run; if (!r || r.phase !== 'roundChoice') return;
  const cost = spinCostFor(r.deadlineIdx);
  if (r.coins < cost) { startRound('free'); return; }
  if (r.card === 'M03') { audio.play('tick', { vol: 0.5 }); startRound('most'); return; }   // v2.5.1 (P0-5): M03은 Most Spins 전용
  audio.play('tick', { vol: 0.5 });
  startRound(u < 0.5 ? 'most' : 'fewer');
}
function slotButtonPress() {
  const r = game.run; if (!r) return;
  if (room && roomReady) { try { room.pressButton(); } catch (_) {} }
  if (r.phase !== 'playing' || busy) {
    audio.play('impact', { vol: 0.32 });
    subtitle('붉은 버튼 — 라운드 중 충전된 [버튼] 유물을 발동한다', { tone: 'hint', hold: 2000 });
    return;
  }
  const need = btnNeed();
  const idx = r.charms.findIndex((c) => CHARM[c.id] && charmKind(CHARM[c.id]) === 'button' && (c.charge || 0) >= need);
  if (idx >= 0) { useCharm(idx); return; }
  audio.play('impact', { vol: 0.32 });
  const hasBtn = r.charms.some((c) => CHARM[c.id] && charmKind(CHARM[c.id]) === 'button');
  toast(hasBtn ? '버튼 유물이 아직 충전되지 않았다' : '충전형 [버튼] 유물이 없다 — 상점에서 구하라');
  subtitle(hasBtn ? '[버튼] 유물이 충전되면 붉게 빛난다 — 라운드를 마치면 충전!' : '붉은 버튼 — 충전형 [버튼] 유물 발동용', { tone: 'hint', hold: 2200 });
}
// v2.5.1 (P2-2): Key Box 3D 동적 상태 — ??? → > N Φ → 해골/신성한 열쇠 → 수령 후 빈 박스
function keyBoxState(r) {
  // v2.5.2: 모든 데드라인에서 다음 열쇠까지의 조건·진행도를 표시 —
  //   > N Φ(다음 열쇠 데드라인 빚 + 진행 막대) / 해골·성스러운 열쇠 / ???(시체 조각 미완) / 빈 박스
  if (!r) return { mode: 'locked', sub: '???', progress: 0 };
  if (r.keyTaken) return { mode: 'taken' };
  if (r.keyOffer) return { mode: r.keyOffer === 'holy' ? 'holy' : 'skeleton' };
  const dk = game.records.drawerKeys || [];
  const allDrawers = [0, 1, 2, 3].every((i) => !!dk[i]);
  const eq = CORPSE_IDS.filter((id) => r.charms.some((c) => c.id === id)).length;
  const allEq = eq === CORPSE_IDS.length;
  if (allDrawers && allEq) {
    const at = r.keyOfferAt || Math.max(8, r.deadlineIdx + 3);
    const prog = Math.max(0, Math.min(1, r.deadlineIdx / Math.max(1, at)));
    return { mode: 'progress', label: fmtNum(deadlineDebt(at)), sub: `D${at} 열쇠 제안`, progress: prog, near: r.deadlineIdx >= at - 1 };
  }
  const drops = Object.keys(KEY_DROPS).map(Number).sort((a, b) => a - b);
  const nxt = drops.find((d) => d >= r.deadlineIdx && !dk[KEY_DROPS[d] - 1]);
  if (nxt) {
    const k = KEY_DROPS[nxt];
    const prog = Math.max(0, Math.min(1, (r.deadlineIdx - 1) / Math.max(1, nxt - 1)));
    return { mode: 'progress', label: fmtNum(deadlineDebt(nxt)), sub: `D${nxt} 서랍 #${k} 열쇠`, progress: prog, near: r.deadlineIdx >= nxt - 1 };
  }
  // 서랍 4칸은 다 열렸지만 시체 조각 5종 장착 전 — 남은 조각 수 표시
  if (allDrawers && !allEq) return { mode: 'corpses', sub: `시체 ${eq}/5`, progress: eq / CORPSE_IDS.length };
  return { mode: 'locked', sub: '???', progress: 0 };
}
// v2.5.1 (P2-5): 토이폰 — 이번 런 callHistory 이력 모달
function openToyPhoneModal() {
  const r = game.run; if (!r) return;
  const hist = (r.callHistory || []).slice();
  const cards = hist.length ? hist.map((id, i) => {
    const c = CALL_BY_ID[id]; if (!c) return '';
    const tone = c.tone === 'red' ? '붉은 전화' : c.tone === 'white' ? '백색 전화' : '저당 전화';
    return `<div class="dp-toy-line tone-${c.tone}"><b>${String(i + 1).padStart(2, '0')}</b><div><small>${esc(tone)}</small><p>${esc(c.q)}</p><span>${esc(c.desc)}</span></div></div>`;
  }).join('') : '<p class="dp-toy-empty">아직 받은 전화가 없다.</p>';
  openModal('toyphone', `
    <div class="dp-toy">
      <div class="dp-modal-head">
        <small class="dp-mk en">TOY PHONE · 통화 이력</small>
        <h3>이번 런에서 받은 전화 능력</h3>
        <button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button>
      </div>
      <div class="dp-toy-list">${cards}</div>
      <p class="dp-modal-note">전화 능력은 받은 순서대로 이번 런 내내 효과가 유지된다 · 총 ${hist.length}회 수령</p>
    </div>`, 'dp-modal-toyphone');
  audio.play('ding1', { vol: 0.4 });
}
// v2.5.1 (P2-1): 배드/굿 엔딩 컷신 오버레이 (굿 = 일출 + 크레딧 롤 · 배드 = 콘크리트 기둥 위 밀실 + 슬롯 조작판)
function showEndingCut(kind) {
  const old = document.getElementById('dpEndCut'); if (old) old.remove();
  const good = kind === 'good';
  const el = document.createElement('div');
  el.id = 'dpEndCut'; el.className = `dp-endcut ${good ? 'is-good' : 'is-bad'}`;
  if (good) {
    const credits = ['DEBT PIT', '굿 엔딩 · 성역의 문', '', '3D 모델 — Sketchfab CC BY', 'brewed-e · zosfas · ZwiebelGames · DarkShiftStudios', 'mvrc.art · mkky · jtitorsouzadesign · INGSOC1984', 'denis_cliofas · brendanwood872 · mo7amed85 · GetDeadEntertainment', 'Gektark · incg5764 · KarolinaRenkiewicz · risteralline', 'drobluda · plaggy · jvitorsouzadesign', '', '효과음 · BGM — CC0 / CC BY 제작자', '감사합니다 — 벽의 거대 숫자가 하나 늘었습니다'];
    el.innerHTML = `<div class="dp-endcut-sun"></div><div class="dp-endcut-road"></div><div class="dp-endcut-credits">${credits.map((t) => `<p>${esc(t)}</p>`).join('')}</div><small class="dp-endcut-skip">탭하여 건너뛰기</small>`;
  } else {
    el.innerHTML = `<div class="dp-endcut-pillars"></div><div class="dp-endcut-elev"><b>▼</b><span>SLOT</span></div><div class="dp-endcut-caption">문 밖 — 콘크리트 기둥 위로 수많은 밀실이 떠 있다.<br>중앙 엘리베이터의 조작판은 — 또 다른 슬롯머신이었다.</div><small class="dp-endcut-skip">탭하여 건너뛰기</small>`;
  }
  const app = document.getElementById('dpApp') || document.body;
  app.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  const hide = () => { if (el.parentNode) el.parentNode.removeChild(el); };
  el.addEventListener('click', hide);
  return hide;
}
// v2.5.0 (#42427/#42438): 기기 클릭 → 먼저 그 기기 정면 줌인만. 실제 상호작용은 줌인 상태에서만.
const FOCUS_TARGET = { toyphone: 'slot', keybox: 'tickets', arcade: 'slot', slot: 'slot', spinled: 'slot', slotbtn: 'slot', shop: 'shop', charm0: 'shop', charm1: 'shop', charm2: 'shop', charm3: 'shop', shop_reroll: 'shop', atm: 'atm', atm_deposit: 'atm', atm_withdraw: 'atm', tickets: 'tickets', bonus: 'tickets', phone: 'phone', drawer: 'drawer', door: 'door', hatch: 'hatch', posterL: 'posterL', posterR: 'posterR' };
function handlePick(id) {
  if (!id || screenState !== 'room' || modalKind) return;
  if (id === 'arcade') id = 'slot';   // v2.4.2: 슬롯 베젤·본체 클릭도 슬롯으로 (구: arcade 무반응 버그)
  if (id === 'spinled') id = 'slot';
  if (roundSummary && roundSummary.open) dismissRoundSummary(true);
  const r = game.run;
  if (introActive) {
    if (id === 'phone') { answerIntro(); return; }
    toast('먼저 울리는 전화를 받아라 — ☎ 전화 받기');
    return;
  }
  const fzPick = (room && roomReady) ? room.state().focus : 'overview';
  const target = FOCUS_TARGET[id];
  if (fzPick === 'overview') {
    // overview 에서는 정면 줌인만 — 스핀·입금·구매·리롤·통화 등 액션 발동 금지
    if (target) { audio.play('tick', { vol: 0.35 }); room.focus(target); room.resetLook && room.resetLook(); focusHint(target); renderControls(); syncFocusUi(target); }
    return;
  }
  if (target && target !== fzPick) {
    // 다른 기기로 시선 전환 — 액션 없이 그 기기 정면 줌인만
    audio.play('tick', { vol: 0.32 }); room.focus(target); room.resetLook && room.resetLook(); focusHint(target); renderControls(); syncFocusUi(target);
    return;
  }
  if (id === 'slotbtn') { slotButtonPress(); return; }
  // v2.2 — 유물 상점 3D 진열장 선택 · 리롤 · ATM 캡 · 기한 박스
  if (id === 'shop') { audio.play('ding1', { vol: 0.4 }); openSide('shop'); if (room && roomReady) room.focus('shop'); focusHint('shop'); return; }
  if (id && id.indexOf('charm') === 0) {
    // v2.4.2 (#41988): 유물 구매 2단계 — 1차 클릭 = 선택 강조 + 상세 정보(결제 0) · 선택 상태 재클릭(또는 구매 버튼) = 확인 모달
    const i = parseInt(id.slice(5), 10);
    const off = (r.shopOffers || [])[i];
    const wasSel = (shopSel === i);          // openSide→hideShopTip 이 선택을 지우므로 먼저 기억
    openSide('shop');
    if (room && roomReady) room.focus('shop');
    if (!off || off.sold) { toast('판매 완료된 칸이다'); audio.play('buzz', { vol: 0.3 }); return; }
    if (busy) return;
    if (wasSel) { openBuyConfirm(i); return; }
    selectShopCell(i);
    return;
  }
  if (id === 'shop_reroll') { openSide('shop'); if (room && roomReady) { room.pressReroll(); room.focus('shop'); } rerollShop(); return; }
  if (id === 'atm_deposit') { openSide('atm'); if (room && roomReady) { room.focus('atm'); room.bumpAtm(); } atmAction('dep5'); return; }
  if (id === 'atm_withdraw') { openSide('atm'); if (room && roomReady) { room.focus('atm'); room.bumpAtm(); } atmAction('wd5'); return; }
  if (id === 'tickets') { audio.play('tick', { vol: 0.35 }); if (room && roomReady) room.focus('tickets'); focusHint('tickets'); return; }
  if (id === 'toyphone') { openToyPhoneModal(); return; }
  if (id === 'keybox') {
    audio.play('tick', { vol: 0.35 });
    if (r.keyOffer) { openKeyOfferModal(r.keyOffer); return; }
    const ks = keyBoxState(r);
    toast(ks.mode === 'taken' ? '열쇠 박스는 비어 있다' : ks.mode === 'progress' ? `열쇠 박스 — ${ks.sub} · 임계 빚 ${ks.label} Φ` : ks.mode === 'corpses' ? `열쇠 박스 — ${ks.sub} (시체 조각 5종을 모두 장착해야 열린다)` : '열쇠 박스 — 아직 조건이 어둠 속에 있다 (서랍 4칸 + 시체 조각 5종 장착)');
    if (room && roomReady) room.focus('tickets');
    return;
  }
  if (id === 'bonus') { audio.play('tick', { vol: 0.35 }); if (room && roomReady) room.focus('tickets'); focusHint('bonus'); return; }
  if (id === 'posterL') { if (fzPick !== 'posterL') { room.focus('posterL'); focusHint('posterL'); return; } openPosterModal('L'); return; }
  if (id === 'posterR') { if (fzPick !== 'posterR') { room.focus('posterR'); focusHint('posterR'); return; } openPosterModal('R'); return; }
  if (id === 'slot') {
    focusHint('slot');
    if (r.phase === 'playing' && !busy) { doSpin(); return; }
    audio.play('tick', { vol: 0.3 });
    return;
  }
  if (id === 'atm') { audio.play('ding1', { vol: 0.4 }); openSide('atm'); if (room && roomReady) room.focus('atm'); focusHint('atm'); return; }
  if (id === 'phone') {
    audio.play('ding1', { vol: 0.4 }); focusHint('phone');
    if (room && roomReady) room.focus('phone');
    if (r.phase === 'phone') { if (modalKind !== 'phone') openPhoneModal(); }
    else if (r.callHeld && r.pendingCall) { openPhoneModal(); }
    else if (game.canPickUpCall()) { openPhoneModal(); }
    else toast('전화가 울리지 않는다 — 데드라인을 클리어하면 비밀 전화가 걸려온다');
    return;
  }
  if (id === 'drawer') { audio.play('ding1', { vol: 0.4 }); openSide('charms'); focusHint('drawer'); return; }
  if (id === 'hatch') { audio.play('tick', { vol: 0.35 }); if (room && roomReady) room.rattleHatch && room.rattleHatch(); focusHint('hatch'); return; }
  if (id === 'door') {
    audio.play('tick', { vol: 0.35 });
    if (r.keyTaken) { openDoorWithKey(); return; }
    if (room && roomReady) room.focus('door'); focusHint('door'); return;
  }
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
  try { updateBuyNow(); } catch (_) {}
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
    const introBtn = t.closest('[data-intro]');
    if (introBtn) {
      const act = introBtn.getAttribute('data-intro');
      audio.play('tick', { vol: 0.45 });
      if (act === 'brief') openIntroBrief();
      else if (act === 'detail') openIntroGuide(0);
      else finishIntro(false);
      return;
    }
    const guideBtn = t.closest('[data-guide]');
    if (guideBtn) { audio.play('tick', { vol: 0.45 }); introGuideAct(guideBtn.getAttribute('data-guide')); return; }
    const exitBtn = t.closest('[data-exit]');
    if (exitBtn) { exitAction(exitBtn.getAttribute('data-exit')); return; }
    const confirmBtn = t.closest('[data-confirm]');
    if (confirmBtn) {
      const act = confirmBtn.getAttribute('data-confirm');
      if (act === 'new') { closeModal(); audio.play('mech', { vol: 0.5 }); newRun(); enterRoom(); }
      else closeModal();
      return;
    }
    if (t.closest('#dpIntroAnswer')) { answerIntro(); return; }
    if (t.closest('#dpSlotHitL')) { if (!lookDragGuard()) chooseSpinsHalf(0.25); return; }
    if (t.closest('#dpSlotHitR')) { if (!lookDragGuard()) chooseSpinsHalf(0.75); return; }
    if (t.closest('#dpRetro')) { toggleRetro(); return; }
    const callBtn = t.closest('[data-call]');
    if (callBtn) { chooseCall(callBtn.getAttribute('data-call')); return; }
    if (t.closest('[data-decline]')) { declineCall(); return; }
    if (t.closest('[data-callreroll]')) { rerollPhone(); return; }
    if (t.closest('[data-callhold]')) { holdCall(); return; }
    if (t.closest('[data-callskip]')) { skipCall(); return; }   // v3.0.0: 1차 클릭=확인 단계(armed), 2차 클릭에만 넘김
    if (t.closest('#dpCdAnchor')) { useAnchorNow(); return; }
    if (t.closest('#dpCdShop')) { openSide('shop'); return; }
    if (t.closest('#dpCdDrawer')) { audio.play('tick', { vol: 0.4 }); openSide('charms'); return; }
    if (t.closest('#dpCdPay')) { atmAction('pay'); return; }
    if (t.closest('#dpFlashCut')) { toggleFlashCut(); return; }
    if (t.closest('#dpSpeed')) { cycleSpeed(); return; }
    if (t.closest('#dpBuyNow')) { const idx = Number(t.closest('#dpBuyNow').dataset.idx); if (Number.isFinite(idx)) openBuyConfirm(idx); return; }
    if (t.closest('#dpShopReroll')) { if (t.closest('#dpShopReroll').disabled) return; rerollShop(); return; }
    if (t.closest('#dpRoundSumNext')) { dismissRoundSummary(); return; }
    const bcAct = t.closest('[data-buyact]');
    if (bcAct) {
      const act = bcAct.getAttribute('data-buyact');
      if (act === 'cancel') { audio.play('tick', { vol: 0.35 }); closeModal(); }
      else if (act === 'ok') { const i = Number(bcAct.getAttribute('data-idx')); closeModal(); if (Number.isFinite(i)) buyOffer(i); }
      return;
    }
    if (t.id === 'dpModalBack') { if (['records', 'help', 'credits', 'confirm', 'buyconfirm'].includes(modalKind)) closeModal(); return; }

    // home
    if (t.closest('#dpHomeNew')) { homeNewGame(); return; }
    if (t.closest('#dpHomeContinue')) { homeContinue(); return; }
    if (t.closest('#dpHomeGallery')) { showGallery(); return; }
    if (t.closest('#dpHomeRecords')) { audio.play('ding1', { vol: 0.4 }); showRecordsModal(); return; }
    if (t.closest('#dpHomeHelp')) { showHelpModal(); return; }
    if (t.closest('#dpHomeCredits')) { audio.play('ding1', { vol: 0.4 }); showCreditsModal(); return; }
    if (t.closest('#dpHomePatchNotes')) { audio.play('ding1', { vol: 0.4 }); showWhatsNew(true); return; }
    if (t.closest('#dpUpdateReload')) { audio.play('ding1', { vol: 0.4 }); try { location.reload(); } catch (_) {} return; }

    // top bar
    if (t.closest('#dpToHome')) { requestExitHome(); return; }
    if (t.closest('#dpBackOv')) { exitFocusBack(); return; }
    if (t.closest('#dpMute')) { audio.setMuted(!audio.muted); bgm.setMuted(audio.muted); updateMuteBtn(); return; }
    if (t.closest('#dpRecords')) { audio.play('ding1', { vol: 0.4 }); showRecordsModal(); return; }
    if (t.closest('#dpHelp')) { showHelpModal(); return; }

    // v2.3.2: 좌/우 회전 화살표
    if (t.closest('#dpLookL')) { rotateRoom(-1); return; }
    if (t.closest('#dpLookR')) { rotateRoom(1); return; }

    // camera bar
    const camBtn = t.closest('.dp-cam');
    if (camBtn) {
      const cam = camBtn.dataset.cam;
      cancelIntroLock();
      audio.play('tick', { vol: 0.42 });
      if (cam === 'atm') { openSide('atm'); return; }
      if (cam === 'shop') { openSide('shop'); return; }
      if (cam === 'drawer') { openSide('charms'); return; }
      if (sidebarOpen) closeSide();
      if (cam === 'phone') { if (room && roomReady) room.focus('phone'); focusHint('phone'); renderControls(); syncFocusUi('phone'); return; }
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
    if (buyBtn && !buyBtn.disabled) { openBuyConfirm(Number(buyBtn.getAttribute('data-buy'))); return; }
    if (t.closest('[data-reroll]')) { rerollShop(); return; }

    // charms
    const useBtn = t.closest('[data-use]');
    if (useBtn && !useBtn.disabled) { useCharm(Number(useBtn.getAttribute('data-use'))); return; }
    const sellBtn = t.closest('[data-sell]');
    if (sellBtn && !sellBtn.disabled) { sellCharm(Number(sellBtn.getAttribute('data-sell'))); return; }
    // v2.4 서랍 · 열쇠 · 메모리 팩 · 기억 카드
    const storeBtn = t.closest('[data-store]');
    if (storeBtn && !storeBtn.disabled) { storeCharmToDrawer(Number(storeBtn.getAttribute('data-store')), Number(storeBtn.getAttribute('data-slot'))); return; }
    const takeBtn = t.closest('[data-take]');
    if (takeBtn && !takeBtn.disabled) { takeCharmFromDrawer(Number(takeBtn.getAttribute('data-take'))); return; }
    if (t.closest('#dpPackBtn')) { claimPack(); return; }
    const keyBtn = t.closest('[data-key]');
    if (keyBtn) { keyAction(keyBtn.getAttribute('data-key')); return; }
    if (t.closest('#dpHomeCards')) { audio.play('ding1', { vol: 0.4 }); openMemoryCardsModal(); return; }
    const cardBtn = t.closest('[data-card]');
    if (cardBtn && !cardBtn.disabled) { selectMemoryCard(cardBtn.getAttribute('data-card')); return; }
    if (t.closest('#dpHardToggle')) { toggleHardMode(); return; }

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
    if (tourActive) { tourSkip(); return; }          // v2.2: 투어 중 터치 = 즉시 스킵
    if (!room || !roomReady) return;
    if (room.lookMoved && room.lookMoved()) return;  // v2.3.2: 시선 드래그(8px↑)로 이어진 pointerup 은 클릭/픽 아님
    // 1) 3D 슬롯 스크린 UV 레이캐스트 (좌/우 절반 = 7 / 3 SPINS)
    try {
      const uv = room.pickScreenUV ? room.pickScreenUV(e.clientX, e.clientY) : null;
      if (uv && screenState === 'room' && !modalKind) {
        if (introActive) { answerIntro(); return; }
        // v3.0.0: 줌인(focus==='slot') 상태에서만 CRT 직접 선택/스핀 허용 — overview 에선 아래 pickAt→handlePick 이 'slot' 줌인만 수행
        const fzUv = room.state().focus;
        if (fzUv === 'slot') {
          if (game.run.phase === 'roundChoice' && !busy) { chooseSpinsHalf(uv.u); return; }
          if (game.run.phase === 'playing' && !busy) { doSpin(); return; }
        } else {
          // v3.0.0: 비줌인에서 슬롯 화면을 누르면 결제 없이 슬롯 정면으로 줌인만
          room.focus('slot'); try { room.resetLook && room.resetLook(); } catch (_) {}
          try { focusHint('slot'); syncFocusUi('slot'); renderControls(); } catch (_) {}
          return;
        }
      }
    } catch (_) {}
    const id = room.pickAt(e.clientX, e.clientY);
    if (id) handlePick(id);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!room || !roomReady || screenState !== 'room') return;
    try {
      const id = tourActive ? null : room.pickAt(e.clientX, e.clientY);
      cv.style.cursor = id ? 'pointer' : 'default';
      if (id === 'slotbtn') { try { room.setBtnHover(true); } catch (_) {} } else { try { room.setBtnHover(false); } catch (_) {} }
      try { if (room.setHoverId) room.setHoverId(id); } catch (_) {}
      updateShopTip(id, e.clientX, e.clientY);
      if (!modalKind) hoverHint(id);
    } catch (_) {}
  });
  cv.addEventListener('pointerleave', () => { try { hoverHint(null); } catch (_) {} try { room && room.setBtnHover && room.setBtnHover(false); } catch (_) {} try { room && room.setHoverId && room.setHoverId(null); } catch (_) {} hideShopTip(); });

  document.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      if (document.activeElement && ['INPUT', 'TEXTAREA', 'BUTTON', 'A'].includes(document.activeElement.tagName)) return;
      if (screenState === 'room' && game.run && game.run.phase === 'playing' && !busy && !introActive && room && roomReady && room.state().focus === 'slot') { e.preventDefault(); doSpin(); }
    }
    if (e.key === 'Escape') {
      if (modalKind && modalKind !== 'phone') { if (['records', 'help', 'credits', 'buyconfirm', 'buy', 'poster', 'key'].includes(modalKind)) { closeModal(); modalKind = null; } }   // v3.0.0: 전화 통화는 Esc 로 닫히지 않는다 (선택/보류/넘기기로만)
      if (sidebarOpen) closeSide();
      else if (screenState === 'room' && room && roomReady && !modalKind && game.run && room.state().focus !== 'overview') exitFocusBack();
    }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && screenState === 'room' && !modalKind) {
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      rotateRoom(e.key === 'ArrowRight' ? 1 : -1);
    }
  });
}

function updateMuteBtn() {
  const b = $('#dpMute');
  if (!b) return;
  let st = null; try { st = bgm.state(); } catch (_) {}
  const blocked = !audio.muted && !!st && !!st.scene && !(st.playing && (st.playing[0] || st.playing[1]));
  b.textContent = audio.muted ? '🔇' : '🔊';
  b.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
  b.classList.toggle('off', audio.muted);
  b.classList.toggle('blocked', blocked);
  b.title = audio.muted ? '소리 꺼짐 — 클릭해 켜기' : (blocked ? '소리 대기 중 — 화면을 한 번 누르면 재생' : '소리 켜짐');
}
function toggleRetro(force) {
  retroOn = force != null ? !!force : !retroOn;
  try { localStorage.setItem('debtPit_v1_retro', retroOn ? '1' : '0'); } catch (_) {}
  document.body.classList.toggle('dp-noretro', !retroOn);
  const b = $('#dpRetro'); if (b) { b.classList.toggle('on', retroOn); b.setAttribute('aria-pressed', retroOn ? 'true' : 'false'); }
  audio.play('tick', { vol: 0.35 });
}
// ── v2.4.1 (1.3 접근성): 화면 번쩍임 감소 토글 · 포스터 고대비 확대 보기 · 완료율 ──────
function updateFlashCutBtn() {
  const b = $('#dpFlashCut');
  document.body.classList.toggle('dp-flashcut', flashCut);
  try { if (room && roomReady && room.setReducedFlash) room.setReducedFlash(flashCut); } catch (_) {}
  if (!b) return;
  b.classList.toggle('on', flashCut);
  b.setAttribute('aria-pressed', flashCut ? 'true' : 'false');
  b.title = flashCut ? '화면 번쩍임 감소 ON — 전체화면 플래시·화면 흔들림 완화' : '화면 번쩍임 감소 OFF';
}
function toggleFlashCut(force) {
  flashCut = force != null ? !!force : !flashCut;
  try { localStorage.setItem('debtPit_v1_flashcut', flashCut ? '1' : '0'); } catch (_) {}
  updateFlashCutBtn();
  audio.play('tick', { vol: 0.35 });
  toast(flashCut ? '화면 번쩍임 감소 ON — 잭팟·666 방 플래시 완화' : '화면 번쩍임 감소 OFF');
}
function openPosterModal(side) {
  const s = (String(side).toUpperCase() === 'L') ? 'L' : 'R';
  let url = ''; try { url = room && room.posterDataURL ? room.posterDataURL(s) : ''; } catch (_) {}
  const title = s === 'L' ? 'SYMBOLS — 심볼 확률 · 가치' : 'PATTERNS — 당첨 패턴 · 배율';
  const sub = s === 'L' ? '현재 등장 확률 · 기본 코인 가치 · 심볼 배수 (실시간)' : '모든 패턴의 모양 · 현재 배율 (실시간)';
  if (!url) { toast('포스터를 아직 읽을 수 없다', 'red'); return; }
  openModal('poster', `
    <div class="dp-modal-head">
      <small class="dp-mk en">WALL POSTER · 고대비 확대 보기</small>
      <h3>${title}</h3>
      <button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button>
    </div>
    <p class="dp-modal-note">${sub}</p>
    <div class="dp-poster-zoom"><img src="${url}" alt="${title}"></div>
    <div class="dp-modal-actions"><button type="button" class="dp-btn dp-btn-gold" data-close="1">닫기</button></div>
  `, 'dp-modal-poster');
  audio.play('tick', { vol: 0.4 });
}
function codexSeenCount() {
  const seen = game.records.charmsSeen || {}; let n = 0;
  for (const c of CHARMS) if (seen[c.id]) n++;
  return n;
}
function completionStats() {
  const rec = game.records;
  const charmSeen = codexSeenCount();
  const cardsOwned = Object.keys(rec.cards || {}).length;
  const escaped = (rec.escapes || 0) > 0 ? 1 : 0;
  const total = CHARMS.length + MEMORY_CARDS.length + 1;
  return { charmSeen, charmTotal: CHARMS.length, cardsOwned, cardsTotal: MEMORY_CARDS.length, escaped, total, pct: Math.round(((charmSeen + cardsOwned + escaped) / Math.max(1, total)) * 100) };
}
function buildSlotHitOverlay() {
  const root = $('#dpSlotHit');
  if (!root) return;
  root.innerHTML = `<button type="button" class="dp-slot-half" id="dpSlotHitL" aria-label="7 SPINS"><i>7 SPINS</i></button><button type="button" class="dp-slot-half" id="dpSlotHitR" aria-label="3 SPINS"><i>3 SPINS</i></button>`;
  slotHitEl = root; slotHitL = $('#dpSlotHitL'); slotHitR = $('#dpSlotHitR');
}

// ── boot ─────────────────────────────────────────────────────────────────────
// ── v3.0.0: 새 업데이트 알림(version.json) + What's New 패치노트 ───────────────
const WHATS_NEW_KEY = 'dp.seenVersion';
const UPDATE_NOTES_FALLBACK = [
  "🔧 v3.0.1 마감 패치 — 시점 바와 승리 패턴 바(예: +2 레몬 LINE-3)가 겹치지 않게 정리하고, 폰 세로 overview에서 SYMBOLS·PATTERNS 포스터 제목이 HUD와 천장 배관에 가리지 않고 온전히 보이도록 카메라를 조정했습니다. 가로 폰에서는 자막이 시점 버튼·스핀 버튼을 덮지 않으며, 상점 구매·리롤 버튼도 시점 바와 4px 간격을 둡니다",
  '실사 3D 소품 5종 · 고해상도 포스터 · 스팀 인디 UI 전면 리디자인',
  '좌상단 HUD 정리 · 슬롯 정면 줌인 확대 · 전면 버튼 접지와 금색 발광',
  '레이어링 사운드 · 전화/실수 결제 방지 · 세세한 설명 9장 · What\'s New',
];
let updateInfo = null;
function verNum(str) { try { const m = String(str || '').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0); return (m[0] || 0) * 100 + (m[1] || 0) * 10 + (m[2] || 0); } catch (_) { return 0; } }
async function checkUpdateBanner() {
  try {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 6000) : null;
    const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    updateInfo = data || null;
    const cur = verNum(DP_VERSION);
    const bar = $('#dpUpdateBanner'); const txt = $('#dpUpdateBannerTxt');
    if (data && Number(data.v) > cur) {
      if (txt) txt.textContent = `새 업데이트 ${data.label || ('v' + data.v)} 출시 — 새로고침`;
      if (bar) bar.hidden = false;
      return data;
    }
    if (bar) bar.hidden = true;
    return data;
  } catch (_) { return null; }
}
function whatsNewNotes() {
  try { if (updateInfo && Array.isArray(updateInfo.notes) && updateInfo.notes.length) return updateInfo.notes; } catch (_) {}
  return UPDATE_NOTES_FALLBACK;
}
function showWhatsNew(manual) {
  if (introActive) return;
  const notes = whatsNewNotes();
  const rows = notes.map((n, i) => `<li><span class="wn-num en tabular">${String(i + 1).padStart(2, '0')}</span><span>${esc(n)}</span></li>`).join('');
  openModal('whatsnew', `
    <div class="dp-wn">
      <div class="dp-modal-head"><div><small class="dp-mk en">WHAT'S NEW · ${esc(DP_LABEL)}</small><h3>What's New ${esc(DP_LABEL)}</h3></div><button type="button" class="dp-modal-x" data-close="1" aria-label="닫기">✕</button></div>
      <ul class="dp-wn-list">${rows}</ul>
      <div class="dp-modal-actions"><button type="button" class="dp-btn dp-btn-gold" data-close="1">확인</button></div>
    </div>`, 'dp-modal-whatsnew');
}
function markWhatsNewSeen() { try { localStorage.setItem(WHATS_NEW_KEY, DP_VERSION); } catch (_) {} }
async function maybeAutoWhatsNew() {
  try {
    // v3.0.1: version.json 노트를 아직 못 받았으면 먼저 받아 최신 패치노트로 연다 (느린 네트워크에서 구버전 폴백 노트 방지)
    if (!updateInfo) { try { await checkUpdateBanner(); } catch (_) {} }
    if (localStorage.getItem(WHATS_NEW_KEY) !== DP_VERSION && screenState === 'home' && !modalKind && !introActive) showWhatsNew(false);
  } catch (_) {}
}
function updatePresenceBadge() {
  const n = (() => { try { return countOnline(); } catch (_) { return 0; } })();
  const nEl = $('#dpPresenceN'); if (nEl) nEl.textContent = String(n);
  const badge = $('#dpPresenceBadge'); if (badge) { badge.hidden = false; badge.classList.toggle('zero', n <= 0); badge.title = '지금 DEBT PIT에 접속 중인 플레이어 (실시간)'; }
}
function init() {
  recomputeSpeed(); updateSpeedBtn();
  buildHud();
  const canvas = $('#dpReels');
  const reelFx = $('#dpFx');
  reels = new Reels({
    canvas, fxCanvas: reelFx,
    onColumnStop: (c) => { playReelStopSfx(c); },
  });
  reels.overlay = (g, W, H) => { try { drawSlotOverlay(g, W, H); } catch (_) {} };
  buildSlotHitOverlay();
  bindEvents();
  updateMuteBtn();
  // v3.0.0: 실시간 접속자(홈 공개 배지 · 관리자 접속자 목록) + 관리자 전용 유저 로그
  try { initPresence(); subscribePresence(updatePresenceBadge); updatePresenceBadge(); } catch (_) {}
  try { checkUpdateBanner(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdateBanner(); }); setTimeout(maybeAutoWhatsNew, 900); } catch (_) {}
  try { window.addEventListener('error', (ev) => { try { logEvent('error', String((ev && ev.message) || 'error').slice(0, 140)); } catch (_) {} }); } catch (_) {}
  document.body.classList.toggle('dp-noretro', !retroOn);
  updateFlashCutBtn();
  const rb = $('#dpRetro'); if (rb) { rb.classList.toggle('on', retroOn); rb.setAttribute('aria-pressed', retroOn ? 'true' : 'false'); }
  bgm.muted = audio.muted;
  try { bgm.play('home'); } catch (_) {}
  // 탭 전환/백그라운드 시 모든 BGM 즉시 pause, 복귀 시 재개 (#40114)
  document.addEventListener('visibilitychange', () => { try { bgm.setHidden(document.hidden); } catch (_) {} if (document.hidden) { try { stopSpinTicks(); stopCountdownUI(); audio.stopAllLoops(); } catch (_) {} } });
  // v2.2 — iOS Safari BGM 해금: 모든 사용자 제스처마다 잠겨 있으면 재시도 (once:false)
  const unlockAudio = () => {
    try { audio.unlock(); } catch (_) {}
    try { bgm.unlock(); } catch (_) {}
    try { updateMuteBtn(); } catch (_) {}
  };
  for (const ev of ['pointerdown', 'touchstart', 'click', 'keydown']) window.addEventListener(ev, unlockAudio, { passive: true, capture: true });
  // v3.0.0: 모든 버튼 탭에 무거운 기계식 스위치 클릭 레이어 (싸구려 틱 금지)
  window.addEventListener('pointerdown', (e) => {
    try {
      const el = e.target && e.target.closest ? e.target.closest('button, .dp-cam, .dp-mitem, .dp-buy, .dp-reroll, .dp-tab') : null;
      if (!el || el.disabled) return;
      if (el.id === 'dpSpinBtn') return;                    // 레버는 leverPull 레이어가 담당
      audio.layered('uiClick');
    } catch (_) {}
  }, { passive: true, capture: true });
  try { bgm.play('home'); } catch (_) {}
  try { updateMuteBtn(); } catch (_) {}
  // 카메라 바 활성 표시 + 슬롯 스크린 투명 히트 영역 동기화 (#40285)
  if (camSyncTimer) clearInterval(camSyncTimer);
  camSyncTimer = setInterval(() => {
    try {
      // v2.4.1: 받을 수 있는 전화가 대기 중이면 전화기가 미세하게 흔들린다 (실제 흔들림은 room3d 가 2.4s 간격으로 짧게 처리)
      const waiting = screenState === 'room' && !modalKind && !introActive && !!game.run && (game.ringingNow() || !!(game.run.callHeld && game.run.pendingCall));
      if (room && roomReady && room.setPhoneWaiting) room.setPhoneWaiting(waiting);
      // v2.4.2 (#42068): 벨소리 루프는 '울리는 동안(아직 안 받았을 때)'에만 — 수락 즉시 정지
      if (screenState === 'room' && !modalKind && !introActive && game.run && !(roundSummary && roundSummary.open)) {
        if (game.ringingNow()) audio.loop(game.run.pendingCall === 'red' ? 'phoneRed' : 'phoneRing', { vol: 0.3 });
        else { audio.stopLoop('phoneRing'); audio.stopLoop('phoneRed'); }
      }
    } catch (_) {}
    if (screenState !== 'room') return;
    try { syncCamBar(false); } catch (_) {}
    try { updateSlotHitOverlay(); } catch (_) {}
    try {
      const fzNow = room && roomReady ? room.state().focus : '';
      if (fzNow !== lastOverlayFocus) { lastOverlayFocus = fzNow; syncViewOverlays(); syncFocusUi(fzNow); }
    } catch (_) {}
  }, 120);
  // 1초 하트비트: 캔버스 메모리 회수로 슬롯 화면이 비지 않도록 재드로잉 + 텍스처 갱신
  setInterval(() => {
    try { updateMuteBtn(); } catch (_) {}
    try {
      if (screenState !== 'room' || busy || !reels || !room || !roomReady) return;
      reels.draw();
      room.markReelsDirty();
    } catch (_) {}
  }, 1000);
  window.addEventListener('dp-lookdrag', () => { try { cancelIntroLock(); } catch (_) {} });   // v2.3.2: 드래그로 시점을 돌리면 인트로 카메라 고정 해제
  // v2.3.2 (#41428): 창 닫힘·탭 전환 시 진행 중인 런 즉시 자동저장 ('끝내기' 직후엔 suppressAutoSave 로 차단)
  window.addEventListener('pagehide', () => { try { autosave(); } catch (_) {} });
  window.addEventListener('beforeunload', () => { try { autosave(); } catch (_) {} });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { try { autosave(); } catch (_) {} } });
  bootState();
  renderReadoutIdle();
  reels.setGrid(randGrid());
  refreshHomeButtons();

  // 3D room — single WebGL context, priority-loads the 19 exclusive GLBs
  createRoom($('#dpRoom'), {
    onProgress: (id, n, total) => { const st = $('#dpHomeStatus'); if (st) st.textContent = roomReady ? `3D CELL READY · ${n}/${total} MODELS` : `3D CELL LOADING… ${n}/${total}`; },
    onLoaded: (ids) => {
      roomReady = true;
      try { if (reels) room.attachReelsCanvas($('#dpReels')); } catch (_) {}
      if (screenState === 'home') { try { room.setScreen('home'); } catch (_) {} }
      refreshHomeButtons();
      buildGalleryList(); setGalleryItem(gallerySel);
      if (screenState === 'gallery') { try { room.setScreen('gallery'); room.setGallery(gallerySel); } catch (_) {} }
      renderAll();
      updateRoomDisplays();
      refreshSlotScreen();
    },
  }).then((ctl) => {
    room = ctl;
    roomReady = true;
    try { if (reels) room.attachReelsCanvas($('#dpReels')); } catch (_) {}
    room.setScreen(screenState === 'room' ? 'room' : screenState === 'gallery' ? 'gallery' : 'home');
    refreshHomeButtons();
    buildGalleryList(); setGalleryItem(gallerySel);
    renderAll();
    updateRoomDisplays();
    refreshSlotScreen();
    if (screenState === 'room' && game.run && !game.run.introDone && game.run.phase === 'roundChoice' && !introActive) startIntro();
    if (screenState === 'room' && introActive) { try { room.focus('phone'); room.setPhone('normal'); } catch (_) {} syncIntroButtons(); }   // v2.3.2: 방 로딩 완료 직후 인트로 전화기 시점 보장
    if (screenState === 'room' && game.run && game.run.phase === 'countdown') startCountdownUI();
  }).catch((e) => {
    try { console.warn('[dp-room init]', e && e.message); } catch (_) {}
    const st = $('#dpHomeStatus'); if (st) st.textContent = '3D CELL UNAVAILABLE — 2D FALLBACK';
  });

  // QA / debug hooks
  window.__DP__ = {
    version: DP_VERSION, label: DP_LABEL, game, data: DATA, engine: ENG, reels,
    presence: { state: presenceState, online: countOnline, list: getOnline, listAdminLogs, clearAdminLogs, logEvent },
    whatsNew: { show: showWhatsNew, auto: maybeAutoWhatsNew, seen: () => { try { return localStorage.getItem('dp.seenVersion'); } catch (_) { return null; } }, notes: whatsNewNotes },
    update: { check: checkUpdateBanner, info: () => updateInfo, verNum },
    room: () => room,
    state: () => game.run,
    records: () => game.records,
    screen: () => screenState,
    save, renderAll, setTab, closeModal, doSpin, startRound, finishRound, handleDeadlineClear,
    setSpeed: (x) => { qaSpeed = Math.max(0.02, Number(x) || 1); recomputeSpeed(); return speed; },
    setUserSpeed: (m) => { userSpeed = [1, 1.5, 2, 4].includes(Number(m)) ? Number(m) : 1; recomputeSpeed(); updateSpeedBtn(); return { userSpeed, speed }; },
    userSpeed: () => userSpeed,
    cycleSpeed,
    updateBuyNow, startCountdownUI, stopCountdownUI, useAnchorNow, rerollPhone, holdCall, skipCall,
    fx, megaDemo, showMegaText, showMegaFinal, hideMega, fmtBig, reelsRect, megaTierOf,
    fxStats: () => (fx ? fx.stats() : null), fxPin: (b) => { if (fx) fx.pin(b); return true; },
    charmIcon,
    setMod: (sym, mod, pct) => { const sm = game.run && game.run.symMod && game.run.symMod[sym]; if (!sm) return false; sm[mod] = Math.max(0, Number(pct) || 0); return true; },
    sellValue: (i) => game.sellValue(game.run.charms[i]),
    startCountdownNow: () => { const r = game.run; r.round = r.roundsTotal + 1; r.phase = 'playing'; r.spinsLeft = 0; const out = game.endRound(); renderAll(); if (out.type === 'countdown') startCountdownUI(); return out; },
    forceNext: (o) => { game.force = o; },
    animState: () => animState,
    isBusy: () => busy,
    modalKind: () => modalKind,
    grantTickets: (n) => { game.run.tickets += Number(n) || 0; renderAll(); save(); },
    grantCoins: (n) => { game.run.coins += Number(n) || 0; game.trackAssets(); renderAll(); save(); },
    setDeadline: (idx) => {
      const i = Math.max(1, Math.floor(Number(idx) || 1));
      game.run.deadlineIdx = i; game.run.deadlineReached = Math.max(game.run.deadlineReached || 1, i);
      game.run.debt = game.debtFor(i); game.run.round = 1; game.run.roundsTotal = game.run.card === 'M03' ? 7 : (game.run.card === 'M04' ? 1 : 3); game.run.phase = 'roundChoice';
      game.run.spinsLeft = 0; game.run.restockPaidCount = 0; game.refreshShop(true); renderAll(); save();
    },
    giveCharm: (id, trait) => {
      const d = CHARM[id];
      if (!d) return false;
      const kind = charmKind(d);
      if (kind === 'instant') { game.applyInstantCharm(id, () => {}); }
      else {
        game.run.charms.push({ id, charge: kind === 'button' ? (d.charges || 1) : 0, trait: trait || null, uses: 0 });
        if (trait && TRAITS[trait]) game.records.traitsSeen[trait] = true;
        game.applyCharmOnAcquire(id);
      }
      game.records.charmsSeen[id] = true;
      renderAll(); save(); return true;
    },
    setTickets: (n) => { game.run.tickets = Math.max(0, Number(n) || 0); renderAll(); save(); },
    goHome, enterRoom, showGallery, setGalleryItem, openSide, closeSide, handlePick, subtitle, hoverHint, focusHint,
    rotate: rotateRoom, stations: STATION_ORDER,
    subtitleText: () => { const el = $('#dpSubtitle'); return el ? el.textContent : ''; },
    openPhoneModal, openGameOverModal, openEndingModal, showRecordsModal, showCreditsModal, showHelpModal,
    roomReady: () => roomReady,
    coinsActive: () => !!(room && room.coinsActive && room.coinsActive()),
    burstCoins: (n = 80) => { if (room) room.burstCoins(n, 1); },
    // v2.1 QA hooks
    bgm, slot: () => ({ ...slotUi, win: slotUi.win ? { ...slotUi.win } : null }), introActive: () => introActive,
    answerIntro, finishIntro, startIntro, chooseSpinsHalf, confirmOverwrite, slotButtonPress, toggleRetro,
    setSlotWin, setSlotLed, refreshSlotScreen, updateRoomDisplays, syncCamBar, updateSlotHitOverlay,
    setSlotMode: (m) => { slotUi.mode = m; refreshSlotScreen(); return slotUi.mode; },
    retro: () => retroOn,
    bgmState: () => bgm.state(),
    audioDebug: () => { const st = (window.__dpDebug ? window.__dpDebug.bgmState() : bgm.state()) || {}; const loops = audio.loops ? Array.from(audio.loops.keys()) : []; return Object.assign({}, st, { loops, activeLoops: loops.length, ringPlaying: loops.includes('phoneRing') || loops.includes('phoneRed') }); },
    tourState, tourSkip, unlockAudio: () => { try { audio.unlock(); bgm.unlock(); } catch (_) {} updateMuteBtn(); },
    openGameOverNow: openGameOverModal, openEndingNow: openEndingModal, rerollShop, buyOffer, atmAction,
    homeNew: homeNewGame, homeCont: homeContinue, newRun,
    // v2.3.2 QA hooks
    requestExitHome, exitAction, autosave, syncIntroButtons, lockIntroCamera, runInProgress,
    hasSave: () => hasSave, suppressAutoSave: () => suppressAutoSave, setSuppressAutoSave: (v) => { suppressAutoSave = !!v; return suppressAutoSave; },
    draw666Disk,
    // v2.4 QA hooks
    openMemoryCardsModal, selectMemoryCard, toggleHardMode, claimPack, openKeyOfferModal, keyAction, openDoorWithKey,
    // v2.4.2 QA hooks
    selectShopCell, openBuyConfirm, updateShopReroll, showCoinDelta, dismissRoundSummary, roundSummary: () => (roundSummary || { open: false, data: null }), roundCostSum: () => roundCostSum,
    shopSel: () => shopSel, closeModal, hideShopTip,
    storeCharmToDrawer, takeCharmFromDrawer, selectedCardId, hardModeOn, cardOwned,
    ringingNow: () => game.ringingNow(), canPickUpCall: () => game.canPickUpCall(), pickUpCall: () => game.pickUpCall(),
    memoryCards: MEMORY_CARDS, generalCharms: GENERAL_CHARMS,
    // v2.4.1 QA hooks
    toggleFlashCut, flashCut: () => flashCut, openPosterModal, openIntroBrief, openIntroGuide, introGuideAct,
    introGuideState: () => ({ page: introGuidePage, total: INTRO_GUIDE.length, title: INTRO_GUIDE[introGuidePage] ? INTRO_GUIDE[introGuidePage].t : '' }),
    completionStats, codexSeenCount,
  };

  // v2.5.0: hidden admin console — module only; no DOM, button, or global exists until the code gate passes.
  try {
    import('./admin.js?v=3.0.1').then((m) => m.initAdmin({
      game, data: DATA, api: window.__DP__,
      save, renderAll, refreshHomeButtons, refreshSlotScreen, updateRoomDisplays,
      openPhoneModal, openGameOverModal, openEndingModal, openKeyOfferModal, openDoorWithKey,
      newRun, enterRoom, closeModal,
    })).catch((e) => { try { console.warn('[dp-admin init]', e && e.message); } catch (_) {} });
  } catch (_) {}
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
