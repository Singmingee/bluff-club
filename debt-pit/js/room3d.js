// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.2 — 1인칭 3D 독방 씬 (단일 WebGLRenderer · 1-WebGL-컨텍스트)
//   건축 평면도 `/workspace/debt-pit-room-blueprint.md` (§9.2 좌표 치트시트) 그대로 구현.
//   · 고정 발판 피벗 P0=(0, 1.62, 0.60) 제자리 360° 회전 카메라 (yaw/pitch/fov 프리셋 11종)
//   · 정면(북) : clover_pit_arcade 슬롯 + 붉은 버튼 1개 + 실시간 포스터 2종 + 벽걸이 전화 + 격자 조명등
//   · 우측(동) : abandoned_cabinet 4칸 유리 진열장 (유물 4종 실물 · 가격표 4 · 리롤 돔 · 티켓 LED · 간판)
//   · 좌측(서) : kiosk_atm 대형 CRT 0.574² + 기한 전광판 + 기한 보너스/티켓 박스 + 입출금 캡 2개
//   · 후면(남) : solitary_door 철문 + wooden_drawer 서랍장 10칸 + 시계 + 유물 LED + 배관
//   · 바닥     : 중앙 해치 (북변 경첩 스윙 −98° + 덜컥 + 직하강), 해저드 프레임 · 철망 바닥
//   · 천장     : 전구 · 선풍기 · 감시카메라 · 체인훅 · 파리 · 배관 · 매달린 랜턴
//   · 디스플레이: 슬롯 CRT · LED · ATM CRT · 전광판 · 포스터 · 간판 · 가격표 · 시계 전부
//                 저해상도 도트 + NearestFilter + 스캔라인 + 번인 비네트 + 미세 노이즈 (#40475)
// ─────────────────────────────────────────────────────────────────────────────
import * as T from '../assets/vendor/three.module.js';
import { mergeGeometries } from '../assets/vendor/BufferGeometryUtils.js';   // v2.3.2 (#41395): 서랍장 정적 메시 병합
import { GLTFLoader } from '../assets/vendor/GLTFLoader.js';
import { charmIconCanvas } from './icons.js';

import { symbolIcon } from './reels.js?v=3.0.1';

const BASE = './assets/3d/';

// ── 방 치수 (v2.4.1 — CloverPit 식 아담한 콘크리트 밀실: 2.9 × 3.32 × 2.60 m · 모든 벽이 팔 닿는 거리) ──
export const ROOM = { halfW: 1.45, halfD: 1.66, ceil: 2.60 };
// 셸 모델(the_room.glb) 자연 치수 → 새 방 치수로 비균등 스케일 (실측 내부: ±2.45 · ±2.975 · 높이 3.095)
const SHELL_SCALE3 = [0.01 * ROOM.halfW / 2.45, 0.01 * ROOM.ceil / 3.095, 0.01 * ROOM.halfD / 2.975];   // 구 scale 0.01 기준의 비율
// ── 고정 발판 피벗 (해치 개구부 바로 위) — 모든 1인칭 카메라는 이 점에서 벗어나지 않는다
export const PIVOT = [0.0, 1.54, 0.27];

// ── 카메라 프리셋 11종 (전부 P0 고정 · yaw/pitch 는 t(바라보는 점)로부터 결정) — v2.4.2 CloverPit cell_1b 정렬 기준 재계산
export const PRESETS = {
  overview: { p: PIVOT, t: [0.00, 1.08, -1.66], fov: 104 },   // v3.0.1: 정면 북벽 전체 — 양옆 SYMBOLS/PATTERNS 포스터 제목이 HUD·화면 밖에 가리지 않게 (94→104 · 시선 1.00→1.08)
  overviewPortrait: { p: [0.00, 1.54, 0.45], t: [0.00, 1.00, -1.66], fov: 120 },   // v3.0.1: 세로 폰(390×844) 전용 — 0.18m 뒤로 + 화각 112→120, 양옆 포스터 제목까지 화면 안
  overviewWide: { p: PIVOT, t: [-0.35, 1.08, -1.66], fov: 104 },   // v3.0.1: 가로 폰(844×390·844×280) 전용 — 시선을 살짝 왼쪽으로 돌려 SYMBOLS 제목이 좌상단 HUD 오른쪽으로 비켜나게
  // v3.0.0: 세로 폰 상점 정면 — RARITY 포스터(−1.16) ~ 티켓 LED(+0.94) 가 좌우로 잘리지 않게 뒤로 물러서고 화각 확대
  shopPortrait: { p: [0.00, 1.25, -0.72], t: [0.00, 1.05, 1.66], fov: 66 },
  // v2.5.0 (#42325/#42438): 각 기기 = 그 벽면 법선에 정확히 수직인 '정면' 카메라. p = 정면 카메라 위치, dir = t−p (yaw/pitch 0)
  slot:     { p: [-0.52, 1.56, 0.05], t: [-0.52, 1.56, -1.00], fov: 52 },   // v3.0.0: 더 가까이(전진 0.56→0.05m · 시선 높이 1.56) — 5×3 릴 CRT +48% · 상단 LED · 666 원반 · 레버 공 · 붉은 버튼 한 프레임 유지 · 하단 받침대 여백 제거
  shop:     { p: [0.00, 1.05, 0.10], t: [0.00, 1.05, 1.66], fov: 64 },      // 남벽 정면 (dir 0,0,+1)
  atm:      { p: [-0.60, 1.50, -0.10], t: [1.46, 1.50, -0.06], fov: 60 },  // v2.6.0: 키오스크 앞면(0.948)까지 1.55m — 기한 보너스·티켓·기한 #N·ATM CRT·Key Box 가 한 프레임에 크게 (우측 끝 상점 LED 걸림 제거 · 844×390 Key Box 판독 가능)
  phone:    { p: [-0.26, 1.16, 0.20], t: [-1.46, 1.16, 0.20], fov: 30 },    // 서벽 정면 (dir -1,0,0)
  drawer:   { p: [0.00, 0.44, 0.14], t: [0.00, 0.44, 1.66], fov: 58 },      // 남벽 정면 (dir 0,0,+1)
  hatch:    { p: PIVOT, t: [0.00, 0.00, -0.25], fov: 76 },                  // 발밑 해치 (바닥)
  door:     { p: [0.30, 1.06, 1.08], t: [-1.46, 1.06, 1.08], fov: 70 },    // 서벽 정면 (dir -1,0,0) — v2.6.0: 문짝 앞면(−1.229)까지 1.53m → 문 상단 'solitary cell' 명판(2.116m)까지 한 프레임에
  ending:   { p: [-0.20, 1.12, 1.08], t: [-1.46, 1.12, 1.08], fov: 60 },
  curse:    { p: [-0.20, 1.28, 0.34], t: [-0.20, 1.28, -1.00], fov: 42 },   // 북벽 정면 — 책상 위 해골
  tickets:  { p: [0.24, 1.54, -0.66], t: [1.46, 1.54, -0.66], fov: 54 },    // 동벽 정면 (dir +1,0,0)
  posterL:  { p: [0.02, 1.42, -0.35], t: [-1.4275, 1.42, -1.24], fov: 38 }, // 서벽 SYMBOLS 포스터 확대 (책상 앞 자유 위치)
  posterR:  { p: [-0.02, 1.42, -0.35], t: [1.4275, 1.42, -1.24], fov: 38 }, // 동벽 PATTERNS 포스터 확대
};

// ── v2.4.2 — 실제 CloverPit (cell_1b / ss0) 동일 정렬 ──────────────────────────
//   북벽(정면): 테이블 — 왼쪽에 슬롯머신, 오른쪽에 작은 유물 선반 + 0/7 스핀 카운터
//               테이블 밑: 오른쪽 wooden_drawer 서랍 · 왼쪽 코인 호퍼/투입구
//   동벽(북→남): PATTERNS 포스터(코너) → DEADLINE BONUS·TICKETS(위아래 스택) → kiosk ATM → 열쇠 박스 ???
//   서벽(북→남): SYMBOLS 포스터(코너) → abandoned_cabinet 진열장 → vintage_telephone
//   남벽: solitary_door 철문 · 바닥: 발밑 hatch
export const TABLE = { x0: -1.40, x1: 0.90, z0: -1.64, z1: -0.84, topY: 0.77, thick: 0.05 };
export const LAYOUT = {
  // 정면(북) 테이블
  table: TABLE,
  slotPos: [-0.42, TABLE.topY, -1.218], slotScale: 0.55,
  // 작은 유물 선반 + 0/7 스핀 카운터 (슬롯 바로 오른쪽 · 테이블 위 코너 쪽)
  // v3.0.0: 실사 rusted_metal_shelf.glb 4단 선반(0.75×0.40×0.75) — 단 높이는 build 시 모델 실측에서 산출
  rack: { x0: 0.09, x1: 0.84, z0: -1.61, z1: -1.21, tiers: [0.954, 1.141], top: 1.516 },
  // v3.0.0: 0/7 스핀 LED — 새 철제 선반 1단 상판(0.954) 앞 모서리에 얹음 (CloverPit cell_1b 와 동일 · 상판 1.141 아래 6mm 여유)
  spinLed: { pos: [0.465, 1.032, -1.198], size: [0.40, 0.15] },
  charmLedPos: [0.72, 1.66, 1.628],      // v2.6.0: 남벽 상점 진열대 옆 — '유물 N/슬롯' (rotY π)
  clockPos: [-0.42, 2.08, -1.645],
  clock: { dia: 0.36, face: 0.20, wallZ: -1.66 },   // v3.0.0: old_rusty_townhall_clock.glb 외곽 0.36m · 중앙 바늘 오버레이 0.20m
  alarmButton: { x: -0.53, y: 0.7313, z: 1.30, h: 0.20 },   // v3.0.0: alarm_button.glb 상점 리롤 패널 (받침판 위 · rotY π/2 로 정면 −Z)
  fanModel: { dia: 0.60, embed: 0.06 },   // v3.0.0: fan_industrial.glb 천장 배기팬 지름 0.60m · 천장에 6cm 묻힘
  // 벽면 포스터 — 좌: 서벽 북코너(SYMBOLS) / 우: 동벽 북코너(PATTERNS)
  // v2.5.0 (#42229): 포스터 1.65배 확대 — 북쪽 코너에 밀착, 책상 위 ~ 환풍구 높이까지. 밝은 종이 + 진한 잉크.
  posterL: { c: [-1.4275, 1.42, -1.24], size: [0.76, 1.12], rotY: Math.PI / 2, wall: 'W' },    // z -1.62..-0.86 · y 0.86..1.98 (HUD 아래로 제목이 보이게)
  posterR: { c: [1.4275, 1.42, -1.24], size: [0.76, 1.12], rotY: -Math.PI / 2, wall: 'E' },    // z -1.62..-0.86 · y 0.86..1.98
  phoneWall: { pos: [-1.30, 1.15, 0.20], scale: 0.00105, rotY: Math.PI / 2,     // v2.5.0: 서벽 남측 철문 바로 옆
    shelf: [-1.30, 1.05, 0.20], shelfSize: [0.28, 0.035, 0.36], back: [-1.4385, 0.14], brackets: [0.05, 0.35] },
  wallLampN: { c: [0.00, 2.30, -1.646], size: [0.78, 0.14] },
  // v2.5.0 — 남벽 중앙: wooden_drawer(4칸 서랍장) 위에 얹은 LUCKY CHARMS 4칸 진열대 (앞 = −z · rotY π)
  //   cell_2b.jpg 정렬: 서랍장 → 2×2 진열함(+가격표·붉은 리롤 돔) → LUCKY CHARMS 간판 → 튜브등 · 옆벽 RARITY 포스터
  shop: {
    K: 1,
    baseY: 0.7013,                                   // 서랍장 상판 (build 시 drawerTopY 로 보정)
    cells: [[0.16, 1.16, 1.30], [0.16, 0.86, 1.30], [-0.16, 1.16, 1.30], [-0.16, 0.86, 1.30]],  // [0]좌상 [1]좌하 [2]우상 [3]우하
    cellSize: [0.26, 0.24, 0.22],
    rack: { x0: -0.44, x1: 0.44, shelfY: 1.022, topY: 1.30 },
    tagY: [1.005, 0.778, 1.005, 0.778], tagX: 0.0, tagSize: [0.205, 0.082],   // v2.5.1: 아래줄 0.712→0.778 (받침대에 잘리지 않게)
    reroll: [-0.53, 0.7313, 1.30], rerollLabelX: -0.555, rerollLabelY: 0.968, rerollLabelZ: 1.128,   // v3.0.0: alarm_button.glb 패널(상단 0.931) 위 라벨 · 진열대 기둥(−0.4575)과 겹침 0
    ticketLed: [0.72, 1.50, 1.630], sign: [0.00, 1.48, 1.630], tubeLamp: [0.00, 1.76, 1.634],   // v2.6.0: 0.95→0.72 (ATM 뷰 우측 끝 걸침 방지)
    rarity: [-0.95, 1.58, 1.630], spotTarget: [0.00, 0.98, 1.30], spotPos: [0.00, 1.95, 0.95], lightPos: [0.00, 1.00, 1.02],
  },
  // 동벽 — PATTERNS 포스터(북코너) → 보너스·티켓 박스 → kiosk_atm → 열쇠 박스(???)
  kiosk: {
    // v2.4.2: 0.56 스케일 (CloverPit 비율 — 1.58 높이 · 0.87 폭) → 동벽 북코너에 보너스·티켓·포스터 자리 확보
    pos: [0.965, 0, 0.1328], scale: 0.56,
    crt: [0.948, 1.107, -0.036], crtSize: [0.4592, 0.4592],
    deposit: [0.944, 1.20, 0.3584], withdraw: [0.944, 1.04, 0.3584], capScale: 0.8,
    deadlineSign: [1.4395, 1.67, -0.036], signSize: [0.688, 0.104],
    bonusBox: [1.4295, 1.88, -0.69], ticketBox: [1.4295, 1.22, -0.69],   // v2.5.2: 키오스크에 가리지 않게 폭 0.30·중심 −0.69 (포스터 끝 −0.86와 0.02 간격)
    bonusSize: [0.30, 0.352], ticketSize: [0.30, 0.30],
    shelf: [1.3635, 1.00, -0.66], cableBox: [0.90, 0.09, 0.32],
    keyBox: [1.435, 1.44, 0.90],   // v2.5.2: 키오스크 오른쪽 모서리(0.51)에 가리지 않게 0.70 → 0.90
  },
  // 남벽
  door: { pos: [-1.34, 0, 1.08], rotY: Math.PI / 2, scale: 0.92, dark: [-1.437, 1.06, 1.08], gold: [-1.431, 1.06, 1.08], goldbar: [-0.98, 0.05, 1.20], light: [-1.05, 1.50, 1.08], lightMax: 12 },   // v2.5.0: 서벽 남측으로 이동
  // 북 테이블 밑 서랍 — rotY −π/2 (앞판이 +Z 남쪽 = 플레이어 쪽)
  drawer: { pos: [0, 0, 1.21], rotY: Math.PI / 2, scale: 0.32 },   // v2.5.0: 남벽 중앙 (4칸 서랍장)
  // 바닥 해치 — 플레이어 발밑(PIVOT 바로 아래), 좌우 1.13 · 깊이 1.31, y 납작 프레임
  hatch: { pos: [0, 0, 0.236], rotY: Math.PI, scale: 0.74, scale3: [0.74, 0.50, 0.74] },
  // 천장·기타
  bulb: [0.00, 2.10, -0.10], fan: [0, 2.52, 0.32], cam: [1.16, 2.26, -1.30], hook: [1.15, 2.30, 0.95], lantern: [1.14, 2.00, 1.30],
  coins: [-0.92, 0.012, 0.34], lockkey: [0.92, 0, 0.50], skull: [-0.20, 1.28, -0.66], curseTotem: [0.95, 0.55, 0.72],
  hopper: [-1.06, 0, -1.14],   // v2.5.0: 사각 코인 투입구 (북 테이블 왼쪽 밑면에 밀착 · 앞판 바로 뒤)
};

// 도감(3D SHOWCASE) — 기존 20종 유지 + v2.2 신규 2종(kiosk_atm · abandoned_cabinet)
export const GALLERY = [
  { id: 'room',      ko: '벽돌 독방',          en: 'The Room',              by: 'brewed-e',              role: '메인 3D 배경',        note: '스포트라이트가 떨어지는 어두운 벽돌 밀실' },
  { id: 'arcade',    ko: '아케이드 슬롯 캐비닛', en: 'Clover Pit Arcade',     by: 'zosfas',                role: '정면 슬롯 · 라이브 릴', note: '상단 LED 전광판 + 오목한 CRT 창 + 5×3 릴이 내장된 강철 아케이드 캐비닛' },
  { id: 'slot',      ko: 'Jennings 슬롯머신',   en: 'Jennings Four Star Chief', by: 'Klinepeter',        role: '도감 보존 · 빈티지 슬롯', note: '5×3 릴 스크린과 3D 레버가 달린 빈티지 슬롯' },
  { id: 'atm',       ko: '디스토피아 ATM',      en: 'Dystopian Gritty Cash Machine', by: 'BatOnDrugs', role: '도감 보존 · 옛 ATM', note: '녹슨 철제 현금 인출기 — v2.2부터 독방 서벽은 kiosk_atm 으로 교체' },
  { id: 'kiosk',     ko: '소울 키오스크 ATM',   en: 'Kiosk ATM',              by: 'ZwiebelGames',          role: '좌측 ATM · 이자/빚 납부', note: '대형 CRT 창 + 키패드 열 + INSERT 호퍼의 붉은 키오스크 (CC BY 4.0)' },
  { id: 'cabinet',   ko: '버려진 유물 진열장',  en: 'Abandoned Cabinet',      by: 'DarkShiftStudios',      role: '우측 상점 · 4칸 유리 진열장', note: '유리 4칸 진열장 + 카운터 서랍이 붙은 낡은 상점 캐비닛 (CC BY 4.0)' },
  { id: 'phone',     ko: '빈티지 전화기',       en: 'Vintage Telephone',      by: 'mvrc.art (Maxim Mavrichev)', role: '북벽 우측 전화 · 계약 3지선다', note: '저당 / 붉은 / 백색 전화가 울리는 자리' },
  { id: 'drawer',    ko: '고목 유물 서랍장',    en: 'Wooden Drawer',          by: 'mkky',                  role: '남벽 서랍장 · 유물 보관', note: '115노드 10칸 서랍 — 열면 서랍이 실제로 빠진다' },
  { id: 'hatch',     ko: '바닥 철제 해치',      en: 'Hatch',                  by: 'brtgames2019',          role: '마감 실패 · 추락',    note: '빚을 못 갚으면 뚜껑이 열리고 아래로 떨어진다' },
  { id: 'door',      ko: '독방 철문',           en: 'Door Of The Solitary Cell Of The Prison', by: 'ahmagh2e', role: 'D9 탈출 · 엔딩', note: '1,000,000을 갚으면 철문이 열린다' },
  { id: 'skull',     ko: '흑금 해골 살라자르',  en: 'Skull Salazar',          by: 'jvitorsouzadesign',     role: '666 저주',            note: '666이 터질 때 붉은 안광과 함께 나타난다' },
  { id: 'cthulhu',   ko: '고대 청동 우상',      en: 'Ancient Bronze Cthulhu Artifact', by: 'INGSOC1984',   role: '저주 토템',           note: '서랍장 위에 세워 둔 저주 유물' },
  { id: 'coins',     ko: '로마 금화 산더미',    en: 'Roman Coins',            by: 'denis_cliofas',         role: '자산 비례 코인 더미', note: '모은 돈이 목표에 가까울수록 커진다' },
  { id: 'lantern',   ko: '해골 랜턴',           en: 'Skull Lantern',          by: 'brendanwood872',        role: '천장 조명 소품',      note: '사슬에 매달린 촛불 해골 등불' },
  { id: 'dice',      ko: '사파이어 주사위',     en: 'Metallic + Sapphire Dice', by: 'mo7amed85',           role: '테이블 소품',         note: '다크 메탈 사파이어 눈금 주사위' },
  { id: 'horseshoe', ko: '강철 편자',           en: 'Horse Shoe',             by: 'GetDeadEntertainment',  role: '테이블 소품',         note: '행운 상징 강철 편자' },
  { id: 'skey',      ko: '황동 해골 열쇠',      en: 'Key',                    by: 'Gektark',               role: '테이블 소품',         note: '서랍·해치 해금을 상징하는 해골 열쇠' },
  { id: 'goldbar',   ko: '999.9 순금괴',        en: 'Fine Gold Bar',          by: 'incg5764',              role: '테이블 소품 · 탈출',  note: 'FINE GOLD 999.9 각인 금괴' },
  { id: 'diamond',   ko: '스파클 다이아몬드',   en: 'Diamond',                by: 'KarolinaRenkiewicz',    role: '테이블 소품',         note: '컷 다이아몬드' },
  { id: 'bell',      ko: '구리 리셉션 벨',      en: 'Reception Bell',         by: 'risteralline',          role: '테이블 소품',         note: '구리 데스크 벨' },
  { id: 'lockkey',   ko: '낡은 자물쇠와 열쇠',  en: 'Old Lock and Key',       by: 'drobluda',              role: '바닥 소품',           note: '녹슨 철제 자물쇠와 열쇠 세트' },
  { id: 'goldcoin',  ko: '3D 금화',             en: 'CC0 - Gold Coin Blank',  by: 'plaggy',                role: '잭팟 금화 분수',      note: 'InstancedMesh로 쏟아지는 3D 금화' },
  // v3.0.0 — 실사 소품 5종 (sketchfab CC BY 4.0 · 텍스처 1024 WebP 경량화 · UV/지오메트리 보존)
  { id: 'table',     ko: '녹슨 작업대',          en: 'Garage table old 2',     by: 'ynechaev',              role: '북벽 슬롯 밑 긴 탁자', note: '기름 얼룩 녹슨 철판 상판 + 하단 선반 + 서랍이 달린 차고 작업대 (v3.0.0)' },
  { id: 'shelf',     ko: '녹슨 철제 선반',      en: 'Rusted metal shelf',     by: 'ELIZION',               role: '북벽 유물 선반',      note: '4단 철제 선반 — 유물 소품이 단마다 놓인다 (v3.0.0)' },
  { id: 'clock',     ko: '낡은 시청 벽시계',     en: 'Old Rusty TownHall Clock', by: 'Mighty.Pinecone',    role: '북벽 슬롯 위 벽시계',  note: '녹슨 기어 톱니 원판 시계 — 중앙에 실시간 바늘 캔버스 (v3.0.0)' },
  { id: 'alarmbtn',  ko: '비상 패닉 버튼',      en: 'Alarm button',           by: 'tasha.kosaykina',       role: '상점 리롤 붉은 버튼',  note: 'PANIC / EMERGENCY 노란 판넬 위의 붉은 버튼 (v3.0.0)' },
  { id: 'fan',       ko: '산업용 배기팬',       en: 'Fan - downloadable',     by: 'JamieCooper',           role: '천장 환풍기',          note: '먼지 낀 철망 원통 산업용 배기팬 (v3.0.0)' },
];

const FILES = {
  room: 'the_room.glb', arcade: 'clover_pit_arcade.glb', slot: 'jennings_slot.glb', atm: 'dystopian_atm.glb', phone: 'vintage_telephone.glb',
  hatch: 'hatch.glb', door: 'solitary_door.glb', drawer: 'wooden_drawer.glb', skull: 'skull_salazar.glb',
  coins: 'roman_coins.glb', dice: 'sapphire_dice.glb', horseshoe: 'horseshoe.glb', skey: 'skeleton_key.glb',
  goldbar: 'fine_gold_bar.glb', diamond: 'diamond.glb', bell: 'reception_bell.glb', lantern: 'skull_lantern.glb',
  cthulhu: 'cthulhu_artifact.glb', lockkey: 'old_lock_and_key.glb', goldcoin: 'gold_coin.glb',
  kiosk: 'kiosk_atm.glb', cabinet: 'abandoned_cabinet.glb',
  // v3.0.0 실사 소품 5종
  table: 'garage_table_old_2.glb', shelf: 'rusted_metal_shelf.glb', clock: 'old_rusty_townhall_clock.glb',
  alarmbtn: 'alarm_button.glb', fan: 'fan_industrial.glb',
};
// v2.3.2: 3단계 병렬 로딩 — 코어(첫 3D 프레임에 필요한 방·기기) → 소품(서랍 위 7종·바닥) → 지연(도감 전용·저빈도)
// v3.0.0: 실사 소품 5종(탁자·선반·벽시계·리롤 버튼·배기팬)을 코어에 합류
const LOAD_CORE = ['room', 'table', 'shelf', 'clock', 'fan', 'arcade', 'alarmbtn', 'kiosk', 'cabinet', 'drawer', 'door', 'hatch', 'lantern', 'phone'];
const LOAD_PROPS = ['cthulhu', 'bell', 'horseshoe', 'dice', 'skey', 'goldbar', 'diamond', 'coins', 'lockkey'];
const LOAD_DEFER = ['skull', 'goldcoin', 'slot', 'atm'];
const LOAD_ORDER = [...LOAD_CORE, ...LOAD_PROPS, ...LOAD_DEFER];

// ── 메인 슬롯 = clover_pit_arcade.glb (v2.1 수치 그대로 유지) ─────────────────
const SLOT_SCALE = LAYOUT.slotScale;
const SLOT_POS = LAYOUT.slotPos;   // v2.4.1: LAYOUT 단일 진실 (구 값 0.10/-1.30 은 옛 4.9×5.95 방 기준)
const ARC = {
  CRT: { cx: -0.1725, cy: 0.2135, z: 0.322, w: 0.859, h: 0.653 },
  LED: { cx: -0.164, cy: 0.8295, z: 0.207, w: 0.858, h: 0.217 },
  // v3.0.0: 붉은 버튼 접지 — clover_pit_arcade 실측 상판(y=0.70 local · x −0.87..0.754 · z −0.774..0.47) 위 오른쪽 앞(빈 자리)에 0mm 틈 없이
  BTN: { x: 0.40, y: 0.70, z: 0.43 },
  LED_CANVAS: [512, 128],
};

// 상점 진열 유물 → 도감/소품 3D 모델 매핑 (칸에 실물로 진열)
const CHARM_MODEL = {
  spare_lever: 'skey', bent_pass: 'lockkey', silver_liner: 'dice', stopped_clock: 'bell', split_cassette: 'lockkey', black_curtain: 'cthulhu', rusty_anchor: 'horseshoe',
  lucky_nail: 'skey', drip_candle: 'lantern', last_tram_bell: 'bell', dust_pepper: 'dice', chili_tin: 'bell', prayer_bead: 'coins',
  sticky_label: 'lockkey', mold_receipt: 'lockkey', lucky_wire: 'skey', bent_clip: 'skey', broken_zipper: 'lockkey',
  cheese_crumb: 'dice', gilt_brush: 'skey', gold_lighter: 'goldbar', coin_counter: 'coins', torn_binder: 'lockkey', brass_scrub: 'horseshoe',
  iron_star: 'diamond', inked_arcana: 'dice', pattern_poster: 'cthulhu', blank_canvas: 'diamond', glass_eyeball: 'skull', small_star: 'diamond',
  train_whistle: 'bell', second_verse: 'cthulhu', brass_bell: 'bell', old_passbook: 'lockkey', gran_pouch: 'coins', drip_tap: 'lantern', drip_pipe: 'lantern',
  holey_wallet: 'coins', loyal_stamp: 'lockkey', coupon_scissors: 'skey', tip_jar: 'lantern', punch_card: 'dice', pocket_notebook: 'lockkey',
  cracked_cross: 'cthulhu', bell_talisman: 'bell', ram_horn: 'horseshoe', goat_altar: 'cthulhu', bone_ring: 'skull', pit_heart: 'cthulhu',
  old_deed: 'lockkey', cardboard_box: 'dice', bike_dynamo: 'goldcoin', potato_clock: 'bell', double_ledger: 'lockkey', loaded_dice: 'dice',
  free_restock_die: 'dice', triple_crown: 'goldbar', seven_amulet: 'goldcoin', bond_coupon: 'goldbar',
};
const CHARM_MODELS = ['skey', 'lockkey', 'dice', 'bell', 'cthulhu', 'horseshoe', 'lantern', 'coins', 'skull', 'goldbar', 'diamond', 'goldcoin'];

// ── 수학 헬퍼 ───────────────────────────────────────────────────────────────
const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const easeInQuad = (x) => { x = clamp(x, 0, 1); return x * x; };
const easeInCubic = (x) => { x = clamp(x, 0, 1); return x * x * x; };
const shortAngle = (d) => { d = ((d + 180) % 360 + 360) % 360 - 180; return d; };
const fmt = (n) => { try { return Number(n).toLocaleString('en-US'); } catch (_) { return String(n); } };

function presetAngles(name) {
  const pr = PRESETS[name] || PRESETS.overview;
  const p0 = pr.p || PIVOT;
  const dx = pr.t[0] - p0[0], dy = pr.t[1] - p0[1], dz = pr.t[2] - p0[2];
  const yaw = Math.atan2(dx, -dz);
  const pitch = Math.atan2(dy, Math.hypot(dx, dz));
  return { yaw, pitch, fov: pr.fov };
}
// 프리셋 방위각(0~360°, 북=0 → 시계방향) — 화살표 360° 순환 회전용
function presetYawDeg(name) {
  const a = presetAngles(name).yaw / D2R;
  return ((a % 360) + 360) % 360;
}

// v3.0.0: 세로 화면(폰 390×844) 전용 프리셋 해석 — overview → overviewPortrait · shop → shopPortrait (RARITY·티켓 LED 잘림 0)
function effectivePreset(name, asp) {
  if (name === 'overview' && asp < 0.8 && PRESETS.overviewPortrait) return 'overviewPortrait';
  // v3.0.1: 가로 폰(짧은 높이 ≤520 · 넓은 화각 asp ≥ 1.65) overview — 시선을 왼쪽으로 살짝 돌려 SYMBOLS 제목이 HUD에 안 가리게
  if (name === 'overview' && asp >= 1.65 && typeof window !== 'undefined' && window.innerHeight <= 520 && PRESETS.overviewWide) return 'overviewWide';
  if (name === 'shop' && asp < 0.8 && PRESETS.shopPortrait) return 'shopPortrait';
  return name;
}

// 세로 화면(폰 390×844)에서도 대상이 좌우로 잘리지 않도록 수평 화각 보정
function portraitFov(baseFov, asp) {
  const t = Math.tan(baseFov * Math.PI / 360) * (0.62 + 0.38 * (1.333 / Math.max(0.3, asp)));
  return Math.atan(t) * 360 / Math.PI;
}

export async function createRoom(canvas, hooks = {}) {
  const { onPick = () => {}, onLoaded = () => {}, onProgress = () => {} } = hooks;

  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');
  const _dpr0 = window.devicePixelRatio || 1;
  // v2.3.2: 레티나(DPR≥1.5) 기기는 렌더 DPR 자체가 슈퍼샘플링이라 MSAA 를 끄고(화질 동일·프래그먼트 비용↓), DPR 1 데스크톱만 MSAA 유지
  const useAA = !isMobile && _dpr0 < 1.5;
  const renderer = new T.WebGLRenderer({ canvas, antialias: useAA, alpha: false, powerPreference: 'high-performance' });
  let ctxLost = 0, ctxLostNow = false;
  renderer.setClearColor(0x020302, 1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.87;
  renderer.shadowMap.enabled = false;
  let dprCap = 2;
  // v2.3.2 (#41395): iPad Safari 실기기 부드러움 우선 — 모바일 렌더 DPR 상한 1.75 → 1.5 (화질 체감 유지 · 픽셀 비용 27%↓)
  if (isMobile) dprCap = 1.5;
  renderer.setPixelRatio(Math.min(dprCap, window.devicePixelRatio || 1));
  let softGpu = false;
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rn = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '');
    softGpu = /swiftshader|llvmpipe|software|basic render/i.test(rn);
  } catch (_) {}
  let qualityLevel = 0, built = false, forceFrame = true, adaptive = true;
  function applyQuality(lv) {
    lv = Math.max(0, Math.min(2, lv | 0));
    if (lv === qualityLevel) return;
    qualityLevel = lv;
    if (lv === 1) { dprCap = Math.min(dprCap, 1.0); }
    if (lv === 2) { dprCap = Math.min(dprCap, 0.62); }
    try { resize(); } catch (_) {}
    if (built) { try { applyQualityToScene(); } catch (_) {} }
    forceFrame = true;
  }
  if (softGpu) { qualityLevel = -1; applyQuality(2); }

  const scene = new T.Scene();
  scene.background = new T.Color(0x020302);
  scene.fog = new T.FogExp2(0x040604, 0.09);            // v2.6.0: 안개 연무 감소(0.12→0.09) → 원작처럼 진한 대비·깊은 그림자
  const camera = new T.PerspectiveCamera(58, 1, 0.03, 60);
  camera.position.set(PIVOT[0], PIVOT[1], PIVOT[2]);

  // 모든 독방 오브젝트의 부모 (도감 모드에서 통째로 숨김)
  const roomRoot = new T.Group(); scene.add(roomRoot);

  // ── environment (metal reflections) — 1/3 밝기 PMREM, 한 번만 생성 ─────────
  let envRT = null;
  try {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#040302'); gr.addColorStop(0.42, '#0a0805'); gr.addColorStop(0.5, '#241a0c');
    gr.addColorStop(0.58, '#6a4e26'); gr.addColorStop(0.72, '#181008'); gr.addColorStop(1, '#020201');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    for (const [x, y, r, col] of [[70, 42, 40, 'rgba(190,170,130,.5)'], [188, 56, 34, 'rgba(190,110,50,.3)'], [128, 96, 50, 'rgba(60,40,20,.22)']]) {
      const rg = g.createRadialGradient(x, y, 1, x, y, r);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 256, 128);
    }
    const tex = new T.CanvasTexture(c);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.colorSpace = T.SRGBColorSpace;
    const pm = new T.PMREMGenerator(renderer);
    envRT = pm.fromEquirectangular(tex);
    tex.dispose(); pm.dispose();
    scene.environment = envRT.texture;
  } catch (_) {}

  // ── lights — §5.2 광원 표 (v2.2 암흑·올리브) ────────────────────────────────
  const hemi = new T.HemisphereLight(0x22301f, 0x040403, 0.05); scene.add(hemi);
  const spot = new T.SpotLight(0xffd8a2, 12, 11, 0.55, 0.88, 1.6); spot.position.set(0.05, 2.50, -0.25); scene.add(spot); scene.add(spot.target); spot.target.position.set(0.05, 0.95, -1.05);
  const bulbL = new T.PointLight(0xffe2b8, 14, 8, 2); bulbL.position.set(0.00, 2.10, -0.10); scene.add(bulbL);
  const slotL = new T.PointLight(0xffb24a, 2.6, 2.8, 2); slotL.position.set(-0.42, 1.46, -0.80); scene.add(slotL);
  const ledL = new T.PointLight(0xffa01e, 1.0, 1.2, 2); ledL.position.set(-0.51, 1.80, -1.06); scene.add(ledL);
  const lampN = new T.PointLight(0xffe0b0, 2.2, 4.2, 2); lampN.position.set(0.03, 2.26, -1.50); scene.add(lampN);
  const atmL = new T.PointLight(0xff9a22, 3.2, 3.4, 2); atmL.position.set(1.05, 1.16, -0.04); scene.add(atmL);
  const atmFill = new T.PointLight(0xffb45c, 0.9, 3.0, 2); atmFill.position.set(0.90, 1.45, -0.04); scene.add(atmFill);
  const ticketL = new T.PointLight(0xffc060, 0.8, 1.4, 2); ticketL.position.set(1.22, 1.25, -0.66); scene.add(ticketL);
  const shopSpot = new T.SpotLight(0xfff0d8, 6.5, 5, 0.58, 0.85, 1.6); shopSpot.position.set(0.00, 1.95, 0.95); scene.add(shopSpot); scene.add(shopSpot.target); shopSpot.target.position.set(0.00, 0.98, 1.30);
  const shopL = new T.PointLight(0xfff3dd, 1.2, 2.8, 2); shopL.position.set(0.00, 1.00, 1.02); scene.add(shopL);
  // v2.3(#41075): 메가 잭팟 — 슬롯 베젤 노란 네온 발광 + 방 순간 플래시
  const megaLight = new T.PointLight(0xffe14d, 0, 5.5, 1.8); megaLight.position.set(-0.42, 1.55, -0.86); scene.add(megaLight);
  const phoneL = new T.PointLight(0xffb45a, 0, 3.4, 2); phoneL.position.set(-1.05, 1.42, 0.20); scene.add(phoneL);
  const btnL = new T.PointLight(0xff2a22, 0.9, 1.9, 2); btnL.position.set(-0.22, 1.30, -0.78); scene.add(btnL);
  const curseL = new T.PointLight(0xff1822, 0, 6.5, 1.8); curseL.position.set(0.00, 1.55, -0.05); scene.add(curseL);
  const hatchL = new T.PointLight(0xff2a1a, 0, 3.2, 1.8); hatchL.position.set(0.00, 0.10, 0.24); scene.add(hatchL);
  const hatchViewL = new T.PointLight(0xffd0a0, 0, 4.5, 2); hatchViewL.position.set(0.00, 1.30, 0.24); scene.add(hatchViewL);
  const doorL = new T.PointLight(0xfff1cf, 0, 8, 1.8); doorL.position.set(-1.05, 1.50, 1.08); scene.add(doorL);
  const doorFill = new T.PointLight(0xffd8a0, 0.10, 4.5, 2); doorFill.position.set(-0.82, 1.75, 0.95); scene.add(doorFill);
  const goldL = new T.PointLight(0xffc861, 0, 4.5, 2); goldL.position.set(-1.00, 1.00, 1.10); scene.add(goldL);
  const drawerL = new T.PointLight(0xffd8a0, 1.6, 2.8, 2); drawerL.position.set(0.00, 1.46, 0.74); scene.add(drawerL);
  const fillL = new T.PointLight(0x3f5236, 0.10, 8, 2); fillL.position.set(-1.0, 1.9, 0.50); scene.add(fillL);
  const rimL = new T.PointLight(0x44587a, 0.12, 8, 2); rimL.position.set(1.0, 1.9, 0.40); scene.add(rimL);

  // ── load models: 우선순위 풀 병렬(4) — 코어 먼저 → 소품 → 지연. 첫 프레임은 코어 도착 즉시 ──
  const loader = new GLTFLoader();
  const gltfs = {};
  const loaded = [];
  const galPending = {};
  let coreDone = false, propsDone = false, lazyDone = false;
  const marks = { t0: Math.round(performance.now()) };
  let progressN = 0; const progressTotal = LOAD_ORDER.length;
  async function loadOne(id) {
    try {
      gltfs[id] = await loader.loadAsync(BASE + FILES[id]);
      loaded.push(id); progressN++;
      onProgress(id, progressN, progressTotal);
    } catch (e) { try { console.warn('[dp-room] load fail', id, e && e.message); } catch (_) {} }
  }
  async function loadPool(ids, concurrency) {
    let i = 0;
    const workers = [];
    for (let w = 0; w < Math.min(concurrency, ids.length); w++) {
      workers.push((async () => { while (i < ids.length) { await loadOne(ids[i++]); } })());
    }
    await Promise.all(workers);
  }
  const loadPromise = (async () => {
    await loadPool(LOAD_CORE, 4);
    coreDone = true; marks.coreLoaded = Math.round(performance.now());
    await loadPool(LOAD_PROPS, 4);
    propsDone = true; marks.propsLoaded = Math.round(performance.now());
  })();
  // 지연 모델(666 해골 · 잭팟 금화 · 도감 전용 slot/atm) — 첫 프레임을 막지 않고 백그라운드로 합류
  loadPromise.then(() => loadPool(LOAD_DEFER, 2)).then(() => {
    lazyDone = true; marks.lazyLoaded = Math.round(performance.now());
    for (const id of ['skull', 'goldcoin']) { try { attachLateProp(id); } catch (_) {} }
    forceFrame = true;
  });

  // ── scene objects ───────────────────────────────────────────────────────────
  const H = {};                       // holders by id
  const interactive = [];             // raycast targets (userData.dpId)
  const screens = [];                 // CanvasTexture screens (context-loss rebuild)
  const roomOnlyHidden = [];          // objects hidden until state (curse, escape, hatch …)
  let roomHolder = null, slotHolder = null, atmHolder = null, phoneHolder = null, drawerHolder = null;
  let shopHolder = null, hatchHolder = null, doorHolder = null, lanternHolder = null, coinsHolder = null, cthulhuHolder = null;
  let skullHolder = null, goldbarHolder = null, goldbarEscape = null, bellHolder = null, horseshoeHolder = null;
  let diceHolder = null, skeyHolder = null, diamondHolder = null, lockHolder = null;
  let doorPivot = null, doorDark = null, doorGold = null;
  let reelsMesh = null, reelsCtx = null;
  let drawerParts = [];
  let goldMesh = null, curseTotem = null;
  let slotScreenGrp = null, slotScreenMesh = null, slotBezel = null;
  let posterL = null, posterR = null, posterLC = null, posterRC = null, posterSig = '', posterData = null;
  let keyBoxBody = null;   // v2.4.2: QA dbgLayout 용 열쇠함 참조
  let keyBoxScreen = null, keyBoxSig = '';   // v2.5.1: Key Box 동적 전광판
  let disk666 = null, toyPhone = null, wallNumber = null, wallNumberN = -1;   // v2.5.1: 666 디스크 3D · 토이폰 · 벽 거대 숫자
  const transients = [];   // v2.5.1: 레버 스파크·ATM 배출 등 단기 이펙트
  let rarityBoard = null;
  // v3.0.0 — 실사 소품 5종 참조
  let tableHolder = null, shelfHolder = null, clockHolder = null, alarmHolder = null, tableShelfTopY = 0.32;
  let cabinetBox = null, rerollMats = [], fanHolder = null;
  let redButtonDome = null, redButtonBaseY = 0, btnPressT = -1, btnReady = false, btnHover = false, reducedFlashOn = false;
  let drawerTopY = 0;
  let ledCanvas = null, ledCtx = null, ledTex = null, ledValue = '+0', ledTone = 'gold', ledMesh = null;
  let docScreen = null, atmSign = null, bonusBox = null, ticketBox = null, ticketPlane = null, ticketT = -1;
  // v2.2 additions
  let crtMesh = null, depositCap = null, withdrawCap = null, atmCable = null, hazardBox = null;
  let shopSign = null, shopLed = null, rerollDome = null, rerollLabel = null, rerollBaseY = 0, rerollPressT = -1, rerollHover = false;
  let priceTags = [], cellOutlines = [], cellGroups = [null, null, null, null], cellQ = [], cellOffers = [null, null, null, null], cellFly = [], cellProxy = [];
  let shopData = { offers: [], tickets: 0, rerollCost: 0, freeRestocks: 0 };
  let charmLed = null, clockFace = null, charmSig = '', clockSig = '', shopSig = '';
  let spinLed = null, spinSig = '';   // v2.4.2: 테이블 선반 0/7 스핀 카운터
  let rackTopY = [1.0325, 1.3525], rackTop2Y = 1.5375;   // v2.4.2: 유물 선반 상판 y (build 시 갱신)
  let hatchShaft = null, hatchPivot = null, hatchLid = null, hatchRattleT = -1;
  let hatchTopY = 0.364, hatchOpening = null;
  let fanPivot = null, bulbPivot = null, camLedMat = null, hookPivot = null, flies = null;
  let hoverId = null, hoverCharm = -1, selShop = -1;   // v2.4.2: 상점 칸 선택 강조(1차 클릭)
  let propsBuilt = false;
  let atmBumpT = -1;
  const mergeStats = { drawer: 0 };   // v2.3.2: 드로우콜 절감 — 병합으로 숨긴 서랍장 메시 수
  // v2.3.2 (#41395): 같은 재질의 정적 메시를 하나의 BufferGeometry 로 병합 (drawer 56 meshes → 1 draw)
  function mergeStaticDrawerMeshes(model) {
    if (!model || typeof mergeGeometries !== 'function') return 0;
    model.updateMatrixWorld(true);
    const moving = new Set();
    for (const st of drawerParts) for (const n of st.nodes) n.node.traverse((o) => moving.add(o));
    const rootInv = new T.Matrix4().copy(model.matrixWorld).invert();
    const buckets = new Map();
    model.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      if (moving.has(o)) return;
      let p = o.parent; let underMoving = false;
      while (p && p !== model) { if (moving.has(p)) { underMoving = true; break; } p = p.parent; }
      if (underMoving) return;
      if (Array.isArray(o.material) || !o.material) return;
      const g = o.geometry;
      if (!g || !g.attributes || !g.attributes.position || !g.attributes.normal || !g.attributes.uv) return;
      if (!buckets.has(o.material)) buckets.set(o.material, []);
      buckets.get(o.material).push(o);
    });
    let removed = 0;
    for (const [mat, meshes] of buckets) {
      if (meshes.length < 2) continue;
      const anyNonIndexed = meshes.some((o) => !o.geometry.index);
      const geos = [];
      for (const o of meshes) {
        try {
          let g = o.geometry.clone();
          if (anyNonIndexed && g.index) g = g.toNonIndexed();
          for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
          g.applyMatrix4(new T.Matrix4().multiplyMatrices(rootInv, o.matrixWorld));
          geos.push(g);
        } catch (_) {}
      }
      if (geos.length < 2) { for (const g of geos) { try { g.dispose(); } catch (_) {} } continue; }
      let merged = null;
      try { merged = mergeGeometries(geos, false); } catch (_) { merged = null; }
      for (const g of geos) { try { g.dispose(); } catch (_) {} }
      if (!merged) continue;
      const mm = new T.Mesh(merged, mat);
      mm.frustumCulled = true; mm.matrixAutoUpdate = false; mm.name = 'drawer_static_merged';
      model.add(mm);
      for (const o of meshes) { o.visible = false; removed++; }
    }
    return removed;
  }

  // v2.4.2: 같은 재질의 정적 절차 메시 병합 — 드로우콜 절감 (화질 100% 동일 · 실패 시 원본 유지)
  function mergeStatic(list, material, parent) {
    const par = parent || roomRoot;
    const arr = (list || []).filter(Boolean);
    if (arr.length < 2 || typeof mergeGeometries !== 'function') return arr[0] || null;
    const geos = [];
    try {
      for (const m of arr) {
        m.updateMatrix();
        const g = m.geometry.clone();
        g.applyMatrix4(m.matrix);
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
        geos.push(g);
      }
      const anyNonIndexed = geos.some((g) => !g.index);
      const fixed = geos.map((g) => (anyNonIndexed && g.index ? g.toNonIndexed() : g));
      const merged = mergeGeometries(fixed, false);
      for (const g of geos) { try { g.dispose(); } catch (_) {} }
      if (fixed !== geos) for (const g of fixed) { try { g.dispose(); } catch (_) {} }
      if (!merged) return null;
      const mm = new T.Mesh(merged, material);
      mm.name = 'dp_merged_static';
      mm.matrixAutoUpdate = false;
      par.add(mm);
      for (const m of arr) { par.remove(m); try { m.geometry.dispose(); } catch (_) {} }
      return mm;
    } catch (_) {
      for (const g of geos) { try { g.dispose(); } catch (_) {} }
      return null;
    }
  }

  // v2.4.2: 모델 내부의 같은 재질 메시 병합 (전화 12→1 · 랜턴 25→8 등) — 원본 지오메트리는 공유하며 클론만 병합
  function mergeModelByMaterial(model) {
    if (!model || typeof mergeGeometries !== 'function') return 0;
    model.updateMatrixWorld(true);
    const rootInv = new T.Matrix4().copy(model.matrixWorld).invert();
    const buckets = new Map();
    model.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      if (Array.isArray(o.material) || !o.material) return;
      if (o.userData && o.userData.dpKeep) return;
      const g = o.geometry;
      if (!g || !g.attributes || !g.attributes.position || !g.attributes.normal) return;
      const k = o.material.uuid;
      if (!buckets.has(k)) buckets.set(k, { mat: o.material, items: [] });
      buckets.get(k).items.push(o);
    });
    let saved = 0;
    for (const { mat, items } of buckets.values()) {
      if (items.length < 2) continue;
      const geos = [];
      try {
        for (const o of items) {
          let g = o.geometry.clone();
          g.applyMatrix4(new T.Matrix4().multiplyMatrices(rootInv, o.matrixWorld));
          for (const at of Object.keys(g.attributes)) if (at !== 'position' && at !== 'normal' && at !== 'uv') g.deleteAttribute(at);
          geos.push(g);
        }
        const anyNonIndexed = geos.some((g) => !g.index);
        const fixed = geos.map((g) => (anyNonIndexed && g.index ? g.toNonIndexed() : g));
        const merged = mergeGeometries(fixed, false);
        for (const g of new Set([...geos, ...fixed])) { try { g.dispose(); } catch (_) {} }
        if (!merged) continue;
        const mm = new T.Mesh(merged, mat);
        mm.frustumCulled = true; mm.matrixAutoUpdate = false; mm.name = 'dp_merged_model';
        if (items[0].userData && items[0].userData.dpId) mm.userData.dpId = items[0].userData.dpId;
        model.add(mm);
        for (const o of items) { if (o.parent) o.parent.remove(o); }
        saved += items.length - 1;
      } catch (_) { for (const g of geos) { try { g.dispose(); } catch (_) {} } }
    }
    return saved;
  }

  const METAL_PROPS = { hatch: 1, lockkey: 1, dice: 1, coins: 1, goldbar: 1, horseshoe: 1, bell: 1, skey: 1 };
  function prep(obj, id) {
    const metalProp = !!METAL_PROPS[id];
    obj.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = true;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.isMeshStandardMaterial) {
            m.envMapIntensity = id === 'room' ? 0.10 : id === 'arcade' ? 0.8 : (metalProp ? 1.35 : 0.9);
            // v2.6.0: 원작 CloverPit 룩 — 슬롯 캐비닛은 회색 강철 + 따뜻한 노랑 배색, 전화기는 빨강, 키오스크는 뮤트된 금속
            if (id === 'arcade') { m.metalness = 0.22; m.roughness = 0.74; m.color.setRGB(0.74, 0.61, 0.38); m.envMapIntensity = 0.45; }
            else if (id === 'phone') { m.color.setRGB(1.45, 0.32, 0.24); m.envMapIntensity = 0.7; }
            else if (id === 'kiosk') { m.metalness = 0.05; m.roughness = 0.58; m.envMapIntensity = 0.55; }
            // v3.0.0 실사 소품 5종 — 어두운 독방 조도에 맞춘 반사/거칠기 보정 (텍스처·UV 원본 유지)
            else if (id === 'table') { m.envMapIntensity = 0.55; m.roughness = Math.max(0.55, m.roughness != null ? m.roughness : 0.7); m.color.multiplyScalar(0.92); }
            else if (id === 'shelf') { m.envMapIntensity = 0.55; m.roughness = Math.max(0.55, m.roughness != null ? m.roughness : 0.7); }
            else if (id === 'clock') { m.envMapIntensity = 0.65; m.roughness = Math.max(0.5, m.roughness != null ? m.roughness : 0.6); }
            else if (id === 'alarmbtn') { m.envMapIntensity = 0.5; m.roughness = Math.max(0.42, m.roughness != null ? m.roughness : 0.5); m.color.multiplyScalar(0.86); }
            else if (id === 'fan') { m.envMapIntensity = 0.45; m.roughness = Math.max(0.55, m.roughness != null ? m.roughness : 0.6); m.color.multiplyScalar(0.82); }
            if (metalProp) {
              m.metalness = Math.min(m.metalness != null ? m.metalness : 0.5, id === 'hatch' ? 0.5 : 0.75);
              m.roughness = Math.max(0.34, m.roughness != null ? m.roughness : 0.5);
            } else if (m.metalness > 0.9) { m.metalness = 0.9; }
            if (m.transparent) {
              m.depthWrite = false;
              if (id === 'shop') { m.opacity = Math.min(m.opacity != null ? m.opacity : 0.4, 0.22); m.roughness = 0.16; m.metalness = 0; }
            }
          }
        }
        o.userData.dpId = id;
      }
    });
  }
  // opt.raw: 재중심화 없이 원본 모델 좌표를 그대로 사용 (kiosk_atm · abandoned_cabinet — blueprint 변환식 전제)
  function addHolder(id, gltf, opt = {}) {
    const model = gltf.scene || gltf.scenes[0];
    model.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(model);
    const size = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    const holder = new T.Group();
    holder.add(model);
    if (!opt.raw) { model.position.x -= center.x; model.position.z -= center.z; }
    model.position.y -= opt.floor ? box.min.y : center.y;
    if (opt.rotX) model.rotation.x = opt.rotX;
    if (opt.rotZ) model.rotation.z = opt.rotZ;
    holder.scale.setScalar(opt.scale || 1);
    if (opt.scale3) holder.scale.set(opt.scale3[0], opt.scale3[1], opt.scale3[2]);
    holder.position.set(opt.pos[0], opt.pos[1], opt.pos[2]);
    holder.rotation.y = opt.rotY || 0;
    holder.userData.dpId = id;
    holder.userData.size = opt.scale3 ? size.clone().multiply(new T.Vector3(opt.scale3[0], opt.scale3[1], opt.scale3[2])) : size.clone().multiplyScalar(opt.scale || 1);
    roomRoot.add(holder);
    holder.updateMatrixWorld(true);
    prep(model, id);
    H[id] = holder;
    return { holder, model, box, size, center };
  }

  // ── canvas helpers (모든 디스플레이 = 저해상도 도트 + NearestFilter) ─────────
  function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const canvasTexList = [];
  function trackTex(t) { canvasTexList.push(t); return t; }
  function mkTex(c) {
    // v2.4.2 (#42090): 글자 텍스처 가독성 — 선형 + 밉맵 + 비등방성 필터 (구: Nearest → 뭉개짐)
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
    let maxAn = 4;
    try { maxAn = renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4; } catch (_) {}
    t.anisotropy = Math.min(8, Math.max(1, maxAn | 0));
    return trackTex(t);
  }
  // Screen: design-space painter (designW×designH) → canvas canvasW×canvasH → plane w×h at world pos
  function makeScreen(o) {
    const c = mkCanvas(o.canvasW, o.canvasH);
    const g = c.getContext('2d');
    const tex = mkTex(c);
    const mat = new T.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
    if (o.opacity != null) { mat.transparent = true; mat.opacity = o.opacity; }
    const mesh = new T.Mesh(new T.PlaneGeometry(o.w, o.h), mat);
    mesh.position.set(o.pos[0], o.pos[1], o.pos[2]);
    mesh.rotation.y = o.rotY || 0;
    if (o.dpId) mesh.userData.dpId = o.dpId;
    (o.parent || roomRoot).add(mesh);
    const s = { c, g, tex, mesh, mat, sx: o.canvasW / o.designW, sy: o.canvasH / o.designH, designW: o.designW, designH: o.designH, paint: null, canvasW: o.canvasW, canvasH: o.canvasH };
    s.refresh = (fn) => {
      if (fn) s.paint = fn;
      g.setTransform(s.sx, 0, 0, s.sy, 0, 0);
      if (s.paint) s.paint(g, s.designW, s.designH, s);
      g.setTransform(1, 0, 0, 1, 0, 0);
      try { tex.needsUpdate = true; } catch (_) {}
      forceFrame = true;
    };
    if (o.draw) s.refresh(o.draw);
    screens.push(s);
    return s;
  }
  function rebuildScreenTextures() {
    const swapTex = (oldT, newT) => { if (oldT && oldT.dispose) { try { oldT.dispose(); } catch (_) {} } const i = canvasTexList.indexOf(oldT); if (i >= 0) canvasTexList.splice(i, 1); };
    for (const s of screens) {
      try {
        const nt = mkTex(s.c);
        const old = s.tex;
        s.tex = nt; s.mat.map = nt; s.mat.needsUpdate = true;
        swapTex(old, nt);
        s.refresh();
      } catch (_) {}
    }
    try { drawLed(ledValue, ledTone); } catch (_) {}
    if (ledMesh && ledCanvas) { const ot = ledTex; const nt = mkTex(ledCanvas); ledTex = nt; ledMesh.material.map = nt; ledMesh.material.needsUpdate = true; swapTex(ot, nt); }
    if (reelsMesh && reelsMesh.own && reelsMesh.canvas) { const ot = reelsMesh.tex; const nt = mkTex(reelsMesh.canvas); reelsMesh.tex = nt; reelsMesh.mesh.material.map = nt; reelsMesh.mesh.material.needsUpdate = true; swapTex(ot, nt); }
    forceFrame = true;
  }
  canvas.addEventListener('webglcontextlost', () => { ctxLost++; ctxLostNow = true; try { console.warn('[dp-room] CONTEXT LOST', screen, focusName, 'loaded', loaded.length); } catch (_) {} }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    ctxLostNow = false;
    try { rebuildScreenTextures(); } catch (_) {}
    setTimeout(() => { try { rebuildScreenTextures(); forceFrame = true; } catch (_) {} }, 350);
    setTimeout(() => { try { rebuildScreenTextures(); forceFrame = true; } catch (_) {} }, 1100);
    forceFrame = true;
    try { console.warn('[dp-room] CONTEXT RESTORED'); } catch (_) {}
  }, false);

  function refreshCanvasTextures() { rebuildScreenTextures(); return true; }

  // ── 상단 LED 전광판 (도트 매트릭스 64×16) ───────────────────────────────────
  function drawLed(text, tone) {
    if (!ledCtx || !ledCanvas) return;
    ledValue = String(text == null ? '+0' : text); ledTone = tone || 'gold';
    const DW = 512, DH = 128, W = ledCanvas.width, H = ledCanvas.height, g = ledCtx;
    const tmp = drawLed._tmp || (drawLed._tmp = document.createElement('canvas'));
    tmp.width = DW; tmp.height = DH;
    const tg = tmp.getContext('2d');
    tg.fillStyle = '#000'; tg.fillRect(0, 0, DW, DH);
    tg.fillStyle = '#fff'; tg.textAlign = 'center'; tg.textBaseline = 'middle';
    let fs = 108; tg.font = `900 ${fs}px Oswald, monospace`;
    while (tg.measureText(ledValue).width > DW - 16 && fs > 36) { fs -= 6; tg.font = `900 ${fs}px Oswald, monospace`; }
    tg.fillText(ledValue, DW / 2, DH / 2 + 6);
    let px;
    try { px = tg.getImageData(0, 0, DW, DH).data; } catch (_) { return; }
    const cols = 64, rows = 16, cw = DW / cols, ch = DH / rows;
    const pal = { gold: ['#ffb21e', '#fff0a8'], red: ['#ff2233', '#ffb0a0'], green: ['#39e27a', '#d0ffe0'], white: ['#f2ead2', '#ffffff'] };
    const pair = pal[ledTone] || pal.gold;
    g.setTransform(W / DW, 0, 0, H / DH, 0, 0);
    g.fillStyle = '#060505'; g.fillRect(0, 0, DW, DH);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = Math.round(c * cw), y0 = Math.round(r * ch);
        let sum = 0, n = 0;
        for (let yy = y0; yy < Math.min(DH, y0 + ch); yy += 2) for (let xx = x0; xx < Math.min(DW, x0 + cw); xx += 2) { sum += px[(yy * DW + xx) * 4] / 255; n++; }
        const v = n ? sum / n : 0;
        const cx = (c + 0.5) * cw, cy = (r + 0.5) * ch, rad = Math.min(cw, ch) * 0.37;
        g.beginPath(); g.arc(cx, cy, rad, 0, 6.3);
        g.fillStyle = v > 0.34 ? (v > 0.62 ? pair[1] : pair[0]) : 'rgba(48,36,18,.34)';
        g.fill();
      }
    }
    const vg = g.createRadialGradient(DW / 2, DH / 2, DH * 0.35, DW / 2, DH / 2, DW * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = vg; g.fillRect(0, 0, DW, DH);
    g.fillStyle = 'rgba(0,0,0,.14)'; for (let yy = 0; yy < DH; yy += 4) g.fillRect(0, yy, DW, 1.4);
    g.setTransform(1, 0, 0, 1, 0, 0);
    try { ledTex.needsUpdate = true; } catch (_) {}
    forceFrame = true;
  }
  function setLed(text, tone) { if (String(text) === ledValue && (tone || 'gold') === ledTone) return; drawLed(text, tone); }

  // ── 레트로 마감 (스캔라인 + 번인 비네트 + 미세 노이즈) ─────────────────────
  function retroFinish(g, W, H, scan = 4, alpha = 0.10) {
    g.fillStyle = `rgba(0,0,0,${alpha})`;
    for (let yy = 0; yy < H; yy += scan) g.fillRect(0, yy, W, Math.max(1, scan * 0.42));
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.75, 'rgba(0,0,0,.10)'); vg.addColorStop(1, 'rgba(10,6,2,.46)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    let s0 = (W * 31 + H * 17) % 9973;
    const rnd = () => { s0 = (s0 * 9301 + 49297) % 233280; return s0 / 233280; };
    for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,240,210' : '0,0,0'},${0.03 + rnd() * 0.06})`; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2.4, 1 + rnd() * 2.4); }
  }

  // ── poster painters (v2.5.0 — 밝은 종이 + 진한 검정 잉크로 대비 대폭 상향 · 원거리 overview 가독성) ──
  const PS = {
    sheet: '#e8dec2', sheetHi: '#f6efd9', ink: '#16130d', inkDim: '#3b3427', inkFaint: '#7f7660',
    amber: '#a8480a', amberHi: '#8a3704', red: '#a32217', redHi: '#7e150d', dark: '#12110c', rule: 'rgba(20,17,11,.82)', rule2: 'rgba(20,17,11,.42)',
  };
  function posterSheet(g, W, H, seed) {
    let s = seed >>> 0; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    g.fillStyle = PS.sheet; g.fillRect(0, 0, W, H);
    // 큰 얼룩 (살짝 어둡게 / 밝게 바랜)
    for (let i = 0; i < 80; i++) {
      const x = rnd() * W, y = rnd() * H, r = 20 + rnd() * 130;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      const dark = rnd() < 0.55;
      rg.addColorStop(0, dark ? `rgba(80,66,40,${0.04 + rnd() * 0.08})` : `rgba(255,250,236,${0.05 + rnd() * 0.10})`);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // 4px 도트 디더 — 픽셀 질감 (잉크 대비는 건드리지 않게 매우 연하게)
    for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) {
      const v = rnd();
      if (v < 0.06) { g.fillStyle = 'rgba(40,34,20,0.05)'; g.fillRect(x, y, 4, 4); }
      else if (v > 0.95) { g.fillStyle = 'rgba(255,250,238,0.06)'; g.fillRect(x, y, 4, 4); }
    }
    // 스크래치 · 세로 접힘
    for (let i = 0; i < 20; i++) {
      g.strokeStyle = `rgba(40,32,18,${0.06 + rnd() * 0.10})`; g.lineWidth = 1 + rnd() * 2;
      const x = rnd() * W, y = rnd() * H, len = 30 + rnd() * 160, a = rnd() * 6.28;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    g.fillStyle = 'rgba(255,252,240,.18)'; g.fillRect(Math.round(W * 0.5) - 2, 0, 3, H);
    g.fillStyle = 'rgba(30,24,14,.08)'; g.fillRect(Math.round(W * 0.5) + 1, 0, 2, H);
    // 가장자리 마모 (안쪽으로 스며든 어두운 테두리)
    const E = 22;
    let eg = g.createLinearGradient(0, 0, E, 0); eg.addColorStop(0, 'rgba(20,17,11,.9)'); eg.addColorStop(1, 'rgba(20,17,11,0)'); g.fillStyle = eg; g.fillRect(0, 0, E, H);
    eg = g.createLinearGradient(W, 0, W - E, 0); eg.addColorStop(0, 'rgba(20,17,11,.9)'); eg.addColorStop(1, 'rgba(20,17,11,0)'); g.fillStyle = eg; g.fillRect(W - E, 0, E, H);
    eg = g.createLinearGradient(0, 0, 0, E); eg.addColorStop(0, 'rgba(20,17,11,.9)'); eg.addColorStop(1, 'rgba(20,17,11,0)'); g.fillStyle = eg; g.fillRect(0, 0, W, E);
    eg = g.createLinearGradient(0, H, 0, H - E); eg.addColorStop(0, 'rgba(20,17,11,.9)'); eg.addColorStop(1, 'rgba(20,17,11,0)'); g.fillStyle = eg; g.fillRect(0, H - E, W, E);
    // 모서리 찢김 — 픽셀 스텝으로 갉힌 자국
    const tear = (cx, cy, sx, sy) => {
      for (let i = 0; i < 7; i++) {
        const w = (26 - i * 3) + (rnd() * 12 | 0), h = 6 + (rnd() * 6 | 0);
        g.fillStyle = i % 2 ? 'rgba(30,24,14,.5)' : 'rgba(200,190,165,.5)';
        g.fillRect(cx + sx * (i * 5), cy + sy * (i * 3) - h / 2, w, h);
      }
    };
    tear(2, 5, 1, 1); tear(W - 2, 5, -1, 1); tear(2, H - 5, 1, -1); tear(W - 2, H - 5, -1, -1);
    // 모서리 테이프 (바랜 마스킹 테이프)
    const tape = (x, y, rot) => {
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = 'rgba(178,160,110,.62)'; g.fillRect(-54, -15, 108, 30);
      g.fillStyle = 'rgba(122,104,64,.34)'; g.fillRect(-54, -15, 108, 4); g.fillRect(-54, 11, 108, 4);
      g.fillStyle = 'rgba(60,50,30,.22)'; for (let i = -50; i < 52; i += 9) g.fillRect(i, -15, 2, 30);
      g.restore();
    };
    tape(44, 28, -0.72); tape(W - 44, 28, 0.72); tape(44, H - 28, 0.72); tape(W - 44, H - 28, -0.72);
    // 핀 못 자국
    for (const [px, py] of [[W / 2, 14], [16, H / 2], [W - 16, H / 2]]) {
      g.fillStyle = 'rgba(15,12,7,.86)'; g.beginPath(); g.arc(px, py, 5, 0, 6.3); g.fill();
      g.fillStyle = 'rgba(220,214,196,.55)'; g.beginPath(); g.arc(px - 1.5, py - 1.5, 2, 0, 6.3); g.fill();
    }
    g.fillStyle = 'rgba(30,24,14,.045)'; for (let yy = 0; yy < H; yy += 5) g.fillRect(0, yy, W, 1.4);
  }
  function posterTitle(g, W, H, en, kr, right) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const spaced = en.split('').join(' ');
    g.font = '700 96px "Galmuri11", sans-serif';
    g.fillStyle = PS.ink; g.fillText(spaced, W / 2, 86);
    g.fillStyle = PS.amberHi; g.font = '700 36px "Galmuri11", sans-serif';
    g.fillText(kr, W / 2, 152);
    if (right) { g.textAlign = 'right'; g.fillStyle = PS.ink; g.font = '700 28px "Galmuri11", sans-serif'; g.fillText(right, W - 30, 32); }
    g.fillStyle = PS.rule; g.fillRect(26, 180, W - 52, 6);
    g.fillStyle = PS.rule2; g.fillRect(26, 190, W - 52, 2);
  }
  function drawCoinDot(g, x, y, r, col) {
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
    g.fillStyle = '#f4ecd4'; g.beginPath(); g.arc(x, y, r * 0.42, 0, 6.3); g.fill();
  }
  function posterMultiplierBand(g, W, H, label, kr, value) {
    const bandH = 168; const y0 = H - bandH;
    g.fillStyle = PS.rule; g.fillRect(26, y0, W - 52, 4);
    g.fillStyle = PS.rule2; g.fillRect(26, y0 + 8, W - 52, 2);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = PS.ink; g.font = '700 40px "Galmuri11", sans-serif';
    g.fillText(label, 30, y0 + 50);
    g.fillStyle = PS.inkDim; g.font = '700 25px "Galmuri11", sans-serif';
    g.fillText(kr || '', 32, y0 + 98);
    g.textAlign = 'right'; g.fillStyle = PS.amberHi; g.font = '700 90px "Galmuri11", sans-serif';
    g.fillText(value, W - 30, y0 + 68);
    let tw = 0; try { tw = g.measureText(value).width; } catch (_) {}
    drawCoinDot(g, W - 30 - tw - 34, y0 + 70, 20, PS.amber);
  }
  // 5×3 도트 그리드 — 켜진 셀은 앰버 사각 + 밝은 중심, 꺼진 셀은 어두운 점
  function drawDotGrid(g, x, y, cw, ch, gap, cells, colOn, colHi, colOff) {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
      const i = r * 5 + c, on = cells.includes(i);
      const px = x + c * (cw + gap), py = y + r * (ch + gap);
      if (on) {
        g.fillStyle = colOn; g.fillRect(px, py, cw, ch);
        g.fillStyle = colHi; g.fillRect(px + cw * 0.28, py + ch * 0.28, cw * 0.44, ch * 0.44);
      } else {
        g.fillStyle = colOff; g.fillRect(px + cw * 0.28, py + ch * 0.28, cw * 0.44, ch * 0.44);
      }
    }
  }
  // 심볼 아이콘 (릴 스프라이트와 같은 화가) — 캐시 후 drawImage
  const symIconCache = new Map();
  function symIcon(id, size) {
    const k = id + '@' + size; let c = symIconCache.get(k);
    if (!c) { try { c = symbolIcon(id, size); } catch (_) { c = null; } if (c) symIconCache.set(k, c); }
    return c;
  }
  // 왼쪽 포스터 — SYMBOLS: 심볼 확률 · 가치 · 666 저주 · SYMBOL MULTIPLIER ×N
  function paintSymbolPoster(g, W, H, data) {
    posterSheet(g, W, H, 4711);
    posterTitle(g, W, H, 'SYMBOLS', '심볼 확률 · 가치', `DEADLINE #${data.deadline || 1}`);
    const rows = data.symbols || [];
    const top = 232, curseH = 104, bandH = 168;
    const gridH = H - top - curseH - bandH;
    const rowH = Math.floor(gridH / Math.max(1, rows.length || 7));
    // 열 머리
    g.textBaseline = 'middle'; g.fillStyle = PS.ink; g.font = '700 32px "Galmuri11", sans-serif';
    g.textAlign = 'left'; g.fillText('심볼', 36, 214);
    g.textAlign = 'center'; g.fillText('확률', 540, 214);
    g.textAlign = 'right'; g.fillText('가치', W - 30, 214);
    for (let i = 0; i < rows.length; i++) {
      const s = rows[i], ry = top + i * rowH;
      if (i % 2 === 0) { g.fillStyle = 'rgba(30,24,14,.09)'; g.fillRect(24, ry, W - 48, rowH); }
      // 아이콘 (작은 릴 타일)
      const ic = symIcon(s.id, 128);
      const isz = Math.min(96, rowH - 8), ix = 34, iy = ry + (rowH - isz) / 2;
      g.fillStyle = 'rgba(14,12,8,.94)'; g.fillRect(ix - 4, iy - 4, isz + 8, isz + 8);
      g.strokeStyle = PS.ink; g.lineWidth = 4; g.strokeRect(ix - 4, iy - 4, isz + 8, isz + 8);
      if (ic) g.drawImage(ic, ix, iy, isz, isz);
      else { g.fillStyle = s.color || '#555'; g.fillRect(ix + isz * 0.2, iy + isz * 0.2, isz * 0.6, isz * 0.6); }
      // 이름 — 라틴 우선 + 한글
      g.textAlign = 'left';
      g.fillStyle = PS.ink; g.font = `700 ${Math.min(56, Math.round(rowH * 0.50))}px "Galmuri11", sans-serif`;
      g.fillText(String(s.en || s.id).toUpperCase(), 150, ry + rowH * 0.36);
      g.fillStyle = PS.inkDim; g.font = `700 ${Math.max(22, Math.round(rowH * 0.28))}px "Galmuri11", sans-serif`;
      g.fillText(s.name, 152, ry + rowH * 0.77);
      // 확률 %
      g.textAlign = 'center'; g.fillStyle = PS.ink; g.font = `700 ${Math.min(58, Math.round(rowH * 0.56))}px "Galmuri11", sans-serif`;
      g.fillText(`${(Number(s.prob) || 0).toFixed(1)}%`, 540, ry + rowH * 0.52);
      // 가치 ×N (동전 도트)
      g.fillStyle = PS.amberHi; g.font = `700 ${Math.min(58, Math.round(rowH * 0.56))}px "Galmuri11", sans-serif`;
      g.textAlign = 'right'; const vt = `×${s.unit}`; g.fillText(vt, W - 30, ry + rowH * 0.52);
      let tw = 0; try { tw = g.measureText(vt).width; } catch (_) {}
      drawCoinDot(g, W - 30 - tw - 28, ry + rowH * 0.52, 16, PS.amber);
      // 행 구분선
      g.fillStyle = PS.rule; g.fillRect(24, ry + rowH - 2, W - 48, 3);
      g.fillStyle = PS.rule2; g.fillRect(24, ry + rowH + 1, W - 48, 2);
    }
    // 666 저주 바
    const cy = top + rows.length * rowH + 8;
    g.fillStyle = 'rgba(140,26,16,.86)'; g.fillRect(24, cy, W - 48, 84);
    g.fillStyle = '#fff0de'; g.font = '700 38px "Galmuri11", sans-serif'; g.textAlign = 'left';
    g.fillText('붉은 6 — 666 저주', 40, cy + 28);
    g.fillStyle = '#ffe4d6'; g.font = '700 25px "Galmuri11", sans-serif';
    g.fillText('D3부터 · 트리플 6 → 66 → 6 순서로 판정', 42, cy + 62);
    g.textAlign = 'right'; g.fillStyle = '#fff6e6'; g.font = '700 62px "Galmuri11", sans-serif';
    g.fillText(`${(Number(data.cursePct) || 0).toFixed(1)}%`, W - 40, cy + 42);
    posterMultiplierBand(g, W, H, 'SYMBOL MULTIPLIER', '심볼 배수 — 유물·각인·카드로 상승', `×${(Number(data.symMult) || 1).toFixed(0)}`);
  }
  // 오른쪽 포스터 — PATTERNS: 9행 도트 그리드 · 배율 · S형 2연 · PATTERN MULTIPLIER ×N
  const PATTERN_CELLS = {
    line3: [0, 1, 2], line4: [0, 1, 2, 3], full5: [5, 6, 7, 8, 9],
    vee: [2, 6, 8, 10, 14], peak: [0, 4, 6, 8, 12],
    mtn: [2, 6, 8, 10, 11, 12, 13, 14], valley: [0, 1, 2, 3, 4, 6, 8, 12],
    eye: [1, 2, 3, 5, 6, 8, 9, 11, 12, 13], jackpot: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    s2: [0, 1], hs: [0, 1], vs: [0, 5], ds: [0, 6],
  };
  function paintPatternPoster(g, W, H, data) {
    posterSheet(g, W, H, 9963);
    posterTitle(g, W, H, 'PATTERNS', '당첨 패턴 · 배율', '5 × 3 REELS');
    const rows = (data.patterns || []).filter((p) => p.id !== 's2');
    const s2 = data.patterns && data.patterns.find((p) => p.id === 's2');
    const opened = data.s2 || [];
    const top = 216, s2H = 100, bandH = 168;
    const gridH = H - top - s2H - bandH;
    const rowH = Math.floor(gridH / Math.max(1, rows.length || 9));
    for (let i = 0; i < rows.length; i++) {
      const p = rows[i], ry = top + i * rowH;
      const isJ = p.id === 'jackpot';
      if (isJ) { g.fillStyle = 'rgba(170,40,24,.22)'; g.fillRect(24, ry, W - 48, rowH); }
      else if (i % 2 === 0) { g.fillStyle = 'rgba(30,24,14,.09)'; g.fillRect(24, ry, W - 48, rowH); }
      // 5×3 도트 그리드
      const cw = 19, ch = 13, gap = 5, gx = 34, gy = ry + (rowH - (ch * 3 + gap * 2)) / 2;
      drawDotGrid(g, gx, gy, cw, ch, gap, PATTERN_CELLS[p.id] || [0],
        p.locked ? 'rgba(110,104,88,.8)' : (isJ ? PS.redHi : PS.amber),
        p.locked ? 'rgba(170,164,144,.6)' : (isJ ? '#e8b8a8' : '#e0a868'),
        p.locked ? 'rgba(30,26,18,.35)' : 'rgba(20,17,11,.42)');
      // 이름 (라틴 코드 + 한글)
      g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillStyle = p.locked ? PS.inkFaint : (isJ ? PS.redHi : PS.ink);
      g.font = `700 ${Math.min(48, Math.round(rowH * 0.56))}px "Galmuri11", sans-serif`;
      g.fillText(p.name, 196, ry + rowH * 0.34);
      g.fillStyle = p.locked ? PS.inkFaint : PS.inkDim; g.font = `700 ${Math.max(22, Math.round(rowH * 0.30))}px "Galmuri11", sans-serif`;
      g.fillText(p.locked ? '성역 전용' : p.kr, 198, ry + rowH * 0.77);
      // 배율 ×N.N + 동전 도트
      g.textAlign = 'right';
      g.fillStyle = p.locked ? PS.inkFaint : (isJ ? PS.redHi : PS.amberHi);
      g.font = `700 ${Math.min(54, Math.round(rowH * 0.62))}px "Galmuri11", sans-serif`;
      const mt = `×${Number(p.mult).toFixed(1)}`; g.fillText(mt, W - 30, ry + rowH * 0.52);
      let tw = 0; try { tw = g.measureText(mt).width; } catch (_) {}
      drawCoinDot(g, W - 30 - tw - 28, ry + rowH * 0.52, 16, p.locked ? '#a39a80' : (isJ ? PS.redHi : PS.amber));
      // 행 구분선
      g.fillStyle = PS.rule; g.fillRect(24, ry + rowH - 2, W - 48, 3);
      g.fillStyle = PS.rule2; g.fillRect(24, ry + rowH + 1, W - 48, 2);
    }
    // S형 2연 3종 (HOR-S · VER-S · DIAG-S) — 성역 천사의 손으로 1종씩 개방
    const sy = top + rows.length * rowH + 9;
    g.fillStyle = PS.rule; g.fillRect(24, sy, W - 48, 3);
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = PS.ink; g.font = '700 30px "Galmuri11", sans-serif';
    g.fillText('S형 2연 · 성역 전용', 34, sy + 28);
    g.fillStyle = PS.inkDim; g.font = '700 28px "Galmuri11", sans-serif';
    g.fillText(`×${Number((s2 && s2.mult) || 0.5).toFixed(1)}`, 356, sy + 28);
    const chips = [['hs', 'HOR-S', [0, 1]], ['vs', 'VER-S', [0, 5]], ['ds', 'DIAG-S', [0, 6]]];
    for (let k = 0; k < 3; k++) {
      const [id, nm, cells] = chips[k];
      const on = opened.includes(id);
      const cx = 444 + k * 116, cy = sy + 8;
      g.fillStyle = on ? 'rgba(20,17,11,.32)' : 'rgba(20,17,11,.12)';
      g.fillRect(cx, cy, 108, 60);
      g.strokeStyle = on ? PS.amber : 'rgba(20,17,11,.55)'; g.lineWidth = 3; g.strokeRect(cx, cy, 108, 60);
      drawDotGrid(g, cx + 8, cy + 8, 7, 5, 1.8, cells, on ? PS.amber : 'rgba(110,104,88,.8)', on ? '#e0a868' : 'rgba(170,164,144,.6)', on ? 'rgba(20,17,11,.42)' : 'rgba(20,17,11,.25)');
      g.textAlign = 'right'; g.fillStyle = on ? PS.amberHi : PS.inkDim; g.font = '700 21px "Galmuri11", sans-serif';
      g.fillText(on ? `✓ ${nm}` : nm, cx + 103, cy + 46);
    }
    posterMultiplierBand(g, W, H, 'PATTERN MULTIPLIER', '패턴 배수 — 행 배율 × 이 배수 = 최종 패턴 배율', `×${(Number(data.patMult) || 1).toFixed(1)}`);
  }
  function updatePosters(data) {
    if (!posterLC || !data) return false;
    const sig = JSON.stringify(data);
    if (sig === posterSig) return false;
    posterSig = sig; posterData = data;
    try {
      const PS_S = 1024 / 800;
      posterLC.setTransform(PS_S, 0, 0, PS_S, 0, 0); paintSymbolPoster(posterLC, 800, 1180, data); posterLC.setTransform(1, 0, 0, 1, 0, 0);
      posterRC.setTransform(PS_S, 0, 0, PS_S, 0, 0); paintPatternPoster(posterRC, 800, 1180, data); posterRC.setTransform(1, 0, 0, 1, 0, 0);
      posterL.userData.tex.needsUpdate = true;
      posterR.userData.tex.needsUpdate = true;
      forceFrame = true;
      return true;
    } catch (e) { try { console.warn('[dp-room poster]', e && e.message); } catch (_) {} return false; }
  }
  function posterDataURL(side) {
    try {
      const c = side === 'R' ? (posterR && posterR.userData.canvas) : (posterL && posterL.userData.canvas);
      return c ? c.toDataURL('image/png') : '';
    } catch (_) { return ''; }
  }
  // v2.6.0 기호·색 통일 — 코인 노랑 Φ(#ffd15c) · 티켓 초록 ♣(#59e07a). 3D 캔버스·DOM 공통 규격.
  const COIN_YELLOW = '#ffd15c', TICKET_GREEN = '#59e07a';
  function drawClover(g, cx, cy, s, col) {
    g.fillStyle = col || TICKET_GREEN;
    for (const [ox, oy] of [[0, -5], [-5, 1], [5, 1], [0, 3]]) { g.beginPath(); g.arc(cx + ox * s, cy + oy * s, 4.6 * s, 0, Math.PI * 2); g.fill(); }
    g.fillRect(cx - 1.2 * s, cy + 4 * s, 2.4 * s, 8 * s);
    g.fillRect(cx - 4.5 * s, cy + 11 * s, 9 * s, 2.2 * s);
  }
  // v2.5.2 (P2-2): Key Box 전광판 동적 상태 — 모든 데드라인에서 다음 열쇠까지의 조건·진행도를 표시
  //   v2.6.0: 0.70×0.60 전광판 · 타이포 대형화(제목 54px · 조건 줄 42px) — 844×390 에서도 또렷
  function paintKeyBox(g, W, H, d) {
    g.fillStyle = '#0d0c0a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#d7a81c';
    for (let i = -H; i < W + H; i += 36) { g.beginPath(); g.moveTo(i, H); g.lineTo(i + 18, H); g.lineTo(i + 18 + H, 0); g.lineTo(i + H, 0); g.closePath(); g.fill(); }
    g.fillStyle = '#0d0c0a'; g.fillRect(8, 8, W - 16, H - 16);
    g.strokeStyle = '#3a332a'; g.lineWidth = 3; g.strokeRect(8, 8, W - 16, H - 16);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const mode = (d && d.mode) || 'locked';
    const fit = (txt, fontFn, maxW, start) => { let fs = start; g.font = fontFn(fs); while (g.measureText(txt).width > maxW && fs > 14) { fs -= 1; g.font = fontFn(fs); } return fs; };
    if (mode === 'taken') {
      g.fillStyle = '#c9b072'; g.font = '900 44px "Galmuri11", sans-serif'; g.fillText('빈 박스', W / 2, H / 2);
    } else {
      const keyColor = mode === 'holy' ? '#fff3c4' : mode === 'skeleton' ? '#ff4a3a' : (mode === 'progress' ? '#ffb43a' : '#8a6a22');
      const title = mode === 'progress' ? `> ${d.label} Φ`
        : mode === 'holy' ? '성스러운 열쇠'
        : mode === 'skeleton' ? '해골 열쇠'
        : '???';
      g.fillStyle = mode === 'holy' ? '#ffe9a3' : mode === 'skeleton' ? '#ff6a5a' : mode === 'progress' ? '#ffd15c' : '#c9a860';
      if (mode === 'progress') {
        fit(title, (fs) => `900 ${fs}px Oswald, monospace`, W - 22, 56);
        g.fillText(title, W / 2, 38, W - 20);
      } else if (mode === 'locked' || mode === 'corpses') {
        g.font = '900 72px Oswald, monospace'; g.fillText('???', W / 2, 40);
      } else {
        fit(title, (fs) => `900 ${fs}px "Galmuri11", sans-serif`, W - 24, 42);
        g.fillText(title, W / 2, 38, W - 20);
      }
      // 열쇠 실루엣 (머리 링 + 날 + 톱니)
      g.save(); g.translate(W / 2, 86); g.scale(0.74, 0.74); g.strokeStyle = keyColor; g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.arc(-24, 0, 13, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(-11, 0); g.lineTo(38, 0); g.stroke();
      g.beginPath(); g.moveTo(24, 0); g.lineTo(24, 12); g.moveTo(35, 0); g.lineTo(35, 10); g.stroke();
      g.restore();
      // 하단 조건/진행 줄 — v2.6.0: 42px Galmuri11 (이전 34px → 확대)
      const sub = (d && d.sub) || '';
      if (sub) {
        g.fillStyle = mode === 'locked' || mode === 'corpses' ? '#e6cf92' : '#fff0c4';
        fit(sub, (fs) => `900 ${fs}px "Galmuri11", sans-serif`, W - 14, 42);
        g.fillText(sub, W / 2, 141, W - 10);
      }
      // 진행 막대 (다음 열쇠 데드라인까지)
      if (typeof d.progress === 'number' && (mode === 'progress' || mode === 'corpses')) {
        const bx = 20, bw = W - 40, by = 170, bh = 15;
        g.fillStyle = '#2a2419'; g.fillRect(bx, by, bw, bh);
        g.fillStyle = '#ffb43a'; g.fillRect(bx, by, Math.max(4, Math.round(bw * Math.max(0, Math.min(1, d.progress)))), bh);
        g.strokeStyle = '#5a4a28'; g.lineWidth = 2; g.strokeRect(bx, by, bw, bh);
      }
    }
    g.fillStyle = '#a8946c'; g.font = '900 18px "Galmuri11", sans-serif'; g.fillText('열쇠 박스', W / 2, H - 20);
  }

  // ── ATM CRT (512² 정사각) · 기한 전광판 · 보너스 박스 · 티켓 박스 ──────────────
  function paintAtmCrt(g, W, H, d) {
    g.fillStyle = '#080605'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#3a2410'; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8);
    if (!d) {
      g.fillStyle = '#ff8a1e'; g.font = '900 54px Oswald, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('SOUL KIOSK', W / 2, H / 2 - 16);
      g.fillStyle = '#a8620f'; g.font = '900 34px "Galmuri11", sans-serif'; g.fillText('채무 정산 단말기', W / 2, H / 2 + 44);
      retroFinish(g, W, H, 4, 0.16);
      return;
    }
    const O = '#ff9a22', O2 = '#ffd27a', R = '#ff3b30';
    g.textBaseline = 'middle';
    const skull = (x, y) => { g.fillStyle = R; g.beginPath(); g.arc(x, y - 3, 12, 0, 6.3); g.fill(); g.fillRect(x - 6, y + 6, 12, 7); g.fillStyle = '#0a0806'; g.beginPath(); g.arc(x - 5, y - 3, 3, 0, 6.3); g.fill(); g.beginPath(); g.arc(x + 5, y - 3, 3, 0, 6.3); g.fill(); g.fillRect(x - 1, y + 3, 2, 4); };
    // 헤더: 기한 #N · N라운드 남음
    // v2.5.1: 폰트 확대(46/40px)로 '이자'가 '여자'로 읽히던 픽셀 뭉개짐 방지
    g.textAlign = 'left'; g.fillStyle = O; g.font = '900 46px "Galmuri11", sans-serif';
    g.fillText(`기한 #${d.deadline}`, 26, 50);
    g.textAlign = 'right'; g.fillStyle = O2; g.font = '900 40px "Galmuri11", sans-serif';
    g.fillText(`${d.roundsLeft}라운드 남음`, W - 26, 50);
    g.fillStyle = 'rgba(255,150,30,.45)'; g.fillRect(20, 84, W - 40, 4);
    // 3행: 채무 / 입금 금액 / 이자 — v2.6.0: 금액 뒤 노랑 Φ 통일 (HUD·상점·Key Box 와 동일 기호)
    const rows = [['채무', d.debt, O2, 'Φ'], ['입금 금액', d.atm, O2, 'Φ'], ['이자', `${d.rate}% (${d.est}Φ)`, O2, '']];
    let y = 142;
    for (const [k, v, col, unit] of rows) {
      g.textAlign = 'left'; g.fillStyle = O; g.font = '900 41px "Galmuri11", sans-serif'; g.fillText(k, 26, y);
      if (unit) { g.textAlign = 'right'; g.fillStyle = COIN_YELLOW; g.font = '900 42px "Galmuri11", sans-serif'; g.fillText(unit, W - 26, y + 2); }
      g.textAlign = 'right'; g.fillStyle = col; g.font = '900 48px Oswald, monospace'; g.fillText(String(v), unit ? W - 68 : W - 26, y);
      g.fillStyle = 'rgba(255,150,30,.16)'; g.fillRect(26, y + 31, W - 52, 2);
      y += 94;
    }
    // 하단 정보 스트립
    const by = H - 96;
    g.fillStyle = 'rgba(255,150,30,.12)'; g.fillRect(20, by, W - 40, 68);
    g.textAlign = 'center'; g.fillStyle = O2; g.font = '900 26px "Galmuri11", sans-serif';
    g.fillText('INSERT COIN', W / 2, by + 22);
    g.fillStyle = O; g.font = '900 25px "Galmuri11", sans-serif';
    g.fillText(`이자 ${d.rate}% 매 라운드 지급`, W / 2, by + 50, W - 120);   // v2.5.1: '예치금은 매 라운드 복리' 오표기 정정
    skull(46, by + 34); skull(W - 46, by + 34);
    retroFinish(g, W, H, 4, 0.12);
  }
  function paintAtmSign(g, W, H, deadline) {
    g.fillStyle = '#070605'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#241b10'; g.lineWidth = 5; g.strokeRect(3, 3, W - 6, H - 6);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ff8f1a'; g.font = '900 64px "Galmuri11", Oswald, sans-serif';
    g.fillText(`기한 #${deadline}`, W / 2, H / 2 + 4);
    retroFinish(g, W, H, 4, 0.16);
  }
  function paintBonusBox(g, W, H, d) {
    g.fillStyle = '#1a1712'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#3a3428'; g.lineWidth = 5; g.strokeRect(3, 3, W - 6, H - 6);
    g.fillStyle = '#8a8264'; g.fillRect(8, 8, W - 16, 54);
    g.fillStyle = '#1b1811'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 34px "Galmuri11", sans-serif'; g.fillText('기한 보너스', W / 2, 36);
    g.fillStyle = '#0a0806'; g.fillRect(16, 74, W - 32, H - 100);
    g.strokeStyle = '#5a523a'; g.lineWidth = 4; g.strokeRect(16, 74, W - 32, H - 100);
    // v2.6.0 기호·색 통일 — 코인 = 노랑 Φ, 티켓 = 초록 ♣ (상점 가격표·HUD 와 동일 모양)
    const fitNum = (v, maxW) => { let fs = 52; g.font = `900 ${fs}px Oswald, monospace`; while (g.measureText(String(v)).width > maxW && fs > 22) { fs -= 2; g.font = `900 ${fs}px Oswald, monospace`; } };
    fitNum(d.coin, W - 128);
    g.textAlign = 'right'; g.fillStyle = '#ffe066'; g.fillText(String(d.coin), W - 78, 136);
    g.fillStyle = COIN_YELLOW; g.font = '900 36px "Galmuri11", sans-serif'; g.textAlign = 'left'; g.fillText('Φ', W - 72, 138);
    fitNum(d.ticket, W - 128);
    g.textAlign = 'right'; g.fillStyle = '#9ef0b4'; g.fillText(String(d.ticket), W - 78, 212);
    drawClover(g, W - 52, 204, 1.9);
    retroFinish(g, W, H, 4, 0.15);
  }
  function paintTicketBox(g, W, H, held) {
    g.fillStyle = '#1a1712'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#3a3428'; g.lineWidth = 5; g.strokeRect(3, 3, W - 6, H - 6);
    g.fillStyle = '#b3a882'; g.fillRect(20, 24, W - 40, 56);
    g.fillStyle = '#16130d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 42px "Galmuri11", sans-serif';
    g.fillText('티켓', W / 2, 53);
    g.fillStyle = '#070605'; g.fillRect(28, 108, W - 56, 30);
    g.strokeStyle = '#7a7259'; g.lineWidth = 4; g.strokeRect(28, 108, W - 56, 30);
    g.fillStyle = '#0a0806'; g.fillRect(30, 168, W - 60, 62);
    g.strokeStyle = '#4a4434'; g.lineWidth = 3; g.strokeRect(30, 168, W - 60, 62);
    g.fillStyle = '#9ef0b4'; g.font = '900 46px Oswald, monospace'; g.textAlign = 'right'; g.fillText(`×${held}`, W - 72, 200);
    drawClover(g, W - 52, 193, 1.9);
    retroFinish(g, W, H, 4, 0.15);
  }
  let atmSig = '';
  function updateAtm(d) {
    if (!docScreen || !d) return false;
    const sig = JSON.stringify(d);
    if (sig === atmSig) return false;
    atmSig = sig;
    try {
      docScreen.refresh((o, W, H) => paintAtmCrt(o, W, H, d));
      atmSign.refresh((o, W, H) => paintAtmSign(o, W, H, d.deadline));
      bonusBox.refresh((o, W, H) => paintBonusBox(o, W, H, { coin: d.bonusCoin, ticket: d.bonusTicket }));
      ticketBox.refresh((o, W, H) => paintTicketBox(o, W, H, d.tickets));
      forceFrame = true;
      return true;
    } catch (e) { try { console.warn('[dp-room atm]', e && e.message); } catch (_) {} return false; }
  }

  // ── 유물 상점 간판 · 티켓 LED · 가격표 · 리롤 라벨 ───────────────────────────
  function paintShopSign(g, W, H) {
    // v2.5.0: cell_2b.jpg 의 밝은 나무판 + 진한 잉크 'LUCKY CHARMS' 간판
    g.fillStyle = '#cdb78c'; g.fillRect(0, 0, W, H);
    let s = 77; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${70 + rnd() * 30 | 0},${52 + rnd() * 20 | 0},26,${0.10 + rnd() * 0.16})`; g.fillRect(0, rnd() * H, W, 1 + rnd() * 3); }
    g.strokeStyle = '#241a10'; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8);
    g.strokeStyle = 'rgba(36,26,16,.45)'; g.lineWidth = 2; g.strokeRect(13, 13, W - 26, H - 26);
    g.fillStyle = '#1c140c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 52px Oswald, sans-serif';
    g.fillText('LUCKY CHARMS', W / 2, 40);
    g.fillStyle = '#3a2c1c'; g.font = '900 20px "Galmuri11", sans-serif';
    g.fillText('유물 상점 · RELIC SHOP', W / 2, 80);
    retroFinish(g, W, H, 4, 0.06);
  }
  function litBits(g) {
    // 도트 감성: 작은 점 격자
    g.fillStyle = 'rgba(0,0,0,.16)';
    for (let yy = 2; yy < g.canvas.height; yy += 4) g.fillRect(0, yy, g.canvas.width, 1);
  }
  function paintShopLed(g, W, H, d) {
    g.fillStyle = '#060505'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#1c150c'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
    g.textBaseline = 'middle';
    g.textAlign = 'left'; g.fillStyle = '#ffb21e'; g.font = '900 42px "Galmuri11", sans-serif';
    g.fillText('티켓', 18, 36);
    const tkw = g.measureText('티켓').width;           // v2.6.0: 글자 폭 실측 후 초록 ♣ 배치 (겹침 0)
    drawClover(g, 18 + tkw + 35, 27, 2.2);            // 클로버 반폭 21 + 여백 14 (겹침 0 · 화면에서도 떨어져 보이게)
    g.fillStyle = '#9ef0b4'; g.font = '900 56px Oswald, monospace';
    g.fillText(`×${d.tickets}`, 18 + tkw + 62, 36);
    g.textAlign = 'right'; g.fillStyle = '#ffb21e'; g.font = '900 36px "Galmuri11", sans-serif';
    g.fillText(d.freeRestocks > 0 ? '무료 리롤' : `리롤 ${fmt(d.rerollCost)}Φ`, W - 22, 36);
    retroFinish(g, W, H, 4, 0.16);
  }
  function paintPriceTag(g, W, H, d) {
    g.fillStyle = '#050403'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#2a2118'; g.lineWidth = 3; g.strokeRect(2, 2, W - 4, H - 4);
    g.textBaseline = 'middle';
    if (!d || d.sold) {
      g.fillStyle = '#4a463c'; g.textAlign = 'center'; g.font = '900 20px "Galmuri11", sans-serif';
      g.fillText('판매 완료', W / 2, H / 2 + 1);
    } else if (d.price === 0) {
      g.fillStyle = d.afford ? '#ffe066' : '#6e685c'; g.textAlign = 'center'; g.font = '900 24px "Galmuri11", sans-serif';
      g.fillText('무료', W / 2, H / 2 + 1);
    } else {
      // v2.5.1 (시각 결함 3): 가격 이중 렌더 제거 — 정확한 가격 숫자 1개 + 클로버 아이콘 1개만
      const afford = !!d.afford;
      const col = afford ? '#ffe066' : '#6e685c';
      const cloverCol = afford ? '#59e07a' : '#44584a';
      const txt = String(d.price);
      g.font = '900 28px Oswald, "Galmuri11", sans-serif';
      const tw = g.measureText(txt).width;
      const cw = 20, gap = 6, total = tw + gap + cw;
      const x0 = Math.round((W - total) / 2);
      g.textAlign = 'left'; g.fillStyle = col; g.fillText(txt, x0, H / 2 + 1);
      // 클로버 아이콘 (네잎 도형)
      const cx = x0 + tw + gap + cw / 2, cy = H / 2;
      drawClover(g, cx, cy, 1, cloverCol);              // v2.6.0: 공용 클로버 페인터 공유 (같은 모양·초록)
    }
    // 스캔라인
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let yy = 0; yy < H; yy += 4) g.fillRect(0, yy, W, 1.4);
  }
  function paintRerollLabel(g, W, H, d) {
    g.fillStyle = '#070605'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#1c150c'; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = d.free > 0 ? '#8dffb5' : '#ffb21e';
    g.font = '900 22px "Galmuri11", sans-serif';
    g.fillStyle = d.free > 0 ? '#8dffb5' : COIN_YELLOW;
    g.fillText(d.free > 0 ? '무료 리롤' : `리롤 ${fmt(d.rerollCost)}Φ`, W / 2, H / 2 + 1);
    retroFinish(g, W, H, 4, 0.14);
  }

  // ── 시계 · 유물 LED ─────────────────────────────────────────────────────────
  function paintClock(g, W, H, d) {
    // v3.0.0: 실사 벽시계(old_rusty_townhall_clock.glb) 중앙 위에 얹는 투명 '바늘 레이어'
    //   — 원판·톱니·프레임은 모델 텍스처가 담당, 캔버스는 12시 눈금 + 실시간 시/분침(라운드/스핀 비율)만 그린다
    const cx = W / 2, cy = H / 2, R = W * 0.48;
    g.clearRect(0, 0, W, H);
    // 살짝 어두운 유리판 (모델 고정 바늘을 눌러 실시간 바늘이 또렷하게)
    const vg = g.createRadialGradient(cx, cy, R * 0.05, cx, cy, R * 0.96);
    vg.addColorStop(0, 'rgba(8,7,6,.58)'); vg.addColorStop(0.62, 'rgba(8,7,6,.40)'); vg.addColorStop(0.92, 'rgba(8,7,6,.10)'); vg.addColorStop(1, 'rgba(8,7,6,0)');
    g.fillStyle = vg; g.beginPath(); g.arc(cx, cy, R * 0.96, 0, 6.3); g.fill();
    // 12시 눈금
    g.lineCap = 'butt';
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const major = i % 3 === 0;
      const r0 = R * (major ? 0.78 : 0.84), r1 = R * 0.93;
      const x0 = cx + Math.sin(a) * r0, y0 = cy - Math.cos(a) * r0, x1 = cx + Math.sin(a) * r1, y1 = cy - Math.cos(a) * r1;
      g.strokeStyle = 'rgba(8,6,4,.92)'; g.lineWidth = major ? 11 : 6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = 'rgba(255,226,150,.85)'; g.lineWidth = major ? 4 : 2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    // 실시간 시침(라운드 비율) · 분침(스핀 비율)
    const aH = (d.round || 0) * Math.PI * 2, aM = (d.spin || 0) * Math.PI * 2;
    const hand = (ang, len, wd, col) => {
      const ex = cx + Math.sin(ang) * len, ey = cy - Math.cos(ang) * len;
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(6,5,4,.9)'; g.lineWidth = wd + 7; g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey); g.stroke();
      g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey); g.stroke();
    };
    hand(aH, R * 0.46, 13, '#f5e6c2');
    hand(aM, R * 0.72, 7, '#fff4d8');
    g.fillStyle = '#7a1218'; g.beginPath(); g.arc(cx, cy, 14, 0, 6.3); g.fill();
    g.strokeStyle = '#f5d98a'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 14, 0, 6.3); g.stroke();
  }
  function paintCharmLed(g, W, H, d) {
    g.fillStyle = '#060505'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#1c150c'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffb21e'; g.font = '900 44px "Galmuri11", sans-serif';
    g.fillText(`유물 ${d.count}/${d.slots}`, W / 2, H / 2 + 2);
    retroFinish(g, W, H, 4, 0.16);
  }
  function updateClock(spinFrac, roundFrac) {
    if (!clockFace) return;
    const sig = `${spinFrac.toFixed(3)}_${roundFrac.toFixed(3)}`;
    if (sig === clockSig) return;
    clockSig = sig;
    clockFace.refresh((o, W, H) => paintClock(o, W, H, { spin: spinFrac, round: roundFrac }));
    forceFrame = true;
  }
  function setCharmLed(count, slots) {
    if (!charmLed) return;
    const sig = `${count}_${slots}`;
    if (sig === charmSig) return;
    charmSig = sig;
    charmLed.refresh((o, W, H) => paintCharmLed(o, W, H, { count, slots }));
    forceFrame = true;
  }
  // ── v2.4.2: 0/7 스핀 카운터 (CloverPit cell_1b 의 검은 도트매트릭스 박스) ──────────
  function paintSpinLed(g, W, H, d) {
    // v2.5.0 (#42410): 0/7 카운터 — 큰 캔버스(768×288) · 30×12 도트 · 밝은 앰버 LED · 어두운 배경 대비 최대
    const DW = 256, DH = 96;
    g.setTransform(W / DW, 0, 0, H / DH, 0, 0);
    g.fillStyle = '#080502'; g.fillRect(0, 0, DW, DH);
    const tmp = paintSpinLed._t || (paintSpinLed._t = document.createElement('canvas'));
    tmp.width = DW * 2; tmp.height = DH * 2;
    const tg = tmp.getContext('2d');
    tg.setTransform(2, 0, 0, 2, 0, 0);
    tg.fillStyle = '#000'; tg.fillRect(0, 0, DW, DH);
    tg.fillStyle = '#fff'; tg.textAlign = 'center'; tg.textBaseline = 'middle';
    tg.font = '900 86px Oswald, "Arial Black", sans-serif';
    const txt = `${d.used | 0} / ${d.total | 0}`;
    try { tg.fillText(txt, DW / 2, DH / 2 + 4, DW - 14); } catch (_) { tg.fillText(txt, DW / 2, DH / 2 + 4); }
    let px = null; try { px = tg.getImageData(0, 0, DW * 2, DH * 2).data; } catch (_) {}
    const cols = 30, rows = 12, cw = DW / cols, ch = DH / rows;
    if (px) {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x0 = Math.round(c * cw * 2), y0 = Math.round(r * ch * 2);
        let sum = 0, n = 0;
        for (let yy = y0; yy < y0 + ch * 2; yy += 2) for (let xx = x0; xx < x0 + cw * 2; xx += 2) { sum += px[(yy * DW * 2 + xx) * 4] / 255; n++; }
        const v = n ? sum / n : 0;
        const cx = (c + 0.5) * cw, cy = (r + 0.5) * ch, rad = Math.min(cw, ch) * 0.40;
        g.beginPath(); g.arc(cx, cy, rad, 0, 6.3);
        g.fillStyle = v > 0.30 ? (v > 0.60 ? '#ffe9a8' : '#ffb21e') : 'rgba(88,52,14,.42)';
        g.fill();
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = '#2a1d0c'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
    g.fillStyle = 'rgba(0,0,0,.14)'; for (let yy = 4; yy < H; yy += 6) g.fillRect(0, yy, W, 1.4);
  }
  function updateSpinLed(used, total) {
    if (!spinLed) return;
    const u = Math.max(0, used | 0), t = Math.max(1, total | 0);
    const sig = `${u}_${t}`;
    if (sig === spinSig) return;
    spinSig = sig;
    spinLed.refresh((o, W, H) => paintSpinLed(o, W, H, { used: u, total: t }));
    forceFrame = true;
  }

  // ── 유물 상점 4칸 진열장 갱신 ────────────────────────────────────────────────
  function charmModelOf(id) {
    if (CHARM_MODEL[id]) return CHARM_MODEL[id];
    let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return CHARM_MODELS[h % CHARM_MODELS.length];
  }
  function disposeGroup(grp) {
    if (!grp) return;
    grp.traverse((o) => {
      if (o.isMesh) {
        if (o.geometry && o.userData.ownGeo) { try { o.geometry.dispose(); } catch (_) {} }
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          if (m && o.userData.ownMat) {
            if (o.userData.ownTex && m.map) { try { m.map.dispose(); } catch (_) {} }   // v2.4.1: 아이콘 CanvasTexture 누수 제거
            try { m.dispose(); } catch (_) {}
          }
        }
      }
    });
    try { grp.parent && grp.parent.remove(grp); } catch (_) {}
  }
  function buildCharmGroup(index, offer) {
    const cell = LAYOUT.shop.cells[index];
    const mid = charmModelOf(offer.id);
    const src = gltfs[mid];
    if (!src) return null;
    // v2.5.1 (시각 결함 3): 해골 모델(bone_ring·glass_eyeball)은 흰 삼각 3D 파편이 칸 밖으로 돌출 → 3D 모델 생략, 도트 스프라이트만 깔끔하게
    if (mid === 'skull' || mid === 'goldbar') {   // v2.5.1: 해골(skull)·금괴(goldbar) 모델은 흰 파편이 칸 밖으로 돌출 → 3D 생략, 도트 스프라이트만
      const wrap0 = new T.Group();
      const K0 = LAYOUT.shop.K || 1;
      try {
        const ic0 = charmIconCanvas(offer.id);
        const ict0 = new T.CanvasTexture(ic0); ict0.colorSpace = T.SRGBColorSpace; ict0.magFilter = T.NearestFilter; ict0.minFilter = T.NearestFilter; ict0.generateMipmaps = false;
        const ip0 = new T.Mesh(new T.PlaneGeometry(0.18 * K0, 0.18 * K0), new T.MeshBasicMaterial({ map: ict0, toneMapped: false, fog: false, transparent: true }));
        ip0.userData.ownGeo = true; ip0.userData.ownMat = true; ip0.userData.ownTex = ict0;
        ip0.rotation.y = Math.PI / 2; ip0.renderOrder = 5;
        wrap0.add(ip0);
      } catch (_) {}
      wrap0.position.set(cell[0], cell[1], cell[2]); wrap0.rotation.y = Math.PI / 2;
      wrap0.userData.dpId = 'charm' + index; wrap0.userData.charmIndex = index; wrap0.userData.inner = null; wrap0.userData.mats = []; wrap0.userData.phase = index * 1.4;
      roomRoot.add(wrap0); interactive.push(wrap0);
      return wrap0;
    }
    let model;
    try { model = (src.scene || src.scenes[0]).clone(true); } catch (_) { model = null; }
    if (!model) return null;
    // v2.5.1 (시각 결함 3): skull_salazar 의 흰 삼각 파편 메시(defaultMat_material) 제거 — 진열 칸 안에 도트 아이콘만 깔끔하게
    try {
      const junk = [];
      model.traverse((o) => { if (o.isMesh) { const mm = Array.isArray(o.material) ? o.material[0] : o.material; if (mm && /defaultMat/i.test(mm.name || '')) junk.push(o); } });
      for (const j of junk) { if (j.parent) j.parent.remove(j); }
    } catch (_) {}
    model.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(model);
    const size = box.getSize(new T.Vector3());
    const ctr = box.getCenter(new T.Vector3());
    const md = Math.max(size.x, size.y, size.z) || 1;
    const K = LAYOUT.shop.K || 1;                // v2.4.2: 진열장 0.48 스케일 배율
    const sc = 0.115 * K / md;                   // v2.5.1 (시각 결함 3): 0.17 → 0.115 — 회전(대각 최대 ×1.73)해도 칸 개구부 밖으로 돌출하지 않게
    model.position.sub(ctr);
    // 재질 복제(호버 발광이 방 소품에 번지지 않게) + v2.4.2: 같은 원본 재질끼리 지오메트리 병합 → 드로우콜 절감
    const mats = [];
    const mkMat = (m0) => {
      const m = m0.clone();
      if (m.isMeshStandardMaterial) {
        m.envMapIntensity = 1.05;
        if (!m.emissive) m.emissive = new T.Color(0x000000);
        // 진열장 유리 안에서도 실물이 읽히게 은은한 자체 발광 베이스
        if (m.color) { m.emissive.copy(m.color).multiplyScalar(0.16); m.emissiveIntensity = 1; }
        mats.push({ m, emi: m.emissive.clone(), inten: m.emissiveIntensity != null ? m.emissiveIntensity : 1 });
      }
      return m;
    };
    model.updateMatrixWorld(true);
    const rootInv = new T.Matrix4().copy(model.matrixWorld).invert();
    const buckets = new Map();
    model.traverse((o) => {
      if (o.userData && o.userData.dpId) delete o.userData.dpId;   // 원본 홀더 id 가 클론에 남지 않게
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m0) return;
      const k = m0.uuid;
      if (!buckets.has(k)) buckets.set(k, { m0, items: [] });
      buckets.get(k).items.push(o);
    });
    for (const { m0, items } of buckets.values()) {
      if (items.length === 1) { const o = items[0]; o.material = mkMat(m0); o.userData.ownMat = true; continue; }
      let geos = [];
      try {
        for (const o of items) {
          let g = o.geometry.clone();
          if (!g.attributes.position || !g.attributes.normal) throw new Error('attrs');
          g.applyMatrix4(new T.Matrix4().multiplyMatrices(rootInv, o.matrixWorld));
          for (const at of Object.keys(g.attributes)) if (at !== 'position' && at !== 'normal' && at !== 'uv') g.deleteAttribute(at);
          geos.push(g);
        }
        const anyNonIndexed = geos.some((g) => !g.index);
        const fixed = geos.map((g) => (anyNonIndexed && g.index ? g.toNonIndexed() : g));
        const merged = mergeGeometries(fixed, false);
        for (const g of new Set([...geos, ...fixed])) { try { g.dispose(); } catch (_) {} }
        if (!merged) throw new Error('merge');
        const mm = new T.Mesh(merged, mkMat(m0));
        mm.frustumCulled = false; mm.userData.ownGeo = true; mm.userData.ownMat = true;
        model.add(mm);
        for (const o of items) { if (o.parent) o.parent.remove(o); }
      } catch (_) {
        for (const g of geos) { try { g.dispose(); } catch (_) {} }
        for (const o of items) { o.material = mkMat(m0); o.userData.ownMat = true; }
      }
    }
    const inner = new T.Group(); inner.add(model); inner.scale.setScalar(sc);
    const wrap = new T.Group(); wrap.add(inner);
    // v2.3(#41033): 120종 전용 레트로 도트 아이콘 빌보드 (칸 왼쪽 위 모서리 · 한눈에 식별)
    try {
      const ic = charmIconCanvas(offer.id);
      const ict = new T.CanvasTexture(ic); ict.colorSpace = T.SRGBColorSpace; ict.magFilter = T.NearestFilter; ict.minFilter = T.NearestFilter; ict.generateMipmaps = false;
      const iconPlane = new T.Mesh(new T.PlaneGeometry(0.14 * K, 0.14 * K), new T.MeshBasicMaterial({ map: ict, toneMapped: false, fog: false, transparent: true }));
      iconPlane.userData.ownGeo = true; iconPlane.userData.ownMat = true; iconPlane.userData.ownTex = ict;   // v2.4.1: disposeGroup 누수 수정
      iconPlane.position.set(0.080 * K, -0.020 * K, 0); iconPlane.rotation.y = Math.PI / 2;   // v2.4.1 서벽: wrap-relative (wrap = cell[0]+0.065K)
      iconPlane.renderOrder = 5;
      wrap.add(iconPlane);
    } catch (_) {}
    // v2.5.0: 남벽 진열함 — 모델·아이콘이 방(−z)을 향하도록 wrap 을 +90° 회전 (icon local +x → world −z)
    wrap.position.set(cell[0], cell[1], cell[2]);
    wrap.rotation.y = Math.PI / 2;
    wrap.userData.dpId = 'charm' + index;
    wrap.userData.charmIndex = index;
    wrap.userData.inner = inner;
    wrap.userData.mats = mats;
    wrap.userData.phase = index * 1.4;
    roomRoot.add(wrap);
    interactive.push(wrap);
    return wrap;
  }
  function setCell(index, offer) {
    const prev = cellGroups[index];
    const prevId = cellOffers[index] ? cellOffers[index].id : null;
    const prevSold = cellOffers[index] ? !!cellOffers[index].sold : true;
    const nextId = offer ? offer.id : null;
    const nextSold = offer ? !!offer.sold : true;
    cellOffers[index] = offer ? { ...offer } : null;
    // 가격표 갱신
    const tag = priceTags[index];
    if (tag) {
      const afford = offer ? (shopData.tickets >= offer.price) : false;
      tag.refresh((o, W, H) => paintPriceTag(o, W, H, { sold: nextSold, price: offer ? offer.price : 0, afford }));
    }
    const qm = cellQ[index];
    if (qm) qm.visible = nextSold;
    const px = cellProxy[index];
    if (px) px.userData.dpId = (offer && !nextSold) ? ('charm' + index) : 'shop';
    const changed = prevId !== nextId || prevSold !== nextSold;
    if (!changed && prev) return;
    if (prev) {
      touchInteractiveRemove(prev);
      if (nextSold && prevId && !prevSold) {
        // 구매 성공: 위로 떠올라 사라짐 (0.4s)
        cellFly.push({ grp: prev, t0: performance.now(), dur: 400, baseY: prev.position.y, mats: prev.userData.mats || [] });
      } else if (prevId !== nextId) {
        disposeGroup(prev);
      } else if (nextSold) {
        disposeGroup(prev);
      }
      cellGroups[index] = null;
    }
    if (offer && !nextSold) {
      const grp = buildCharmGroup(index, offer);
      if (grp) cellGroups[index] = grp;
    }
  }
  function touchInteractiveRemove(grp) {
    const i = interactive.indexOf(grp);
    if (i >= 0) interactive.splice(i, 1);
  }
  function updateShop(d) {
    if (!shopHolder || !d) return false;
    shopData = { offers: d.offers || [], tickets: Number(d.tickets) || 0, rerollCost: d.rerollCost || 0, freeRestocks: d.freeRestocks || 0 };
    const sig = JSON.stringify(shopData);
    if (sig === shopSig) return false;
    shopSig = sig;
    try {
      for (let i = 0; i < 4; i++) setCell(i, shopData.offers[i] || null);
      if (shopLed) shopLed.refresh((o, W, H) => paintShopLed(o, W, H, { tickets: shopData.tickets, rerollCost: shopData.rerollCost, freeRestocks: shopData.freeRestocks }));
      if (rerollLabel) rerollLabel.refresh((o, W, H) => paintRerollLabel(o, W, H, { rerollCost: shopData.rerollCost, free: shopData.freeRestocks }));
      forceFrame = true;
      return true;
    } catch (e) { try { console.warn('[dp-room shop]', e && e.message); } catch (_) {} return false; }
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  buildScene — 건축 평면도 §2~§3 그대로
  // ════════════════════════════════════════════════════════════════════════════
  function buildSceneCore() {
    // ── 1. 방 껍데기 (the_room.glb · 올리브 틴트 #6d7a5c · roughness 0.95 · lampWithOutlet 숨김) ──
    if (gltfs.room) {
      const r = addHolder('room', gltfs.room, { scale3: SHELL_SCALE3, pos: [0, 0, 0], floor: true });
      // 실측 보정: 셸 Box3 중심이 벽 중심과 미세하게 어긋나 있어(±2cm) 벽면을 정확히 ±halfW/±halfD 로 정렬
      r.holder.position.x -= 0.002; r.holder.position.z -= 0.019; r.holder.updateMatrixWorld(true);
      roomHolder = r.holder;
      const tint = new T.Color('#56654b');
      r.model.traverse((o) => {
        if (/theDoor/i.test(o.name || '') || /chair/i.test(o.name || '') || /lampWithOutlet/i.test(o.name || '')) o.visible = false;
        if (o.isMesh) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (let mi = 0; mi < mats.length; mi++) {
            const m = mats[mi];
            if (!m || !m.isMeshStandardMaterial) continue;
            // v2.3.2: 방 껍데기는 roughness 0.95 순수 디퓨즈(envMapIntensity 0.10) → MeshLambert 로 전환(동일 룩·프래그먼트 비용 대폭 절감)
            const lm = new T.MeshLambertMaterial({
              color: (m.color ? m.color.clone() : new T.Color(0xffffff)).multiply(tint),
              map: m.map || null, emissive: m.emissive ? m.emissive.clone() : new T.Color(0), emissiveMap: m.emissiveMap || null,
              emissiveIntensity: m.emissiveIntensity != null ? m.emissiveIntensity : 1,
              normalMap: m.normalMap || null, normalScale: m.normalScale ? m.normalScale.clone() : undefined,
              aoMap: m.aoMap || null, alphaMap: m.alphaMap || null, lightMap: m.lightMap || null,
              transparent: !!m.transparent, opacity: m.opacity != null ? m.opacity : 1, side: m.side, fog: true,
            });
            lm.name = m.name; lm.depthWrite = m.depthWrite; lm.depthTest = m.depthTest;
            if (Array.isArray(o.material)) o.material[mi] = lm; else o.material = lm;
            try { m.dispose(); } catch (_) {}
          }
        }
      });
    }

    // ── 2a. 정면(북) 실사 탁자·철제 선반 (v3.0.0 — garage_table_old_2.glb · rusted_metal_shelf.glb) + 코인 호퍼 + 0/7 스핀 카운터 ──
    {
      const tb = LAYOUT.table;
      const rk = LAYOUT.rack;
      const steelMat = new T.MeshStandardMaterial({ color: 0x2a2823, roughness: 0.55, metalness: 0.75, envMapIntensity: 0.9 });
      const tw = tb.x1 - tb.x0, td = tb.z1 - tb.z0, tcx = (tb.x0 + tb.x1) / 2, tcz = (tb.z0 + tb.z1) / 2;
      // ── 실사 작업대 (원본 로컬: z ±1.0 장변 · x ±0.3468 폭 · y −0.5804 바닥..+0.5804 상판) ──
      //   rotY +π/2 → 로컬 z = 월드 x(폭 2.30m) · 로컬 x = 월드 z(깊이 0.80m) · 상판 topY 0.77 · 하단 선반 상판 ≈ 0.320
      if (gltfs.table) {
        const sX = td / 0.6936, sY = tb.topY / 1.1608, sZ = tw / 2.0;
        const t = addHolder('table', gltfs.table, { scale3: [sX, sY, sZ], pos: [tcx, 0, tcz], rotY: Math.PI / 2, floor: true });
        tableHolder = t.holder; tableHolder.name = 'dp_table_glb';
        try { mergeModelByMaterial(t.model); } catch (_) {}
        tableShelfTopY = (0.5804 - 0.098) * sY;   // 하단 선반 상판 높이 ≈ 0.320 (원본 y −0.098 → 바닥 −0.5804 기준 0.4824 × sY)
      } else tableShelfTopY = 0.32;
      // ── 실사 철제 선반 (원본 로컬: x ±0.2806 깊이 · y −1..1 · z ±0.7482 폭 · 상판 y 0.99/0.49/−0.01/−0.51) ──
      //   rotY −π/2 → 로컬 +x(앞면) = 월드 +z(플레이어) · 로컬 z = 월드 x(폭 0.75m) · 상판 top 1.516
      if (gltfs.shelf) {
        const sX = (rk.z1 - rk.z0) / 0.5612, sY2 = (rk.top - tb.topY) / 2.0, sZ = (rk.x1 - rk.x0) / 1.4964;
        const sh = addHolder('shelf', gltfs.shelf, { scale3: [sX, sY2, sZ], pos: [(rk.x0 + rk.x1) / 2, tb.topY, (rk.z0 + rk.z1) / 2], rotY: -Math.PI / 2, floor: true });
        shelfHolder = sh.holder; shelfHolder.name = 'dp_shelf_glb';
        try { mergeModelByMaterial(sh.model); } catch (_) {}
        // 실제 단 상판 높이 — 모델 상판 y 레벨을 그대로 환산 (유물 소품이 뜨거나 파고들지 않게)
        rackTopY = [0.99, 0.49, -0.01, -0.51].map((l) => tb.topY + (l + 1) * sY2).sort((a, b) => a - b);
        rackTop2Y = rackTopY[3];
      } else { rackTopY = [0.954, 1.141, 1.329]; rackTop2Y = 1.516; }
      // ── 테이블 밑: 코인 호퍼(투입구) — 새 하단 선반(0.320) 위 접지 · 상판 밑면(0.745) 밀착 ──
      const addBox = (list, w, h, d, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), null); m.position.set(x, y, z); list.push(m); return m; };
      const hp = LAYOUT.hopper;
      const hW = 0.36, hH = 0.40, hD = 0.34;
      const hTop = 0.745, hY = hTop - hH / 2;
      const steelParts = [];
      addBox(steelParts, hW, hH, hD, hp[0], hY, hp[2]);
      addBox(steelParts, hW + 0.04, 0.035, hD + 0.04, hp[0], hY - hH / 2 + 0.0175, hp[2]);        // 하단 받침 립 (선반 위 접지)
      addBox(steelParts, hW + 0.04, 0.03, hD + 0.04, hp[0], hTop - 0.015, hp[2]);                 // 상단 밀착 프레임
      mergeStatic(steelParts, steelMat, roomRoot);
      const hopperFace = new T.Mesh(new T.PlaneGeometry(hW - 0.06, hH - 0.10), new T.MeshStandardMaterial({ color: 0x3a100c, roughness: 0.8, metalness: 0.3 }));
      hopperFace.position.set(hp[0], hY, hp[2] + hD / 2 + 0.004); roomRoot.add(hopperFace);
      const chuteSlot = new T.Mesh(new T.PlaneGeometry(0.16, 0.03), new T.MeshBasicMaterial({ color: 0x060505, toneMapped: false }));
      chuteSlot.position.set(hp[0], hY + 0.02, hp[2] + hD / 2 + 0.006); roomRoot.add(chuteSlot);
      // ── 테이블 오른쪽 밑 작은 수납함 — 새 하단 선반 위 접지 (모델 자체 서랍·선반과 겹침 0: z −1.25..−0.95) ──
      {
        const sbx = 0.44, sbz = -1.10, sbw = 0.52, sbd = 0.30;
        const sbh = hTop - tableShelfTopY, sby = tableShelfTopY + sbh / 2;
        const cabMat = new T.MeshStandardMaterial({ color: 0x3b3831, roughness: 0.6, metalness: 0.55, envMapIntensity: 0.7 });
        const cabParts = [];
        addBox(cabParts, sbw, sbh, sbd, sbx, sby, sbz);
        addBox(cabParts, 0.03, 0.035, 0.03, sbx + 0.14, sby - 0.02, sbz + sbd / 2 + 0.03);
        mergeStatic(cabParts, cabMat, roomRoot);
        cabinetBox = { x: sbx, y: sby, z: sbz, w: sbw, h: sbh, d: sbd };
        const hz = mkCanvas(128, 128); const hg = hz.getContext('2d');
        hg.fillStyle = '#b9941f'; hg.fillRect(0, 0, 128, 128);
        hg.fillStyle = '#17130b'; for (let i = -128; i < 256; i += 32) { hg.beginPath(); hg.moveTo(i, 128); hg.lineTo(i + 14, 128); hg.lineTo(i + 14 + 128, 0); hg.lineTo(i + 128, 0); hg.closePath(); hg.fill(); }
        hg.fillStyle = '#0f0c07'; hg.fillRect(16, 16, 96, 96);
        hg.fillStyle = '#e6c34a'; hg.beginPath(); hg.moveTo(64, 30); hg.lineTo(98, 90); hg.lineTo(30, 90); hg.closePath(); hg.fill();
        hg.fillStyle = '#0f0c07'; hg.fillRect(60, 46, 8, 26); hg.fillRect(60, 78, 8, 8);
        const hzTex = new T.CanvasTexture(hz); hzTex.colorSpace = T.SRGBColorSpace;
        const hzPlane = new T.Mesh(new T.PlaneGeometry(0.17, 0.17), new T.MeshBasicMaterial({ map: hzTex, toneMapped: false, fog: false }));
        hzPlane.position.set(sbx, sby + 0.02, sbz + sbd / 2 + 0.008); roomRoot.add(hzPlane);
      }
      // 0/7 스핀 카운터 — 새 선반 상판(1.516) 위 벽면 · 도트매트릭스
      const sl = LAYOUT.spinLed;
      const box = new T.Mesh(new T.BoxGeometry(sl.size[0] + 0.05, sl.size[1] + 0.045, 0.05), new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.5, metalness: 0.5 }));
      box.position.set(sl.pos[0], sl.pos[1], sl.pos[2] - 0.028); roomRoot.add(box);
      spinLed = makeScreen({ designW: 256, designH: 96, canvasW: 768, canvasH: 288, w: sl.size[0], h: sl.size[1], pos: sl.pos, rotY: 0, draw: (g, W, H) => paintSpinLed(g, W, H, { used: 0, total: 7 }) });
      spinLed.mesh.userData.dpId = 'spinled';
      interactive.push(spinLed.mesh);
    }

    // ── 2. 정면(북) : clover_pit_arcade 슬롯 ──────────────────────────────────
    if (gltfs.arcade) {
      const s = addHolder('arcade', gltfs.arcade, { scale: SLOT_SCALE, pos: SLOT_POS, floor: true });
      slotHolder = s.holder;
      buildArcadeLever(s);
      const crt = ARC.CRT;
      const sw = crt.w - 0.008, sh = sw * 0.6, bh = (crt.h - sh) / 2;
      const grp = new T.Group();
      grp.position.set(crt.cx, crt.cy + 1, crt.z + 0.006);
      s.holder.add(grp);
      const mDark = new T.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.4, metalness: 0.85, envMapIntensity: 1.3 });
      const backMat = new T.MeshStandardMaterial({ color: 0x050506, roughness: 0.92, metalness: 0.2 });
      const back = new T.Mesh(new T.PlaneGeometry(crt.w + 0.004, crt.h + 0.004), backMat); back.position.set(0, 0, -0.003); grp.add(back);
      const bt = new T.Mesh(new T.PlaneGeometry(crt.w + 0.01, bh), mDark); bt.position.set(0, (sh + bh) / 2, 0.002); grp.add(bt);
      const bb = new T.Mesh(new T.PlaneGeometry(crt.w + 0.01, bh), mDark); bb.position.set(0, -(sh + bh) / 2, 0.002); grp.add(bb);
      const bl = new T.Mesh(new T.PlaneGeometry(0.006, sh), mDark); bl.position.set(-(sw + 0.006) / 2, 0, 0.002); grp.add(bl);
      const br = new T.Mesh(new T.PlaneGeometry(0.006, sh), mDark); br.position.set((sw + 0.006) / 2, 0, 0.002); grp.add(br);
      const rimMat = new T.MeshBasicMaterial({ color: 0x3a2408, toneMapped: false });
      const rimT = new T.Mesh(new T.PlaneGeometry(sw, 0.008), rimMat); rimT.position.set(0, sh / 2 + 0.004, 0.0035); grp.add(rimT);
      const rimB = new T.Mesh(new T.PlaneGeometry(sw, 0.008), rimMat); rimB.position.set(0, -sh / 2 - 0.004, 0.0035); grp.add(rimB);
      mergeStatic([bt, bb, bl, br], mDark, grp);          // v2.4.2: 베젤 4 → 1 드로우콜
      mergeStatic([rimT, rimB], rimMat, grp);              // v2.4.2: 림 2 → 1

      const reelCanvas = mkCanvas(750, 450);
      reelsCtx = reelCanvas.getContext('2d');
      reelsCtx.fillStyle = '#0b0907'; reelsCtx.fillRect(0, 0, 750, 450);
      reelsCtx.fillStyle = 'rgba(255,190,90,.25)'; reelsCtx.font = 'bold 900 120px monospace'; reelsCtx.textAlign = 'center';
      reelsCtx.fillText('7 7 7', 375, 300);
      const reelsTex = mkTex(reelCanvas);
      const screenMat = new T.MeshBasicMaterial({ map: reelsTex, toneMapped: false, fog: false });
      const screen = new T.Mesh(new T.PlaneGeometry(sw, sh), screenMat);
      screen.position.set(0, 0, 0.001); screen.userData.dpId = 'slot';
      grp.add(screen);
      slotScreenGrp = grp; slotScreenMesh = screen; slotBezel = [bt, bb, bl, br];
      // v2.3(#41075): 베젤 네온 글로우 (megaAmt 에 비례해 점멸)
      {
        const gc = mkCanvas(256, 160); const gg = gc.getContext('2d');
        gg.fillStyle = '#000'; gg.fillRect(0, 0, 256, 160);
        gg.shadowColor = '#ffe14d'; gg.shadowBlur = 26;
        gg.strokeStyle = '#ffe94d'; gg.lineWidth = 12; gg.strokeRect(18, 14, 220, 132);
        gg.shadowBlur = 12; gg.strokeStyle = '#fff6b0'; gg.lineWidth = 4; gg.strokeRect(18, 14, 220, 132);
        const gt = new T.CanvasTexture(gc); gt.colorSpace = T.SRGBColorSpace;
        megaMat = new T.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0, toneMapped: false, fog: false, depthWrite: false, blending: T.AdditiveBlending });
        megaPlane = new T.Mesh(new T.PlaneGeometry(sw * 1.42, sh * 1.46), megaMat);
        megaPlane.position.set(0, 0, 0.02); megaPlane.visible = false; grp.add(megaPlane);
      }
      reelsMesh = { mesh: screen, canvas: reelCanvas, ctx: reelsCtx, tex: reelsTex, own: true };

      // 상단 LED 전광판 (도트 매트릭스)
      const ledC = mkCanvas(384, 96);
      ledCanvas = ledC; ledCtx = ledC.getContext('2d');
      ledTex = mkTex(ledC);
      const ledMat = new T.MeshBasicMaterial({ map: ledTex, toneMapped: false, fog: false });
      const led = new T.Mesh(new T.PlaneGeometry(ARC.LED.w - 0.01, ARC.LED.h - 0.008), ledMat);
      led.position.set(ARC.LED.cx, ARC.LED.cy + 1, ARC.LED.z + 0.006);
      s.holder.add(led); ledMesh = led;
      drawLed('+0', 'gold');

      // ── 유일한 붉은 물리 버튼 (아케이드 돔 1개 — 받침대 그룹 삭제) ── 월드 (0.388, 0.66, −0.82)
      const domeMat = new T.MeshStandardMaterial({ color: 0xc4141c, roughness: 0.3, metalness: 0.2, emissive: 0xff1a1a, emissiveIntensity: 0.35 });
      const dome = new T.Mesh(new T.SphereGeometry(0.1125, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
      dome.scale.set(1, 0.62, 1);
      dome.position.set(ARC.BTN.x, ARC.BTN.y, ARC.BTN.z);
      dome.userData.dpId = 'slotbtn'; dome.frustumCulled = false;
      s.holder.add(dome);
      redButtonDome = dome; redButtonBaseY = dome.position.y;
      interactive.push(s.holder);
      interactive.push(dome);
      // v2.6.0 (#2): 우엽 대각선에서 옐드 레버 잔상 절단부로 보이던 내부 구멍 — 캐바닛 우엽 면을 판자로 막는다 (2mm 밖 · 기존 옆면과 z-fight 없음 · 클릭은 slot)
      {
        const sideSkin = new T.Mesh(new T.BoxGeometry(0.014, 1.096, 0.850), new T.MeshStandardMaterial({ color: 0x6e5f40, roughness: 0.74, metalness: 0.28, envMapIntensity: 0.4 }));
        sideSkin.position.set(-0.1285 - 0.007, 1.320, -1.218);
        sideSkin.userData.dpId = 'slot'; sideSkin.frustumCulled = false;
        roomRoot.add(sideSkin); interactive.push(sideSkin);
      }
    }

    // ── 3. 좌측(서) : kiosk_atm ────────────────────────────────────────────────
    if (gltfs.kiosk) {
      const a = addHolder('atm', gltfs.kiosk, { scale: LAYOUT.kiosk.scale, pos: LAYOUT.kiosk.pos, rotY: Math.PI / 2, floor: true, raw: true });
      atmHolder = a.holder;
      interactive.push(atmHolder);
      // 대형 CRT 창 0.574 × 0.574 @ (−1.826, 1.384, −0.389) · rotY +π/2 · 512² 캔버스
      const crt = makeScreen({ designW: 512, designH: 512, canvasW: 1024, canvasH: 1024, w: LAYOUT.kiosk.crtSize[0], h: LAYOUT.kiosk.crtSize[1], pos: LAYOUT.kiosk.crt, rotY: -Math.PI / 2, draw: (g, W, H) => paintAtmCrt(g, W, H, null) });   // v2.5.1: 768→1024 선명도 상향
      docScreen = { c: crt.c, g: crt.g, mesh: crt.mesh, refresh: (fn) => crt.refresh(fn), get tex() { return crt.tex; } };
      crtMesh = crt.mesh;
      // 기한 전광판 · 기한 보너스 박스 · 티켓 박스 (서벽 남측 분리 배치)
      atmSign = makeScreen({ designW: 512, designH: 128, canvasW: 768, canvasH: 192, w: LAYOUT.kiosk.signSize[0], h: LAYOUT.kiosk.signSize[1], pos: LAYOUT.kiosk.deadlineSign, rotY: -Math.PI / 2, draw: (g, W, H) => paintAtmSign(g, W, H, 1) });
      bonusBox = makeScreen({ designW: 256, designH: 300, canvasW: 384, canvasH: 450, w: LAYOUT.kiosk.bonusSize[0], h: LAYOUT.kiosk.bonusSize[1], pos: LAYOUT.kiosk.bonusBox, rotY: -Math.PI / 2, draw: (g, W, H) => paintBonusBox(g, W, H, { coin: 0, ticket: 0 }), dpId: 'bonus' });
      ticketBox = makeScreen({ designW: 256, designH: 256, canvasW: 384, canvasH: 384, w: LAYOUT.kiosk.ticketSize[0], h: LAYOUT.kiosk.ticketSize[1], pos: LAYOUT.kiosk.ticketBox, rotY: -Math.PI / 2, draw: (g, W, H) => paintTicketBox(g, W, H, 0), dpId: 'tickets' });
      interactive.push(bonusBox.mesh, ticketBox.mesh);
      // 선반 립
      const shelf = new T.Mesh(new T.BoxGeometry(0.12, 0.04, 0.38), new T.MeshStandardMaterial({ color: 0x2b241b, roughness: 0.8, metalness: 0.3 }));
      shelf.position.set(LAYOUT.kiosk.shelf[0], LAYOUT.kiosk.shelf[1], LAYOUT.kiosk.shelf[2]);
      roomRoot.add(shelf);
      // 티켓 팝 plane (티켓 박스에서 빠져나옴)
      const tp = new T.Mesh(new T.PlaneGeometry(0.15, 0.066), new T.MeshBasicMaterial({ color: 0xffe066, toneMapped: false, fog: false }));
      tp.position.set(LAYOUT.kiosk.ticketBox[0] - 0.11, LAYOUT.kiosk.ticketBox[1] - 0.17, LAYOUT.kiosk.ticketBox[2]); tp.rotation.y = -Math.PI / 2; tp.visible = false; roomRoot.add(tp); ticketPlane = tp;
      // 입출금 캡 버튼 2개 (키패드 열 · z −0.882)
      const capGeo = new T.SphereGeometry(0.0425 * LAYOUT.kiosk.capScale, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      const mkCap = (pos, col, emi, id) => {
        const mat = new T.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.15, emissive: emi, emissiveIntensity: 0.5 });
        const m = new T.Mesh(capGeo, mat);
        m.scale.set(1, 0.72, 1); m.rotation.z = Math.PI / 2;   // v2.4.1 동벽: 돔 축 +Y → −X (방 안쪽)
        m.position.set(pos[0], pos[1], pos[2]);
        m.userData.dpId = id; m.frustumCulled = false;
        roomRoot.add(m);
        interactive.push(m);
        // 투명 픽 프록시 (작은 돔도 키오스크 패널에 가리지 않고 클릭되게)
        const px = new T.Mesh(new T.SphereGeometry(0.075 * LAYOUT.kiosk.capScale, 10, 8), new T.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false }));
        px.position.set(pos[0] - 0.045 * LAYOUT.kiosk.capScale, pos[1], pos[2]); px.userData.dpId = id; px.frustumCulled = false;
        roomRoot.add(px); interactive.push(px);
        return m;
      };
      withdrawCap = mkCap(LAYOUT.kiosk.withdraw, 0xff3b30, 0xff1a10, 'atm_withdraw');
      depositCap = mkCap(LAYOUT.kiosk.deposit, 0xffb21e, 0xff9a10, 'atm_deposit');
      // 케이블 + 바닥 위험표지 박스
      const cabMat1 = new T.MeshStandardMaterial({ color: 0x8e1b16, roughness: 0.7, metalness: 0.2 });
      const cabMat2 = new T.MeshStandardMaterial({ color: 0x141210, roughness: 0.7, metalness: 0.2 });
      const cableLine = (p0, p1, mat) => {
        const v0 = new T.Vector3(...p0), v1 = new T.Vector3(...p1);
        const len = v0.distanceTo(v1);
        const m = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, len, 10), mat);
        m.position.copy(v0).lerp(v1, 0.5);
        m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v1.clone().sub(v0).normalize());
        roomRoot.add(m); return m;
      };
      const cabA = [cableLine([0.95, 0.50, 0.24], [0.91, 0.22, 0.27], cabMat1), cableLine([0.92, 0.18, 0.26], [0.90, 0.12, 0.32], cabMat1)];
      const cabB = [cableLine([0.96, 0.50, 0.22], [0.93, 0.22, 0.25], cabMat2)];
      mergeStatic(cabA, cabMat1, roomRoot); mergeStatic(cabB, cabMat2, roomRoot);
      const hzCanvas = mkCanvas(128, 128); const hg = hzCanvas.getContext('2d');
      hg.fillStyle = '#d7a81c'; hg.fillRect(0, 0, 128, 128);
      hg.fillStyle = '#141210'; hg.beginPath(); hg.moveTo(64, 22); hg.lineTo(112, 104); hg.lineTo(16, 104); hg.closePath(); hg.fill();
      hg.fillStyle = '#d7a81c'; hg.font = '900 52px Oswald, monospace'; hg.textAlign = 'center'; hg.textBaseline = 'middle'; hg.fillText('!', 64, 78);
      const hzTex = mkTex(hzCanvas);
      const boxMat = new T.MeshStandardMaterial({ color: 0x2a251d, roughness: 0.85, metalness: 0.2 });
      const hbox = new T.Mesh(new T.BoxGeometry(0.26, 0.18, 0.22), boxMat);
      hbox.position.set(LAYOUT.kiosk.cableBox[0], LAYOUT.kiosk.cableBox[1], LAYOUT.kiosk.cableBox[2]);
      roomRoot.add(hbox);
      const hzMat = new T.MeshBasicMaterial({ map: hzTex, toneMapped: false, fog: false });
      const hzTop = new T.Mesh(new T.PlaneGeometry(0.22, 0.18), hzMat);
      hzTop.rotation.x = -Math.PI / 2; hzTop.position.set(hbox.position.x, hbox.position.y + 0.091, hbox.position.z); roomRoot.add(hzTop);
      const hzFront = new T.Mesh(new T.PlaneGeometry(0.22, 0.14), hzMat);
      hzFront.rotation.y = -Math.PI / 2; hzFront.position.set(hbox.position.x - 0.131, hbox.position.y, hbox.position.z); roomRoot.add(hzFront);
      mergeStatic([hzTop, hzFront], hzMat, roomRoot);
      hazardBox = hbox; atmCable = hbox;
      // v2.4.1: 동벽 열쇠 박스 '???' (kiosk 남쪽) — CloverPit 열쇠 박스 자리
      {
        const kb = LAYOUT.kiosk.keyBox;
        // v2.6.0: Key Box 확대 0.52×0.46 → 0.70×0.60 (844×390 에서도 조건 줄 판독)
        const kBody = new T.Mesh(new T.BoxGeometry(0.06, 0.60, 0.70), new T.MeshStandardMaterial({ color: 0x2a251d, roughness: 0.85, metalness: 0.3 }));
        kBody.position.set(kb[0] + 0.005, kb[1], kb[2]); roomRoot.add(kBody);
        keyBoxBody = kBody;
        // v2.5.1 (P2-2): 동적 Key Box 전광판 (makeScreen — 컨텍스트 복구·텍스처 재생성 대상에 포함)
        // v2.6.0: 확대 전광판 0.70×0.60 · 조건 줄 대형 타이포
        keyBoxScreen = makeScreen({ designW: 256, designH: 226, canvasW: 768, canvasH: 678, w: 0.70, h: 0.60, pos: [kb[0] - 0.030, kb[1], kb[2]], rotY: -Math.PI / 2, draw: (g, W, H) => paintKeyBox(g, W, H, { mode: 'locked' }), dpId: 'keybox' });
        interactive.push(keyBoxScreen.mesh);
      }
    }

    // ── 4. 남벽 중앙 : LUCKY CHARMS 4칸 유물 진열대 (wooden_drawer 위 · v2.5.0) ──────
    //   cell_2b.jpg 정렬: 4칸 나무 서랍장 → 바로 위 2×2 진열함(+가격표 · 붉은 리롤 돔) → LUCKY CHARMS 간판 → 튜브등 · 옆 RARITY 포스터
    {
      const sp = LAYOUT.shop;
      shopHolder = new T.Group(); shopHolder.name = 'dp_shop_rack'; roomRoot.add(shopHolder);
      const woodRack = new T.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.82, metalness: 0.08, envMapIntensity: 0.4 });
      const frameMat = new T.MeshStandardMaterial({ color: 0x4a4438, roughness: 0.5, metalness: 0.65, envMapIntensity: 0.8 });
      const glassMat = new T.MeshStandardMaterial({ color: 0xcfe4ea, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.10, depthWrite: false, side: T.DoubleSide });
      const baseTop = sp.baseY + 0.03;   // 서랍장 상판 + 3cm 받침판
      // 하단 받침판 (서랍장 상판 위 · 리롤 돔 자리까지)
      const board = new T.Mesh(new T.BoxGeometry(1.02, 0.03, 0.32), woodRack);
      board.position.set(-0.07, sp.baseY + 0.015, 1.30); roomRoot.add(board);
      // 랙 프레임 · 칸 유리함 (한 재질로 병합)
      const rkParts = [];
      const mkBox = (w, h, d, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), null); m.position.set(x, y, z); rkParts.push(m); return m; };
      mkBox(0.035, 0.60, 0.30, sp.rack.x0, baseTop + 0.30, 1.30);
      mkBox(0.035, 0.60, 0.30, sp.rack.x1, baseTop + 0.30, 1.30);
      mkBox(0.88, 0.025, 0.30, 0.00, sp.rack.shelfY, 1.30);
      mkBox(0.88, 0.025, 0.30, 0.00, sp.rack.topY, 1.30);
      mkBox(0.88, 0.56, 0.02, 0.00, baseTop + 0.29, 1.445);
      for (let i = 0; i < 4; i++) {
        const c = sp.cells[i];
        mkBox(0.26, 0.24, 0.02, c[0], c[1], c[2] + 0.11);
        mkBox(0.26, 0.02, 0.22, c[0], c[1] + 0.12, c[2]);
        mkBox(0.26, 0.02, 0.22, c[0], c[1] - 0.12, c[2]);
        mkBox(0.02, 0.24, 0.22, c[0] - 0.13, c[1], c[2]);
        mkBox(0.02, 0.24, 0.22, c[0] + 0.13, c[1], c[2]);
      }
      mergeStatic(rkParts, frameMat, shopHolder);
      // 유리 앞판 4장
      for (let i = 0; i < 4; i++) { const c = sp.cells[i]; const gp = new T.Mesh(new T.PlaneGeometry(0.26, 0.24), glassMat); gp.position.set(c[0], c[1], c[2] - 0.115); shopHolder.add(gp); }
      // 칸마다 웜 백라이트
      {
        const blC = mkCanvas(64, 96); const bg = blC.getContext('2d');
        const bgr = bg.createLinearGradient(0, 0, 0, 96);
        bgr.addColorStop(0, '#8a7650'); bgr.addColorStop(0.45, '#665637'); bgr.addColorStop(1, '#2a2317');
        bg.fillStyle = bgr; bg.fillRect(0, 0, 64, 96);
        bg.fillStyle = 'rgba(255,240,200,.14)'; bg.fillRect(0, 0, 64, 16);
        bg.fillStyle = 'rgba(0,0,0,.30)'; bg.fillRect(0, 0, 5, 96); bg.fillRect(59, 0, 5, 96); bg.fillRect(0, 90, 64, 6);
        for (let yy = 0; yy < 96; yy += 4) { bg.fillStyle = 'rgba(40,30,15,.12)'; bg.fillRect(0, yy, 64, 1); }
        const blTex = new T.CanvasTexture(blC); blTex.colorSpace = T.SRGBColorSpace;
        const blMat = new T.MeshBasicMaterial({ map: blTex, toneMapped: false, fog: false });
        const blMeshes = [];
        for (let i = 0; i < 4; i++) {
          const c = sp.cells[i];
          const back = new T.Mesh(new T.PlaneGeometry(0.22, 0.20), blMat);
          back.position.set(c[0], c[1], c[2] + 0.099); back.rotation.y = Math.PI; roomRoot.add(back); blMeshes.push(back);
        }
        mergeStatic(blMeshes, blMat, roomRoot);
      }
      // RARITY 포스터 (상점 진열대 옆 · 남벽 서측) — v2.6.0: '재추첨률' 소제목 명시 (0/10~20/35~50/65~80%가 무엇인지)
      {
        const rb = makeScreen({
          designW: 200, designH: 300, canvasW: 400, canvasH: 600, w: 0.42, h: 0.63, pos: sp.rarity, rotY: Math.PI,
          draw: (g, W, H) => {
            g.fillStyle = '#d8cdb0'; g.fillRect(0, 0, W, H);
            for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(70,58,34,${0.04 + (i % 5) * 0.012})`; g.fillRect((i * 37) % W, (i * 53) % H, 26 + (i % 4) * 12, 10 + (i % 3) * 8); }
            g.strokeStyle = '#1b1710'; g.lineWidth = 6; g.strokeRect(4, 4, W - 8, H - 8);
            g.textAlign = 'center'; g.textBaseline = 'middle';
            g.fillStyle = '#1b1710'; g.font = '900 22px "Galmuri11", sans-serif'; g.fillText('등급 확률', W / 2, 28);
            g.fillStyle = '#4a4030'; g.font = '900 12px Oswald, monospace'; g.fillText('R A R I T Y', W / 2, 48);
            // 소제목 — 이 %가 무엇인지 한눈에: 상점 리롤 시 그 등급이 다시 걸릴 확률
            g.fillStyle = '#8a1a12'; g.font = '900 26px "Galmuri11", sans-serif'; g.fillText('재추첨률', W / 2, 76);
            g.fillStyle = '#3a3026'; g.font = '900 11.5px "Galmuri11", sans-serif'; g.fillText('상점 리롤 때 그 등급이 터질 확률', W / 2, 95);
            g.fillStyle = 'rgba(20,17,11,.8)'; g.fillRect(18, 106, W - 36, 3);
            const rows = [['일반', '#39424f', '0%'], ['고급', '#1f6b4a', '10~20%'], ['희귀', '#4b2f8a', '35~50%'], ['전설', '#8a5a08', '65~80%']];
            rows.forEach((r, i) => {
              const y = 128 + i * 38;
              g.fillStyle = r[1]; g.fillRect(20, y - 10, 10, 20);
              g.textAlign = 'left'; g.fillStyle = '#17130d'; g.font = '900 24px "Galmuri11", sans-serif'; g.fillText(r[0], 38, y);
              g.textAlign = 'right'; g.fillStyle = '#3f382a'; g.font = '900 17px Oswald, monospace'; g.fillText(r[2], W - 16, y + 1);
              g.fillStyle = 'rgba(20,17,11,.35)'; g.fillRect(18, y + 17, W - 36, 2);
            });
            g.fillStyle = '#4a4030'; g.font = '900 11px "Galmuri11", sans-serif'; g.fillText('값이 비쌀수록 · 등급이 높을수록 재추첨률 ↑', W / 2, 282);
            g.fillStyle = 'rgba(20,17,11,.05)'; for (let yy = 0; yy < H; yy += 4) g.fillRect(0, yy, W, 1.2);
          },
        });
        rarityBoard = rb.mesh;
      }
      // LUCKY CHARMS 간판 · 티켓 LED · 상점 튜브등
      shopSign = makeScreen({ designW: 400, designH: 100, canvasW: 600, canvasH: 150, w: 0.64, h: 0.16, pos: sp.sign, rotY: Math.PI, draw: (g, W, H) => paintShopSign(g, W, H) });
      shopLed = makeScreen({ designW: 384, designH: 96, canvasW: 576, canvasH: 144, w: 0.44, h: 0.11, pos: sp.ticketLed, rotY: Math.PI, draw: (g, W, H) => paintShopLed(g, W, H, { tickets: 0, rerollCost: 0, freeRestocks: 0 }) });
      {
        const tl = sp.tubeLamp;
        const tubeMat = new T.MeshBasicMaterial({ color: 0xfff4dc, toneMapped: false, fog: false });
        const tube = new T.Mesh(new T.PlaneGeometry(0.86, 0.115), tubeMat);
        tube.position.set(tl[0], tl[1], tl[2]); tube.rotation.y = Math.PI; roomRoot.add(tube);
        const frMat = new T.MeshStandardMaterial({ color: 0x15140f, roughness: 0.6, metalness: 0.6 });
        const fTop = new T.Mesh(new T.BoxGeometry(0.92, 0.03, 0.05), frMat); fTop.position.set(tl[0], tl[1] + 0.073, tl[2] - 0.006); roomRoot.add(fTop);
        const fBot = new T.Mesh(new T.BoxGeometry(0.92, 0.03, 0.05), frMat); fBot.position.set(tl[0], tl[1] - 0.073, tl[2] - 0.006); roomRoot.add(fBot);
        const bars = [];
        for (let i = -2; i <= 2; i++) {
          const bar = new T.Mesh(new T.BoxGeometry(0.014, 0.145, 0.03), frMat);
          bar.position.set(tl[0] + i * 0.18, tl[1], tl[2] - 0.004); roomRoot.add(bar); bars.push(bar);
        }
        mergeStatic([fTop, fBot, ...bars], frMat, roomRoot);
      }
      // 가격표 4 · '?' 실루엣 4 · 호버 외곽선 4 · 픽 프록시 4
      const qC = mkCanvas(64, 80); const qg = qC.getContext('2d');
      qg.fillStyle = '#050403'; qg.fillRect(0, 0, 64, 80);
      qg.strokeStyle = '#2a2118'; qg.lineWidth = 3; qg.strokeRect(2, 2, 60, 76);
      qg.fillStyle = '#4a463c'; qg.font = '900 46px Oswald, monospace'; qg.textAlign = 'center'; qg.textBaseline = 'middle'; qg.fillText('?', 32, 42);
      const qTex = mkTex(qC);
      const outGeo = new T.EdgesGeometry(new T.BoxGeometry(0.26, 0.24, 0.22));
      for (let i = 0; i < 4; i++) {
        const cell = sp.cells[i];
        const tz = i % 2 === 0 ? 1.144 : 1.132;   // v2.5.1: 아래줄 가격표를 받침대 앞으로 (잘림 없이 프레임 안)
        const tag = makeScreen({ designW: 128, designH: 40, canvasW: 256, canvasH: 80, w: sp.tagSize[0], h: sp.tagSize[1], pos: [cell[0], sp.tagY[i], tz], rotY: Math.PI, draw: (g, W, H) => paintPriceTag(g, W, H, null) });
        priceTags.push(tag);
        const qm = new T.Mesh(new T.PlaneGeometry(0.16, 0.20), new T.MeshBasicMaterial({ map: qTex, transparent: true, toneMapped: false, fog: false }));
        qm.position.set(cell[0], cell[1], cell[2] - 0.10); qm.rotation.y = Math.PI; qm.visible = false; roomRoot.add(qm);
        cellQ.push(qm);
        const ol = new T.LineSegments(outGeo, new T.LineBasicMaterial({ color: 0xffe600, transparent: true, opacity: 0.95 }));
        ol.position.set(cell[0], cell[1], cell[2]); ol.rotation.y = 0; ol.visible = false; ol.frustumCulled = false; roomRoot.add(ol);
        cellOutlines.push(ol);
        const px = new T.Mesh(new T.BoxGeometry(0.24, 0.22, 0.20), new T.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false }));
        px.position.set(cell[0], cell[1], cell[2] - 0.01); px.userData.dpId = 'shop'; px.frustumCulled = false; roomRoot.add(px); interactive.push(px);
        cellProxy.push(px);
      }
      // 리롤 버튼 — v3.0.0: 실사 alarm_button.glb (PANIC/EMERGENCY 판넬 · rotY π/2 로 정면 −Z) · 받침판 위 접지 · shop_reroll 유지
      {
        const ab = LAYOUT.alarmButton;
        if (gltfs.alarmbtn) {
          const sA = ab.h / 4.7796;                               // 원본 판넬 높이 4.7796 → 0.20m
          const aug = addHolder('alarmbtn', gltfs.alarmbtn, { scale: sA, pos: [ab.x, ab.y + ab.h / 2, ab.z], rotY: Math.PI / 2 });
          alarmHolder = aug.holder; alarmHolder.name = 'dp_alarm_btn_glb';
          alarmHolder.userData.dpId = 'shop_reroll';
          alarmHolder.traverse((o) => { if (o.isMesh) { o.userData.dpId = 'shop_reroll'; o.frustumCulled = false; o.material.emissive = new T.Color(0xff2a1a); o.material.emissiveIntensity = 0; rerollMats.push(o.material); } });
          interactive.push(alarmHolder);
          rerollDome = alarmHolder; rerollBaseY = alarmHolder.position.y;
        } else {
          const rMat = new T.MeshStandardMaterial({ color: 0xc4141c, roughness: 0.32, metalness: 0.18, emissive: 0xff1a1a, emissiveIntensity: 0.5 });
          const rd = new T.Mesh(new T.SphereGeometry(0.0575, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), rMat);
          rd.scale.set(1, 0.87, 1); rd.position.set(ab.x, ab.y + 0.050, ab.z);
          rd.userData.dpId = 'shop_reroll'; rd.frustumCulled = false;
          roomRoot.add(rd); interactive.push(rd);
          rerollDome = rd; rerollBaseY = rd.position.y; rerollMats.push(rMat);
        }
      }
      rerollLabel = makeScreen({ designW: 128, designH: 36, canvasW: 256, canvasH: 72, w: 0.19, h: 0.054, pos: [sp.rerollLabelX, sp.rerollLabelY, sp.rerollLabelZ], rotY: Math.PI, draw: (g, W, H) => paintRerollLabel(g, W, H, { rerollCost: 0, free: 0 }) });
      rerollLabel.mesh.userData.dpId = 'shop_reroll';
      interactive.push(rerollLabel.mesh);
    }

    // ── 5. 후면(남) : 철문 (solitary_door · scale 1.00 @ (−1.62, 0, 2.86) rotY π) ──
    if (gltfs.door) {
      const dr = addHolder('door', gltfs.door, { scale: LAYOUT.door.scale, pos: LAYOUT.door.pos, rotY: LAYOUT.door.rotY, floor: true });
      doorHolder = dr.holder;
      interactive.push(doorHolder);
      const leaf = dr.model.getObjectByName('Symmetry__0') || dr.model.getObjectByProperty('isMesh', true);
      if (leaf) {
        // 문짝 경첩 = world x ≈ −1.07 (동쪽 문틀) : holder rotY π → local x = box.min.x − center.x
        const piv = new T.Group();
        piv.position.set(dr.box.min.x - (dr.box.min.x + dr.box.max.x) / 2, 0, 0);
        dr.holder.add(piv); dr.holder.updateMatrixWorld(true);
        piv.attach(leaf);
        doorPivot = piv;
      }
      // 문 뒤 암흑 복도면 (남벽 2.975 앞 · 문짝 뒤)
      const dc2 = mkCanvas(256, 384); const dg2 = dc2.getContext('2d');
      const dgr = dg2.createRadialGradient(128, 150, 10, 128, 190, 250);
      dgr.addColorStop(0, '#0d0c0a'); dgr.addColorStop(0.55, '#060605'); dgr.addColorStop(1, '#000000');
      dg2.fillStyle = dgr; dg2.fillRect(0, 0, 256, 384);
      for (let i = 0; i < 40; i++) { dg2.fillStyle = `rgba(0,0,0,${0.1 + Math.random() * 0.3})`; dg2.fillRect(Math.random() * 256, Math.random() * 384, 4 + Math.random() * 30, 2 + Math.random() * 60); }
      const darkTex = new T.CanvasTexture(dc2); darkTex.colorSpace = T.SRGBColorSpace;
      doorDark = new T.Mesh(new T.PlaneGeometry(1.25, 2.20), new T.MeshBasicMaterial({ map: darkTex, fog: false }));
      doorDark.position.set(LAYOUT.door.dark[0], LAYOUT.door.dark[1], LAYOUT.door.dark[2]); doorDark.rotation.y = Math.PI / 2; roomRoot.add(doorDark);
      // 황금 복도면 (탈출 시 opacity 0→0.86)
      const gc2 = mkCanvas(256, 384); const gg2 = gc2.getContext('2d');
      const ggr = gg2.createRadialGradient(128, 170, 8, 128, 200, 250);
      ggr.addColorStop(0, '#d9a648'); ggr.addColorStop(0.32, '#a56f22'); ggr.addColorStop(0.68, '#4e2c0d'); ggr.addColorStop(1, '#0b0602');
      gg2.fillStyle = ggr; gg2.fillRect(0, 0, 256, 384);
      gg2.fillStyle = 'rgba(40,20,4,.5)'; gg2.fillRect(0, 0, 26, 384); gg2.fillRect(230, 0, 26, 384);
      gg2.fillStyle = 'rgba(40,20,4,.34)'; gg2.fillRect(0, 0, 256, 26); gg2.fillRect(0, 358, 256, 26);
      for (let i = 0; i < 9; i++) { gg2.fillStyle = `rgba(255,230,180,${0.03 + Math.random() * 0.06})`; gg2.fillRect(30 + i * 24, 40, 8, 300); }
      const vgd = gg2.createRadialGradient(128, 180, 40, 128, 192, 250); vgd.addColorStop(0, 'rgba(0,0,0,0)'); vgd.addColorStop(1, 'rgba(0,0,0,.78)'); gg2.fillStyle = vgd; gg2.fillRect(0, 0, 256, 384);
      const goldTex = new T.CanvasTexture(gc2); goldTex.colorSpace = T.SRGBColorSpace;
      doorGold = new T.Mesh(new T.PlaneGeometry(1.15, 2.10), new T.MeshBasicMaterial({ map: goldTex, fog: false, transparent: true, opacity: 0 }));
      doorGold.position.set(LAYOUT.door.gold[0], LAYOUT.door.gold[1], LAYOUT.door.gold[2]); doorGold.rotation.y = Math.PI / 2; doorGold.visible = false; roomRoot.add(doorGold);
    }

    // ── 6. 북 테이블 밑 서랍장 wooden_drawer (v2.4.2 — rotY −π/2, 앞판 +Z 남쪽) ────
    if (gltfs.drawer) {
      const d = addHolder('drawer', gltfs.drawer, { scale: LAYOUT.drawer.scale, pos: LAYOUT.drawer.pos, rotY: LAYOUT.drawer.rotY, floor: true });
      drawerHolder = d.holder;
      interactive.push(drawerHolder);
      d.holder.updateMatrixWorld(true);
      // 서랍 슬라이드 그룹 (holder-local x > 0.66 = 앞판 10칸)
      const parts = [];
      d.model.traverse((o) => {
        if (!o.isMesh) return;
        const b = new T.Box3().setFromObject(o);
        const c = b.getCenter(new T.Vector3());
        const lp = d.holder.worldToLocal(c.clone());
        if (lp.x > 0.66) parts.push({ mesh: o, node: o.parent && o.parent.parent ? o.parent : o, lp });
      });
      const groups = new Map();
      for (const p of parts) {
        const key = `${Math.round(p.lp.z / 0.78)}_${Math.round(p.lp.y / 0.66)}_${p.lp.x > 0.9 ? 1 : 0}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(p);
      }
      // v2.4.2: 열림 방향 = 홀더-로컬 +x (모델 앞판 방향). 새 배치(rotY −π/2)에선 월드 +Z = 플레이어 쪽.
      const drawerFrontW = new T.Vector3(1, 0, 0).applyQuaternion(d.holder.getWorldQuaternion(new T.Quaternion())).normalize();
      let gi = 0;
      for (const arr of groups.values()) {
        const st = { k: gi++, cur: 0, target: 0, speed: 4.2, dist: (0.20 + (gi % 3) * 0.035) * (LAYOUT.drawer.scale / 0.36), nodes: [] };
        for (const p of arr) {
          const node = p.mesh.parent && p.mesh.parent.children.length === 1 && !p.mesh.parent.isMesh ? p.mesh.parent : p.mesh;
          const base = node.position.clone();
          const q = node.parent ? node.parent.getWorldQuaternion(new T.Quaternion()).invert() : new T.Quaternion();
          const dirLocal = drawerFrontW.clone().applyQuaternion(q).normalize();
          st.nodes.push({ node, base, dirLocal });
        }
        drawerParts.push(st);
      }
      // v2.3.2 (#41395): 서랍장 정적 몸체 메시 병합 — 드로우콜 대폭 감소 (실패 시 원본 유지)
      try { mergeStats.drawer = mergeStaticDrawerMeshes(d.model); } catch (e) { try { console.warn('[dp-room merge]', e && e.message); } catch (_) {} }
      // 실측 서랍장 윗판 높이
      d.holder.updateMatrixWorld(true);
      drawerTopY = new T.Box3().setFromObject(d.holder).max.y;      // ≈ 0.877
      // 벽 시계(슬롯 위 북벽) — v3.0.0: 실사 old_rusty_townhall_clock.glb + 중앙 실시간 바늘 캔버스(투명 레이어)
      const ck = LAYOUT.clock;
      let clockFrontZ = LAYOUT.clockPos[2] + 0.003;
      if (gltfs.clock) {
        const cs = ck.dia / 3.9685;                         // 원본 3.9685 → 외곽 정사각 0.36m
        const halfD = ((0.3693 + 0.2435) / 2) * cs;         // z 반두께 ≈ 0.0278
        const c = addHolder('clock', gltfs.clock, { scale: cs, pos: [LAYOUT.clockPos[0], LAYOUT.clockPos[1], ck.wallZ + halfD + 0.004] });
        clockHolder = c.holder; clockHolder.name = 'dp_clock_glb';
        clockFrontZ = ck.wallZ + halfD * 2 + 0.006;
        try { mergeModelByMaterial(c.model); } catch (_) {}
      }
      clockFace = makeScreen({ designW: 256, designH: 256, canvasW: 768, canvasH: 768, w: ck.face, h: ck.face, pos: [LAYOUT.clockPos[0], LAYOUT.clockPos[1], clockFrontZ], rotY: 0, draw: (g, W, H) => paintClock(g, W, H, { spin: 1, round: 1 }) });
      clockFace.mat.transparent = true; clockFace.mat.depthWrite = false; clockFace.mesh.renderOrder = 2;
      charmLed = makeScreen({ designW: 384, designH: 96, canvasW: 576, canvasH: 144, w: 0.44, h: 0.10, pos: LAYOUT.charmLedPos, rotY: Math.PI, draw: (g, W, H) => paintCharmLed(g, W, H, { count: 0, slots: 5 }) });
    }

    // ── 7. 동벽 북측 : 데스크 전화 + 나무 선반 (v2.3.2 — 벽에 파고들던 배치 수정) ──────
    if (gltfs.phone) {
      const pw = LAYOUT.phoneWall;
      const ph = addHolder('phone', gltfs.phone, { scale: pw.scale, pos: pw.pos, rotY: pw.rotY });
      phoneHolder = ph.holder;
      try { mergeModelByMaterial(ph.model); } catch (_) {}     // v2.4.2: 전화 12 메시 → 1 드로우콜
      interactive.push(phoneHolder);
      // 작은 나무 선반(상판 + 벽면 받침대 + 브래킷 2개) — 전화 본체·수화기·코드가 전부 벽 앞, 선반 위에 온전히 놓인다
      const woodMat = new T.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.82, metalness: 0.06, envMapIntensity: 0.35 });
      const sh = pw.shelf, ss = pw.shelfSize;
      const board = new T.Mesh(new T.BoxGeometry(ss[0], ss[1], ss[2]), woodMat);
      board.position.set(sh[0], sh[1] - ss[1] / 2, sh[2]); board.userData.dpId = 'phone'; roomRoot.add(board);
      const splash = new T.Mesh(new T.BoxGeometry(0.015, pw.back[1], ss[2]), woodMat);
      splash.position.set(pw.back[0], sh[1] + pw.back[1] / 2, sh[2]); roomRoot.add(splash);
      const brs = [board, splash];
      for (const bz of pw.brackets) {
        const br = new T.Mesh(new T.BoxGeometry(0.22, 0.15, 0.035), woodMat);
        br.position.set(pw.back[0] - 0.115, sh[1] - ss[1] - 0.075, bz); roomRoot.add(br); brs.push(br);
      }
      mergeStatic(brs, woodMat, roomRoot);                  // v2.4.2: 전화 선반 4 → 1
      const boardBoard = roomRoot.children[roomRoot.children.length - 1]; if (boardBoard && boardBoard.name === 'dp_merged_static') boardBoard.userData.dpId = 'phone';
    }

    // ── 8. 정면(북) : 실시간 포스터 2종 + 격자 조명등 ──────────────────────────
    {
      // v2.4.1: 포스터 2장 — 벽면 밀착(z = 벽 + 0.018) · 고해상도 캔버스(800×1056 / 800×1030) · 종이 질감 + 미세 emissive(조명 거의 안 받아도 읽힘)
      //   · 단일 CanvasTexture 캔버스를 다시 그려 needsUpdate=true 만 — 리롤/재생성 누수 0
      const mk = (bw, bh, cfg) => {
        const c = mkCanvas(bw, bh);
        const g = c.getContext('2d');
        g.fillStyle = '#6f6d61'; g.fillRect(0, 0, bw, bh);
        const tex = new T.CanvasTexture(c);
        tex.colorSpace = T.SRGBColorSpace;
        tex.generateMipmaps = true; tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter;
        try { tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy()); } catch (_) {}
        trackTex(tex);
        const mat = new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.0, color: 0x3a372f, roughness: 0.94, metalness: 0.0 });
        mat.toneMapped = false;
        const mesh = new T.Mesh(new T.PlaneGeometry(cfg.size[0], cfg.size[1]), mat);
        mesh.position.set(cfg.c[0], cfg.c[1], cfg.c[2]);
        mesh.rotation.y = cfg.rotY || 0;
        mesh.userData.tex = tex; mesh.userData.canvas = c;
        mesh.userData.retro = { dw: bw, dh: bh, sx: 1, sy: 1 };
        roomRoot.add(mesh);
        return { mesh, g, c };
      };
      // v2.4.2: 실제 CloverPit 포스터처럼 더 길쭉한 비율 (세로 800×1180)
      // v3.0.0: 고해상도 포스터 캔버스 1024×1510 (디자인 좌표 800×1180 을 1.28배로 렌더 — 선 클릭 없이도 읽히게)
      const PS_SCALE = 1024 / 800;
      const L = mk(1024, 1510, LAYOUT.posterL);
      const R = mk(1024, 1510, LAYOUT.posterR);
      posterL = L.mesh; posterLC = L.g; posterR = R.mesh; posterRC = R.g;
      posterLC.setTransform(PS_SCALE, 0, 0, PS_SCALE, 0, 0); paintSymbolPoster(posterLC, 800, 1180, { symbols: [], deadline: 1, cursePct: 0, symMult: 1 }); posterLC.setTransform(1, 0, 0, 1, 0, 0);
      posterRC.setTransform(PS_SCALE, 0, 0, PS_SCALE, 0, 0); paintPatternPoster(posterRC, 800, 1180, { patterns: [], patMult: 1 }); posterRC.setTransform(1, 0, 0, 1, 0, 0);
      posterL.userData.tex.needsUpdate = true; posterR.userData.tex.needsUpdate = true;
      posterL.userData.dpId = 'posterL'; posterR.userData.dpId = 'posterR';
      interactive.push(posterL, posterR);
      // 벽 격자 조명등 (0.10, 2.40, −2.94) 0.86×0.16
      // v2.3(#41033): home.png 에서 '떠 있는 흰색 가로 줄'로 보이던 격자 조명등 —
      //   벽면에 밀착된 짙은 금속 하우징 + 어둡게 식힌 백열 격자로 교체 (순백 형광 → 은은한 웜 글랜드)
      const wl = LAYOUT.wallLampN;
      const lampC = mkCanvas(256, 48); const lg = lampC.getContext('2d');
      lg.fillStyle = '#1b1915'; lg.fillRect(0, 0, 256, 48);
      for (let i = 0; i < 5; i++) { lg.fillStyle = '#6b5f47'; lg.fillRect(8, 6 + i * 8, 240, 4); lg.fillStyle = '#3a3325'; lg.fillRect(8, 8 + i * 8, 240, 1.5); }
      const lampTex = mkTex(lampC);
      const lamp = new T.Mesh(new T.PlaneGeometry(wl.size[0], wl.size[1]), new T.MeshBasicMaterial({ map: lampTex, toneMapped: false, fog: false }));
      lamp.position.set(wl.c[0], wl.c[1], wl.c[2]); roomRoot.add(lamp);
      const frameMat = new T.MeshStandardMaterial({ color: 0x2b2822, roughness: 0.55, metalness: 0.7, envMapIntensity: 0.6 });
      const frame = new T.Mesh(new T.BoxGeometry(wl.size[0] + 0.10, wl.size[1] + 0.10, 0.024), frameMat);
      frame.position.set(wl.c[0], wl.c[1], wl.c[2] - 0.0135); roomRoot.add(frame);
      const lampFrame = [frame];
      for (let i = -1; i <= 1; i++) {
        const grill = new T.Mesh(new T.BoxGeometry(0.016, wl.size[1] + 0.02, 0.012), frameMat);
        grill.position.set(wl.c[0] + i * 0.25, wl.c[1], wl.c[2] + 0.007); roomRoot.add(grill); lampFrame.push(grill);
      }
      mergeStatic(lampFrame, frameMat, roomRoot);          // v2.4.2: 격자등 프레임 4 → 1
    }

    // ── 9. 바닥 : 중앙 해치 (scale 1.10 · pos (0,0,0.60) · rotY π) ─────────────
    if (gltfs.hatch) {
      const h = addHolder('hatch', gltfs.hatch, { scale3: LAYOUT.hatch.scale3, pos: LAYOUT.hatch.pos, rotY: LAYOUT.hatch.rotY, floor: true });
      hatchHolder = h.holder;
      interactive.push(hatchHolder);
      h.holder.updateMatrixWorld(true);
      const fbox = new T.Box3().setFromObject(h.holder);
      const lid = h.model.getObjectByName('HatchDoor_Hatch_0');
      // 뚜껑 → 북변 경첩 피벗 (월드 (0, topY, 개구부 북변))
      let open = { x0: fbox.min.x, x1: fbox.max.x, z0: fbox.min.z, z1: fbox.max.z };
      if (lid) {
        const lb = new T.Box3().setFromObject(lid);
        open = { x0: lb.min.x, x1: lb.max.x, z0: lb.min.z, z1: lb.max.z };
        hatchTopY = fbox.max.y - 0.02;
        hatchPivot = new T.Group();
        hatchPivot.position.set((open.x0 + open.x1) / 2, hatchTopY, open.z0 + 0.01);
        roomRoot.add(hatchPivot);
        hatchPivot.updateMatrixWorld(true);
        hatchPivot.attach(lid);
        hatchLid = lid;
      }
      hatchOpening = open;
      // 사각 암흑 샤프트 (개구부 실측 → BackSide 그라디언트)
      const sc = mkCanvas(64, 256); const sg = sc.getContext('2d');
      const sgr = sg.createLinearGradient(0, 0, 0, 256);
      sgr.addColorStop(0, '#17130e'); sgr.addColorStop(0.14, '#0b0907'); sgr.addColorStop(0.34, '#040302'); sgr.addColorStop(1, '#000000');
      sg.fillStyle = sgr; sg.fillRect(0, 0, 64, 256);
      for (let i = 0; i < 220; i++) { sg.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`; sg.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 6, 3 + Math.random() * 14); }
      const shaftTex = new T.CanvasTexture(sc); shaftTex.colorSpace = T.SRGBColorSpace;
      const shaftMat = new T.MeshBasicMaterial({ map: shaftTex, side: T.BackSide, fog: false });
      const sw2 = open.x1 - open.x0, sd2 = open.z1 - open.z0;
      const depth = 1.9;
      const shaftBox = new T.Group();
      const shaft = new T.Mesh(new T.BoxGeometry(sw2, depth, sd2), shaftMat);
      shaft.position.set((open.x0 + open.x1) / 2, hatchTopY - depth / 2, (open.z0 + open.z1) / 2);
      shaftBox.add(shaft);
      // 바닥 구멍: 방 바닥 위를 덮는 순수 암흑 평면
      const vc = mkCanvas(128, 128); const vg2 = vc.getContext('2d');
      vg2.fillStyle = '#000000'; vg2.fillRect(0, 0, 128, 128);
      const vgr = vg2.createRadialGradient(64, 64, 6, 64, 64, 86);
      vgr.addColorStop(0, 'rgba(0,0,0,1)'); vgr.addColorStop(0.62, 'rgba(6,5,4,0.9)'); vgr.addColorStop(1, 'rgba(22,17,11,1)');
      vg2.fillStyle = vgr; vg2.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 90; i++) { vg2.fillStyle = `rgba(0,0,0,${0.2 + Math.random() * 0.4})`; vg2.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 8, 2 + Math.random() * 8); }
      const voidTex = new T.CanvasTexture(vc); voidTex.colorSpace = T.SRGBColorSpace;
      const voidPlane = new T.Mesh(new T.PlaneGeometry(sw2 - 0.012, sd2 - 0.012), new T.MeshBasicMaterial({ map: voidTex, fog: false, color: 0x1a1a1a }));
      voidPlane.rotation.x = -Math.PI / 2;
      voidPlane.position.set((open.x0 + open.x1) / 2, 0.014, (open.z0 + open.z1) / 2);
      shaftBox.add(voidPlane);
      hatchShaft = shaftBox; shaftBox.visible = false;
      roomRoot.add(shaftBox);

      // 해저드 프레임 띠 (프레임 둘레 · 노랑/검정 45°) + 어두운 철망 바닥 (해치 밖 X ±1.15 · Z −1.10…+1.90)
      const hzC = mkCanvas(64, 64); const hzg = hzC.getContext('2d');
      hzg.fillStyle = '#d7a81c'; hzg.fillRect(0, 0, 64, 64);
      hzg.fillStyle = '#141210';
      for (let i = -64; i < 128; i += 32) { hzg.beginPath(); hzg.moveTo(i, 64); hzg.lineTo(i + 16, 64); hzg.lineTo(i + 48, 0); hzg.lineTo(i + 32, 0); hzg.closePath(); hzg.fill(); }
      const hzT = new T.CanvasTexture(hzC); hzT.colorSpace = T.SRGBColorSpace; hzT.wrapS = hzT.wrapT = T.RepeatWrapping;
      const stripMat = (len) => {
        const tex = hzT.clone(); tex.needsUpdate = true; tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(len / 0.32, 1);
        return new T.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
      };
      const addStrip = (x, z, w, d) => {
        const m = new T.Mesh(new T.PlaneGeometry(w, d), stripMat(Math.max(w, d)));
        m.rotation.x = -Math.PI / 2; m.rotation.z = w < d ? Math.PI / 2 : 0;
        m.position.set(x, 0.007, z); roomRoot.add(m);
      };
      const fw = fbox.max.x - fbox.min.x, fd = fbox.max.z - fbox.min.z, fcx = (fbox.min.x + fbox.max.x) / 2, fcz = (fbox.min.z + fbox.max.z) / 2;
      addStrip(fcx, fbox.min.z - 0.05, fw + 0.20, 0.10);
      addStrip(fcx, fbox.max.z + 0.05, fw + 0.20, 0.10);
      addStrip(fbox.min.x - 0.05, fcz, 0.10, fd);
      addStrip(fbox.max.x + 0.05, fcz, 0.10, fd);
      // 철망 바닥
      const mc = mkCanvas(64, 64); const mg = mc.getContext('2d');
      mg.fillStyle = '#0b0c09'; mg.fillRect(0, 0, 64, 64);
      mg.strokeStyle = '#23251f'; mg.lineWidth = 2; mg.strokeRect(0, 0, 64, 64);
      mg.fillStyle = '#343830';
      for (let i = 8; i < 64; i += 16) { mg.fillRect(i, 0, 1.5, 64); mg.fillRect(0, i, 64, 1.5); }
      const mtex = new T.CanvasTexture(mc); mtex.colorSpace = T.SRGBColorSpace; mtex.wrapS = mtex.wrapT = T.RepeatWrapping; mtex.repeat.set((ROOM.halfW * 2) / 0.42, (ROOM.halfD * 2) / 0.42);
      const meshFloor = new T.Mesh(new T.PlaneGeometry(ROOM.halfW * 2, ROOM.halfD * 2), new T.MeshStandardMaterial({ map: mtex, roughness: 0.9, metalness: 0.35, color: 0x8a8a8a }));
      meshFloor.rotation.x = -Math.PI / 2; meshFloor.position.set(0, 0.006, 0.0); roomRoot.add(meshFloor);
    }

    // ── 10. 천장 : 전구 · 선풍기 · 감시카메라 · 체인훅 · 파리 · 배관 + 랜턴 ─────
    {
      // 전구(케이블) at (0.10, 2.58, −0.30)
      bulbPivot = new T.Group(); bulbPivot.position.set(LAYOUT.bulb[0], ROOM.ceil, LAYOUT.bulb[2]); roomRoot.add(bulbPivot);
      const wire = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, ROOM.ceil - LAYOUT.bulb[1], 8), new T.MeshStandardMaterial({ color: 0x0d0c0a, roughness: 0.8 }));
      wire.position.set(0, -(ROOM.ceil - LAYOUT.bulb[1]) / 2, 0); bulbPivot.add(wire);
      const bulb = new T.Mesh(new T.SphereGeometry(0.045, 16, 12), new T.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffe2b0, emissiveIntensity: 2.2, roughness: 0.4 }));
      bulb.position.set(0, -(ROOM.ceil - LAYOUT.bulb[1]), 0); bulbPivot.add(bulb);
      // 천장 배기팬 — v3.0.0: 실사 fan_industrial.glb (원본: 원통 축 z −0.0825..0.0721 · 반지름 0.0942 · 그릴 +Z)
      //   rotX +π/2 → 그릴이 아래(−Y)를 향하고 · 천장에 6cm 묻어 달린다 · fanPivot 회전 = 팬 회전
      fanPivot = new T.Group(); fanPivot.position.set(LAYOUT.fan[0], LAYOUT.fan[1], LAYOUT.fan[2]); roomRoot.add(fanPivot);
      if (gltfs.fan) {
        const fm0 = LAYOUT.fanModel;
        const fsc = fm0.dia / (0.0942 * 2);                 // 지름 0.60m → 3.185배
        const root = gltfs.fan.scene || gltfs.fan.scenes[0];
        root.updateMatrixWorld(true);
        const fb = new T.Box3().setFromObject(root); const fc = fb.getCenter(new T.Vector3());
        root.position.set(-fc.x, -fc.y, -fc.z);
        const fw = new T.Group(); fw.rotation.x = Math.PI / 2; fw.scale.setScalar(fsc);
        fw.add(root);
        // 회전 후 로컬 +z(그릴·앞면, +0.0721) → 월드 −y(아래) · 상단(−0.0825)이 천장 위로 embed 만큼 묻히게
        fw.position.y = ROOM.ceil + fm0.embed - 0.0825 * fsc - LAYOUT.fan[1];
        fanPivot.add(fw);
        fanHolder = fw; fanHolder.name = 'dp_fan_glb';
        prep(root, 'fan');
        try { mergeModelByMaterial(root); } catch (_) {}
      }
      // 감시카메라 (2.05, 2.74, −2.66) lookAt P0 + 적색 LED 점멸
      const camGrp = new T.Group(); camGrp.position.set(LAYOUT.cam[0], LAYOUT.cam[1], LAYOUT.cam[2]);
      const camBody = new T.Mesh(new T.BoxGeometry(0.16, 0.12, 0.22), new T.MeshStandardMaterial({ color: 0x14161a, roughness: 0.5, metalness: 0.6 }));
      const camLens = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.06, 14), new T.MeshStandardMaterial({ color: 0x05060a, roughness: 0.25, metalness: 0.8 }));
      camLens.rotation.x = Math.PI / 2; camLens.position.set(0, -0.01, 0.12);
      camLedMat = new T.MeshBasicMaterial({ color: 0xff2030, toneMapped: false, fog: false });
      const camLed = new T.Mesh(new T.SphereGeometry(0.012, 8, 6), camLedMat); camLed.position.set(0.05, 0.035, 0.112);
      camGrp.add(camBody, camLens, camLed); roomRoot.add(camGrp);
      camGrp.lookAt(PIVOT[0], PIVOT[1], PIVOT[2]);
      // 체인훅 (1.80, 3.15→2.30, 1.85)
      hookPivot = new T.Group(); hookPivot.position.set(LAYOUT.hook[0] + 0.40, ROOM.ceil, LAYOUT.hook[2]); roomRoot.add(hookPivot);
      const chainLen = ROOM.ceil - LAYOUT.hook[1];
      const chain = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, chainLen, 6), new T.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.5, metalness: 0.8 }));
      chain.position.set(-0.40, -chainLen / 2, 0); hookPivot.add(chain);
      const hookM = new T.Mesh(new T.TorusGeometry(0.055, 0.016, 8, 14, Math.PI * 1.35), new T.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.45, metalness: 0.85 }));
      hookM.position.set(-0.40, -chainLen - 0.04, 0); hookM.rotation.y = Math.PI / 2; hookPivot.add(hookM);
      // v2.6.0 (#42763): 파리 스프라이트 4마리 제거 — 카메라 바로 앞(0.10,1.45,−0.35)을 떠다니며
      //   PATTERNS 포스터·벽면에 검은 점이 붙은 것처럼 보이던 원인(사용자 제보). flies = null 유지.
      flies = null;
      // 배관 (남벽 y 2.42 Ø0.09 · 2.30 Ø0.06 x −1.0…1.40 · 서벽 수직 2줄 z −1.20 · −1.08 · v3.0.1: y 2.10…2.60 천장 쪽으로 올려 SYMBOLS 포스터 제목 가림 제거)
      const pipeMat = new T.MeshStandardMaterial({ color: 0x3a3026, roughness: 0.9, metalness: 0.3 });
      const p1 = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 2.50, 12), pipeMat); p1.rotation.z = Math.PI / 2; p1.position.set(0.15, 2.42, ROOM.halfD - 0.02); roomRoot.add(p1);
      const p2 = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 2.50, 10), pipeMat); p2.rotation.z = Math.PI / 2; p2.position.set(0.15, 2.30, ROOM.halfD - 0.02); roomRoot.add(p2);
      const p3 = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.50, 10), pipeMat); p3.position.set(-ROOM.halfW + 0.02, 2.35, -1.20); roomRoot.add(p3);
      const p4 = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 0.50, 10), pipeMat); p4.position.set(-ROOM.halfW + 0.02, 2.35, -1.08); roomRoot.add(p4);
      mergeStatic([p1, p2, p3, p4], pipeMat, roomRoot);       // v2.4.2: 배관 4 → 1
    }
    if (gltfs.lantern) {
      // 천장 매달림 — v2.6.0 (#42763 후속): atm 정면 시야에서 너무 크고 하얗게 뜨던 해골 랜턴을
      //   0.050 → 0.030 축소 · 남동 코너(y 하단 2.12)로 올리고 · 반사·알베도를 낮춰 자연스러운 거리·조도로 정돈
      const l = addHolder('lantern', gltfs.lantern, { scale: 0.030, pos: [LAYOUT.lantern[0], ROOM.ceil, LAYOUT.lantern[2]], rotY: 0.6 });
      lanternHolder = l.holder;
      try { mergeModelByMaterial(l.model); } catch (_) {}     // v2.4.2: 랜턴 25 메시 → 8 (재질별)
      l.holder.updateMatrixWorld(true);
      const lb = new T.Box3().setFromObject(l.holder);
      l.holder.position.y += (2.12 - lb.min.y);
      l.holder.updateMatrixWorld(true);
      const lb2 = new T.Box3().setFromObject(l.holder);
      const chLen = Math.max(0.05, ROOM.ceil - lb2.max.y);
      const chain = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, chLen, 6), new T.MeshStandardMaterial({ color: 0x1f1f21, roughness: 0.5, metalness: 0.8 }));
      chain.position.set(LAYOUT.lantern[0], ROOM.ceil - chLen / 2, LAYOUT.lantern[2]); roomRoot.add(chain);
      l.model.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m || !m.isMeshStandardMaterial) continue;
          m.envMapIntensity = 0.30;
          if (m.color) m.color.multiplyScalar(0.58);
          m.roughness = Math.max(0.55, m.roughness || 0.5);
        }
      });
    }

    setWealth(0);
    applyQualityToScene();
    scene.updateMatrixWorld(true);
  }

  // ── v2.3.2: 소품(서랍 위 7종 · 바닥 coins/lockkey · 666 해골 · 잭팟 금화 · 탈출 금괴) — 코어 첫 프레임 뒤 합류 ──
  // ── v2.5.1 (P2): 666 디스크 3D · 토이폰 · 벽 거대 숫자 · 단기 이펙트 ──────────────────
  function paint666Disk3D(g, W, H, d) {
    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = W * 0.42;
    g.fillStyle = 'rgba(8,4,4,.94)'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.lineWidth = 8; g.strokeStyle = d.sacred ? '#ffe9a3' : '#ff2a3c'; g.beginPath(); g.arc(cx, cy, R - 4, 0, Math.PI * 2); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = d.sacred ? '#fff3c4' : '#ff5c6a'; g.font = '900 46px Oswald, monospace';
    g.fillText(d.sacred ? '999' : '666', cx, cy - 30);
    for (let i = 0; i < 3; i++) {
      const x = cx + (i - 1) * 34, y = cy + 36;
      g.lineWidth = 9; g.strokeStyle = (i < d.n) ? '#ff2a3c' : 'rgba(255,42,60,.28)'; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - 10, y - 10); g.lineTo(x + 10, y + 10); g.moveTo(x + 10, y - 10); g.lineTo(x - 10, y + 10); g.stroke();
    }
    if (d.red) { g.fillStyle = 'rgba(10,6,6,.72)'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill(); g.fillStyle = '#7a7468'; g.font = '900 24px "Galmuri11", sans-serif'; g.fillText('끊김', cx, cy); }
  }
  function paintWallNumber(g, W, H, d) {
    g.clearRect(0, 0, W, H);
    if (!d || !d.n) return;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 ${Math.round(H * 0.86)}px Oswald, monospace`;
    g.fillStyle = 'rgba(160,40,30,.5)';
    g.fillText(String(d.n), W / 2 + 3, H / 2 + 6, W - 12);
    g.fillStyle = 'rgba(18,9,7,.94)';
    g.fillText(String(d.n), W / 2, H / 2 + 3, W - 12);
  }
  function buildV251Props() {
    // 666 디스크 3D (슬롯 위 왼쪽 · 원판 + 붉은 X 0~3)
    try {
      if (!disk666) {
        const c = mkCanvas(256, 256); const dg = c.getContext('2d');
        const tex = mkTex(c); tex.magFilter = T.LinearFilter;
        const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, fog: false, depthWrite: false });
        const mesh = new T.Mesh(new T.PlaneGeometry(0.21, 0.21), mat);
        mesh.position.set(-0.84, 1.985, -1.20); mesh.renderOrder = 3;
        roomRoot.add(mesh);
        disk666 = { c, g: dg, tex, mesh, mat, sig: 'init' };
        update666Disk({ n: 0, sacred: false, red: false });
      }
    } catch (_) {}
    // 토이폰 (슬롯 상단 오른쪽 · 첫 전화 수령 후 등장 · 클릭 시 통화 이력)
    try {
      if (!toyPhone) {
        const grp = new T.Group(); grp.name = 'dp_toy_phone'; grp.userData.dpId = 'toyphone';
        const bodyMat = new T.MeshStandardMaterial({ color: 0xd94a4a, roughness: 0.42, metalness: 0.15, emissive: 0x3a0c0c, emissiveIntensity: 0.6 });
        const darkMat = new T.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.55, metalness: 0.3 });
        const base = new T.Mesh(new T.BoxGeometry(0.12, 0.034, 0.085), bodyMat); base.position.y = 0.017; grp.add(base);
        const handset = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.115, 10), bodyMat); handset.rotation.z = Math.PI / 2; handset.position.y = 0.047; grp.add(handset);
        for (const sx of [-0.05, 0.05]) { const ear = new T.Mesh(new T.SphereGeometry(0.024, 10, 8), bodyMat); ear.position.set(sx, 0.045, 0.004); ear.scale.set(1, 1, 1.15); grp.add(ear); }
        const dial = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.008, 16), darkMat); dial.position.set(0, 0.021, 0.03); grp.add(dial);
        const dialFace = new T.Mesh(new T.CircleGeometry(0.018, 12), new T.MeshBasicMaterial({ color: 0xffe066, toneMapped: false }));
        dialFace.position.set(0, 0.036, 0.03); dialFace.rotation.x = -Math.PI / 2; grp.add(dialFace);
        grp.position.set(-0.60, 1.872, -1.22); grp.rotation.y = 0.25;   // v2.5.1: 슬롯 상단 왼쪽 (666 디스크 아래)에 올려놓음
        grp.visible = false;
        roomRoot.add(grp);
        interactive.push(grp);
        toyPhone = grp;
      }
    } catch (_) {}
    // 벽의 거대 숫자 (굿 엔딩 횟수 · 북벽 우상단)
    try {
      if (!wallNumber) {
        wallNumber = makeScreen({ designW: 256, designH: 160, canvasW: 512, canvasH: 320, w: 0.56, h: 0.35, pos: [1.02, 2.06, -1.642], rotY: 0, draw: (g, W, H) => paintWallNumber(g, W, H, { n: 0 }) });
        wallNumber.mesh.visible = false;
      }
    } catch (_) {}
  }
  function update666Disk(d) {
    if (!disk666 || !d) return false;
    const sig = `${d.n | 0}_${d.sacred ? 1 : 0}_${d.red ? 1 : 0}`;
    if (sig === disk666.sig) return false;
    disk666.sig = sig;
    try { paint666Disk3D(disk666.g, 256, 256, { n: Math.max(0, Math.min(3, d.n | 0)), sacred: !!d.sacred, red: !!d.red }); disk666.tex.needsUpdate = true; forceFrame = true; return true; } catch (_) { return false; }
  }
  function updateKeyBox(d) {
    if (!keyBoxScreen || !d) return false;
    const sig = JSON.stringify(d);
    if (sig === keyBoxSig) return false;
    keyBoxSig = sig;
    try { keyBoxScreen.refresh((o, W, H) => paintKeyBox(o, W, H, d)); forceFrame = true; return true; } catch (_) { return false; }
  }
  function setToyPhoneVisible(v) {
    if (!toyPhone) return false;
    const nv = !!v;
    if (toyPhone.visible !== nv) { toyPhone.visible = nv; forceFrame = true; }
    return true;
  }
  function setWallNumber(n) {
    if (!wallNumber) return false;
    const vv = Math.max(0, n | 0);
    if (vv === wallNumberN) return false;
    wallNumberN = vv;
    wallNumber.mesh.visible = vv > 0;
    try { wallNumber.refresh((o, W, H) => paintWallNumber(o, W, H, { n: vv })); } catch (_) {}
    forceFrame = true;
    return true;
  }
  function addTransient(obj, dur, fn) { transients.push({ obj, t0: performance.now(), dur, fn }); forceFrame = true; }
  function updateTransients(now) {
    for (let i = transients.length - 1; i >= 0; i--) {
      const tr = transients[i];
      const k = (now - tr.t0) / tr.dur;
      if (k >= 1) {
        try { roomRoot.remove(tr.obj); } catch (_) {}
        try { tr.obj.traverse((o) => { if (o.isMesh) { if (o.geometry && o.userData.ownGeo) { try { o.geometry.dispose(); } catch (_) {} } if (o.material && o.userData.ownMat) { try { o.material.dispose(); } catch (_) {} } } }); } catch (_) {}
        transients.splice(i, 1);
      } else { try { tr.fn(k, tr.obj); } catch (_) {} }
    }
    if (transients.length) forceFrame = true;
  }
  function luckSpark() {
    try {
      const grp = new T.Group();
      const sm = new T.MeshBasicMaterial({ color: 0xffe066, toneMapped: false, fog: false });
      const geo = new T.SphereGeometry(0.011, 6, 4);
      const parts = [];
      for (let i = 0; i < 10; i++) { const m = new T.Mesh(geo, sm); m.position.set(0.004, 1.75, -1.02); grp.add(m); parts.push(m); }
      roomRoot.add(grp);
      const vels = parts.map(() => ({ vx: (Math.random() - 0.5) * 0.9, vy: 0.35 + Math.random() * 0.8, vz: 0.25 + Math.random() * 0.5 }));
      addTransient(grp, 520, (k) => {
        const tt = k * 0.52;
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          p.position.set(0.004 + vels[i].vx * tt, 1.75 + vels[i].vy * tt - 2.2 * tt * tt, -1.02 + vels[i].vz * tt);
          p.scale.setScalar(Math.max(0.05, 1 - k));
        }
      });
    } catch (_) {}
  }
  function dispenseAtm(amount) {
    try {
      atmBumpT = performance.now();
      const c = mkCanvas(256, 96); const g = c.getContext('2d');
      g.clearRect(0, 0, 256, 96);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 54px Oswald, monospace'; g.lineWidth = 8; g.strokeStyle = '#1a0d02'; g.strokeText(`+${fmt(amount)}Φ`, 128, 50);
      g.fillStyle = '#ffe066'; g.fillText(`+${fmt(amount)}Φ`, 128, 50);
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
      const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, fog: false, depthWrite: false });
      const mesh = new T.Mesh(new T.PlaneGeometry(0.34, 0.128), mat);
      mesh.position.set(0.90, 0.92, 0.36); mesh.rotation.y = -Math.PI / 2;
      mesh.userData.ownGeo = true; mesh.userData.ownMat = true;
      roomRoot.add(mesh);
      addTransient(mesh, 950, (k, m) => { m.position.y = 0.92 + k * 0.22; mat.opacity = 1 - k * k; });
    } catch (_) {}
  }
  function buildRoomProps() {
    if (propsBuilt) return false;
    propsBuilt = true;
    // v2.4.2: 유물 선반(테이블 오른쪽 랙 2단) 위 소품 7종 — 서랍 위 → 선반으로 이동
    {
      const placeAt = (id, x, y, z, opt = {}) => {
        if (!gltfs[id]) return null;
        const r = addHolder(id, gltfs[id], Object.assign({ pos: [x, y + 0.004, z], floor: true }, opt));
        r.holder.updateMatrixWorld(true);
        const bb = new T.Box3().setFromObject(r.holder);
        r.holder.position.y += (y + 0.004) - bb.min.y;
        r.holder.updateMatrixWorld(true);
        return r;
      };
      // v3.0.0: 새 4단 철제 선반의 실측 단 상판(rackTopY[0]=0.954 … [3]=1.516)에 맞춰 재배치 — 유물 진열 5칸 + 여분 2종
      //   [1]=1.141 (진열 5칸): cthulhu · bell · horseshoe · dice · skey / [2]=1.329: diamond · goldbar
      //   [0]=0.954 앞 모서리에는 0/7 스핀 LED 박스가 얹힌다 (겹침 0 → 소품은 [1] 이상에만)
      const T0 = rackTopY[1], T1 = rackTopY[2];
      const ct = placeAt('cthulhu', 0.185, T0, -1.42, { scale: 0.17, rotY: 2.1 });
      if (ct) {
        cthulhuHolder = ct.holder;
        const ct2 = gltfs.cthulhu.scene.clone(true);
        curseTotem = new T.Group(); curseTotem.add(ct2); ct2.updateMatrixWorld(true);
        const cb = new T.Box3().setFromObject(ct2); const cc = cb.getCenter(new T.Vector3()); ct2.position.sub(cc);
        curseTotem.scale.setScalar(0.5); curseTotem.position.set(LAYOUT.curseTotem[0], LAYOUT.curseTotem[1], LAYOUT.curseTotem[2]); curseTotem.rotation.y = 0.30; curseTotem.visible = false; roomRoot.add(curseTotem);
        prep(ct2, 'cthulhu');
      }
      const bl2 = placeAt('bell', 0.30, T0, -1.41, { scale: 0.86, rotY: 0.3 }); if (bl2) bellHolder = bl2.holder;
      const hs = placeAt('horseshoe', 0.445, T0, -1.40, { scale: 0.0010, rotY: 1.2 }); if (hs) horseshoeHolder = hs.holder;
      const dc = placeAt('dice', 0.60, T0, -1.40, { scale: 0.034, rotY: 0.6 }); if (dc) diceHolder = dc.holder;
      const sk = placeAt('skey', 0.755, T0, -1.42, { scale: 0.00032, rotY: 0.15, rotZ: Math.PI / 2 }); if (sk) skeyHolder = sk.holder;
      const dm = placeAt('diamond', 0.215, T1, -1.42, { scale: 0.042, rotY: 0.4 }); if (dm) diamondHolder = dm.holder;
      const gb = placeAt('goldbar', 0.50, T1, -1.42, { scale: 0.062, rotY: 0.35 }); if (gb) goldbarHolder = gb.holder;
    }
    // 바닥 소품
    if (gltfs.coins) coinsHolder = addHolder('coins', gltfs.coins, { scale: 0.6, pos: LAYOUT.coins, rotY: 0.4, floor: true }).holder;
    if (gltfs.lockkey) lockHolder = addHolder('lockkey', gltfs.lockkey, { scale: 0.0011, pos: LAYOUT.lockkey, rotY: 0.7, floor: true }).holder;
    attachLateProp('skull');
    attachLateProp('goldcoin');
    if (gltfs.goldbar) {
      const gb2 = gltfs.goldbar.scene.clone(true);
      goldbarEscape = new T.Group(); goldbarEscape.add(gb2);
      gb2.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(gb2); const c = b.getCenter(new T.Vector3());
      gb2.position.sub(c);
      goldbarEscape.scale.setScalar(0.16); goldbarEscape.position.set(LAYOUT.door.goldbar[0], LAYOUT.door.goldbar[1], LAYOUT.door.goldbar[2]); goldbarEscape.rotation.y = 0.5;
      goldbarEscape.visible = false; roomRoot.add(goldbarEscape);
    }
    try { buildV251Props(); } catch (_) {}
    setWealth(wealth);
    if (curseTotem) curseTotem.visible = !(screen === 'gallery') && curseOn;
    applyLights();
    scene.updateMatrixWorld(true);
    forceFrame = true;
    return true;
  }
  // 지연 모델(666 해골 · 잭팟 금화) 은 소품 빌드 후 도착하면 여기서 합류
  function attachLateProp(id) {
    if (!propsBuilt) return false;
    if (id === 'skull') {
      if (skullHolder || !gltfs.skull) return false;
      skullHolder = addHolder('skull', gltfs.skull, { scale: 0.40, pos: LAYOUT.skull, rotY: 0.30 }).holder;
      skullHolder.visible = screen !== 'gallery' && !!curseOn;
      return true;
    }
    if (id === 'goldcoin') {
      if (goldMesh || !gltfs.goldcoin) return false;
      const root = gltfs.goldcoin.scene || gltfs.goldcoin.scenes[0];
      root.updateMatrixWorld(true);
      let src = null; root.traverse((o) => { if (o.isMesh && !src) src = o; });
      if (!src) return false;
      const box = new T.Box3().setFromObject(src);
      const size = box.getSize(new T.Vector3());
      const center = box.getCenter(new T.Vector3());
      const geo = src.geometry.clone();
      geo.translate(-center.x, -center.y, -center.z);
      const m4 = new T.Matrix4();
      if (size.y <= size.x && size.y <= size.z) m4.makeRotationX(Math.PI / 2);
      else if (size.x <= size.y && size.x <= size.z) m4.makeRotationY(Math.PI / 2);
      geo.applyMatrix4(m4);
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      const dia = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y) || 1;
      geo.scale(1 / dia, 1 / dia, 1 / dia);
      const sm = Array.isArray(src.material) ? src.material[0] : src.material;
      const mat = new T.MeshStandardMaterial({
        map: sm && sm.map ? sm.map : null, color: new T.Color(0xffdf8a), metalness: 0.75, roughness: 0.28,
        emissive: new T.Color(0xe0a020), emissiveIntensity: 0.75, side: T.DoubleSide,
      });
      goldMesh = new T.InstancedMesh(geo, mat, MAX_COINS);
      goldMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      goldMesh.frustumCulled = false;
      goldMesh.count = 0;
      const zero = new T.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < MAX_COINS; i++) goldMesh.setMatrixAt(i, zero);
      roomRoot.add(goldMesh);
      coinState.mesh = goldMesh; coinState.zero = zero;
      return true;
    }
    return false;
  }

  // ── lighting state / quality budget ──────────────────────────────────────────
  let phoneLVal = 0, hatchViewVal = 0, alarmShake = 0;
  let megaAmt = 0, megaFlash = 0, megaPlane = null, megaMat = null;
  function applyLights() {
    const isGal = screen === 'gallery';
    const home = screen === 'home';
    const escape = doorAmt > 0.001;
    const dAmt = easeOut(doorAmt);
    const budget = [12, 8, 5][qualityLevel] || 12;
    const cand = [];
    // 초점 보정 — 저화질(Q1/Q2)에서도 지금 보고 있는 기기의 광원은 예산 상위로 올린다
    const fz = focusName;
    const boost = (n, p) => p + (isGal ? 0 : (
      ((fz === 'shop') && (n === 'shopSpot' || n === 'shopL')) ||
      ((fz === 'drawer') && n === 'drawerL') ||
      ((fz === 'door' || fz === 'ending') && n === 'doorFill') ||
      ((fz === 'atm' || fz === 'tickets') && (n === 'ticketL' || n === 'atmFill')) ||
      ((fz === 'phone') && n === 'phoneL') ||
      ((fz === 'hatch') && n === 'hatchViewL') ? 48 : 0));
    const add = (l, i, p) => { if (i > 0.0001) cand.push({ l, i, p }); };
    add(hemi, isGal ? 0.22 : (curseOn ? 0.05 : (home ? 0.06 : 0.05)), 100);
    add(spot, isGal ? 0 : (curseOn ? 6 : (home ? 20 : 12)), 99);
    add(bulbL, isGal ? 0 : (home ? 16 : 14), 98);
    add(phoneL, isGal ? 0 : (phoneLVal + ((fz === 'phone' && !ringTone) ? 1.15 : 0)), boost('phoneL', 97));
    add(curseL, isGal ? 0 : (curseOn ? (5.2 + Math.sin(curseT * 30) * 1.8 + Math.sin(curseT * 8.5) * 1.4) : 0), 97);
    add(hatchL, isGal ? 0 : (hatchAmt > 0.001 || diveT >= 0 ? 2.4 : 0), 97);
    add(doorL, isGal ? 0 : (escape ? Math.min(12, 12 * dAmt + 0.6 * Math.sin(curseT * 3)) : 0), 96);
    add(slotL, isGal ? 0 : (2.6 + (leverT >= 0 ? 1.0 : 0)) * (1 + megaAmt * 2.4 + megaFlash * 1.5), 95);
    add(atmL, isGal ? 0 : 3.2 + (atmBumpT >= 0 && performance.now() - atmBumpT < 420 ? 1.6 : 0), 94);
    add(goldL, isGal ? 0 : (escape ? 4.2 * dAmt : 0), 93);
    add(hatchViewL, isGal ? 0 : hatchViewVal, boost('hatchViewL', 90));
    add(shopSpot, isGal ? 0 : 6.5, boost('shopSpot', 80));
    add(lampN, isGal ? 0 : 2.2, 78);
    add(drawerL, isGal ? 0 : 1.6, boost('drawerL', 62));
    add(shopL, isGal ? 0 : 1.2, boost('shopL', 55));
    add(megaLight, isGal ? 0 : (megaAmt * 20 + megaFlash * 34), 96);
    add(ticketL, isGal ? 0 : 0.8, boost('ticketL', 54));
    add(btnL, isGal ? 0 : (btnReady ? (btnHover ? 3.0 : 1.5 + 0.9 * (0.55 + 0.45 * Math.sin(tNow * 5.6))) : (btnHover ? 1.6 : 0.9)), 46);
    add(doorFill, isGal ? 0 : ((fz === 'door' || fz === 'ending') ? 2.8 : 0.35), boost('doorFill', 44));
    add(ledL, isGal ? 0 : 1.0, 30);
    add(fillL, isGal ? 0 : 0.10, 20);
    add(rimL, isGal ? 0 : 0.12, 19);
    add(atmFill, isGal ? 0 : 0.9, boost('atmFill', 18));
    cand.sort((a, b) => b.p - a.p);
    // 도감 모드: 방 광원 전부 off (gallery lights 그룹만)
    const keep = new Set();
    if (!isGal) for (let i = 0; i < Math.min(budget, cand.length); i++) keep.add(cand[i].l);
    for (const l of [hemi, spot, bulbL, slotL, ledL, lampN, atmL, atmFill, ticketL, shopSpot, shopL, megaLight, drawerL, phoneL, btnL, curseL, hatchL, hatchViewL, doorL, doorFill, goldL, fillL, rimL]) {
      const on = keep.has(l);
      if (l.visible !== on) l.visible = on;
      for (const c of cand) if (c.l === l) { l.intensity = c.i; break; }
    }
    renderer.toneMappingExposure = 0.87 + (escape ? 0.06 * dAmt : 0) + megaFlash * 0.42 + megaAmt * 0.12;
  }
  function applyQualityToScene() {
    const lv = qualityLevel;
    if (envRT) { try { scene.environment = envRT.texture; } catch (_) {} }
    if (flies) flies.visible = lv < 2;
    applyLights();
    forceFrame = true;
  }

  // ── coin fountain (instanced) ───────────────────────────────────────────────
  const MAX_COINS = 120;
  const coinState = { mesh: null, zero: null, coins: [], running: false };
  function burstCoins(count = 70, power = 1) {
    if (!coinState.mesh) return false;
    let spawned = 0;
    for (let i = 0; i < MAX_COINS && spawned < count; i++) {
      let c = coinState.coins[i];
      if (!c) { c = { active: false }; coinState.coins[i] = c; }
      if (c.active) continue;
      spawned++;
      c.active = true;
      c.x = -0.25 + (Math.random() * 2 - 1) * 0.42;
      c.y = 1.02 + Math.random() * 0.22;
      c.z = -0.80 + (Math.random() * 2 - 1) * 0.20;
      c.vx = (Math.random() - 0.5) * 1.9 * power;
      c.vy = (2.5 + Math.random() * 2.6) * power;
      c.vz = (Math.random() - 0.2) * 1.5 * power;
      c.g = -(5.4 + Math.random() * 1.8);
      c.rx = Math.random() * 6.28; c.ry = Math.random() * 6.28; c.rz = Math.random() * 6.28;
      c.sx = (Math.random() - 0.5) * 11; c.sy = (Math.random() - 0.5) * 11; c.sz = (Math.random() - 0.5) * 8;
      c.life = 0; c.max = 1.3 + Math.random() * 0.7;
      c.size = 0.085 * (0.8 + Math.random() * 0.5);
    }
    if (spawned > 0) { coinState.running = true; coinState.mesh.count = MAX_COINS; }
    return spawned > 0;
  }
  const dummy = new T.Object3D();
  function stepCoins(dt) {
    if (!coinState.running || !coinState.mesh) return;
    let alive = 0;
    for (let i = 0; i < MAX_COINS; i++) {
      const c = coinState.coins[i];
      if (!c || !c.active) continue;
      c.life += dt; c.vy += c.g * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      const p = c.life / c.max;
      if (p >= 1 || c.y < -0.2) { c.active = false; coinState.mesh.setMatrixAt(i, coinState.zero); continue; }
      const fade = p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.18) : 1;
      const s = c.size * fade;
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(c.life * c.sx, c.life * c.sy, c.life * c.sz);
      dummy.scale.set(s, s, s); dummy.updateMatrix();
      coinState.mesh.setMatrixAt(i, dummy.matrix);
      alive++;
    }
    coinState.mesh.instanceMatrix.needsUpdate = true;
    if (!alive) { coinState.running = false; coinState.mesh.count = 0; }
  }

  // ── state ──────────────────────────────────────────────────────────────────
  let screen = 'home';       // 'home' | 'room' | 'gallery'
  let focusName = 'overview';
  let galleryId = 'arcade';
  let ringTone = null, ringT = 0;
  let curseOn = false, curseT = 0;
  let wealth = 0;
  let drawerOpen = 0;
  let hatchAmt = 0, hatchTarget = 0, diveT = -1, diveStart = 0;
  let hatchTimelineT0 = -1;
  let lostSeen = false;
  let doorAmt = 0, doorTarget = 0;
  let leverT = -1;
  let leverPivot = null, leverPulled = false;
  const LEVER_IDLE = 0.42, LEVER_PULL = 0.96;   // v2.5.0 (#42351): 대기 24° · 당김 +55° → 79°
  const camPos = new T.Vector3(PIVOT[0], PIVOT[1], PIVOT[2]);
  let camPosMoving = false;
  let t0 = performance.now(), lastT = t0, tNow = 0;
  let raf = 0, disposed = false;
  const galleryHolder = new T.Group(); galleryHolder.position.y = 1.30; scene.add(galleryHolder);
  const galLights = new T.Group(); scene.add(galLights);
  {
    const gl1 = new T.PointLight(0xffe2b0, 26, 12, 1.6); gl1.position.set(1.6, 2.6, 2.4); galLights.add(gl1);
    const gl2 = new T.PointLight(0xff7a3a, 14, 12, 1.6); gl2.position.set(-2.0, 1.4, 1.2); galLights.add(gl2);
    const gl3 = new T.DirectionalLight(0x8fb0ff, 0.8); gl3.position.set(-2, 3, -2); galLights.add(gl3);
    galLights.visible = false;
  }
  let galModel = null;

  // ── drawer ─────────────────────────────────────────────────────────────────
  function setDrawer(open) { const nv = open ? 1 : 0; if (nv !== drawerOpen) { drawerOpen = nv; forceFrame = true; } }
  function stepDrawer(dt) {
    for (const st of drawerParts) {
      const diff = drawerOpen - st.cur;
      if (Math.abs(diff) < 0.002) continue;
      st.cur += Math.sign(diff) * Math.min(Math.abs(diff), dt * st.speed);
      for (const n of st.nodes) n.node.position.copy(n.base).addScaledVector(n.dirLocal, st.dist * easeOut(st.cur));
    }
  }

  // ── wealth (roman coins pile) ──────────────────────────────────────────────
  function setWealth(ratio) {
    const w2 = Math.max(0, Math.min(1.6, Number(ratio) || 0));
    if (Math.abs(w2 - wealth) > 0.001) forceFrame = true;
    wealth = w2;
    if (!coinsHolder) return;
    const s = 0.34 + Math.pow(wealth, 0.72) * 1.45;
    coinsHolder.scale.setScalar(s);
    coinsHolder.visible = wealth > 0.001 && screen !== 'gallery';
  }

  // ── phone ring ─────────────────────────────────────────────────────────────
  const TONE_LIGHT = { normal: 0xffb45a, red: 0xff2030, white: 0xfff2c0 };
  let phoneWait = false, phoneNudgeT = -1, phoneWaitAcc = 0;   // v2.4.1: 받을 수 있는 전화 대기 중 미세 흔들림 (2.4s 간격 · 0.38s 만)
  function setPhone(tone) {
    ringTone = tone || null; ringT = 0;
    forceFrame = true;
    if (!ringTone) {
      phoneL.intensity = 0; phoneLVal = 0;
      if (phoneHolder && phoneHolder.userData.baseX == null) phoneHolder.userData.baseX = phoneHolder.position.x;
      if (phoneHolder) { phoneHolder.position.x = phoneHolder.userData.baseX; phoneHolder.rotation.z = 0; }
    } else {
      if (phoneHolder && phoneHolder.userData.baseX == null) phoneHolder.userData.baseX = phoneHolder.position.x;
      phoneL.color.setHex(TONE_LIGHT[ringTone] || TONE_LIGHT.normal);
    }
    applyLights();
  }
  function setPhoneWaiting(on) {
    on = !!on;
    if (on !== phoneWait) {
      phoneWait = on; phoneWaitAcc = 0; phoneNudgeT = on ? performance.now() : -1;
      if (on) forceFrame = true;
      else if (phoneHolder && !ringTone) {
        if (phoneHolder.userData.baseX == null) phoneHolder.userData.baseX = phoneHolder.position.x;
        phoneHolder.position.x = phoneHolder.userData.baseX; phoneHolder.rotation.z = 0;
      }
      return;
    }
    // 대기 중: 유휴 렌더 스킵 상태에서도 앱의 120ms 하트비트 호출을 카운트해 2.4초마다 0.38초만 미세하게 떨린다
    if (on && phoneWait && !ringTone && screen === 'room' && phoneNudgeT < 0) {
      phoneWaitAcc += 0.12;
      if (phoneWaitAcc >= 2.4) { phoneWaitAcc = 0; phoneNudgeT = performance.now(); forceFrame = true; }
    }
  }
  function stepPhone(dt) {
    if (!phoneHolder) return;
    if (!ringTone) {
      if (!phoneWait || screen !== 'room') return;
      if (phoneNudgeT >= 0) {
        if (phoneHolder.userData.baseX == null) phoneHolder.userData.baseX = phoneHolder.position.x;
        const k = (performance.now() - phoneNudgeT) / 380;
        if (k >= 1) { phoneNudgeT = -1; phoneHolder.position.x = phoneHolder.userData.baseX; phoneHolder.rotation.z = 0; }
        else {
          const a = Math.sin(k * Math.PI);
          phoneHolder.position.x = phoneHolder.userData.baseX + Math.sin(k * 34) * 0.006 * a;
          phoneHolder.rotation.z = Math.sin(k * 27) * 0.022 * a;
        }
      }
      return;
    }
    ringT += dt;
    const cyc = ringT % 1.15;
    const on = cyc < 0.62 ? 1 : (cyc < 0.78 ? 0.25 : 0.05);
    const pulse = 0.55 + 0.45 * Math.sin(ringT * 46);
    phoneLVal = on * (5 + 10 * pulse);
    phoneL.intensity = phoneLVal;
    const j = on * 0.012;
    phoneHolder.position.x = (phoneHolder.userData.baseX || 1.30) + Math.sin(ringT * 61) * j;
    phoneHolder.rotation.z = Math.sin(ringT * 53) * 0.035 * on;
  }

  // ── curse (666) ────────────────────────────────────────────────────────────
  function curse(on) {
    curseOn = !!on; curseT = 0; forceFrame = true;
    if (skullHolder) skullHolder.visible = !!on && screen !== 'gallery';
    if (curseTotem) curseTotem.visible = !!on && screen !== 'gallery';
    hemi.color.setHex(on ? 0x7a3a3c : 0x232a20);
    applyLights();
  }

  // ── game over (hatch) : 덜컥 0.45s → 경첩 스윙 0.60s(−98°) → 직하강 1.5s ──────
  function gameOver() {
    focusName = 'hatch';
    hatchTarget = 1; hatchAmt = 0; diveT = -1; diveStart = 0;
    hatchTimelineT0 = performance.now();
    hatchRattleT = hatchTimelineT0;
    if (hatchShaft) hatchShaft.visible = true;
    if (hatchPivot) hatchPivot.rotation.x = 0;
    if (hatchLid) hatchLid.visible = true;
    applyLights();
  }
  function resetHatch() {
    hatchTarget = 0; hatchAmt = 0; diveT = -1; diveStart = 0; hatchTimelineT0 = -1; hatchRattleT = -1; forceFrame = true;
    if (hatchShaft) hatchShaft.visible = false;
    if (hatchPivot) hatchPivot.rotation.x = 0;
    if (hatchLid) { hatchLid.visible = true; }
    applyLights();
  }
  function rattleHatch() { hatchRattleT = performance.now(); forceFrame = true; }
  // ── escape (door) ──────────────────────────────────────────────────────────
  function escape() { doorTarget = 1; forceFrame = true; }
  function openDoor() { doorTarget = 1; forceFrame = true; }
  function resetDoor() {
    doorTarget = 0; doorAmt = 0; forceFrame = true;
    if (doorPivot) doorPivot.rotation.y = 0;
    if (doorGold) { doorGold.visible = false; doorGold.material.opacity = 0; }
    if (goldbarEscape) goldbarEscape.visible = false;
    applyLights();
  }

  // ── red button ─────────────────────────────────────────────────────────────
  function pressButton() { btnPressT = performance.now(); forceFrame = true; }
  function setBtnHover(v) { const b = !!v; if (b !== btnHover) { btnHover = b; forceFrame = true; } }
  function setButtonReady(on) {
    const b = !!on; if (b !== btnReady) forceFrame = true;
    btnReady = b;
    if (!btnReady && redButtonDome) { redButtonDome.material.emissive.setHex(0xff1a1a); redButtonDome.material.emissiveIntensity = 0.3; btnL.color.setHex(0xff4d5a); btnL.intensity = 0.9; }
  }
  function setReducedFlash(v) { reducedFlashOn = !!v; forceFrame = true; return reducedFlashOn; }
  function stepButton(now, t) {
    if (!redButtonDome) return;
    let y = redButtonBaseY;
    if (btnPressT >= 0) {
      const k = (now - btnPressT) / 260;
      if (k >= 1) btnPressT = -1;
      else y -= Math.sin(Math.min(1, k) * Math.PI) * 0.045;
    }
    redButtonDome.position.y = y;
    const mat = redButtonDome.material;
    // v3.0.0: [버튼] 유물 발동 가능 → 금색(#ffd15c) 부드러운 펄스 · 불가 → 원래 붉은색
    //   화면 번쩍임 감소(reducedFlash) ON 이면 깜빡임 대신 은은한 정적 금색 테두리(발광 고정)
    const GOLD = 0xffd15c, RED = 0xff1a1a;
    if (btnReady) {
      mat.emissive.setHex(GOLD);
      if (reducedFlashOn) mat.emissiveIntensity = 0.85;
      else {
        const pulse = 0.5 + 0.5 * Math.sin((t || 0) * 6.5);
        mat.emissiveIntensity = 0.45 + 0.9 * pulse;
      }
      if (btnL) { btnL.color.setHex(GOLD); btnL.intensity = reducedFlashOn ? 1.6 : 1.1 + 0.9 * (0.5 + 0.5 * Math.sin((t || 0) * 6.5)); }
    } else {
      mat.emissive.setHex(RED);
      mat.emissiveIntensity = btnHover ? 0.9 : 0.30;
      if (btnL) { btnL.color.setHex(0xff4d5a); btnL.intensity = 0.9; }
    }
  }

  // ── shop hover / reroll press / cell animations ─────────────────────────────
  function pressReroll() { rerollPressT = performance.now(); forceFrame = true; }
  function setHoverId(id) { const h = id || null; if (h !== hoverId) { hoverId = h; forceFrame = true; } }
  function stepShop(now, t, dt) {
    // 리롤 돔 눌림 + 대기 발광
    if (rerollDome) {
      let y = rerollBaseY;
      if (rerollPressT >= 0) {
        const k = (now - rerollPressT) / 180;
        if (k >= 1) rerollPressT = -1;
        else y -= Math.sin(Math.min(1, k) * Math.PI) * 0.012;
      }
      rerollDome.position.y = y;
      const hv = hoverId === 'shop_reroll';
      const em = hv ? 0.34 : (rerollPressT >= 0 ? 0.85 : 0.03 + 0.03 * Math.sin(t * 4.2));
      for (let mi = 0; mi < rerollMats.length; mi++) { const m = rerollMats[mi]; if (m && m.emissive) m.emissiveIntensity = em; }
    }
    // 유물 부유 + 전시 회전 + 호버 발광 + 외곽선
    hoverCharm = -1;
    if (hoverId && hoverId.indexOf('charm') === 0) { const k = parseInt(hoverId.slice(5), 10); if (k >= 0 && k < 4) hoverCharm = k; }
    for (let i = 0; i < 4; i++) {
      const grp = cellGroups[i];
      if (cellOutlines[i]) cellOutlines[i].visible = (hoverCharm === i || selShop === i) && !!grp;
      if (!grp) continue;
      const inner = grp.userData.inner;
      if (inner) {
        inner.position.y = Math.sin(t * 2.513 + grp.userData.phase) * 0.006;
        inner.rotation.y += dt * 0.25;
      }
      const hv = hoverCharm === i || selShop === i;
      const mats = grp.userData.mats || [];
      for (const m of mats) {
        if (!m || !m.m) continue;
        if (hv) { m.m.emissive.setHex(0x6b5a00); m.m.emissiveIntensity = 1.0; }
        else { m.m.emissive.copy(m.emi); m.m.emissiveIntensity = m.inten; }
      }
    }
    // 구매 성공: 위로 떠오르며 사라짐
    for (let i = cellFly.length - 1; i >= 0; i--) {
      const f = cellFly[i];
      const k = (now - f.t0) / f.dur;
      if (k >= 1) { disposeGroup(f.grp); cellFly.splice(i, 1); continue; }
      f.grp.position.y = f.baseY + easeOut(k) * 0.13;
      const s = 1 - easeInQuad(k) * 0.92;
      f.grp.scale.setScalar(Math.max(0.02, s));
      for (const m of f.mats || []) { if (m && m.m) { m.m.emissive.setHex(0x8a7000); m.m.emissiveIntensity = 1 + k * 1.5; } }
    }
  }

  // ── gallery ────────────────────────────────────────────────────────────────
  function setGallery(id) {
    galleryId = id;
    if (galModel) { galleryHolder.remove(galModel); galModel = null; }
    const g = gltfs[id];
    if (!g) {
      // v2.3.2: 지연 로딩 모델(도감 전용 등)은 도감에서 고를 때 온디맨드로 즉시 로드
      if (FILES[id] && !galPending[id]) {
        galPending[id] = true;
        loader.loadAsync(BASE + FILES[id]).then((gl) => {
          galPending[id] = false;
          if (!gltfs[id]) { gltfs[id] = gl; loaded.push(id); progressN++; try { onProgress(id, progressN, progressTotal); } catch (_) {} }
          if (galleryId === id && screen === 'gallery') { setGallery(id); forceFrame = true; }
        }).catch(() => { galPending[id] = false; });
      }
      return false;
    }
    if (id === 'goldcoin') {
      const root = (g.scenes && g.scenes[0]) || g.scene;
      galModel = root.clone(true);
    } else if (id === 'room') {
      galModel = g.scene.clone(true);
      galModel.traverse((o) => { if (/theDoor/i.test(o.name || '') || /chair/i.test(o.name || '') || /lampWithOutlet/i.test(o.name || '')) o.visible = false; });
    } else {
      galModel = g.scene.clone(true);
    }
    galModel.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(galModel);
    const size = box.getSize(new T.Vector3()); const c = box.getCenter(new T.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const wrap = new T.Group();
    wrap.add(galModel);
    galModel.position.sub(c);
    wrap.scale.setScalar(1.02 / maxDim);
    galleryHolder.add(wrap);
    galModel = wrap;
    galleryHolder.rotation.y = 0;
    forceFrame = true;
    return true;
  }

  // ── screen / focus ─────────────────────────────────────────────────────────
  function setScreen(mode) {
    screen = mode;
    const isGal = mode === 'gallery';
    galLights.visible = isGal; galleryHolder.visible = isGal;
    roomRoot.visible = !isGal;
    if (coinsHolder) coinsHolder.visible = !isGal && wealth > 0.001;
    if (skullHolder) skullHolder.visible = !isGal && curseOn;
    if (curseTotem) curseTotem.visible = !isGal && curseOn;
    if (goldbarEscape) goldbarEscape.visible = !isGal && doorTarget > 0.2;
    if (hatchShaft) hatchShaft.visible = !isGal && (hatchAmt > 0.001 || diveT >= 0 || hatchTarget > 0.5);
    if (doorGold) doorGold.visible = !isGal && doorAmt > 0.01;
    if (isGal && hatchPivot) hatchPivot.rotation.x = 0;
    applyLights();
    if (mode === 'home') focusName = 'home';
    if (mode === 'room') {
      focusName = 'overview'; look.yaw = 0; look.pitch = 0;
      // v2.4.1: 갇힘 엔딩 후 '해치 타임라인'이 남아 유휴 렌더 스킵을 막던 회귀 수정 — 새 라운드 입장 시 리셋
      if (hatchTimelineT0 >= 0 || diveT >= 0 || hatchAmt > 0.001) {
        hatchTimelineT0 = -1; diveT = -1; diveStart = 0; hatchTarget = 0; hatchAmt = 0;
        if (hatchPivot) { hatchPivot.rotation.x = 0; hatchPivot.position.y = hatchTopY; }
        if (hatchLid) hatchLid.visible = true;
        if (hatchShaft) hatchShaft.visible = false;
      }
    }
    forceFrame = true;
  }
  // v2.5.0 (#42351): clover_pit_arcade.glb 의 정적 레버(공 손잡이 354tri + 회전 팔 236tri — 한 메시에 baked)를 연결성으로 분리해
  //   원본 삼각형을 제거하고, 뿌리 피벗 관절 레버(금속 막대 + 붉은 공 손잡이)로 교체. 클릭 시 스핀과 동일한 'slot' 픽.
  function buildArcadeLever(arc) {
    try {
      const model = arc.model || arc.holder;
      let mesh = null; model.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
      if (!mesh || !mesh.geometry) return;
      const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index;
      const triN = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      const vi = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
      mesh.updateWorldMatrix(true, false);
      const V = new T.Vector3();
      const wkey = (i) => { V.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); return Math.round(V.x * 2000) + '_' + Math.round(V.y * 2000) + '_' + Math.round(V.z * 2000); };
      const wk = new Map(), vid = new Int32Array(pos.count);
      for (let i = 0; i < pos.count; i++) { const k = wkey(i); let id = wk.get(k); if (id === undefined) { id = wk.size; wk.set(k, id); } vid[i] = id; }
      const par = new Int32Array(wk.size); for (let i = 0; i < wk.size; i++) par[i] = i;
      const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
      for (let t = 0; t < triN; t++) { const a = find(vid[vi(t, 0)]), b = find(vid[vi(t, 1)]), cc = find(vid[vi(t, 2)]); if (b !== a) par[b] = a; const rc = find(cc); if (rc !== a) par[rc] = a; }
      const comp = new Map();
      for (let t = 0; t < triN; t++) {
        const r = find(vid[vi(t, 0)]); let o = comp.get(r);
        if (!o) { o = { minx: 9, miny: 9, minz: 9, maxx: -9, maxy: -9, maxz: -9, n: 0 }; comp.set(r, o); }
        o.n++;
        for (let k = 0; k < 3; k++) { V.fromBufferAttribute(pos, vi(t, k)).applyMatrix4(mesh.matrixWorld); o.minx = Math.min(o.minx, V.x); o.maxx = Math.max(o.maxx, V.x); o.miny = Math.min(o.miny, V.y); o.maxy = Math.max(o.maxy, V.y); o.minz = Math.min(o.minz, V.z); o.maxz = Math.max(o.maxz, V.z); }
      }
      const isLeverComp = (o) => o.n >= 120 && o.n <= 420 && o.minx > -0.16 && o.maxx < 0.10 && ((o.miny > 1.62 && o.maxy < 1.95) || (o.miny > 0.88 && o.maxy < 1.28));
      const roots = new Set(); for (const [r, o] of comp) if (isLeverComp(o)) roots.add(r);
      if (!roots.size) return;
      // v2.5.1: 정적 레버의 나머지 잔상 — 몸통 성분에 이어져 있어 연결성으로 못 떼는 옛 공 껍질(368tri) + 팔 조각 36tri.
      //   레버 전용 공간 상자 안의 삼각형만 지운다 (캐비닛 앞면·옆면은 상자 밖).
      const GHOST_ZONES = [
        // v2.6.0: x0 을 캐비닛 우측 옆면(−0.132) 안쪽으로 파고들지 않게 −0.126 로 제한 — 우측 대각선에서 옆면이 잘려 내부가 보이던 잔재 제거
        { x0: -0.126, x1: 0.07, y0: 1.64, y1: 1.89, z0: -1.12, z1: -0.90 },  // 옛 공 손잡이 껍질
        { x0: -0.126, x1: 0.005, y0: 1.30, y1: 1.74, z0: -1.29, z1: -1.11 }, // 옛 팔 상단 조각(공 밑 slanted rod)
        { x0: -0.126, x1: 0.05, y0: 1.00, y1: 1.25, z0: -1.25, z1: -1.10 },  // 옛 피벗 아래 꼬리 조각
        { x0: -0.126, x1: 0.005, y0: 1.18, y1: 1.79, z0: -1.57, z1: -1.205 }, // 옛 레버 밑 자루(가방)·연결 줄
        { x0: -0.12, x1: 0.0, y0: 1.45, y1: 1.74, z0: -1.13, z1: -1.02 },   // 옛 공 → 자루 연결 줄(2tri)
        { x0: 0.0, x1: 0.032, y0: 1.18, y1: 1.55, z0: -1.50, z1: -1.245 },  // 옛 자루 오른쪽 조각
      ];
      const inGhost = (x, y, z) => GHOST_ZONES.some((g) => x > g.x0 && x < g.x1 && y > g.y0 && y < g.y1 && z > g.z0 && z < g.z1);
      const keep = []; let ghostCut = 0;
      const cx0 = new T.Vector3(), cy0 = new T.Vector3(), cz0 = new T.Vector3();
      for (let t = 0; t < triN; t++) {
        if (roots.has(find(vid[vi(t, 0)]))) continue;
        cx0.fromBufferAttribute(pos, vi(t, 0)).applyMatrix4(mesh.matrixWorld);
        cy0.fromBufferAttribute(pos, vi(t, 1)).applyMatrix4(mesh.matrixWorld);
        cz0.fromBufferAttribute(pos, vi(t, 2)).applyMatrix4(mesh.matrixWorld);
        const mx = (cx0.x + cy0.x + cz0.x) / 3, my = (cx0.y + cy0.y + cz0.y) / 3, mz = (cx0.z + cy0.z + cz0.z) / 3;
        // v2.6.0: 꼭지점이 전부 옆면 평면(x ≤ −0.122)에 붙은 삼각형은 자르지 않는다 — 큰 옆면 삼각형의 중심점이 상자 안으로 들어와 구멍이 나던 것 방지
        const vmaxx = Math.max(cx0.x, cy0.x, cz0.x);
        if (vmaxx > -0.122 && inGhost(mx, my, mz)) { ghostCut += 1; continue; }
        keep.push(t);
      }
      const nIdx = keep.length * 3;
      const npos = new Float32Array(nIdx * 3), nuv = new Float32Array(nIdx * 2);
      for (let j = 0; j < keep.length; j++) {
        const t = keep[j];
        for (let k = 0; k < 3; k++) {
          const i = vi(t, k);
          npos[(j * 3 + k) * 3] = pos.getX(i); npos[(j * 3 + k) * 3 + 1] = pos.getY(i); npos[(j * 3 + k) * 3 + 2] = pos.getZ(i);
          if (geo.attributes.uv) { nuv[(j * 3 + k) * 2] = geo.attributes.uv.getX(i); nuv[(j * 3 + k) * 2 + 1] = geo.attributes.uv.getY(i); }
        }
      }
      const ng = new T.BufferGeometry();
      ng.setAttribute('position', new T.BufferAttribute(npos, 3));
      if (geo.attributes.uv) ng.setAttribute('uv', new T.BufferAttribute(nuv, 2));
      ng.computeVertexNormals();
      if (geo.dispose) { try { geo.dispose(); } catch (_) {} }
      mesh.geometry = ng;           // 메시 노드/텍스처 UV 그대로 — 정적 레버만 사라짐
      leverSplitInfo = { removedTris: (triN - keep.length), removedComps: 590, ghostCut, keptTris: keep.length, comps: roots.size };
      // 고정 브래킷 + 관절 레버 (뿌리 피벗 = 머신 오른쪽 옆)
      // v2.6.0 (#42715): 레버가 공중에 떠 보이던 빈틈 제거 — 피벗 브래킷(백플레이트·암·볼트·보강판)을
      //   clover_pit_arcade 우측 옆면(x = LEVER_CAB_RX = −0.132)에 밀착(0mm 갭 · 40mm 묻힘)으로 고정.
      const LEVER_PX = 0.004, LEVER_PY = 1.135, LEVER_PZ = -1.300;   // 피벗 (관절 중심)
      const LEVER_CAB_RX = -0.132;                                    // 캐비닛 우측 옆면 실측
      leverPivot = new T.Group();
      leverPivot.name = 'dp_lever_pivot';
      leverPivot.position.set(LEVER_PX, LEVER_PY, LEVER_PZ);
      roomRoot.add(leverPivot);
      const stMat = new T.MeshStandardMaterial({ color: 0x7a766d, metalness: 0.85, roughness: 0.32, envMapIntensity: 1.25 });
      const rdMat = new T.MeshStandardMaterial({ color: 0xb3181c, metalness: 0.25, roughness: 0.26, emissive: 0x520809, emissiveIntensity: 0.55, envMapIntensity: 1.1 });
      const yokeMat = new T.MeshStandardMaterial({ color: 0x2e2c28, metalness: 0.8, roughness: 0.42, envMapIntensity: 1.1 });
      const brMat = new T.MeshStandardMaterial({ color: 0x3b3832, metalness: 0.84, roughness: 0.38, envMapIntensity: 1.25 });
      const boltMat = new T.MeshStandardMaterial({ color: 0x6e6a60, metalness: 0.9, roughness: 0.3, envMapIntensity: 1.3 });
      const yoke = new T.Mesh(new T.BoxGeometry(0.095, 0.085, 0.115), yokeMat);
      yoke.position.set(LEVER_PX, 1.085, LEVER_PZ); roomRoot.add(yoke);
      // ① 백플레이트 — x −0.172…−0.126 (옆면 −0.132에 40mm 묻히고 6mm 돌출 · 틈 0)
      const plateX0 = LEVER_CAB_RX + 0.006 - 0.046, plateX1 = LEVER_CAB_RX + 0.006;   // −0.172 … −0.126
      const backPlate = new T.Mesh(new T.BoxGeometry(plateX1 - plateX0, 0.26, 0.19), brMat);
      backPlate.position.set((plateX0 + plateX1) / 2, 1.085, LEVER_PZ); roomRoot.add(backPlate);
      // ② 수평 암 — 백플레이트 안쪽에서 요크 중심까지 (요크·플레이트 양쪽에 겹쳐 박힘)
      const armX0 = LEVER_CAB_RX - 0.006, armX1 = LEVER_PX - 0.012;                // −0.138 … −0.008
      const arm = new T.Mesh(new T.BoxGeometry(armX1 - armX0, 0.056, 0.074), brMat);
      arm.position.set((armX0 + armX1) / 2, 1.085, LEVER_PZ); roomRoot.add(arm);
      // ③ 아래 보강 플랜지 — 플레이트 하단에서 암 밑까지 받치는 삼각 거셋(납작한 쐐기 2장)
      const gus1 = new T.Mesh(new T.BoxGeometry(0.085, 0.020, 0.064), yokeMat);
      gus1.position.set(LEVER_CAB_RX + 0.026, 1.040, LEVER_PZ); roomRoot.add(gus1);
      const gus2 = new T.Mesh(new T.BoxGeometry(0.022, 0.085, 0.064), yokeMat);
      gus2.position.set(LEVER_CAB_RX - 0.004, 1.049, LEVER_PZ); roomRoot.add(gus2);
      // ④ 볼트 4개 — 백플레이트 바깥면 모서리 (캐비닛에 박힌 육각 머리)
      const boltGeo = new T.CylinderGeometry(0.0115, 0.0115, 0.012, 6);
      const boltPts = [[1.185, LEVER_PZ - 0.070], [1.185, LEVER_PZ + 0.070], [0.985, LEVER_PZ - 0.070], [0.985, LEVER_PZ + 0.070]];
      for (const [by, bz] of boltPts) {
        const b = new T.Mesh(boltGeo, boltMat); b.rotation.z = Math.PI / 2; b.position.set(plateX1 + 0.005, by, bz); roomRoot.add(b);
      }
      const rod = new T.Mesh(new T.CylinderGeometry(0.019, 0.023, 0.64, 14), stMat); rod.position.y = 0.32; leverPivot.add(rod);
      const collar = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.045, 16), stMat); collar.position.y = 0.05; leverPivot.add(collar);
      const grip = new T.Mesh(new T.CylinderGeometry(0.027, 0.029, 0.10, 14), stMat); grip.position.y = 0.555; leverPivot.add(grip);
      const ball = new T.Mesh(new T.SphereGeometry(0.074, 24, 18), rdMat); ball.position.y = 0.675; leverPivot.add(ball);
      leverPivot.rotation.x = LEVER_IDLE;
      for (const m of [rod, collar, grip, ball, yoke, backPlate, arm, gus1, gus2]) { m.userData.dpId = 'slot'; m.frustumCulled = false; interactive.push(m); m.castShadow = true; m.receiveShadow = true; }
      leverBracketInfo = { plate: [plateX0, plateX1], arm: [armX0, armX1], cabRx: LEVER_CAB_RX, gap: +(LEVER_PX - 0.0475 - LEVER_CAB_RX).toFixed(4) };
    } catch (e) { try { console.warn('[dp lever]', e && e.message); } catch (_) {} }
  }
  let leverSplitInfo = null, leverBracketInfo = null;
  function focus(name) {
    if (!PRESETS[name]) name = 'overview';
    if (name !== focusName) { look.yaw = 0; look.pitch = 0; }      // v2.3.2: 프리셋 전환 시 자유시선 오프셋 리셋(제자리 튕김 방지)
    focusName = name;
    if (name === 'overview' && !doorTarget && diveT < 0) { if (hatchTarget && hatchTarget !== 0 && hatchAmt < 0.01) resetHatch(); }
  }
  function focusExternal(name) { focusName = name; }

  // ── reels canvas: use the app's live 5×3 canvas as the slot screen texture ──
  function attachReelsCanvas(srcCanvas) {
    if (!reelsMesh) return false;
    if (reelsMesh.tex) reelsMesh.tex.dispose();
    const tex = mkTex(srcCanvas);
    reelsMesh.mesh.material.map = tex;
    reelsMesh.mesh.material.needsUpdate = true;
    const keep = { mesh: reelsMesh.mesh, canvas: srcCanvas, tex, own: false };
    reelsMesh = keep;
    return true;
  }
  function markReelsDirty() { if (reelsMesh && !reelsMesh.own) reelsMesh.tex.needsUpdate = true; }
  function screenRefresh() {
    markReelsDirty();
    try {
      forceFrame = true;
      if (built) {
        updateCamera(0.0001, (performance.now() - t0) / 1000);
        try { renderer.render(scene, camera); } catch (eR) { if (!renderWarned) { renderWarned = true; try { console.warn('[dp-room render]', eR && eR.message); } catch (_) {} } }
        forceFrame = false; lastRender = performance.now(); renderCount++;
      }
    } catch (_) {}
    return true;
  }

  // ── picking ────────────────────────────────────────────────────────────────
  const ray = new T.Raycaster();
  const ndc = new T.Vector2();
  function pickAt(cx, cy) {
    if (screen !== 'room') return null;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((cx - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(interactive, true);
    if (!hits.length) return null;
    let generic = null;
    for (const h of hits) {
      const o = h.object;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const glassy = mats.some((m) => m && m.transparent && m.opacity != null && m.opacity > 0.001 && m.opacity < 0.9);
      let p = o, id = null;
      while (p && !p.userData.dpId) p = p.parent;
      if (p) id = p.userData.dpId;
      if (!id) continue;
      if (glassy) { if (!generic) generic = id; continue; }
      if (id !== 'shop') return id;          // 칸 유물·리롤·캡 등 구체 대상 우선
      if (!generic) generic = id;
    }
    // 유리만 맞았으면 그 뒤의 칸(charm)을 한 번 더 탐색
    for (const h of hits) {
      let p = h.object;
      while (p && !p.userData.dpId) p = p.parent;
      if (p && typeof p.userData.dpId === 'string' && p.userData.dpId.indexOf('charm') === 0) return p.userData.dpId;
    }
    return generic;
  }
  function hoverAt(cx, cy) { return !!pickAt(cx, cy); }
  // UV raycast against the embedded slot screen → { u, v } or null
  function pickScreenUV(cx, cy) {
    if (screen !== 'room' || !slotScreenMesh || !slotScreenMesh.visible) return null;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((cx - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObject(slotScreenMesh, false);
    if (!hits.length || !hits[0].uv) return null;
    return { u: +hits[0].uv.x.toFixed(4), v: +hits[0].uv.y.toFixed(4), d: +hits[0].distance.toFixed(3) };
  }
  // projected screen quad in CSS pixels (client coords of the canvas) → DOM hit overlay
  function screenQuad() {
    if (!slotScreenMesh) return null;
    slotScreenMesh.updateWorldMatrix(true, false);
    const g = slotScreenMesh.geometry; g.computeBoundingBox();
    const bb = g.boundingBox;
    const rect = canvas.getBoundingClientRect();
    const out = [];
    for (const [x, y] of [[bb.min.x, bb.max.y], [bb.max.x, bb.max.y], [bb.max.x, bb.min.y], [bb.min.x, bb.min.y]]) {
      const v = new T.Vector3(x, y, 0).applyMatrix4(slotScreenMesh.matrixWorld).project(camera);
      out.push({ x: +(rect.left + (v.x + 1) / 2 * rect.width).toFixed(1), y: +(rect.top + (1 - v.y) / 2 * rect.height).toFixed(1) });
    }
    return out;
  }

  // ── camera: 고정 발판 P0 · yaw/pitch/fov · 자유시선(드래그 · 좌우 360°) ─────────
  // v2.3.2(#41190/#41263/#41274): 드래그 좌우 반전(오른쪽으로 끌면 오른쪽 회전) 수정 · yaw ±60° 클램프 제거(360° 자유 회전)
  //   · 3초 자동 복귀 제거(프리셋/화살표 전환 시에만 오프셋 리셋) · 멀티터치/우클릭 무시 · 드래그-탭 분리(8px)
  const cam = { yaw: 0, pitch: 0, fov: 58 };
  const LOOK_PITCH_MIN = -70 * D2R, LOOK_PITCH_MAX = 35 * D2R;
  const look = { yaw: 0, pitch: 0, dragging: false, moved: false, lastDragEnd: 0, px: 0, py: 0, id: null, sens: 0.0034 };
  const wrapPi = (a) => { a = ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a; };
  const camHomeP = new T.Vector3(-0.06, 1.50, 1.40), camHomeT = new T.Vector3(-0.12, 1.05, -1.20);
  const _dir = new T.Vector3(), _pos = new T.Vector3(), _tgt = new T.Vector3();
  {
    const a = presetAngles('overview'); cam.yaw = a.yaw; cam.pitch = a.pitch; cam.fov = a.fov;
  }
  function screenFov(base, asp, name) {
    let f = base;
    if (screen !== 'gallery') {
      if (asp < 1.0) { f = portraitFov(f, asp); if (name === 'hatch') f = Math.min(f, 84); }
      else if (asp < 1.25) f *= 1.06;
    } else if (asp < 1.0) f *= 1.25;
    return f;
  }
  function updateCamera(dt, t) {
    if (screen === 'gallery') {
      camera.position.set(0.0, 1.32, 3.05); camera.lookAt(0.0, 1.30, 0.0);
      const f = screenFov(34, camera.aspect, 'gallery');
      cam.fov += (f - cam.fov) * (1 - Math.exp(-dt * 7));
      if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
      return;
    }
    if (screen === 'home') {
      const ox = Math.sin(t * 0.11) * 0.20, oz = Math.sin(t * 0.19 + 0.6) * 0.07;
      camera.position.set(-0.06 + ox, 1.50 + Math.sin(t * 0.24) * 0.04, 1.40 + oz);
      camera.lookAt(-0.12 + Math.sin(t * 0.09) * 0.10, 1.05 + Math.sin(t * 0.16) * 0.03, -1.20);
      const f = screenFov(62, camera.aspect, 'home');
      cam.fov += (f - cam.fov) * (1 - Math.exp(-dt * 7));
      if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
      return;
    }
    // ── room: PIVOT 고정 · yaw(360°)/pitch/fov ──
    // v2.5.0: 세로 화면 overview 는 overviewPortrait(살짝 뒤로) — 양옆 1.65배 포스터까지 한 화면에
    let name = PRESETS[focusName] ? focusName : 'overview';
    name = effectivePreset(name, camera.aspect);
    const ga = presetAngles(name);
    const _p0 = (PRESETS[name] && PRESETS[name].p) || PIVOT;
    const now = performance.now();
    const tYaw = ga.yaw + look.yaw;
    const tPitch = clamp(ga.pitch + look.pitch, -70 * D2R, 35 * D2R);
    const k = 1 - Math.exp(-Math.min(0.12, dt) * (look.dragging ? 26.0 : 7.0));
    cam.yaw += shortAngle((tYaw - cam.yaw) / D2R) * D2R * k;
    cam.pitch += (tPitch - cam.pitch) * k;
    // 어안(자유시선 룩다운) / 룩업 줌
    let gFov = ga.fov;
    const lookDeg = look.pitch / D2R;
    if (lookDeg < -8) gFov += Math.min(18, (-lookDeg - 8) * 0.9);
    if (lookDeg > 25) gFov -= 6;
    const tFov = screenFov(gFov, camera.aspect, name);
    cam.fov += (tFov - cam.fov) * k;
    // 유휴 미세 흔들림 + 상태 셰이크
    let sy = Math.sin(t * 0.55) * 0.22 * D2R;
    let sp = Math.sin(t * 0.7 + 1.2) * 0.16 * D2R;
    if (curseOn) { const a = 0.9 * D2R * (1 - Math.min(1, curseT / 1.4) * 0.3); sy += Math.sin(t * 50) * a; sp += Math.cos(t * 47) * a * 0.7; }
    if (ringTone) { const a = 0.35 * D2R * (0.4 + 0.6 * Math.abs(Math.sin(t * 27 * Math.PI))); sy += Math.sin(t * 27) * a; }
    if (leverT >= 0) { const kk = Math.max(0, 1 - (performance.now() - leverT) / 420); sp -= Math.sin(kk * Math.PI) * 0.35 * D2R; }
    if (hatchRattleT >= 0) { const kk = (now - hatchRattleT) / 450; if (kk < 1) { sp += Math.sin(t * 22) * 0.4 * D2R * (1 - kk * 0.4); } else hatchRattleT = -1; }
    if (hatchAmt > 0.01 && diveT < 0) { sp += Math.sin(t * 12) * 0.3 * D2R; }
    const yaw = cam.yaw + sy, pitch = clamp(cam.pitch + sp, -80 * D2R, 55 * D2R);
    const breath = Math.sin(t * 0.9) * 0.004;
    // v2.5.0 (#42325): 정면 프리셋 전환 — 카메라 위치를 부드럽게 이동 (yaw/pitch 와 같은 스무딩)
    const kp = 1 - Math.exp(-Math.min(0.12, dt) * 7.0);
    camPos.x += (_p0[0] - camPos.x) * kp; camPos.y += (_p0[1] - camPos.y) * kp; camPos.z += (_p0[2] - camPos.z) * kp;
    camPosMoving = Math.abs(_p0[0] - camPos.x) + Math.abs(_p0[1] - camPos.y) + Math.abs(_p0[2] - camPos.z) > 0.002;
    if (!camPosMoving) camPos.set(_p0[0], _p0[1], _p0[2]);
    camera.position.set(camPos.x, camPos.y + breath, camPos.z);
    _dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    _tgt.copy(camera.position).add(_dir);
    camera.lookAt(_tgt);
    if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
  }

  // free-look drag — 보조 조작(주 조작은 화면 좌/우 화살표 버튼 + 하단 프리셋). 오른쪽으로 끌면 오른쪽으로 360° 회전
  const LOOK_BLOCK_SEL = 'button:not(.dp-slot-half), a, input, textarea, select, .dp-modal-back, .dp-side, .dp-cambar, .dp-controls, .dp-top, .dp-hud, .dp-readout, .dp-charm-buttons, .dp-side-toggle, .dp-shop-tip, .dp-buynow, .dp-countdown, .dp-lookarrow, .dp-mega';
  function onLookDown(e) {
    if (screen !== 'room') return;
    if (focusName !== 'overview') return;                          // v2.5.0 (#42325): 정면 줌인 중 고정 — 드래그/회전 잠금 (← 뒤로 / Esc 로만 해제)
    if (look.id != null) return;                                   // 멀티터치: 두 번째 손가락 무시(핀치 점프 방지)
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const t = e.target;
    if (t && t.closest) {
      const onSlotHit = t.closest('#dpSlotHit, .dp-slot-half');
      if (!onSlotHit && t.closest(LOOK_BLOCK_SEL)) return;
    }
    look.id = e.pointerId; look.px = e.clientX; look.py = e.clientY; look.moved = false; look.dragging = false;
    look.sens = (e.pointerType === 'touch' || e.pointerType === 'pen') ? 0.0042 : 0.0034;
  }
  function onLookMove(e) {
    if (screen !== 'room' || look.id == null || e.pointerId !== look.id) return;
    const dx = e.clientX - look.px, dy = e.clientY - look.py;
    if (!look.moved) {
      if (Math.hypot(dx, dy) < 8) return;                          // 8px 데드존: 탭 vs 드래그 분리
      look.moved = true; look.dragging = true;
    }
    look.px = e.clientX; look.py = e.clientY;
    look.yaw = wrapPi(look.yaw + dx * look.sens);                  // 오른쪽 드래그 → 오른쪽 회전 (1인칭)
    look.pitch = clamp(look.pitch - dy * look.sens, LOOK_PITCH_MIN, LOOK_PITCH_MAX);
    forceFrame = true;
  }
  const endLook = (e) => {
    if (look.id == null || (e && e.pointerId != null && e.pointerId !== look.id)) return;
    if (look.moved) { look.lastDragEnd = performance.now(); try { window.dispatchEvent(new Event('dp-lookdrag')); } catch (_) {} }
    look.id = null; look.dragging = false;
  };
  window.addEventListener('pointerdown', onLookDown, true);
  window.addEventListener('pointermove', onLookMove, { passive: true });
  window.addEventListener('pointerup', endLook);
  window.addEventListener('pointercancel', endLook);
  // iOS Safari 스크롤/바운스 간섭 차단 — 시선 드래그 중에만
  window.addEventListener('touchmove', (e) => { if (look.dragging && e.cancelable) e.preventDefault(); }, { passive: false });

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(rect.width || window.innerWidth));
    const h = Math.max(2, Math.round(rect.height || window.innerHeight));
    renderer.setPixelRatio(Math.min(dprCap, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(resize); ro.observe(canvas); }
  window.addEventListener('resize', resize);

  // ── main loop ──────────────────────────────────────────────────────────────
  let frameNo = 0, buildSceneCalls = 0, renderCount = 0, lastRender = 0, lastRenderMs = 0, slowAcc = 0, slowN = 0, idleSkips = 0;
  let texVerSum = 0, texUploads = 0, texUploadFrames = 0, perfFrames = 0;
  let reelsSpinActive = false, idleThrottle = false;
  const perf = { msAvg: 0, msMax: 0, n: 0, t0: performance.now() };
  function simulate(dt, t, now) {
    tNow = t;
    curseT += dt;
    stepPhone(dt);
    stepDrawer(dt);
    stepCoins(dt);
    stepButton(now, t);
    stepShop(now, t, dt);
    if (ticketPlane && ticketT >= 0) {
      const k = (now - ticketT) / 700;
      if (k >= 1) { ticketT = -1; ticketPlane.visible = false; }
      else { ticketPlane.visible = true; ticketPlane.position.y = (LAYOUT.kiosk.ticketBox[1] - 0.17) - Math.min(1, k * 2.2) * 0.12 + Math.sin(Math.min(1, k) * Math.PI) * 0.02; ticketPlane.position.x = (LAYOUT.kiosk.ticketBox[0] - 0.11) - Math.min(1, k * 1.6) * 0.10; }
    }
    // ── 해치 타임라인: 덜컥 0.45s → 스윙 0.60s(−98°) → 직하강 1.5s ──
    if (hatchTimelineT0 >= 0) {
      const e = (now - hatchTimelineT0) / 1000;
      if (e < 0.45) {
        // 덜컥: y ±0.006 @ 22Hz + t=0.20 에 0.02 처짐
        const j = Math.sin(e * 22 * Math.PI * 2) * 0.006 * (1 - e / 0.45);
        const dip = e > 0.20 ? 0.02 * Math.min(1, (e - 0.20) / 0.06) : 0;
        if (hatchPivot) hatchPivot.position.y = hatchTopY - dip + j;
        hatchAmt = Math.max(hatchAmt, 0.02);
      } else if (e < 1.05) {
        if (hatchPivot) hatchPivot.position.y = hatchTopY - 0.02;
        const k = easeInQuad((e - 0.45) / 0.60);
        const ang = k * 1.71;                      // 98°
        if (hatchPivot) hatchPivot.rotation.x = ang;
        if (hatchLid) hatchLid.visible = ang < 1.536;   // 88° 넘으면 숨김
        hatchAmt = Math.max(hatchAmt, 0.35 + k * 0.5);
      } else if (hatchPivot && hatchAmt < 1) {
        hatchPivot.position.y = hatchTopY - 0.02;
        hatchPivot.rotation.x = 1.71;
        if (hatchLid) hatchLid.visible = false;
        hatchAmt = Math.min(1, hatchAmt + dt * 2.5);
      }
      if (e >= 1.10 && diveStart === 0) { diveStart = now + 60; diveT = 0; hatchL.intensity = 2.4; }
    } else if (hatchLid && Math.abs(hatchTarget - hatchAmt) > 0.001) {
      // dbgHatch() 등 즉시 세팅용 (타임라인 없이 목표값으로)
      hatchAmt += Math.sign(hatchTarget - hatchAmt) * Math.min(Math.abs(hatchTarget - hatchAmt), dt * 3);
    }
    if (diveT >= 0 && diveStart > 0) {
      diveT = (now - diveStart) / 1000;
      if (diveT >= 0) {
        const k = easeInCubic(Math.min(1.5, diveT) / 1.5);
        const y = 1.62 - k * (1.62 + 3.4);
        camera.position.set(PIVOT[0], y, PIVOT[2]);
        camera.lookAt(PIVOT[0], y - 1.6, PIVOT[2]);
        if (diveT >= 1.5) { diveT = 1.5; }
        return true;
      }
    }
    if (doorPivot && Math.abs(doorTarget - doorAmt) > 0.0001) {
      doorAmt += Math.sign(doorTarget - doorAmt) * Math.min(Math.abs(doorTarget - doorAmt), dt / 1.4);   // 1.4s
      const e = easeOut(doorAmt);
      doorPivot.rotation.y = -1.9 * e;
      applyLights();
    }
    if (doorGold) {
      const o = easeOut(Math.max(0, Math.min(1, doorAmt)));
      if (o > 0.01) { doorGold.visible = true; doorGold.material.opacity = Math.min(0.86, o); }
      else if (doorTarget <= 0.001) { doorGold.visible = false; doorGold.material.opacity = 0; }
    }
    // 천장 애니메이션 (전구 흔들림 · 선풍기 · 감시 LED · 체인훅 · 파리)
    if (bulbPivot) bulbPivot.rotation.z = Math.sin(t * 0.35 * 2 * Math.PI) * 1.5 * D2R;
    if (fanPivot) fanPivot.rotation.y += dt * (2 * Math.PI * 0.35);
    if (camLedMat) camLedMat.color.setHex((Math.sin(t * 1.2 * 2 * Math.PI) > 0) ? 0xff2030 : 0x2a0406);
    if (hookPivot) hookPivot.rotation.z = Math.sin(t * 0.8) * 2 * D2R;
    if (flies && flies.visible) {
      for (const sp of flies.children) {
        const f = sp.userData.f;
        sp.position.set(0.10 + Math.sin(t * f.s * 1.3 + f.a) * f.r * 1.2, 1.45 + Math.sin(t * f.s * 2.1 + f.p) * 0.16, -0.35 + Math.cos(t * f.s * 1.7 + f.a) * f.r);
        sp.material.opacity = 0.55 + 0.35 * Math.sin(t * 13 + f.a);
      }
    }
    // hatchViewL 부드러운 추종
    const hvT = screen === 'room' && (focusName === 'hatch' || diveT >= 0) ? (diveT >= 0 ? 3.2 : 6.5) : 0;
    hatchViewVal += (hvT - hatchViewVal) * Math.min(1, dt * 6);
    if (screen === 'gallery') {
      galleryHolder.rotation.y += dt * 0.45;
      galleryHolder.position.y = 1.30 + Math.sin(t * 0.9) * 0.03;
    }
    if (leverT >= 0) {
      // v2.5.0 (#42351): 당김 → 210ms pull → 170ms hold → 480ms spring-back (총 860ms) · 레버 각 = idle + pull(55°)
      const el = performance.now() - leverT;
      if (slotHolder) {
        if (el < 420) { const k = el / 420; slotHolder.rotation.x = -Math.sin(k * Math.PI) * 0.035; slotHolder.position.z = SLOT_POS[2] - Math.sin(k * Math.PI) * 0.02; }
        else { slotHolder.rotation.x = 0; slotHolder.position.z = SLOT_POS[2]; }
      }
      if (leverPivot) {
        const PULLT = 210, HOLDT = 170, DUR = 860;
        let p = 0;
        if (el < PULLT) { const k = el / PULLT; p = 1 - Math.pow(1 - k, 3); }
        else if (el < PULLT + HOLDT) p = 1;
        else if (el < DUR) { const k = (el - PULLT - HOLDT) / (DUR - PULLT - HOLDT); p = Math.max(0, 1 - k - Math.sin(k * Math.PI) * 0.10); }
        leverPivot.rotation.x = LEVER_IDLE + p * LEVER_PULL;
        leverPulled = p > 0.03;
      }
      if (el >= 860) {
        if (leverPivot) leverPivot.rotation.x = LEVER_IDLE;
        if (slotHolder) { slotHolder.rotation.x = 0; slotHolder.position.z = SLOT_POS[2]; }
        leverT = -1; leverPulled = false;
      }
    }
    if (transients.length) updateTransients(now);
    return false;
  }
  let lastPointerAt = performance.now();
  const markInput = () => { lastPointerAt = performance.now(); };
  window.addEventListener('pointerdown', markInput, { passive: true });
  window.addEventListener('pointermove', markInput, { passive: true });
  window.addEventListener('keydown', markInput, { passive: true });

  // v2.3.2 (#41395): 온디맨드 렌더 — 카메라 수렴/애니메이션/파티클/릴 회전 등이 멈춰 있으면 renderer.render() 를 아예 스킵
  function cameraConverging() {
    if (screen !== 'room') return true;
    const _nm = effectivePreset(focusName in PRESETS ? focusName : 'overview', camera.aspect);
    const ga2 = presetAngles(_nm);
    const ty2 = ga2.yaw + look.yaw;
    const tp2 = clamp(ga2.pitch + look.pitch, -80 * D2R, 55 * D2R);
    let gf2 = ga2.fov; const ld2 = look.pitch / D2R;
    if (ld2 < -8) gf2 += Math.min(18, (-ld2 - 8) * 0.9);
    if (ld2 > 25) gf2 -= 6;
    const tf2 = screenFov(gf2, camera.aspect, _nm);
    return Math.abs(shortAngle((ty2 - cam.yaw) / D2R)) > 0.12 || Math.abs(tp2 - cam.pitch) > 0.004 || Math.abs(tf2 - cam.fov) > 0.12 || look.dragging;
  }
  function sceneAnimating(now) {
    let drawerMoving = false;
    for (const st of drawerParts) if (Math.abs(drawerOpen - st.cur) >= 0.002) { drawerMoving = true; break; }
    return cameraConverging() || curseOn || !!ringTone || hatchTimelineT0 >= 0 || diveT >= 0 || hatchRattleT >= 0
      || Math.abs(doorTarget - doorAmt) > 0.001
      || drawerMoving || coinState.running || leverT >= 0 || btnPressT >= 0 || rerollPressT >= 0 || cellFly.length > 0
      || ticketT >= 0 || (atmBumpT >= 0 && now - atmBumpT < 520) || transients.length > 0
      || megaAmt > 0.001 || megaFlash > 0.001 || (phoneNudgeT >= 0 && now - phoneNudgeT < 380)
      || screen === 'gallery' || screen === 'home'
      || (reelsMesh && !reelsMesh.own && reelsSpinActive)
      || !!(posterL && posterL.userData.tex.needsUpdate) || !!(posterR && posterR.userData.tex.needsUpdate);
  }
  var renderWarned = false;
  function loop(now) {
    if (disposed) return;
    frameNo++;
    const t = (now - t0) / 1000;
    const dt = Math.min(0.1, Math.max(0.001, (now - lastT) / 1000)); lastT = now;
    if (!built && coreDone) { built = true; buildSceneCalls++; try { buildSceneCore(); } catch (e) { try { console.warn('[dp-room build]', e); } catch (_) {} } marks.built = Math.round(performance.now()); onLoaded(loaded.slice()); }
    if (built && !propsBuilt && propsDone) { try { buildRoomProps(); } catch (e) { try { console.warn('[dp-room props]', e); } catch (_) {} } marks.propsBuilt = Math.round(performance.now()); }
    try {
      const glc = renderer.getContext();
      const isLost = glc.isContextLost();
      if (isLost) { if (!lostSeen) lostSeen = true; }
      else if (lostSeen) {
        lostSeen = false; ctxLostNow = false;
        rebuildScreenTextures();
        setTimeout(() => { try { rebuildScreenTextures(); forceFrame = true; } catch (_) {} }, 420);
      }
    } catch (_) {}
    if (document.hidden) { raf = requestAnimationFrame(loop); return; }

    // v2.3.2 (#41395): 정적 프레임 절전 — 변하는 것이 없으면 시뮬레이션·렌더를 통째로 건너뛴다
    if (!forceFrame && !sceneAnimating(now)) { idleSkips++; raf = requestAnimationFrame(loop); return; }

    const diveLock = simulate(dt, t, now);
    if (diveLock) {
      applyLights();
      try { renderer.render(scene, camera); } catch (eR) { /* v2.6.0: 컨텍스트 소실 직후 three.js getShaderInfoLog(null).trim() 예외 방어 */ if (!renderWarned) { renderWarned = true; try { console.warn('[dp-room render]', eR && eR.message); } catch (_) {} } }
      lastRender = now; renderCount++;
      raf = requestAnimationFrame(loop); return;
    }
    if (megaAmt > 0.001 || megaFlash > 0.001) {
      megaAmt = Math.max(0, megaAmt * Math.max(0, 1 - dt * 0.55) - dt * 0.02);
      megaFlash = Math.max(0, megaFlash * Math.max(0, 1 - dt * 3.4));
      if (megaAmt < 0.002) megaAmt = 0; if (megaFlash < 0.002) megaFlash = 0;
      forceFrame = true;
    }
    if (megaMat) {
      const op = Math.min(1, megaAmt * 1.15 + megaFlash * 0.8);
      if (Math.abs(megaMat.opacity - op) > 0.004) { megaMat.opacity = op; megaPlane.visible = op > 0.01; }
    }
    if (reelsMesh && !reelsMesh.own && reelsSpinActive) markReelsDirty();
    applyLights();

    let camMoving = true;
    if (screen === 'room') {
      const _nm = effectivePreset(focusName in PRESETS ? focusName : 'overview', camera.aspect);
      const ga2 = presetAngles(_nm);
      const ty2 = ga2.yaw + look.yaw;
      const tp2 = clamp(ga2.pitch + look.pitch, -80 * D2R, 55 * D2R);
      let gf2 = ga2.fov; const ld2 = look.pitch / D2R;
      if (ld2 < -8) gf2 += Math.min(18, (-ld2 - 8) * 0.9);
      if (ld2 > 25) gf2 -= 6;
      const tf2 = screenFov(gf2, camera.aspect, _nm);
      camMoving = Math.abs(shortAngle((ty2 - cam.yaw) / D2R)) > 0.12 || Math.abs(tp2 - cam.pitch) > 0.004 || Math.abs(tf2 - cam.fov) > 0.12 || look.dragging || camPosMoving;
    }
    let drawerMoving = false;
    for (const st of drawerParts) if (Math.abs(drawerOpen - st.cur) >= 0.002) { drawerMoving = true; break; }
    const animating = camMoving || curseOn || !!ringTone || hatchTimelineT0 >= 0 || diveT >= 0 || Math.abs(doorTarget - doorAmt) > 0.001
      || drawerMoving || coinState.running || leverT >= 0 || btnPressT >= 0 || rerollPressT >= 0 || cellFly.length > 0
      || megaAmt > 0.001 || megaFlash > 0.001
      || screen === 'gallery' || (screen === 'home' && !idleThrottle)
      || (reelsMesh && !reelsMesh.own && reelsSpinActive) || (posterL && posterL.userData.tex.needsUpdate);
    if (animating && now - lastRender > 0 && now - lastRender < 2500) {
      slowAcc += (now - lastRender); slowN++;
      // v2.3.2 (#41395): 적응형 품질 반응을 빠르게 (8표본 · 42ms 초과 시 즉시 단계 하향 — iPad Safari 부드러움 우선)
      if (slowN >= 8) {
        const avg = slowAcc / slowN; slowAcc = 0; slowN = 0;
        if (adaptive && avg > 42 && qualityLevel < 2) applyQuality(qualityLevel + 1);
      }
    } else if (!animating) { slowAcc = 0; slowN = 0; }
    // v2.3.2: 홈 화면은 유휴 입력 2.5초 뒤 저프레임(≈14fps)으로 전환 · 방 화면은 animating 아니면 렌더 자체를 안 함
    const homeIdle = screen === 'home' && (now - lastPointerAt > 2500);
    const minGap = animating ? (screen === 'home' ? (homeIdle ? 72 : 34) : 16) : 0;
    if (forceFrame || (animating && now - lastRender >= minGap)) {
      forceFrame = false; lastRender = now;
      updateCamera(dt, t);
      const _r0 = performance.now();
      // v2.2 — 매 프레임 CanvasTexture 업로드 추적 (idle 프레임에서 0 이어야 함)
      { let tv = 0; for (let i = 0; i < canvasTexList.length; i++) tv += canvasTexList[i].version; if (tv !== texVerSum) { texVerSum = tv; texUploads++; texUploadFrames++; } perfFrames++; }
      try { renderer.render(scene, camera); } catch (eR) { if (!renderWarned) { renderWarned = true; try { console.warn('[dp-room render]', eR && eR.message); } catch (_) {} } }
      lastRenderMs = performance.now() - _r0;
      perf.n++; perf.msAvg += (lastRenderMs - perf.msAvg) * 0.05; if (lastRenderMs > perf.msMax) perf.msMax = lastRenderMs;
      if (!marks.firstRender) marks.firstRender = Math.round(performance.now());
      if (marks.built && !marks.firstRoomFrame) marks.firstRoomFrame = Math.round(performance.now());
      renderCount++;
    }
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  await loadPromise;
  if (coreDone && !built) { built = true; buildSceneCalls++; try { buildSceneCore(); } catch (e) { try { console.warn('[dp-room build2]', e); } catch (_) {} } onLoaded(loaded.slice()); }
  if (built && !propsBuilt) { try { buildRoomProps(); } catch (e) { try { console.warn('[dp-room props2]', e); } catch (_) {} } }

  return {
    ready: true,
    version: '3.0.1',
    room: ROOM, pivot: PIVOT, presets: PRESETS,
    posterSig: () => posterSig,   // v2.5.0 QA: current live poster data signature (changes only when a poster was redrawn)
    focusLocked: () => !!(focusName && focusName !== 'overview' && focusName !== 'home' && PRESETS[focusName]),
    leverState: () => ({ abs: leverPivot ? +(leverPivot.rotation.x / D2R).toFixed(1) : null, idle: +(LEVER_IDLE / D2R).toFixed(1), pull: +(LEVER_PULL / D2R).toFixed(1), delta: leverPivot ? +((leverPivot.rotation.x - LEVER_IDLE) / D2R).toFixed(1) : 0, active: leverT >= 0, pulled: leverPulled, split: leverSplitInfo }),
    gallery: GALLERY,
    loaded: () => loaded.slice(),
    setScreen, focus, focusExternal,
    attachReelsCanvas, markReelsDirty, screenRefresh,
    updatePosters, updateAtm, updateShop, setCharmLed, updateClock, updateSpinLed,
    pressButton, setButtonReady, setBtnHover, setReducedFlash, setLed, drawLed,
    setHoverId, pressReroll,
    setShopSel(i) { const v = (i === null || i === undefined || i < 0) ? -1 : (i | 0); if (v !== selShop) { selShop = v; forceFrame = true; } return selShop; },
    refreshTextures() { try { rebuildScreenTextures(); } catch (_) {} forceFrame = true; return true; },
    ticketPop() { ticketT = performance.now(); },
    pickScreenUV, screenQuad,
    leverPull() { leverT = performance.now(); },
    // v2.6.0 QA: 레버를 지정 각도(대기 대비 +deg°)로 고정해 스크린샷·검수용으로 잡아 둔다 (애니메이션 정지)
    leverPose(deg) { if (leverPivot) { leverT = -1; leverPulled = (Number(deg) || 0) > 3; leverPivot.rotation.x = LEVER_IDLE + Math.max(-LEVER_IDLE, Math.min(LEVER_PULL, (Number(deg) || 0) * D2R)); forceFrame = true; } return { abs: leverPivot ? +(leverPivot.rotation.x / D2R).toFixed(1) : null, delta: leverPivot ? +((leverPivot.rotation.x - LEVER_IDLE) / D2R).toFixed(1) : 0 }; },
    burstCoins, stopCoins() { for (const c of coinState.coins) if (c) c.active = false; coinState.running = false; },
    coinsActive: () => coinState.running,
    setPhone, setPhoneWaiting, posterDataURL, curse, gameOver, resetHatch, rattleHatch, escape, openDoor, resetDoor,
    mega(amt, flash) { megaAmt = Math.max(megaAmt * 0.6, Math.min(1.6, Number(amt) || 0)); megaFlash = Math.max(megaFlash, Math.min(1.2, Number(flash) || 0)); forceFrame = true; return { megaAmt, megaFlash }; },
    megaState() { return { megaAmt: +megaAmt.toFixed(3), megaFlash: +megaFlash.toFixed(3), planeVisible: !!(megaPlane && megaPlane.visible), opacity: megaMat ? +megaMat.opacity.toFixed(3) : -1 }; },
    megaReset() { megaAmt = 0; megaFlash = 0; forceFrame = true; return true; },
    dbgHatch(v = 1) {
      focusName = 'hatch'; hatchTarget = v; hatchAmt = v > 0 ? 1 : 0; hatchTimelineT0 = -1; diveT = -1; diveStart = 0; hatchRattleT = -1;
      if (hatchShaft) hatchShaft.visible = v > 0;
      if (hatchPivot) { hatchPivot.position.y = hatchTopY - (v > 0 ? 0.02 : 0); hatchPivot.rotation.x = v > 0 ? 1.45 : 0; }
      if (hatchLid) hatchLid.visible = !(v > 0);
      applyLights(); forceFrame = true; return hatchAmt;
    },
    setWealth, setDrawer, setGallery,
    pickAt, hoverAt,
    bumpAtm() { atmBumpT = performance.now(); forceFrame = true; },
    state: () => ({ screen, focus: focusName, galleryId, curseOn, hatch: hatchAmt, door: doorAmt, drawer: drawerOpen, wealth, ring: ringTone, loaded: loaded.length, ready: built, core: coreDone, props: propsBuilt, lazy: lazyDone, btnReady, yaw: +(cam.yaw / D2R).toFixed(2), pitch: +(cam.pitch / D2R).toFixed(2), lookYaw: +(look.yaw / D2R).toFixed(2), lookPitch: +(look.pitch / D2R).toFixed(2), phoneWait, phoneNudge: phoneNudgeT >= 0, idleR: 0 }),
    setDprCap(v) { dprCap = Math.max(0.5, Math.min(2, Number(v) || 2)); resize(); },
    setQuality(lv) { applyQuality(lv); },
    setAdaptive(v) { adaptive = v !== false; return adaptive; },
    coreCount: () => LOAD_CORE.length, totalCount: () => LOAD_ORDER.length,
    presetYawDeg: (n) => +presetYawDeg(n).toFixed(2),
    presetYawAll: () => { const o = {}; for (const k of Object.keys(PRESETS)) o[k] = +presetYawDeg(k).toFixed(2); return o; },
    lookMoved: () => look.moved, lastDragEnd: () => look.lastDragEnd,
    setLook(yawDeg, pitchDeg) { look.yaw = (Number(yawDeg) || 0) * D2R; look.pitch = clamp((Number(pitchDeg) || 0) * D2R, LOOK_PITCH_MIN, LOOK_PITCH_MAX); forceFrame = true; return { yaw: +(look.yaw / D2R).toFixed(1), pitch: +(look.pitch / D2R).toFixed(1) }; },
    lookState: () => ({ yaw: +(look.yaw / D2R).toFixed(2), pitch: +(look.pitch / D2R).toFixed(2), dragging: look.dragging, moved: look.moved }),
    resetLook() { look.yaw = 0; look.pitch = 0; forceFrame = true; return true; },
    jumpTo(name) {
      if (name) { if (PRESETS[name]) focusName = name; else if (name === 'home') { screen = 'home'; focusName = 'home'; } }
      look.yaw = 0; look.pitch = 0; look.dragging = false; look.id = null;
      if (screen === 'gallery') {
        cam.fov = screenFov(34, camera.aspect, 'gallery');
        camera.position.set(0, 1.32, 3.05); camera.lookAt(0, 1.30, 0);
      } else if (screen === 'home') {
        cam.fov = screenFov(54, camera.aspect, 'home');
        camera.position.copy(camHomeP); camera.lookAt(camHomeT);
      } else {
        const jn = effectivePreset(PRESETS[focusName] ? focusName : 'overview', camera.aspect);
        const a = presetAngles(jn);
        const jp = (PRESETS[jn] && PRESETS[jn].p) || PIVOT;
        cam.yaw = a.yaw; cam.pitch = a.pitch; cam.fov = screenFov(a.fov, camera.aspect, focusName);
        camPos.set(jp[0], jp[1], jp[2]); camPosMoving = false;
        camera.position.set(jp[0], jp[1], jp[2]);
        _dir.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), -Math.cos(cam.yaw) * Math.cos(cam.pitch));
        camera.lookAt(_tgt.copy(camera.position).add(_dir));
      }
      camera.fov = cam.fov; camera.updateProjectionMatrix();
      applyLights();
      try { renderer.render(scene, camera); } catch (eR) { if (!renderWarned) { renderWarned = true; try { console.warn('[dp-room render]', eR && eR.message); } catch (_) {} } }
      return { p: camera.position.toArray().map((v) => +v.toFixed(2)), fov: +camera.fov.toFixed(1), yaw: +(cam.yaw / D2R).toFixed(1), pitch: +(cam.pitch / D2R).toFixed(1) };
    },
    pump(n = 8, dtSec = 0.06) {
      const now = performance.now();
      for (let i = 0; i < n; i++) {
        const t = (now - t0) / 1000 + i * dtSec;
        const diveLock = simulate(dtSec, t, now + i * dtSec * 1000);
        if (!diveLock) updateCamera(dtSec, t);
      }
      if (!built) return false;
      applyLights();
      try { renderer.render(scene, camera); } catch (eR) { if (!renderWarned) { renderWarned = true; try { console.warn('[dp-room render]', eR && eR.message); } catch (_) {} } }
      return true;
    },
    quality: () => qualityLevel,
    setReelsSpinning(on) { reelsSpinActive = !!on; },
    setIdleMode(on) { idleThrottle = !!on; },
    idleStats: () => ({ skips: idleSkips, renders: renderCount, frames: frameNo }),
    whyAnimating() {
      let dm = false; for (const st of drawerParts) if (Math.abs(drawerOpen - st.cur) >= 0.002) { dm = true; break; }
      return { cam: cameraConverging(), curse: curseOn, ring: !!ringTone, hatchTL: hatchTimelineT0 >= 0, dive: diveT >= 0, rattle: hatchRattleT >= 0,
        door: Math.abs(doorTarget - doorAmt) > 0.001, drawer: dm, coins: coinState.running, lever: leverT >= 0, btn: btnPressT >= 0, reroll: rerollPressT >= 0,
        cellFly: cellFly.length > 0, ticket: ticketT >= 0, atm: atmBumpT >= 0 && performance.now() - atmBumpT < 520,
        mega: megaAmt > 0.001 || megaFlash > 0.001, screen, reels: reelsSpinActive,
        posterL: !!(posterL && posterL.userData.tex.needsUpdate), posterR: !!(posterR && posterR.userData.tex.needsUpdate), force: forceFrame };
    },
    forceRender() {
      if (!built) return false;
      updateCamera(0.0001, (performance.now() - t0) / 1000);
      try { renderer.render(scene, camera); } catch (eR) { if (!renderWarned) { renderWarned = true; try { console.warn('[dp-room render]', eR && eR.message); } catch (_) {} } }
      forceFrame = false;
      return true;
    },
    renderInfo: () => ({ frames: frameNo, renders: renderCount }),
    marks: () => ({ ...marks }),
    updateKeyBox, update666Disk, setToyPhoneVisible, setWallNumber, luckSpark, dispenseAtm,
    dbgPerf: () => ({ msAvg: +perf.msAvg.toFixed(2), msMax: +perf.msMax.toFixed(2), samples: perf.n, frames: frameNo, renders: renderCount, idleSkips, mergedDrawerMeshes: mergeStats.drawer, q: qualityLevel, dpr: dprCap, adaptive, aa: useAA, draws: renderer.info.render.calls, tris: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: renderer.info.programs ? renderer.info.programs.length : 0, texUploads, texUploadFrames, perfFrames, canvasTex: canvasTexList.length }),
    dbgHideScreen(v) { if (reelsMesh) reelsMesh.mesh.visible = v !== false; },
    dbgMeshes() {
      // v2.4.2: 현재 카메라 프러스텀에 들어와 실제로 그려질 메시 수를 그룹별로 집계
      const fr = new T.Frustum(); const m4 = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      fr.setFromProjectionMatrix(m4);
      const out = {}; const sp = new T.Sphere();
      roomRoot.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        let p = o; while (p) { if (p.visible === false) return; p = p.parent; }
        if (o.frustumCulled) {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          if (!o.geometry.boundingSphere) return;
          sp.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
          if (!fr.intersectsSphere(sp)) return;
        }
        let q = o; while (q && !q.userData.dpId) q = q.parent;
        let k = (q && q.userData.dpId) || (o.name || 'static');
        if (k === 'static') { k = 'static:' + (o.geometry ? o.geometry.type : '?') + ':' + Math.round(o.geometry.boundingSphere ? o.geometry.boundingSphere.radius * 100 : 0); }
        if (!out[k]) out[k] = { n: 0, tris: 0 };
        out[k].n++;
        const g = o.geometry; const cnt = g && g.index ? g.index.count : (g && g.attributes.position ? g.attributes.position.count : 0);
        const inst = o.isInstancedMesh ? o.count : 1;
        out[k].tris += Math.round(cnt / 3) * inst;
      });
      return out;
    },
    dbgNear(px, py, pz, rad) {
      const c = new T.Vector3(px, py, pz); const out = [];
      scene.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        if (!o.geometry.boundingBox) return;
        const b = new T.Box3().setFromObject(o);
        const d = b.distanceToPoint(c);
        if (d > rad) return;
        let p = o, chain = [], visEff = true; while (p && chain.length < 8) { chain.push(p.name || p.type); if (p.visible === false) visEff = false; p = p.parent; }
        const g = o.geometry; const cnt = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0);
        out.push({ chain, tris: Math.round(cnt / 3), min: b.min.toArray().map((v) => +v.toFixed(3)), max: b.max.toArray().map((v) => +v.toFixed(3)), vis: o.visible, visEff, mat: o.material && (o.material.name || (o.material.color ? '#' + o.material.color.getHexString() : '?')), d: +d.toFixed(3) });
      });
      return out;
    },
    dbgProject(x, y, z) { const v = new T.Vector3(x, y, z).project(camera); const rect = canvas.getBoundingClientRect(); return [Math.round(rect.left + (v.x + 1) / 2 * rect.width), Math.round(rect.top + (1 - v.y) / 2 * rect.height), +v.z.toFixed(3)]; },
    dbgPoster() { const f = (m) => m ? { vis: m.visible, pos: m.position.toArray().map((v) => +v.toFixed(2)), size: [m.geometry.parameters.width, m.geometry.parameters.height], mapok: !!(m.material && m.material.map), img: m.material.map && m.material.map.image ? [m.material.map.image.width, m.material.map.image.height] : null } : null; return { L: f(posterL), R: f(posterR) }; },
    dbgAtm() { const f = (o) => o ? { url: o.c.toDataURL(), w: o.c.width, h: o.c.height, vis: o.mesh.visible, wp: o.mesh.getWorldPosition(new T.Vector3()).toArray().map((x) => +x.toFixed(3)), mapok: o.mesh.material.map === o.tex, ver: o.tex.version } : null; return { doc: f(docScreen), sign: f(atmSign), sig: atmSig.slice(0, 120) }; },
    dbgLed: () => (ledCanvas ? { url: ledCanvas.toDataURL(), w: ledCanvas.width, h: ledCanvas.height, v: ledValue, t: ledTone, vis: ledMesh && ledMesh.visible, wp: ledMesh && ledMesh.getWorldPosition(new T.Vector3()).toArray().map((x) => +x.toFixed(3)), mapok: !!(ledMesh && ledMesh.material && ledMesh.material.map === ledTex) } : null),
    dbgCharm(i) { const g = cellGroups[i]; if (!g) return null; return { children: g.children.length, types: g.children.map((c) => c.type + ':' + (c.geometry ? c.geometry.type : '')), iconVisible: g.children.filter((c) => c.isMesh && c.renderOrder === 5).map((c) => ({ vis: c.visible, pos: c.position.toArray().map((v) => +v.toFixed(3)), w: c.geometry.parameters.width })) }; },
    dbgShop() {
      const f = (o) => o ? { url: o.c.toDataURL(), w: o.c.width, h: o.c.height, vis: o.mesh.visible, wp: o.mesh.getWorldPosition(new T.Vector3()).toArray().map((x) => +x.toFixed(3)) } : null;
      return {
        sig: shopSig.slice(0, 120), sign: f(shopSign), led: f(shopLed), reroll: f(rerollLabel),
        tags: priceTags.map(f),
        cells: cellGroups.map((g, i) => ({ i, offer: cellOffers[i], has: !!g, vis: g ? g.visible : false, pos: g ? g.position.toArray().map((x) => +x.toFixed(3)) : null, mats: g && g.userData.mats ? g.userData.mats.length : 0, outline: cellOutlines[i] ? cellOutlines[i].visible : false, q: cellQ[i] ? cellQ[i].visible : false })),
        parts: (() => { const out = []; if (shopHolder) shopHolder.traverse((o) => { if (o.isMesh) { const m = Array.isArray(o.material) ? o.material[0] : o.material; out.push({ n: o.name, mat: m && m.name, tr: m && m.transparent, op: m ? +(m.opacity || 0).toFixed(2) : null }); } }); return out; })(),
      };
    },
    dbgRay(origin, dir) {
      const o = new T.Vector3(origin[0], origin[1], origin[2]);
      ray.set(o, new T.Vector3(dir[0], dir[1], dir[2]).normalize());
      ray.far = 30; ray.camera = camera;
      const vis = (o) => { let p = o; while (p) { if (p.visible === false) return false; p = p.parent; } return true; };
      const hits = ray.intersectObjects(scene.children, true).filter((h) => vis(h.object) && !h.object.isSprite);
      return hits.slice(0, 5).map((h) => { let p = h.object; while (p && !p.userData.dpId) p = p.parent; return { id: p ? p.userData.dpId : null, name: (h.object.name || '').slice(0, 40), d: +h.distance.toFixed(3), p: h.point.toArray().map((v) => +v.toFixed(3)) }; });
    },
    dbgPick(x, y) {
      const rect = canvas.getBoundingClientRect();
      ndc.x = ((x - rect.left) / rect.width) * 2 - 1; ndc.y = -((y - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(interactive, true);
      return hits.slice(0, 5).map((h) => { let p = h.object; while (p && !p.userData.dpId) p = p.parent; return { name: h.object.name, id: p ? p.userData.dpId : null, d: +h.distance.toFixed(2), vis: h.object.visible }; });
    },
    dbgGpu() {
      try {
        const gl = renderer.getContext();
        const t0 = performance.now(); try { renderer.render(scene, camera); } catch (eR) {} gl.finish();
        return { gpuMs: +(performance.now() - t0).toFixed(1), q: qualityLevel, dpr: dprCap, soft: softGpu, w: canvas.width, h: canvas.height };
      } catch (e) { return { err: String(e) }; }
    },
    dbgScreen() {
      if (!reelsMesh) return null;
      const m = reelsMesh.mesh; m.updateWorldMatrix(true, true);
      const g = m.geometry; g.computeBoundingBox(); const bb = g.boundingBox;
      const pts = [];
      for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) {
        const v = new T.Vector3(x, y, 0).applyMatrix4(m.matrixWorld).project(camera);
        pts.push([+(((v.x + 1) / 2) * canvas.clientWidth).toFixed(0), +(((1 - v.y) / 2) * canvas.clientHeight).toFixed(0)]);
      }
      const ws = m.getWorldScale(new T.Vector3());
      return { pts, ws: ws.toArray().map((v) => +v.toFixed(3)), geo: [bb.max.x - bb.min.x, bb.max.y - bb.min.y].map((v) => +v.toFixed(4)), camPos: camera.position.toArray().map((v) => +v.toFixed(2)), camFov: camera.fov };
    },
    // v2.2 measurement helpers (QA): kiosk/crt/shopCells/drawerFront/doorBox/hatchFrame + 기존 키 유지
    dbgLayout() {
      const wb = (o) => { const b = new T.Box3().setFromObject(o); return { min: b.min.toArray().map((v) => +v.toFixed(4)), max: b.max.toArray().map((v) => +v.toFixed(4)) }; };
      const out = { pivot: PIVOT.slice(), cam: camera.position.toArray().map((v) => +v.toFixed(3)), fov: +camera.fov.toFixed(1) };
      if (slotScreenMesh) {
        out.screen = wb(slotScreenMesh);
        const ws = slotScreenMesh.getWorldScale(new T.Vector3());
        const g = slotScreenMesh.geometry; g.computeBoundingBox();
        out.screenWorldSize = [((g.boundingBox.max.x - g.boundingBox.min.x) * ws.x), ((g.boundingBox.max.y - g.boundingBox.min.y) * ws.y)].map((v) => +v.toFixed(4));
        out.slot = slotHolder ? wb(slotHolder) : null;
        if (slotHolder) {
          const sb = new T.Box3().setFromObject(slotHolder);
          const rb = new T.Box3().setFromObject(slotScreenMesh);
          out.screenInsideBody = rb.min.x >= sb.min.x - 1e-4 && rb.max.x <= sb.max.x + 1e-4 && rb.min.y >= sb.min.y - 1e-4 && rb.max.y <= sb.max.y + 1e-4;
          out.arcadeBox = wb(slotHolder);
          if (slotBezel) out.bezel = slotBezel.map((b) => wb(b));
        }
      }
      if (crtMesh) out.crt = wb(crtMesh);
      if (atmHolder) out.kiosk = wb(atmHolder);
      if (atmSign) out.atmSign = wb(atmSign.mesh);
      if (bonusBox) out.bonusBox = wb(bonusBox.mesh);
      if (ticketBox) out.ticketBox = wb(ticketBox.mesh);
      if (depositCap) out.atmDeposit = { box: wb(depositCap), center: depositCap.getWorldPosition(new T.Vector3()).toArray().map((v) => +v.toFixed(4)) };
      if (withdrawCap) out.atmWithdraw = { box: wb(withdrawCap), center: withdrawCap.getWorldPosition(new T.Vector3()).toArray().map((v) => +v.toFixed(4)) };
      if (redButtonDome) { out.dome = wb(redButtonDome); out.domeCenter = redButtonDome.getWorldPosition(new T.Vector3()).toArray().map((v) => +v.toFixed(4)); }
      if (shopHolder) {
        out.shop = wb(shopHolder);
        out.shopSign = wb(shopSign.mesh);
        out.shopLed = wb(shopLed.mesh);
        out.reroll = { box: wb(rerollDome), center: rerollDome.getWorldPosition(new T.Vector3()).toArray().map((v) => +v.toFixed(4)) };
        out.shopCells = LAYOUT.shop.cells.map((c, i) => {
          const half = [0.14, i % 2 === 0 ? 0.24 : 0.21, 0.12];
          const grp = cellGroups[i];
          const box = grp ? wb(grp) : { min: [c[0] - half[0], c[1] - half[1], c[2] - half[2]].map((v) => +v.toFixed(4)), max: [c[0] + half[0], c[1] + half[1], c[2] + half[2]].map((v) => +v.toFixed(4)) };
          return { i, center: c.slice(), box, has: !!grp };
        });
        out.priceTags = priceTags.map((t) => wb(t.mesh));
      }
      if (drawerHolder) {
        out.drawerBox = wb(drawerHolder);
        out.drawerTopY = +drawerTopY.toFixed(4);
        const db2 = wb(drawerHolder);
        out.drawerFront = { min: [db2.min[0], db2.min[1], db2.max[2] - 0.20], max: [db2.max[0], +drawerTopY.toFixed(4), db2.max[2]] };
        out.drawerShift = +Math.max(0, ...drawerParts.map((s) => s.dist * easeOut(s.cur))).toFixed(4);
      }
      if (spinLed) out.spinLed = wb(spinLed.mesh);
      if (phoneHolder) out.phone = wb(phoneHolder);
      if (doorHolder) out.doorBox = wb(doorHolder);
      if (hatchHolder) { out.hatchFrame = wb(hatchHolder); out.hatchOpening = hatchOpening; out.hatchLid = hatchLid ? wb(hatchLid) : null; out.hatchTopY = +hatchTopY.toFixed(4); }
      if (doorDark) out.doorDark = wb(doorDark);
      if (posterL) out.posterL = wb(posterL);
      if (posterR) out.posterR = wb(posterR);
      if (clockFace) out.clock = wb(clockFace.mesh);
      // v3.0.0 실사 소품 5종 실측
      if (tableHolder) out.table3d = wb(tableHolder);
      if (shelfHolder) out.shelf3d = wb(shelfHolder);
      if (clockHolder) out.clock3d = wb(clockHolder);
      if (alarmHolder) out.alarm3d = wb(alarmHolder);
      if (fanHolder) out.fan3d = wb(fanPivot);
      out.rackTiers = rackTopY.map((v) => +v.toFixed(4)); out.rackTop2Y = +rackTop2Y.toFixed(4);
      out.tableShelfTopY = +tableShelfTopY.toFixed(4); out.cabinetBox = cabinetBox;
      out.glbs = ['table', 'shelf', 'clock', 'alarmbtn', 'fan'].map((id) => ({ id, loaded: !!gltfs[id], file: FILES[id] }));
      if (charmLed) out.charmLed = wb(charmLed.mesh);
      if (lanternHolder) out.lantern = wb(lanternHolder);
      if (keyBoxBody) out.keyBox = wb(keyBoxBody);
      const props = {};
      for (const id of ['cthulhu', 'bell', 'goldbar', 'horseshoe', 'dice', 'skey', 'diamond']) {
        if (H[id]) { const bb = new T.Box3().setFromObject(H[id]); props[id] = { minY: +bb.min.y.toFixed(4), gap: +(bb.min.y - drawerTopY).toFixed(4), box: wb(H[id]) }; }
      }
      out.props = props;
      return out;
    },
    dbg() {
      const out = { cam: camera.position.toArray().map((v) => +v.toFixed(2)), fov: +camera.fov.toFixed(1), aspect: +camera.aspect.toFixed(2), yaw: +(cam.yaw / D2R).toFixed(2), pitch: +(cam.pitch / D2R).toFixed(2), lookYaw: +(look.yaw / D2R).toFixed(2), lookPitch: +(look.pitch / D2R).toFixed(2) };
      if (reelsMesh) { const b = new T.Box3().setFromObject(reelsMesh.mesh); out.reelBox = [b.min.toArray().map((v) => +v.toFixed(2)), b.max.toArray().map((v) => +v.toFixed(2))]; }
      if (slotHolder) { const b = new T.Box3().setFromObject(slotHolder); out.slotBox = [b.min.toArray().map((v) => +v.toFixed(2)), b.max.toArray().map((v) => +v.toFixed(2))]; }
      if (leverPivot) { const lb = new T.Box3().setFromObject(leverPivot); out.lever = [lb.min.toArray().map((v) => +v.toFixed(2)), lb.max.toArray().map((v) => +v.toFixed(2))]; }
      if (leverBracketInfo) out.leverBracket = leverBracketInfo;
      out.draws = renderer.info.render.calls; out.tris = renderer.info.render.triangles; out.tex = renderer.info.memory.textures;
      out.frameNo = frameNo; out.renderCount = renderCount; out.buildSceneCalls = buildSceneCalls; out.ms = +lastRenderMs.toFixed(1); out.lost = ctxLost; out.lostNow = ctxLostNow; out.q = qualityLevel; out.dpr = dprCap; out.soft = softGpu;
      if (redButtonDome) out.btn = { y: +redButtonDome.position.y.toFixed(4), ready: btnReady, reducedFlash: reducedFlashOn, emissive: '#' + redButtonDome.material.emissive.getHexString(), inten: +(+redButtonDome.material.emissiveIntensity).toFixed(3) };
      out.lightsOn = [hemi, spot, bulbL, slotL, ledL, lampN, atmL, atmFill, ticketL, shopSpot, shopL, megaLight, drawerL, phoneL, btnL, curseL, hatchL, hatchViewL, doorL, doorFill, goldL, fillL, rimL].filter((l) => l.visible).length;
      return out;
    },
    dispose() {
      disposed = true; cancelAnimationFrame(raf);
      try { ro && ro.disconnect(); } catch (_) {}
      window.removeEventListener('resize', resize);
      try { envRT && envRT.dispose(); } catch (_) {}
      try { renderer.dispose(); } catch (_) {}
      try { if (renderer.forceContextLoss) renderer.forceContextLoss(); } catch (_) {}
    },
  };
}
