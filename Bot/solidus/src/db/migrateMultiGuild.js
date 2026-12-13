import fs from 'fs';
import path from 'path';
import { config } from '../config.js';
import { mergeModules } from '../modules/settings.js';
import { DATA_DIR, GUILD_KEYED_TABLES, getSettingOnDb, setSettingOnDb } from './database.js';

const PANEL_MODULES_FILE = path.join(DATA_DIR, 'panel-modules.json');

const csv = (ids) => (ids || []).join(',');

/**
 * Single-server → multi-server, idempotent:
 * 1. panel-modules.json → bot_settings `modules:<guildId>`.
 * 2. For GUILD_ID: copy the .env channel/role settings into its modules once,
 *    and give it every row stored before guild_id existed.
 * @param {import('sql.js').Database} database
 */
export function migrateMultiGuild(database) {
  importPanelModulesFile(database);

  const guildId = config.guildId;
  if (!guildId || getSettingOnDb(database, 'home_guild_migrated') === guildId) return;

  const stored =
    getSettingOnDb(database, `modules:${guildId}`) ?? getSettingOnDb(database, 'modules:default');
  setSettingOnDb(database, `modules:${guildId}`, envModules(mergeModules(stored)));

  for (const table of GUILD_KEYED_TABLES) {
    database.run(`UPDATE OR IGNORE ${table} SET guild_id = ? WHERE guild_id = ''`, [guildId]);
  }

  for (const key of ['verify', 'voiceHub']) {
    const value = getSettingOnDb(database, key);
    if (value == null) continue;
    if (getSettingOnDb(database, `${key}:${guildId}`) == null) {
      setSettingOnDb(database, `${key}:${guildId}`, value);
    }
    database.run('DELETE FROM bot_settings WHERE key = ?', [key]);
  }

  setSettingOnDb(database, 'home_guild_migrated', guildId);
}

/** What the bot did from .env before, written as panel settings. */
function envModules(m) {
  if (!m.entrance.channelId) m.entrance.channelId = config.welcomeChannelId || '';
  m.autorole = config.narysRoleId
    ? { enabled: true, roleId: config.narysRoleId }
    : { ...m.autorole, enabled: false };
  if (!m.parukom.roleId) m.parukom.roleId = config.rukaliaiRoleId || '';
  if (!m.levels.channelId) m.levels.channelId = config.levelUpChannelId || '';
  m.verify = {
    enabled: Boolean(config.verifyChannelId),
    channelId: config.verifyChannelId || '',
    roleId: config.patvirtintasRoleId || '',
  };
  m.roleMemory = { enabled: true };
  m.messageLogs = { enabled: Boolean(config.logsChannelId), channelId: config.logsChannelId || '' };
  m.moderation = {
    modRoleIds: csv(config.modRoleIds),
    adminChannelId: config.adminActionsChannelId || '',
    antiInvite: true,
    antiScam: config.scamScanEnabled,
    scamChannelIds: csv(config.scamScanChannelIds),
    mediaChannelIds: csv(config.mediaChannelIds),
  };
  m.voice = { enabled: config.voiceEnabled, categoryId: config.voiceCategoryId || '' };
  m.youtube = {
    enabled: Boolean(config.youtubeChannelId && config.youtubeAnnounceChannelId),
    channel: config.youtubeChannelId || '',
    announceChannelId: config.youtubeAnnounceChannelId || '',
  };
  m.giveaway = { channelId: config.giveawayChannelId || '' };
  return m;
}

/** @param {import('sql.js').Database} database */
function importPanelModulesFile(database) {
  if (getSettingOnDb(database, 'panel_modules_imported') === true) return;
  if (fs.existsSync(PANEL_MODULES_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(PANEL_MODULES_FILE, 'utf8'));
      const guilds = raw?.guilds ?? (raw?.entrance ? { default: raw } : {});
      for (const [guildId, modules] of Object.entries(guilds)) {
        if (getSettingOnDb(database, `modules:${guildId}`) == null) {
          setSettingOnDb(database, `modules:${guildId}`, mergeModules(modules));
        }
      }
    } catch (e) {
      console.error('[db] panel-modules.json neperkeltas:', e?.message || e);
      return;
    }
  }
  setSettingOnDb(database, 'panel_modules_imported', true);
}
