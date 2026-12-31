import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { loadModules } from '../modules/settings.js';
import {
  createGiveaway,
  endGiveaway,
  parseGiveawayEndTime,
  parseGiveawayInput,
  rerollWinner,
} from '../services/giveaway.js';
import { findWinner, getGiveawayByMessageId } from '../utils/giveawayStore.js';
import { isModerator } from '../utils/modCheck.js';
import { logError } from '../utils/logger.js';

export const giveawayCommand = new SlashCommandBuilder()
  .setName('giveaway')
  .setDescription('Giveaway valdymas')
  .addSubcommand((sub) =>
    sub
      .setName('create')
      .setDescription('Sukurti giveaway')
      .addStringOption((opt) =>
        opt.setName('pavadinimas').setDescription('Giveaway pavadinimas').setRequired(true).setMaxLength(240),
      )
      .addStringOption((opt) =>
        opt.setName('dovana').setDescription('Ką galima laimėti').setRequired(true).setMaxLength(1000),
      )
      .addStringOption((opt) =>
        opt.setName('trukme').setDescription('Pvz. 30min, 1h, 2d, 1w arba 2027-01-15 20:00').setRequired(true),
      )
      .addIntegerOption((opt) =>
        opt.setName('laimetojai').setDescription('Kiek laimėtojų (numatyta: 1)').setMinValue(1).setMaxValue(20),
      )
      .addStringOption((opt) => opt.setName('aprasymas').setDescription('Papildomas tekstas').setMaxLength(2000))
      .addStringOption((opt) =>
        opt.setName('nuotrauka').setDescription('Nuotraukos nuoroda (tuščia = Solidus kortelė)'),
      )
      .addRoleOption((opt) => opt.setName('role').setDescription('Rolė, kurią turi turėti dalyviai'))
      .addIntegerOption((opt) =>
        opt.setName('lygis').setDescription('Mažiausias lygis, nuo kurio galima dalyvauti').setMinValue(1).setMaxValue(9999),
      )
      .addRoleOption((opt) => opt.setName('pamineti').setDescription('Ką paminėti (numatyta: @everyone)')),
  )
  .addSubcommand((sub) =>
    sub
      .setName('end')
      .setDescription('Baigti giveaway anksčiau')
      .addStringOption((opt) =>
        opt
          .setName('zinute')
          .setDescription('Giveaway žinutės ID (dešiniuoju ant žinutės → Copy ID)')
          .setRequired(true),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName('reroll')
      .setDescription('Pakeisti vieną laimėtoją nauju (kiti lieka)')
      .addStringOption((opt) =>
        opt
          .setName('zinute')
          .setDescription('Laimėtojo žinutės ID (dešiniuoju ant žinutės → Copy ID)')
          .setRequired(true),
      ),
  );

/** By message ID, but only from the server the command was used in. */
function findGiveaway(interaction) {
  const giveaway = getGiveawayByMessageId(interaction.options.getString('zinute', true).trim());
  return giveaway && interaction.guild.channels.cache.has(giveaway.channelId) ? giveaway : null;
}

/** @type {import('discord.js').ChatInputCommandInteraction} */
export async function executeGiveaway(interaction) {
  const sub = interaction.options.getSubcommand();

  if (sub === 'create') {
    if (!interaction.member || !isModerator(interaction.member)) {
      await interaction.reply({
        content: 'Neturi teisių kurti giveaway.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const { options, guild } = interaction;
    const end = parseGiveawayEndTime(options.getString('trukme', true));
    const parsed =
      'error' in end
        ? end
        : parseGiveawayInput(guild, {
            title: options.getString('pavadinimas', true),
            reward: options.getString('dovana', true),
            description: options.getString('aprasymas'),
            winnerCount: options.getInteger('laimetojai') ?? 1,
            endsAt: end.endsAt,
            imageUrl: options.getString('nuotrauka'),
            requiredRoleId: options.getRole('role')?.id,
            requiredLevel: options.getInteger('lygis'),
            ping: options.getRole('pamineti')?.id ?? 'everyone',
            channelId: loadModules(guild.id).giveaway.channelId || interaction.channelId,
          });
    if ('error' in parsed) {
      await interaction.reply({ content: parsed.error, flags: MessageFlags.Ephemeral });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const created = await createGiveaway(interaction.client, interaction.user.id, parsed.channel, parsed.input);
    if ('error' in created) {
      await interaction.editReply({ content: created.error });
      return;
    }
    const { channelId, messageId } = created.record;
    await interaction.editReply({
      content: `Giveaway sukurtas: https://discord.com/channels/${guild.id}/${channelId}/${messageId}`,
    });
    return;
  }

  if (sub === 'end') {
    if (!interaction.member || !isModerator(interaction.member)) {
      await interaction.reply({
        content: 'Neturi teisių baigti giveaway.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const giveaway = findGiveaway(interaction);

    if (!giveaway) {
      await interaction.reply({
        content: 'Giveaway pagal šį žinutės ID nerastas.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (giveaway.ended) {
      await interaction.reply({
        content: 'Šis giveaway jau baigtas.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      await endGiveaway(interaction.client, giveaway.id);
      await interaction.editReply({ content: 'Giveaway baigtas ir laimėtojai išrinkti.' });
    } catch (e) {
      logError('giveaway', 'Nepavyko baigti giveaway', e);
      await interaction.editReply({ content: 'Nepavyko baigti giveaway.' });
    }
    return;
  }

  if (sub === 'reroll') {
    if (!interaction.member || !isModerator(interaction.member)) {
      await interaction.reply({
        content: 'Neturi teisių reroll giveaway.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const found = findWinner('postId', interaction.options.getString('zinute', true).trim());
    if (!found || !interaction.guild.channels.cache.has(found.giveaway.channelId)) {
      await interaction.reply({
        content: 'Laimėtojo žinutė su tokiu ID nerasta. Reikia žinutės „tu laimėjai“, o ne paties giveaway ID.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const result = await rerollWinner(interaction.client, found.giveaway.id, found.winner.userId);
    await interaction.editReply({
      content:
        'error' in result
          ? result.error
          : `<@${found.winner.userId}> pakeistas. Naujas laimėtojas: <@${result.newId}>.`,
    });
  }
}
