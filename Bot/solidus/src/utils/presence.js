import { ActivityType } from 'discord.js';
import { logError } from '../utils/logger.js';
/**
 * @param {import('discord.js').Client} client
 */
export async function updateMemberPresence(client) {
  const members = client.guilds.cache.reduce((sum, guild) => sum + (guild.memberCount || 0), 0);

  await client.user.setPresence({
    activities: [{ name: `Nariai: ${members}`, type: ActivityType.Watching }],
    status: 'online',
  });
}

/**
 * @param {import('discord.js').Client} client
 */
export function registerMemberPresence(client) {
  client.on('guildMemberAdd', () => {
    updateMemberPresence(client).catch((e) => logError('presence', 'Nepavyko atnaujinti statuso', e));
  });

  client.on('guildMemberRemove', () => {
    updateMemberPresence(client).catch((e) => logError('presence', 'Nepavyko atnaujinti statuso', e));  });
}
