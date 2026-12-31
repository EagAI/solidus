// Checks the Lithuanian noun forms in the bot's status: node scripts/presence-check.mjs
import assert from 'node:assert';
import { presenceText } from '../src/utils/presence.js';

for (const [count, noun] of [[1, 'serverį'], [2, 'serverius'], [9, 'serverius'], [10, 'serverių'], [11, 'serverių'], [20, 'serverių'], [21, 'serverį'], [22, 'serverius'], [111, 'serverių']]) {
  assert.equal(presenceText(count), `Prižiūriu ${count} ${noun}`);
}
console.log('OK');
process.exit(0);
