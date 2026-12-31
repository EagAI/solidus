import http from 'node:http';
import { loadModules, saveModules } from './settings.js';
import { listSupportTicketMessages, listSupportTickets } from './ticketsDb.js';
import { botStatusPayload, getBotClient } from './runtime.js';
import { registerSlashCommands } from '../commands/register.js';
import { setupGuild } from '../handlers/index.js';
import { uptimePayload } from './uptime.js';
import { claimTicketFromPanel, closeTicketFromPanel, sendTicketPanel, setupTickets } from '../services/tickets.js';
import { createGiveaway, endGiveaway, parseGiveawayInput, rerollWinner } from '../services/giveaway.js';
import { getGiveaway } from '../utils/giveawayStore.js';
import { getTopUsers } from '../utils/xpStore.js';
import { queryAll } from '../db/database.js';
import { listModCases, removeWarning } from './modCasesDb.js';
import {
  createRolePanel,
  deleteRolePanel,
  getRolePanel,
  listRolePanels,
  postRolePanel,
  updateRolePanel,
  validateRolePanel,
} from '../services/rolePanels.js';
import { deleteCardImage, readCardImage, saveCardImage } from '../utils/cardImage.js';
import { ChannelType } from 'discord.js';
import {
  canManageGuild,
  clearSessionCookie,
  joinSolidusServer,
  consumeState,
  destroySession,
  finishLogin,
  guildsForSession,
  loginRedirect,
  panelUrl,
  readSession,
  refreshGuilds,
  sessionCookie,
} from './auth.js';

const PORT = Number(process.env.PANEL_API_PORT || 3847);
/** 127.0.0.1 locally; 0.0.0.0 when the site's nginx proxies from another host/container. */
const HOST = process.env.PANEL_API_HOST || '127.0.0.1';

/** Administrator — same as the panel's "Pakviesti" button always used. */
const INVITE_PERMISSIONS = '8';

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function redirect(res, location, headers = {}) {
  res.writeHead(302, { Location: location, ...headers });
  res.end();
}

function botGuildIds(bot) {
  return bot ? [...bot.guilds.cache.keys()] : [];
}

const INVITE_URL = /^https:\/\/(discord\.gg|discord\.com\/invite)\/[\w-]{2,32}$/;

/** Servers that turned the catalog on and gave a valid invite link, biggest first. */
export function catalogServers(bot) {
  if (!bot) return [];
  const servers = [];
  for (const guild of bot.guilds.cache.values()) {
    const { enabled, description, category, inviteUrl } = loadModules(guild.id).catalog;
    if (!enabled || !INVITE_URL.test(inviteUrl)) continue;
    servers.push({
      id: guild.id,
      name: guild.name,
      icon: guild.iconURL({ size: 128 }),
      members: guild.memberCount || 0,
      description: description.slice(0, 300),
      category: category.slice(0, 40),
      inviteUrl,
    });
  }
  return servers.sort((a, b) => b.members - a.members);
}

/** Channel types the panel's pickers offer. Ticket and role panels accept only 'text'. */
const CHANNEL_KINDS = {
  [ChannelType.GuildText]: 'text',
  [ChannelType.GuildAnnouncement]: 'announcement',
  [ChannelType.GuildCategory]: 'category',
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function handle(req, res) {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const bot = getBotClient();
  const path = url.pathname;

  // ——— Auth ———
  if (path === '/api/auth/login' && req.method === 'GET') {
    const target = loginRedirect(bot?.user?.id);
    if (!target) return send(res, 503, { error: 'Botas dar neprisijungė prie Discord.' });
    return redirect(res, target);
  }

  if (path === '/api/auth/callback' && req.method === 'GET') {
    const code = url.searchParams.get('code');
    if (!code || !consumeState(url.searchParams.get('state'))) {
      return redirect(res, `${panelUrl()}/panel?login=failed`);
    }
    try {
      const sessionId = await finishLogin(code, bot?.user?.id);
      return redirect(res, `${panelUrl()}/panel`, { 'Set-Cookie': sessionCookie(sessionId) });
    } catch (err) {
      console.error('[panel-api] login', err);
      return redirect(res, `${panelUrl()}/panel?login=failed`);
    }
  }

  if (path === '/api/auth/me' && req.method === 'GET') {
    const session = readSession(req);
    if (!session) return send(res, 401, { user: null });
    await refreshGuilds(session, url.searchParams.get('refresh') === '1');
    void joinSolidusServer(bot, session);
    return send(res, 200, {
      user: session.user,
      guilds: guildsForSession(session, botGuildIds(bot)),
    });
  }

  if (path === '/api/auth/logout' && req.method === 'POST') {
    destroySession(req);
    res.writeHead(204, { 'Set-Cookie': clearSessionCookie() });
    return res.end();
  }

  if (path === '/api/status' && req.method === 'GET') {
    return send(res, 200, botStatusPayload());
  }

  // Public: status page (current state + per-day uptime + outages).
  if (path === '/api/uptime' && req.method === 'GET') {
    return send(res, 200, uptimePayload(bot));
  }

  // Public: opted-in servers for the "Atrask serverius" page.
  if (path === '/api/catalog' && req.method === 'GET') {
    return send(res, 200, { servers: catalogServers(bot) });
  }

  // Bot invite pre-selected to one server.
  if (path === '/api/invite' && req.method === 'GET') {
    if (!bot?.user) return send(res, 503, { error: 'Botas neprisijungęs.' });
    const params = new URLSearchParams({
      client_id: bot.user.id,
      permissions: INVITE_PERMISSIONS,
      scope: 'bot applications.commands',
    });
    const guildId = url.searchParams.get('guildId');
    if (guildId && /^\d{5,25}$/.test(guildId)) {
      params.set('guild_id', guildId);
      params.set('disable_guild_select', 'true');
    }
    return redirect(res, `https://discord.com/oauth2/authorize?${params}`);
  }

  // ——— Everything below edits/reads one server: must be logged in and manage it ———
  const guildId = String(req.headers['x-guild-id'] || url.searchParams.get('guildId') || '');
  const session = readSession(req);
  if (!session) return send(res, 401, { error: 'Prisijunk su Discord.' });
  if (!canManageGuild(session, guildId, botGuildIds(bot))) {
    return send(res, 403, { error: 'Neturi teisės valdyti šio serverio arba boto jame nėra.' });
  }

  const guild = bot?.guilds.cache.get(guildId) ?? null;

  // Server overview + channel/role lists for the panel's pickers.
  if (path === '/api/guild' && req.method === 'GET') {
    if (!guild) return send(res, 404, { error: 'Serveris nerastas.' });
    const tickets = listSupportTickets('all').filter((t) => t.guildId === guildId);
    return send(res, 200, {
      id: guild.id,
      name: guild.name,
      icon: guild.iconURL({ size: 128 }),
      memberCount: guild.memberCount || 0,
      createdAt: guild.createdTimestamp,
      channels: [...guild.channels.cache.values()]
        .filter((c) => c.type in CHANNEL_KINDS)
        .sort((a, b) => a.rawPosition - b.rawPosition)
        .map((c) => ({ id: c.id, name: c.name, type: CHANNEL_KINDS[c.type] })),
      roles: [...guild.roles.cache.values()]
        .filter((r) => r.id !== guild.id && !r.managed)
        .sort((a, b) => b.position - a.position)
        .map((r) => ({ id: r.id, name: r.name })),
      stats: {
        openTickets: tickets.filter((t) => t.status === 'open').length,
        totalTickets: tickets.length,
        rankedMembers: Number(
          queryAll('SELECT COUNT(*) AS n FROM xp_users WHERE guild_id = ? AND xp > 0', [guildId])[0]?.n ?? 0,
        ),
      },
    });
  }

  if (path === '/api/cases' && req.method === 'GET') {
    const userId = url.searchParams.get('user') || '';
    return send(res, 200, {
      cases: listModCases(guildId, {
        action: url.searchParams.get('action') || undefined,
        userId: /^\d{5,25}$/.test(userId) ? userId : undefined,
      }),
    });
  }

  const caseMatch = path.match(/^\/api\/cases\/(\d+)$/);
  if (caseMatch && req.method === 'DELETE') {
    return removeWarning(guildId, Number(caseMatch[1]))
      ? send(res, 200, { ok: true })
      : send(res, 404, { error: 'Įspėjimas nerastas.' });
  }

  // ——— Self-assign role panels ———
  if (path === '/api/role-panels' && req.method === 'GET') {
    return send(res, 200, { panels: listRolePanels(guildId) });
  }

  const rolePanelMatch = path.match(/^\/api\/role-panels(?:\/(\d+))?(\/post)?$/);
  if (rolePanelMatch && ['POST', 'PUT', 'DELETE'].includes(req.method)) {
    if (!guild) return send(res, 404, { error: 'Serveris nerastas.' });
    const id = rolePanelMatch[1] ? Number(rolePanelMatch[1]) : null;
    const isPost = Boolean(rolePanelMatch[2]);

    if (req.method === 'DELETE' && id && !isPost) {
      return deleteRolePanel(guildId, id) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Panelė nerasta.' });
    }
    if (req.method === 'POST' && id && isPost) {
      const panel = getRolePanel(guildId, id);
      if (!panel) return send(res, 404, { error: 'Panelė nerasta.' });
      try {
        await postRolePanel(guild, panel);
      } catch (err) {
        return send(res, 400, { error: err?.code === 50013 ? 'Botas neturi teisės rašyti tame kanale.' : err.message });
      }
      return send(res, 200, { panel: getRolePanel(guildId, id) });
    }
    if ((req.method === 'POST' && !id) || (req.method === 'PUT' && id && !isPost)) {
      let body;
      try {
        body = await readBody(req);
      } catch {
        return send(res, 400, { error: 'invalid json' });
      }
      const { panel, error } = validateRolePanel(guild, body);
      if (error) return send(res, 400, { error });
      if (!id) return send(res, 200, { panel: getRolePanel(guildId, createRolePanel(guildId, panel)) });
      return updateRolePanel(guildId, id, panel)
        ? send(res, 200, { panel: getRolePanel(guildId, id) })
        : send(res, 404, { error: 'Panelė nerasta.' });
    }
    return send(res, 405, { error: 'method' });
  }

  if (path === '/api/leaderboard' && req.method === 'GET') {
    const users = getTopUsers(guildId, 25).map((u) => {
      const member = guild?.members.cache.get(u.userId);
      return { ...u, name: member?.displayName || bot?.users.cache.get(u.userId)?.username || u.userId };
    });
    return send(res, 200, { users });
  }

  // The giveaways table has no guild_id: match by the channel the giveaway was posted in.
  if (path === '/api/giveaways' && req.method === 'GET') {
    const giveaways = queryAll('SELECT * FROM giveaways ORDER BY ends_at DESC LIMIT 200')
      .filter((row) => guild?.channels.cache.has(String(row.channel_id)))
      .map((row) => ({
        id: String(row.id),
        title: String(row.title),
        channelName: guild.channels.cache.get(String(row.channel_id))?.name ?? '',
        winnerCount: Number(row.winner_count),
        endsAt: Number(row.ends_at),
        ended: Number(row.ended) === 1,
        entries: JSON.parse(String(row.entries || '[]')).length,
        reward: String(row.reward || ''),
        requiredRole: guild.roles.cache.get(String(row.required_role_id))?.name ?? null,
        requiredLevel: row.required_level ? Number(row.required_level) : null,
        messageUrl: `https://discord.com/channels/${guildId}/${row.channel_id}/${row.message_id}`,
        winners: getGiveaway(String(row.id)).winners,
      }));
    const ids = [...new Set(giveaways.flatMap((g) => g.winners.map((w) => w.userId)))].slice(0, 100);
    const members = ids.length ? await guild.members.fetch({ user: ids }).catch(() => null) : null;
    for (const g of giveaways) {
      g.winners = g.winners.map(({ userId, rerolled }) => ({
        userId,
        rerolled,
        name: members?.get(userId)?.displayName ?? 'Išėjęs narys',
      }));
    }
    return send(res, 200, { giveaways });
  }

  if (path === '/api/giveaways' && req.method === 'POST') {
    if (!guild) return send(res, 404, { error: 'Serveris nerastas.' });
    let body;
    try {
      body = await readBody(req);
    } catch {
      return send(res, 400, { error: 'invalid json' });
    }
    const parsed = parseGiveawayInput(guild, body ?? {});
    if ('error' in parsed) return send(res, 400, { error: parsed.error });
    const created = await createGiveaway(bot, session.user.id, parsed.channel, parsed.input);
    if ('error' in created) return send(res, 400, { error: created.error });
    return send(res, 200, { id: created.record.id });
  }

  const giveawayMatch = path.match(/^\/api\/giveaways\/(\d+)\/(end|reroll)$/);
  if (giveawayMatch && req.method === 'POST') {
    const giveaway = getGiveaway(giveawayMatch[1]);
    if (!giveaway || !guild?.channels.cache.has(giveaway.channelId)) {
      return send(res, 404, { error: 'Giveaway nerastas.' });
    }
    if (giveawayMatch[2] === 'end') {
      if (!(await endGiveaway(bot, giveaway.id))) return send(res, 400, { error: 'Šis giveaway jau baigtas.' });
    } else {
      let body;
      try {
        body = await readBody(req);
      } catch {
        return send(res, 400, { error: 'invalid json' });
      }
      const result = await rerollWinner(bot, giveaway.id, String(body?.userId ?? ''));
      if ('error' in result) return send(res, 400, { error: result.error });
    }
    return send(res, 200, { ok: true });
  }

  if (path === '/api/tickets/panel' && req.method === 'POST') {
    if (!guild) return send(res, 404, { error: 'Serveris nerastas.' });
    let body;
    try {
      body = await readBody(req);
    } catch {
      return send(res, 400, { error: 'invalid json' });
    }
    try {
      await sendTicketPanel(guild, String(body.channelId || ''));
    } catch (err) {
      return send(res, 400, { error: err?.code === 50013 ? 'Botas neturi teisės rašyti tame kanale.' : err.message });
    }
    return send(res, 200, { ok: true });
  }

  if (path === '/api/tickets/setup' && req.method === 'POST') {
    if (!guild) return send(res, 404, { error: 'Serveris nerastas.' });
    let body;
    try {
      body = await readBody(req);
    } catch {
      return send(res, 400, { error: 'invalid json' });
    }
    try {
      const saved = await setupTickets(guild, String(body.categoryId || ''));
      registerSlashCommands(bot, guildId).catch(() => {});
      return send(res, 200, { tickets: saved.tickets });
    } catch (err) {
      return send(res, 400, {
        error: err?.code === 50013 ? 'Botas neturi teisės kurti kanalų šiame serveryje.' : err.message,
      });
    }
  }

  const actionMatch = path.match(/^\/api\/tickets\/(\d+)\/(close|claim)$/);
  if (actionMatch && req.method === 'POST') {
    if (!guild) return send(res, 404, { error: 'Serveris nerastas.' });
    const id = Number(actionMatch[1]);
    const done =
      actionMatch[2] === 'close'
        ? await closeTicketFromPanel(guild, id, session.user)
        : await claimTicketFromPanel(guild, id, session.user);
    return send(res, done ? 200 : 404, done ? { ok: true } : { error: 'Tiketas nerastas arba jau uždarytas.' });
  }

  if (path === '/api/tickets' && req.method === 'GET') {
    const status = url.searchParams.get('status') || 'all';
    const tickets = listSupportTickets(status).filter((t) => t.guildId === guildId);
    return send(res, 200, { tickets });
  }

  const ticketMatch = path.match(/^\/api\/tickets\/(\d+)$/);
  if (ticketMatch && req.method === 'GET') {
    const id = Number(ticketMatch[1]);
    const ticket =
      listSupportTickets('all').find((row) => row.id === id && row.guildId === guildId) ?? null;
    return send(res, ticket ? 200 : 404, {
      ticket,
      messages: ticket ? listSupportTicketMessages(id) : [],
    });
  }

  // The server's own background for the "Kortelė" entrance style, as a data URL.
  if (path === '/api/entrance-image') {
    if (req.method === 'PUT') {
      try {
        await saveCardImage(guildId, (await readBody(req)).image);
      } catch {
        return send(res, 400, { error: 'Netinkamas paveikslas.' });
      }
    } else if (req.method === 'DELETE') {
      deleteCardImage(guildId);
    } else if (req.method !== 'GET') {
      return send(res, 405, { error: 'method' });
    }
    const image = readCardImage(guildId);
    return send(res, 200, { image: image && `data:image/jpeg;base64,${image.toString('base64')}` });
  }

  if (path === '/api/modules') {
    if (req.method === 'GET') return send(res, 200, loadModules(guildId));
    if (req.method === 'PUT') {
      let body;
      try {
        body = await readBody(req);
      } catch {
        return send(res, 400, { error: 'invalid json' });
      }
      const saved = saveModules(body, guildId);
      if (bot?.user) {
        registerSlashCommands(bot, guildId).catch(() => {});
        const guild = bot.guilds.cache.get(guildId);
        if (guild) setupGuild(guild).catch(() => {});
      }
      return send(res, 200, saved);
    }
    return send(res, 405, { error: 'method' });
  }

  return send(res, 404, { error: 'not found' });
}

export function startPanelApi() {
  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error('[panel-api]', err);
      if (!res.headersSent) send(res, 500, { error: 'server' });
    });
  });

  server.listen(PORT, HOST, () => {
    console.log(`[panel-api] http://${HOST}:${PORT}/api`);
  });
}
