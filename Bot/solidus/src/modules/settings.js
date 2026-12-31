import { getSetting, setSetting } from '../db/database.js';

/** Rendered by utils/entranceStyles.js; the panel lists the same ids in EntrancePage.tsx. */
export const ENTRANCE_STYLES = ['solidus', 'banner', 'card', 'ticket', 'poster', 'text', 'embed'];

/** Rendered by utils/lygisImage.js; the panel lists the same ids in LevelsLook.tsx. */
export const LEVEL_STYLES = ['solidus', 'orange', 'ticket', 'poster'];

export const DEFAULT_MODULES = {
  entrance: {
    enabled: true,
    style: 'solidus',
    channelId: '',
    /** Accent of the banner style; its dark background is mixed from it. */
    bannerColor: '#8b5cf6',
    /** For the text and embed styles: {user}, {server}, {count}. */
    message: 'Sveiki atvykę į {server}, {user}! Dabar mūsų jau {count}.',
  },
  goodbye: {
    enabled: false,
    channelId: '',
    message: 'Viso gero, {user}.',
  },
  autorole: {
    enabled: true,
    roleId: '',
  },
  levels: {
    enabled: true,
    style: 'solidus',
    /** Own photo behind the solidus and orange cards. */
    backgroundUrl: '',
    /** Level-up announcements; empty = no announcement. */
    channelId: '',
  },
  leaderboard: {
    enabled: true,
    accent: '#f26522',
  },
  parukom: {
    enabled: true,
    xp: 35,
    roleId: '',
  },
  slap: {
    enabled: false,
    gifUrl: 'https://klipy.com/gifs/slap-13622',
    timeoutMin: 5,
    xpPenalty: 1000,
  },
  tickets: {
    /** Turned on by the panel's setup, see setupTickets(). */
    enabled: false,
    /** Discord category the ticket channels are created in. */
    categoryId: '',
    /** Where the panel's "Siųsti tiketų panelę" posts the open-ticket message. */
    panelChannelId: '',
    staffRoleIds: '',
    title: 'Pagalba',
    description:
      'Jeigu turite klausimų ar norite kažką pranešti, paspauskite „Atidaryti ticket".',
    subcategories: [
      { id: 'help', name: 'Pagalba' },
      { id: 'report', name: 'Pranešimas' },
      { id: 'question', name: 'Klausimas' },
    ],
    history: [],
  },
  /** Rules message with a button that gives roleId. */
  verify: {
    enabled: false,
    channelId: '',
    roleId: '',
  },
  /** Save roles on leave, give them back on rejoin. */
  roleMemory: {
    enabled: false,
  },
  /** Edited / deleted message log. */
  messageLogs: {
    enabled: false,
    channelId: '',
  },
  moderation: {
    modRoleIds: '',
    /** Admin alert channel for anti-invite and anti-scam. */
    adminChannelId: '',
    antiInvite: false,
    antiScam: false,
    /** Empty = scan every channel. */
    scamChannelIds: '',
    /** Image-only channels. */
    mediaChannelIds: '',
  },
  voice: {
    enabled: false,
    categoryId: '',
  },
  youtube: {
    enabled: false,
    /** UC… id, @handle or channel URL. */
    channel: '',
    announceChannelId: '',
  },
  giveaway: {
    channelId: '',
    /** Each winner gets a private channel in this category; empty = no channels. */
    prizeCategoryId: '',
  },
  /** Public server catalog ("Atrask serverius"), opt-in. */
  catalog: {
    enabled: false,
    description: '',
    category: '',
    inviteUrl: '',
  },
  extras: {
    hitcar: false,
    jail: false,
    economy: false,
  },
};

function isHex(value) {
  return /^#([0-9a-fA-F]{6})$/.test(value);
}

export function mergeModules(partial) {
  const base = structuredClone(DEFAULT_MODULES);
  if (!partial || typeof partial !== 'object' || Array.isArray(partial)) return base;
  // Panel input is untrusted: keep only known fields, coerced to the default's type.
  for (const key of Object.keys(base)) {
    const src = partial[key];
    if (!src || typeof src !== 'object' || Array.isArray(src)) continue;
    for (const [field, def] of Object.entries(base[key])) {
      const value = src[field];
      if (value === undefined || value === null) continue;
      if (typeof def === 'boolean') base[key][field] = value === true;
      else if (typeof def === 'number') {
        const n = Number(value);
        if (Number.isFinite(n)) base[key][field] = n;
      } else if (typeof def === 'string') base[key][field] = String(value).slice(0, 4000);
      else if (Array.isArray(def) && Array.isArray(value)) base[key][field] = value;
    }
  }
  if (!isHex(base.leaderboard.accent)) base.leaderboard.accent = DEFAULT_MODULES.leaderboard.accent;
  if (!isHex(base.entrance.bannerColor)) base.entrance.bannerColor = DEFAULT_MODULES.entrance.bannerColor;
  if (!LEVEL_STYLES.includes(base.levels.style)) base.levels.style = DEFAULT_MODULES.levels.style;
  if (!ENTRANCE_STYLES.includes(base.entrance.style)) base.entrance.style = DEFAULT_MODULES.entrance.style;
  return base;
}

/** Comma-separated ids from the panel → array. */
export function idList(value) {
  return String(value || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

export function loadModules(guildId) {
  return mergeModules(guildId ? getSetting(`modules:${guildId}`) : null);
}

export function saveModules(partial, guildId) {
  if (!guildId) throw new Error('saveModules: guildId required');
  const next = mergeModules({ ...(getSetting(`modules:${guildId}`) || {}), ...partial });
  setSetting(`modules:${guildId}`, next);
  return next;
}
