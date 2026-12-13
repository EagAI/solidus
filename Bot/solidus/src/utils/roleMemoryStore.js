import { persistDatabase, queryOne, runSqlNoSave } from '../db/database.js';

/** @typedef {{ roleIds: string[], savedAt: number }} RoleMemoryRecord */

const DISCORD_USER_ID = /^\d{17,20}$/;

/**
 * @param {Record<string, unknown>} row
 * @returns {RoleMemoryRecord}
 */
function rowToRecord(row) {
  let roleIds = [];
  try {
    roleIds = JSON.parse(String(row.role_ids ?? '[]'));
  } catch {
    roleIds = [];
  }
  return {
    roleIds: Array.isArray(roleIds) ? roleIds : [],
    savedAt: Number(row.saved_at ?? 0),
  };
}

/**
 * @param {string} userId
 * @returns {RoleMemoryRecord | null}
 */
export function getSavedRoles(guildId, userId) {
  if (!DISCORD_USER_ID.test(userId)) return null;
  const row = queryOne('SELECT * FROM role_memory WHERE guild_id = ? AND user_id = ?', [guildId, userId]);
  return row ? rowToRecord(row) : null;
}

/**
 * @param {string} userId
 * @param {string[]} roleIds
 */
export function saveUserRoles(guildId, userId, roleIds) {
  if (!DISCORD_USER_ID.test(userId)) return;
  runSqlNoSave(
    `INSERT INTO role_memory (guild_id, user_id, role_ids, saved_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(guild_id, user_id) DO UPDATE SET role_ids = excluded.role_ids, saved_at = excluded.saved_at`,
    [guildId, userId, JSON.stringify([...new Set(roleIds)]), Date.now()],
  );
  persistDatabase();
}
