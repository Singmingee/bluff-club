// BLUFF CLUB — Singmingee-only ADMIN CONSOLE (dark-gold modal).
// This module is only ever invoked while state.isAdmin === true. Nothing here is mounted
// into the DOM for guests or any other account.

import { icon } from '../core/icons.js';
import { esc, fmt, timeHM } from '../core/util.js';
import { openModal, toast } from '../core/ui.js';
import { GAME_META } from '../core/state.js';
import { SHOP, SHOP_CATS } from '../core/shop.js';
import { loadNotice, saveNotice, clearNotice, cachedNotice } from '../core/notice.js';
import { Net } from '../multi/net.js';

function gameKr(id) {
  return (GAME_META[id] && GAME_META[id].kr) || id || '?';
}

function relTime(ts) {
  const s = Math.max(0, Math.floor((Date.now() - (Number(ts) || 0)) / 1000));
  if (s < 60) return s + '초 전';
  if (s < 3600) return Math.floor(s / 60) + '분 전';
  if (s < 86400) return Math.floor(s / 3600) + '시간 전';
  return Math.floor(s / 86400) + '일 전';
}

export function openAdminConsole(ctx) {
  const { state, audio, fx } = ctx;
  if (!state || !state.isAdmin) return null; // hard guard: never build DOM for non-admins

  let activeTab = 'chips';
  let roomsTimer = null;
  let roomsBusy = false;
  let roomsList = [];
  let roomsError = '';
  let noticeDirty = false;
  let noticeLoading = false;
  let confirmArm = null; // { key, until }

  const shopCountHTML = () => {
    const shop = state.profile.shop;
    return SHOP_CATS.map((cat) => {
      const total = SHOP[cat].items.length;
      const owned = shop.owned[cat] ? shop.owned[cat].length : 0;
      return `<span class="adm-pill ${owned >= total ? 'full' : ''}">${esc(SHOP[cat].kr.split(' ')[0])} <b class="tabular">${owned}/${total}</b></span>`;
    }).join('');
  };

  const html = `
    <div class="adm-console" id="admConsole">
      <div class="adm-hero">
        <div class="adm-hero-l">
          <span class="adm-crown">${icon('crown', 18)}</span>
          <div>
            <b>ADMIN CONSOLE</b>
            <small>관리자 콘솔 · ${esc(state.username || '')} · 계정 <span class="tabular" id="admAcctCount">${state.accountCount()}</span>개</small>
          </div>
        </div>
        <span class="admin-flag">${icon('crown', 11)} ADMIN</span>
      </div>

      <div class="adm-tabs" role="tablist">
        <button type="button" class="adm-tab active" data-adm-tab="chips" role="tab">${icon('coin', 13)} 칩 관리</button>
        <button type="button" class="adm-tab" data-adm-tab="shop" role="tab">${icon('unlock', 13)} 상점 올해금</button>
        <button type="button" class="adm-tab" data-adm-tab="account" role="tab">${icon('sliders', 13)} 계정 · 보너스</button>
        <button type="button" class="adm-tab" data-adm-tab="notice" role="tab">${icon('megaphone', 13)} 공지 배너</button>
        <button type="button" class="adm-tab" data-adm-tab="rooms" role="tab">${icon('users', 13)} 멀티 방 <span class="adm-tab-badge tabular" id="admRoomBadge">–</span></button>
      </div>

      <div class="adm-body">
        <section class="adm-pane active" data-adm-pane="chips">
          <div class="adm-statrow">
            <div class="adm-stat"><span>현재 칩</span><b class="tabular" id="admChipsNow">${fmt(state.chips)}</b></div>
            <div class="adm-stat"><span>최고 칩</span><b class="tabular" id="admBestChips">${fmt(state.bestChips)}</b></div>
            <div class="adm-stat"><span>연승 / 최고</span><b class="tabular" id="admStreakNow">${state.streak} / ${state.bestStreak}</b></div>
          </div>
          <div class="adm-box">
            <h4 class="adm-box-title">CUSTOM AMOUNT · 금액 직접 입력</h4>
            <div class="adm-input-row">
              <input class="field-input tabular" id="admChipAmount" type="number" inputmode="numeric" min="0" step="1000" placeholder="금액 (예: 50000)" aria-label="칩 금액">
              <button type="button" class="btn btn-gold btn-sm" data-adm="chip-add" id="admChipAdd">+ 지급</button>
              <button type="button" class="btn btn-ghost btn-sm" data-adm="chip-set" id="admChipSet">= 설정</button>
              <button type="button" class="btn btn-crimson btn-sm" data-adm="chip-zero" id="admChipZero">0 초기화</button>
            </div>
            <div class="adm-quick">
              <button type="button" class="btn btn-ghost btn-sm" data-adm-quick="10000">+10K</button>
              <button type="button" class="btn btn-ghost btn-sm" data-adm-quick="100000">+100K</button>
              <button type="button" class="btn btn-ghost btn-sm" data-adm-quick="1000000">+1M</button>
              <button type="button" class="btn btn-gold btn-sm" data-adm-quick="10000000">+10M</button>
            </div>
            <p class="adm-hint">${icon('shield', 12)} 모든 칩 조작은 내 계정(현재 프로필)에만 적용되며 최근 기록에 남습니다.</p>
          </div>
        </section>

        <section class="adm-pane" data-adm-pane="shop">
          <div class="adm-box">
            <h4 class="adm-box-title">VIP SHOP COLLECTION · 보유 현황</h4>
            <div class="adm-pills" id="admShopPills">${shopCountHTML()}</div>
            <div class="adm-btnrow">
              <button type="button" class="btn btn-gold" data-adm="unlock-all" id="admUnlockAll">${icon('unlock', 14)} 전 품목 즉시 해금</button>
              <button type="button" class="btn btn-crimson" data-adm="shop-reset" id="admShopReset">${icon('refresh', 14)} 초기화</button>
            </div>
            <p class="adm-hint">${icon('sparkles', 12)} 테이블 펠트 · 카드 뒷면 · 주사위/실린더 스킨 · 칭호 전 품목을 한 번에 해금합니다. 초기화는 기본 보유 상태로 되돌립니다.</p>
          </div>
        </section>

        <section class="adm-pane" data-adm-pane="account">
          <div class="adm-box">
            <h4 class="adm-box-title">BONUS & RECORDS · 보너스 · 기록</h4>
            <div class="adm-btnrow">
              <button type="button" class="btn btn-ghost btn-sm" data-adm="daily-reset" id="admDailyReset">${icon('refresh', 13)} 일일 보너스 쿨타임 리셋</button>
              <button type="button" class="btn btn-emerald btn-sm" data-adm="bailout" id="admBailout">${icon('shield', 13)} 구제금 즉시 지급 (+3,000)</button>
              <button type="button" class="btn btn-crimson btn-sm" data-adm="records-reset" id="admRecordsReset">${icon('trash', 13)} 전적 / 최근 기록 초기화</button>
            </div>
            <p class="adm-hint" id="admDailyState"></p>
          </div>
          <div class="adm-box">
            <h4 class="adm-box-title">TEST VALUES · 연승 · 최고 배수 테스트 값</h4>
            <div class="adm-input-grid">
              <label class="adm-mini-field"><span>현재 연승</span><input class="field-input tabular" id="admStreak" type="number" min="0" step="1" value="${state.streak}"></label>
              <label class="adm-mini-field"><span>최고 연승</span><input class="field-input tabular" id="admBestStreak" type="number" min="0" step="1" value="${state.bestStreak}"></label>
              <label class="adm-mini-field"><span>최고 배수 (×)</span><input class="field-input tabular" id="admBestMult" type="number" min="0" step="0.1" value="${(state.stats['hi-lo'] && state.stats['hi-lo'].best) || 0}"></label>
            </div>
            <div class="adm-btnrow">
              <button type="button" class="btn btn-gold btn-sm" data-adm="stats-apply" id="admStatsApply">${icon('check', 13)} 테스트 값 적용</button>
            </div>
            <p class="adm-hint">${icon('sliders', 12)} 최고 배수는 하이로우 · 러시안 룰렛 기록에 함께 반영됩니다.</p>
          </div>
        </section>

        <section class="adm-pane" data-adm-pane="notice">
          <div class="adm-box">
            <h4 class="adm-box-title">LOUNGE NOTICE · 라운지 상단 한 줄 공지</h4>
            <div class="adm-input-row">
              <input class="field-input" id="admNoticeText" maxlength="80" placeholder="예: 오늘 밤 12시 시즌 오픈! 모두 접속하세요" autocomplete="off" spellcheck="false">
              <button type="button" class="btn btn-gold btn-sm" data-adm="notice-save" id="admNoticeSave">${icon('megaphone', 13)} 공지 저장</button>
              <button type="button" class="btn btn-crimson btn-sm" data-adm="notice-clear" id="admNoticeClear">${icon('trash', 13)} 공지 삭제</button>
            </div>
            <p class="adm-hint" id="admNoticeState">${icon('link', 12)} <span>Firebase /bluffClub/notice에 저장되며, 연결이 안 되면 로컬 저장소에 보관됩니다. (최대 80자)</span></p>
          </div>
        </section>

        <section class="adm-pane" data-adm-pane="rooms">
          <div class="adm-box">
            <div class="adm-rooms-head">
              <h4 class="adm-box-title">LIVE MULTI ROOMS · 활성 멀티 방 현황</h4>
              <button type="button" class="btn btn-ghost btn-sm" data-adm="rooms-refresh" id="admRoomsRefresh">${icon('refresh', 13)} 새로고침</button>
            </div>
            <div class="adm-rooms-status" id="admRoomsStatus">불러오는 중…</div>
            <ul class="adm-rooms" id="admRoomsList"></ul>
          </div>
          <p class="adm-hint">${icon('shield', 12)} Firebase /bluffClub/rooms 기준 · 2.5초마다 자동 갱신 · [방 닫기]는 방과 비밀 데이터를 즉시 삭제합니다.</p>
        </section>
      </div>

      <div class="adm-status" id="admStatus">관리자 콘솔 준비됨 · ${esc(state.username || '')}</div>
    </div>`;

  const modal = openModal({
    title: 'ADMIN <span class="modal-kr">관리자 콘솔</span>',
    sub: 'Singmingee 전용 · 이 화면은 관리자에게만 표시됩니다.',
    html,
    panelCls: 'modal-admin',
    dismissible: true,
    actions: [{ label: '닫기', cls: 'btn-ghost' }],
    onClose() {
      stopRoomPoll();
    },
  });
  if (!modal) return null;
  const back = modal.back;
  const q = (s) => back.querySelector(s);
  const statusEl = q('#admStatus');

  function setStatus(msg, kind = '') {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className = 'adm-status ' + kind;
  }

  function refreshChips() {
    const a = q('#admChipsNow');
    if (a) a.textContent = fmt(state.chips);
    const b = q('#admBestChips');
    if (b) b.textContent = fmt(state.bestChips);
    const s = q('#admStreakNow');
    if (s) s.textContent = `${state.streak} / ${state.bestStreak}`;
    const ac = q('#admAcctCount');
    if (ac) ac.textContent = String(state.accountCount());
  }
  function refreshShop() {
    const p = q('#admShopPills');
    if (p) p.innerHTML = shopCountHTML();
  }
  function refreshAccount() {
    const d = q('#admDailyState');
    if (d) {
      d.innerHTML = `${icon('clock', 12)} 오늘 일일 보너스: <b>${state.dailyAvailable() ? '수령 가능' : '수령 완료'}</b> · 현재 칩 <b class="tabular">${fmt(state.chips)}</b> (구제금 기준 200 미만)`;
    }
    const st = q('#admStreak');
    const bs = q('#admBestStreak');
    const bm = q('#admBestMult');
    if (st) st.value = String(state.streak);
    if (bs) bs.value = String(state.bestStreak);
    if (bm) bm.value = String((state.stats['hi-lo'] && state.stats['hi-lo'].best) || 0);
  }
  function refreshNoticeState() {
    const cur = cachedNotice();
    const el = q('#admNoticeState');
    if (el && cur && cur.text) {
      el.innerHTML = `${icon('megaphone', 12)} <span>게시 중: <b>"${esc(cur.text)}"</b> · ${cur.source === 'cloud' ? 'Firebase 동기화됨' : '로컬 저장'}${cur.ts ? ' · ' + timeHM(cur.ts) : ''}</span>`;
    } else if (el && !noticeLoading) {
      el.innerHTML = `${icon('link', 12)} <span>게시 중인 공지가 없습니다. Firebase /bluffClub/notice에 저장되며, 연결이 안 되면 로컬 저장소에 보관됩니다. (최대 80자)</span>`;
    }
  }

  function stopRoomPoll() {
    if (roomsTimer) {
      clearInterval(roomsTimer);
      roomsTimer = null;
    }
  }
  function startRoomPoll() {
    stopRoomPoll();
    fetchRooms();
    roomsTimer = setInterval(fetchRooms, 2500);
  }

  function renderRooms() {
    const list = q('#admRoomsList');
    const st = q('#admRoomsStatus');
    const badge = q('#admRoomBadge');
    if (badge) badge.textContent = roomsError ? '!' : String(roomsList.length);
    if (!list || !st) return;
    if (roomsError) {
      st.textContent = 'Firebase 연결 실패: ' + roomsError;
      st.className = 'adm-rooms-status err';
    } else {
      st.textContent = roomsBusy && !roomsList.length ? '불러오는 중…' : `${roomsList.length}개 열린 방 · 2.5초마다 자동 갱신`;
      st.className = 'adm-rooms-status';
    }
    if (!roomsList.length) {
      list.innerHTML = `<li class="adm-room-empty">${icon('door', 16)} ${roomsError ? '방 목록을 불러오지 못했어요.' : '현재 열린 멀티 방이 없어요.'}</li>`;
      return;
    }
    list.innerHTML = roomsList
      .map((r) => {
        const names = (r.players || []).map((p) => p.name).filter(Boolean);
        const stateCls = r.status === 'playing' ? 'playing' : 'lobby';
        return `<li class="adm-room" data-room="${esc(r.code)}">
          <span class="adm-room-code en tabular">${esc(r.code)}</span>
          <div class="adm-room-main">
            <b>${esc(gameKr(r.game))} <small class="en">${esc(r.game || '')}</small></b>
            <span class="adm-room-players">${names.length ? esc(names.join(' · ')) : '—'} <small>(${names.length}/${esc(String(r.maxPlayers || '?'))}명)</small></span>
          </div>
          <span class="adm-room-state ${stateCls}">${r.status === 'playing' ? '게임 중' : '대기 중'}</span>
          <span class="adm-room-time">${esc(relTime(r.updatedAt))}</span>
          <button type="button" class="btn btn-crimson btn-sm" data-adm-close-room="${esc(r.code)}" ${r.closing ? 'disabled' : ''}>${icon('close', 12)} 방 닫기</button>
        </li>`;
      })
      .join('');
  }

  async function fetchRooms() {
    if (roomsBusy) return;
    roomsBusy = true;
    try {
      const res = await Net.adminRooms();
      if (res && res.ok) {
        roomsList = res.rooms || [];
        roomsError = '';
      } else {
        roomsList = [];
        roomsError = (res && res.error) || '연결할 수 없어요';
      }
    } catch (e) {
      roomsList = [];
      roomsError = '연결할 수 없어요';
    }
    roomsBusy = false;
    renderRooms();
  }

  function switchTab(tab) {
    activeTab = tab;
    back.querySelectorAll('.adm-tab').forEach((t) => t.classList.toggle('active', t.getAttribute('data-adm-tab') === tab));
    back.querySelectorAll('.adm-pane').forEach((p) => p.classList.toggle('active', p.getAttribute('data-adm-pane') === tab));
    if (tab === 'rooms') startRoomPoll();
    else stopRoomPoll();
    if (tab === 'chips') refreshChips();
    if (tab === 'shop') refreshShop();
    if (tab === 'account') refreshAccount();
    if (tab === 'notice') refreshNoticeState();
  }

  function readAmount() {
    const inp = q('#admChipAmount');
    const raw = inp ? String(inp.value).trim() : '';
    if (raw === '') return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return NaN;
    return Math.floor(n);
  }

  function isArmed(key) {
    return confirmArm && confirmArm.key === key && Date.now() < confirmArm.until;
  }
  function armOrRun(key, btn, label, run) {
    if (isArmed(key)) {
      confirmArm = null;
      btn.dataset.armed = '';
      btn.textContent = label;
      run();
      return;
    }
    confirmArm = { key, until: Date.now() + 2600 };
    btn.dataset.armed = '1';
    btn.textContent = `${label} · 한 번 더 누르기`;
    setStatus('한 번 더 누르면 실행됩니다.', 'err');
    setTimeout(() => {
      if (confirmArm && confirmArm.key === key && Date.now() >= confirmArm.until) {
        confirmArm = null;
        if (btn.isConnected) {
          btn.dataset.armed = '';
          btn.textContent = label;
        }
      }
    }, 2700);
  }

  back.addEventListener('click', async (e) => {
    const tabBtn = e.target.closest('[data-adm-tab]');
    if (tabBtn) {
      audio.click();
      switchTab(tabBtn.getAttribute('data-adm-tab'));
      return;
    }
    const quick = e.target.closest('[data-adm-quick]');
    if (quick) {
      if (!state.isAdmin) return;
      const amt = Number(quick.getAttribute('data-adm-quick')) || 0;
      state.adminGrant(amt);
      audio.cashout();
      setStatus(`칩 +${fmt(amt)} 지급 완료 · 현재 ${fmt(state.chips)}`, 'ok');
      refreshChips();
      refreshAccount();
      refreshShop();
      fx.burst(fx.w / 2, fx.h * 0.4, { count: 16, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [2, 6] });
      return;
    }
    const actEl = e.target.closest('[data-adm]');
    if (actEl) {
      if (!state.isAdmin) return;
      const act = actEl.getAttribute('data-adm');
      if (act === 'chip-add') {
        const amt = readAmount();
        if (amt === null || Number.isNaN(amt) || amt <= 0) {
          audio.error();
          setStatus('지급할 금액을 1 이상으로 입력해 주세요.', 'err');
          return;
        }
        state.adminGrant(amt);
        audio.cashout();
        setStatus(`칩 +${fmt(amt)} 지급 완료 · 현재 ${fmt(state.chips)}`, 'ok');
        refreshChips();
        refreshAccount();
      } else if (act === 'chip-set') {
        const amt = readAmount();
        if (amt === null || Number.isNaN(amt)) {
          audio.error();
          setStatus('설정할 금액을 0 이상으로 입력해 주세요.', 'err');
          return;
        }
        state.adminSetChips(amt);
        audio.cashout();
        setStatus(`칩을 ${fmt(amt)}로 설정했습니다.`, 'ok');
        refreshChips();
        refreshAccount();
      } else if (act === 'chip-zero') {
        state.adminResetChips();
        audio.chip();
        setStatus('칩을 0으로 초기화했습니다.', 'ok');
        refreshChips();
        refreshAccount();
      } else if (act === 'unlock-all') {
        const added = state.adminUnlockAll();
        audio.cashout();
        setStatus(`상점 전 품목 해금 완료 (새로 해금 ${added}개)`, 'ok');
        refreshShop();
      } else if (act === 'shop-reset') {
        armOrRun('shop-reset', actEl, '초기화', () => {
          state.adminResetShop();
          audio.chip();
          setStatus('상점 보유/장착을 기본 상태로 초기화했습니다.', 'ok');
          refreshShop();
        });
      } else if (act === 'daily-reset') {
        state.adminResetDaily();
        audio.chip();
        setStatus('일일 보너스 쿨타임을 리셋했습니다 — 지금 다시 수령 가능!', 'ok');
        refreshAccount();
      } else if (act === 'bailout') {
        state.adminGrantBailout();
        audio.cashout();
        setStatus(`구제금 +${fmt(3000)} 즉시 지급 완료 · 현재 ${fmt(state.chips)}`, 'ok');
        refreshChips();
        refreshAccount();
      } else if (act === 'records-reset') {
        armOrRun('records-reset', actEl, '전적 / 최근 기록 초기화', () => {
          state.adminResetRecords();
          audio.chip();
          setStatus('전적 · 최근 기록 · 연승 · 랭킹 점수를 초기화했습니다.', 'ok');
          refreshChips();
          refreshAccount();
        });
      } else if (act === 'stats-apply') {
        const res = state.adminSetTestStats({
          streak: q('#admStreak') ? q('#admStreak').value : undefined,
          bestStreak: q('#admBestStreak') ? q('#admBestStreak').value : undefined,
          bestMult: q('#admBestMult') ? q('#admBestMult').value : undefined,
        });
        audio.chip();
        setStatus(`테스트 값 적용 — 연승 ${res.streak} / 최고 연승 ${res.bestStreak} / 최고 배수 ×${res.bestMult}`, 'ok');
        refreshChips();
      } else if (act === 'notice-save') {
        const inp = q('#admNoticeText');
        const text = inp ? inp.value : '';
        if (!String(text).trim()) {
          audio.error();
          setStatus('공지 내용을 입력해 주세요.', 'err');
          return;
        }
        setStatus('공지 저장 중…');
        const r = await saveNotice(text);
        if (r.ok) {
          audio.cashout();
          noticeDirty = false;
          if (inp) inp.value = r.notice.text;
          refreshNoticeState();
          setStatus(r.cloud ? '공지 저장 완료 — Firebase /bluffClub/notice 동기화됨' : '공지 저장 완료 — 로컬 저장(Firebase 연결 실패)', 'ok');
        } else {
          audio.error();
          setStatus(r.error || '공지 저장 실패', 'err');
        }
      } else if (act === 'notice-clear') {
        setStatus('공지 삭제 중…');
        const r = await clearNotice();
        audio.chip();
        noticeDirty = false;
        const inp = q('#admNoticeText');
        if (inp) inp.value = '';
        refreshNoticeState();
        setStatus(r.cloud ? '공지 삭제 완료 — Firebase에서도 제거됨' : '공지 삭제 완료 — 로컬 저장됨(Firebase 연결 실패)', 'ok');
      } else if (act === 'rooms-refresh') {
        audio.click();
        roomsBusy = false;
        fetchRooms();
      }
      return;
    }
    const closeBtn = e.target.closest('[data-adm-close-room]');
    if (closeBtn) {
      if (!state.isAdmin) return;
      const code = closeBtn.getAttribute('data-adm-close-room');
      if (!code) return;
      closeBtn.disabled = true;
      audio.click();
      const r = await Net.adminCloseRoom(code);
      if (r && r.ok) {
        setStatus(`멀티 방 ${code} 닫힘`, 'ok');
        toast(`멀티 방 ${code} 닫힘`, 'gold', 1600);
      } else {
        setStatus(`방 ${code} 닫기 실패`, 'err');
      }
      roomsBusy = false;
      fetchRooms();
    }
  });

  const noticeInp = q('#admNoticeText');
  if (noticeInp) {
    noticeInp.addEventListener('input', () => {
      noticeDirty = true;
    });
  }

  // Initial loads
  refreshChips();
  refreshShop();
  refreshAccount();
  noticeLoading = true;
  loadNotice().then((cur) => {
    noticeLoading = false;
    if (noticeInp && !noticeDirty) noticeInp.value = cur && cur.text ? cur.text : '';
    refreshNoticeState();
  });
  refreshNoticeState();

  return modal;
}
