// 判定ポスター：結果を1枚の雑誌のポスターのような画像にして、保存・共有する
import { KINDS, PARTS, LINES, fitName, LENGTHS, fmt, fmtDiff } from '../parts.js';
import { esc, icon, loadImage, tintedFabric, fabricOf, defaultColor, no, ymd, toast } from './components.js';
import { openSheet } from './sheet.js';
import { EMBEDDED } from '../nav.js';

const W = 1080;
const H = 1350;
const M = 64;
const INK = '#141414';
const PAPER = '#F1EEE8';
const RED = '#E3261C';
const JP = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP",sans-serif';
const MIN = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","Noto Serif CJK JP",serif';

function wrap(ctx, text, maxW) {
  const lines = [];
  let line = '';
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxW && line) {
      if (/^[、。）」』！？]$/.test(ch)) { line += ch; continue; }
      lines.push(line);
      line = ch;
    } else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}

function hash(s) {
  let h = 2166136261;
  for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function crop(ctx, x, y) {
  ctx.beginPath();
  ctx.moveTo(x - 14, y); ctx.lineTo(x + 14, y);
  ctx.moveTo(x, y - 14); ctx.lineTo(x, y + 14);
  ctx.stroke();
}

export async function renderPoster(check, res) {
  try {
    await Promise.all([
      document.fonts.load('400 200px Anton'), document.fonts.load('300 80px Fraunces'),
      document.fonts.load('500 24px "Plex Mono", "IBM Plex Mono"'), document.fonts.load('400 24px "Plex Mono", "IBM Plex Mono"'),
    ]);
  } catch { /* 読み込めなくても代わりのフォントで描く */ }
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const kind = KINDS[check.kind];
  const ref = res.usedRefs?.find((r) => r.photo) || res.usedRefs?.[0];
  const color = ref?.color || defaultColor;

  // 紙と粒子
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  try {
    const grain = await loadImage('assets/img/grain.png');
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = ctx.createPattern(grain, 'repeat');
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  } catch { /* 粒子がなくても描ける */ }

  // 上の帯：ロゴと番号
  ctx.fillStyle = INK;
  ctx.fillRect(M, M, W - M * 2, 3);
  ctx.textBaseline = 'alphabetic';
  ctx.font = '300 92px Fraunces, Georgia, serif';
  ctx.fillText('PITARI', M - 4, M + 104);
  ctx.font = '500 22px "Plex Mono", "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${no(check.no)}  ${ymd(check.createdAt)}`, W - M, M + 46);
  ctx.fillText(`${kind.en} — SIZE CHECK`, W - M, M + 80);
  ctx.textAlign = 'left';

  // 大きなサイズ記号（布の写真で塗る）
  const label = res.best.label;
  const off = document.createElement('canvas');
  off.width = W;
  off.height = 760;
  const o = off.getContext('2d');
  try {
    const src = ref?.photo || (await tintedFabric(fabricOf(ref?.kind || check.kind), color, 600));
    const img = await loadImage(src);
    const s = Math.max(W / img.width, 760 / img.height);
    o.drawImage(img, (W - img.width * s) / 2, (760 - img.height * s) / 2, img.width * s, img.height * s);
  } catch {
    o.fillStyle = color;
    o.fillRect(0, 0, W, 760);
  }
  o.globalCompositeOperation = 'destination-in';
  let fs = 760;
  o.font = `400 ${fs}px Anton, Impact, sans-serif`;
  while (o.measureText(label).width > W - M * 2 && fs > 160) {
    fs -= 20;
    o.font = `400 ${fs}px Anton, Impact, sans-serif`;
  }
  o.fillStyle = '#000';
  o.textBaseline = 'alphabetic';
  o.fillText(label, M - fs * 0.02, 700);
  // 白い布でも文字の形が見えるように、薄い影を先に置く
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.drawImage(off, 6, 196);
  ctx.restore();
  ctx.drawImage(off, 0, 190);
  if ((parseInt(color.slice(1), 16) & 0xffffff) > 0xd0d0d0) {
    ctx.save();
    ctx.font = o.font;
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.strokeText(label, M - fs * 0.02, 890);
    ctx.restore();
  }

  // 赤いシール：点数
  ctx.save();
  ctx.translate(W - M - 150, 800);
  ctx.rotate(-0.14);
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(0, 0, 138, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = '400 128px Anton, Impact, sans-serif';
  ctx.fillText(String(res.best.score), 0, 40);
  ctx.font = '500 24px "Plex Mono", "IBM Plex Mono", monospace';
  ctx.fillText('/ 100', 0, 84);
  ctx.restore();

  // 判定のことばと、ひとこと
  let y = 960;
  ctx.fillStyle = INK;
  ctx.fillRect(M, y, W - M * 2, 2);
  y += 58;
  ctx.font = `700 44px ${JP}`;
  ctx.fillText(res.verdict.name, M, y);
  ctx.font = `600 32px ${MIN}`;
  const lines = wrap(ctx, `${res.comment.headline}${res.comment.body}`, W - M * 2 - 300);
  let ly = y + 54;
  for (const l of lines.slice(0, 3)) { ctx.fillText(l, M, ly); ly += 46; }

  // 右：部位ごとの差
  ctx.font = '400 24px "Plex Mono", "IBM Plex Mono", monospace';
  const tx = W - M - 270;
  let ty = y - 4;
  for (const d of res.best.diffs.slice(0, 5)) {
    ctx.fillStyle = '#4A4744';
    ctx.fillText(PARTS[d.key].en, tx, ty);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(fmt(d.value), tx + 190, ty);
    ctx.fillText(fmtDiff(d.d), W - M, ty);
    ctx.textAlign = 'left';
    ty += 38;
  }

  // 下の帯：設定・バーコード・トンボ
  const st = res.settings;
  ctx.fillStyle = INK;
  ctx.fillRect(M, H - M - 120, W - M * 2, 1);
  ctx.font = '500 22px "Plex Mono", "IBM Plex Mono", monospace';
  const lenName = LENGTHS.find((l) => l.key === (st.length || 0))?.name;
  ctx.font = `500 24px ${JP}`;
  ctx.fillText(`ライン ${st.line ? LINES[st.line].name : '指定なし'} ／ サイズ感 ${fitName(res.fitEffective)} ／ 丈 ${lenName}`, M, H - M - 76);
  ctx.font = '400 18px "Plex Mono", "IBM Plex Mono", monospace';
  ctx.fillStyle = '#4A4744';
  ctx.fillText(check.title ? check.title.slice(0, 40) : kind.name, M, H - M - 40);
  const h = hash(check.id);
  let bx = W - M - 300;
  for (let i = 0; i < 46; i++) {
    const w = ((h >> (i % 24)) & 3) + 1;
    if ((h >> ((i * 7) % 31)) & 1) { ctx.fillStyle = INK; ctx.fillRect(bx, H - M - 92, w * 1.6, 56); }
    bx += w * 1.6 + 2.4;
  }
  ctx.font = '400 14px "Plex Mono", "IBM Plex Mono", monospace';
  ctx.fillStyle = INK;
  ctx.textAlign = 'right';
  ctx.fillText('MEASURED BY YOUR OWN CLOTHES', W - M, H - M - 14);
  ctx.textAlign = 'left';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  [[28, 28], [W - 28, 28], [28, H - 28], [W - 28, H - 28]].forEach(([x, yy]) => crop(ctx, x, yy));
  return c;
}

export async function openPoster(check, res) {
  if (!res?.ok) { toast('判定できていないため、ポスターを作れません'); return; }
  openSheet({
    title: 'ポスターにして保存・共有',
    body: `<div class="poster-img" id="poster-box" style="display:grid;place-items:center"><span class="meta">Printing…</span></div>
      <p class="small dim" style="margin:10px 0 16px">${EMBEDDED ? 'この表示では保存ボタンが使えないため、画像を長押しして保存してください。' : '1080 × 1350 の画像です。SNS にそのまま投稿できます。'}</p>
      <div class="btn-col" id="poster-actions"></div>`,
    onMount: async (el) => {
      try {
        const canvas = await renderPoster(check, res);
        const url = canvas.toDataURL('image/png');
        el.querySelector('#poster-box').outerHTML = `<img class="poster-img" src="${url}" alt="判定ポスター：おすすめは${esc(res.best.label)}、${res.best.score}点">`;
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
        const name = `pitari-${String(check.no).padStart(3, '0')}-${res.best.label}.png`;
        const file = blob ? new File([blob], name, { type: 'image/png' }) : null;
        const actions = el.querySelector('#poster-actions');
        const canShare = !EMBEDDED && file && navigator.canShare?.({ files: [file] });
        if (canShare) actions.insertAdjacentHTML('beforeend', `<button class="btn btn-ink" data-share>${icon('share')}共有する<span class="arr">→</span></button>`);
        if (!EMBEDDED) actions.insertAdjacentHTML('beforeend', `<a class="btn btn-outline" download="${esc(name)}" href="${url}">${icon('download')}画像を保存<span class="arr">→</span></a>`);
        actions.querySelector('[data-share]')?.addEventListener('click', async () => {
          try { await navigator.share({ files: [file], title: 'PITARI' }); } catch { /* 閉じられたとき */ }
        });
      } catch {
        el.querySelector('#poster-box').innerHTML = '<span class="small">ポスターを作れませんでした。</span>';
      }
    },
  });
}
