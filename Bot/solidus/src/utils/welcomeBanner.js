import { createCanvas, loadImage } from '@napi-rs/canvas';

const WIDTH = 700;
const HEIGHT = 150;
const AVATAR_SIZE = 88;
const PADDING = 28;
const CORNER_RADIUS = 12;
const BORDER_WIDTH = 3;

/**
 * @param {import('@napi-rs/canvas').SKRSContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 */
function roundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * '#rrggbb' mixed towards another colour (amount 0–1), as 'r, g, b' for rgb()/rgba().
 * @param {string} hex
 * @param {string} [target]
 * @param {number} [amount]
 */
function mix(hex, target = hex, amount = 0) {
  const channel = (color, i) => parseInt(color.slice(i, i + 2), 16);
  return [1, 3, 5]
    .map((i) => Math.round(channel(hex, i) * (1 - amount) + channel(target, i) * amount))
    .join(', ');
}

/**
 * @param {import('@napi-rs/canvas').SKRSContext2D} ctx
 * @param {string} color
 */
function drawBackground(ctx, color) {
  const inset = BORDER_WIDTH / 2;
  const w = WIDTH - BORDER_WIDTH;
  const h = HEIGHT - BORDER_WIDTH;

  roundedRectPath(ctx, inset, inset, w, h, CORNER_RADIUS);
  ctx.save();
  ctx.clip();

  const baseGradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  baseGradient.addColorStop(0, `rgb(${mix(color, '#0d0c12', 0.93)})`);
  baseGradient.addColorStop(0.45, `rgb(${mix(color, '#0d0c12', 0.89)})`);
  baseGradient.addColorStop(1, `rgb(${mix(color, '#0d0c12', 0.83)})`);
  ctx.fillStyle = baseGradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glowRight = ctx.createRadialGradient(WIDTH - 40, HEIGHT / 2, 8, WIDTH - 40, HEIGHT / 2, 220);
  glowRight.addColorStop(0, `rgba(${mix(color)}, 0.42)`);
  glowRight.addColorStop(0.55, `rgba(${mix(color)}, 0.12)`);
  glowRight.addColorStop(1, `rgba(${mix(color)}, 0)`);
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glowLeft = ctx.createRadialGradient(60, HEIGHT / 2, 4, 60, HEIGHT / 2, 140);
  glowLeft.addColorStop(0, `rgba(${mix(color, '#ffffff', 0.25)}, 0.22)`);
  glowLeft.addColorStop(1, `rgba(${mix(color, '#ffffff', 0.25)}, 0)`);
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  for (let i = -HEIGHT; i < WIDTH + HEIGHT; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + HEIGHT, HEIGHT);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * @param {import('@napi-rs/canvas').SKRSContext2D} ctx
 * @param {string} color
 */
function drawBorder(ctx, color) {
  const inset = BORDER_WIDTH / 2;
  const w = WIDTH - BORDER_WIDTH;
  const h = HEIGHT - BORDER_WIDTH;

  roundedRectPath(ctx, inset + 2, inset + 2, w - 4, h - 4, CORNER_RADIUS - 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const borderGradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  borderGradient.addColorStop(0, `rgb(${mix(color, '#ffffff', 0.4)})`);
  borderGradient.addColorStop(0.5, color);
  borderGradient.addColorStop(1, `rgb(${mix(color, '#000000', 0.25)})`);

  roundedRectPath(ctx, inset, inset, w, h, CORNER_RADIUS);
  ctx.strokeStyle = borderGradient;
  ctx.lineWidth = BORDER_WIDTH;
  ctx.stroke();
}

/**
 * @param {string} text
 * @param {number} maxWidth
 * @param {import('@napi-rs/canvas').SKRSContext2D} ctx
 * @param {string} font
 */
function truncateText(text, maxWidth, ctx, font) {
  ctx.font = font;
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

/**
 * @param {import('discord.js').GuildMember} member
 * @param {string} color Accent, '#rrggbb'
 * @returns {Promise<Buffer>}
 */
export async function buildWelcomeBanner(member, color) {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');

  drawBackground(ctx, color);

  const avatarUrl = member.user.displayAvatarURL({ extension: 'png', size: 256 });
  let avatar;
  try {
    avatar = await loadImage(avatarUrl);
  } catch {
    avatar = null;
  }

  const avatarX = PADDING;
  const avatarY = (HEIGHT - AVATAR_SIZE) / 2;

  if (avatar) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(
      avatarX + AVATAR_SIZE / 2,
      avatarY + AVATAR_SIZE / 2,
      AVATAR_SIZE / 2,
      0,
      Math.PI * 2,
    );
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(avatar, avatarX, avatarY, AVATAR_SIZE, AVATAR_SIZE);
    ctx.restore();

    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(
      avatarX + AVATAR_SIZE / 2,
      avatarY + AVATAR_SIZE / 2,
      AVATAR_SIZE / 2,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }

  const nameFont = 'bold 26px "Segoe UI", "Noto Color Emoji", Arial, sans-serif';
  const greetFont = '22px "Segoe UI", "Noto Color Emoji", Arial, sans-serif';
  const serverFont = 'bold 24px "Segoe UI", "Noto Color Emoji", Arial, sans-serif';

  const serverNameRaw = member.guild.name;
  const serverName = truncateText(serverNameRaw, WIDTH * 0.45, ctx, serverFont);

  ctx.font = greetFont;
  const greetWidth = ctx.measureText('Sveiki atvykę į').width;
  ctx.font = serverFont;
  const serverWidth = ctx.measureText(serverName).width;
  const rightBlockWidth = Math.max(greetWidth, serverWidth);

  const rightX = WIDTH - PADDING;
  const nameX = avatarX + AVATAR_SIZE + 16;
  const nameMaxWidth = rightX - nameX - rightBlockWidth - 24;
  const displayName = truncateText(
    member.displayName || member.user.username,
    Math.max(nameMaxWidth, 80),
    ctx,
    nameFont,
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = nameFont;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayName, nameX, HEIGHT / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#dbdee1';
  ctx.font = greetFont;
  ctx.textBaseline = 'top';
  ctx.fillText('Sveiki atvykę į', rightX, 46);

  ctx.fillStyle = '#ffffff';
  ctx.font = serverFont;
  ctx.fillText(serverName, rightX, 78);

  ctx.textAlign = 'left';

  drawBorder(ctx, color);

  return canvas.toBuffer('image/png');
}
