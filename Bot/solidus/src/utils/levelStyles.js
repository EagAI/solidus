import { createCanvas } from '@napi-rs/canvas';
import { fillRoundRect, roundedRectPath, truncateText } from './canvasTheme.js';
import {
  FAMILY,
  drawAvatar,
  drawBarcode,
  drawSolidusAvatar,
  drawSolidusBackground,
  drawTicket,
  fitText,
  TICKET_INK,
  TICKET_PAPER,
} from './cardParts.js';
import { resolveMemberDisplayName } from './memberName.js';

/**
 * @typedef {object} LevelData
 * @property {number} level
 * @property {boolean} [levelUp] Level-up announcement: no progress, "Naujas lygis!" instead.
 * @property {number} [xp]
 * @property {number} [current] XP inside this level
 * @property {number} [needed] XP this level takes
 * @property {number} [nextLevel]
 * @property {import('@napi-rs/canvas').Image | null} [photo] The server's or member's own background
 */

const num = (n) => Number(n).toLocaleString('lt-LT');

function drawBar(ctx, x, y, w, h, data, track, fill) {
  const part = data.needed > 0 ? Math.min(1, data.current / data.needed) : 0;
  ctx.fillStyle = track;
  fillRoundRect(ctx, x, y, w, h, h / 2);
  if (part <= 0) return;
  ctx.fillStyle = fill;
  fillRoundRect(ctx, x, y, Math.max(h, w * part), h, h / 2);
}

/** Text on both ends of one line; the right one is dropped when they would touch. */
function drawEnds(ctx, left, right, x, y, w) {
  ctx.fillText(left, x, y);
  if (ctx.measureText(left).width + ctx.measureText(right).width + 24 > w) return;
  ctx.textAlign = 'right';
  ctx.fillText(right, x + w, y);
  ctx.textAlign = 'left';
}

/** The default, same look as the Solidus welcome image. */
async function buildSolidus(member, data) {
  const W = 900;
  const H = 300;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  drawSolidusBackground(ctx, W, H, data.photo);
  await drawSolidusAvatar(ctx, member, 150, H / 2);

  const x = 282;
  const right = W - 44;
  const grad = ctx.createLinearGradient(x, 0, right, 0);
  grad.addColorStop(0, '#d946ef');
  grad.addColorStop(1, '#38bdf8');

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  const level = fitText(ctx, String(data.level), 190, 104, 40);
  const levelW = Math.max(ctx.measureText(level.text).width, 70);
  ctx.fillText(level.text, right, 156);
  ctx.fillStyle = '#c9b8ff';
  ctx.font = `600 24px ${FAMILY}`;
  ctx.fillText('Lygis', right, 66);
  ctx.textAlign = 'left';

  const maxW = right - x - levelW - 32;
  ctx.fillText(truncateText(data.levelUp ? 'Naujas lygis!' : member.guild.name, maxW, ctx, `600 24px ${FAMILY}`), x, 92);
  ctx.fillStyle = '#ffffff';
  const name = fitText(ctx, resolveMemberDisplayName(member), maxW, 56, 30);
  ctx.fillText(name.text, x, 128 + name.size * 0.36);

  if (data.levelUp) {
    ctx.fillStyle = grad;
    fillRoundRect(ctx, x, 200, right - x, 6, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillText(truncateText(member.guild.name, right - x, ctx, `500 22px ${FAMILY}`), x, 244);
    return canvas.toBuffer('image/png');
  }
  drawBar(ctx, x, 192, right - x, 18, data, 'rgba(255, 255, 255, 0.14)', grad);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = `500 22px ${FAMILY}`;
  drawEnds(ctx, `${num(data.current)} / ${num(data.needed)} XP`, `Iš viso ${num(data.xp)} XP`, x, 246, right - x);
  return canvas.toBuffer('image/png');
}

async function buildTicket(member, data) {
  const W = 900;
  const H = 320;
  const CUT = 640;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  drawTicket(ctx, W, H, CUT);

  const left = 44;
  const maxW = CUT - left - 48;
  ctx.fillStyle = TICKET_INK;
  ctx.fillText(truncateText(member.guild.name, maxW, ctx, `800 24px ${FAMILY}`), left, 66);
  ctx.fillRect(left, 86, maxW, 3);
  ctx.font = `500 20px ${FAMILY}`;
  ctx.fillText(data.levelUp ? 'Naujas lygis!' : 'Lygio kortelė', left, 124);
  const name = fitText(ctx, resolveMemberDisplayName(member), maxW, 68, 34);
  ctx.fillText(name.text, left, 168 + name.size * 0.36);
  if (data.levelUp) {
    ctx.fillRect(left, 240, maxW, 3);
    ctx.font = `700 22px ${FAMILY}`;
    ctx.fillText(`Pasiektas ${data.level} lygis`, left, 280);
  } else {
    drawBar(ctx, left, 226, maxW, 18, data, 'rgba(23, 19, 10, 0.18)', TICKET_INK);
    ctx.fillStyle = TICKET_INK;
    ctx.font = `700 22px ${FAMILY}`;
    drawEnds(ctx, `${num(data.current)} / ${num(data.needed)} XP`, `Iš viso ${num(data.xp)} XP`, left, 280, maxW);
  }

  const sx = CUT + 50;
  const sw = W - sx - 44;
  ctx.save();
  roundedRectPath(ctx, sx + (sw - 120) / 2, 36, 120, 120, 14);
  ctx.clip();
  await drawAvatar(ctx, member, sx + (sw - 120) / 2, 36, 120, TICKET_INK, TICKET_PAPER);
  ctx.restore();
  ctx.fillStyle = TICKET_INK;
  ctx.textAlign = 'center';
  const level = fitText(ctx, `${data.level} lygis`, sw, 34, 16, 800);
  ctx.fillText(level.text, sx + sw / 2, 200);
  ctx.textAlign = 'left';
  drawBarcode(ctx, member.id, sx, 222, sw, 62);
  return canvas.toBuffer('image/png');
}

/** Type only, no avatar: the level number as large as it fits. */
async function buildPoster(member, data) {
  const W = 900;
  const H = 400;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  roundedRectPath(ctx, 0, 0, W, H, 28);
  ctx.clip();
  ctx.fillStyle = '#3a17c9';
  ctx.fillRect(0, 0, W, H);

  const pad = 48;
  const inner = W - pad * 2;
  ctx.fillStyle = '#d4ff3f';
  const level = fitText(ctx, String(data.level), 420, 250, 90);
  const levelW = ctx.measureText(level.text).width;
  ctx.fillText(level.text, pad - 8, 196 + level.size * 0.36);

  const x = pad + levelW + 28;
  const maxW = W - pad - x;
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 28px ${FAMILY}`;
  ctx.fillText(data.levelUp ? 'Naujas lygis!' : 'lygis', x, 150);
  const name = fitText(ctx, resolveMemberDisplayName(member), maxW, 72, 30);
  ctx.fillText(name.text, x, 206 + name.size * 0.36);

  ctx.font = `800 24px ${FAMILY}`;
  if (data.levelUp) {
    ctx.fillText(truncateText(member.guild.name, inner, ctx, `800 28px ${FAMILY}`), pad, H - 40);
    return canvas.toBuffer('image/png');
  }
  drawEnds(ctx, `${num(data.current)} / ${num(data.needed)} XP`, `Iš viso ${num(data.xp)} XP`, pad, H - 72, inner);
  drawBar(ctx, pad, H - 52, inner, 16, data, 'rgba(255, 255, 255, 0.2)', '#d4ff3f');
  return canvas.toBuffer('image/png');
}

const STYLES = { solidus: buildSolidus, ticket: buildTicket, poster: buildPoster };

/**
 * Every level card style except "orange", which has its own drawing in lygisImage.js and levelUpImage.js.
 * @param {string} style
 * @param {import('discord.js').GuildMember} member
 * @param {LevelData} data
 * @returns {Promise<Buffer>}
 */
export function renderLevelCard(style, member, data) {
  return (STYLES[style] ?? buildSolidus)(member, data);
}
