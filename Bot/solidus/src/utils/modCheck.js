import { PermissionFlagsBits } from 'discord.js';
import { idList, loadModules } from '../modules/settings.js';

/**
 * @param {import('discord.js').GuildMember} member
 * @returns {boolean}
 */
export function isModerator(member) {
  if (member.guild.ownerId === member.id) return true;
  const modRoleIds = idList(loadModules(member.guild.id).moderation.modRoleIds);
  // No mod roles set in the panel yet: server admins moderate.
  if (!modRoleIds.length) return member.permissions?.has?.(PermissionFlagsBits.Administrator) === true;
  return modRoleIds.some((roleId) => member.roles.cache.has(roleId));
}

/**
 * Administratorius arba mod rolė.
 * @param {import('discord.js').GuildMember} member
 * @returns {boolean}
 */
export function isAdminOrModerator(member) {
  if (isModerator(member)) return true;
  return member.permissions?.has?.(PermissionFlagsBits.Administrator) === true;
}
