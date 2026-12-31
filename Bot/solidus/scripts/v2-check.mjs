// Builds every kind of bot message and checks it against Discord's Components V2 limits.
// Writes to the bot's database: docker run --rm -e DISCORD_TOKEN=x --entrypoint node solidus-bot scripts/v2-check.mjs
import assert from 'node:assert';
import { ActionRowBuilder, ButtonBuilder, MessageFlags, MessagePayload } from 'discord.js';
import { initDatabase } from '../src/db/database.js';
import { buildVerifyMessage } from '../src/embeds/verify.js';
import { buildParukomMessage } from '../src/services/parukom.js';
import { rolePanelPayload } from '../src/services/rolePanels.js';
import { ticketPanelPayload } from '../src/services/tickets.js';
import { buildVoicePanel } from '../src/services/voicePanel.js';
import { ENTRANCE_STYLES, loadModules, saveModules } from '../src/modules/settings.js';
import { buildEntrancePayload } from '../src/utils/entranceStyles.js';
import { fieldLines, toV2, v2, withButtons } from '../src/utils/v2.js';

await initDatabase();
const V2 = MessageFlags.IsComponentsV2;
const flat = (list) => list.flatMap((c) => [c, ...flat(c.components ?? []), ...(c.accessory ? [c.accessory] : [])]);

/** What discord.js would send, after Discord's own rules for V2. */
function check(name, payload, mentions = { parse: [] }) {
  const body = new MessagePayload({ client: { options: {} } }, { ...payload }).resolveBody().body;
  assert.ok(body.flags & V2, `${name}: flag`);
  assert.ok(!body.content && !body.embeds?.length, `${name}: content or embeds`);
  const all = flat(body.components);
  assert.ok(all.length <= 40, `${name}: ${all.length} components`);
  const chars = all.reduce((n, c) => n + (c.content?.length ?? 0), 0);
  assert.ok(chars <= 4000, `${name}: ${chars} characters`);
  for (const c of all) if (c.type === 10) assert.ok(c.content.length, `${name}: empty text`);
  const files = (payload.files ?? []).map((f) => `attachment://${f.name}`);
  const shown = all.flatMap((c) => (c.items ?? []).map((i) => i.media.url));
  for (const f of files) assert.ok(shown.includes(f), `${name}: ${f} is not shown`);
  assert.deepEqual(body.allowed_mentions, mentions, `${name}: mentions`);
  return body;
}

const long = 'ą'.repeat(5000);
const row = (id) => new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(id).setLabel(id).setStyle(1));

const roles = Array.from({ length: 25 }, (_, i) => ({ roleId: String(i), label: `Rolė ${i}`, emoji: '' }));
check('roles', rolePanelPayload({ id: 1, title: 'Rolės', description: long.slice(0, 4000), roles }));
check('roles, no description', rolePanelPayload({ id: 1, title: 'Rolės', description: '', roles: roles.slice(0, 1) }));

const { tickets, parukom } = loadModules('5');
saveModules({ tickets: { ...tickets, description: long.slice(0, 4000), subcategories: roles.map((r) => ({ id: r.roleId, name: r.label })) } }, '5');
check('tickets', ticketPanelPayload('5'));
check('voice open', buildVoicePanel(false));
check('voice locked', buildVoicePanel(true));

const session = { id: 's', endsAt: Date.now() + 1000, entries: [] };
check('parukom, no role', buildParukomMessage(session, '5'), { parse: [], roles: [] });
saveModules({ parukom: { ...parukom, roleId: '60' } }, '5');
session.entries = Array.from({ length: 300 }, () => ({ name: 'Ilgas vardas čia' }));
check('parukom', buildParukomMessage(session, '5'), { parse: [], roles: ['60'] });

const member = { id: '1', displayName: 'Vardas', user: { username: 'v', displayAvatarURL: () => 'https://cdn.discordapp.com/embed/avatars/0.png' }, guild: { id: '5', name: 'Tavo serveris', memberCount: 5 } };
for (const style of ENTRANCE_STYLES) {
  const payload = await buildEntrancePayload(member, { style, message: 'Labas, {user}!', bannerColor: '#8b5cf6' });
  check(`entrance ${style}`, payload, style === 'text' ? { users: ['1'] } : undefined);
}
const fields = [{ name: 'Autorius', value: '<@1>', inline: true }, { name: 'Turinys', value: long }];
check('log', v2(['### Žinutė ištrinta', undefined, fieldLines(fields), { image: 'https://example.com/a.png' }], { color: 1 }));
assert.ok(buildVerifyMessage().flags & V2);

// Simple replies are converted, and stay private when they were private.
assert.equal(check('reply', toV2({ content: 'Labas', flags: MessageFlags.Ephemeral })).flags, V2 | MessageFlags.Ephemeral);
check('reply with a menu', toV2({ content: 'Rinkis', components: [row('a')] }));
check('reply text', toV2('Labas'));
const ready = v2(['a']);
assert.equal(toV2(ready), ready);

// Replacing buttons keeps the rest of the message.
const message = { flags: { has: () => true }, components: v2(['Tekstas', { image: 'https://example.com/a.png' }, row('old')]).components };
const [frame] = withButtons(message, row('done')).components;
assert.deepEqual(frame.components.map((c) => c.type), [10, 12, 1]);
assert.equal(frame.components[2].components[0].custom_id, 'done');
assert.equal(withButtons({ flags: { has: () => false } }, row('done')).components.length, 1);

console.log('OK');
process.exit(0);
