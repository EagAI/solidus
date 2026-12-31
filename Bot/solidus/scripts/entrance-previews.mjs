// Renders every entrance style with sample data and checks the text ones.
// Usage: node scripts/entrance-previews.mjs <output folder>   (the images are the panel's previews)
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import '../src/utils/fonts.js';
import { DEFAULT_MODULES, ENTRANCE_STYLES, mergeModules } from '../src/modules/settings.js';
import { deleteCardImage, readCardImage, saveCardImage } from '../src/utils/cardImage.js';
import { buildEntrancePayload } from '../src/utils/entranceStyles.js';

const out = process.argv[2] ?? '.';
fs.mkdirSync(out, { recursive: true });

const member = (displayName, style) => ({
  id: '150339744122169349',
  displayName,
  user: { username: displayName, globalName: displayName, displayAvatarURL: () => style === 'embed' ? 'https://cdn.discordapp.com/embed/avatars/0.png' : (process.env.AVATAR ?? 'http://127.0.0.1:1/none.png') },
  guild: { name: 'Tavo serveris', memberCount: 128, iconURL: () => null },
});

const { bannerColor } = DEFAULT_MODULES.entrance;
for (const style of ENTRANCE_STYLES) {
  const payload = await buildEntrancePayload(member('Vardas', style), { style, bannerColor, message: '{user} {server} {count} {x}' });
  if (payload.files) {
    fs.writeFileSync(path.join(out, `${style}.png`), payload.files[0].attachment);
    // Long and emoji names must not throw.
    const long = await buildEntrancePayload(member('Šarūnas Ąžuolas 🔥 su labai labai ilgu vardu', style), { style, bannerColor: '#22c55e', message: '' });
    fs.writeFileSync(path.join(out, `${style}-long.png`), long.files[0].attachment);
  } else {
    const text = payload.content ?? payload.embeds[0].data.description;
    assert.equal(text, '<@150339744122169349> Tavo serveris 128 {x}');
  }
}
const evil = await buildEntrancePayload(member('A'), { style: 'text', message: '@everyone' });
assert.deepEqual(evil.allowedMentions, { users: ['150339744122169349'] });
const empty = await buildEntrancePayload(member('A'), { style: 'text', message: '  ' });
assert.ok(empty.content.includes('Tavo serveris'));
assert.equal(mergeModules({ entrance: { bannerColor: 'red' } }).entrance.bannerColor, bannerColor);

// Own card background: only an 800x420 JPEG is accepted, and it changes the drawn card.
const photo = (w, h, type) => {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1d7a5f';
  ctx.fillRect(0, 0, w, h);
  return `data:${type};base64,${canvas.toBuffer(type).toString('base64')}`;
};
const guildId = 'preview-test';
const own = member('Vardas', 'card');
own.guild.id = guildId;
try {
  for (const bad of [undefined, 'x', photo(800, 420, 'image/png'), photo(801, 420, 'image/jpeg'), photo(800, 420, 'image/jpeg').slice(0, 200)]) {
    await assert.rejects(saveCardImage(guildId, bad));
  }
  assert.equal(readCardImage(guildId), null);
  await saveCardImage(guildId, photo(800, 420, 'image/jpeg'));
  const card = await buildEntrancePayload(own, { style: 'card' });
  fs.writeFileSync(path.join(out, 'card-own.png'), card.files[0].attachment);
  assert.ok(!card.files[0].attachment.equals(fs.readFileSync(path.join(out, 'card.png'))));
} finally {
  deleteCardImage(guildId);
}
assert.equal(readCardImage(guildId), null);
console.log('OK', ENTRANCE_STYLES.join(', '));
