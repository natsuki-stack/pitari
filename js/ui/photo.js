// 写真（スクショ）を選んで、サイズ表の文字を読む（機能一覧 2-9）
// サイズ表を貼る画面と、基準の服の「サイズ表から入れる」で使う。読み取りは端末の中だけで行う
import { openSheet, closeSheet } from './sheet.js';
import { toast } from './components.js';

// 写真を1枚選ぶ。やめたときは null
export function pickImage() {
  return new Promise((resolve) => {
    const input = document.getElementById('file-photo');
    if (!input) {
      resolve(null);
      return;
    }
    input.value = '';
    input.onchange = () => resolve(input.files?.[0] || null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

const STEP_TEXT = {
  start: '準備しています',
  load: '準備しています（初めてのときは、文字を読むためのデータを読み込みます）',
  read: '文字を読んでいます',
};

function progressHTML() {
  return `<div class="ocr-prog" role="status" aria-live="polite">
      <p class="ocr-step">${STEP_TEXT.start}</p>
      <div class="ocr-bar" aria-hidden="true"><i style="width:4%"></i></div>
      <p class="small dim ocr-note">写真は端末の中で読み取り、どこにも送りません。</p>
    </div>`;
}

function showProgress(el, { step, progress }) {
  if (!el) return;
  const p = step === 'read' ? 0.35 + 0.65 * progress : 0.05 + 0.3 * progress;
  const bar = el.querySelector('.ocr-bar i');
  if (bar) bar.style.width = `${Math.round(Math.max(0.04, Math.min(1, p)) * 100)}%`;
  const label = el.querySelector('.ocr-step');
  const text = step === 'read' ? `${STEP_TEXT.read} ${Math.round(progress * 100)}%` : STEP_TEXT.load;
  if (label && label.textContent !== text) label.textContent = text;
}

/**
 * 写真を選んで文字を読む。読めた文字（なければ null）を返す。
 * inline：進み具合をその要素の中に出す（シートの中から使うとき）。なければ、進み具合のシートを開く
 */
export async function readPhoto({ inline = null } = {}) {
  const file = await pickImage();
  if (!file) return null;
  const ctrl = new AbortController();
  let host = inline;
  if (inline) {
    inline.innerHTML = `${progressHTML()}<button class="btn-text" data-ocr-cancel>やめる</button>`;
    inline.querySelector('[data-ocr-cancel]').addEventListener('click', () => ctrl.abort());
  } else {
    openSheet({
      title: '写真を読み取っています',
      body: `${progressHTML()}<div class="btn-row" style="margin-top:18px"><button class="btn btn-outline" data-ocr-cancel style="justify-content:center">やめる</button></div>`,
      onMount: (el) => {
        host = el;
        el.querySelector('[data-ocr-cancel]').addEventListener('click', () => ctrl.abort());
      },
      onClose: () => ctrl.abort(),
    });
  }
  try {
    const { readImageText } = await import('../ocr.js');
    const out = await readImageText(file, { signal: ctrl.signal, onProgress: (m) => showProgress(host, m) });
    return out.text;
  } catch (err) {
    if (err?.name !== 'AbortError') {
      toast(navigator.onLine === false ? 'はじめて使うときはネットにつないでください' : '写真の文字を読めませんでした。別の写真で試すか、手入力してください');
    }
    return null;
  } finally {
    if (inline) inline.innerHTML = '';
    else if (!ctrl.signal.aborted) closeSheet();
  }
}
