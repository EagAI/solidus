import { randomInt } from 'node:crypto';
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  OverwriteType,
  PermissionFlagsBits,
} from 'discord.js';
import { loadModules } from '../modules/settings.js';
import {
  deleteGiveawayImage,
  renderGiveawayCard,
  renderWinnerCard,
  saveGiveawayImage,
} from '../utils/giveawayCard.js';
import {
  getGiveaway,
  loadGiveawayData,
  mutateGiveaway,
  saveGiveaway,
} from '../utils/giveawayStore.js';
import { logConsole, logError, logInfo } from '../utils/logger.js';
import { LINE, v2 } from '../utils/v2.js';

/** @typedef {import('../utils/giveawayStore.js').GiveawayRecord} GiveawayRecord */

export const GIVEAWAY_ENTER_PREFIX = 'giveaway:enter:';
export const GIVEAWAY_CLOSE_ID = 'giveaway:close';
export const GIVEAWAY_ADD_ID = 'giveaway:add';

const CARD_NAME = 'giveaway.png';
const WINNER_NAME = 'laimetojas.png';

/** Entries come in bursts: the card is redrawn at most this often. */
const REFRESH_MS = 3000;

/** @type {Map<string, ReturnType<typeof setTimeout>>} */
const endTimers = new Map();

/** Node/browser setTimeout max (~24.8 d.) — didesnė trukmė kitaip suveikia iškart */
const MAX_SETTIMEOUT_MS = 2_147_483_647;

/** Name and avatar for a card, also for someone who left the server. */
async function profile(guild, userId) {
  const member = await guild.members.fetch(userId).catch(() => null);
  const user = member?.user ?? (await guild.client.users.fetch(userId).catch(() => null));
  return {
    name: member?.displayName ?? user?.displayName ?? 'Nežinomas',
    username: user?.username ?? userId,
    avatarUrl:
      (member ?? user)?.displayAvatarURL({ extension: 'png', size: 512 }) ??
      'https://cdn.discordapp.com/embed/avatars/0.png',
  };
}

/** `ping` is 'everyone', a role ID, or '' for nobody. */
function pingText({ ping }) {
  if (ping === 'everyone') return '@everyone';
  return ping ? `<@&${ping}>` : '';
}

/** @param {GiveawayRecord} giveaway @param {import('discord.js').Guild} guild */
export async function buildGiveawayMessage(giveaway, guild) {
  const { id, ended, ping } = giveaway;
  const files = [];
  let details = '';
  try {
    const winners = await Promise.all(
      giveaway.winners.map(async (w) => ({ ...(await profile(guild, w.userId)), rerolled: w.rerolled })),
    );
    files.push(new AttachmentBuilder(await renderGiveawayCard(giveaway, winners), { name: CARD_NAME }));
  } catch (e) {
    // The giveaway must work without its picture too.
    logError('giveaway', 'Nepavyko nupiešti giveaway kortelės', e);
    const won = giveaway.winners.filter((w) => !w.rerolled).map((w) => `<@${w.userId}>`);
    details = [
      `**Prizas:** ${giveaway.reward}`,
      `**Laimėtojų:** ${giveaway.winnerCount} · **Dalyviai:** ${giveaway.entries.length}`,
      ended && `**Laimėtojai:** ${won.join(', ') || 'dalyvių nebuvo'}`,
      `**${ended ? 'Baigėsi' : 'Baigiasi'}:** <t:${Math.floor(giveaway.endsAt / 1000)}:f>`,
      giveaway.description,
    ].filter(Boolean).join('\n');
  }
  const terms = [
    giveaway.requiredRoleId && `reikia rolės <@&${giveaway.requiredRoleId}>`,
    giveaway.requiredLevel && `nuo ${giveaway.requiredLevel} lygio`,
  ].filter(Boolean);

  return v2(
    [
      `-# GIVEAWAY${ended ? ' · BAIGĖSI' : ''}\n## ${giveaway.title}`,
      files.length ? { image: `attachment://${CARD_NAME}` } : details,
      !ended && terms.length > 0 && `-# Sąlygos: ${terms.join(' · ')}`,
      !ended &&
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`${GIVEAWAY_ENTER_PREFIX}${id}`)
            .setLabel('Dalyvauti')
            .setStyle(ButtonStyle.Secondary),
        ),
    ],
    {
      ping: pingText(giveaway),
      files,
      allowedMentions: ping === 'everyone' ? { parse: ['everyone'] } : { parse: [], roles: ping ? [ping] : [] },
    },
  );
}

/** @param {'won' | 'new' | 'out'} kind see renderWinnerCard */
async function winnerCard(giveaway, userId, kind, guild) {
  try {
    const png = await renderWinnerCard(giveaway, await profile(guild, userId), kind);
    return [new AttachmentBuilder(png, { name: WINNER_NAME })];
  } catch (e) {
    logError('giveaway', 'Nepavyko nupiešti laimėtojo kortelės', e);
    return [];
  }
}

/** One post per winner. A replaced winner's post is edited to 'out'. */
async function buildWinnerPost(giveaway, { userId, prizeChannelId }, kind, guild) {
  const files = await winnerCard(giveaway, userId, kind, guild);
  const text =
    kind === 'out'
      ? `~~<@${userId}> laimėjo **${giveaway.reward}**~~\n-# Laimėtojas pakeistas (reroll)`
      : [
          `## <@${userId}> tu laimėjai **${giveaway.reward}**!`,
          kind === 'new' && '-# Naujas laimėtojas po reroll',
          prizeChannelId && `-# Prizą atsiimk čia: <#${prizeChannelId}>`,
        ].filter(Boolean).join('\n');
  return v2([text, files.length > 0 && { image: `attachment://${WINNER_NAME}` }], {
    files,
    allowedMentions: { parse: [], users: kind === 'out' ? [] : [userId] },
  });
}

/**
 * Private channel for the winner to claim the prize; administrators see it anyway.
 * @returns {Promise<string | null>} null when turned off or it could not be created: the giveaway goes on
 */
async function openPrizeChannel(giveaway, userId, guild) {
  const { prizeCategoryId } = loadModules(guild.id).giveaway;
  if (guild.channels.cache.get(prizeCategoryId)?.type !== ChannelType.GuildCategory) return null;
  let channel;
  try {
    const { ViewChannel, SendMessages, ReadMessageHistory, AttachFiles, ManageChannels } = PermissionFlagsBits;
    const talk = [ViewChannel, SendMessages, ReadMessageHistory, AttachFiles];
    channel = await guild.channels.create({
      name: `laimetojas-${(await profile(guild, userId)).username}`.slice(0, 90),
      type: ChannelType.GuildText,
      parent: prizeCategoryId,
      permissionOverwrites: [
        { id: guild.id, type: OverwriteType.Role, deny: [ViewChannel] },
        { id: userId, type: OverwriteType.Member, allow: talk },
        { id: guild.client.user.id, type: OverwriteType.Member, allow: [...talk, ManageChannels] },
      ],
    });
    const files = await winnerCard(giveaway, userId, 'won', guild);
    await channel.send(
      v2(
        [
          `## Sveikiname, <@${userId}>!\nTu laimėjai **${giveaway.reward}** giveaway **${giveaway.title}**.`,
          files.length > 0 && { image: `attachment://${WINNER_NAME}` },
          giveaway.description && `**Aprašymas**\n${giveaway.description}`,
          '-# Parašyk čia – administracija padės atsiimti prizą. Šį kanalą matai tik tu ir administracija.',
          LINE,
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(GIVEAWAY_ADD_ID).setLabel('Pridėti narį').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(GIVEAWAY_CLOSE_ID).setLabel('Uždaryti kanalą').setStyle(ButtonStyle.Secondary),
          ),
        ],
        { files, allowedMentions: { parse: [], users: [userId] } },
      ),
    );
    return channel.id;
  } catch (e) {
    logError('giveaway', 'Nepavyko sukurti prizo kanalo', e);
    await channel?.delete('Prizo kanalo paruošimas nepavyko').catch(() => {});
    return null;
  }
}

/** Opens the prize channel, posts the winner and remembers both. */
async function announceWinner(giveaway, userId, kind, channel) {
  const prizeChannelId = await openPrizeChannel(giveaway, userId, channel.guild);
  const save = (partial) =>
    mutateGiveaway(giveaway.id, (g) => Object.assign(g.winners.find((w) => w.userId === userId), partial));
  // Saved before posting, so the channel is not lost if the post fails.
  if (prizeChannelId) save({ prizeChannelId });
  const post = await channel.send(await buildWinnerPost(giveaway, { userId, prizeChannelId }, kind, channel.guild));
  save({ postId: post.id });
}

/** Unbiased random pick. */
export function pickWinners(entries, count) {
  const pool = [...new Set(entries)];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

const newWinner = (userId) => ({ userId, rerolled: false, postId: null, prizeChannelId: null });

async function giveawayChannel(client, giveaway) {
  const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);
  return channel?.isTextBased() ? channel : null;
}

/** Redraws the giveaway's message from what is stored now. */
export async function refreshGiveawayMessage(client, giveawayId) {
  const channel = await giveawayChannel(client, getGiveaway(giveawayId) ?? {});
  const message = await channel?.messages.fetch(getGiveaway(giveawayId).messageId).catch(() => null);
  if (!message) return;
  await message.edit(await buildGiveawayMessage(getGiveaway(giveawayId), channel.guild));
}

/** @type {Set<string>} */
const pendingRefresh = new Set();

export function queueGiveawayRefresh(client, giveawayId) {
  if (pendingRefresh.has(giveawayId)) return;
  pendingRefresh.add(giveawayId);
  setTimeout(() => {
    pendingRefresh.delete(giveawayId);
    refreshGiveawayMessage(client, giveawayId).catch((e) => logError('giveaway', 'Nepavyko atnaujinti giveaway', e));
  }, REFRESH_MS);
}

/**
 * @param {import('discord.js').Client} client
 * @param {string} giveawayId
 */
export async function endGiveaway(client, giveawayId) {
  const giveaway = getGiveaway(giveawayId);
  if (!giveaway || giveaway.ended) return null;

  // Stored before anything is sent, so it can't be drawn twice.
  const winners = pickWinners(giveaway.entries, giveaway.winnerCount);
  const updated = mutateGiveaway(giveawayId, (g) => {
    g.ended = true;
    g.winners = winners.map(newWinner);
  });
  clearGiveawayTimer(giveawayId);

  await refreshGiveawayMessage(client, giveawayId).catch((e) =>
    logError('giveaway', `Nepavyko atnaujinti giveaway ${giveawayId}`, e),
  );
  const channel = await giveawayChannel(client, updated);
  for (const userId of channel ? winners : []) {
    await announceWinner(updated, userId, 'won', channel).catch((e) =>
      logError('giveaway', `Nepavyko paskelbti laimėtojo ${userId}`, e),
    );
  }
  logInfo('giveaway', `Baigtas giveaway **${updated.title}**. Laimėjo: ${winners.map((id) => `<@${id}>`).join(', ') || '—'}`);
  return updated;
}

/**
 * Replaces one winner with a participant who has not won yet; the others stay.
 * @param {import('discord.js').Client} client
 * @param {string} giveawayId
 * @param {string} oldId
 * @returns {Promise<{ newId: string } | { error: string }>}
 */
export async function rerollWinner(client, giveawayId, oldId) {
  const giveaway = getGiveaway(giveawayId);
  if (!giveaway?.ended) return { error: 'Giveaway dar nebaigtas.' };
  const old = giveaway.winners.find((w) => w.userId === oldId);
  if (!old || old.rerolled) return { error: 'Šis laimėtojas jau pakeistas.' };

  const won = new Set(giveaway.winners.map((w) => w.userId));
  const [newId] = pickWinners(giveaway.entries.filter((id) => !won.has(id)), 1);
  if (!newId) return { error: 'Nebėra kitų dalyvių, iš kurių būtų galima išrinkti.' };

  const updated = mutateGiveaway(giveawayId, (g) => {
    const index = g.winners.findIndex((w) => w.userId === oldId);
    g.winners[index].rerolled = true;
    g.winners.splice(index + 1, 0, newWinner(newId));
  });
  logInfo('giveaway', `Reroll **${updated.title}**: <@${oldId}> → <@${newId}>`);

  const channel = await giveawayChannel(client, updated);
  if (!channel) return { error: `Naujas laimėtojas <@${newId}>, bet giveaway kanalo nebėra.` };
  const attempt = (what, promise) => promise.catch((e) => logError('giveaway', `Reroll: ${what}`, e));

  await attempt('giveaway žinutė', refreshGiveawayMessage(client, giveawayId));
  const oldPost = old.postId && (await channel.messages.fetch(old.postId).catch(() => null));
  if (oldPost) await attempt('senas postas', buildWinnerPost(updated, old, 'out', channel.guild).then((p) => oldPost.edit(p)));
  const oldChannel = old.prizeChannelId && channel.guild.channels.cache.get(old.prizeChannelId);
  if (oldChannel) await attempt('senas prizo kanalas', oldChannel.delete('Giveaway reroll'));
  try {
    await announceWinner(updated, newId, 'new', channel);
  } catch (e) {
    logError('giveaway', 'Reroll: naujas laimėtojas', e);
    return { error: `Naujas laimėtojas <@${newId}>, bet nepavyko jo paskelbti. Patikrink boto teises.` };
  }
  return { newId };
}

/**
 * @param {import('discord.js').Client} client
 * @param {string} giveawayId
 */
export function scheduleGiveawayEnd(client, giveawayId) {
  clearGiveawayTimer(giveawayId);

  const giveaway = getGiveaway(giveawayId);
  if (!giveaway || giveaway.ended) return;

  const delay = giveaway.endsAt - Date.now();
  if (delay <= 0) {
    endGiveaway(client, giveawayId).catch((e) =>
      logError('giveaway', 'Automatinis giveaway pabaiga nepavyko', e),
    );
    return;
  }

  const waitMs = Math.min(delay, MAX_SETTIMEOUT_MS);
  const timer = setTimeout(() => {
    if (waitMs < delay) {
      scheduleGiveawayEnd(client, giveawayId);
      return;
    }
    endGiveaway(client, giveawayId).catch((e) =>
      logError('giveaway', 'Automatinis giveaway pabaiga nepavyko', e),
    );
  }, waitMs);

  endTimers.set(giveawayId, timer);
}

export function clearGiveawayTimer(giveawayId) {
  const timer = endTimers.get(giveawayId);
  if (timer) {
    clearTimeout(timer);
    endTimers.delete(giveawayId);
  }
}

/**
 * @param {import('discord.js').Client} client
 */
export function restoreActiveGiveawayTimers(client) {
  for (const giveaway of Object.values(loadGiveawayData().giveaways)) {
    if (giveaway.ended) continue;
    scheduleGiveawayEnd(client, giveaway.id);
    // Entries made just before the restart, and giveaways posted in an older format.
    queueGiveawayRefresh(client, giveaway.id);
  }
  logConsole('giveaway', 'Aktyvūs giveaway timeriai atkurti.');
}

/**
 * Checks what came from the slash command or the panel. Returns the clean input, or `{ error }`.
 * @param {import('discord.js').Guild} guild
 * @param {Record<string, unknown>} raw
 */
export function parseGiveawayInput(guild, raw) {
  const text = (value, max) => String(value ?? '').trim().slice(0, max);
  const title = text(raw.title, 240);
  const reward = text(raw.reward, 1000);
  if (!title) return { error: 'Įrašyk pavadinimą.' };
  if (!reward) return { error: 'Įrašyk dovaną.' };

  const winnerCount = Number(raw.winnerCount);
  if (!Number.isInteger(winnerCount) || winnerCount < 1 || winnerCount > 20) {
    return { error: 'Laimėtojų skaičius turi būti nuo 1 iki 20.' };
  }
  const end = validateEndsAt(Number(raw.endsAt));
  if ('error' in end) return end;

  const imageUrl = text(raw.imageUrl, 4000) || null;
  if (imageUrl && (!URL.canParse(imageUrl) || !/^https?:$/.test(new URL(imageUrl).protocol) || imageUrl.length > 2048)) {
    return { error: 'Nuotraukos nuoroda turi prasidėti http:// arba https://' };
  }
  const channel = guild.channels.cache.get(String(raw.channelId ?? ''));
  if (channel?.type !== ChannelType.GuildText && channel?.type !== ChannelType.GuildAnnouncement) {
    return { error: 'Pasirink teksto kanalą.' };
  }
  const requiredLevel = raw.requiredLevel ? Number(raw.requiredLevel) : null;
  if (requiredLevel !== null && (!Number.isInteger(requiredLevel) || requiredLevel < 1 || requiredLevel > 9999)) {
    return { error: 'Lygis turi būti nuo 1 iki 9999.' };
  }
  const requiredRoleId = text(raw.requiredRoleId, 30) || null;
  if (requiredRoleId && !guild.roles.cache.has(requiredRoleId)) return { error: 'Tokios rolės serveryje nėra.' };
  let ping = text(raw.ping, 30);
  if (ping === guild.id) ping = 'everyone';
  if (ping && ping !== 'everyone' && !guild.roles.cache.has(ping)) return { error: 'Tokios rolės serveryje nėra.' };

  return {
    input: {
      title,
      reward,
      description: text(raw.description, 2000),
      winnerCount,
      endsAt: end.endsAt,
      imageUrl,
      requiredRoleId: requiredRoleId === guild.id ? null : requiredRoleId,
      requiredLevel,
      ping,
    },
    channel,
  };
}

/**
 * @param {import('discord.js').Client} client
 * @param {string} hostId
 * @param {import('discord.js').TextChannel} channel
 * @param {NonNullable<ReturnType<typeof parseGiveawayInput>['input']>} input
 * @returns {Promise<{ record: GiveawayRecord } | { error: string }>}
 */
export async function createGiveaway(client, hostId, channel, input) {
  const record = {
    ...input,
    id: `${Date.now()}${randomInt(1000)}`,
    messageId: '',
    channelId: channel.id,
    hostId,
    entries: [],
    ended: false,
    winners: [],
  };
  if (input.imageUrl) {
    try {
      await saveGiveawayImage(record.id, input.imageUrl);
    } catch {
      return { error: 'Nepavyko atsisiųsti nuotraukos. Reikia tiesioginės nuorodos į PNG, JPG, GIF arba WebP iki 10 MB.' };
    }
  }

  try {
    const msg = await channel.send(await buildGiveawayMessage(record, channel.guild));
    record.messageId = msg.id;
  } catch (e) {
    deleteGiveawayImage(record.id);
    logError('giveaway', 'Nepavyko paskelbti giveaway', e);
    return { error: `Nepavyko paskelbti kanale #${channel.name}. Patikrink, ar botas gali ten rašyti ir kelti failus.` };
  }
  saveGiveaway(record);
  scheduleGiveawayEnd(client, record.id);

  logInfo('giveaway', `<@${hostId}> sukūrė giveaway **${record.title}** → <#${channel.id}>`);
  return { record };
}

/**
 * @param {Date} date
 * @param {number} months
 */
function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d.getTime();
}

/**
 * @param {number} endsAt
 * @returns {{ endsAt: number } | { error: string }}
 */
function validateEndsAt(endsAt) {
  if (Number.isNaN(endsAt)) {
    return { error: 'Nepavyko suprasti datos.' };
  }
  const minEnd = Date.now() + 60_000;
  const maxEnd = Date.now() + 365 * 24 * 60 * 60 * 1000;
  if (endsAt < minEnd) {
    return { error: 'Pabaiga turi būti bent po 1 minutės.' };
  }
  if (endsAt > maxEnd) {
    return { error: 'Pabaiga negali būti vėliau nei po 1 metų.' };
  }
  return { endsAt };
}

/**
 * min | 2d | 1m (mėnuo) | 2026-07-15 20:00 | 15.07.2026 20:00 | 60 (minutės)
 * @param {string} raw
 * @returns {{ endsAt: number } | { error: string }}
 */
export function parseGiveawayEndTime(raw) {
  const input = raw?.trim();
  if (!input) return { error: 'Trukmė arba data negali būti tuščia.' };

  let match = input.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (match) {
    const endsAt = new Date(
      +match[1],
      +match[2] - 1,
      +match[3],
      match[4] != null ? +match[4] : 23,
      match[5] != null ? +match[5] : 59,
      match[6] != null ? +match[6] : 0,
    ).getTime();
    return validateEndsAt(endsAt);
  }

  match = input.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ T](\d{1,2}):(\d{2}))?$/);
  if (match) {
    const endsAt = new Date(
      +match[3],
      +match[2] - 1,
      +match[1],
      match[4] != null ? +match[4] : 23,
      match[5] != null ? +match[5] : 59,
      0,
    ).getTime();
    return validateEndsAt(endsAt);
  }

  match = input.match(/^(\d+)\s*(?:min|mins|minutė|minutės|minutėms)$/i);
  if (match) {
    return validateEndsAt(Date.now() + +match[1] * 60_000);
  }

  match = input.match(/^(\d+)\s*h(?:val|ours)?$/i);
  if (match) {
    return validateEndsAt(Date.now() + +match[1] * 3_600_000);
  }

  match = input.match(/^(\d+)\s*d(?:ienos|ienų|ieną)?$/i);
  if (match) {
    return validateEndsAt(Date.now() + +match[1] * 86_400_000);
  }

  match = input.match(/^(\d+)\s*w(?:eeks|k)?$/i);
  if (match) {
    return validateEndsAt(Date.now() + +match[1] * 7 * 86_400_000);
  }

  match = input.match(/^(\d+)\s*m(?:ėn|enesio|ėnesių)?$/i);
  if (match) {
    return validateEndsAt(addMonths(new Date(), +match[1]));
  }

  if (/^\d+$/.test(input)) {
    return validateEndsAt(Date.now() + +input * 60_000);
  }

  return {
    error:
      'Formatas: `1min`, `2d`, `1m` (mėnuo), `2026-07-15 20:00` arba `15.07.2026 20:00`.',
  };
}
