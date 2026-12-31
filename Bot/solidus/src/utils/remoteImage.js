import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { jpegSize } from './cardImage.js';

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const TIMEOUT_MS = 10_000;

const PRIVATE = new net.BlockList();
for (const [ip, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
]) PRIVATE.addSubnet(ip, bits, 'ipv4');

/** Only public IPv4 and global-unicast IPv6 (2000::/3, without the ranges that wrap an IPv4). */
export function isPublicIp(ip) {
  if (net.isIPv4(ip)) return !PRIVATE.check(ip, 'ipv4');
  return /^[23][0-9a-f]{3}:/i.test(ip) && !/^(2002|2001:0{0,4}:)/i.test(ip);
}

/** DNS lookup that refuses internal addresses, so a link can't make the bot read the VPS's own services. */
function publicLookup(host, options, callback) {
  dns.lookup(host, { ...options, all: true }, (err, found) => {
    if (err) return callback(err);
    if (!found.every((a) => isPublicIp(a.address))) return callback(new Error('internal address'));
    return options.all ? callback(null, found) : callback(null, found[0].address, found[0].family);
  });
}

function imageSize(buf) {
  if (buf.length < 30) return null;
  if (buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.toString('latin1', 0, 3) === 'GIF') return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
    const kind = buf.toString('latin1', 12, 16);
    if (kind === 'VP8X') return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
    if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return jpegSize(buf);
}

/**
 * Downloads an image from a link someone typed in. Throws unless it is a public, reasonably sized
 * PNG, JPEG, GIF or WebP.
 * @param {string} link
 * @returns {Promise<Buffer>}
 */
export async function fetchRemoteImage(link, redirects = 3) {
  const url = new URL(link);
  if (!/^https?:$/.test(url.protocol)) throw new Error('not http');
  const literal = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(literal) && !isPublicIp(literal)) throw new Error('internal address');

  const result = await new Promise((resolve, reject) => {
    const get = url.protocol === 'https:' ? https.get : http.get;
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const req = get(url, { lookup: publicLookup, signal, headers: { 'User-Agent': 'SolidusBot' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.destroy();
        resolve({ next: new URL(res.headers.location, url).href });
        return;
      }
      if (res.statusCode !== 200) {
        res.destroy();
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) req.destroy(new Error('image too big'));
        else chunks.push(chunk);
      });
      res.on('end', () => resolve({ buf: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('error', reject);
  });
  if (result.next) {
    if (!redirects) throw new Error('too many redirects');
    return fetchRemoteImage(result.next, redirects - 1);
  }
  // Checked before decoding, so a small file cannot unpack into gigabytes.
  const size = imageSize(result.buf);
  if (!size || !(size.width * size.height <= MAX_PIXELS)) throw new Error('not a usable image');
  return result.buf;
}
