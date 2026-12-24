// BLUFF CLUB v3.4 — SETTINGS modal: basement room theme (4) × lighting mood (3) · supply crate auto-open toggle
// Every control applies live (body dataset → every live 3D scene) and persists to the profile (localStorage).

import { icon } from '../core/icons.js?v=3.4';
import { esc } from '../core/util.js?v=3.4';
import { openModal, toast } from '../core/ui.js?v=3.4';

export const ROOM_OPTIONS = [
  { id: 'basement', kr: '기본 지하실', en: 'BASEMENT', desc: '취조실 · 비상등' },
  { id: 'warehouse', kr: '버려진 창고', en: 'WAREHOUSE', desc: '깨진 창 · 매다는 등' },
  { id: 'bunker', kr: '지하 벙커', en: 'BUNKER', desc: '콘크리트 · 지도 · 통신 장비' },
  { id: 'wine_cellar', kr: '와인 저장고', en: 'WINE CELLAR', desc: '아치 천장 · 오크 선반' },
];
export const MOOD_OPTIONS = [
  { id: 'tungsten', kr: '기본 텅스텐', en: 'TUNGSTEN', desc: '따뜻한 노랑' },
  { id: 'fluorescent', kr: '냉광 형광등', en: 'FLUORESCENT', desc: '초록 공포' },
  { id: 'bloodmoon', kr: '블러드 문', en: 'BLOOD MOON', desc: '붉은 비상등' },
];

export function openSettingsModal(ctx, opts = {}) {
  const { state, audio } = ctx;
  if (!state) return null;

  function bodyHTML() {
    const s = state.settings;
    const lowNote = (() => {
      try { return document.documentElement.dataset.gfx === 'low'; } catch (_) { return false; }
    })();
    return `
      <div class="set-wrap">
        <div class="set-sec">
          <span class="wv-label en">01 · BASEMENT ROOM / 지하실 공간 <small class="set-note">4공간 × 3조명 = 12가지 무드</small></span>
          <div class="set-grid" id="setRoomGrid">
            ${ROOM_OPTIONS.map((r) => `<button type="button" class="set-opt ${s.roomTheme === r.id ? 'active' : ''}" data-room="${r.id}" aria-pressed="${s.roomTheme === r.id ? 'true' : 'false'}">
              <span class="set-opt-k en">${esc(r.en)}</span><b>${esc(r.kr)}</b><small>${esc(r.desc)}</small>
            </button>`).join('')}
          </div>
          ${lowNote ? `<p class="set-low">${icon('shield', 12)} 이 기기는 저사양(low) 등급 — 기본 지하실로 자동 표시됩니다 (메모리 보호).</p>` : ''}
        </div>
        <div class="set-sec">
          <span class="wv-label en">02 · LIGHTING MOOD / 조명 무드</span>
          <div class="set-grid set-grid-3" id="setMoodGrid">
            ${MOOD_OPTIONS.map((m) => `<button type="button" class="set-opt mood-${m.id} ${s.lightMood === m.id ? 'active' : ''}" data-mood="${m.id}" aria-pressed="${s.lightMood === m.id ? 'true' : 'false'}">
              <span class="set-swatch sw-${m.id}"></span><b>${esc(m.kr)}</b><small>${esc(m.desc)}</small>
            </button>`).join('')}
          </div>
        </div>
        <div class="set-sec">
          <span class="wv-label en">03 · SUPPLY CRATE / 보급 상자</span>
          <button type="button" class="set-switch ${s.autoOpenCrate ? 'on' : ''}" id="setAutoCrate" role="switch" aria-checked="${s.autoOpenCrate ? 'true' : 'false'}" data-act="toggle-crate">
            <span class="set-sw-k"><b>보급 상자 자동 열기</b><small>ON — 상자가 도착하자마자 뚜껑이 열립니다 · OFF — [상자를 눌러 열기]</small></span>
            <span class="set-track" aria-hidden="true"><i></i></span>
            <em class="set-state tabular en">${s.autoOpenCrate ? 'ON' : 'OFF'}</em>
          </button>
          <p class="set-note2">솔로 · 멀티 본인 보급 상자에 공통 적용됩니다. 기본값 OFF · 이 기기에 저장됩니다.</p>
        </div>
      </div>`;
  }

  const modal = openModal({
    title: 'SETTINGS <span class="modal-kr">설정</span>',
    sub: '지하실 공간 · 조명 무드 · 보급 상자 자동 열기 — 실시간 반영 · localStorage 저장',
    html: bodyHTML(),
    panelCls: 'modal-settings',
    dismissible: true,
    actions: [{ label: '완료', cls: 'btn-gold' }],
  });
  if (!modal) return null;
  const back = modal.back;

  function repaint() {
    const s = state.settings;
    back.querySelectorAll('.set-opt[data-room]').forEach((b) => {
      const on = b.getAttribute('data-room') === s.roomTheme;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    back.querySelectorAll('.set-opt[data-mood]').forEach((b) => {
      const on = b.getAttribute('data-mood') === s.lightMood;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const sw = back.querySelector('#setAutoCrate');
    if (sw) {
      sw.classList.toggle('on', !!s.autoOpenCrate);
      sw.setAttribute('aria-checked', s.autoOpenCrate ? 'true' : 'false');
      const st = sw.querySelector('.set-state');
      if (st) st.textContent = s.autoOpenCrate ? 'ON' : 'OFF';
    }
  }

  back.addEventListener('click', (e) => {
    // NOTE: document.body also carries data-room / data-mood (live theme mirror) → scope to the option buttons only
    const room = e.target.closest('.set-opt[data-room]');
    if (room) {
      try { audio.click(); } catch (_) {}
      const id = room.getAttribute('data-room');
      state.setRoomTheme(id);
      repaint();
      const o = ROOM_OPTIONS.find((x) => x.id === id);
      toast(`지하실 공간 — ${o ? o.kr : id}`, 'info', 1400);
      return;
    }
    const mood = e.target.closest('.set-opt[data-mood]');
    if (mood) {
      try { audio.click(); } catch (_) {}
      const id = mood.getAttribute('data-mood');
      state.setLightMood(id);
      repaint();
      const o = MOOD_OPTIONS.find((x) => x.id === id);
      toast(`조명 무드 — ${o ? o.kr : id}`, 'info', 1400);
      return;
    }
    const sw = e.target.closest('.set-switch[data-act="toggle-crate"]');
    if (sw) {
      try { audio.click(); } catch (_) {}
      const next = !state.autoOpenCrate;
      state.setAutoOpenCrate(next);
      repaint();
      toast(next ? '보급 상자 자동 열기 ON — 도착 즉시 뚜껑이 열립니다' : '보급 상자 자동 열기 OFF — 상자를 눌러 열기', next ? 'gold' : 'info', 1800);
    }
  });

  return modal;
}
