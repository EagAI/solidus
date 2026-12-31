import { MessageFlags } from 'discord.js';
import { isModerator } from '../utils/modCheck.js';
import { formatDurationLt, parseDurationMs } from '../utils/durationParse.js';
import { logError, logInfo } from '../utils/logger.js';
import { v2 } from '../utils/v2.js';
import { addModCase, listModCases, removeWarning } from '../modules/modCasesDb.js';

/**
 * @param {import('discord.js').User} moderator
 * @param {string | null | undefined} customReason
 * @returns {string}
 */
function buildReason(moderator, customReason) {
  const base = `Admin ${moderator.tag}`;
  const extra = customReason?.trim();
  if (!extra) return base.slice(0, 512);
  return `${base}: ${extra}`.slice(0, 512);
}

/**
 * @param {import('discord.js').GuildMember} actor
 * @param {import('discord.js').GuildMember} target
 * @returns {string | null}
 */
function assertCanModerateMember(actor, target) {
  if (target.id === actor.id) {
    return 'Negali moderuoti savęs.';
  }
  if (target.id === target.guild.ownerId) {
    return 'Negali moderuoti serverio savininko.';
  }
  if (isModerator(target) && actor.id !== target.guild.ownerId) {
    return 'Negali moderuoti kito moderatoriaus.';
  }
  if (!target.manageable) {
    return 'Negali moderuoti šio nario (rolės hierarchija arba trūksta bot teisių).';
  }
  return null;
}

/**
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 */
export async function handleAdminBan(interaction) {
  const targetUser = interaction.options.getUser('user', true);
  const reasonText = interaction.options.getString('priezastis');
  const reason = buildReason(interaction.user, reasonText);

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    if (targetMember) {
      const blockReason = assertCanModerateMember(interaction.member, targetMember);
      if (blockReason) {
        await interaction.editReply({ content: blockReason });
        return;
      }
      await targetMember.ban({ reason });
    } else {
      await interaction.guild.bans.create(targetUser.id, { reason });
    }

    addModCase({ guildId: interaction.guildId, user: targetUser, moderator: interaction.user, action: 'ban', reason: reasonText });
    const reasonNote = reasonText?.trim() ? `\n• Priežastis: ${reasonText.trim()}` : '';
    logInfo(
      'admin',
      `**${interaction.user.tag}** užbanino **${targetUser.tag}**\n<@${targetUser.id}>${reasonNote}`,
    );

    await interaction.editReply({
      content: `**${targetUser.tag}** užbanintas.${reasonText?.trim() ? `\nPriežastis: ${reasonText.trim()}` : ''}`,
    });
  } catch (e) {
    logError('admin', 'Ban nepavyko', e);
    await interaction.editReply({
      content: `Nepavyko užbaninti: ${e?.message || e}`,
    });
  }
}

/**
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 */
export async function handleAdminKick(interaction) {
  const targetUser = interaction.options.getUser('user', true);
  const reasonText = interaction.options.getString('priezastis');
  const reason = buildReason(interaction.user, reasonText);

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const targetMember = await interaction.guild.members.fetch(targetUser.id);
    const blockReason = assertCanModerateMember(interaction.member, targetMember);
    if (blockReason) {
      await interaction.editReply({ content: blockReason });
      return;
    }

    await targetMember.kick(reason);
    addModCase({ guildId: interaction.guildId, user: targetUser, moderator: interaction.user, action: 'kick', reason: reasonText });

    const reasonNote = reasonText?.trim() ? `\n• Priežastis: ${reasonText.trim()}` : '';
    logInfo(
      'admin',
      `**${interaction.user.tag}** išmetė **${targetUser.tag}**\n<@${targetUser.id}>${reasonNote}`,
    );

    await interaction.editReply({
      content: `**${targetUser.tag}** išmestas iš serverio.${reasonText?.trim() ? `\nPriežastis: ${reasonText.trim()}` : ''}`,
    });
  } catch (e) {
    if (e?.code === 10007 || e?.message?.includes('Unknown Member')) {
      await interaction.editReply({ content: 'Narys nerastas serveryje.' });
      return;
    }
    logError('admin', 'Kick nepavyko', e);
    await interaction.editReply({
      content: `Nepavyko išmesti: ${e?.message || e}`,
    });
  }
}

const BOMB_TIMEOUT_MS = 10_000;

/**
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 */
export async function handleAdminBomb(interaction) {
  const targetUser = interaction.options.getUser('user', true);
  const reason = buildReason(interaction.user, 'bomb');

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const targetMember = await interaction.guild.members.fetch(targetUser.id);
    const blockReason = assertCanModerateMember(interaction.member, targetMember);
    if (blockReason) {
      await interaction.editReply({ content: blockReason });
      return;
    }

    await targetMember.timeout(BOMB_TIMEOUT_MS, reason);

    const channel = interaction.channel;
    if (channel?.isTextBased() && !channel.isDMBased()) {
      await channel.send(
        v2([`<@${interaction.user.id}> nubombino <@${targetUser.id}>`], {
          allowedMentions: { users: [interaction.user.id, targetUser.id] },
        }),
      );
    }

    logInfo(
      'admin',
      `**${interaction.user.tag}** bomb → **${targetUser.tag}** (10s)\n<@${targetUser.id}>`,
    );

    await interaction.editReply({
      content: `💣 **${targetUser.tag}** nubombintas (10s).`,
    });
  } catch (e) {
    if (e?.code === 10007 || e?.message?.includes('Unknown Member')) {
      await interaction.editReply({ content: 'Narys nerastas serveryje.' });
      return;
    }
    logError('admin', 'Bomb nepavyko', e);
    await interaction.editReply({
      content: `Nepavyko nubombinti: ${e?.message || e}`,
    });
  }
}

/**
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 */
export async function handleAdminTimeout(interaction) {
  const targetUser = interaction.options.getUser('user', true);
  const durationRaw = interaction.options.getString('trukme', true);
  const parsed = parseDurationMs(durationRaw);

  if ('error' in parsed) {
    await interaction.reply({ content: parsed.error, flags: MessageFlags.Ephemeral });
    return;
  }

  const reason = buildReason(interaction.user, null);

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const targetMember = await interaction.guild.members.fetch(targetUser.id);
    const blockReason = assertCanModerateMember(interaction.member, targetMember);
    if (blockReason) {
      await interaction.editReply({ content: blockReason });
      return;
    }

    await targetMember.timeout(parsed.ms, reason);
    addModCase({
      guildId: interaction.guildId,
      user: targetUser,
      moderator: interaction.user,
      action: 'timeout',
      durationMs: parsed.ms,
    });

    const durationLabel = formatDurationLt(parsed.ms);
    logInfo(
      'admin',
      `**${interaction.user.tag}** timeout **${targetUser.tag}** (${durationLabel})\n<@${targetUser.id}>`,
    );

    await interaction.editReply({
      content: `**${targetUser.tag}** gavo laiko limitą **${durationLabel}**.`,
    });
  } catch (e) {
    if (e?.code === 10007 || e?.message?.includes('Unknown Member')) {
      await interaction.editReply({ content: 'Narys nerastas serveryje.' });
      return;
    }
    logError('admin', 'Timeout nepavyko', e);
    await interaction.editReply({
      content: `Nepavyko taikyti laiko limito: ${e?.message || e}`,
    });
  }
}

const ACTION_LABEL = { warn: 'Įspėjimas', timeout: 'Laiko limitas', kick: 'Išmetimas', ban: 'Banas' };

/**
 * /admin warn — records a warning and tries to tell the member by DM.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 */
export async function handleAdminWarn(interaction) {
  const targetUser = interaction.options.getUser('user', true);
  const reasonText = interaction.options.getString('priezastis', true).trim();

  if (targetUser.bot) {
    await interaction.reply({ content: 'Botų įspėti negalima.', flags: MessageFlags.Ephemeral });
    return;
  }
  if (targetUser.id === interaction.user.id) {
    await interaction.reply({ content: 'Negali įspėti savęs.', flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const caseId = addModCase({
    guildId: interaction.guildId,
    user: targetUser,
    moderator: interaction.user,
    action: 'warn',
    reason: reasonText,
  });
  const total = listModCases(interaction.guildId, { userId: targetUser.id, action: 'warn' }).length;

  const dmSent = await targetUser
    .send(v2([`Gavai įspėjimą serveryje **${interaction.guild.name}**.\nPriežastis: ${reasonText}`]))
    .then(() => true)
    .catch(() => false);

  logInfo(
    'admin',
    `**${interaction.user.tag}** įspėjo **${targetUser.tag}** (#${caseId}, viso: ${total})\n<@${targetUser.id}>\n• Priežastis: ${reasonText}`,
  );

  await interaction.editReply({
    content:
      `**${targetUser.tag}** įspėtas (#${caseId}). Iš viso įspėjimų: **${total}**.` +
      (dmSent ? '' : '\nAsmeninės žinutės nusiųsti nepavyko (uždaryti DM).'),
  });
}

/**
 * /admin bylos — the member's moderation history in this server.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 */
export async function handleAdminCases(interaction) {
  const targetUser = interaction.options.getUser('user', true);
  const cases = listModCases(interaction.guildId, { userId: targetUser.id, limit: 15 });

  if (!cases.length) {
    await interaction.reply({
      content: `**${targetUser.tag}** neturi jokių moderavimo įrašų.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const lines = cases.map((c) => {
    const when = `<t:${Math.floor(c.createdAt / 1000)}:d>`;
    const extra = c.durationMs ? ` (${formatDurationLt(c.durationMs)})` : '';
    const reason = c.reason ? ` — ${c.reason}` : '';
    return `\`#${c.id}\` ${when} **${ACTION_LABEL[c.action] ?? c.action}**${extra}${reason} · ${c.modName}`;
  });
  const warns = cases.filter((c) => c.action === 'warn').length;

  await interaction.reply({
    content: `**${targetUser.tag}** bylos (įspėjimų: ${warns}):\n${lines.join('\n')}`.slice(0, 2000),
    flags: MessageFlags.Ephemeral,
  });
}

/**
 * /admin unwarn — removes one warning by its number.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 */
export async function handleAdminUnwarn(interaction) {
  const id = interaction.options.getInteger('id', true);
  const removed = removeWarning(interaction.guildId, id);
  if (removed) logInfo('admin', `**${interaction.user.tag}** pašalino įspėjimą #${id}`);
  await interaction.reply({
    content: removed ? `Įspėjimas #${id} pašalintas.` : `Įspėjimas #${id} šiame serveryje nerastas.`,
    flags: MessageFlags.Ephemeral,
  });
}
