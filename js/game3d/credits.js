// BLUFF CLUB v2.0 — CC BY 4.0 model credits (authors embedded in each Sketchfab GLB)
import { openModal } from '../core/ui.js';
import { esc } from '../core/util.js';

export const CREDITS = [
  { file: 'room.glb', title: 'Interogation Room', author: 'denis_cliofas', handle: 'denis_cliofas', url: 'https://sketchfab.com/3d-models/interogation-room-6e9151ec29494469a74081ddc054d569' },
  { file: 'table.glb', title: 'Industrial steel table', author: 'pawuwa', handle: 'pawuwa', url: 'https://sketchfab.com/3d-models/industrial-steel-table-8c828ecef936422e932dbfe4c3701c20' },
  { file: 'shotgun.glb', title: 'Low Poly Pump Action Shotgun', author: 'Nez1x75', handle: 'Nez1x75', url: 'https://sketchfab.com/3d-models/low-poly-pump-action-shotgun-bc75fb6c7dab4b148e280e7243f67a19' },
  { file: 'shell.glb', title: 'Shotgun shell - game-ready', author: 'kamsz', handle: 'kamsz', url: 'https://sketchfab.com/3d-models/shotgun-shell-game-ready-e213dfda76834d1a85dfe9410167cc2c' },
  { file: 'magnifier.glb', title: 'Magnifier', author: 'Samuel Francis Johnson (Oneironauticus)', handle: 'oneironauticus', url: 'https://sketchfab.com/3d-models/magnifier-422247e5c79c4a62958bb2bad786072f' },
  { file: 'handsaw.glb', title: 'Scie égoine (Handsaw)', author: 'payetw974', handle: 'payetw974', url: 'https://sketchfab.com/3d-models/scie-egoine-handsaw-0c2cd4f9aca341699807a3a893ae4065' },
  { file: 'handcuffs.glb', title: 'Low Poly Handcuffs', author: 'hempter', handle: 'evilonamission', url: 'https://sketchfab.com/3d-models/low-poly-handcuffs-da1c82132ae64c13914904329799f56e' },
  { file: 'soda_can.glb', title: 'Soda can', author: 'Fridge (Youssef Darwish)', handle: 'youssefdarwish01', url: 'https://sketchfab.com/3d-models/soda-can-56d1158e9e0b4775af1fd69c7ab535f2' },
  { file: 'medkit.glb', title: 'First aid box', author: 'TahirNilin', handle: 'TahirNilin', url: 'https://sketchfab.com/3d-models/first-aid-box-b09587662ab3469bb24f23be6a6fd033' },
  { file: 'phone.glb', title: "90's Retro Phone", author: 'Nouman Sultan', handle: 'noumansultan', url: 'https://sketchfab.com/3d-models/90s-retro-phone-cc8faf64f9a3412fb2e8e96248060fdc' },
  { file: 'crt_monitor.glb', title: 'CRT Computer Monitor', author: 'Dan', handle: 'fizyman', url: 'https://sketchfab.com/3d-models/crt-computer-monitor-f2ff0013f86e4cd0a2aee183a23bdfee' },
  { file: 'dealer_mask.glb', title: 'Plague Doctor Mask', author: 'sui (jjosh.wwashington)', handle: 'jjosh.wwashington', url: 'https://sketchfab.com/3d-models/plague-doctor-mask-d5a913dd1c7d4685b160c74584e2e2ab' },
  { file: 'supply_box.glb', title: 'Military Box', author: 'pe4atnikov', handle: 'pe4atnikov', url: 'https://sketchfab.com/3d-models/military-box-cdad8f94663c411d8b7815c7877d3a76' },
  { file: 'dealer_hands.glb', title: 'Tactical Combat Gloves - Game Ready', author: 'Exactly (txyrm70)', handle: 'txyrm70', url: 'https://sketchfab.com/3d-models/tactical-combat-gloves-game-ready-5e8f53fcba864163a199fa22baa653cb' },
  { file: 'inverter.glb', title: 'Vintage Industrial Light Switches Type A', author: 'Mad_Lobster_Workshop', handle: 'Mad_Lobster_Workshop', url: 'https://sketchfab.com/3d-models/vintage-industrial-light-switches-type-a-731c91e0943546ecab6454aadd381f98' },
  { file: 'steal_chip.glb', title: 'Chip Style 1', author: 'Jack Jaeger (jh.4amm)', handle: 'jh.4amm', url: 'https://sketchfab.com/3d-models/chip-style-1-c16763e8e8a34389b6cc40d85537f04d' },
];

export function openCreditsModal() {
  const rows = CREDITS.map(
    (c) => `<li class="cr-row">
      <span class="cr-ic">3D</span>
      <div class="cr-txt">
        <b>${esc(c.title)}</b>
        <small>by <a href="${c.url}" target="_blank" rel="noopener noreferrer">${esc(c.author)}</a> · <span class="en">CC BY 4.0</span> · <code>${esc(c.file)}</code></small>
      </div>
    </li>`
  ).join('');
  openModal({
    title: 'CREDITS <span class="modal-kr">크레딧</span>',
    sub: '3D 모델 · CC BY 4.0 (Sketchfab) — 텍스처는 경량화를 위해 리사이즈·WebP 변환했습니다.',
    html: `<div class="credits-card">
      <p class="cr-note">BLUFF CLUB의 3D 테이블은 아래 아티스트의 Sketchfab 모델을 <b>CC BY 4.0</b> 라이선스로 사용하며, 원본 모델·텍스처를 웹용으로 최적화했습니다. 각 아티스트의 원본 페이지에서 라이선스 전문을 확인할 수 있습니다.</p>
      <ul class="cr-list">${rows}</ul>
      <div class="cr-sfx"><b>FOLEY AUDIO</b> <span>CC0 퍼블릭 도메인 효과음 팩 (샷건 · 유리 · 금속 · 도구 · 실내 앰비언스) + Web Audio 신스 SFX. 모든 소리는 <code>assets/sfx/</code>에 압축 보관됩니다.</span></div>
      <p class="cr-foot">BLUFF CLUB v2.0 · 100% 가상 칩 전용 아케이드 · 실제 화폐·결제·환전 없음</p>
    </div>`,
    panelCls: 'modal-credits',
    actions: [{ label: '닫기', cls: 'btn-gold' }],
  });
}
