import fs from 'node:fs';
import path from 'node:path';
import { loadImage } from '@napi-rs/canvas';
import { DATA_DIR } from '../db/database.js';

/** Size of the "Kortelė" entrance card; the panel crops uploads to exactly this. */
export const CARD_W = 800;
export const CARD_H = 420;

const DIR = path.join(DATA_DIR, 'entrance');
const fileFor = (guildId) => path.join(DIR, `${guildId}.jpg`);

/**
 * JPEG dimensions from its header, without decoding.
 * @param {Buffer} buf
 */
export function jpegSize(buf) {
  if (buf.length < 4 || buf.readUInt16BE(0) !== 0xffd8) return null;
  for (let i = 2; i + 9 <= buf.length && buf[i] === 0xff; i += 2 + buf.readUInt16BE(i + 2)) {
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
  }
  return null;
}

/**
 * Stores a server's own card background. Throws when it is not a readable 800x420 JPEG.
 * @param {string} guildId
 * @param {unknown} dataUrl
 */
export async function saveCardImage(guildId, dataUrl) {
  const base64 = /^data:image\/jpeg;base64,(.+)$/.exec(String(dataUrl))?.[1] ?? '';
  const buf = Buffer.from(base64, 'base64');
  const size = jpegSize(buf);
  // Checked before decoding, so a small file cannot unpack into gigabytes.
  if (size?.width !== CARD_W || size.height !== CARD_H) throw new Error('bad card image');
  await loadImage(buf);
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(fileFor(guildId), buf);
}

/** @param {string} guildId @returns {Buffer | null} */
export function readCardImage(guildId) {
  const file = fileFor(guildId);
  return fs.existsSync(file) ? fs.readFileSync(file) : null;
}

/** @param {string} guildId */
export function deleteCardImage(guildId) {
  fs.rmSync(fileFor(guildId), { force: true });
}
