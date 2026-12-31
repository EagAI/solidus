import { persistDatabase, queryAll, queryOne, runSqlNoSave, withTransaction } from '../db/database.js';

/**
 * In draw order; a replacement stands right after the winner it replaced.
 * @typedef {{ userId: string, rerolled: boolean, postId: string | null, prizeChannelId: string | null }} GiveawayWinner
 */

/** @typedef {{
 *   id: string,
 *   messageId: string,
 *   channelId: string,
 *   hostId: string,
 *   title: string,
 *   reward: string,
 *   description: string,
 *   requiredRoleId: string | null,
 *   requiredLevel: number | null,
 *   ping: string,
 *   imageUrl: string | null,
 *   winnerCount: number,
 *   endsAt: number,
 *   entries: string[],
 *   ended: boolean,
 *   winners: GiveawayWinner[],
 * }} GiveawayRecord */

/**
 * @param {Record<string, unknown>} row
 * @returns {GiveawayRecord}
 */
function rowToGiveaway(row) {
  let entries = [];
  let winners = [];
  try {
    entries = JSON.parse(String(row.entries ?? '[]'));
  } catch {
    entries = [];
  }
  try {
    winners = JSON.parse(String(row.winners ?? '[]'));
  } catch {
    winners = [];
  }

  return {
    id: String(row.id),
    messageId: row.message_id ? String(row.message_id) : '',
    channelId: String(row.channel_id),
    hostId: String(row.host_id),
    title: String(row.title),
    reward: String(row.reward ?? ''),
    description: String(row.description ?? ''),
    requiredRoleId: row.required_role_id ? String(row.required_role_id) : null,
    requiredLevel: row.required_level ? Number(row.required_level) : null,
    ping: String(row.ping ?? 'everyone'),
    imageUrl: row.image_url ? String(row.image_url) : null,
    winnerCount: Number(row.winner_count ?? 1),
    endsAt: Number(row.ends_at),
    entries: Array.isArray(entries) ? entries : [],
    ended: Boolean(row.ended),
    // Giveaways ended before 0.12 stored plain user IDs.
    winners: (Array.isArray(winners) ? winners : []).map((w) =>
      typeof w === 'string' ? { userId: w, rerolled: false, postId: null, prizeChannelId: null } : w,
    ),
  };
}

/**
 * @param {GiveawayRecord} record
 */
function upsertGiveaway(record) {
  runSqlNoSave(
    `INSERT INTO giveaways (
      id, message_id, channel_id, host_id, title, description, image_url,
      winner_count, ends_at, entries, ended, winners, reward, required_role_id, ping, required_level
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      message_id = excluded.message_id,
      channel_id = excluded.channel_id,
      host_id = excluded.host_id,
      title = excluded.title,
      description = excluded.description,
      image_url = excluded.image_url,
      winner_count = excluded.winner_count,
      ends_at = excluded.ends_at,
      entries = excluded.entries,
      ended = excluded.ended,
      winners = excluded.winners,
      reward = excluded.reward,
      required_role_id = excluded.required_role_id,
      ping = excluded.ping,
      required_level = excluded.required_level`,
    [
      record.id,
      record.messageId || null,
      record.channelId,
      record.hostId,
      record.title,
      record.description ?? '',
      record.imageUrl ?? null,
      record.winnerCount ?? 1,
      record.endsAt,
      JSON.stringify(record.entries ?? []),
      record.ended ? 1 : 0,
      JSON.stringify(record.winners ?? []),
      record.reward ?? '',
      record.requiredRoleId ?? null,
      record.ping ?? 'everyone',
      record.requiredLevel ?? null,
    ],
  );
}

export function loadGiveawayData() {
  const giveaways = {};
  for (const row of queryAll('SELECT * FROM giveaways')) {
    const record = rowToGiveaway(row);
    giveaways[record.id] = record;
  }
  return { version: 1, giveaways };
}

/** @deprecated Tik suderinamumui */
export function saveGiveawayData(data) {
  withTransaction(() => {
    for (const record of Object.values(data.giveaways ?? {})) {
      upsertGiveaway(record);
    }
  });
}

/**
 * @param {string} id
 * @returns {GiveawayRecord | null}
 */
export function getGiveaway(id) {
  const row = queryOne('SELECT * FROM giveaways WHERE id = ?', [id]);
  return row ? rowToGiveaway(row) : null;
}

/**
 * @param {string} messageId
 * @returns {GiveawayRecord | null}
 */
export function getGiveawayByMessageId(messageId) {
  const row = queryOne('SELECT * FROM giveaways WHERE message_id = ?', [messageId]);
  return row ? rowToGiveaway(row) : null;
}

/**
 * The giveaway one of whose winners has this post or prize channel.
 * @param {'postId' | 'prizeChannelId'} field
 * @param {string} id
 * @returns {{ giveaway: GiveawayRecord, winner: GiveawayWinner } | null}
 */
export function findWinner(field, id) {
  if (!/^\d+$/.test(id)) return null;
  for (const row of queryAll('SELECT * FROM giveaways WHERE winners LIKE ?', [`%"${id}"%`])) {
    const giveaway = rowToGiveaway(row);
    const winner = giveaway.winners.find((w) => w[field] === id);
    if (winner) return { giveaway, winner };
  }
  return null;
}

/**
 * @returns {GiveawayRecord[]}
 */
export function getActiveGiveaways() {
  const now = Date.now();
  return queryAll('SELECT * FROM giveaways WHERE ended = 0 AND ends_at > ?', [now]).map(
    rowToGiveaway,
  );
}

/**
 * @param {GiveawayRecord} record
 */
export function saveGiveaway(record) {
  upsertGiveaway(record);
  persistDatabase();
}

/**
 * @param {string} id
 * @param {(record: GiveawayRecord) => void} mutator
 */
export function mutateGiveaway(id, mutator) {
  const record = getGiveaway(id);
  if (!record) return null;
  mutator(record);
  upsertGiveaway(record);
  persistDatabase();
  return record;
}
