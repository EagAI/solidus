import { insertSql, queryAll, queryOne, runSql } from '../db/database.js';

/** Moderation actions the bot records per server. */
export const CASE_ACTIONS = ['warn', 'timeout', 'kick', 'ban'];

/**
 * @param {{ guildId: string, user: import('discord.js').User, moderator: import('discord.js').User,
 *   action: string, reason?: string | null, durationMs?: number | null }} c
 * @returns {number} new case id
 */
export function addModCase({ guildId, user, moderator, action, reason, durationMs }) {
  return insertSql(
    `INSERT INTO mod_cases (guild_id, user_id, user_name, mod_id, mod_name, action, reason, duration_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      guildId,
      user.id,
      user.username,
      moderator.id,
      moderator.username,
      action,
      (reason ?? '').trim().slice(0, 500),
      durationMs ?? null,
      Date.now(),
    ],
  );
}

function mapCase(row) {
  return {
    id: Number(row.id),
    userId: String(row.user_id),
    userName: String(row.user_name || row.user_id),
    modId: String(row.mod_id),
    modName: String(row.mod_name || row.mod_id),
    action: String(row.action),
    reason: String(row.reason ?? ''),
    durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
    createdAt: Number(row.created_at),
  };
}

/**
 * @param {string} guildId
 * @param {{ userId?: string, action?: string, limit?: number }} [filter]
 */
export function listModCases(guildId, { userId, action, limit = 200 } = {}) {
  const where = ['guild_id = ?'];
  const params = [guildId];
  if (userId) {
    where.push('user_id = ?');
    params.push(userId);
  }
  if (action && CASE_ACTIONS.includes(action)) {
    where.push('action = ?');
    params.push(action);
  }
  params.push(Math.min(Math.max(Number(limit) || 200, 1), 500));
  return queryAll(
    `SELECT * FROM mod_cases WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ?`,
    params,
  ).map(mapCase);
}

/**
 * Only warnings can be removed: bans/kicks/timeouts already happened in Discord.
 * @returns {boolean} true if a warning of this server was deleted
 */
export function removeWarning(guildId, id) {
  const row = queryOne(`SELECT id FROM mod_cases WHERE id = ? AND guild_id = ? AND action = 'warn'`, [
    Number(id),
    guildId,
  ]);
  if (!row) return false;
  runSql('DELETE FROM mod_cases WHERE id = ?', [Number(id)]);
  return true;
}
