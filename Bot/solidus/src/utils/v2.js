import {
  ActionRowBuilder,
  ComponentType,
  ContainerBuilder,
  MediaGalleryBuilder,
  MessageFlags,
  MessageFlagsBitField,
  SectionBuilder,
  SeparatorBuilder,
  TextDisplayBuilder,
} from 'discord.js';

/** Discord's limit for all text of one Components V2 message together. */
const MAX_TEXT = 4000;

/** Thin line between two parts. */
export const LINE = Symbol('line');

const gallery = (url) => new MediaGalleryBuilder().addItems((item) => item.setURL(url));

/**
 * A Components V2 message. Every message of the bot is built here.
 *
 * Mentions in V2 text notify people (in an embed they did not), so nobody is pinged unless
 * `allowedMentions` says so.
 *
 * @param {(string | { image: string } | { text: string, thumb: string } | typeof LINE
 *   | ActionRowBuilder | null | undefined | false)[]} parts Contents of the frame; empty ones are skipped
 * @param {{ color?: number, ping?: string } & import('discord.js').BaseMessageOptions} [options]
 *   `ping` is text above the frame
 */
export function v2(parts, { color, ping, flags, ...rest } = {}) {
  let left = MAX_TEXT;
  const display = (text) => {
    const cut = text.length > left ? `${text.slice(0, Math.max(0, left - 1))}…` : text;
    left -= cut.length;
    return new TextDisplayBuilder().setContent(cut);
  };

  const components = ping ? [display(ping)] : [];
  const frame = new ContainerBuilder();
  if (color !== undefined) frame.setAccentColor(color);
  for (const part of parts) {
    if (!part) continue;
    if (part === LINE) frame.addSeparatorComponents(new SeparatorBuilder());
    else if (part instanceof ActionRowBuilder) frame.addActionRowComponents(part);
    else if (part.image) frame.addMediaGalleryComponents(gallery(part.image));
    else if (left < 1) continue;
    else if (part.thumb) {
      frame.addSectionComponents(
        new SectionBuilder().addTextDisplayComponents(display(part.text)).setThumbnailAccessory((t) => t.setURL(part.thumb)),
      );
    } else frame.addTextDisplayComponents(display(part));
  }
  components.push(frame);
  return payload(components, flags, rest);
}

/** Just text, without a frame. */
export function v2Text(text, allowedMentions) {
  return payload([new TextDisplayBuilder().setContent(text.slice(0, MAX_TEXT))], undefined, { allowedMentions });
}

/** Just a picture, without a frame. */
export function v2Image(file) {
  return payload([gallery(`attachment://${file.name}`)], undefined, { files: [file] });
}

function payload(components, flags, rest) {
  return {
    // Cleared so that messages posted before the switch to V2 can be edited into it.
    content: null,
    embeds: [],
    allowedMentions: { parse: [] },
    ...rest,
    components,
    flags: new MessageFlagsBitField([flags ?? 0, MessageFlags.IsComponentsV2]).bitfield,
  };
}

/** `{ content, components }` of a simple reply → V2. Anything already in V2 is left alone. */
export function toV2(options) {
  const { content, components = [], ...rest } = typeof options === 'string' ? { content: options } : options;
  return typeof content === 'string' ? v2([content, ...components], rest) : options;
}

/** Answers to commands and buttons go out as V2, so handlers can keep writing `reply({ content })`. */
export function registerV2Replies(client) {
  client.on('interactionCreate', (interaction) => {
    for (const method of ['reply', 'editReply', 'followUp', 'update']) {
      const send = interaction[method];
      if (send) interaction[method] = (options) => send.call(interaction, toV2(options));
    }
  });
}

/** The same message with its buttons replaced by `row`. */
export function withButtons(message, row) {
  if (!message.flags.has(MessageFlags.IsComponentsV2)) return { components: [row] };
  const components = message.components.map((c) => {
    const json = c.toJSON();
    if (json.type !== ComponentType.Container) return json;
    return { ...json, components: [...json.components.filter((x) => x.type !== ComponentType.ActionRow), row.toJSON()] };
  });
  return { components, flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } };
}

/** Embed-style fields as text: short ones on one line each, long ones under their name. */
export function fieldLines(fields) {
  return fields.map((f) => (f.inline ? `**${f.name}:** ${f.value}` : `**${f.name}**\n${f.value}`)).join('\n');
}
