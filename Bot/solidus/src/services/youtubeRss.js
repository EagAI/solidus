import { XMLParser } from 'fast-xml-parser';
import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import { config } from '../config.js';
import { loadModules } from '../modules/settings.js';
import { guildChannel } from '../utils/guildChannel.js';
import {
  TIKTOK_LIVE_URL,
  YOUTUBE_ANNOUNCE_MESSAGES,
  YOUTUBE_RSS_START_DELAY_MS,
} from '../constants.js';
import { parseYoutubeChannelInput, resolveYoutubeChannelId } from '../utils/youtubeChannel.js';
import {
  isYoutubeVideoAnnounced,
  markYoutubeVideoAnnounced,
  migrateLegacyYoutubeState,
  setYoutubeLastVideoId,
} from '../utils/youtubeAnnouncedStore.js';
import { logError, logInfo, logConsole, logWarn } from '../utils/logger.js';

const RSS_URL = (channelId) =>
  `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;

const parser = new XMLParser({ ignoreAttributes: false });

/** @type {Set<string>} */
const announcingKeys = new Set();

/** @type {ReturnType<typeof setTimeout> | null} */
let startTimer = null;

/** @type {ReturnType<typeof setInterval> | null} */
let pollTimer = null;

/** Raw panel value (@handle, URL, UC… id) → UC… id. @type {Map<string, string>} */
const resolvedChannelIds = new Map();

/**
 * @param {string} message
 */
function logRssIssue(message) {
  logConsole('youtube', message);
}

/**
 * @param {string} xml
 */
function parseNewestVideoFromRss(xml) {
  const parsed = parser.parse(xml);
  const rawEntries = parsed?.feed?.entry;
  if (!rawEntries) return null;

  const entry = Array.isArray(rawEntries) ? rawEntries[0] : rawEntries;
  const videoId = entry['yt:videoId'] || entry.videoId;
  if (!videoId) return null;

  const titleRaw = entry.title;
  const title =
    typeof titleRaw === 'string'
      ? titleRaw
      : titleRaw && typeof titleRaw === 'object' && titleRaw['#text']
        ? String(titleRaw['#text'])
        : 'Naujas vaizdo įrašas';

  return {
    videoId,
    title,
    url: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

/**
 * @param {string} ytChannelId
 */
export async function fetchNewestVideoFromRss(ytChannelId) {
  const res = await fetch(RSS_URL(ytChannelId), {
    signal: AbortSignal.timeout(20_000),
  });

  const xml = await res.text();
  if (!res.ok || xml.includes('Error 404')) {
    throw new Error(`RSS HTTP ${res.status}`);
  }

  const video = parseNewestVideoFromRss(xml);
  if (!video?.videoId) {
    throw new Error('RSS feed tuščias');
  }

  return video;
}

/**
 * @param {{ videoId: string, title: string, url: string }} video
 */
function buildYoutubeEmbed(video) {
  return new EmbedBuilder()
    .setTitle(video.title)
    .setURL(video.url)
    .setColor(0xff0000)
    .setImage(`https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`);
}

/**
 * @param {string} videoUrl
 */
export function buildWatchButtons(videoUrl) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setLabel('Žiūrėti per YouTube')
      .setStyle(ButtonStyle.Link)
      .setURL(videoUrl)
      .setEmoji('🔴'),
    new ButtonBuilder()
      .setLabel('Žiūrėti per TikTok')
      .setStyle(ButtonStyle.Link)
      .setURL(TIKTOK_LIVE_URL)
      .setEmoji('🟣'),
  );
}

function pickAnnounceMessage() {
  return YOUTUBE_ANNOUNCE_MESSAGES[
    Math.floor(Math.random() * YOUTUBE_ANNOUNCE_MESSAGES.length)
  ];
}

export const youtubeAllowedMentions = { parse: ['everyone'] };

/**
 * @param {{ videoId: string, title: string, url: string }} video
 * @param {{ test?: boolean }} [options]
 */
function buildAnnouncementPayload(video, options = {}) {
  const content = options.test
    ? '🧪 Testinis YouTube skelbimas (nežymima kaip paskelbtas).'
    : `@everyone ${pickAnnounceMessage()}`;

  return {
    content,
    embeds: [buildYoutubeEmbed(video)],
    components: [buildWatchButtons(video.url)],
    allowedMentions: options.test ? { parse: [] } : youtubeAllowedMentions,
  };
}

/**
 * @param {import('discord.js').Guild} guild
 * @param {{ videoId: string, title: string, url: string }} video
 * @param {{ test?: boolean }} [options]
 */
async function announceVideo(guild, video, options = {}) {
  const channel = await guildChannel(guild, loadModules(guild.id).youtube.announceChannelId);
  if (!channel?.isTextBased()) {
    logWarn('youtube', 'Skelbimo kanalas nerastas arba ne tekstinis.');
    return false;
  }

  await channel.send(buildAnnouncementPayload(video, options));
  return true;
}

/**
 * @param {string} guildId
 * @returns {Promise<string>}
 */
async function ensureYoutubeChannelId(guildId) {
  const raw = loadModules(guildId).youtube.channel.trim();
  const cached = resolvedChannelIds.get(raw);
  if (cached) return cached;

  const parsed = parseYoutubeChannelInput(raw);
  let resolved;
  if (parsed?.type === 'id') {
    resolved = parsed.value;
  } else if (parsed) {
    resolved = await resolveYoutubeChannelId(raw);
    logConsole('youtube', `Iš \`${raw}\` gautas kanalas \`${resolved}\`.`);
  } else {
    throw new Error('YouTube kanalas neteisingas — naudok UC… id (About → Share channel).');
  }

  resolvedChannelIds.set(raw, resolved);
  if (guildId === config.guildId) migrateLegacyYoutubeState(guildId, resolved);
  return resolved;
}

/**
 * @param {import('discord.js').Guild} guild
 * @param {{ test?: boolean }} [options]
 */
export async function runYoutubeRssCheck(guild, options = {}) {
  const ytChannelId = await ensureYoutubeChannelId(guild.id);
  const video = await fetchNewestVideoFromRss(ytChannelId);

  if (options.test) {
    const posted = await announceVideo(guild, video, { test: true });
    return { ok: posted, video, announced: false, skipped: false, test: true };
  }

  const key = `${guild.id}:${ytChannelId}:${video.videoId}`;
  if (isYoutubeVideoAnnounced(guild.id, ytChannelId, video.videoId) || announcingKeys.has(key)) {
    return { ok: true, video, announced: false, skipped: true, test: false };
  }

  announcingKeys.add(key);
  try {
    const posted = await announceVideo(guild, video);
    if (!posted) {
      return {
        ok: false,
        video,
        announced: false,
        skipped: false,
        test: false,
        error: 'Nepavyko išsiųsti į skelbimo kanalą.',
      };
    }

    markYoutubeVideoAnnounced(guild.id, ytChannelId, video.videoId);
    setYoutubeLastVideoId(ytChannelId, video.videoId);

    logInfo(
      'youtube',
      `Naujas vaizdo įrašas paskelbtas (${guild.name})\n\n**[${video.title}](${video.url})**`,
    );

    return { ok: true, video, announced: true, skipped: false, test: false };
  } finally {
    announcingKeys.delete(key);
  }
}

/**
 * Every server with YouTube enabled and both fields set.
 * @param {import('discord.js').Client} client
 */
async function pollYoutubeRss(client) {
  for (const guild of client.guilds.cache.values()) {
    const youtube = loadModules(guild.id).youtube;
    if (!youtube.enabled || !youtube.channel || !youtube.announceChannelId) continue;
    try {
      await runYoutubeRssCheck(guild);
    } catch (e) {
      logRssIssue(`RSS klaida (${guild.id}) kanalui \`${youtube.channel}\`: ${e?.message || e}`);
    }
  }
}

/**
 * @param {import('discord.js').Client} client
 */
export async function startYoutubeRssPoll(client) {
  if (pollTimer || startTimer) return;

  startTimer = setTimeout(() => {
    startTimer = null;
    pollYoutubeRss(client).catch((e) => logError('youtube', 'RSS poll klaida', e));
    pollTimer = setInterval(() => {
      pollYoutubeRss(client).catch((e) => logError('youtube', 'RSS poll klaida', e));
    }, config.youtubePollMs);
    logConsole(
      'youtube',
      `RSS tikrinimas kas ${config.youtubePollMs} ms (pirmas po ${YOUTUBE_RSS_START_DELAY_MS} ms)`,
    );
  }, YOUTUBE_RSS_START_DELAY_MS);
}

export function stopYoutubeRssPoll() {
  if (startTimer) {
    clearTimeout(startTimer);
    startTimer = null;
  }
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

/**
 * @param {import('discord.js').Client} client
 * @param {string} guildId
 */
export async function handleAdminLiveCheck(client, guildId) {
  return runYoutubeRssCheck(await client.guilds.fetch(guildId));
}

/**
 * @param {import('discord.js').Client} client
 * @param {string} guildId
 */
export async function handleAdminTestLive(client, guildId) {
  return runYoutubeRssCheck(await client.guilds.fetch(guildId), { test: true });
}
