import { createCanvas, loadImage } from '@napi-rs/canvas';
import { CARD_H, CARD_W, readCardImage } from './cardImage.js';

/**
 * Centered entrance card (solidus2 stilius) — avataras viduryje, vardas po juo.
 * Uses the server's own background when one was uploaded in the panel.
 * @param {import('discord.js').GuildMember} member
 */
export async function buildWelcomeCard(member) {
  const W = CARD_W;
  const H = CARD_H;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1a0a0a');
  bg.addColorStop(1, '#3a1010');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const own = readCardImage(member.guild.id);
  const photo = own && (await loadImage(own).catch(() => null));
  if (photo) {
    ctx.drawImage(photo, 0, 0, W, H);
    // Keeps white text readable on any photo.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(0, 0, W, H);
  }
  const accent = photo ? '#ffffff' : '#e03030';

  const avatarSize = 180;
  const cx = W / 2;
  const cy = H / 2 - 24;
  const radius = avatarSize / 2;

  const avatarUrl = member.user.displayAvatarURL({ extension: 'png', size: 256 });
  const avatar = await loadImage(avatarUrl).catch(() => null);

  ctx.beginPath();
  ctx.arc(cx, cy, radius + 8, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (avatar) ctx.drawImage(avatar, cx - radius, cy - radius, avatarSize, avatarSize);
  ctx.restore();

  const name = member.user.globalName || member.user.username;
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 36px "Segoe UI", "Noto Color Emoji", Arial, sans-serif';
  ctx.fillText(name, cx, cy + radius + 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px "Segoe UI", "Noto Color Emoji", Arial, sans-serif';
  ctx.fillText('Sveiki atvykę!', cx, cy + radius + 86);

  return canvas.toBuffer('image/png');
}
