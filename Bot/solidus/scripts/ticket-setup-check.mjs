// Checks the ticket setup with a fake server. Writes to the bot's database, so run it in a throwaway
// container: docker run --rm -e DISCORD_TOKEN=x --entrypoint node solidus-bot scripts/ticket-setup-check.mjs
import assert from 'node:assert';
import { ChannelType } from 'discord.js';
import { initDatabase } from '../src/db/database.js';
import { loadModules } from '../src/modules/settings.js';
import { setupTickets } from '../src/services/tickets.js';

await initDatabase();
let failAt = '';
const makeGuild = (id) => {
  const cache = new Map([['10', { id: '10', type: ChannelType.GuildCategory }], ['11', { id: '11', type: ChannelType.GuildText }]]);
  const sent = [];
  let next = 100;
  const create = async (opts) => {
    if (failAt === opts.name) throw new Error('no permission');
    const item = {
      ...opts,
      id: String(next++),
      send: async (payload) => { if (failAt === 'send') throw new Error('no send'); sent.push(payload); },
      delete: async () => cache.delete(item.id),
    };
    cache.set(item.id, item);
    return item;
  };
  return { id, sent, channels: { cache, create } };
};

assert.equal(loadModules('g1').tickets.enabled, false); // off by default
const guild = makeGuild('g1');
await assert.rejects(setupTickets(guild, '11')); // a text channel is not a category
await assert.rejects(setupTickets(guild, '999'));
for (failAt of ['Tickets', 'tiketai', 'send']) {
  await assert.rejects(setupTickets(guild, '10'));
  assert.equal(guild.channels.cache.size, 2, `leftovers after ${failAt}`);
  assert.equal(loadModules('g1').tickets.enabled, false);
}
failAt = '';
await setupTickets(guild, '10');
const { tickets } = loadModules('g1');
assert.equal(tickets.enabled, true);
assert.equal(guild.channels.cache.get(tickets.categoryId).type, ChannelType.GuildCategory);
assert.equal(guild.channels.cache.get(tickets.panelChannelId).parent, '10');
assert.equal(guild.sent.length, 1);
assert.equal(tickets.subcategories.length, 3); // other settings kept
await setupTickets(makeGuild('g2'), ''); // no parent category
console.log('OK');
process.exit(0);
