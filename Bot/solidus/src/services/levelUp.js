import { AttachmentBuilder } from 'discord.js';
import { loadModules } from '../modules/settings.js';
import { guildChannel } from '../utils/guildChannel.js';
import { LEVEL_MILESTONE } from '../constants.js';
import { isLevelMilestoneLevel } from '../utils/levelUpImage.js';
import { buildLevelUpCard } from '../utils/lygisImage.js';
import { grantLevelRole } from './levelRoles.js';
import { logConsole, logError } from '../utils/logger.js';
import { v2Image } from '../utils/v2.js';

/**
 * @param {number} level
 * @param {boolean} [milestone]
 */
function resolveLevelUpLayout(level, milestone = isLevelMilestoneLevel(level)) {
  return milestone ? 'center' : 'compact';
}

/**
 * @param {import('discord.js').Client} client
 * @param {import('discord.js').GuildMember} member
 * @param {number} level
 * @param {{ milestone?: boolean }} [opts]
 */
export async function announceLevelUp(client, member, level, opts = {}) {
  if (level < 1) return;

  const milestone = opts.milestone ?? isLevelMilestoneLevel(level);

  if (milestone) {
    await grantLevelRole(member, level);
  }

  try {
    const channelId = loadModules(member.guild.id).levels.channelId;
    if (!channelId) return;
    const channel = await guildChannel(member.guild, channelId);
    if (!channel?.isTextBased()) {
      logError('xp', 'Level-up kanalas nerastas arba ne tekstinis.');
      return;
    }

    const layout = resolveLevelUpLayout(level, milestone);
    const buffer = await buildLevelUpCard(member, level, layout);
    const attachment = new AttachmentBuilder(buffer, { name: 'lygis-pasiektas.png' });

    await channel.send(v2Image(attachment));
    logConsole('xp', `Level-up ${level} (${layout}): ${member.user.tag} → <#${channel.id}>`);
  } catch (e) {
    logError('xp', 'Nepavyko išsiųsti level-up pranešimo', e);
  }
}

export { LEVEL_MILESTONE };
