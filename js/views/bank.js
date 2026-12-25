// BLUFF CLUB v2.7 #33800 — 3D ATM BANK (지하실 금고 은행)
// 지갑 CHIPS ↔ 안전 금고 BANK 입출금 · 빠른 금액(1만/5만/10만/전액) + 직접 입력 · 최근 20건 내역.
// 실제 3D atm_machine.glb 쇼케이스(다크 지하실 조명, 살짝 회전/줌) + 깔끔한 다크 글래스 패널.

import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';
import { icon } from '../core/icons.js?v=3.5.2';
import { secondaryDprCap } from '../game3d/quality.js?v=3.5.2';
import { esc, fmt, createScope } from '../core/util.js?v=3.5.2';
import { toast } from '../core/ui.js?v=3.5.2';

const ATM_URL = new URL('../../assets/3d/atm_machine.glb', import.meta.url).href;
const QUICK = [10000, 50000, 100000];

function kstClock(ts) {
  try {
    return new Date(ts).toLocaleTimeString('ko-KR', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Seoul' });
  } catch (_) {
    const d = new Date(ts || Date.now());
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
}

export function mountBank(root, ctx) {
  const { state, audio } = ctx;
  const scope = createScope();
  let mode = 'deposit'; // deposit | withdraw
  let pick = 10000; // number | 'all'
  try {
    audio.startAmbience();
    audio.startHomeBgm();
  } catch (_) {}

  root.innerHTML = `
    <section class="bank-view" data-screen="bank">
      <div class="gbar bank-gbar">
        <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
        <div class="gbar-title"><span class="en">BASEMENT VAULT · ATM</span><small>지하실 금고 은행 — 안전 보관</small></div>
        <span class="gbar-chips">${icon('coin', 13)} <b class="tabular" id="bankTopChips">${fmt(state.chips)}</b></span>
        <button class="icon-btn gbar-help" type="button" data-act="help" aria-label="은행 안내">${icon('help', 18)}</button>
      </div>
      <div class="bank-grid">
        <div class="bank-showcase" id="bankShowcase">
          <div class="bank-canvas-host" id="bankCanvasHost"></div>
          <div class="bank-vignette"></div>
          <div class="bank-tag en">VAULT 01 · DEPOSITORY</div>
          <div class="bank-plate">
            <b class="en">SAFE DEPOSIT</b>
            <span>금고에 맡긴 칩은 판돈·베팅과 분리되어 패배·연패에도 그대로 보관됩니다.</span>
          </div>
        </div>
        <div class="bank-panel">
          <div class="bank-bal">
            <div class="bank-card wallet">
              <small class="en">WALLET · 지갑 CHIPS</small>
              <b class="tabular" id="bankWallet">${fmt(state.chips)}</b>
              <span>지금 바로 게임에 걸 수 있는 칩</span>
            </div>
            <div class="bank-card vault">
              <small class="en">BANK · 안전 금고</small>
              <b class="tabular" id="bankVault">${fmt(state.bank)}</b>
              <span>패배해도 사라지지 않는 보관 칩</span>
            </div>
          </div>
          <div class="bank-tabs" role="tablist">
            <button type="button" class="bank-tab ${mode === 'deposit' ? 'active' : ''}" data-bank-mode="deposit" role="tab">${icon('bank', 14)} 입금 <small class="en">DEPOSIT</small></button>
            <button type="button" class="bank-tab ${mode === 'withdraw' ? 'active' : ''}" data-bank-mode="withdraw" role="tab">${icon('coin', 14)} 출금 <small class="en">WITHDRAW</small></button>
          </div>
          <div class="bank-quick" id="bankQuick">
            ${QUICK.map((v) => `<button type="button" class="bank-qbtn" data-bank-quick="${v}"><b class="tabular">${fmt(v)}</b><small>${v === 10000 ? '1만' : v === 50000 ? '5만' : '10만'}</small></button>`).join('')}
            <button type="button" class="bank-qbtn all" data-bank-quick="all"><b>전액</b><small>MAX</small></button>
          </div>
          <div class="bank-input-row">
            <label class="bank-input-wrap">
              <span class="en">직접 입력 · CUSTOM</span>
              <input class="bank-input tabular" id="bankCustom" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="9" placeholder="금액 직접 입력 (CHIPS)" autocomplete="off">
            </label>
            <button type="button" class="btn btn-gold btn-lg bank-go" id="bankGo">${icon('bank', 15)} <span id="bankGoLabel">입금하기</span></button>
          </div>
          <p class="bank-note" id="bankNote"></p>
          <div class="bank-log-head"><span class="en">RECENT 20 · 최근 입출금 내역</span><small id="bankLogCount">0 / 20</small></div>
          <ul class="bank-log" id="bankLog"></ul>
        </div>
      </div>
    </section>`;

  // ---------- 3D ATM showcase ----------
  let renderer = null;
  let scene = null;
  let camera = null;
  let raf = 0;
  let atm = null;
  let destroyed = false;
  let clock0 = performance.now();
  const host = root.querySelector('#bankCanvasHost');
  function init3d() {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, secondaryDprCap())); // v3.2.3: low 등급 1.0
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.domElement.className = 'bank-canvas';
      renderer.domElement.setAttribute('aria-label', '3D ATM 은행 기기');
      host.appendChild(renderer.domElement);
      scene = new THREE.Scene();
      scene.background = new THREE.Color('#05070a');
      scene.fog = new THREE.FogExp2('#05070a', 0.09);
      camera = new THREE.PerspectiveCamera(40, 1, 0.05, 40);
      // dark basement lighting: warm key + cold rim + green CRT glow
      const amb = new THREE.HemisphereLight('#5e6c86', '#141009', 0.5);
      scene.add(amb);
      const key = new THREE.SpotLight('#ffd7a8', 55, 12, 0.55, 0.7, 1.5);
      key.position.set(-1.6, 2.9, 2.2);
      key.target.position.set(0, 0.9, 0);
      scene.add(key, key.target);
      const rim = new THREE.SpotLight('#7fb6ff', 30, 10, 0.6, 0.7, 1.5);
      rim.position.set(1.9, 2.2, -1.6);
      rim.target.position.set(0, 0.9, 0);
      scene.add(rim, rim.target);
      const glow = new THREE.PointLight('#4dff9a', 5.5, 4.5, 2);
      glow.position.set(0.0, 1.15, 1.05);
      scene.add(glow);
      // wet concrete floor
      const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), new THREE.MeshStandardMaterial({ color: 0x10151a, roughness: 0.78, metalness: 0.32 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0;
      scene.add(floor);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.018, 8, 48), new THREE.MeshStandardMaterial({ color: 0x8a6a34, metalness: 0.9, roughness: 0.32, emissive: 0x2b1e08, emissiveIntensity: 0.5 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.012;
      scene.add(ring);
      const lb = new GLTFLoader().loadAsync(ATM_URL).then((gltf) => {
        if (destroyed) return;
        const src = gltf.scene;
        src.updateMatrixWorld(true);
        const wrap = new THREE.Group();
        wrap.add(src);
        let bb = new THREE.Box3().setFromObject(wrap);
        let sz = bb.getSize(new THREE.Vector3());
        const k = 1.62 / Math.max(sz.x, sz.y, sz.z);
        src.scale.multiplyScalar(k);
        src.updateMatrixWorld(true);
        bb = new THREE.Box3().setFromObject(wrap);
        const c = bb.getCenter(new THREE.Vector3());
        src.position.x -= c.x;
        src.position.z -= c.z;
        src.position.y -= bb.min.y;
        wrap.updateMatrixWorld(true);
        wrap.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = false;
          o.receiveShadow = false;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) {
            if (!m) continue;
            if (m.map) { m.map.anisotropy = 4; m.map.colorSpace = THREE.SRGBColorSpace; m.map.needsUpdate = true; }
            if ('envMapIntensity' in m) m.envMapIntensity = 0.85;
            m.needsUpdate = true;
          }
        });
        atm = wrap;
        scene.add(wrap);
        host.classList.add('ready');
      }).catch((e) => { console.warn('[BANK] ATM model load failed:', e && e.message ? e.message : e); host.classList.add('error'); });
      scope.add(() => { try { lb.catch(() => {}); } catch (_) {} });
      const resize = () => {
        if (!renderer || destroyed) return;
        const w = host.clientWidth || 420;
        const h = host.clientHeight || 420;
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      };
      resize();
      scope.on(window, 'resize', resize);
      const loop = () => {
        if (destroyed || !renderer) return;
        raf = requestAnimationFrame(loop);
        const t = (performance.now() - clock0) / 1000;
        if (atm) {
          // subtle slow turn + breathing zoom
          atm.rotation.y = -0.34 + Math.sin(t * 0.42) * 0.32;
          const z = 3.25 - Math.sin(t * 0.31) * 0.16;
          camera.position.set(Math.sin(t * 0.18) * 0.42, 1.28 + Math.sin(t * 0.27) * 0.05, z);
          camera.lookAt(0, 0.86, 0);
        }
        renderer.render(scene, camera);
      };
      loop();
    } catch (e) {
      console.warn('[BANK] 3D showcase failed:', e && e.message ? e.message : e);
      host.classList.add('error');
    }
  }
  init3d();

  // ---------- UI logic ----------
  const $ = (s) => root.querySelector(s);
  function selectedAmount() {
    const avail = mode === 'deposit' ? state.chips : state.bank;
    if (pick === 'all') return Math.max(0, Math.floor(avail));
    return Math.max(0, Math.min(Math.floor(avail), Math.floor(Number(pick) || 0)));
  }
  function refresh() {
    const wallet = state.chips;
    const bank = state.bank;
    $('#bankWallet').textContent = fmt(wallet);
    $('#bankVault').textContent = fmt(bank);
    $('#bankTopChips').textContent = fmt(wallet);
    const avail = mode === 'deposit' ? wallet : bank;
    root.querySelectorAll('[data-bank-mode]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-bank-mode') === mode));
    root.querySelectorAll('[data-bank-quick]').forEach((b) => {
      const v = b.getAttribute('data-bank-quick');
      const on = String(pick) === v;
      b.classList.toggle('active', on);
      b.disabled = v === 'all' ? avail <= 0 : Number(v) > avail;
    });
    const amt = selectedAmount();
    const go = $('#bankGo');
    $('#bankGoLabel').textContent = mode === 'deposit' ? '입금하기' : '출금하기';
    go.classList.toggle('btn-gold', mode === 'deposit');
    go.classList.toggle('btn-emerald', mode === 'withdraw');
    go.disabled = amt <= 0;
    const note = $('#bankNote');
    if (amt <= 0) note.textContent = avail <= 0 ? (mode === 'deposit' ? '지갑에 입금할 CHIPS가 없습니다.' : '금고에 출금할 BANK가 없습니다.') : '입출금할 금액을 선택하거나 직접 입력하세요.';
    else note.innerHTML = `<b>${fmt(amt)} CHIPS</b> ${mode === 'deposit' ? '를 금고에 안전 보관합니다.' : '를 지갑으로 출금합니다.'} <small>(입출금 후 지갑 ${fmt(mode === 'deposit' ? wallet - amt : wallet + amt)} · 금고 ${fmt(mode === 'deposit' ? bank + amt : bank - amt)})</small>`;
    // history
    const log = state.bankLog;
    const list = $('#bankLog');
    $('#bankLogCount').textContent = `${Math.min(20, log.length)} / 20`;
    if (!log.length) {
      list.innerHTML = `<li class="bank-log-empty">${icon('bank', 14)} 아직 입출금 내역이 없습니다.</li>`;
    } else {
      list.innerHTML = log.slice(0, 20).map((e) => {
        const dep = e.kind === 'deposit';
        return `<li class="bank-log-row ${dep ? 'dep' : 'wdr'}">
          <span class="bl-time tabular">${esc(kstClock(e.ts))}</span>
          <span class="bl-kind">${dep ? icon('bank', 12) + ' 입금' : icon('coin', 12) + ' 출금'}</span>
          <b class="bl-amt tabular">${dep ? '+' : '-'}${fmt(e.amount)}</b>
          <span class="bl-bal tabular">금고 ${fmt(e.bankAfter)}</span>
        </li>`;
      }).join('');
    }
  }
  function doAction() {
    const amt = selectedAmount();
    if (amt <= 0) { audio.error(); toast(mode === 'deposit' ? '입금할 CHIPS가 부족해요.' : '출금할 BANK가 부족해요.', 'warn'); return; }
    audio.bankKey();
    const done = mode === 'deposit' ? state.bankDeposit(amt) : state.bankWithdraw(amt);
    if (!done) { audio.error(); toast('잔액이 부족해요.', 'warn'); return; }
    audio.bankClunk();
    audio.bankBeep();
    toast(mode === 'deposit' ? `${fmt(done)} CHIPS 를 금고에 입금했습니다.` : `${fmt(done)} CHIPS 를 지갑으로 출금했습니다.`, 'gold', 1900);
    pick = mode === 'deposit' ? 10000 : 10000;
    const inp = $('#bankCustom');
    if (inp) inp.value = '';
    refresh();
  }

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const back = e.target.closest('[data-act="back"]');
    if (back) { audio.click(); ctx.go('#/lobby'); return; }
    const help = e.target.closest('[data-act="help"]');
    if (help) { audio.click(); toast('금고(BANK)에 맡긴 칩은 베팅에 쓰이지 않으며, 언제든 지갑으로 출금할 수 있습니다.', 'gold', 2600); return; }
    const mBtn = e.target.closest('[data-bank-mode]');
    if (mBtn) { audio.click(); mode = mBtn.getAttribute('data-bank-mode') === 'withdraw' ? 'withdraw' : 'deposit'; pick = pick === 'all' ? 'all' : 10000; const inp = $('#bankCustom'); if (inp) inp.value = ''; refresh(); return; }
    const qBtn = e.target.closest('[data-bank-quick]');
    if (qBtn && !qBtn.disabled) {
      audio.click();
      const v = qBtn.getAttribute('data-bank-quick');
      pick = v === 'all' ? 'all' : Number(v);
      const inp = $('#bankCustom');
      if (inp) inp.value = '';
      refresh();
      return;
    }
    if (e.target.closest('#bankGo')) { doAction(); return; }
  });
  scope.on(root, 'input', (e) => {
    if (e.target && e.target.id === 'bankCustom') {
      const digits = String(e.target.value || '').replace(/[^0-9]/g, '').slice(0, 9);
      e.target.value = digits;
      pick = digits ? Number(digits) : 0;
      refresh();
    }
  });
  scope.on(root, 'keydown', (e) => {
    if (e.target && e.target.id === 'bankCustom' && e.key === 'Enter') { e.preventDefault(); doAction(); }
  });
  const unsub = state.subscribe(() => refresh());
  scope.add(unsub);
  refresh();

  return {
    name: 'bank',
    destroy() {
      destroyed = true;
      if (raf) { try { cancelAnimationFrame(raf); } catch (_) {} }
      try {
        if (scene) scene.traverse((o) => {
          if (o.geometry && o.geometry.dispose) { try { o.geometry.dispose(); } catch (_) {} }
          const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
          for (const m of ms) {
            if (!m) continue;
            if (m.map && m.map.dispose) { try { m.map.dispose(); } catch (_) {} }
            try { m.dispose(); } catch (_) {}
          }
        });
      } catch (_) {}
      try { if (renderer) { renderer.dispose(); ; if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); } } catch (_) {}
      scope.destroy();
    },
    debug() {
      return { screen: 'bank', mode, pick, chips: state.chips, bank: state.bank, logCount: state.bankLog.length, atm: !!atm, scene3d: !!renderer };
    },
  };
}
