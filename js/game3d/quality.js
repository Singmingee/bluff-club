// BUCKSHOT ROULETTE v3.2.3 — 전 기기 자동 적응형 품질 프로파일
// 아이폰 · 갤럭시 · 구형 아이패드 · 보급형 갤탭까지 같은 그래픽(지하실 조명·대비·질감·실루엣)을 유지한 채
// 눈에 잘 안 띄는 비용(과도한 DPR · MSAA · 그림자 갱신 주기/해상도 · 먼지 입자 · CSS 블러 합성)만 줄인다.
//   · detectQuality(): navigator.deviceMemory / hardwareConcurrency / WEBGL_debug_renderer_info + UA 기반 1차 판별
//   · scene._loop(): 실시간 프레임 시간 모니터링으로 지속 저프레임이면 한 단계씩 자동 하향 (high → balanced → low)
//   · low 등급에서도 텍스처·모델·조명 개수는 그대로 — 그래픽 품질 하한선 유지

export const QUALITY_TIERS = ['low', 'balanced', 'high'];

// pixel ratio: v2.4 부터 쓰던 0.9 / 0.8 상한을 balanced·high 기본값으로 유지 (= 이전 버전과 동일한 선명도)
// low 만 그 아래로 — 0.78 / 0.70 (CSS 스캔라인·그레인·0.35px 소프트 필터가 있던 화면이라 육안 차이 최소)
export const TIER_PARAMS = {
  high:     { id: 'high',     dprLarge: 0.9,  dprSmall: 0.8,  shadowSize: 0,   shadowSmall: 0,   shadowEvery: 3, dust: 220, antialias: true,  blur: false },
  balanced: { id: 'balanced', dprLarge: 0.9,  dprSmall: 0.8,  shadowSize: 0,   shadowSmall: 0,   shadowEvery: 4, dust: 180, antialias: true,  blur: false },
  low:      { id: 'low',      dprLarge: 0.78, dprSmall: 0.70, shadowSize: 512, shadowSmall: 512, shadowEvery: 6, dust: 90,  antialias: false, blur: false },
};
// shadowSize 0 = 기존 규칙 (폭 < 700 → 512, 그 외 768) 그대로 → balanced/high 는 v3.2.2 와 그림자 품질 동일

let CACHED = null;
let DEVICE_CACHED = null;

function readGpu() {
  try {
    if (typeof document === 'undefined') return '';
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (!gl) return '';
    let str = '';
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      str = String((ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || '');
    } catch (_) { str = String(gl.getParameter(gl.RENDERER) || ''); }
    try { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); } catch (_) {}
    return str;
  } catch (_) { return ''; }
}

export function deviceInfo() {
  // v3.5.3 perf: readGpu() creates a throwaway WebGL context to read the renderer string. detectQuality() /
  // secondaryDprCap() are called many times per screen transition, so probe the GPU ONCE per page load
  // (was: +2–3 extra WebGL contexts on every screen → context-limit evictions and hitches).
  if (DEVICE_CACHED) return DEVICE_CACHED;
  const nav = (typeof navigator !== 'undefined' ? navigator : {});
  const ua = String(nav.userAgent || '');
  const gpu = readGpu();
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints || 0) > 1);
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints || 0) > 1);
  DEVICE_CACHED = {
    gpu,
    gpuLower: gpu.toLowerCase(),
    software: /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu),
    memory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    ios, iPad, ua,
  };
  return DEVICE_CACHED;
}

// 1차 기기 판별 (런타임 프레임 모니터가 2차 안전망)
export function detectQuality() {
  const forced = (globalThis.__BLUFF_QA__ && globalThis.__BLUFF_QA__.quality) || '';
  if (QUALITY_TIERS.includes(forced)) return { id: forced, reason: 'qa-override', device: deviceInfo() };
  if (CACHED) return CACHED;
  const d = deviceInfo();
  let id = 'balanced';
  let reason = 'default';
  const g = d.gpuLower;
  // 소프트웨어 렌더러(SwiftShader 등 헤드리스 QA)는 기기 판별을 건너뛴다 — 결정적 before/after 비교용
  if (d.software) {
    id = 'balanced'; reason = 'software-renderer';
  } else if (/(mali-4|mali-t[0-9]|mali-5|mali-g[1-5][0-9]|adreno \(tm\) [3-5][0-9][0-9]|adreno [3-5][0-9][0-9]|powervr|videocore|adreno \(tm\) 6[0-1][0-9])/.test(g)) {
    id = 'low'; reason = 'gpu-low';
  } else if (d.memory !== null && d.memory <= 2) {
    id = 'low'; reason = 'memory<=2';
  } else if (d.cores !== null && d.cores <= 2) {
    id = 'low'; reason = 'cores<=2';
  } else if (d.iPad && d.cores !== null && d.cores <= 4) {
    // 구형 아이패드 (A8~A10 세대) — iPadOS 는 deviceMemory 를 노출하지 않아 코어 수로 구분
    id = 'low'; reason = 'old-ipad';
  } else if (d.memory !== null && d.memory <= 3 && d.cores !== null && d.cores <= 4) {
    id = 'low'; reason = 'memory<=3&cores<=4';
  } else if (d.memory !== null && d.memory >= 8 && d.cores !== null && d.cores >= 8) {
    id = 'high'; reason = 'flagship';
  }
  CACHED = { id, reason, device: d };
  return CACHED;
}

export function tierOf(id) { return TIER_PARAMS[id] || TIER_PARAMS.balanced; }

export function nextLowerTier(id) {
  const i = QUALITY_TIERS.indexOf(id);
  return i > 0 ? QUALITY_TIERS[i - 1] : null;
}

export function applyDomTier(id) {
  try {
    if (typeof document !== 'undefined' && document.documentElement) document.documentElement.dataset.gfx = id;
    globalThis.__BLUFF_PERF__ = globalThis.__BLUFF_PERF__ || {};
    globalThis.__BLUFF_PERF__.profile = id;
  } catch (_) {}
}

// 다른 3D 뷰(출석 룰렛 · 카드 스테이지 · 스킨 미리보기 · ATM · 코인 FX)용 DPR 상한:
// v3.2.2 까지 1.5(또는 2) 고정 → low 등급에서만 1.0 으로 억제
export function secondaryDprCap() {
  const id = detectQuality().id;
  return id === 'low' ? 1.0 : 1.5;
}
export function fxDprCap() {
  const id = detectQuality().id;
  return id === 'low' ? 1.0 : 2;
}
