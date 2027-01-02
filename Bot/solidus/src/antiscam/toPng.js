import { createCanvas, loadImage } from '@napi-rs/canvas';

const MAX_SIDE = 2000;
const MAX_PIXELS = 40_000_000;

/** Matmenys iš antraštės (PNG / JPEG / WebP) dar prieš dekoduojant: mažas failas gali išsiplėsti į gigabaitus atminties. */
function imageSize(buf) {
  if (buf.length < 30) return null;
  if (buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      const marker = buf[i + 1];
      if (buf[i] !== 0xff || marker === 0xff) { i++; continue; }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { i += 2; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return null;
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21);
      return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8X') return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  }
  return null;
}

/**
 * Perkoduoja paveikslą į PNG prieš OCR: tesseract nemoka animuotų WebP (sukčiai tuo naudojasi), o canvas juos atidaro
 * (pirmas kadras). Meta klaidą, jei failas ne paveikslas arba per didelis.
 */
export async function toPng(buffer) {
  const size = imageSize(buffer);
  if (size && size.width * size.height > MAX_PIXELS) throw new Error('per daug pikselių');
  const img = await loadImage(buffer);
  const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const canvas = createCanvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.encode('png');
}
