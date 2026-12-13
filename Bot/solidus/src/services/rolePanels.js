import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder } from 'discord.js';
import { insertSql, queryAll, queryOne, runSql } from '../db/database.js';

export const ROLE_BUTTON_PREFIX = 'role_toggle:';
export const MAX_PANEL_ROLES = 25;

const CUSTOM_EMOJI = /^<a?:\w{2,32}:\d{17,20}>$/;
const UNICODE_EMOJI = /^[\p{Extended_Pictographic}\p{Emoji_Component}‍️]{1,16}$/u;

function mapPanel(row) {
  return {
    id: Number(row.id),
    title: String(row.title),
    description: String(row.description),
    channelId: String(row.channel_id),
    messageId: String(row.message_id),
    roles: JSON.parse(String(row.roles || '[]')),
  };
}

export function listRolePanels(guildId) {
  return queryAll('SELECT * FROM role_panels WHERE guild_id = ? ORDER BY id', [guildId]).map(mapPanel);
}

export function getRolePanel(guildId, id) {
  const row = queryOne('SELECT * FROM role_panels WHERE id = ? AND guild_id = ?', [Number(id), guildId]);
  return row ? mapPanel(row) : null;
}

/** @returns {number} new panel id */
export function createRolePanel(guildId, p) {
  return insertSql(
    'INSERT INTO role_panels (guild_id, title, description, channel_id, roles) VALUES (?, ?, ?, ?, ?)',
    [guildId, p.title, p.description, p.channelId, JSON.stringify(p.roles)],
  );
}

export function updateRolePanel(guildId, id, p) {
  if (!getRolePanel(guildId, id)) return false;
  runSql('UPDATE role_panels SET title = ?, description = ?, channel_id = ?, roles = ? WHERE id = ? AND guild_id = ?', [
    p.title,
    p.description,
    p.channelId,
    JSON.stringify(p.roles),
    Number(id),
    guildId,
  ]);
  return true;
}

export function deleteRolePanel(guildId, id) {
  if (!getRolePanel(guildId, id)) return false;
  runSql('DELETE FROM role_panels WHERE id = ? AND guild_id = ?', [Number(id), guildId]);
  return true;
}

/** Lithuanian reason the bot can't hand out this role, or null if it can. */
export function roleProblem(guild, role) {
  if (!role || role.id === guild.id) return 'Rolė nerasta.';
  if (role.managed) return `Rolę „${role.name}“ valdo integracija, jos uždėti negalima.`;
  const top = guild.members.me?.roles.highest;
  if (!top || role.position >= top.position) {
    return `Rolė „${role.name}“ yra aukščiau už boto rolę. Perkelk boto rolę aukščiau serverio nustatymuose.`;
  }
  return null;
}

/**
 * Checks panel input from the website.
 * @returns {{ panel?: { title: string, description: string, channelId: string, roles: { roleId: string, label: string, emoji: string }[] }, error?: string }}
 */
export function validateRolePanel(guild, body) {
  const title = String(body?.title ?? '').trim();
  const description = String(body?.description ?? '').trim();
  const channelId = String(body?.channelId ?? '');
  if (!title || title.length > 256) return { error: 'Antraštė privaloma (iki 256 simbolių).' };
  if (description.length > 2000) return { error: 'Aprašymas per ilgas (iki 2000 simbolių).' };
  if (channelId) {
    const channel = guild.channels.cache.get(channelId);
    if (!channel || channel.type !== ChannelType.GuildText) return { error: 'Pasirink teksto kanalą.' };
  }
  if (!Array.isArray(body?.roles) || !body.roles.length) return { error: 'Pridėk bent vieną rolę.' };
  if (body.roles.length > MAX_PANEL_ROLES) return { error: `Daugiausia ${MAX_PANEL_ROLES} rolės.` };

  const roles = [];
  for (const item of body.roles) {
    const roleId = String(item?.roleId ?? '');
    const role = guild.roles.cache.get(roleId);
    const problem = roleProblem(guild, role);
    if (problem) return { error: problem };
    if (roles.some((r) => r.roleId === roleId)) return { error: `Rolė „${role.name}“ pridėta du kartus.` };
    const label = String(item?.label ?? '').trim() || role.name;
    if (label.length > 80) return { error: 'Mygtuko tekstas per ilgas (iki 80 simbolių).' };
    const emoji = String(item?.emoji ?? '').trim();
    if (emoji && !CUSTOM_EMOJI.test(emoji) && !UNICODE_EMOJI.test(emoji)) {
      return { error: `Netinkamas emoji „${emoji.slice(0, 20)}“.` };
    }
    roles.push({ roleId, label, emoji });
  }
  return { panel: { title, description, channelId, roles } };
}

export function rolePanelPayload(panel) {
  const embed = new EmbedBuilder().setTitle(panel.title).setColor(0x6b4eff);
  if (panel.description) embed.setDescription(panel.description);
  const buttons = panel.roles.map((r) => {
    const button = new ButtonBuilder()
      .setCustomId(`${ROLE_BUTTON_PREFIX}${panel.id}:${r.roleId}`)
      .setLabel(r.label)
      .setStyle(ButtonStyle.Secondary);
    if (r.emoji) button.setEmoji(r.emoji);
    return button;
  });
  const rows = [];
  for (let i = 0; i < buttons.length; i += 5) {
    rows.push(new ActionRowBuilder().addComponents(buttons.slice(i, i + 5)));
  }
  return { embeds: [embed], components: rows };
}

/** Edits the posted message if it still exists, else sends a new one and remembers its id. */
export async function postRolePanel(guild, panel) {
  const channel = guild.channels.cache.get(panel.channelId);
  if (!channel || channel.type !== ChannelType.GuildText) throw new Error('Pasirink teksto kanalą.');
  const payload = rolePanelPayload(panel);
  if (panel.messageId) {
    const old = await channel.messages.fetch(panel.messageId).catch(() => null);
    if (old) {
      await old.edit(payload);
      return;
    }
  }
  const message = await channel.send(payload);
  runSql('UPDATE role_panels SET message_id = ? WHERE id = ?', [message.id, panel.id]);
}

/** Button click: toggle the role on the member. */
export async function toggleRoleFromButton(interaction) {
  const [panelId, roleId] = interaction.customId.slice(ROLE_BUTTON_PREFIX.length).split(':');
  const panel = getRolePanel(interaction.guildId, panelId);
  if (!panel?.roles.some((r) => r.roleId === roleId)) {
    await interaction.reply({ content: 'Šio mygtuko rolė nebėra panelėje.', ephemeral: true });
    return;
  }
  const role = interaction.guild.roles.cache.get(roleId);
  const problem = roleProblem(interaction.guild, role);
  if (problem) {
    await interaction.reply({ content: problem, ephemeral: true });
    return;
  }
  const member = interaction.member;
  const has = member.roles.cache.has(roleId);
  try {
    if (has) await member.roles.remove(roleId, 'Rolių mygtukas');
    else await member.roles.add(roleId, 'Rolių mygtukas');
  } catch (err) {
    const content = err?.code === 50013 ? 'Botas neturi teisės keisti rolių.' : 'Nepavyko pakeisti rolės.';
    await interaction.reply({ content, ephemeral: true });
    return;
  }
  await interaction.reply({
    content: has ? `Rolė **${role.name}** nuimta.` : `Rolė **${role.name}** uždėta.`,
    ephemeral: true,
  });
}
