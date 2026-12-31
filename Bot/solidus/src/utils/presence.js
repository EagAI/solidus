import { ActivityType } from 'discord.js';
import { logError } from '../utils/logger.js';

const plural = new Intl.PluralRules('lt');
const FORMS = { one: 'serverį', few: 'serverius', many: 'serverių', other: 'serverių' };

/** @param {number} count */
export function presenceText(count) {
  return `Prižiūriu ${count} ${FORMS[plural.select(count)]}`;
}

/**
 * @param {import('discord.js').Client} client
 */
export async function updateServerPresence(client) {
  await client.user.setPresence({
    activities: [{ name: presenceText(client.guilds.cache.size), type: ActivityType.Custom }],
    status: 'online',
  });
}

/**
 * @param {import('discord.js').Client} client
 */
export function registerServerPresence(client) {
  for (const event of ['guildCreate', 'guildDelete']) {
    client.on(event, () => {
      updateServerPresence(client).catch((e) => logError('presence', 'Nepavyko atnaujinti statuso', e));
    });
  }
}
