// ボトムシート（補足の選択や確認に使う）
import { esc, icon } from './components.js';

let current = null;

export function closeSheet() {
  if (!current) return;
  const { root, onClose, opener } = current;
  current = null;
  root.innerHTML = '';
  document.body.style.overflow = '';
  onClose?.();
  opener?.focus?.({ preventScroll: true });
}

export function openSheet({ title = '', body = '', onMount, onClose, label }) {
  closeSheet();
  const root = document.getElementById('sheet-root');
  const opener = document.activeElement;
  root.innerHTML = `
    <div class="sheet-backdrop" data-close="1">
      <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label || title)}" tabindex="-1">
        <div class="sheet-grip" aria-hidden="true"></div>
        ${title ? `<div class="sheet-head"><h2 class="sheet-title">${esc(title)}</h2><button class="icon-btn" data-close="1" aria-label="閉じる">${icon('close')}</button></div>` : ''}
        <div class="sheet-body">${body}</div>
      </div>
    </div>`;
  document.body.style.overflow = 'hidden';
  current = { root, onClose, opener };
  const sheet = root.querySelector('.sheet');
  root.querySelector('.sheet-backdrop').addEventListener('click', (e) => {
    if (e.target.classList.contains('sheet-backdrop') || e.target.closest('button[data-close]')) closeSheet();
  });
  // つまみを下に引くと閉じる
  let startY = null;
  const grip = root.querySelector('.sheet-grip');
  sheet.addEventListener('pointerdown', (e) => {
    if (e.target === grip || (sheet.scrollTop <= 0 && e.target.closest('.sheet-head'))) startY = e.clientY;
  });
  sheet.addEventListener('pointermove', (e) => {
    if (startY == null) return;
    const dy = Math.max(0, e.clientY - startY);
    sheet.style.transform = `translateY(${dy}px)`;
  });
  const end = (e) => {
    if (startY == null) return;
    const dy = e.clientY - startY;
    startY = null;
    sheet.style.transform = '';
    if (dy > 90) closeSheet();
  };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
  onMount?.(sheet.querySelector('.sheet-body'), closeSheet);
  const first = sheet.querySelector('input, textarea, button:not([data-close])');
  (first || sheet).focus({ preventScroll: true });
  return closeSheet;
}

// 「おまかせ」と服のチェックを連動させる（服を選ぶとおまかせが外れ、おまかせにすると服の選択が外れる）
export function linkAuto(el) {
  const auto = el.querySelector('[data-auto]');
  const boxes = [...el.querySelectorAll('input[type=checkbox][value]')];
  if (!auto) return;
  auto.addEventListener('change', () => {
    if (auto.checked) boxes.forEach((b) => { b.checked = false; });
  });
  boxes.forEach((b) => b.addEventListener('change', () => {
    if (b.checked) auto.checked = false;
    else if (!boxes.some((x) => x.checked)) auto.checked = true;
  }));
}

export function confirmSheet({ title, text, ok = 'OK', danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    openSheet({
      title,
      body: `<p style="margin:0 0 20px;font-size:14px;color:var(--ink-2)">${esc(text)}</p>
        <div class="btn-row"><button class="btn btn-outline" data-a="no" style="justify-content:center">やめる</button><button class="btn ${danger ? 'btn-red' : 'btn-ink'}" data-a="yes">${esc(ok)}<span class="arr">→</span></button></div>`,
      onMount: (el, close) => {
        el.addEventListener('click', (e) => {
          const a = e.target.closest('[data-a]')?.dataset.a;
          if (!a) return;
          answered = true;
          close();
          resolve(a === 'yes');
        });
      },
      onClose: () => { if (!answered) resolve(false); },
    });
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && current) closeSheet();
});
