// BLUFF CLUB v3.4 — 3D ARCHIVE / 도감 · 전리품 진열장
//   · 3D showcase pedestal (drag to rotate · auto-turn · spotlights) for the selected trophy
//   · title banner gallery (real CC0 horror / nebula WebP banners · 512–1024px)
//   · avatar gallery (13 new 3D rendered avatars + 10 skull icons)
//   · skin gallery (mask · gunmodel · itemskin 3D + finish · crt · cardskin · emote 2D) with equip / unlock status
//   · JACKPOT 777 stats & collection rate · skin voucher redeem

import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';
import { icon } from '../core/icons.js?v=3.5.5';
import { esc, fmt, createScope } from '../core/util.js?v=3.5.5';
import { openModal, toast } from '../core/ui.js?v=3.5.5';
import { detectQuality, secondaryDprCap } from '../game3d/quality.js?v=3.5.5';
import { disposeHomeStage } from '../game3d/home.js?v=3.5.5';
import { SHOP, shopItem, titleBannerUrl, titleLimitedLabel, titleLimitedTagEn } from '../core/shop.js?v=3.5.5';
import { SKULL_AVATARS, AVATARS_3D, avatar3dUrl, skullUrl, avatarUrlOf } from '../core/identity.js?v=3.5.5';

const ASSET_3D = new URL('../../assets/3d/', import.meta.url).href;
const ASSET_SHOP = new URL('../../assets/shop/', import.meta.url).href;

// v3.4.1 #38177: theme (basement room · lighting mood) added to the archive skin collection
const SKIN_CATS = ['theme', 'mask', 'gunmodel', 'itemskin', 'finish', 'crt', 'cardskin', 'emote'];
const CAT_KR = { theme: '지하실 · 조명 테마', mask: '가면', gunmodel: '샷건 모델', itemskin: '아이템 스킨', finish: '건 메탈 마감', crt: 'CRT 색상', cardskin: '카드 스킨', emote: '이모지 팩' };

function shopThumb(cat, id) {
  if (cat === 'theme') return `${ASSET_SHOP}theme-${id}.webp?v=3.5.5`;
  return `${ASSET_SHOP}${cat}-${id}.png`;
}
function showcaseModelUrl(cat, item) {
  if (!item) return null;
  if (cat === 'mask') return item.file ? `${ASSET_3D}skins/${item.file}` : null;
  if (cat === 'gunmodel') return item.file ? `${ASSET_3D}${item.file}` : null;
  if (cat === 'itemskin') return item.file ? `${ASSET_3D}${item.file}` : null;
  return null;
}

/* ------------------------------------------------------------------ 3D pedestal showcase */
function disposeModelTree(root) {
  if (!root || !root.traverse) return;
  const TEX_KEYS = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'specularMap', 'bumpMap', 'envMap', 'lightMap', 'clearcoatMap'];
  const seenG = new Set(), seenM = new Set(), seenT = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.geometry && o.geometry.dispose && !seenG.has(o.geometry)) { seenG.add(o.geometry); try { o.geometry.dispose(); } catch (_) {} }
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      if (!m || seenM.has(m)) continue; seenM.add(m);
      for (const k of TEX_KEYS) { const t = m[k]; if (t && t.dispose && !seenT.has(t)) { seenT.add(t); try { t.dispose(); } catch (_) {} } }
      if (m.dispose) { try { m.dispose(); } catch (_) {} }
    }
  });
}

class ShowcaseScene {
  constructor(host) {
    this.host = host;
    this.ready = false;
    this.destroyed = false;
    this.cache = new Map();
    this.current = null;
    this.curUrl = null;
    this.curSig = 0;
    this.quality = detectQuality().id;
    try { this.renderer = new THREE.WebGLRenderer({ antialias: this.quality !== 'low', alpha: true }); } catch (_) { this.renderer = new THREE.WebGLRenderer({ alpha: true }); }
    this.renderer.setPixelRatio(Math.min(secondaryDprCap(), window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.12;
    this.renderer.domElement.className = 'col-canvas';
    this.host.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.05, 40);
    this.camera.position.set(0, 1.05, 4.3); this.camera.lookAt(0, 0.05, 0);
    this.scene.add(new THREE.HemisphereLight('#9c93c8', '#140d0a', 0.62));
    const key = new THREE.SpotLight('#ffe0b0', 68, 12, 0.5, 0.62, 1.5); key.position.set(-1.7, 3.2, 2.3); key.target.position.set(0, 0.25, 0); this.scene.add(key, key.target);
    const cool = new THREE.SpotLight('#7fa8ff', 34, 12, 0.5, 0.7, 1.5); cool.position.set(2.1, 2.4, 1.4); cool.target.position.set(0, 0.2, 0); this.scene.add(cool, cool.target);
    const rim = new THREE.SpotLight('#ff8a5a', 40, 8, 0.5, 0.7, 1.4); rim.position.set(0.4, 2.6, -2.4); rim.target.position.set(0, 0.3, 0); this.scene.add(rim, rim.target);
    // pedestal
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x1c1a22, roughness: 0.4, metalness: 0.7 });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.96, 0.18, 40), pedMat);
    ped.position.y = -0.56; this.scene.add(ped);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.022, 12, 60), new THREE.MeshStandardMaterial({ color: 0xe0b053, roughness: 0.3, metalness: 0.95, emissive: 0x3a2408, emissiveIntensity: 0.6 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.47; this.scene.add(ring);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.86, 40), new THREE.MeshBasicMaterial({ color: 0xd9a94e, transparent: true, opacity: 0.14, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = -0.465; this.scene.add(glow);
    this.holder = new THREE.Group();
    this.holder.position.y = -0.47;
    this.scene.add(this.holder);
    this.turntable = new THREE.Group();
    this.holder.add(this.turntable);
    this.autoRot = 0.42;
    this.dragging = false; this.lastX = 0; this.velY = 0;
    this._bindDrag();
    this.raf = 0; this._loop();
    this.resize();
    this.ready = true;
  }
  _bindDrag() {
    const el = this.host;
    this._onDown = (e) => { this.dragging = true; this.lastX = (e.touches ? e.touches[0].clientX : e.clientX); el.classList.add('grabbing'); };
    this._onMove = (e) => {
      if (!this.dragging) return;
      const x = (e.touches ? e.touches[0].clientX : e.clientX);
      const dx = x - this.lastX; this.lastX = x;
      this.turntable.rotation.y += dx * 0.011;
      this.velY = dx * 0.011;
      if (e.cancelable) e.preventDefault();
    };
    this._onUp = () => { this.dragging = false; el.classList.remove('grabbing'); };
    el.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointermove', this._onMove, { passive: false });
    window.addEventListener('pointerup', this._onUp);
    el.addEventListener('touchstart', this._onDown, { passive: true });
    window.addEventListener('touchmove', this._onMove, { passive: false });
    window.addEventListener('touchend', this._onUp);
  }
  resize() {
    const w = this.host.clientWidth || 480, h = this.host.clientHeight || 420;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }
  clear() {
    if (!this.current) return;
    this.turntable.remove(this.current);
    this.current = null;
  }
  reset() { this.curUrl = null; this.clear(); }
  async load(url) {
    if (url === this.curUrl) return true;
    this.curUrl = url;
    const sig = ++this.curSig;
    this.clear();
    if (!url) return false;
    try {
      let root = this.cache.get(url);
      if (!root) {
        const g = await new GLTFLoader().loadAsync(url);
        if (this.destroyed || sig !== this.curSig) return false;
        root = g.scene;
        root.traverse((o) => {
          if (!o.isMesh) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if (m && m.map) m.map.anisotropy = 4; if (m) m.envMapIntensity = 0.9; });
        });
        this.cache.set(url, root);
      }
      // v3.4.1 perf: light LRU (keep max 4 showcase models) — evict + dispose the oldest GPU geometries/textures
      if (this.cache.size > 4) {
        for (const key of Array.from(this.cache.keys())) {
          if (this.cache.size <= 4) break;
          if (key === url || key === this._shownUrl) continue;
          const old = this.cache.get(key);
          this.cache.delete(key);
          disposeModelTree(old);
        }
      }
      if (this.destroyed || sig !== this.curSig) return false;
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const c = box.getCenter(new THREE.Vector3());
      const wrap = new THREE.Group();
      root.position.set(-c.x, -c.y, -c.z);
      const sc = 1.75 / Math.max(size.x, size.y, size.z, 0.001);
      wrap.add(root);
      wrap.scale.setScalar(sc);
      wrap.position.y = (size.y * sc) / 2;
      this.turntable.add(wrap);
      this.current = wrap;
      this._shownUrl = url;
      this.turntable.rotation.y = 0.4;
      return true;
    } catch (e) {
      console.warn('[BLUFF CLUB] showcase load failed:', url, e && e.message ? e.message : e);
      return false;
    }
  }
  _loop() {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(() => this._loop());
    // v3.5.3 (#39271): inactive-tab render sleep
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!this.dragging) {
      this.turntable.rotation.y += (this.autoRot * 0.016) + this.velY;
      this.velY *= 0.92;
      if (Math.abs(this.velY) < 0.0002) this.velY = 0;
    }
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    try {
      const el = this.host;
      el.removeEventListener('pointerdown', this._onDown);
      window.removeEventListener('pointermove', this._onMove);
      window.removeEventListener('pointerup', this._onUp);
      el.removeEventListener('touchstart', this._onDown);
      window.removeEventListener('touchmove', this._onMove);
      window.removeEventListener('touchend', this._onUp);
      for (const root of this.cache.values()) disposeModelTree(root);
      this.cache.clear();
      this.current = null;
      // dispose this scene's own pedestal/ring/glow meshes too
      try {
        this.scene.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          o.geometry.dispose();
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach((m) => { if (m && m.dispose) m.dispose(); });
        });
      } catch (_) {}
      this.renderer.dispose();
      // v3.4.1 perf: immediately release the WebGL context (heap/context buildup on repeated route visits)
      try { this.renderer.forceContextLoss(); } catch (_) {}
      this.renderer.domElement.remove();
    } catch (_) {}
    this.scene = null; this.camera = null; this.renderer = null; this.holder = null; this.turntable = null;
  }
}

/* ------------------------------------------------------------------ view */
export function mountCollection(root, ctx) {
  const { state, audio } = ctx;
  const scope = createScope();
  // v3.5.3 (#39271): release the lobby home 3D stage before building the showcase scene (context + texture budget)
  try { disposeHomeStage(); } catch (_) {}
  try { audio.startAmbience(); audio.startHomeBgm(); } catch (_) {}

  let scene = null;
  let activeTab = 'titles';
  let selected = null; // { cat, id }
  let selSig = 0;

  const owned = (cat, id) => ((state.profile.shop.owned[cat] || []).includes(id));

  function titleCounts() {
    const all = SHOP.title.items;
    const own = state.profile.shop.owned.title || [];
    return { own: all.filter((t) => own.includes(t.id)).length, total: all.length };
  }
  function avatarCounts() {
    const av = state.profile.avatar;
    const all = AVATARS_3D.length + SKULL_AVATARS.length;
    return { total: all, cur: av ? (av.type === '3d' ? av.id : av.type === 'skull' ? av.id : null) : null };
  }
  function skinCounts() {
    let own = 0, total = 0;
    for (const c of SKIN_CATS) { total += SHOP[c].items.length; own += (state.profile.shop.owned[c] || []).length; }
    return { own, total };
  }

  function sectionHTML() {
    const tc = titleCounts(), ac = avatarCounts(), sc = skinCounts();
    const jp = state.jackpotState;
    const t = jp.tickets;
    return `
      <div class="gbar col-gbar">
        <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
        <div class="gbar-title"><span class="en">ARCHIVE · 3D SHOWCASE</span><small>도감 · 전리품 진열장</small></div>
        <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
        <button class="icon-btn gbar-help" type="button" data-act="table" aria-label="잭팟 당첨표">${icon('help', 18)}</button>
      </div>
      <div class="col-body">
        <div class="col-hero">
          <div class="col-stage" id="colStage">
            <div class="col-canvas-host" id="colCanvasHost"></div>
            <div class="col-2d" id="col2d"><img id="col2dImg" alt="" decoding="async" /><div class="col-2d-banner" id="col2dBanner"></div></div>
            <div class="col-sel" id="colSelInfo"><span class="en" id="colSelEn">—</span><b id="colSelKr">진열할 전리품을 선택하세요</b></div>
            <div class="col-hint en">${icon('refresh', 11)} DRAG TO ROTATE · AUTO TURN</div>
          </div>
          <div class="col-side">
            <div class="col-stats" id="colStats">
              <div class="col-stat"><small>칭호</small><b class="tabular">${tc.own} / ${tc.total}</b></div>
              <div class="col-stat"><small>아바타</small><b class="tabular">${ac.total}종</b></div>
              <div class="col-stat"><small>스킨</small><b class="tabular">${sc.own} / ${sc.total}</b></div>
              <div class="col-stat"><small>잭팟 스핀</small><b class="tabular">${jp.totalSpins || 0}회</b></div>
              <div class="col-stat"><small>최고 당첨</small><b class="tabular">${fmt(jp.bestWin || 0)}</b></div>
              <div class="col-stat"><small>연속 꽝</small><b class="tabular">${jp.lossStreak || 0} / 5</b></div>
            </div>
            <div class="col-ticketbar" id="colTicketBar">
              ${t.skin > 0 ? `<button type="button" class="jp-ticket jp-voucher" data-act="redeem-skin">${icon('gift', 12)} 스킨 교환권 <b class="tabular">×${t.skin}</b> · 사용</button>` : ''}
              ${t.spin > 0 ? `<button type="button" class="jp-ticket" data-act="go-jackpot">${icon('bolt', 12)} 무료 스핀 티켓 <b class="tabular">×${t.spin}</b> · 잭팟으로</button>` : ''}
              ${t.discount > 0 ? `<span class="jp-ticket">${icon('shop', 12)} 상점 10% 쿠폰 <b class="tabular">×${t.discount}</b></span>` : ''}
              ${t.minigame > 0 ? `<span class="jp-ticket">${icon('dice', 12)} 미니게임 무료 패스 <b class="tabular">×${t.minigame}</b></span>` : ''}
              ${(!t.skin && !t.spin && !t.discount && !t.minigame) ? `<button type="button" class="jp-ticket" data-act="go-jackpot">${icon('sparkles', 12)} JACKPOT 777 도전 →</button>` : ''}
            </div>
            <p class="col-note">수집한 칭호 · 아바타 · 3D 스킨이 진열장에 그대로 쌓입니다. 전리품을 누르면 무대 위에서 3D로 회전시켜 볼 수 있어요.</p>
          </div>
        </div>
        <div class="col-tabs" role="tablist">
          <button type="button" role="tab" class="col-tab active" data-tab="titles" aria-selected="true">${icon('crown', 13)} 칭호 <small class="tabular">${tc.own}/${tc.total}</small></button>
          <button type="button" role="tab" class="col-tab" data-tab="avatars" aria-selected="false">${icon('user', 13)} 아바타 <small class="tabular">${ac.total}</small></button>
          <button type="button" role="tab" class="col-tab" data-tab="skins" aria-selected="false">${icon('shield', 13)} 스킨 <small class="tabular">${sc.own}/${sc.total}</small></button>
        </div>
        <div class="col-panel" id="colPanel"></div>
      </div>`;
  }

  function titleCard(t) {
    const own = owned('title', t.id);
    const equipped = (state.profile.titleId || 'rookie') === t.id;
    const lim = t.limited ? `<span class="col-tag lim en">${esc(titleLimitedTagEn(t))}</span>` : '';
    return `<button type="button" class="col-card col-title ${own ? 'owned' : 'locked'} ${equipped ? 'equipped' : ''} r-${esc(t.rarity || 'common')}" data-pick="title" data-id="${esc(t.id)}" data-equip-cat="title">
      <span class="col-banner">
        <img class="cb-img" src="${esc(titleBannerUrl(t.id))}" alt="" loading="lazy" decoding="async" draggable="false">
        <span class="col-banner-txt"><b>${esc(t.name)}</b><small class="en">${esc(t.en || '')}</small></span>
        ${lim}
        ${equipped ? '<span class="col-tag eq en">EQUIPPED</span>' : (own ? '' : `<span class="col-tag lock en">${t.limited ? 'LOCKED' : 'NOT OWNED'}</span>`)}
      </span>
      <span class="col-meta"><em>${own ? (equipped ? '장착 중' : '탭하여 장착') : (t.limited ? titleLimitedLabel(t) : `${fmt(t.price)} CHIPS`)}</em></span>
    </button>`;
  }
  function avatarCard(id, name, en, type) {
    const av = state.profile.avatar;
    const equipped = av && ((type === '3d' && av.type === '3d' && av.id === id) || (type === 'skull' && av.type === 'skull' && av.id === id));
    const url = type === '3d' ? avatar3dUrl(id) : skullUrl(id);
    return `<button type="button" class="col-card col-avatar ${equipped ? 'equipped' : ''}" data-pick="avatar" data-id="${esc(id)}" data-avtype="${type}">
      <span class="col-av"><img src="${esc(url)}" alt="${esc(name)}" loading="lazy" decoding="async" /></span>
      <span class="col-meta"><b>${esc(name)}</b><small class="en">${esc(en)}</small>${equipped ? '<span class="col-tag eq en">EQUIPPED</span>' : ''}</span>
    </button>`;
  }
  function skinCard(cat, it) {
    const own = owned(cat, it.id);
    let equipped = false;
    const eq = state.profile.shop.equipped;
    if (cat === 'itemskin') equipped = !!(eq.itemskin && eq.itemskin[it.slot] === it.id);
    else if (cat === 'theme') equipped = (it.kind === 'mood' ? state.lightMood : state.roomTheme) === it.id;
    else equipped = eq[cat] === it.id;
    const is3d = !!showcaseModelUrl(cat, it);
    return `<button type="button" class="col-card col-skin ${own ? 'owned' : 'locked'} ${equipped ? 'equipped' : ''}" data-pick="skin" data-cat="${esc(cat)}" data-id="${esc(it.id)}" data-equip-cat="${esc(cat)}">
      <span class="col-skinimg"><img src="${esc(shopThumb(cat, it.id))}" alt="${esc(it.name)}" loading="lazy" decoding="async" />${is3d ? '<span class="col-tag d3 en">3D</span>' : ''}${equipped ? '<span class="col-tag eq en">EQUIPPED</span>' : (own ? '' : '<span class="col-tag lock en">LOCKED</span>')}</span>
      <span class="col-meta"><b>${esc(it.name)}</b><small class="en">${esc(it.en || '')}</small><em>${own ? (equipped ? '장착 중' : '탭하여 장착') : `${fmt(it.price)} CHIPS`}</em></span>
    </button>`;
  }

  function renderPanel() {
    const panel = root.querySelector('#colPanel');
    if (!panel) return;
    if (activeTab === 'titles') {
      panel.innerHTML = `<div class="col-grid col-grid-titles" id="colGridTitles">${SHOP.title.items.map(titleCard).join('')}</div>`;
    } else if (activeTab === 'avatars') {
      panel.innerHTML = `<div class="col-sec-h en">3D RENDERED AVATARS · ${AVATARS_3D.length} <span>신규 3D 아바타 13종</span></div>
        <div class="col-grid col-grid-avatars" id="colGridAv3d">${AVATARS_3D.map((a) => avatarCard(a.id, a.name, a.en, '3d')).join('')}</div>
        <div class="col-sec-h en">SKULL ICONS · ${SKULL_AVATARS.length} <span>기존 해골 아바타</span></div>
        <div class="col-grid col-grid-avatars" id="colGridAvSkull">${SKULL_AVATARS.map((id, i) => avatarCard(id, `해골 아바타 ${String(i + 1).padStart(2, '0')}`, `SKULL ${String(i + 1).padStart(2, '0')}`, 'skull')).join('')}</div>`;
    } else {
      panel.innerHTML = SKIN_CATS.map((c) => `<div class="col-sec-h en">${esc(SHOP[c].en)} <span>${esc(CAT_KR[c])} · ${SHOP[c].items.length}</span></div>
        <div class="col-grid col-grid-skins" data-cat-row="${c}">${SHOP[c].items.map((it) => skinCard(c, it)).join('')}</div>`).join('');
    }
  }

  function paintSelInfo(cat, item, is3d) {
    const en = root.querySelector('#colSelEn'), kr = root.querySelector('#colSelKr');
    if (en) en.textContent = item && item.en ? item.en : '';
    if (kr) kr.textContent = item ? item.name : '진열할 전리품을 선택하세요';
  }

  async function selectShowcase(cat, id, opts = {}) {
    const item = shopItem(cat, id) || null;
    selected = { cat, id };
    const sig = ++selSig;
    const url = showcaseModelUrl(cat, item);
    const img = root.querySelector('#col2dImg');
    const banner = root.querySelector('#col2dBanner');
    const box2d = root.querySelector('#col2d');
    paintSelInfo(cat, item, !!url);
    if (url) {
      if (box2d) box2d.classList.remove('show');
      if (banner) banner.style.backgroundImage = '';
      if (scene && scene.ready) {
        const ok = await scene.load(url);
        if (sig !== selSig) return;
        if (!ok && box2d && img) { img.src = shopThumb(cat, id); box2d.classList.add('show'); }
      }
    } else {
      if (scene && scene.ready) scene.reset();
      if (box2d && img) {
        if (cat === 'avatar') {
          img.src = avatarUrlOf(state.profile) || skullUrl('skull_01');
        } else {
          img.src = shopThumb(cat, id);
        }
        img.onerror = () => { if (box2d) box2d.classList.remove('show'); };
        box2d.classList.add('show');
      }
      if (banner) {
        if (cat === 'title') { banner.style.backgroundImage = `url('${titleBannerUrl(id)}')`; banner.classList.add('show'); img.style.display = 'none'; }
        else { banner.classList.remove('show'); banner.style.backgroundImage = ''; img.style.display = ''; }
      }
    }
    // highlight card
    root.querySelectorAll('.col-card.sel').forEach((el) => el.classList.remove('sel'));
    root.querySelectorAll(`.col-card[data-id="${CSS.escape ? CSS.escape(id) : id}"]`).forEach((el) => {
      const pc = el.getAttribute('data-pick');
      if (cat === 'title' && pc === 'title') el.classList.add('sel');
      else if (cat === 'avatar' && pc === 'avatar') el.classList.add('sel');
      else if (pc === 'skin' && el.getAttribute('data-cat') === cat) el.classList.add('sel');
    });
    try { localStorage.setItem('bluffclub.archive.last', JSON.stringify({ cat, id })); } catch (_) {}
    if (opts.scroll) { try { root.querySelector('#colStage') && root.querySelector('#colStage').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }
  }

  /* ---------- mount ---------- */
  root.innerHTML = `<section class="col screen-col" data-screen="collection">${sectionHTML()}</section>`;
  renderPanel();

  try {
    scene = new ShowcaseScene(root.querySelector('#colCanvasHost'));
    window.__COL_SCENE__ = scene;
  } catch (e) {
    console.warn('[BLUFF CLUB] collection 3D failed:', e && e.message ? e.message : e);
    scene = null;
  }
  const onResize = () => { try { scene && scene.resize(); } catch (_) {} };
  window.addEventListener('resize', onResize);
  scope.add(() => window.removeEventListener('resize', onResize));

  // initial showcase: equipped 3D mask/gun → saved last → title equipped
  let initPick = { cat: 'title', id: state.profile.titleId || 'rookie' };
  try {
    const last = JSON.parse(localStorage.getItem('bluffclub.archive.last') || 'null');
    if (last && last.cat && last.id && shopItem(last.cat, last.id)) initPick = last;
  } catch (_) {}
  const eqMask = state.profile.shop.equipped.mask;
  const eqGun = state.profile.shop.equipped.gunmodel;
  if (!initPick || initPick.cat === 'title') {
    if (eqMask) initPick = { cat: 'mask', id: eqMask };
    else initPick = { cat: 'gunmodel', id: eqGun || 'base' };
  }
  setTimeout(() => { if (scope.alive) selectShowcase(initPick.cat, initPick.id); }, 60);

  /* ---------- events ---------- */
  scope.on(root, 'click', async (e) => {
    try { audio.unlock(); } catch (_) {}
    const act = e.target.closest('[data-act]');
    const actId = act ? act.getAttribute('data-act') : null;
    if (actId === 'back') { try { audio.click(); } catch (_) {} ctx.go('#/lobby'); return; }
    if (actId === 'go-jackpot') { try { audio.click(); } catch (_) {} ctx.go('#/jackpot'); return; }
    if (actId === 'table') { try { audio.click(); } catch (_) {} ctx.go('#/jackpot'); return; }
    if (actId === 'redeem-skin') {
      try { audio.click(); } catch (_) {}
      const r = state.redeemSkinVoucher();
      if (r && r.ok) {
        if (r.altChips) toast(`모든 스킨 보유 — 대체 보상 +${fmt(r.altChips)} CHIPS!`, 'gold', 2600);
        else toast(`스킨 교환권 사용 — ‘${r.name}’ 획득!`, 'gold', 2600);
        try { audio.purchaseSfx(); audio.coinCascade(4, 0.06); } catch (_) {}
        ctx.rerender && ctx.rerender();
        return;
      }
      toast('사용할 스킨 교환권이 없어요.', 'info', 1500); return;
    }
    const tab = e.target.closest('.col-tab');
    if (tab) {
      try { audio.click(); } catch (_) {}
      activeTab = tab.getAttribute('data-tab');
      root.querySelectorAll('.col-tab').forEach((b) => { const on = b === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
      renderPanel();
      return;
    }
    const card = e.target.closest('.col-card');
    if (card) {
      try { audio.click(); } catch (_) {}
      const pick = card.getAttribute('data-pick');
      const id = card.getAttribute('data-id');
      if (pick === 'title') {
        const own = owned('title', id);
        selectShowcase('title', id);
        if (own) { if (state.equipItem('title', id)) { toast(`칭호 장착 — ‘${shopItem('title', id).name}’`, 'gold', 1500); } }
        else { const t = shopItem('title', id); toast(t && t.limited ? `${titleLimitedLabel(t)} — 한정 칭호는 도전으로만 획득!` : '아직 보유하지 않은 칭호입니다.', 'info', 1700); }
        renderPanel();
        return;
      }
      if (pick === 'avatar') {
        const type = card.getAttribute('data-avtype');
        state.setAvatar(type === '3d' ? { type: '3d', id } : { type: 'skull', id });
        selectShowcase('avatar', id);
        toast(type === '3d' ? '3D 아바타 장착 완료!' : '아바타 장착 완료!', 'gold', 1400);
        try { audio.purchaseSfx(); } catch (_) {}
        renderPanel();
        return;
      }
      if (pick === 'skin') {
        const cat = card.getAttribute('data-cat');
        selectShowcase(cat, id);
        if (owned(cat, id)) {
          if (state.equipItem(cat, id)) { toast(`${CAT_KR[cat] || cat} 장착 — ${shopItem(cat, id).name}`, 'gold', 1500); }
        } else {
          toast(`미보유 — 상점에서 ${fmt(shopItem(cat, id).price)} CHIPS`, 'info', 1600);
        }
        renderPanel();
        return;
      }
    }
  });
  const unsub = state.subscribe(() => { if (scope.alive) { /* keeps counters fresh on next paint */ } });
  scope.add(unsub);

  return {
    name: 'collection',
    destroy() {
      try { scene && scene.dispose(); } catch (_) {}
      scene = null;
      try { if (window.__COL_SCENE__) delete window.__COL_SCENE__; } catch (_) {}
      scope.destroy();
    },
    debug() {
      return {
        screen: 'collection',
        tab: activeTab,
        selected,
        scene3d: scene ? { ready: !!scene.ready, current: !!scene.current, cache: scene.cache ? scene.cache.size : 0, rotY: scene.turntable ? +scene.turntable.rotation.y.toFixed(3) : 0 } : { ready: false, fallback: true },
        counts: { titles: titleCounts(), skins: skinCounts(), avatars3d: AVATARS_3D.length, skulls: SKULL_AVATARS.length },
        equippedTitle: state.profile.titleId || 'rookie',
        avatar: state.profile.avatar || null,
      };
    },
    qaTab(t) { activeTab = t; renderPanel(); return activeTab; },
    qaSelect(cat, id) { return selectShowcase(cat, id); },
    qaRotate(y) { if (scene && scene.turntable) { scene.turntable.rotation.y += Number(y) || 0.6; return scene.turntable.rotation.y; } return 0; },
  };
}
