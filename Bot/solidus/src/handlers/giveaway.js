import { ActionRowBuilder, MessageFlags, OverwriteType, UserSelectMenuBuilder } from 'discord.js';
import {
  GIVEAWAY_ADD_ID,
  GIVEAWAY_CLOSE_ID,
  GIVEAWAY_ENTER_PREFIX,
  queueGiveawayRefresh,
} from '../services/giveaway.js';
import { getUserRecord } from '../services/xp.js';
import { findWinner, getGiveaway, mutateGiveaway } from '../utils/giveawayStore.js';
import { isAdminOrModerator } from '../utils/modCheck.js';
import { logError } from '../utils/logger.js';
import { v2 } from '../utils/v2.js';

const CLOSE_DELAY_MS = 5000;

const reply = (interaction, content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });

/**
 * @param {import('discord.js').Client} client
 */
export function registerGiveaway(client) {
  client.on('interactionCreate', async (interaction) => {
    if (!interaction.guild || !(interaction.isButton() || interaction.isUserSelectMenu())) return;
    const { customId } = interaction;
    try {
      if (customId.startsWith(GIVEAWAY_ENTER_PREFIX)) await enter(interaction);
      else if (customId === GIVEAWAY_CLOSE_ID) await closePrizeChannel(interaction);
      else if (customId === GIVEAWAY_ADD_ID) await addToPrizeChannel(interaction);
    } catch (e) {
      logError('giveaway', 'Giveaway interakcijos klaida', e);
      const say = interaction.deferred || interaction.replied ? 'followUp' : 'reply';
      await interaction[say]({ content: 'Įvyko klaida.', flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  });
}

/** @param {import('discord.js').ButtonInteraction} interaction */
async function enter(interaction) {
  const { user, guild, member } = interaction;
  const giveaway = getGiveaway(interaction.customId.slice(GIVEAWAY_ENTER_PREFIX.length));
  if (!giveaway) return reply(interaction, 'Šis giveaway nebegalioja.');
  if (giveaway.ended || Date.now() >= giveaway.endsAt) return reply(interaction, 'Šis giveaway jau baigėsi.');
  if (giveaway.entries.includes(user.id)) return reply(interaction, 'Tu jau dalyvauji šiame giveaway.');
  if (giveaway.requiredRoleId && !member.roles.cache.has(giveaway.requiredRoleId)) {
    return reply(interaction, `Kad dalyvautum, reikia rolės <@&${giveaway.requiredRoleId}>.`);
  }
  if (giveaway.requiredLevel) {
    const { level } = getUserRecord(guild.id, user.id);
    if (level < giveaway.requiredLevel) {
      return reply(interaction, `Reikia bent **${giveaway.requiredLevel}** lygio. Tavo lygis: **${level}**.`);
    }
  }
  mutateGiveaway(giveaway.id, (g) => {
    g.entries.push(user.id);
  });
  queueGiveawayRefresh(interaction.client, giveaway.id);
  return reply(interaction, 'Dalyvauji giveaway. Sėkmės!');
}

/** Staff only, and only in a channel the bot opened for a winner. */
async function allowed(interaction) {
  if (!isAdminOrModerator(interaction.member)) {
    await reply(interaction, 'Tai gali tik administracija.');
    return false;
  }
  if (!findWinner('prizeChannelId', interaction.channelId)) {
    await reply(interaction, 'Tai veikia tik prizų kanaluose.');
    return false;
  }
  return true;
}

async function closePrizeChannel(interaction) {
  if (!(await allowed(interaction))) return;
  await interaction.reply({ content: `Kanalą uždaro ${interaction.user}. Jis bus ištrintas po 5 sekundžių.` });
  setTimeout(() => {
    interaction.channel
      .delete(`Prizo kanalą uždarė ${interaction.user.tag}`)
      .catch((e) => logError('giveaway', 'Nepavyko ištrinti prizo kanalo', e));
  }, CLOSE_DELAY_MS);
}

/** The button opens a member picker; picking someone gives them access. */
async function addToPrizeChannel(interaction) {
  if (!(await allowed(interaction))) return;
  if (interaction.isButton()) {
    await interaction.reply({
      content: 'Pasirink, ką pridėti prie šio kanalo:',
      components: [
        new ActionRowBuilder().addComponents(
          new UserSelectMenuBuilder().setCustomId(GIVEAWAY_ADD_ID).setPlaceholder('Pasirink narį').setMaxValues(5),
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  const { channel, user, values } = interaction;
  await interaction.deferUpdate();
  for (const id of values) {
    await channel.permissionOverwrites.edit(
      id,
      { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true },
      { type: OverwriteType.Member },
    );
  }
  const added = values.map((id) => `<@${id}>`).join(', ');
  await interaction.editReply({ content: `Pridėta: ${added}` });
  await channel.send(v2([`${user} pridėjo ${added} prie kanalo.`], { allowedMentions: { parse: [], users: values } }));
}
