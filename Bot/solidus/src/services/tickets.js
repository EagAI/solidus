import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
} from 'discord.js';
import { insertSql, queryOne, runSql } from '../db/database.js';
import { idList, loadModules, saveModules } from '../modules/settings.js';
import { isAdminOrModerator } from '../utils/modCheck.js';
import { v2 } from '../utils/v2.js';

function staffRoleIds(guildId) {
  const modules = loadModules(guildId);
  const fromPanel = idList(modules.tickets.staffRoleIds);
  return fromPanel.length ? fromPanel : idList(modules.moderation.modRoleIds);
}

export function ticketPanelPayload(guildId) {
  const tickets = loadModules(guildId).tickets;

  // One button per ticket category (Discord allows 5 rows × 5 buttons).
  const buttons = (tickets.subcategories || []).slice(0, 25).map((item) =>
    new ButtonBuilder()
      .setCustomId(`${TICKET_OPEN_PREFIX}${item.id}`.slice(0, 100))
      .setLabel(item.name.slice(0, 80) || 'Atidaryti tiketą')
      .setStyle(ButtonStyle.Primary),
  );
  if (!buttons.length) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId(TICKET_OPEN_PREFIX)
        .setLabel('Atidaryti tiketą')
        .setStyle(ButtonStyle.Primary),
    );
  }
  const rows = [];
  for (let i = 0; i < buttons.length; i += 5) {
    rows.push(new ActionRowBuilder().addComponents(buttons.slice(i, i + 5)));
  }
  return v2([`## ${tickets.title || 'Pagalba'}`, tickets.description || 'Pasirinkite kategoriją.', ...rows], {
    color: 0x6b4eff,
  });
}

export const TICKET_OPEN_PREFIX = 'ticket_open:';

/** Panel button "Siųsti tiketų panelę": post the open-ticket message into a text channel. */
export async function sendTicketPanel(guild, channelId) {
  const channel = guild.channels.cache.get(channelId);
  if (!channel?.isTextBased() || channel.type !== ChannelType.GuildText) {
    throw new Error('Pasirink teksto kanalą.');
  }
  await channel.send(ticketPanelPayload(guild.id));
}

/**
 * First-time setup from the panel: a "Tickets" category for new tickets, and a channel with the
 * open-ticket message inside `parentId`. All or nothing: a failure removes what was created.
 * @param {import('discord.js').Guild} guild
 * @param {string} parentId Existing category for the channel, or '' for none
 */
export async function setupTickets(guild, parentId) {
  if (parentId && guild.channels.cache.get(parentId)?.type !== ChannelType.GuildCategory) {
    throw new Error('Tokios kategorijos serveryje nėra.');
  }
  const created = [];
  try {
    const category = await guild.channels.create({ name: 'Tickets', type: ChannelType.GuildCategory });
    created.push(category);
    const channel = await guild.channels.create({
      name: 'tiketai',
      type: ChannelType.GuildText,
      parent: parentId || null,
    });
    created.push(channel);
    await channel.send(ticketPanelPayload(guild.id));
    const { tickets } = loadModules(guild.id);
    return saveModules(
      { tickets: { ...tickets, enabled: true, categoryId: category.id, panelChannelId: channel.id } },
      guild.id,
    );
  } catch (err) {
    for (const item of created) await item.delete('Tiketų paruošimas nepavyko').catch(() => {});
    throw err;
  }
}

export async function openTicket(interaction, categoryId) {
  const tickets = loadModules(interaction.guildId).tickets;
  if (!tickets.enabled) {
    await interaction.reply({ content: 'Tiketai išjungti panelėje.', ephemeral: true });
    return;
  }

  const category = tickets.subcategories.find((item) => item.id === categoryId);
  const existing = queryOne(
    `SELECT channel_id FROM support_tickets WHERE guild_id = ? AND opener_id = ? AND status = 'open'`,
    [interaction.guildId, interaction.user.id],
  );
  if (existing?.channel_id) {
    await interaction.reply({
      content: `Jau turite atvirą tiketą: <#${existing.channel_id}>`,
      ephemeral: true,
    });
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  const overwrites = [
    { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: interaction.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
  ];
  for (const roleId of staffRoleIds(interaction.guildId)) {
    overwrites.push({
      id: roleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageMessages,
      ],
    });
  }

  const channel = await interaction.guild.channels.create({
    name: `ticket-${interaction.user.username}`.slice(0, 90).toLowerCase(),
    type: ChannelType.GuildText,
    parent: tickets.categoryId || null,
    permissionOverwrites: overwrites,
  });

  const now = Date.now();
  const ticketId = insertSql(
    `INSERT INTO support_tickets (guild_id, channel_id, opener_id, opener_name, category, status, opened_at)
     VALUES (?, ?, ?, ?, ?, 'open', ?)`,
    [
      interaction.guild.id,
      channel.id,
      interaction.user.id,
      interaction.user.username,
      category?.name || 'Bendra',
      now,
    ],
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket_close').setLabel('Uždaryti').setStyle(ButtonStyle.Danger),
  );

  const sent = await channel.send(
    v2(['## Naujas tiketas', `**Narys:** ${interaction.user}\n**Kategorija:** ${category?.name || 'Bendra'}`, row], {
      color: 0x57f287,
      allowedMentions: { parse: [], users: [interaction.user.id] },
    }),
  );

  logTicketMessage(ticketId, {
    id: interaction.client.user.id,
    username: interaction.client.user.username,
    bot: true,
  }, `Tiketas atidarytas. Kategorija: ${category?.name || 'Bendra'}`, sent.createdTimestamp);

  await interaction.editReply({ content: `Tiketas sukurtas: ${channel}` });
}

export function logTicketMessage(ticketId, author, content, createdAt = Date.now()) {
  if (!ticketId || !content?.trim()) return;
  runSql(
    `INSERT INTO support_ticket_messages (ticket_id, author_id, author_name, author_bot, content, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [ticketId, author.id, author.username, author.bot ? 1 : 0, content.slice(0, 2000), createdAt],
  );
}

export async function closeTicket(interaction) {
  const member = interaction.member;
  const isStaff =
    member &&
    typeof member !== 'string' &&
    (isAdminOrModerator(member) ||
      staffRoleIds(interaction.guildId).some((id) => member.roles.cache.has(id)));
  if (!isStaff) {
    await interaction.reply({ content: 'Tik staff gali uždaryti tiketą.', ephemeral: true });
    return;
  }

  const ticket = queryOne(
    `SELECT * FROM support_tickets WHERE channel_id = ? AND status = 'open'`,
    [interaction.channel.id],
  );
  if (!ticket) {
    await interaction.reply({ content: 'Šis kanalas nėra aktyvus tiketas.', ephemeral: true });
    return;
  }

  await interaction.reply({ content: 'Tiketas uždarytas. Istorija lieka panelėje.' });
  await finishTicket(interaction.guild, ticket, interaction.user);
}

/** Mark closed, log who closed it, delete the channel (the transcript stays in the DB). */
async function finishTicket(guild, ticket, user) {
  const now = Date.now();
  runSql(`UPDATE support_tickets SET status = 'closed', closed_at = ? WHERE id = ?`, [now, ticket.id]);
  logTicketMessage(Number(ticket.id), { id: user.id, username: user.username, bot: false }, 'Tiketas uždarytas.', now);
  const channel = guild.channels.cache.get(String(ticket.channel_id));
  await channel?.delete('Tiketas uždarytas').catch(() => {});
}

function openTicketRow(guildId, ticketId) {
  return queryOne(`SELECT * FROM support_tickets WHERE id = ? AND guild_id = ? AND status = 'open'`, [
    ticketId,
    guildId,
  ]);
}

/** Panel action: close a ticket as the logged-in panel user. Returns false if it isn't open. */
export async function closeTicketFromPanel(guild, ticketId, user) {
  const ticket = openTicketRow(guild.id, ticketId);
  if (!ticket) return false;
  const channel = guild.channels.cache.get(String(ticket.channel_id));
  if (channel?.isTextBased()) {
    await channel.send(v2([`Tiketą uždarė **${user.globalName || user.username}** per Solidus panelę.`])).catch(() => {});
  }
  await finishTicket(guild, ticket, user);
  return true;
}

/** Panel action: mark the panel user as the staff member handling the ticket. */
export async function claimTicketFromPanel(guild, ticketId, user) {
  const ticket = openTicketRow(guild.id, ticketId);
  if (!ticket) return false;
  const name = user.globalName || user.username;
  runSql(`UPDATE support_tickets SET claimed_by_id = ?, claimed_by_name = ? WHERE id = ?`, [user.id, name, ticket.id]);
  const text = `Tiketą perėmė **${name}**.`;
  const channel = guild.channels.cache.get(String(ticket.channel_id));
  if (channel?.isTextBased()) await channel.send(v2([text])).catch(() => {});
  // The messageCreate handler can't log it: a V2 message has no content.
  logTicketMessage(Number(ticket.id), { id: user.id, username: name, bot: false }, text);
  return true;
}

export function findOpenTicketByChannel(channelId) {
  return queryOne(
    `SELECT id FROM support_tickets WHERE channel_id = ? AND status = 'open'`,
    [channelId],
  );
}
