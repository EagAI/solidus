import { guildChannel } from '../utils/guildChannel.js';
import { restoreMemberRoles } from '../services/roleMemory.js';
import { buildEntrancePayload } from '../utils/entranceStyles.js';
import { loadModules } from '../modules/settings.js';
import { logConsole, logError, logWarn } from '../utils/logger.js';

/**
 * @param {import('discord.js').GuildMember} member
 */
async function ensureNarysRole(member) {
  const { enabled, roleId } = loadModules(member.guild.id).autorole;
  if (!enabled || !roleId) return false;
  const role = await member.guild.roles.fetch(roleId).catch(() => null);
  if (!role) {
    logWarn('memberJoin', 'Narys rolė nerasta.');
    return false;
  }
  if (member.roles.cache.has(roleId)) return false;
  await member.roles.add(role, 'Automatiškai prisijungus prie serverio');
  return true;
}

/**
 * @param {import('discord.js').Client} client
 * @param {import('discord.js').GuildMember} member
 */
async function sendWelcomeBanner(client, member) {
  const modules = loadModules(member.guild.id);
  if (!modules.entrance.enabled || !modules.entrance.channelId) return;

  const channel = await guildChannel(member.guild, modules.entrance.channelId);
  if (!channel?.isTextBased()) {
    logWarn('memberJoin', 'Sveikinimo kanalas nerastas.');
    return;
  }

  await channel.send(await buildEntrancePayload(member, modules.entrance));
  logConsole(
    'memberJoin',
    `**${member.user.tag}**\n<@${member.id}>\n\nSveikinimas (${modules.entrance.style}) → <#${channel.id}>`,
  );
}

/**
 * @param {import('discord.js').Client} client
 */
export function registerMemberJoin(client) {
  client.on('guildMemberAdd', async (member) => {
    if (member.user.bot) return;

    try {
      const restoreResult = loadModules(member.guild.id).roleMemory.enabled
        ? await restoreMemberRoles(member)
        : null;

      if (restoreResult?.hadSave) {
        const addedNarys = await ensureNarysRole(member);
        const restoredCount = restoreResult.restored.length;
        const note =
          restoreResult.skipped.length > 0
            ? `\n• Nepavyko atkurti: ${restoreResult.skipped.length} (rolė neegzistuoja arba per aukšta botui)`
            : '';

        logConsole(
          'memberJoin',
          `**${member.user.tag}** grįžo\n<@${member.id}>\n\n• Atkurtos rolės: **${restoredCount}**${addedNarys ? '\n• Suteikta **Narys**' : ''}${note}`,
        );
        return;
      }

      const addedNarys = await ensureNarysRole(member);
      if (addedNarys) {
        logConsole(
          'memberJoin',
          `**${member.user.tag}**\n<@${member.id}>\n\nSuteikta rolė **Narys**.`,
        );
      }
    } catch (e) {
      logError('memberJoin', 'Nepavyko apdoroti prisijungimo (rolės)', e);
    }

    try {
      await sendWelcomeBanner(client, member);
    } catch (e) {
      logError('memberJoin', 'Nepavyko išsiųsti sveikinimo', e);
    }
  });
}
