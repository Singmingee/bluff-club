// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js?v=3.5.6';
import { icon } from './icons.js?v=3.5.6';

export const APP_VERSION = 35;
export const APP_LABEL = 'v3.5.6';
export const WHATS_NEW = [
  "🎯 원작 벅샷 룰 100% 교정 — 라운드별 HP와 도구: R1 HP 2 · 도구 0개, R2 HP 4 · 도구 2개, R3 HP 6(정상 4 + 흐릿 2) · 도구 4개. 스토리 도구는 기본 5종(돋보기 · 음료 캔 · 구급함 · 쇠톱 · 수갑)만 나오고, 탄창도 원작 순서(1L/2B → 3L/2B …)를 그대로 따릅니다",
  "⚡ R3 전선 절단 — HP가 2 이하가 되는 타격을 받으면 제세동기 전선이 끊겨 HP가 1로 고정됩니다. 이후 어떤 회복도 통하지 않고 다음 타격은 즉사! HP 6칸도 [정상 4 + 흐릿 2]로 표시됩니다",
  "🔁 매 탄창 플레이어 선공 · 수갑 3원칙 — 새 탄창은 누가 마지막을 쐈든 항상 내가 먼저 쏩니다. 공탄 자해 추가 턴은 수갑 스킵을 소모하지 않고, 한 번 스킵된 상대는 실제 턴을 치기 전까지 다시 수갑을 걸 수 없으며, 재장전하면 수갑은 전부 풀립니다",
  "📞 예언폰 · 도구 세부 규칙 — 예언폰은 현재 약실을 알려주지 않고 다음 탄부터 알려주며(남은 탄이 1발이면 빈손 소모), 돋보기 재사용과 만HP에서의 구급함 사용이 가능해졌습니다. 쇠톱은 맥주 배출·재장전으로 유지되고, 8칸이 가득 차면 새 도구는 받지 못합니다. 스틸칩은 사용 즉시 소모되고 10초 안에 고르지 않으면 빈손으로 사라집니다",
  "🩺 의사 부활 — R1 · R2에서 쓰러지면 의사가 제세동기로 되살려 그 라운드를 처음부터 다시 도전합니다. R3에서 쓰러지면 진짜 패배입니다",
  "🎲 DOUBLE OR NOTHING 원작 구조 — R3 클리어 후 [×2 도전]을 고르면 3스테이지 세트가 새로 시작됩니다. 스테이지마다 HP 2~4 랜덤 · 도구 2~5개 · 9종 풀(반전기 · 예언폰 · 스틸칩 · 유효기간 지난 약) · 랜덤 탄창 7종이며, STAGE 3의 도구는 다음 세트로 그대로 승계됩니다",
  "🛡️ 난이도별 베팅 상한 잠금 — 쉬움 최대 500 · 보통 최대 1,000 · 어려움 VIP 50K · 하드코어 HIGH ROLLER 200K. 상한을 넘는 판돈 버튼은 자물쇠로 잠기고(필요 난이도 표기), 난이도를 낮추면 선택된 판돈이 상한 이하로 자동 조정됩니다",
  "🤖 딜러 AI 4단계 계단식 재설계 — 쉬움(잦은 실수 · 단순 판단) < 보통(기본 확률 · 적당한 도구) < 어려움(실수 극소 · 정보 도구 적극 활용 · 쇠톱/수갑 연계) < 하드코어(실수 0% · 최적 기댓값/킬각 · 도구 콤보 · 낭비 0). 1,000판 시뮬레이션에서 승률이 단계별로 뚜렷하게 상승합니다",
  "👁 원작 모드(기본 ON) — 원작처럼 잔탄 카운터 HUD를 숨기고 R3 탄 수는 알려 주지 않습니다. 설정 > 원작 모드를 OFF로 바꾸면 편의 잔탄 카운터를 다시 볼 수 있습니다",
  "🃏 멀티 규칙 동기화 — 멀티에서도 재머(2인 포함)·예언폰(남은 탄 2발 이하면 실패)·재장전 시 재머/쇠톱 초기화가 솔로와 같게 적용되고, 유효기간 지난 약은 멀티 풀에서 빠집니다",
  "🔔 새 버전 알림 — 새 버전이 올라오면 상단에 [새로고침] 배너가 뜨고, 버전이 바뀌면 홈에서 WHAT'S NEW 창이 한 번 자동으로 열립니다",
  "🥤 딜러 음료 캔 크기 수정 — 딜러가 음료 캔을 마실 때 캔이 얼굴을 거의 다 덮을 만큼 커 보이던 문제를 고쳤습니다. 이제 테이블 위 캔과 같은 크기로 자연스럽게 보입니다",
  "🎰 새 독립 게임 DEBT PIT 런처 — 로비와 휴대폰 MORE 메뉴에 [DEBT PIT · 슬롯 지옥] 버튼이 추가되었습니다. 빚 75코인에서 시작하는 5×3 슬롯 로그라이트로, 칩·상점·전적이 벅샷 룰렛과 100% 분리된 독립 게임입니다",
  "🧹 더보기 메뉴 정리 — 휴대폰 MORE 메뉴의 큰 ‘크레딧’ 타일을 없애고, 메뉴 맨 아래 푸터의 작은 ‘크레딧’ 링크와 설정 창 맨 아래 안내 버튼으로 옮겼습니다. 크레딧 창은 그대로 열려 3D 모델 · 효과음 제작자와 라이선스(CC BY · CC0)를 확인할 수 있습니다",
  "⚡ 랙 감소 · 메모리 정리 — 화면을 오갈 때 남아 있던 WebGL 그래픽 자원을 바로 정리해 반복 이동 시 버벅임과 그래픽 컨텍스트 손실을 줄였고, 미니게임의 불필요한 3D 재생성과 탭이 비활성일 때의 렌더링을 줄였습니다. 조명 · 해상도 · 512×716 카드 · 3D 아바타 등 화질은 그대로입니다",
  "🔍 전 화면 버그 점검 — 휴대폰 가로/세로 · 아이패드 · PC 5가지 화면 크기에서 로비 · 플레이 · 상점 · 잭팟 777 · 도감 · 미니게임 · 솔로 테이블 · 멀티를 전수 점검하고 자잘한 표시 문제를 정리했습니다",
  "🎰 잭팟 777 릴 검정 오류 수정 — BAR · 탄피 · 칩 같은 문양에 릴이 멈추면 릴 하나가 새까맣게 비어 보이던 문제를 고쳤습니다. 릴 그림 여섯 칸이 모두 그려지도록 고쳐 이제 어떤 조합에서도 3개 릴에 문양이 또렷하게 보입니다",
  "🎰 잭팟 777 상단 전구 정리 — Play Nickels 안내판 글자를 가로질러 어색하게 겹치던 전구들을 안내판 위쪽 테두리 안으로 작고 가지런하게 옮겼습니다",
  "📱 휴대폰 잭팟 777 화면 정리 — 3D 슬롯머신 전체(Play Nickels 안내판부터 아래 동전받이 2개까지)가 미니게임 무료 패스 배너와 스핀 버튼에 가리지 않고 화면 안에 온전히 들어오도록 카메라를 맞췄습니다",
  "🎭 3D 아바타 상점 해금 — 프로필 사진의 3D 아바타 13종이 상점 AVATAR 탭에서 등급별 40,000 ~ 200,000 CHIPS로 해금됩니다. 기본(닉네임 첫 글자) 아바타는 무료 그대로이고, 이미 쓰고 있던 아바타는 그대로 유지됩니다. 프로필 꾸미기에서 잠긴 아바타를 누르면 자물쇠와 가격, 상점 바로가기가 표시됩니다",
  "🃏 CARD SKIN 초고해상도 카드 앞면 — 클래식 · 빈티지 양피지 · 애니 · 다크 사이버 4종 카드 앞면을 512×716 벡터 원본으로 다시 렌더해 뭉개짐 없이 선명하게 바꿨습니다. 상점 CARD SKIN 썸네일 4종도 새 카드로 다시 만들었습니다",
  "📱 휴대폰 HUD 정리 — 우상단 계정 버튼의 작은 배지가 버튼 테두리 밖으로 튀어나오던 문제와 ROUND 1/3 · 보통 ×1 줄에서 ×1만 다음 줄로 떨어지던 문제를 고쳤습니다. 탄 수를 알 수 있는 일반 난이도에서는 다음 탄이 아직 확인되지 않았을 때 '미확인 · 돋보기로 확인'처럼 뜻이 분명하게 보여 주고, 하드코어 · 반전기처럼 탄 수가 가려진 상태에서만 '? · 미확인'으로 표시합니다",
  "📱 휴대폰 딜러 말풍선 겹침 수정 — 딜러가 THINKING… 이나 대사를 띄울 때 딜러 카드가 왼쪽으로 넓어져 ROUND · POT 박스를 덮던 문제를 고쳤습니다. 이제 딜러 카드 폭은 그대로이고 대사와 THINKING은 아래쪽 별도 한 줄 알림으로 보여 줍니다",
  "🏚️ 버려진 창고 보급 상자 시야 수정 — 버려진 창고에서 보급 상자를 여닫을 때 천장 들보가 화면을 가려 어둡게 보이던 문제를 고쳐 창고에서도 두 보급 상자가 환하게 보입니다",
  "📦 딜러 보급 상자 — 라운드마다 도구를 받을 때 딜러 쪽에도 같은 군용 보급 상자가 올라와 자동으로 뒤로 열리고, 딜러의 도구가 상자에서 나와 딜러 칸에 차곡차곡 놓입니다. 내 보급 상자 자동 열기 설정과 상관없이 딜러 상자는 기다림 없이 바로 열립니다",
  "🎭 상점 이모지 팩 미리보기 복구 — 기본 표정 팩 · 붉은 악마 팩 · 창백한 해골 팩 카드에 실제 이모지가 선명하게 보이도록 새 미리보기 그림으로 바꿨습니다",
  "📱 아이패드 상점 하단 정리 — 상점을 내리면 맨 아래에 휴대폰용 ‘MORE 더보기 · 모든 메뉴’ 바가 튀어나오던 문제를 없앴습니다",
  "🔄 스킨 기본으로 되돌리기 — 아이템 스킨 11종을 포함해 모든 카테고리(아이템 · 샷건 모델 · 가면 · 카드 · 이모지 · 마감 · CRT · 지하실 테마 · 칭호) 상단에서 [기본으로 되돌리기] 한 번으로 원래 기본 모습으로 돌아갑니다",
  "📊 전적 리포트 — 내 계정 창에서 누적 승/패 · 승률, 최고 연승, 샷건 명중률 · 자공탄 성공률, 가장 많이 쓴 도구 TOP 3와 도구별 사용 횟수, 잭팟 777 총 스핀 · 총 투입 · 총 회수 · 순수익/회수율을 한눈에 볼 수 있습니다. 기록은 다른 기기와도 자동으로 동기화됩니다",
  "🎰 잭팟 777 레버 2개 겹침 수정 — 슬롯머신 모델에 원래 박혀 있던 고정 레버를 걷어내고 움직이는 금속 레버 하나만 깔끔하게 남겼습니다",
  "💀 잭팟 777 해골 심볼 리디자인 — 3번째 릴의 해골을 각진 광대뼈 · 긴 턱선 · 깊은 눈구멍 · 역삼각형 코뼈 · 미세 균열이 살아 있는 앤티크 황동/아이보리 메탈 해골로 다시 그렸습니다",
  "🔊 잭팟 777 슬롯머신 사운드 교체 — 릴 회전·당첨 때 나오던 어색한 벨 차임 대신 정통 슬롯머신 잭팟 사운드로 바꿨습니다. 레버를 당기는 순간 소리가 시작되고, 3번째 릴이 멈추는 3.9초 피크에 맞춰 터지며 결과 창이 뜨는 동안 결산 팬페어까지 이어집니다. 기계식 틱틱틱 릴 소리는 그대로이고, 꽝일 때는 잭팟 피크가 울리지 않게 정리했으며 화면을 나가거나 다시 돌리면 소리가 즉시 멈춥니다",
  "🎰 잭팟 777 릴 심볼 리마스터 — 7 · 다이아 · 해골 · BAR · 탄피 · 칩 6종 그림을 2배 해상도의 빈티지 메탈 카지노 엠블럼으로 다시 그렸습니다. 브러시드 메탈 스트립 · 황동 구분선 · 리벳 · 원통 음영까지 들어가 릴 창이 훨씬 묵직하고 선명해졌습니다",
  "🎟️ 잭팟 777 보유 보너스 카드 — 미니게임 무료 패스(하이로우 · 러시안 룰렛 1판 무료, 하루 30회를 다 쓴 뒤 자동 사용) 등 보유 보너스를 넓은 화면에선 옆면 카드로, 휴대폰에선 스핀 버튼 위 카드형 배너로 보여 주고 [미니게임 가기 →]로 바로 이동할 수 있습니다",
  "🗂️ 내 계정 창 정리 — [닉네임 변경] · [복구 코드 발급] · [지하실 · 조명 · 자동 열기 설정] 버튼이 서로 겹치지 않는 2열 배치로 바뀌었고, 보유 칩이 아주 커도 계정 카드 밖으로 넘치지 않습니다",
  "🖼️ 상점 테마 썸네일 갱신 — 버려진 창고 등 지하실 테마 미리보기 화면이 실제 시야 그대로 보이도록 다시 찍었습니다",
  "💾 칩·프로필 동기화 핫픽스 — 다른 브라우저나 기기에서 로그인했을 때 보유 칩·스킨·테마·칭호·전적이 그대로 이어지지 않고 10,000 칩으로 보이던 문제를 고쳤습니다. 계정 정보와 함께 저장된 프로필을 로그인 즉시 그대로 불러오고(재시도·타임아웃 강화), 탭이나 브라우저를 오갈 때마다 최신 클라우드 프로필을 자동으로 다시 받아와 헤더의 칩 숫자가 바로 맞춰집니다. 네트워크가 잠시 끊겨도 서버의 기존 프로필을 기본값으로 덮어쓰지 않습니다",
  "🏚️ 지하 벙커 시야 수정 — 지하 벙커의 배경을 딜러 뒤 벽면(철문 · 액자 · 세계 지도)으로 바르게 세웠습니다. 딜러의 턱·입과 테이블, YOU-L/YOU-R 아이템 칸, CRT 모니터를 가리던 벽과 전면 콘솔·TV 장비를 모두 걷어내 모든 시점에서 시야가 시원하게 트입니다. 상점 THEME 썸네일도 새 화면으로 교체했습니다",
  "📱 모바일 로그인 안정화 — 안드로이드·인앱 브라우저에서도 로그인이 끊기지 않도록 네트워크 요청을 12초 타임아웃 + 자동 재시도(최대 3회)로 보강했습니다. VIP ACCESS 로그인 창은 다크 테마로 다듬어 아이디 첫 글자가 아이콘에 가리지 않고 보안 안내 문구도 깔끔하게 2줄로 보입니다",
  "🎰 일일 잭팟 777 — 3D 슬롯머신이 지하실에 들어왔습니다. 레버를 당기면 3개의 릴이 차례로 돌아 멈추고, 7·7·7(약 0.25%)을 비롯한 12종 조합(최대 300,000 CHIPS · 한정 칭호 · 스킨 교환권 · 무료 스핀 티켓 · 상점 10% 할인 쿠폰 · 미니게임 무료 패스)이 걸려 있습니다. 매일 00:00 KST 무료 스핀 1회, 추가 스핀은 10,000 CHIPS — 5연속 꽝이면 무료 스핀 티켓 1장을 드립니다. [당첨표 보기]에서 조합별 확률과 보상을 확인하세요",
  "🎨 칭호 카드 36종 · 3D 아바타 13종 — 모든 칭호에 실사 배너(512~1024px)가 깔리고, 퓨처리스틱 헬멧 · 배틀 드로이드 · 베네치안 마스크 · 키츠네 10종이 아바타에 새로 추가되었습니다. 프로필 꾸미기에서 바로 고를 수 있습니다",
  "🏚️ 지하실 4공간 × 조명 3무드 — 기본 지하실 · 버려진 창고 · 지하 벙커 · 와인 저장고 중에서 고르고, 텅스텐 · 형광등 · 블러드 문 조명을 조합하세요. 설정(더보기 → 설정 / 내 계정)에서 실시간 변경되고 홈 · 3D 테이블 · 멀티에 바로 적용됩니다 (구형 기기 low 등급은 기본 지하실로 자동 표시)",
  "🏆 3D 도감 · 전리품 진열장 + 일일 특수 룰 20종 + 편의 설정 — 수집한 칭호 · 아바타 · 3D 스킨을 무대 위에서 드래그해 돌려볼 수 있습니다. 일일 챌린지 특수 룰이 10종에서 20종으로 늘고(실탄 폭주 · 수갑 금지 · 대탄창 10발 · 도구 1턴 1개 등), 설정에서 '보급 상자 자동 열기'를 켜면 상자가 도착하자마자 열립니다(기본 OFF). DOUBLE OR NOTHING 도전은 이제 1라운드로 돌아가지 않고 3라운드 규칙 그대로 이어집니다",
  "🧱 지하실 · 조명 테마 상점 — 상점에 THEME 카테고리가 추가되었습니다. 버려진 창고 · 지하 벙커 · 와인 저장고(각 1,000,000 CHIPS)와 냉광 형광등(80,000 CHIPS) · 블러드 문(120,000 CHIPS)을 해금하면 설정(SETTINGS)에서 바로 전환됩니다. 기본 지하실 · 기본 텅스텐은 무료입니다",
  "⚡ 성능 최적화 — 첫 화면과 화면 전환, 3D 메모리 정리를 개선했습니다",
  "🏚️ 지하실 3공간 3D 시야·아티팩트 수정 — 버려진 창고의 SHELL RACK 뒤 회색 네모 패치와 검은 바닥·깨진 조각을 정리하고(콘크리트 바닥), 와인 저장고를 가로막던 나무 기둥·보를 걷어내 아치형 벽돌 저장고가 시원하게 보이도록 재배치했습니다. 지하 벙커는 지도 벽면과 테이블 사이에 여유 공간을 넓혔고, 상점 THEME 썸네일 3종도 새 화면으로 교체했습니다",
  "🔐 다른 브라우저·기기에서도 로그인 — 계정 비밀번호(SHA-256 해시)가 공유 저장소에 안전하게 보관되어 iPhone·iPad·PC 어디서든 같은 아이디·비밀번호로 로그인하면 칩·스킨·테마·칭호·전적이 그대로 이어집니다",
];

function shownKey() {
  return 'bluffclub.whatsnew.shown.v1';
}

// v3.5.6 — true when this build's What's New was never shown on this device
export function shouldShowWhatsNew() {
  try {
    return localStorage.getItem(shownKey()) !== APP_LABEL;
  } catch (_) {
    return false;
  }
}

export function showWhatsNew() {
  try {
    localStorage.setItem(shownKey(), APP_LABEL);
  } catch (_) {}
  const rows = WHATS_NEW.map((n, i) => `<li class="wn-item"><span class="wn-num en tabular">${String(i + 1).padStart(2, '0')}</span><span>${n}</span></li>`).join('');
  openModal({
    title: `WHAT'S NEW <span class="modal-kr">${APP_LABEL} 업데이트</span>`,
    sub: 'BUCKSHOT ROULETTE v3.5.6 — 원작 룰 100% 교정 · 4단계 AI · 난이도별 베팅 상한 · 원작 모드',
    html: `<div class="wn-card">
      <div class="wn-hero"><b class="en">BUCKSHOT ROULETTE 3D</b><span>마지막 한 발이 당신의 차례입니다.</span></div>
      <ol class="wn-list">${rows}</ol>
      <p class="wn-foot">BUCKSHOT ROULETTE ${APP_LABEL} · 100% 가상 칩 전용 — 실제 화폐·결제·환전 없음</p>
    </div>`,
    panelCls: 'modal-whatsnew',
    actions: [{ label: '테이블 입장', cls: 'btn-gold' }],
  });
  return true;
}

let shownBannerVersion = '';

function dismissBanner(label) {
  const bar = document.getElementById('updateBanner');
  if (bar) bar.remove();
  // v2.4 #31062: once dismissed, this version's banner never comes back (no endless re-appearing)
  if (label) { try { localStorage.setItem('bluffclub.update.dismissed.v1', String(label)); } catch (_) {} }
}

// Clear every cache / service worker and hard-navigate with a fresh ?v= query so the new build loads at once.
function reloadIntoNewVersion(label) {
  const num = String(label || '').replace(/^v/i, '') || String(APP_VERSION + 1);
  const url = location.pathname + '?v=' + encodeURIComponent(num) + '&t=' + Date.now() + (location.hash || '');
  const go = () => { try { location.replace(url); } catch (_) { try { location.reload(); } catch (_) {} } };
  const jobs = [];
  try {
    if ('caches' in window && caches && caches.keys) {
      jobs.push(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k).catch(() => false)))).catch(() => {}));
    }
  } catch (_) {}
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      jobs.push(navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => (r.update ? r.update().catch(() => {}) : Promise.resolve()).then(() => r.unregister().catch(() => false))))).catch(() => {}));
    }
  } catch (_) {}
  Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 400))]).then(go, go);
}

// v2.4 #31062: slim NON-BLOCKING top bar ONLY — never a full-screen modal/popup on update detection.
export function showUpdateBanner(label) {
  if (document.getElementById('updateBanner')) return;
  const lab = String(label || 'v' + APP_VERSION);
  const bar = document.createElement('div');
  bar.id = 'updateBanner';
  bar.className = 'update-banner slim';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span class="ub-ic">${icon('refresh', 13)}</span><span class="ub-txt">새 업데이트가 있습니다 <b class="en">(${lab})</b></span><button type="button" class="btn btn-gold btn-sm" id="updateReload">새로고침</button><button type="button" class="ub-x" id="updateDismiss" aria-label="닫기">${icon('close', 12)}</button>`;
  document.body.appendChild(bar);
  const btn = bar.querySelector('#updateReload');
  if (btn) btn.addEventListener('click', () => reloadIntoNewVersion(lab));
  const x = bar.querySelector('#updateDismiss');
  if (x) x.addEventListener('click', () => dismissBanner(lab));
}

export async function checkForUpdate() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    let data = null;
    try {
      const res = await fetch('version.json?t=' + Date.now(), { cache: 'no-store', signal: ctrl.signal });
      if (res.ok) data = await res.json();
    } finally {
      clearTimeout(timer);
    }
    // STRICTLY newer server version only — a fresh load of the latest build never triggers anything
    if (!data || !(Number(data.v) > APP_VERSION)) return null;
    const lab = String(data.label || 'v' + data.v);
    let dismissed = '';
    try { dismissed = localStorage.getItem('bluffclub.update.dismissed.v1') || ''; } catch (_) {}
    if (dismissed === lab) return null;
    if (document.getElementById('updateBanner')) return data;
    if (lab !== shownBannerVersion) {
      shownBannerVersion = lab;
      showUpdateBanner(lab);
    }
    return data;
  } catch (_) {
    return null;
  }
}

export function startUpdateWatch() {
  // first check is delayed so it never flashes on top of the fresh-load screen
  setTimeout(() => checkForUpdate(), 2500);
  setInterval(checkForUpdate, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate();
  });
}
