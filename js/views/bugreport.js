// BLUFF CLUB v2.2 — public 버그 제보 box (#28079): dark glass modal on the main lobby.
// Category + description + auto device info + optional screenshot (downscaled) → Firebase /bluffClub/bugReports.

import { icon } from '../core/icons.js?v=3.2.3';
import { esc } from '../core/util.js?v=3.2.3';
import { openModal, toast } from '../core/ui.js?v=3.2.3';
import { submitBugReport, socialMe } from '../core/social.js?v=3.2.3';
import { APP_LABEL } from '../core/update.js?v=3.2.3';

const CATS = [
  { id: 'bug', kr: '버그 · 오류', en: 'BUG' },
  { id: 'balance', kr: '밸런스', en: 'BALANCE' },
  { id: 'suggest', kr: '건의 · 아이디어', en: 'IDEA' },
  { id: 'other', kr: '기타', en: 'ETC' },
];

export function deviceInfoText() {
  const ua = navigator.userAgent || '';
  const platform = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : 'Other';
  const scr = `${window.screen ? window.screen.width : 0}x${window.screen ? window.screen.height : 0}`;
  const vp = `${window.innerWidth}x${window.innerHeight}`;
  return `${platform} · 화면 ${scr} · 창 ${vp} · ${APP_LABEL} · ${location.hash || '#/lobby'} · ${ua.slice(0, 110)}`;
}

function downscaleImage(file, maxSide = 560, quality = 0.55) {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onerror = () => resolve('');
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve('');
        img.onload = () => {
          try {
            const k = Math.min(1, maxSide / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * k));
            const h = Math.max(1, Math.round(img.height * k));
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const x = c.getContext('2d');
            x.drawImage(img, 0, 0, w, h);
            let url = c.toDataURL('image/jpeg', quality);
            // hard cap ~170KB so the RTDB node stays light
            if (url.length > 230000) url = c.toDataURL('image/jpeg', 0.38);
            resolve(url);
          } catch (_) {
            resolve('');
          }
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    } catch (_) {
      resolve('');
    }
  });
}

export function openBugReportModal(ctx) {
  if (!ctx) return null;
  let cat = 'bug';
  let shot = '';
  let busy = false;

  const html = `
    <div class="br-modal" id="brModal">
      <div class="br-cats" role="tablist" aria-label="제보 유형">
        ${CATS.map((c) => `<button type="button" class="br-cat ${c.id === cat ? 'active' : ''}" data-br-cat="${c.id}"><b>${esc(c.kr)}</b><small class="en">${esc(c.en)}</small></button>`).join('')}
      </div>
      <label class="br-field">
        <span class="br-label en">DESCRIPTION <em>어떤 문제가 있었나요?</em></span>
        <textarea class="field-input br-text" id="brText" maxlength="600" rows="4" placeholder="예: 4인 멀티에서 두 번째 아이템을 쓰면 화면이 멈춰요. 재현 방법을 적어 주시면 큰 도움이 됩니다."></textarea>
        <small class="br-count"><b class="tabular" id="brCount">0</b>/600</small>
      </label>
      <label class="br-field">
        <span class="br-label en">SCREENSHOT <em>스크린샷 첨부 (선택)</em></span>
        <div class="br-shotbox">
          <input type="file" id="brShotInput" accept="image/*" class="br-file" aria-label="스크린샷 첨부">
          <button type="button" class="btn btn-ghost btn-sm" id="brShotPick">${icon('edit', 13)} 이미지 선택</button>
          <span class="br-shot-name" id="brShotName">첨부 없음</span>
          <button type="button" class="btn btn-crimson btn-sm" id="brShotClear" hidden>제거</button>
        </div>
        <div class="br-shot-prev" id="brShotPrev" hidden></div>
      </label>
      <div class="br-device" id="brDevice"></div>
    </div>`;

  const modal = openModal({
    title: `BUG REPORT <span class="modal-kr">버그 제보</span>`,
    sub: '불편을 겪은 내용을 남겨 주세요 — 운영자가 확인 후 수정합니다.',
    html,
    panelCls: 'modal-bugreport',
    dismissible: true,
    actions: [
      { label: '취소', cls: 'btn-ghost' },
      {
        label: '제보 보내기',
        cls: 'btn-gold',
        id: 'brSubmit',
        onClick() {
          submit();
          return false; // close manually only on success
        },
      },
    ],
  });
  if (!modal) return null;
  const back = modal.back;
  const q = (s) => back.querySelector(s);
  const devEl = q('#brDevice');
  const devText = deviceInfoText();
  if (devEl) {
    devEl.innerHTML = `${icon('shield', 12)} <span>자동 첨부 · <b>${esc(socialMe().name || 'PLAYER')}</b> · ${esc(devText.slice(0, 120))}</span>`;
  }
  const textEl = q('#brText');
  const cntEl = q('#brCount');
  if (textEl && cntEl) {
    textEl.addEventListener('input', () => {
      cntEl.textContent = String(textEl.value.length);
    });
  }
  back.addEventListener('click', async (e) => {
    const catBtn = e.target.closest('[data-br-cat]');
    if (catBtn) {
      cat = catBtn.getAttribute('data-br-cat');
      back.querySelectorAll('[data-br-cat]').forEach((b) => b.classList.toggle('active', b === catBtn));
      try { ctx.audio && ctx.audio.click(); } catch (_) {}
      return;
    }
    if (e.target.closest('#brShotPick')) {
      const inp = q('#brShotInput');
      if (inp) inp.click();
      return;
    }
    if (e.target.closest('#brShotClear')) {
      shot = '';
      const prev = q('#brShotPrev');
      if (prev) { prev.hidden = true; prev.innerHTML = ''; }
      const nm = q('#brShotName');
      if (nm) nm.textContent = '첨부 없음';
      const clr = q('#brShotClear');
      if (clr) clr.hidden = true;
      return;
    }
  });
  const fileEl = q('#brShotInput');
  if (fileEl) {
    fileEl.addEventListener('change', async () => {
      const f = fileEl.files && fileEl.files[0];
      if (!f) return;
      if (!/^image\//.test(f.type)) {
        toast('이미지 파일만 첨부할 수 있어요.', 'warn');
        return;
      }
      const nm = q('#brShotName');
      if (nm) nm.textContent = '변환 중…';
      shot = await downscaleImage(f);
      if (shot) {
        if (nm) nm.textContent = `${f.name.slice(0, 28)} (${Math.round(shot.length / 1024)}KB)`;
        const prev = q('#brShotPrev');
        if (prev) {
          prev.hidden = false;
          prev.innerHTML = `<img src="${shot}" alt="첨부한 스크린샷 미리보기">`;
        }
        const clr = q('#brShotClear');
        if (clr) clr.hidden = false;
      } else {
        if (nm) nm.textContent = '첨부 실패 — 다른 이미지를 시도해 주세요';
        shot = '';
      }
    });
  }

  async function submit() {
    if (busy) return;
    const text = textEl ? String(textEl.value || '').trim() : '';
    if (text.length < 4) {
      try { ctx.audio && ctx.audio.error(); } catch (_) {}
      toast('제보 내용을 4자 이상 적어 주세요.', 'warn');
      if (textEl) textEl.focus();
      return;
    }
    busy = true;
    const btn = q('#brSubmit');
    if (btn) { btn.disabled = true; btn.textContent = '보내는 중…'; }
    const res = await submitBugReport({ cat, text, device: devText, shot });
    busy = false;
    if (res.ok) {
      try { ctx.audio && ctx.audio.cashout(); } catch (_) {}
      toast('버그 제보를 보냈어요! 확인 후 고쳐 드릴게요 — 감사합니다!', 'gold', 2800);
      modal.close();
    } else {
      if (btn) { btn.disabled = false; btn.textContent = '제보 보내기'; }
      try { ctx.audio && ctx.audio.error(); } catch (_) {}
      toast(res.error || '제보를 보내지 못했어요. 잠시 후 다시 시도해 주세요.', 'warn', 2600);
    }
  }

  // expose for QA
  modal.back.querySelector('#brSubmit')?.setAttribute('data-br-submit', '1');
  return modal;
}
