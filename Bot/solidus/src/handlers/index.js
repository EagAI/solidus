import { logError } from '../utils/logger.js';
import { registerVerify, ensureVerifyMessage } from './verify.js';
import { registerMemberJoin } from './memberJoin.js';
import { registerMemberLeave } from './memberLeave.js';
import { registerMessageModeration } from './messageModeration.js';
import { registerMessageEditLog } from './messageEditLog.js';
import { registerMessageDeleteLog } from './messageDeleteLog.js';
import { registerAdminButtons } from './adminButtons.js';
import { registerVoice, registerVoiceButtons } from './voice.js';
import { registerServerPresence, updateServerPresence } from '../utils/presence.js';
import { startYoutubeRssPoll } from '../services/youtubeRss.js';
import { ensureVoiceHub } from '../services/voiceHub.js';
import { registerGiveaway } from './giveaway.js';
import { registerParukom } from './parukom.js';
import { registerTickets } from './tickets.js';
import { registerRolePanels } from './rolePanels.js';
import { registerCommandInteractions, registerSlashCommands } from '../commands/register.js';
import { restoreActiveGiveawayTimers } from '../services/giveaway.js';
import { restoreActiveParukomTimers } from '../services/parukom.js';
import { registerV2Replies } from '../utils/v2.js';
import { registerMessageContentCache } from '../utils/messageContentCache.js';

/**
 * @param {import('discord.js').Client} client
 */
export function registerHandlers(client) {
  // New server invited from the panel → slash commands appear right away.
  client.on('guildCreate', (guild) => {
    registerSlashCommands(client, guild.id).catch((e) => logError('commands', guild.id, e));
    setupGuild(guild);
  });

  registerV2Replies(client); // first: it wraps the reply methods the others use
  registerVerify(client);
  registerMemberJoin(client);
  registerMemberLeave(client);
  registerMessageContentCache(client);
  registerMessageModeration(client);
  registerMessageEditLog(client);
  registerMessageDeleteLog(client);
  registerAdminButtons(client);
  registerVoice(client);
  registerVoiceButtons(client);
  registerServerPresence(client);
  registerGiveaway(client);
  registerParukom(client);
  registerTickets(client);
  registerRolePanels(client);
  registerCommandInteractions(client);
}

/**
 * @param {import('discord.js').Client} client
 */
export async function runAfterReady(client) {
  await safe('commands', () => registerSlashCommands(client));

  for (const guild of client.guilds.cache.values()) await setupGuild(guild);
  await safe('youtube', () => startYoutubeRssPoll(client));
  await safe('giveaway', () => restoreActiveGiveawayTimers(client));
  await safe('parukom', () => restoreActiveParukomTimers(client));
  await safe('presence', () => updateServerPresence(client));
}

/**
 * Posts/finds the things a server's settings need (verify message, voice hub).
 * Runs at startup, when the bot joins a server and after the panel saves settings.
 * @param {import('discord.js').Guild} guild
 */
export async function setupGuild(guild) {
  await safe(`verify ${guild.id}`, () => ensureVerifyMessage(guild));
  await safe(`voice ${guild.id}`, () => ensureVoiceHub(guild));
}

/** One failing feature must not stop the rest of startup. */
async function safe(name, fn) {
  try {
    await fn();
  } catch (e) {
    logError(name, 'Paleidimo klaida', e);
  }
}
