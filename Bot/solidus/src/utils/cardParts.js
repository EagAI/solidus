import { loadImage } from '@napi-rs/canvas';
import { fillRoundRect, roundedRectPath, truncateText } from './canvasTheme.js';

/** Parts shared by the welcome images (entranceStyles.js) and the level cards (levelStyles.js). */
export const FAMILY = '"Segoe UI", "Noto Color Emoji", Arial, sans-serif';

/** Largest size between min and max at which text fits; truncates at min. Leaves ctx.font set. */
export function fitText(ctx, text, maxWidth, max, min, weight = 900) {
  for (let size = max; size > min; size -= 2) {
    ctx.font = `${weight} ${size}px ${FAMILY}`;
    if (ctx.measureText(text).width <= maxWidth) return { text, size };
  }
  return { text: truncateText(text, maxWidth, ctx, `${weight} ${min}px ${FAMILY}`), size: min };
}

/** Fills the current clip area with the avatar, or the first letter when it can't be loaded. */
export async function drawAvatar(ctx, member, x, y, size, bg, fg) {
  const url = member.user.displayAvatarURL({ extension: 'png', size: 256 });
  const image = await loadImage(url).catch(() => null);
  if (image) {
    ctx.drawImage(image, x, y, size, size);
    return;
  }
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = fg;
  ctx.font = `900 ${size / 2}px ${FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText([...member.displayName][0]?.toUpperCase() ?? '?', x + size / 2, y + size / 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** Dark card with Solidus purple/blue light, or a server's own photo. Clips ctx to the card. */
export function drawSolidusBackground(ctx, W, H, photo = null) {
  roundedRectPath(ctx, 0, 0, W, H, 28);
  ctx.clip();
  ctx.fillStyle = '#07050f';
  ctx.fillRect(0, 0, W, H);

  if (photo) {
    const scale = Math.max(W / photo.width, H / photo.height);
    const w = photo.width * scale;
    const h = photo.height * scale;
    ctx.drawImage(photo, (W - w) / 2, (H - h) / 2, w, h);
    // Keeps white text readable on any photo.
    ctx.fillStyle = 'rgba(7, 5, 15, 0.62)';
    ctx.fillRect(0, 0, W, H);
    return;
  }

  for (const [x, y, r, color] of [
    [150, 150, 330, '123, 77, 255'],
    [820, 20, 380, '38, 128, 255'],
    [600, 340, 260, '217, 70, 239'],
  ]) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(${color}, 0.5)`);
    glow.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  const line = ctx.createLinearGradient(0, 0, W, 0);
  line.addColorStop(0, 'rgba(169, 139, 255, 0)');
  line.addColorStop(0.6, 'rgba(169, 139, 255, 0.35)');
  line.addColorStop(1, 'rgba(90, 200, 255, 0.6)');
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(180, 300 + i * 6);
    ctx.bezierCurveTo(420, 330 - i * 4, 620, 200 + i * 9, W, 40 + i * 20);
    ctx.stroke();
  }
}

/** Avatar in the glowing Solidus ring. */
export async function drawSolidusAvatar(ctx, member, cx, cy) {
  const ring = ctx.createLinearGradient(cx - 90, cy - 90, cx + 90, cy + 90);
  ring.addColorStop(0, '#d946ef');
  ring.addColorStop(1, '#38bdf8');
  ctx.save();
  ctx.shadowColor = '#8b5cf6';
  ctx.shadowBlur = 40;
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(cx, cy, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 85, 0, Math.PI * 2);
  ctx.clip();
  await drawAvatar(ctx, member, cx - 85, cy - 85, 170, '#1a1036', '#c9b8ff');
  ctx.restore();
}

export const TICKET_INK = '#17130a';
export const TICKET_PAPER = '#ffc933';

/** Yellow ticket shape, torn at x = CUT. */
export function drawTicket(ctx, W, H, CUT) {
  ctx.fillStyle = TICKET_PAPER;
  fillRoundRect(ctx, 0, 0, W, H, 22);

  // Round notches are really cut out, so any Discord theme shows through.
  ctx.globalCompositeOperation = 'destination-out';
  for (const y of [0, H]) {
    ctx.beginPath();
    ctx.arc(CUT, y, 24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = TICKET_INK;
  ctx.lineWidth = 3;
  ctx.setLineDash([3, 11]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(CUT, 36);
  ctx.lineTo(CUT, H - 36);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Decorative barcode, different for every Discord ID. */
export function drawBarcode(ctx, id, x, y, w, h) {
  const digits = [...id].map(Number);
  const units = digits.reduce((sum, d) => sum + (d % 4) + 3, 0);
  let bx = x;
  for (const d of digits) {
    ctx.fillRect(bx, y, (((d % 4) + 1) * w) / units, h);
    bx += (((d % 4) + 3) * w) / units;
  }
}
