import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { DATA_DIR } from '../db/database.js';
import { FAMILY } from './cardParts.js';
import './fonts.js';
import { fetchRemoteImage } from './remoteImage.js';

/** Giveaway cards: the tile layout of the owner's older bot (makenbot) in Solidus purple. */
const W = 1000;
const P = 16;
const R = 26;
const BG = '#0b0915';
const TILE = '#171327';
const ACCENT = '#b794ff';
const MUTED = 'rgba(255, 255, 255, 0.5)';
const DISPLAY = `Unbounded, ${FAMILY}`;

const logo = loadImage(fileURLToPath(new URL('../../assets/solidus-logo.png', import.meta.url)));

const DIR = path.join(DATA_DIR, 'giveaways');
const fileFor = (id) => path.join(DIR, `${id}.jpg`);

/** Keeps our own copy: Discord links expire after a day and the card is redrawn on every entry. */
export async function saveGiveawayImage(id, url) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(fileFor(id), await fetchRemoteImage(url));
  // From the file: given a buffer, the library mistakes a PNG with "<svg" in its metadata for an SVG.
  const image = await loadImage(fileFor(id)).catch((e) => {
    deleteGiveawayImage(id);
    throw e;
  });
  const scale = Math.min(1, W / image.width);
  const canvas = createCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = TILE;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  fs.writeFileSync(fileFor(id), canvas.toBuffer('image/jpeg', 90));
}

export function deleteGiveawayImage(id) {
  fs.rmSync(fileFor(id), { force: true });
}

const readImage = (id) => (fs.existsSync(fileFor(id)) ? loadImage(fileFor(id)).catch(() => null) : null);
const avatarImage = (url) => loadImage(url).catch(() => null);

function clipTile(ctx, x, y, w, h, draw) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, R);
  ctx.clip();
  ctx.fillStyle = TILE;
  ctx.fillRect(x, y, w, h);
  draw?.();
  ctx.restore();
}

function cover(ctx, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height);
  ctx.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
}

/** Letter-spaced small caps. */
function label(ctx, text, x, y, color = MUTED, size = 14) {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px ${DISPLAY}`;
  for (const ch of text) {
    ctx.fillText(ch, x, y);
    x += ctx.measureText(ch).width + size * 0.2;
  }
}

function glow(ctx, x, y, radius, alpha) {
  const g = ctx.createRadialGradient(x, y, 10, x, y, radius);
  g.addColorStop(0, `rgba(139, 92, 246, ${alpha})`);
  g.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

const segmenter = new Intl.Segmenter();

/** Trims whole characters, so emoji are never cut in half. */
function fit(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const parts = Array.from(segmenter.segment(text), (s) => s.segment);
  while (parts.length > 1 && ctx.measureText(`${parts.join('')}…`).width > maxWidth) parts.pop();
  return `${parts.join('')}…`;
}

/** Word-wraps into at most maxLines; the last one is trimmed with "…". */
function wrap(ctx, text, maxWidth, maxLines) {
  const lines = [];
  let line = '';
  for (const word of String(text).trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(next).width <= maxWidth) {
      line = next;
      continue;
    }
    lines.push(line);
    line = word;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines) lines.push(line);
  else lines[maxLines - 1] = fit(ctx, `${lines[maxLines - 1]} ${line}`, maxWidth);
  return lines.map((l) => fit(ctx, l, maxWidth));
}

function drawLogo(ctx, image, right, y, width) {
  ctx.drawImage(image, right - width, y, width, (width * image.height) / image.width);
}

/**
 * The giveaway itself: picture, prize, winners (once ended), counts and end time, description.
 * Height follows the content.
 * @param {import('./giveawayStore.js').GiveawayRecord} giveaway
 * @param {{ name: string, avatarUrl: string, rerolled: boolean }[]} winners
 */
export async function renderGiveawayCard(giveaway, winners = []) {
  const { ended } = giveaway;
  const [mark, image, ...avatars] = await Promise.all([
    logo,
    readImage(giveaway.id),
    ...winners.map((w) => avatarImage(w.avatarUrl)),
  ]);
  const cw = W - 2 * P;
  const ix = 30;
  const iw = cw - 2 * ix;

  const measure = createCanvas(1, 1).getContext('2d');
  measure.font = `800 46px ${DISPLAY}`;
  const prize = wrap(measure, giveaway.reward || giveaway.title, iw - (image ? 0 : 200), 3);
  measure.font = `500 24px ${FAMILY}`;
  const about = giveaway.description ? wrap(measure, giveaway.description, iw, 6) : [];

  const imgH = image ? Math.round(Math.min(420, Math.max(220, (cw * image.height) / image.width))) : 0;
  const prizeH = 98 + prize.length * 56;
  const winH = ended ? 76 + Math.max(1, Math.ceil(winners.length / 2)) * 64 : 0;
  const rowH = 130;
  const aboutH = about.length ? 80 + about.length * 34 : 0;
  const H = P + [imgH, prizeH, winH, rowH, aboutH].reduce((sum, h) => sum + (h && h + P), 0);

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  let y = P;

  if (image) {
    clipTile(ctx, P, y, cw, imgH, () => {
      cover(ctx, image, P, y, cw, imgH);
      if (ended) {
        ctx.fillStyle = 'rgba(11, 9, 21, 0.45)';
        ctx.fillRect(P, y, cw, imgH);
      }
      drawLogo(ctx, mark, P + cw - 20, y + 18, 170);
    });
    y += imgH + P;
  }

  clipTile(ctx, P, y, cw, prizeH, () => !ended && glow(ctx, P + cw, y, 420, 0.45));
  if (!image) drawLogo(ctx, mark, P + cw - 28, y + 28, 170);
  label(ctx, 'PRIZAS', P + ix, y + 46, ended ? MUTED : ACCENT);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 46px ${DISPLAY}`;
  prize.forEach((line, i) => ctx.fillText(line, P + ix, y + 120 + i * 56));
  y += prizeH + P;

  if (ended) {
    clipTile(ctx, P, y, cw, winH, () => winners.length && glow(ctx, P + cw, y, 420, 0.45));
    label(ctx, winners.filter((w) => !w.rerolled).length === 1 ? 'LAIMĖTOJAS' : 'LAIMĖTOJAI', P + ix, y + 46, ACCENT);
    if (!winners.length) {
      ctx.font = `600 26px ${FAMILY}`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.fillText('Dalyvių nebuvo', P + ix, y + 106);
    }
    const colW = (iw - 20) / 2;
    const AV = 44;
    winners.forEach((winner, i) => {
      const x = P + ix + (i % 2) * (colW + 20);
      const ry = y + 70 + Math.floor(i / 2) * 64;
      ctx.save();
      ctx.globalAlpha = winner.rerolled ? 0.35 : 1;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + AV / 2, ry + AV / 2, AV / 2, 0, Math.PI * 2);
      ctx.clip();
      if (avatars[i]) cover(ctx, avatars[i], x, ry, AV, AV);
      else {
        ctx.fillStyle = '#2d2647';
        ctx.fillRect(x, ry, AV, AV);
      }
      ctx.restore();
      ctx.font = `700 26px ${FAMILY}`;
      ctx.fillStyle = '#ffffff';
      const name = fit(ctx, winner.name, colW - AV - 16);
      ctx.fillText(name, x + AV + 16, ry + 32);
      if (winner.rerolled) ctx.fillRect(x + AV + 16, ry + 22, ctx.measureText(name).width, 3);
      ctx.restore();
    });
    y += winH + P;
  }

  const when = new Date(giveaway.endsAt).toLocaleString('lt-LT', {
    timeZone: 'Europe/Vilnius',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const cells = [
    ['LAIMĖTOJŲ', String(giveaway.winnerCount)],
    ['DALYVIAI', giveaway.entries.length.toLocaleString('lt-LT')],
    [ended ? 'BAIGĖSI' : 'BAIGIASI', when],
  ];
  const sw = (cw - 2 * P) / 3;
  cells.forEach(([name, value], i) => {
    const x = P + i * (sw + P);
    clipTile(ctx, x, y, sw, rowH);
    label(ctx, name, x + ix, y + 42, MUTED, 12);
    let size = 44;
    ctx.font = `800 ${size}px ${DISPLAY}`;
    while (ctx.measureText(value).width > sw - 2 * ix) ctx.font = `800 ${(size -= 2)}px ${DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, x + ix, y + rowH - 30);
  });
  y += rowH + P;

  if (about.length) {
    clipTile(ctx, P, y, cw, aboutH);
    label(ctx, 'APRAŠYMAS', P + ix, y + 44, MUTED, 12);
    ctx.font = `500 24px ${FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    about.forEach((line, i) => ctx.fillText(line, P + ix, y + 86 + i * 34));
  }
  return canvas.toBuffer('image/png');
}

/** Replaced winner: the whole card greyed out with a stamp across it. */
function stampRerolled(card) {
  const out = createCanvas(card.width, card.height);
  const ctx = out.getContext('2d');
  ctx.filter = 'grayscale(1) brightness(0.45)';
  ctx.drawImage(card, 0, 0);
  ctx.filter = 'none';
  ctx.translate(card.width / 2, card.height / 2);
  ctx.rotate(-0.12);
  ctx.font = `800 96px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText('REROLLED').width;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 36, -78, w + 72, 156, 22);
  ctx.stroke();
  ctx.fillStyle = ACCENT;
  ctx.fillText('REROLLED', 0, 6);
  return out;
}

/**
 * One winner's card.
 * @param {import('./giveawayStore.js').GiveawayRecord} giveaway
 * @param {{ name: string, avatarUrl: string }} winner
 * @param {'won' | 'new' | 'out'} kind 'new' replaced someone, 'out' was replaced
 */
export async function renderWinnerCard(giveaway, winner, kind) {
  const H = 400;
  const [mark, image, avatar] = await Promise.all([logo, readImage(giveaway.id), avatarImage(winner.avatarUrl)]);
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  const h = H - 2 * P;
  const aw = 320;
  clipTile(ctx, P, P, aw, h, () => {
    if (avatar) cover(ctx, avatar, P, P, aw, h);
    const fade = ctx.createLinearGradient(0, 180, 0, H);
    fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0.85)');
    ctx.fillStyle = fade;
    ctx.fillRect(P, P, aw, h);
    label(ctx, 'LAIMĖTOJAS', P + 22, H - 78, ACCENT, 11);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 30px ${FAMILY}`;
    ctx.fillText(fit(ctx, winner.name, aw - 44), P + 22, H - 44);
  });

  const x = 2 * P + aw;
  const w = W - x - P;
  clipTile(ctx, x, P, w, h, () => {
    if (image) {
      cover(ctx, image, x, P, w, h);
      // Dark on the left, so the text stays readable on any picture.
      const shade = ctx.createLinearGradient(x, 0, x + w, 0);
      shade.addColorStop(0, 'rgba(11, 9, 21, 0.95)');
      shade.addColorStop(0.6, 'rgba(11, 9, 21, 0.85)');
      shade.addColorStop(1, 'rgba(11, 9, 21, 0.45)');
      ctx.fillStyle = shade;
      ctx.fillRect(x, P, w, h);
    }
    glow(ctx, x + w * 0.15, P + h, 440, 0.45);
    label(ctx, kind === 'new' ? 'NAUJAS LAIMĖTOJAS' : 'GIVEAWAY LAIMĖTA', x + 30, P + 46, ACCENT);
    drawLogo(ctx, mark, x + w - 26, P + 26, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 68px ${DISPLAY}`;
    ctx.fillText('Tu laimėjai!', x + 28, P + h - 92);
    ctx.font = `600 28px ${FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillText(fit(ctx, giveaway.title, w - 60), x + 30, P + h - 40);
  });
  return (kind === 'out' ? stampRerolled(canvas) : canvas).toBuffer('image/png');
}
