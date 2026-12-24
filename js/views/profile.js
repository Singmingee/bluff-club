// BLUFF CLUB v2.5 — profile decoration modal (#31098)
// Opened from the topbar nickname/avatar. Edit nickname, one-line status, avatar (device upload → 128×128
// compressed data URL, or one of 10 CC0 skull emblems) and equip owned title / avatar frame.

import { icon } from '../core/icons.js?v=3.5.1';
import { esc, fmt } from '../core/util.js?v=3.5.1';
import { openModal, toast } from '../core/ui.js?v=3.5.1';
import { validateNickname, cleanNickname, NICKNAME_MAX } from '../core/storage.js?v=3.5.1';
import { SKULL_AVATARS, AVATARS_3D, skullUrl, avatar3dUrl, avatarHTML } from '../core/identity.js?v=3.5.1';
import { SHOP, shopItem, titleBannerUrl } from '../core/shop.js?v=3.5.1';
import { Net } from '../multi/net.js?v=3.5.1';

// Center-square crop → 128×128 → WebP (q0.85) / JPEG fallback. Returns a compact data URL for RTDB.
export function compressAvatarFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type || '')) { reject(new Error('이미지 파일이 아니에요.')); return; }
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('파일을 읽지 못했어요.'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('이미지를 불러오지 못했어요.'));
      img.onload = () => {
        try {
          const S = 128;
          const cv = document.createElement('canvas');
          cv.width = S; cv.height = S;
          const ctx = cv.getContext('2d');
          const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          const side = Math.min(w, h);
          const sx = (w - side) / 2, sy = (h - side) / 2;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, side, side, 0, 0, S, S);
          let out = cv.toDataURL('image/webp', 0.85);
          if (!out.startsWith('data:image/webp')) out = cv.toDataURL('image/jpeg', 0.85);
          // hard size guard for RTDB — re-encode smaller if needed
          if (out.length > 60000) out = cv.toDataURL('image/jpeg', 0.7);
          if (out.length > 60000) out = cv.toDataURL('image/jpeg', 0.55);
          resolve(out);
        } catch (e) { reject(e); }
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

export function openProfileModal(ctx) {
  const { state, audio } = ctx;
  if (!state) return null;
  const prof = state.profile;
  let draftAvatar = prof.avatar ? JSON.parse(JSON.stringify(prof.avatar)) : null;
  let draftImg = prof.avatarImg || '';
  let draftTitle = (prof.shop.equipped && prof.shop.equipped.title) || 'rookie';

  const ownedTitles = (prof.shop.owned.title || []).filter((id) => shopItem('title', id));
  // v3.5.1 (#39067/#39084): 3D avatars are shop unlocks now — unowned ones show a lock + price here
  const ownedAv3d = new Set((prof.shop && prof.shop.owned && prof.shop.owned.avatar) || []);
  const avOwned = (id) => ownedAv3d.has(id) || !!(draftAvatar && draftAvatar.type === '3d' && draftAvatar.id === id);
  const avPrice = (id) => { const it = shopItem('avatar', id); return it ? Number(it.price) || 0 : 0; };

  function previewDataURL() {
    if (draftAvatar && draftAvatar.type === 'upload' && draftImg) return draftImg;
    if (draftAvatar && draftAvatar.type === 'skull' && SKULL_AVATARS.includes(draftAvatar.id)) return skullUrl(draftAvatar.id);
    if (draftAvatar && draftAvatar.type === '3d' && AVATARS_3D.some((a) => a.id === draftAvatar.id)) return avatar3dUrl(draftAvatar.id);
    return '';
  }
  function previewAvHTML() {
    const url = previewDataURL();
    const inner = url
      ? `<img class="av-img" src="${esc(url)}" alt="" draggable="false">`
      : `<span class="av-initial">${esc(String(cleanNickname(prof.nickname) || '?').slice(0, 1).toUpperCase())}</span>`;
    return `<span class="av-ring ring-${esc(draftTitle)} prof-av-xl" id="profAvPreview">${inner}</span>`;
  }

  const html = `
    <div class="prof-edit">
      <div class="prof-head-preview">
        ${previewAvHTML()}
        <div class="prof-head-txt">
          <b id="profPreviewName">${esc(prof.nickname)}</b>
          <span class="title-chip title-${esc(draftTitle)} sm" id="profPreviewTitle" style="background-image:url('${esc(titleBannerUrl(draftTitle))}')">${esc((shopItem('title', draftTitle) || {}).name || '')}</span>
          <span class="prof-status" id="profPreviewStatus">${esc(prof.status || '')}</span>
        </div>
        <span class="prof-rarity-tag en">PROFILE</span>
      </div>

      <div class="prof-sec">
        <span class="wv-label en">01 · PROFILE PHOTO / 프로필 사진</span>
        <div class="prof-av3d-head en">3D RENDERED AVATARS · ${AVATARS_3D.length} <small>상점 해금 · 기본(첫 글자)은 무료</small>
          <button type="button" class="prof-av-shop-btn" id="profAvShopBtn">${icon('shop', 12)} <span>상점에서 해금</span></button>
        </div>
        <div class="prof-av-grid prof-av-grid-3d" id="profAv3dGrid">
          ${AVATARS_3D.map((a) => {
            const owned = avOwned(a.id);
            const price = avPrice(a.id);
            const act = draftAvatar && draftAvatar.type === '3d' && draftAvatar.id === a.id;
            return `<button type="button" class="prof-av-opt ${act ? 'active' : ''} ${owned ? '' : 'locked'}" data-av="3d" data-av-id="${esc(a.id)}" ${owned ? '' : `data-locked="1" data-price="${price}"`} title="${esc(a.name)}${owned ? '' : ` · 잠김 — ${fmt(price)} CHIPS (상점 AVATAR 탭)`}">
            <img src="${esc(avatar3dUrl(a.id))}" alt="${esc(a.name)}" draggable="false" loading="lazy">
            ${owned ? '' : `<span class="prof-av-lock">${icon('lock', 11)} <b class="tabular">${fmt(price)}</b></span>`}
            <small>${esc(a.name)}</small>
          </button>`;
          }).join('')}
        </div>
        <p class="prof-av-lock-note" id="profAvLockNote" hidden></p>
        <div class="prof-av3d-head en">SKULL ICONS · ${SKULL_AVATARS.length} <small>해골 아바타</small></div>
        <div class="prof-av-grid" id="profSkullGrid">
          <button type="button" class="prof-av-opt ${!draftAvatar ? 'active' : ''}" data-av="none" title="기본 (닉네임 첫 글자)">
            <span class="av-ring ring-${esc(draftTitle)} av-lg"><span class="av-initial">${esc(String(prof.nickname || '?').slice(0, 1).toUpperCase())}</span></span>
            <small>기본</small>
          </button>
          ${SKULL_AVATARS.map((id) => `<button type="button" class="prof-av-opt ${draftAvatar && draftAvatar.type === 'skull' && draftAvatar.id === id ? 'active' : ''}" data-av="skull" data-av-id="${id}" title="해골 아바타 ${id.slice(-2)}">
            <img src="${esc(skullUrl(id))}" alt="해골 아바타 ${id.slice(-2)}" draggable="false" loading="lazy">
            <small>SKULL ${id.slice(-2)}</small>
          </button>`).join('')}
          <button type="button" class="prof-av-opt upload ${draftAvatar && draftAvatar.type === 'upload' ? 'active' : ''}" id="profUploadBtn" title="기기에서 사진 업로드 (128×128 자동 압축)">
            <span class="av-ring av-lg"><span class="av-initial">${icon('edit', 18)}</span></span>
            <small>사진 업로드</small>
          </button>
        </div>
        <input type="file" accept="image/*" id="profAvatarFile" hidden>
        <p class="prof-hint">사진은 정사각형 크롭 후 <b>128×128 WebP/JPEG</b>로 자동 압축되어 계정에 저장돼요.</p>
      </div>

      <div class="prof-sec">
        <div class="nick-field-head">
          <label class="field-label" for="profNick">닉네임 <span class="nick-rule">2~12자 · 한글/영문/숫자</span></label>
        </div>
        <div class="field-ico">
          <span class="field-ic">${icon('user', 15)}</span>
          <input class="field-input" id="profNick" data-autofocus maxlength="${NICKNAME_MAX}" value="${esc(cleanNickname(prof.nickname))}" placeholder="2~12자" autocomplete="off" spellcheck="false">
        </div>
        <label class="field-label" for="profStatus">한줄 상태 메시지 <span class="nick-rule">0~30자</span></label>
        <div class="field-ico">
          <span class="field-ic">${icon('chat', 15)}</span>
          <input class="field-input" id="profStatus" maxlength="30" value="${esc(prof.status || '')}" placeholder="예: 오늘도 밤샘 테이블" autocomplete="off" spellcheck="false">
        </div>
        <p class="nick-err" id="profErr" role="alert" hidden></p>
      </div>

      <div class="prof-sec">
        <span class="wv-label en">02 · TITLE &amp; FRAME / 소유 칭호 · 아바타 테두리</span>
        <div class="prof-title-grid" id="profTitleGrid">
          ${ownedTitles.map((id) => {
            const it = shopItem('title', id);
            return `<button type="button" class="prof-title-opt ${draftTitle === id ? 'active' : ''} ${it.limited ? 'limited' : ''}" data-title="${esc(id)}">
              <span class="title-banner sm"><img class="tb-img" src="${esc(titleBannerUrl(id))}" alt="" loading="lazy" decoding="async" draggable="false"><b>${esc(it.name)}</b></span>
            </button>`;
          }).join('')}
        </div>
        <p class="prof-hint">칭호와 테두리는 상점 (<b>TITLE &amp; AVATAR FRAME</b>)과 출석 룰렛 한정 보상에서 얻을 수 있어요.</p>
      </div>
    </div>`;

  const modal = openModal({
    title: 'PROFILE <span class="modal-kr">프로필 꾸미기</span>',
    sub: '상단바 · 랭킹 · 접속 중인 유저 목록 · 멀티 대기실/게임 · 채팅에 실시간 반영됩니다.',
    html,
    panelCls: 'modal-profile',
    dismissible: true,
    actions: [
      { label: '취소', cls: 'btn-ghost' },
      {
        label: '저장', cls: 'btn-gold', id: 'profSave',
        onClick(close, back) {
          const nickEl = back.querySelector('#profNick');
          const statEl = back.querySelector('#profStatus');
          const errEl = back.querySelector('#profErr');
          const nickVal = nickEl ? nickEl.value : '';
          if (cleanNickname(nickVal) !== prof.nickname) {
            const err = validateNickname(nickVal);
            if (err) {
              if (errEl) { errEl.textContent = err; errEl.hidden = false; }
              audio.error();
              if (nickEl) nickEl.focus();
              return false;
            }
            const res = state.setNickname(nickVal);
            if (!res.ok) { if (errEl) { errEl.textContent = res.error || '닉네임 오류'; errEl.hidden = false; } audio.error(); return false; }
            try { Net.updateMyName(res.nickname); } catch (_) {}
          }
          state.setStatus(statEl ? statEl.value : '');
          if (draftAvatar === null) state.setAvatar(null);
          else if (draftAvatar.type === 'skull') state.setAvatar({ type: 'skull', id: draftAvatar.id });
          else if (draftAvatar.type === '3d') state.setAvatar({ type: '3d', id: draftAvatar.id });
          else if (draftAvatar.type === 'upload' && draftImg) state.setAvatar({ type: 'upload', img: draftImg });
          if (draftTitle && (prof.shop.owned.title || []).includes(draftTitle)) state.equipItem('title', draftTitle);
          audio.chip();
          audio.matchPing();
          toast('프로필 저장 완료!', 'gold');
          return undefined;
        },
      },
    ],
  });
  if (!modal) return null;
  const back = modal.back;
  const prevBox = back.querySelector('#profAvPreview');
  const prevName = back.querySelector('#profPreviewName');
  const prevTitle = back.querySelector('#profPreviewTitle');
  const prevStatus = back.querySelector('#profPreviewStatus');
  const errEl = back.querySelector('#profErr');
  const grid = back.querySelector('#profSkullGrid');
  const titleGrid = back.querySelector('#profTitleGrid');
  const fileInp = back.querySelector('#profAvatarFile');

  function refreshPreview() {
    if (prevBox) prevBox.outerHTML = previewAvHTML();
    const nm = back.querySelector('#profNick');
    if (prevName && nm) prevName.textContent = cleanNickname(nm.value) || '—';
    if (prevTitle) {
      const it = shopItem('title', draftTitle);
      prevTitle.className = `title-chip title-${draftTitle} sm`;
      prevTitle.style.backgroundImage = `url('${titleBannerUrl(draftTitle)}')`;
      prevTitle.textContent = it ? it.name : '';
    }
    const st = back.querySelector('#profStatus');
    if (prevStatus) prevStatus.textContent = st ? st.value.slice(0, 30) : '';
    const box = back.querySelector('#profAvPreview');
    if (box) box.className = `av-ring ring-${draftTitle} prof-av-xl`;
  }

  const lockNote = back.querySelector('#profAvLockNote');
  function goShopAvatar() {
    audio.click();
    try { modal.close(); } catch (_) {}
    try { ctx.go('#/shop?cat=avatar'); } catch (_) { location.hash = '#/shop?cat=avatar'; }
  }
  back.addEventListener('click', async (e) => {
    // v3.5.1: 상점 AVATAR 바로가기 (헤더 버튼 · 잠금 안내 버튼)
    if (e.target.closest('#profAvShopBtn') || e.target.closest('#profAvLockGo')) { goShopAvatar(); return; }
    const avBtn = e.target.closest('.prof-av-opt');
    if (avBtn) {
      const lockedId = avBtn.getAttribute('data-av-id');
      if (avBtn.getAttribute('data-locked') === '1' && !(draftAvatar && draftAvatar.type === '3d' && draftAvatar.id === lockedId)) {
        // v3.5.1 (#39067): locked 3D avatar → keep the current photo, show lock + price + shop shortcut
        audio.error();
        const it = shopItem('avatar', lockedId);
        const price = avPrice(lockedId);
        if (lockNote) {
          lockNote.hidden = false;
          lockNote.innerHTML = `${icon('lock', 12)} <b>${esc(it ? it.name : lockedId)}</b> 잠김 · <b class="tabular">${fmt(price)}</b> CHIPS — 상점 <b>AVATAR</b> 탭에서 해금하세요. <button type="button" class="prof-av-goto" id="profAvLockGo">상점에서 보기 ${icon('arrowRight', 11)}</button>`;
        }
        return;
      }
      audio.click();
      const kind = avBtn.getAttribute('data-av');
      if (lockNote) lockNote.hidden = true;
      if (kind === 'none') draftAvatar = null;
      else if (kind === 'skull') draftAvatar = { type: 'skull', id: avBtn.getAttribute('data-av-id') };
      else if (kind === '3d') draftAvatar = { type: '3d', id: avBtn.getAttribute('data-av-id') };
      else if (kind === 'upload') { if (fileInp) fileInp.click(); return; }
      back.querySelectorAll('.prof-av-opt').forEach((b) => b.classList.toggle('active', b === avBtn));
      refreshPreview();
      return;
    }
    const tBtn = e.target.closest('[data-title]');
    if (tBtn) {
      audio.click();
      draftTitle = tBtn.getAttribute('data-title');
      titleGrid.querySelectorAll('.prof-title-opt').forEach((b) => b.classList.toggle('active', b === tBtn));
      refreshPreview();
    }
  });
  if (fileInp) {
    fileInp.addEventListener('change', async () => {
      const f = fileInp.files && fileInp.files[0];
      fileInp.value = '';
      if (!f) return;
      try {
        const data = await compressAvatarFile(f);
        draftImg = data;
        draftAvatar = { type: 'upload' };
        grid.querySelectorAll('.prof-av-opt').forEach((b) => b.classList.toggle('active', b.id === 'profUploadBtn'));
        refreshPreview();
        const upBtn = back.querySelector('#profUploadBtn');
        if (upBtn) upBtn.querySelector('.av-initial').innerHTML = `<img class="av-img" src="${esc(data)}" alt="" draggable="false">`;
        audio.cardFlip();
      } catch (err) {
        if (errEl) { errEl.textContent = err && err.message ? err.message : '사진을 처리하지 못했어요.'; errEl.hidden = false; }
        audio.error();
      }
    });
  }
  const nickEl = back.querySelector('#profNick');
  if (nickEl) nickEl.addEventListener('input', () => { if (errEl) errEl.hidden = true; refreshPreview(); });
  const statEl = back.querySelector('#profStatus');
  if (statEl) statEl.addEventListener('input', refreshPreview);
  return modal;
}
