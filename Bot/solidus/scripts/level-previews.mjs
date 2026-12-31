// Renders every level card style with sample data (the images are the panel's previews).
// Usage: DISCORD_TOKEN=x AVATAR=<image> node scripts/level-previews.mjs <output folder>
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import '../src/utils/fonts.js';
import { DEFAULT_MODULES, LEVEL_STYLES, mergeModules } from '../src/modules/settings.js';
import { getProgressInfo, xpRequiredForLevel } from '../src/services/xp.js';
import { renderLevelCard } from '../src/utils/levelStyles.js';
import { buildOrangeCard } from '../src/utils/lygisImage.js';

const out = process.argv[2] ?? '.';
fs.mkdirSync(out, { recursive: true });
const member = (name) => ({
  id: '150339744122169349',
  displayName: name,
  user: { username: name, displayAvatarURL: () => process.env.AVATAR ?? 'http://127.0.0.1:1/none.png' },
  guild: { name: 'Tavo serveris' },
});
const at = (level, part) => {
  const floor = level > 0 ? xpRequiredForLevel(level) : 0;
  return getProgressInfo(Math.floor(floor + (xpRequiredForLevel(level + 1) - floor) * part));
};
const card = (style, m, info) => (style === 'orange' ? buildOrangeCard(m, info) : renderLevelCard(style, m, info));

for (const style of LEVEL_STYLES) {
  const save = (name, png) => fs.writeFileSync(path.join(out, `level-${style}${name}.png`), png);
  save('', await card(style, member('Vardas'), at(12, 0.6)));
  save('-long', await card(style, member('Šarūnas Ąžuolas 🔥 su labai labai ilgu vardu'), at(128, 0.02)));
  await card(style, member('A'), getProgressInfo(0)); // a new member must not throw
  if (style !== 'orange') save('-up', await renderLevelCard(style, member('Vardas'), { level: 5, levelUp: true }));
}
assert.equal(DEFAULT_MODULES.levels.style, 'solidus');
assert.equal(mergeModules({ levels: { style: 'x' } }).levels.style, 'solidus');
assert.equal(mergeModules({ levels: { style: 'ticket' } }).levels.style, 'ticket');
console.log('OK', LEVEL_STYLES.join(', '));
process.exit(0);
