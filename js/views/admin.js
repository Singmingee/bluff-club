// BLUFF CLUB v2.2 — Singmingee-only ADMIN CONSOLE (dark-gold modal).
// This module is only ever invoked while state.isAdmin === true. Nothing here is mounted
// into the DOM for guests or any other account. NEVER mentioned in public What's New / patch notes.
//
// Tabs: 칩 관리(self) · 유저 관리(cloud accounts) · 상점 올해금(self) · 계정·보너스(self) ·
//       공지/점검 배너 · 멀티 방 · 유저 로그 · 버그 제보함

import { icon } from '../core/icons.js?v=3.5.5';
import { esc, fmt, timeHM } from '../core/util.js?v=3.5.5';
import { openModal, toast } from '../core/ui.js?v=3.5.5';
import { GAME_META } from '../core/state.js?v=3.5.5';
import { SHOP, SHOP_CATS } from '../core/shop.js?v=3.5.5';
import { loadNotice, saveNotice, clearNotice, cachedNotice } from '../core/notice.js?v=3.5.5';
import { Net } from '../multi/net.js?v=3.5.5';
import {
  adminListUsers,
  adminUserPreview,
  adminModifyUser,
  listAdminLogs,
  clearAdminLogs,
  listBugReports,
  setBugReportStatus,
  deleteBugReport,
  LOG_TYPES,
  adminListCodes,
  adminSaveCode,
  adminToggleCode,
  adminDeleteCode,
  normalizeCode,
  adminGrantAll,
} from '../core/social.js?v=3.5.5';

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

function fullTime(ts) {
  try {
    const d = new Date(Number(ts) || 0);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${mm}-${dd} ${hh}:${mi}:${ss}`;
  } catch (_) {
    return '';
  }
}

const REPORT_CATS = { bug: '버그 · 오류', balance: '밸런스', suggest: '건의', other: '기타' };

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
  let noticeMaint = false;
  let confirmArm = null; // { key, until }
  // users tab
  let userList = null;
  let userListBusy = false;
  let selectedUser = null;
  let selectedPreview = null;
  // logs tab
  let logsList = null;
  let logsBusy = false;
  let logsPromise = null;      // v3.5.5: in-flight /adminLogs request is shared between console open & tab click (no double download)
  let logsLoadedAt = 0;        // v3.5.5: fresh-cache timestamp so opening the logs tab right after the background load never refetches
  let logsError = '';          // v3.5.5: real failure reason (timeout / http 5xx / …) — cleared on success
  let logRenderCap = 160;      // v3.5.5: [더 보기] pagination instead of a silent hard cap
  let logFilterType = 'all';
  let logFilterQuery = '';
  let logFilterTier = 'all';   // v3.0 #35521: 상세 메타 필터 — 테이블 티어
  let logFilterDiff = 'all';   // v3.0 #35521: 상세 메타 필터 — 난이도
  let logFilterResult = 'all'; // v3.0 #35521: 상세 메타 필터 — 결과
  // v3.5.5: operator/tester logs are shown by default (the old default hid 2,100+ rows incl. the operator's own log
  // and made the feed look empty). Hiding stays one checkbox away, with a visible "N건 숨김 [보기]" badge.
  let logHideStaff = false;
  const STAFF_RE = /(^|[^a-z0-9])(qa|test|tester|testing|bot|house|guest)([^a-z0-9]|$)|^(qa|test|tester|testing|bot|house|guest)\d*$/i;
  let userHideStaff = true; // #30170: hide guest_* / qa* / test* / admin accounts in 유저 관리 by default
  function isStaffLog(r) {
    if (!r) return false;
    if (String(r.role || '').toLowerCase() === 'admin') return true;
    const vals = [r.name, r.uid].filter(Boolean).map((v) => String(v).trim().toLowerCase());
    return vals.some((v) => v === 'singmingee' || v.includes('singmingee') || v === 'admin' || /^guest[_-]/i.test(v) || STAFF_RE.test(v));
  }
  // reports tab
  let reportsList = null;
  let reportsBusy = false;
  let reportFilter = 'open';
  // codes tab
  let codesList = null;
  let codesBusy = false;
  // spectate
  let specCode = null;
  let specTimer = null;
  let specRoom = null;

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
        <button type="button" class="adm-tab" data-adm-tab="users" role="tab">${icon('users', 13)} 유저 관리</button>
        <button type="button" class="adm-tab" data-adm-tab="shop" role="tab">${icon('unlock', 13)} 상점 올해금</button>
        <button type="button" class="adm-tab" data-adm-tab="account" role="tab">${icon('sliders', 13)} 계정 · 보너스</button>
        <button type="button" class="adm-tab" data-adm-tab="notice" role="tab">${icon('megaphone', 13)} 공지 · 점검</button>
        <button type="button" class="adm-tab" data-adm-tab="rooms" role="tab">${icon('door', 13)} 멀티 방 <span class="adm-tab-badge tabular" id="admRoomBadge">–</span></button>
        <button type="button" class="adm-tab" data-adm-tab="logs" role="tab">${icon('clock', 13)} 유저 로그 <span class="adm-tab-badge tabular" id="admLogBadge">–</span></button>
        <button type="button" class="adm-tab" data-adm-tab="reports" role="tab">${icon('chat', 13)} 버그 제보함 <span class="adm-tab-badge tabular" id="admReportBadge">–</span></button>
        <button type="button" class="adm-tab" data-adm-tab="codes" role="tab">${icon('gift', 13)} 코드 관리 <span class="adm-tab-badge tabular" id="admCodeBadge">–</span></button>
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
            <p class="adm-hint">${icon('shield', 12)} 모든 칩 조작은 내 계정(현재 프로필)에만 적용되며 최근 기록에 남습니다. 다른 유저는 [유저 관리] 탭에서 조작하세요.</p>
          </div>
        </section>

        <section class="adm-pane" data-adm-pane="users">
          <div class="adm-box">
            <h4 class="adm-box-title">USER SEARCH · 유저 검색</h4>
            <div class="adm-input-row">
              <input class="field-input" id="admUserQuery" placeholder="닉네임 / 아이디 (비우면 전체)" autocomplete="off" spellcheck="false" aria-label="유저 검색">
              <button type="button" class="btn btn-gold btn-sm" data-adm="user-search" id="admUserSearch">${icon('magnifyingGlass', 13)} 검색</button>
            </div>
            <div class="adm-users-status" id="admUsersStatus">검색어를 입력하고 [검색]을 누르세요.</div>
            <label class="adm-staff-toggle" title="guest_* · qa* · test* · Singmingee(admin) 같은 자동/운영 계정을 기본으로 숨깁니다"><input type="checkbox" id="admUserHideStaff" ${userHideStaff ? 'checked' : ''}> <span>${icon('shield', 12)} 게스트/QA · 운영자 계정 숨기기 <small>(기본 ON — 실제 플레이어만 표시)</small></span></label>
            <ul class="adm-users" id="admUserList"></ul>
          </div>
          <div class="adm-box" id="admUserCard">
            <h4 class="adm-box-title">SELECTED USER · 선택한 유저</h4>
            <div class="adm-usercard-empty" id="admUserCardEmpty">${icon('user', 15)} 검색 결과에서 유저를 선택하세요.</div>
            <div id="admUserCardBody" hidden></div>
          </div>
          <div class="adm-box">
            <h4 class="adm-box-title">EVENT REWARD · 전체 유저 이벤트 보상</h4>
            <div class="adm-input-row">
              <input class="field-input tabular" id="admEventAmount" type="number" min="0" step="1000" placeholder="전체 지급 칩 (예: 5000)" aria-label="이벤트 보상 칩">
              <button type="button" class="btn btn-gold btn-sm" data-adm="event-grant" id="admEventGrant">${icon('gift', 13)} 전체 유저에게 지급</button>
            </div>
            <p class="adm-hint">${icon('megaphone', 12)} 모든 클라우드 계정의 칩에 금액을 더합니다(관리자 제외). 한 번 더 누르면 실행됩니다.</p>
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
            <p class="adm-hint">${icon('sparkles', 12)} 탁자 펠트 5종 · 샷건 스킨 4종 · CRT 컬러 4종 · 칭호 10종 전 품목을 한 번에 해금합니다. 초기화는 기본 보유 상태로 되돌립니다.</p>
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
            <h4 class="adm-box-title">LOUNGE NOTICE · 상단 한 줄 공지 배너</h4>
            <div class="adm-input-row">
              <input class="field-input" id="admNoticeText" maxlength="80" placeholder="예: 오늘 밤 12시 시즌 오픈! 모두 접속하세요" autocomplete="off" spellcheck="false">
              <button type="button" class="btn btn-gold btn-sm" data-adm="notice-save" id="admNoticeSave">${icon('megaphone', 13)} 공지 저장</button>
              <button type="button" class="btn btn-crimson btn-sm" data-adm="notice-clear" id="admNoticeClear">${icon('trash', 13)} 공지 삭제</button>
            </div>
            <div class="adm-btnrow">
              <button type="button" class="btn btn-ghost btn-sm" data-adm="maint-toggle" id="admMaintToggle">${icon('shield', 13)} 점검 모드: <b id="admMaintState">OFF</b></button>
            </div>
            <p class="adm-hint" id="admNoticeState">${icon('link', 12)} <span>Firebase /bluffClub/notice에 저장되며, 연결이 안 되면 로컬 저장소에 보관됩니다. (최대 80자) · 점검 모드를 켜면 모든 화면 상단에 붉은 점검 배너가 표시됩니다.</span></p>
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

        <section class="adm-pane" data-adm-pane="logs">
          <div class="adm-box">
            <div class="adm-rooms-head">
              <h4 class="adm-box-title">USER ACTIVITY LOG · 유저 로그</h4>
              <button type="button" class="btn btn-ghost btn-sm" data-adm="logs-refresh" id="admLogsRefresh">${icon('refresh', 13)} 새로고침</button>
            </div>
            <div class="adm-input-row">
              <select class="field-input adm-select" id="admLogType" aria-label="이벤트 종류">
                <option value="all">전체 이벤트</option>
                ${Object.entries(LOG_TYPES).map(([k, v]) => `<option value="${k}">${esc(v)} (${k})</option>`).join('')}
              </select>
              <input class="field-input" id="admLogQuery" placeholder="유저 닉네임 / 아이디 필터" autocomplete="off" spellcheck="false" aria-label="유저 필터">
              <button type="button" class="btn btn-crimson btn-sm" data-adm="logs-clear" id="admLogsClear">${icon('trash', 13)} 로그 전체 삭제</button>
            </div>
            <div class="adm-input-row adm-log-meta-filters">
              <select class="field-input adm-select" id="admLogTier" aria-label="테이블 티어 필터">
                <option value="all">전체 티어</option>
                <option value="일반">일반</option>
                <option value="VIP 50K">VIP 50K</option>
                <option value="HIGH ROLLER 200K">HIGH ROLLER 200K</option>
              </select>
              <select class="field-input adm-select" id="admLogDiff" aria-label="난이도 필터">
                <option value="all">전체 난이도</option>
                <option value="쉬움">쉬움</option>
                <option value="보통">보통</option>
                <option value="어려움">어려움</option>
                <option value="하드코어">하드코어</option>
                <option value="표준">표준(멀티)</option>
              </select>
              <select class="field-input adm-select" id="admLogResult" aria-label="결과 필터">
                <option value="all">전체 결과</option>
                <option value="승리">승리</option>
                <option value="패배">패배</option>
                <option value="정산">정산</option>
              </select>
            </div>
            <label class="adm-staff-toggle" title="운영자(Singmingee · role=admin)와 테스터/QA 계정(qa · test · tester · bot · house)의 로그를 숨깁니다 — 기본 OFF (모두 표시)"><input type="checkbox" id="admLogHideStaff" ${logHideStaff ? 'checked' : ''}> <span>${icon('shield', 12)} 운영자 · 테스터/QA 계정 로그 숨기기 <small>(기본 OFF — 실제 플레이어 + 운영자 로그 모두 표시)</small></span></label>
            <div class="adm-rooms-status" id="admLogsStatus">불러오는 중…</div>
            <ul class="adm-logs" id="admLogsList"></ul>
          </div>
          <p class="adm-hint">${icon('shield', 12)} Firebase /bluffClub/adminLogs · 로그인 · 게임 시작/종료(승패·칩 증감) · 상점 구매 · 방 생성/입장 · 닉네임 변경이 기록됩니다.</p>
        </section>

        <section class="adm-pane" data-adm-pane="reports">
          <div class="adm-box">
            <div class="adm-rooms-head">
              <h4 class="adm-box-title">BUG REPORTS · 버그 제보함</h4>
              <button type="button" class="btn btn-ghost btn-sm" data-adm="reports-refresh" id="admReportsRefresh">${icon('refresh', 13)} 새로고침</button>
            </div>
            <div class="adm-filterbtns">
              <button type="button" class="btn btn-ghost btn-sm ${reportFilter === 'open' ? 'active' : ''}" data-adm-report-filter="open">미해결</button>
              <button type="button" class="btn btn-ghost btn-sm ${reportFilter === 'resolved' ? 'active' : ''}" data-adm-report-filter="resolved">해결됨</button>
              <button type="button" class="btn btn-ghost btn-sm ${reportFilter === 'all' ? 'active' : ''}" data-adm-report-filter="all">전체</button>
            </div>
            <div class="adm-rooms-status" id="admReportsStatus">불러오는 중…</div>
            <ul class="adm-reports" id="admReportsList"></ul>
          </div>
          <p class="adm-hint">${icon('shield', 12)} Firebase /bluffClub/bugReports · 메인 로비 [버그 제보]로 접수된 내용입니다. [해결]은 상태만 바꾸고, [삭제]는 즉시 지웁니다.</p>
        </section>

        <section class="adm-pane" data-adm-pane="codes">
          <div class="adm-box">
            <div class="adm-rooms-head">
              <h4 class="adm-box-title">CREATE / EDIT CODE · 코드 생성 · 수정</h4>
              <button type="button" class="btn btn-ghost btn-sm" data-adm="codes-refresh" id="admCodesRefresh">${icon('refresh', 13)} 새로고침</button>
            </div>
            <div class="adm-input-row">
              <input class="field-input en tabular" id="admCodeValue" maxlength="24" placeholder="코드 (예: BUCKSHOT22)" autocomplete="off" spellcheck="false" aria-label="코드">
              <input class="field-input tabular" id="admCodeChips" type="number" min="0" step="1000" placeholder="보상 칩 (예: 5000)" aria-label="보상 칩">
              <input class="field-input tabular" id="admCodeMax" type="number" min="0" step="1" placeholder="선착순 인원 (0=무제한)" aria-label="선착순 인원">
            </div>
            <div class="adm-input-row">
              <select class="field-input adm-select" id="admCodeItem" aria-label="보상 아이템">
                <option value="">보상 아이템 없음</option>
                ${SHOP_CATS.map((cat) => SHOP[cat].items.map((it) => `<option value="${cat}:${it.id}">[${esc(SHOP[cat].kr)}] ${esc(it.name)}</option>`).join('')).join('')}
              </select>
              <input class="field-input tabular" id="admCodeExpiresH" type="number" min="0" step="1" placeholder="유효 시간 (0=무기한)" aria-label="유효 시간">
              <button type="button" class="btn btn-gold btn-sm" data-adm="code-save" id="admCodeSave">${icon('check', 13)} 저장</button>
            </div>
            <p class="adm-hint">${icon('shield', 12)} Firebase /bluffClub/codes/{CODE} · 코드는 대문자로 정규화 · 계정당 코드 1회(/bluffClub/codeUses/{userId}/{CODE}) · 기존 코드를 다시 저장하면 수정됩니다(사용 횟수 유지).</p>
          </div>
          <div class="adm-box">
            <div class="adm-rooms-head">
              <h4 class="adm-box-title">CODES · 등록된 코드 목록</h4>
            </div>
            <div class="adm-rooms-status" id="admCodesStatus">불러오는 중…</div>
            <ul class="adm-rooms" id="admCodesList"></ul>
          </div>
          <p class="adm-hint">${icon('shield', 12)} [중지]하면 코드는 남아 있지만 등록할 수 없습니다 · [삭제]는 즉시 지웁니다.</p>
        </section>
      </div>

      <div class="adm-spectate" id="admSpectate" hidden></div>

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
      stopSpectate();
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
    const ms = q('#admMaintState');
    if (ms) ms.textContent = noticeMaint ? 'ON' : 'OFF';
    const tg = q('#admMaintToggle');
    if (tg) tg.classList.toggle('on', noticeMaint);
    if (el && cur && (cur.text || cur.maintenance)) {
      el.innerHTML = `${icon('megaphone', 12)} <span>게시 중: <b>"${esc(cur.text || '')}"</b>${cur.maintenance ? ' · <b class="adm-maint-on">점검 모드 ON</b>' : ''} · ${cur.source === 'cloud' ? 'Firebase 동기화됨' : '로컬 저장'}${cur.ts ? ' · ' + timeHM(cur.ts) : ''}</span>`;
    } else if (el && !noticeLoading) {
      el.innerHTML = `${icon('link', 12)} <span>게시 중인 공지가 없습니다. Firebase /bluffClub/notice에 저장되며, 연결이 안 되면 로컬 저장소에 보관됩니다. (최대 80자) · 점검 모드를 켜면 모든 화면 상단에 붉은 점검 배너가 표시됩니다.</span>`;
    }
  }

  // ---------------- rooms ----------------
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
          <span class="adm-room-state ${stateCls}">${r.status === 'playing' ? '게임 중' : '대기 중'}${r.paused ? ' · 일시정지' : ''}</span>
          <span class="adm-room-time">${esc(relTime(r.updatedAt))}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-adm-spectate="${esc(r.code)}">${icon('eye', 13)} 관전</button>
          <button type="button" class="btn btn-ghost btn-sm" data-adm-room-pause="${esc(r.code)}" data-paused="${r.paused ? '1' : '0'}">${r.paused ? icon('arrowRight', 12) + ' 재개' : icon('timer', 12) + ' 일시정지'}</button>
          <button type="button" class="btn btn-crimson btn-sm" data-adm-close-room="${esc(r.code)}" ${r.closing ? 'disabled' : ''}>${icon('close', 12)} 강제 종료</button>
        </li>`;
      })
      .join('');
  }

  // ---------------- read-only live spectate (👀) ----------------
  function stopSpectate() {
    if (specTimer) { clearInterval(specTimer); specTimer = null; }
    specCode = null;
    const el = q('#admSpectate');
    if (el) { el.hidden = true; el.innerHTML = ''; }
  }

  function renderSpectate() {
    const el = q('#admSpectate');
    if (!el || !specCode) return;
    const r = specRoom;
    if (!r || !r.players) {
      el.innerHTML = `<div class="adm-spec-card"><div class="adm-spec-head"><b class="en">SPECTATE · 관전</b><span class="adm-room-code en tabular">${esc(specCode)}</span><button type="button" class="btn btn-ghost btn-sm" data-adm-spec-close="1">닫기</button></div><p class="adm-rooms-status">방 정보를 불러올 수 없어요 (방이 닫혔을 수 있어요).</p></div>`;
      return;
    }
    const st = r.state || {};
    const plist = Object.values(r.players).map((p) => {
      const id = p.pid;
      const hp = st.hp && st.hp[id] !== undefined ? st.hp[id] : null;
      const isTurn = st.turn === id && !st.finished;
      return `<li class="adm-spec-player ${isTurn ? 'turn' : ''}"><b>${esc(p.name || '?')}${p.isHost ? ' <em class="lb-tag host">HOST</em>' : ''}</b><span>${p.ready ? 'READY' : '대기'}${hp !== null ? ` · ${hp} HP` : ''}${isTurn ? ' · TURN' : ''}</span></li>`;
    }).join('');
    const logs = (st.log || []).slice(0, 6).map((l) => `<li>${esc(l)}</li>`).join('');
    const chat = (st.chat || []).slice(-6).map((c) => `<li><b>${esc(c.name || '?')}</b> ${esc(c.text || '')}</li>`).join('');
    el.innerHTML = `<div class="adm-spec-card">
      <div class="adm-spec-head">
        <b class="en">SPECTATE · 관전 (읽기 전용)</b>
        <span class="adm-room-code en tabular">${esc(specCode)}</span>
        <span class="adm-room-state ${r.status === 'playing' ? 'playing' : 'lobby'}">${r.status === 'playing' ? '게임 중' : '대기 중'}${r.paused ? ' · 일시정지' : ''}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-adm-spec-close="1">닫기</button>
      </div>
      <div class="adm-spec-meta">${esc(r.roomName || (r.hostName || '?') + '의 방')} · ${esc(gameKr(r.game))} · ${Object.keys(r.players).length}/${esc(String(r.maxPlayers || '?'))}명${r.roomPass ? ' · 비밀번호 방' : ''}${st.phase ? ` · phase ${esc(st.phase)}` : ''}${st.pot ? ` · POT ${fmt(st.pot)}` : ''}${st.remaining ? ` · LIVE ${st.remaining.live} / BLANK ${st.remaining.blank}` : ''}</div>
      <ul class="adm-spec-players">${plist}</ul>
      ${logs ? `<div class="adm-spec-sub en">GAME LOG</div><ul class="adm-spec-log">${logs}</ul>` : ''}
      ${chat ? `<div class="adm-spec-sub en">CHAT</div><ul class="adm-spec-log">${chat}</ul>` : ''}
      <p class="adm-hint">${icon('shield', 11)} 1초마다 자동 갱신 · 읽기 전용(관전자는 게임에 영향을 주지 않습니다)</p>
    </div>`;
  }

  async function specTick() {
    if (!specCode) return;
    const r = await Net.adminGetRoom(specCode);
    if (!specCode) return;
    specRoom = r;
    renderSpectate();
  }

  function openSpectate(code) {
    specCode = code;
    specRoom = null;
    const el = q('#admSpectate');
    if (el) el.hidden = false;
    renderSpectate();
    if (specTimer) clearInterval(specTimer);
    specTick();
    specTimer = setInterval(specTick, 1000);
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

  // ---------------- users ----------------
  function renderUserList() {
    const list = q('#admUserList');
    const st = q('#admUsersStatus');
    if (!list || !st) return;
    const query = String((q('#admUserQuery') || {}).value || '').trim().toLowerCase();
    if (!userList) {
      st.textContent = userListBusy ? '불러오는 중…' : '검색어를 입력하고 [검색]을 누르세요.';
      list.innerHTML = '';
      return;
    }
    const staffHidden = userHideStaff ? userList.filter((u) => isStaffLog({ name: u.name, uid: u.id || u.norm, role: u.role })).length : 0;
    const feed = userHideStaff ? userList.filter((u) => !isStaffLog({ name: u.name, uid: u.id || u.norm, role: u.role })) : userList;
    const rows = feed.filter((u) => !query || String(u.name || '').toLowerCase().includes(query) || String(u.id || '').toLowerCase().includes(query));
    st.textContent = `${rows.length}명 표시 · 전체 ${feed.length}명 (닉네임 / 아이디 기준)${staffHidden ? ` · 게스트/운영자 ${staffHidden}명 숨김` : ''}`;
    if (!rows.length) {
      list.innerHTML = `<li class="adm-room-empty">${icon('user', 15)} 일치하는 유저가 없어요.</li>`;
      return;
    }
    list.innerHTML = rows
      .slice(0, 60)
      .map((u) => `<li class="adm-user ${selectedUser === u.id ? 'sel' : ''}">
          <span class="adm-user-av">${esc(String(u.name || '?').slice(0, 1).toUpperCase())}</span>
          <div class="adm-user-main"><b>${esc(u.name || u.id)}</b><small class="tabular">${esc(u.id)}</small></div>
          <span class="adm-user-tags">
            ${u.hasAccount ? '<em class="adm-tag acct">계정</em>' : ''}
            ${u.local ? '<em class="adm-tag local">로컬</em>' : ''}
            ${u.isGuest ? '<em class="adm-tag guest">게스트</em>' : ''}
            <small>${esc(relTime(u.updatedAt))}</small>
          </span>
          <button type="button" class="btn btn-gold btn-sm" data-adm-user="${esc(u.id)}">관리</button>
        </li>`)
      .join('');
  }

  async function loadUsers() {
    if (userListBusy) return;
    userListBusy = true;
    renderUserList();
    try {
      userList = await adminListUsers();
    } catch (_) {
      userList = [];
    }
    userListBusy = false;
    renderUserList();
  }

  function renderUserCard() {
    const empty = q('#admUserCardEmpty');
    const body = q('#admUserCardBody');
    if (!empty || !body) return;
    if (!selectedUser || !selectedPreview) {
      empty.hidden = false;
      body.hidden = true;
      body.innerHTML = '';
      return;
    }
    empty.hidden = true;
    body.hidden = false;
    const p = selectedPreview;
    body.innerHTML = `
      <div class="adm-usercard">
        <span class="adm-user-av lg">${esc(String(p.nickname || '?').slice(0, 1).toUpperCase())}</span>
        <div class="adm-user-main">
          <b>${esc(p.nickname)} <small class="tabular">(${esc(p.norm)})</small></b>
          <small>${p.hasCloud ? 'Firebase 계정' : ''}${p.hasCloud && p.hasLocal ? ' + ' : ''}${p.hasLocal ? '로컬 계정' : ''}${p.hasCloud || p.hasLocal ? '' : ' 계정 데이터 없음(디렉터리만)'} · 갱신 ${esc(relTime(p.updatedAt))}</small>
        </div>
        <div class="adm-user-chips"><span>보유 칩</span><b class="tabular" id="admUserChips">${esc(p.chipsText)}</b></div>
      </div>
      <p class="adm-hint">${icon('gift', 12)} 상점 보유: ${esc(p.owned)}</p>
      <div class="adm-input-row">
        <input class="field-input tabular" id="admUserAmount" type="number" inputmode="numeric" min="0" step="1000" placeholder="금액 (예: 50000)" aria-label="유저 칩 금액">
        <button type="button" class="btn btn-gold btn-sm" data-adm="user-add" id="admUserAdd">+ 지급</button>
        <button type="button" class="btn btn-ghost btn-sm" data-adm="user-set" id="admUserSet">= 설정</button>
        <button type="button" class="btn btn-crimson btn-sm" data-adm="user-zero" id="admUserZero">0 초기화</button>
      </div>
      <div class="adm-quick">
        <button type="button" class="btn btn-ghost btn-sm" data-adm-user-quick="10000">+10K</button>
        <button type="button" class="btn btn-ghost btn-sm" data-adm-user-quick="100000">+100K</button>
        <button type="button" class="btn btn-ghost btn-sm" data-adm-user-quick="1000000">+1M</button>
        <button type="button" class="btn btn-gold btn-sm" data-adm="user-unlock" id="admUserUnlock">${icon('unlock', 13)} 상점 전 품목 해금</button>
      </div>
      <p class="adm-hint">${icon('shield', 12)} 원격 계정(/bluffClub/accounts/${esc(p.norm)})에 바로 저장됩니다. 유저가 다시 로그인하면 변경된 칩 · 상점이 적용됩니다.</p>`;
  }

  async function selectUser(norm) {
    selectedUser = norm;
    renderUserList();
    setStatus(`유저 ${norm} 불러오는 중…`);
    selectedPreview = await adminUserPreview(norm);
    renderUserCard();
    if (selectedPreview) setStatus(`유저 ${selectedPreview.nickname} (${norm}) · 보유 칩 ${selectedPreview.chipsText}`, 'ok');
    else setStatus(`유저 ${norm}의 계정 데이터를 찾을 수 없습니다.`, 'err');
  }

  async function runUserAction(kind, amount) {
    if (!selectedUser) return;
    setStatus('적용 중…');
    const r = await adminModifyUser(selectedUser, { kind, amount });
    if (!r.ok) {
      audio.error();
      setStatus(r.error || '적용 실패', 'err');
      return;
    }
    audio.cashout();
    selectedPreview = await adminUserPreview(selectedUser);
    renderUserCard();
    setStatus(`${selectedUser} · ${r.msg} 완료 · 현재 ${fmt(r.chips)} CHIPS`, 'ok');
  }

  // ---------------- logs ----------------
  function renderLogs() {
    const list = q('#admLogsList');
    const st = q('#admLogsStatus');
    const badge = q('#admLogBadge');
    if (!list || !st) return;
    if (logsList === null) {
      if (badge) badge.textContent = '–';
      st.textContent = logsBusy ? '불러오는 중…' : '새로고침을 눌러 유저 로그를 불러오세요.';
      list.innerHTML = '';
      return;
    }
    // v3.5.5: a failed load keeps its reason and offers a retry instead of pretending the feed is empty
    if (logsError) {
      if (badge) badge.textContent = '!';
      st.classList.add('err');
      st.innerHTML = `<span>유저 로그를 불러오지 못했어요 — <b>${esc(logsError)}</b></span> <button type="button" class="btn btn-gold btn-sm" data-adm="logs-retry">${icon('refresh', 13)} 다시 시도</button>`;
      list.innerHTML = `<li class="adm-room-empty">${icon('clock', 15)} 로그를 불러오지 못했습니다. 잠시 후 [다시 시도]를 눌러 주세요.</li>`;
      return;
    }
    st.classList.remove('err');
    const qq = String(logFilterQuery || '').trim().toLowerCase();
    const hiddenStaff = logHideStaff ? logsList.filter((r) => isStaffLog(r)).length : 0;
    const feed = logHideStaff ? logsList.filter((r) => !isStaffLog(r)) : logsList;
    const rows = feed.filter((r) => {
      if (logFilterType !== 'all' && r.type !== logFilterType) return false;
      if (logFilterTier !== 'all' && String(r.tier || '') !== logFilterTier) return false;
      if (logFilterDiff !== 'all' && String(r.diff || '') !== logFilterDiff) return false;
      if (logFilterResult !== 'all' && String(r.result || '') !== logFilterResult) return false;
      if (qq && !(String(r.name || '').toLowerCase().includes(qq) || String(r.uid || '').toLowerCase().includes(qq))) return false;
      return true;
    });
    if (badge) badge.textContent = String(feed.length);
    const shownN = Math.min(logRenderCap, rows.length);
    st.innerHTML = `${shownN} / ${rows.length}건 표시 · 전체 ${feed.length}건`
      + (hiddenStaff ? ` · <button type="button" class="adm-linkbtn" data-adm="logs-show-staff">운영자/테스터 ${hiddenStaff}건 숨김 · 보기</button>` : '')
      + (logsBusy ? ' · 갱신 중…' : '');
    if (!rows.length) {
      list.innerHTML = `<li class="adm-room-empty">${icon('clock', 15)} 표시할 로그가 없어요.${hiddenStaff ? ' (운영자/테스터 로그가 숨겨져 있습니다)' : ''}</li>`;
      return;
    }
    const fmtDur = (sec) => {
      const s = Math.max(0, Math.round(Number(sec) || 0));
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };
    const metaChips = (r) => {
      const out = [];
      if (r.tier) out.push(`<span class="adm-meta mi-tier">${r.tier === '일반' ? '' : icon('crown', 10) + ' '}${esc(r.tier)}</span>`);
      if (r.diff) out.push(`<span class="adm-meta mi-diff">${esc(r.diff)}</span>`);
      if (r.mode) out.push(`<span class="adm-meta mi-mode en">${esc(r.mode)}</span>`);
      if (r.round) out.push(`<span class="adm-meta mi-round">도달 ${esc(r.round)}</span>`);
      if (r.result) out.push(`<span class="adm-meta mi-result ${r.result === '승리' ? 'win' : r.result === '패배' ? 'lose' : 'settle'}">${esc(r.result)}</span>`);
      if (r.delta !== undefined && r.delta !== null && Number.isFinite(Number(r.delta))) {
        const d = Number(r.delta);
        out.push(`<span class="adm-meta mi-delta tabular ${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '+' : ''}${fmt(d)}</span>`);
      }
      if (r.reason) out.push(`<span class="adm-meta mi-reason">${esc(r.reason)}</span>`);
      if (r.duration !== undefined && r.duration !== null && Number.isFinite(Number(r.duration))) out.push(`<span class="adm-meta mi-dur tabular">${icon('timer', 10)} ${fmtDur(r.duration)}</span>`);
      return out.length ? `<div class="adm-log-meta">${out.join('')}</div>` : '';
    };
    list.innerHTML = rows
      .slice(0, logRenderCap)
      .map((r) => `<li class="adm-log ${r.result ? 'has-meta' : ''}">
          <span class="adm-log-time tabular" title="${esc(fullTime(r.ts))}">${esc(fullTime(r.ts))}</span>
          <span class="adm-log-type t-${esc(r.type || 'etc')}">${esc(LOG_TYPES[r.type] || r.type || '?')}</span>
          <span class="adm-log-name">${esc(r.name || '?')} <small class="tabular">${esc(r.uid || '')}</small></span>
          <span class="adm-log-detail">${esc(r.detail || '')}</span>
          ${metaChips(r)}
        </li>`)
      .join('');
    if (rows.length > logRenderCap) {
      const rest = rows.length - logRenderCap;
      list.insertAdjacentHTML('beforeend', `<li class="adm-log-more"><button type="button" class="btn btn-ghost btn-sm" data-adm="logs-more">${icon('refresh', 13)} 더 보기 (+${Math.min(160, rest)}건 · 남은 ${rest}건)</button></li>`);
    }
  }

  // v3.5.5: one shared in-flight promise + a short fresh-cache window → console open (background) and the tab click
  // never download the big /adminLogs node twice. `force` is for the explicit 새로고침 / 다시 시도 buttons.
  function loadLogs(force = false) {
    if (logsPromise) return logsPromise;
    if (!force && logsList !== null && !logsError && Date.now() - logsLoadedAt < 10000) {
      renderLogs();
      return Promise.resolve(logsList);
    }
    logsBusy = true;
    logsError = '';
    renderLogs();
    logsPromise = listAdminLogs().then((res) => {
      logsBusy = false;
      logsPromise = null;
      const ok = !!(res && res.ok !== false && res !== null);
      if (!ok) {
        logsError = (res && res.reason) || 'unknown';
        logsList = [];
        setStatus(`유저 로그를 불러오지 못했어요 (${logsError}). [다시 시도]를 눌러 주세요.`, 'err');
      } else {
        const list = Array.isArray(res) ? res : (res.list || []);
        logsList = list;
        logsError = '';
        logsLoadedAt = Date.now();
        logRenderCap = 160;
        const realN = list.filter((r) => !isStaffLog(r)).length;
        setStatus(`유저 로그 ${list.length}건 불러옴 · 실제 플레이어 ${realN}건${list.length - realN ? ` (운영자/테스터 ${list.length - realN}건 포함)` : ''}`, 'ok');
      }
      renderLogs();
      return logsList;
    }).catch((e) => {
      logsBusy = false;
      logsPromise = null;
      logsError = String((e && (e.reason || e.message)) || 'unknown');
      logsList = [];
      setStatus(`유저 로그를 불러오지 못했어요 (${logsError}). [다시 시도]를 눌러 주세요.`, 'err');
      renderLogs();
      return logsList;
    });
    return logsPromise;
  }

  // ---------------- bug reports ----------------
  function renderReports() {
    const list = q('#admReportsList');
    const st = q('#admReportsStatus');
    const badge = q('#admReportBadge');
    if (!list || !st) return;
    const all = reportsList || [];
    const openCount = all.filter((r) => r.status !== 'resolved').length;
    if (badge) badge.textContent = reportsList === null ? '–' : String(openCount);
    if (reportsList === null) {
      st.textContent = reportsBusy ? '불러오는 중…' : '새로고침을 눌러 제보함을 불러오세요.';
      list.innerHTML = '';
      return;
    }
    const rows = all.filter((r) => (reportFilter === 'all' ? true : reportFilter === 'open' ? r.status !== 'resolved' : r.status === 'resolved'));
    st.textContent = `${rows.length}건 표시 · 미해결 ${openCount}건 / 전체 ${all.length}건${reportsBusy ? ' · 갱신 중…' : ''}`;
    if (!rows.length) {
      list.innerHTML = `<li class="adm-room-empty">${icon('chat', 15)} ${reportFilter === 'open' ? '새로운 버그 제보가 없어요 — 깨끗합니다!' : '표시할 제보가 없어요.'}</li>`;
      return;
    }
    list.innerHTML = rows
      .map((r) => {
        const resolved = r.status === 'resolved';
        return `<li class="adm-report ${resolved ? 'resolved' : ''}" data-report="${esc(r.key)}">
          <div class="adm-report-head">
            <span class="adm-report-cat cat-${esc(r.cat || 'bug')}">${esc(REPORT_CATS[r.cat] || r.cat || '기타')}</span>
            <b class="adm-report-name">${esc(r.name || '?')} <small class="tabular">${esc(r.uid || '')}</small></b>
            <span class="adm-report-time" title="${esc(fullTime(r.ts))}">${esc(fullTime(r.ts))} · ${esc(relTime(r.ts))}</span>
            <span class="adm-report-state ${resolved ? 'done' : 'open'}">${resolved ? '해결됨' : '미해결'}</span>
          </div>
          <p class="adm-report-text">${esc(r.text || '')}</p>
          ${r.shot ? `<a class="adm-report-shot" href="${esc(r.shot)}" target="_blank" rel="noopener" title="원본 보기"><img src="${esc(r.shot)}" alt="제보 스크린샷" loading="lazy"></a>` : ''}
          ${r.device ? `<div class="adm-report-dev">${icon('shield', 10)} ${esc(r.device)}</div>` : ''}
          <div class="adm-report-acts">
            <button type="button" class="btn ${resolved ? 'btn-ghost' : 'btn-gold'} btn-sm" data-adm-report-resolve="${esc(r.key)}" data-state="${resolved ? 'open' : 'resolved'}">${icon(resolved ? 'refresh' : 'check', 12)} ${resolved ? '다시 열기' : '해결 표시'}</button>
            <button type="button" class="btn btn-crimson btn-sm" data-adm-report-del="${esc(r.key)}">${icon('trash', 12)} 삭제</button>
          </div>
        </li>`;
      })
      .join('');
  }

  async function loadReports() {
    if (reportsBusy) return;
    reportsBusy = true;
    renderReports();
    const res = await listBugReports();
    reportsBusy = false;
    reportsList = res || [];
    renderReports();
  }

  // ---------------- redeem codes ----------------
  function codeItemLabel(rewardItemId) {
    if (!rewardItemId) return '';
    const [cat, id] = String(rewardItemId).includes(':') ? String(rewardItemId).split(':') : ['title', String(rewardItemId)];
    const it = SHOP[cat] ? SHOP[cat].items.find((x) => x.id === id) : null;
    return it ? `${SHOP[cat].kr.split(' ')[0]} · ${it.name}` : rewardItemId;
  }

  function renderCodes() {
    const list = q('#admCodesList');
    const st = q('#admCodesStatus');
    const badge = q('#admCodeBadge');
    if (!list || !st) return;
    if (codesList === null) {
      if (badge) badge.textContent = '–';
      st.textContent = codesBusy ? '불러오는 중…' : '새로고침을 눌러 코드 목록을 불러오세요.';
      list.innerHTML = '';
      return;
    }
    if (badge) badge.textContent = String(codesList.length);
    st.textContent = `${codesList.length}개 코드${codesBusy ? ' · 갱신 중…' : ''}`;
    if (!codesList.length) {
      list.innerHTML = `<li class="adm-room-empty">${icon('gift', 15)} 아직 등록된 코드가 없어요 — 위에서 첫 코드를 만들어 보세요.</li>`;
      return;
    }
    const now = Date.now();
    list.innerHTML = codesList
      .map((c) => {
        const maxUses = Number(c.maxUses) || 0;
        const used = Number(c.usedCount) || 0;
        const exp = Number(c.expiresAt) || 0;
        const expired = exp > 0 && now > exp;
        const dead = c.active === false || expired || (maxUses > 0 && used >= maxUses);
        const rew = [Number(c.rewardChips) > 0 ? `${fmt(c.rewardChips)} CHIPS` : '', codeItemLabel(c.rewardItemId)].filter(Boolean).join(' + ') || '보상 없음';
        return `<li class="adm-room adm-code ${dead ? 'dead' : ''}" data-code="${esc(c.code)}">
          <span class="adm-room-code en tabular">${esc(c.code)}</span>
          <div class="adm-room-main">
            <b>${esc(rew)}</b>
            <span class="adm-room-players">사용 <b class="tabular">${used}${maxUses > 0 ? '/' + maxUses : ''}</b>${exp > 0 ? ` · ${expired ? '만료됨' : '~' + esc(fullTime(exp))}` : ' · 무기한'}${used > 0 ? ` · 남은 ${maxUses > 0 ? Math.max(0, maxUses - used) : '∞'}` : ''}</span>
          </div>
          <span class="adm-room-state ${c.active === false ? 'playing' : 'lobby'}">${c.active === false ? '중지됨' : expired ? '만료' : maxUses > 0 && used >= maxUses ? '소진' : '활성'}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-adm-code-edit="${esc(c.code)}">${icon('edit', 12)} 수정</button>
          <button type="button" class="btn btn-ghost btn-sm" data-adm-code-toggle="${esc(c.code)}" data-active="${c.active === false ? '1' : '0'}">${c.active === false ? '활성화' : '중지'}</button>
          <button type="button" class="btn btn-crimson btn-sm" data-adm-code-del="${esc(c.code)}">${icon('trash', 12)} 삭제</button>
        </li>`;
      })
      .join('');
  }

  async function loadCodes() {
    if (codesBusy) return;
    codesBusy = true;
    renderCodes();
    const res = await adminListCodes();
    codesBusy = false;
    if (res === null) {
      codesList = [];
      setStatus('코드 목록을 불러오지 못했어요 (Firebase 연결 실패).', 'err');
    } else {
      codesList = res;
    }
    renderCodes();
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
    if (tab === 'notice') { noticeLoading = true; loadNotice(true).then((cur) => { noticeLoading = false; noticeMaint = !!(cur && cur.maintenance); const inp = q('#admNoticeText'); if (inp && !noticeDirty) inp.value = cur && cur.text ? cur.text : ''; refreshNoticeState(); }); refreshNoticeState(); }
    if (tab === 'users' && !userList && !userListBusy) loadUsers();
    if (tab === 'logs') loadLogs();
    if (tab === 'reports') loadReports();
    if (tab === 'codes') loadCodes();
  }

  function readAmount(sel = '#admChipAmount') {
    const inp = q(sel);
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

  back.addEventListener('change', (e) => {
    if (e.target && e.target.id === 'admLogType') {
      logFilterType = e.target.value || 'all';
      logRenderCap = 160;
      renderLogs();
    }
    if (e.target && e.target.id === 'admLogTier') {
      logFilterTier = e.target.value || 'all';
      logRenderCap = 160;
      renderLogs();
    }
    if (e.target && e.target.id === 'admLogDiff') {
      logFilterDiff = e.target.value || 'all';
      logRenderCap = 160;
      renderLogs();
    }
    if (e.target && e.target.id === 'admLogResult') {
      logFilterResult = e.target.value || 'all';
      logRenderCap = 160;
      renderLogs();
    }
    if (e.target && e.target.id === 'admLogHideStaff') {
      logHideStaff = !!e.target.checked;
      logRenderCap = 160;
      renderLogs();
    }
    if (e.target && e.target.id === 'admUserHideStaff') {
      userHideStaff = !!e.target.checked;
      renderUserList();
    }
  });
  back.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'admLogQuery') {
      logFilterQuery = e.target.value || '';
      logRenderCap = 160;
      renderLogs();
    }
  });

  back.addEventListener('click', async (e) => {
    const tabBtn = e.target.closest('[data-adm-tab]');
    if (tabBtn) {
      audio.click();
      switchTab(tabBtn.getAttribute('data-adm-tab'));
      return;
    }
    const rf = e.target.closest('[data-adm-report-filter]');
    if (rf) {
      audio.click();
      reportFilter = rf.getAttribute('data-adm-report-filter');
      back.querySelectorAll('[data-adm-report-filter]').forEach((b) => b.classList.toggle('active', b === rf));
      renderReports();
      return;
    }
    const pickUser = e.target.closest('[data-adm-user]');
    if (pickUser) {
      audio.click();
      selectUser(pickUser.getAttribute('data-adm-user'));
      return;
    }
    const uq = e.target.closest('[data-adm-user-quick]');
    if (uq) {
      if (!state.isAdmin || !selectedUser) return;
      runUserAction('add', Number(uq.getAttribute('data-adm-user-quick')) || 0);
      return;
    }
    const rsv = e.target.closest('[data-adm-report-resolve]');
    if (rsv) {
      if (!state.isAdmin) return;
      audio.click();
      const key = rsv.getAttribute('data-adm-report-resolve');
      const next = rsv.getAttribute('data-state');
      rsv.disabled = true;
      const ok = await setBugReportStatus(key, next);
      if (ok) {
        const r = (reportsList || []).find((x) => x.key === key);
        if (r) r.status = next;
        setStatus(`제보 ${key} → ${next === 'resolved' ? '해결됨' : '미해결'}`, 'ok');
      } else setStatus('상태 변경 실패', 'err');
      renderReports();
      return;
    }
    const rdel = e.target.closest('[data-adm-report-del]');
    if (rdel) {
      if (!state.isAdmin) return;
      const key = rdel.getAttribute('data-adm-report-del');
      armOrRun('report-del:' + key, rdel, '삭제', async () => {
        const ok = await deleteBugReport(key);
        if (ok) {
          reportsList = (reportsList || []).filter((x) => x.key !== key);
          audio.chip();
          setStatus(`제보 ${key} 삭제 완료`, 'ok');
        } else setStatus('삭제 실패', 'err');
        renderReports();
      });
      return;
    }
    const cEdit = e.target.closest('[data-adm-code-edit]');
    if (cEdit) {
      if (!state.isAdmin) return;
      audio.click();
      const c = (codesList || []).find((x) => x.code === cEdit.getAttribute('data-adm-code-edit'));
      if (c) {
        const setV = (sel, v) => { const el = q(sel); if (el) el.value = v; };
        setV('#admCodeValue', c.code);
        setV('#admCodeChips', Number(c.rewardChips) || '');
        setV('#admCodeMax', Number(c.maxUses) || '');
        setV('#admCodeItem', c.rewardItemId || '');
        setV('#admCodeExpiresH', c.expiresAt ? Math.max(1, Math.round((Number(c.expiresAt) - Date.now()) / 3600000)) : '');
        setStatus(`코드 ${c.code} 수정 중 — 값을 바꾸고 [저장]을 누르세요. (사용 ${Number(c.usedCount) || 0}회 유지)`, 'ok');
      }
      return;
    }
    const cTog = e.target.closest('[data-adm-code-toggle]');
    if (cTog) {
      if (!state.isAdmin) return;
      audio.click();
      const code = cTog.getAttribute('data-adm-code-toggle');
      const next = cTog.getAttribute('data-active') === '1';
      cTog.disabled = true;
      const ok = await adminToggleCode(code, next);
      if (ok) {
        const c = (codesList || []).find((x) => x.code === code);
        if (c) c.active = next;
        setStatus(`코드 ${code} ${next ? '활성화' : '중지'} 완료`, 'ok');
      } else setStatus('상태 변경 실패', 'err');
      renderCodes();
      return;
    }
    const cDel = e.target.closest('[data-adm-code-del]');
    if (cDel) {
      if (!state.isAdmin) return;
      const code = cDel.getAttribute('data-adm-code-del');
      armOrRun('code-del:' + code, cDel, '삭제', async () => {
        const ok = await adminDeleteCode(code);
        if (ok) {
          codesList = (codesList || []).filter((x) => x.code !== code);
          audio.chip();
          setStatus(`코드 ${code} 삭제 완료`, 'ok');
          toast(`코드 ${code} 삭제됨`, 'gold', 1500);
        } else setStatus('삭제 실패', 'err');
        renderCodes();
      });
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
        if (!String(text).trim() && !noticeMaint) {
          audio.error();
          setStatus('공지 내용을 입력해 주세요.', 'err');
          return;
        }
        setStatus('공지 저장 중…');
        const r = await saveNotice(text, { maintenance: noticeMaint });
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
        noticeMaint = false;
        const inp = q('#admNoticeText');
        if (inp) inp.value = '';
        refreshNoticeState();
        setStatus(r.cloud ? '공지 삭제 완료 — Firebase에서도 제거됨' : '공지 삭제 완료 — 로컬 저장됨(Firebase 연결 실패)', 'ok');
      } else if (act === 'maint-toggle') {
        noticeMaint = !noticeMaint;
        audio.chip();
        refreshNoticeState();
        setStatus(`점검 모드 ${noticeMaint ? 'ON' : 'OFF'} — [공지 저장]을 눌러 적용하세요.`, 'ok');
      } else if (act === 'rooms-refresh') {
        audio.click();
        roomsBusy = false;
        fetchRooms();
      } else if (act === 'user-search') {
        audio.click();
        loadUsers();
      } else if (act === 'user-add' || act === 'user-set' || act === 'user-zero') {
        if (!selectedUser) return;
        if (act === 'user-zero') { runUserAction('zero'); return; }
        const amt = readAmount('#admUserAmount');
        if (amt === null || Number.isNaN(amt) || (act === 'user-add' && amt <= 0)) {
          audio.error();
          setStatus('금액을 0 이상으로 입력해 주세요.', 'err');
          return;
        }
        runUserAction(act === 'user-add' ? 'add' : 'set', amt);
      } else if (act === 'user-unlock') {
        if (!selectedUser) return;
        runUserAction('unlock');
      } else if (act === 'event-grant') {
        const amt = readAmount('#admEventAmount');
        if (amt === null || Number.isNaN(amt) || amt <= 0) {
          audio.error();
          setStatus('전체 지급할 금액을 1 이상으로 입력해 주세요.', 'err');
          return;
        }
        armOrRun('event-grant', actEl, '전체 유저에게 지급', async () => {
          setStatus(`전체 유저 ${fmt(amt)} CHIPS 지급 중…`);
          const r = await adminGrantAll(amt);
          if (r.ok) {
            audio.cashout();
            setStatus(`이벤트 보상 완료 — ${r.done}/${r.total}명에게 +${fmt(r.amt)} CHIPS${r.failed && r.failed.length ? ` · 실패 ${r.failed.length}명` : ''}`, 'ok');
            if (userList) loadUsers();
          } else setStatus(r.error || '전체 지급 실패', 'err');
        });
      } else if (act === 'logs-refresh') {
        audio.click();
        loadLogs(true);
      } else if (act === 'logs-retry') {
        audio.click();
        loadLogs(true);
      } else if (act === 'logs-more') {
        audio.click();
        logRenderCap += 160;
        renderLogs();
      } else if (act === 'logs-show-staff') {
        audio.click();
        logHideStaff = false;
        logRenderCap = 160;
        const cb = q('#admLogHideStaff');
        if (cb) cb.checked = false;
        renderLogs();
      } else if (act === 'logs-clear') {
        armOrRun('logs-clear', actEl, '로그 전체 삭제', async () => {
          const ok = await clearAdminLogs();
          if (ok) { logsList = []; logsError = ''; logsLoadedAt = Date.now(); logRenderCap = 160; audio.chip(); setStatus('유저 로그를 모두 삭제했습니다.', 'ok'); }
          else setStatus('로그 삭제 실패', 'err');
          renderLogs();
        });
      } else if (act === 'reports-refresh') {
        audio.click();
        reportsBusy = false;
        loadReports();
      } else if (act === 'codes-refresh') {
        audio.click();
        codesBusy = false;
        loadCodes();
      } else if (act === 'code-save') {
        const codeV = normalizeCode((q('#admCodeValue') || {}).value || '');
        if (codeV.length < 3) {
          audio.error();
          setStatus('코드를 영문·숫자 3자 이상으로 입력해 주세요.', 'err');
          return;
        }
        const chipsV = Math.max(0, Math.floor(Number((q('#admCodeChips') || {}).value) || 0));
        const maxV = Math.max(0, Math.floor(Number((q('#admCodeMax') || {}).value) || 0));
        const itemV = String((q('#admCodeItem') || {}).value || '');
        const hrsV = Math.max(0, Number((q('#admCodeExpiresH') || {}).value) || 0);
        if (!chipsV && !itemV) {
          audio.error();
          setStatus('보상 칩 또는 보상 아이템을 하나 이상 지정해 주세요.', 'err');
          return;
        }
        const prev = (codesList || []).find((x) => x.code === codeV);
        const r = await adminSaveCode(codeV, {
          rewardChips: chipsV,
          rewardItemId: itemV,
          maxUses: maxV,
          expiresAt: hrsV > 0 ? Date.now() + Math.round(hrsV * 3600000) : 0,
          active: prev ? prev.active !== false : true,
          usedCount: prev ? Number(prev.usedCount) || 0 : 0,
          createdAt: prev ? Number(prev.createdAt) || Date.now() : Date.now(),
        });
        if (r.ok) {
          audio.cashout();
          setStatus(`코드 ${codeV} 저장 완료 — 보상 ${chipsV ? fmt(chipsV) + ' CHIPS' : ''}${chipsV && itemV ? ' + ' : ''}${itemV ? codeItemLabel(itemV) : ''}${maxV ? ` · 선착순 ${maxV}명` : ' · 무제한'}`, 'ok');
          await loadCodes();
        } else {
          audio.error();
          setStatus(r.error || '코드 저장 실패', 'err');
        }
      }
      return;
    }
    const specBtn = e.target.closest('[data-adm-spectate]');
    if (specBtn) {
      if (!state.isAdmin) return;
      audio.click();
      openSpectate(specBtn.getAttribute('data-adm-spectate'));
      return;
    }
    if (e.target.closest('[data-adm-spec-close]')) {
      audio.click();
      stopSpectate();
      return;
    }
    const pauseBtn = e.target.closest('[data-adm-room-pause]');
    if (pauseBtn) {
      if (!state.isAdmin) return;
      audio.click();
      const code = pauseBtn.getAttribute('data-adm-room-pause');
      const next = pauseBtn.getAttribute('data-paused') !== '1';
      pauseBtn.disabled = true;
      const r = await Net.adminPatchRoom(code, { paused: next });
      if (r && r.ok) {
        const row = roomsList.find((x) => x.code === code);
        if (row) row.paused = next;
        setStatus(`방 ${code} ${next ? '일시정지' : '재개'}`, 'ok');
      } else setStatus(`방 ${code} 상태 변경 실패`, 'err');
      renderRooms();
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
  loadNotice(true).then((cur) => {
    noticeLoading = false;
    noticeMaint = !!(cur && cur.maintenance);
    if (noticeInp && !noticeDirty) noticeInp.value = cur && cur.text ? cur.text : '';
    refreshNoticeState();
  });
  refreshNoticeState();
  // background badge counts (non-blocking)
  loadLogs().catch(() => {});
  loadReports().catch(() => {});

  return modal;
}
