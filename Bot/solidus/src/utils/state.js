import { getSetting, queryAll, queryOne, runSql, setSetting } from '../db/database.js';

/**
 * Per-server bot state (verify message, voice hub, invite exceptions, temp voice channels).
 */

/** @param {string} guildId */
export function getVerifyState(guildId) {
  return getSetting(`verify:${guildId}`);
}

/**
 * @param {string} guildId
 * @param {{ channelId: string, messageId: string } | null} value
 */
export function setVerifyState(guildId, value) {
  setSetting(`verify:${guildId}`, value);
}

/**
 * @param {import('discord.js').Client} client
 * @param {string} channelId
 * @param {string} messageId
 */
export async function verifyPersistedMessage(client, channelId, messageId) {
  if (!messageId) return false;
  try {
    const ch = await client.channels.fetch(channelId);
    if (!ch?.isTextBased()) return false;
    const msg = await ch.messages.fetch(messageId);
    if (msg.author.id !== client.user.id) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {string} guildId
 * @param {string} userId
 * @returns {boolean}
 */
export function hasActiveLinkException(guildId, userId) {
  const row = queryOne('SELECT expires_at FROM link_exceptions WHERE guild_id = ? AND user_id = ?', [
    guildId,
    userId,
  ]);
  return row != null && Date.now() < Number(row.expires_at);
}

/**
 * @param {string} guildId
 * @param {string} userId
 * @param {number} durationMs
 */
export function grantLinkException(guildId, userId, durationMs) {
  runSql(
    `INSERT INTO link_exceptions (guild_id, user_id, expires_at) VALUES (?, ?, ?)
     ON CONFLICT(guild_id, user_id) DO UPDATE SET expires_at = excluded.expires_at`,
    [guildId, userId, Date.now() + durationMs],
  );
}

/**
 * @param {string} guildId
 * @returns {{ channelId: string, ownerId: string }[]}
 */
export function listVoiceChannels(guildId) {
  return queryAll('SELECT channel_id, owner_id FROM voice_channels WHERE guild_id = ?', [guildId]).map(
    (row) => ({ channelId: String(row.channel_id), ownerId: String(row.owner_id) }),
  );
}

/**
 * @param {string} guildId
 * @param {string} ownerId
 * @returns {string | null} channelId
 */
export function findVoiceChannelByOwner(guildId, ownerId) {
  return listVoiceChannels(guildId).find((c) => c.ownerId === ownerId)?.channelId ?? null;
}

/**
 * @param {string} channelId
 * @returns {{ ownerId: string } | null}
 */
export function getVoiceChannelRecord(channelId) {
  const row = queryOne('SELECT owner_id FROM voice_channels WHERE channel_id = ?', [channelId]);
  return row ? { ownerId: String(row.owner_id) } : null;
}

/**
 * One temp channel per owner per server.
 * @param {string} guildId
 * @param {string} channelId
 * @param {string} ownerId
 */
export function addVoiceChannel(guildId, channelId, ownerId) {
  runSql('DELETE FROM voice_channels WHERE guild_id = ? AND owner_id = ? AND channel_id != ?', [
    guildId,
    ownerId,
    channelId,
  ]);
  runSql(
    `INSERT INTO voice_channels (channel_id, guild_id, owner_id) VALUES (?, ?, ?)
     ON CONFLICT(channel_id) DO UPDATE SET owner_id = excluded.owner_id`,
    [channelId, guildId, ownerId],
  );
}

/** @param {string} channelId */
export function removeVoiceChannel(channelId) {
  runSql('DELETE FROM voice_channels WHERE channel_id = ?', [channelId]);
}

/**
 * @param {string} guildId
 * @param {string | null} channelId
 */
export function setVoiceHubChannelId(guildId, channelId) {
  setSetting(`voiceHub:${guildId}`, channelId ? { channelId } : null);
}

/**
 * @param {string} guildId
 * @returns {string | null}
 */
export function getVoiceHubChannelId(guildId) {
  return getSetting(`voiceHub:${guildId}`)?.channelId ?? null;
}
