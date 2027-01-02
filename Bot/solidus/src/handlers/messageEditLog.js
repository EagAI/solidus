import { loadModules } from '../modules/settings.js';
import { getCachedMessage } from '../utils/messageContentCache.js';
import {
  buildMessageUrl,
  formatChannelRef,
  formatMessageContentCode,
} from '../utils/messageLogFormat.js';
import { logEvent, logError } from '../utils/logger.js';

/**
 * @param {import('discord.js').Client} client
 */
export function registerMessageEditLog(client) {
  client.on('messageUpdate', async (oldMessage, newMessage) => {
    if (!newMessage.guild || !loadModules(newMessage.guild.id).messageLogs.enabled) return;
    if (newMessage.author?.bot || newMessage.system || newMessage.webhookId) return;

    const cached = getCachedMessage(newMessage.id);
    const oldContent = oldMessage.content ?? cached?.content ?? null;
    const newContent = newMessage.content ?? null;

    // Priedus per API galima ir PRIDĖTI redaguojant (sukčių triukas: „hello“ → paveikslėliai)
    const added = oldMessage.partial
      ? []
      : [...newMessage.attachments.values()].filter((a) => !oldMessage.attachments.has(a.id));

    if (oldContent === newContent && !added.length) return;

    try {
      const author = newMessage.author;
      if (!author) return;

      const url = buildMessageUrl({
        guildId: newMessage.guildId,
        channelId: newMessage.channelId,
        id: newMessage.id,
      });
      const jump = url ? `[Eiti į žinutę](${url})` : '—';

      await logEvent({
        guild: newMessage.guild,
        title: 'Žinutė redaguota',
        description: jump,
        color: 0x7289da,
        fields: [
          {
            name: 'Narys',
            value: `<@${author.id}> (\`${author.tag}\`)`,
            inline: true,
          },
          { name: 'Kanalas', value: formatChannelRef(newMessage), inline: true },
          {
            name: 'Sena',
            value: formatMessageContentCode(oldContent ?? '*(nežinoma)*'),
            inline: false,
          },
          {
            name: 'Nauja',
            value: formatMessageContentCode(newContent),
            inline: false,
          },
          ...(added.length
            ? [{ name: 'Pridėti failai', value: added.map((a) => a.name).join('\n').slice(0, 1000), inline: false }]
            : []),
        ],
      });
    } catch (e) {
      logError('messageEdit', 'Nepavyko užloginti redaguotos žinutės', e);
    }
  });
}
