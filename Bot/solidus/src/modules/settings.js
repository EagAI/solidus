import { getSetting, setSetting } from '../db/database.js';

export const DEFAULT_MODULES = {
  entrance: {
    enabled: true,
    style: 'banner',
    channelId: '',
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
    enabled: true,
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
  if (base.entrance.style !== 'card') base.entrance.style = 'banner';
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
