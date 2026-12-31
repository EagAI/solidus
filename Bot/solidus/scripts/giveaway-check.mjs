// Checks giveaways with a fake server. Writes to the bot's database, so run it in a throwaway container:
// docker run --rm -e DISCORD_TOKEN=x --entrypoint node solidus-bot scripts/giveaway-check.mjs [folder for the cards]
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { ChannelType } from 'discord.js';
import { DATA_DIR, initDatabase } from '../src/db/database.js';
import { giveawayCommand } from '../src/commands/giveaway.js';
import { loadModules, saveModules } from '../src/modules/settings.js';
import { createGiveaway, endGiveaway, parseGiveawayInput, pickWinners, rerollWinner } from '../src/services/giveaway.js';
import { findWinner, getGiveaway, mutateGiveaway } from '../src/utils/giveawayStore.js';
import { fetchRemoteImage, isPublicIp } from '../src/utils/remoteImage.js';

await initDatabase();
giveawayCommand.toJSON(); // throws when an option is not valid

const picture = new URL('../src/img/giveaway.png', import.meta.url);
const user = (id) => ({ id, username: `vardas${id}`, displayName: `Vardas ${id}`, displayAvatarURL: () => picture.pathname });
const makeChannel = (id, extra) => ({
  id,
  name: `kanalas-${id}`,
  type: ChannelType.GuildText,
  isTextBased: () => true,
  posts: new Map(),
  async send(payload) {
    if (extra?.fail) throw new Error('no permission');
    const post = { id: `7${id}${this.posts.size}`, payload, edits: [], edit: async (p) => { post.payload = p; post.edits.push(p); } };
    this.posts.set(post.id, post);
    return post;
  },
  messages: { fetch: async (postId) => channels.get(id).posts.get(postId) ?? Promise.reject(new Error('unknown message')) },
  delete: async () => channels.delete(id),
  ...extra,
});
const client = { user: { id: '1000' }, users: { fetch: async (id) => user(id) }, channels: { fetch: async (id) => channels.get(id) } };
const guild = { id: '5', client, roles: { cache: new Map([['60', {}]]) } };
const channels = new Map([['50', makeChannel('50', { guild })], ['51', { id: '51', type: ChannelType.GuildCategory }]]);
let next = 200;
guild.channels = {
  cache: channels,
  create: async (options) => {
    const channel = makeChannel(String(next++), { ...options, guild });
    channels.set(channel.id, channel);
    return channel;
  },
};
// Member 4 left the server.
guild.members = { fetch: async (id) => (id === '4' ? Promise.reject(new Error('left')) : { displayName: id === '1' ? 'Šarūnas Ąžuolas' : `Vardas ${id}`, user: user(id), displayAvatarURL: user(id).displayAvatarURL }) };

const good = {
  title: 'Naujametis giveaway', reward: '100 € arba fizinė dovana', winnerCount: 2, endsAt: Date.now() + 3_600_000, channelId: '50',
  requiredRoleId: '60', requiredLevel: 3, ping: '60',
  description: 'Laimėtojų atsiėmimo taisyklės: 1. Laimėtojai bus paskelbti 20:00. 2. Laimėtojai per 5 minutes parašo savo kanale. 3. Jeigu laimėtojas nesusisiekia, renkamas naujas iš tų pačių dalyvių.',
};
for (const bad of [{ title: ' ' }, { reward: '' }, { winnerCount: 0 }, { winnerCount: 21 }, { winnerCount: 1.5 }, { endsAt: Date.now() }, { endsAt: 'x' }, { channelId: '51' }, { channelId: '999' }, { requiredRoleId: '61' }, { requiredLevel: -1 }, { requiredLevel: 'x' }, { ping: '61' }, { imageUrl: 'javascript:alert(1)' }]) {
  assert.ok(parseGiveawayInput(guild, { ...good, ...bad }).error, JSON.stringify(bad));
}
const parsed = parseGiveawayInput(guild, good);
assert.ok(!parsed.error, parsed.error);

// Links typed by server owners must not reach the VPS's own services.
for (const ip of ['127.0.0.1', '10.0.0.1', '172.17.0.1', '192.168.1.1', '169.254.169.254', '0.0.0.0', '::1', '::ffff:127.0.0.1', 'fe80::1', 'fd00::1', '2002:7f00:1::']) assert.equal(isPublicIp(ip), false, ip);
for (const ip of ['8.8.8.8', '162.159.135.232', '2606:4700::6810:1']) assert.equal(isPublicIp(ip), true, ip);
for (const url of ['http://127.0.0.1:3847/api/uptime', 'http://localhost:3847/', 'http://[::1]/', 'http://2130706433/', 'file:///etc/passwd']) {
  await assert.rejects(fetchRemoteImage(url), url);
}
assert.ok((await createGiveaway(client, '3', parsed.channel, { ...parsed.input, imageUrl: 'http://127.0.0.1/a.png' })).error);
assert.ok((await createGiveaway(client, '3', makeChannel('9', { fail: true, guild }), parsed.input)).error);

const text = (payload) => JSON.stringify(payload.components.map((c) => c.toJSON()));
const { record } = await createGiveaway(client, '3', parsed.channel, parsed.input);
const { id, messageId } = record;
const main = channels.get('50');
const panel = main.posts.get(messageId);
assert.ok(text(panel.payload).includes('<@&60>') && text(panel.payload).includes('nuo 3 lygio') && text(panel.payload).includes('giveaway:enter:'));
assert.deepEqual(panel.payload.allowedMentions, { parse: [], roles: ['60'] });
assert.equal(getGiveaway(id).requiredLevel, 3);
assert.ok((await rerollWinner(client, id, '1')).error); // still running

const out = process.argv[2];
const save = (name, payload) => out && fs.writeFileSync(`${out}/${name}.png`, payload.files[0].attachment);
if (out) fs.mkdirSync(out, { recursive: true });
save('1-vyksta', panel.payload);

// Without a prize category no channels are opened.
mutateGiveaway(id, (g) => g.entries.push('1', '2', '4'));
fs.mkdirSync(path.join(DATA_DIR, 'giveaways'), { recursive: true });
fs.copyFileSync(picture, path.join(DATA_DIR, 'giveaways', `${id}.jpg`)); // as if posted with a picture
saveModules({ giveaway: { ...loadModules('5').giveaway, prizeCategoryId: '51' } }, '5');
await endGiveaway(client, id);
assert.equal(await endGiveaway(client, id), null); // only once
const [first, second] = getGiveaway(id).winners;
assert.equal(getGiveaway(id).winners.length, 2);
assert.equal(main.posts.size, 3); // the giveaway and one post per winner
assert.ok(!text(panel.payload).includes('giveaway:enter:') && text(panel.payload).includes('BAIGĖSI'));
const prize = channels.get(first.prizeChannelId);
assert.equal(prize.parent, '51');
assert.deepEqual(prize.permissionOverwrites.map((o) => o.id), ['5', first.userId, '1000']);
assert.deepEqual(main.posts.get(first.postId).payload.allowedMentions, { parse: [], users: [first.userId] });
assert.ok(text(main.posts.get(first.postId).payload).includes(`<#${first.prizeChannelId}>`));

// Reroll replaces one winner, keeps the other, never picks someone who already won.
const found = findWinner('postId', first.postId);
assert.equal(found.winner.userId, first.userId);
const { newId } = await rerollWinner(client, id, first.userId);
assert.equal(newId, ['1', '2', '4'].find((x) => x !== first.userId && x !== second.userId));
const after = getGiveaway(id).winners;
assert.deepEqual(after.map((w) => [w.userId, w.rerolled]), [[first.userId, true], [newId, false], [second.userId, false]]);
assert.ok(!channels.has(first.prizeChannelId) && channels.has(after[1].prizeChannelId) && channels.has(second.prizeChannelId));
assert.ok(text(main.posts.get(first.postId).payload).includes('pakeistas'));
assert.ok((await rerollWinner(client, id, first.userId)).error); // already replaced
assert.ok((await rerollWinner(client, id, second.userId)).error); // nobody left
assert.equal(findWinner('prizeChannelId', '%'), null);
save('2-baigesi', panel.payload);
save('3-laimejo', main.posts.get(after[1].postId).payload);
save('4-pakeistas', main.posts.get(first.postId).payload);

// Winners stored before per-winner reroll were plain IDs.
mutateGiveaway(id, (g) => { g.winners = ['2']; });
assert.deepEqual(getGiveaway(id).winners, [{ userId: '2', rerolled: false, postId: null, prizeChannelId: null }]);
assert.equal(new Set(pickWinners(['1', '1', '2'], 5)).size, 2);

console.log('OK');
process.exit(0);
