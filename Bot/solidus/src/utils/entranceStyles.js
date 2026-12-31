import { createCanvas } from '@napi-rs/canvas';
import { AttachmentBuilder } from 'discord.js';
import { DEFAULT_MODULES } from '../modules/settings.js';
import { roundedRectPath, truncateText } from './canvasTheme.js';
import {
  FAMILY,
  drawAvatar,
  drawBarcode,
  drawSolidusAvatar,
  drawSolidusBackground,
  drawTicket,
  fitText,
  TICKET_INK as INK,
  TICKET_PAPER,
} from './cardParts.js';
import { buildWelcomeBanner } from './welcomeBanner.js';
import { buildWelcomeCard } from './welcomeCard.js';
import { v2, v2Image, v2Text } from './v2.js';

/** The default: dark card with Solidus purple/blue light, avatar left. */
async function buildSolidus(member) {
  const W = 900;
  const H = 300;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  drawSolidusBackground(ctx, W, H);
  await drawSolidusAvatar(ctx, member, 150, H / 2);

  const x = 282;
  const maxW = W - x - 44;
  ctx.fillStyle = '#c9b8ff';
  ctx.fillText(truncateText(`Sveiki atvykę į ${member.guild.name}`, maxW, ctx, `600 24px ${FAMILY}`), x, 104);
  ctx.fillStyle = '#ffffff';
  const name = fitText(ctx, member.displayName, maxW, 68, 34);
  ctx.fillText(name.text, x, 146 + name.size * 0.36);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.font = `500 22px ${FAMILY}`;
  ctx.fillText(`Narys Nr. ${member.guild.memberCount}`, x, 224);
  return canvas.toBuffer('image/png');
}

/** Yellow admission ticket with a torn-off stub; barcode comes from the member's ID. */
async function buildTicket(member) {
  const W = 900;
  const H = 320;
  const CUT = 640;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  drawTicket(ctx, W, H, CUT);

  const left = 44;
  const maxW = CUT - left - 48;
  ctx.fillStyle = INK;
  ctx.fillText(truncateText(member.guild.name, maxW, ctx, `800 24px ${FAMILY}`), left, 66);
  ctx.fillRect(left, 86, maxW, 3);
  ctx.font = `500 20px ${FAMILY}`;
  ctx.fillText('Įleidžiamas vienas asmuo', left, 124);
  const name = fitText(ctx, member.displayName, maxW, 76, 34);
  ctx.fillText(name.text, left, 176 + name.size * 0.36);
  ctx.fillRect(left, 240, maxW, 3);
  const date = new Intl.DateTimeFormat('lt-LT', { timeZone: 'Europe/Vilnius' }).format(new Date());
  ctx.font = `700 22px ${FAMILY}`;
  ctx.fillText(date, left, 280);
  ctx.textAlign = 'right';
  ctx.fillText('Sveiki atvykę!', left + maxW, 280);
  ctx.textAlign = 'left';

  const sx = CUT + 50;
  const sw = W - sx - 44;
  ctx.save();
  roundedRectPath(ctx, sx + (sw - 120) / 2, 36, 120, 120, 14);
  ctx.clip();
  await drawAvatar(ctx, member, sx + (sw - 120) / 2, 36, 120, INK, TICKET_PAPER);
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  const no = fitText(ctx, `Nr. ${member.guild.memberCount}`, sw, 32, 16, 800);
  ctx.fillText(no.text, sx + sw / 2, 200);
  ctx.textAlign = 'left';

  drawBarcode(ctx, member.id, sx, 222, sw, 62);
  return canvas.toBuffer('image/png');
}

/** Type only, no avatar: the name as large as it fits. */
async function buildPoster(member) {
  const W = 900;
  const H = 400;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  roundedRectPath(ctx, 0, 0, W, H, 28);
  ctx.clip();
  ctx.fillStyle = '#3a17c9';
  ctx.fillRect(0, 0, W, H);

  const pad = 48;
  const name = fitText(ctx, member.displayName, W - pad * 2, 190, 48);
  const base = H / 2 + name.size * 0.36;
  // Long names are small and leave room: repeat them, fading, only where a whole line fits.
  const step = name.size * 1.25;
  ctx.fillStyle = '#ffffff';
  for (let i = 1; base - i * step - name.size > 64 && base + i * step < H - 76; i++) {
    ctx.globalAlpha = 0.3 / i;
    ctx.fillText(name.text, pad, base - i * step);
    ctx.fillText(name.text, pad, base + i * step);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#d4ff3f';
  ctx.fillText(name.text, pad, base);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 28px ${FAMILY}`;
  ctx.fillText('Sveiki atvykę!', pad, 58);
  const count = `Narys Nr. ${member.guild.memberCount}`;
  const countW = ctx.measureText(count).width;
  ctx.fillText(count, W - pad - countW, H - 36);
  ctx.fillText(truncateText(member.guild.name, W - pad * 2 - countW - 32, ctx, `800 28px ${FAMILY}`), pad, H - 36);
  return canvas.toBuffer('image/png');
}

/** {user} → mention, {server} → server name, {count} → member count. */
export function entranceMessage(member, template) {
  const values = { user: `<@${member.id}>`, server: member.guild.name, count: String(member.guild.memberCount) };
  return (template.trim() || DEFAULT_MODULES.entrance.message)
    .replace(/\{(user|server|count)\}/g, (_, key) => values[key])
    .slice(0, 2000);
}

const IMAGE_STYLES = {
  solidus: buildSolidus,
  banner: buildWelcomeBanner,
  card: buildWelcomeCard,
  ticket: buildTicket,
  poster: buildPoster,
};

/**
 * Discord message for the server's chosen entrance style.
 * @param {import('discord.js').GuildMember} member
 * @param {{ style: string, message: string, bannerColor: string }} entrance
 */
export async function buildEntrancePayload(member, { style, message, bannerColor }) {
  if (style === 'text' || style === 'embed') {
    const text = entranceMessage(member, message);
    // Only the new member may be pinged, whatever the template or server name contains.
    if (style === 'text') return v2Text(text, { users: [member.id] });
    const thumb = member.user.displayAvatarURL({ extension: 'png', size: 256 });
    return v2(
      [{ text: `**${member.guild.name}**\n${text}`, thumb }, `-# Narys Nr. ${member.guild.memberCount}`],
      { color: 0x7b4dff },
    );
  }
  const image = await (IMAGE_STYLES[style] ?? buildSolidus)(member, bannerColor);
  return v2Image(new AttachmentBuilder(image, { name: 'sveikinimas.png' }));
}
