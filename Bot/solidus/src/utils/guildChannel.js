/**
 * A channel of this server only: a settings ID pointing at another server's channel returns null.
 * @param {import('discord.js').Guild} guild
 * @param {string | null | undefined} channelId
 */
export async function guildChannel(guild, channelId) {
  if (!channelId || !/^\d{5,25}$/.test(channelId)) return null;
  return guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
}
