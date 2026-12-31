import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { VC_LOCK, VC_UNLOCK } from '../constants.js';
import { v2 } from '../utils/v2.js';

/**
 * @param {boolean} locked
 */
export function buildVoicePanel(locked) {
  const state = locked
    ? '🔒 Kanalas **užrakintas** — @everyone negali prisijungti, bet gali matyti kanalą.'
    : '🔓 Kanalas **atviras** — visi gali prisijungti.';

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(locked ? VC_UNLOCK : VC_LOCK)
      .setLabel(locked ? 'Atrakinti' : 'Užrakinti')
      .setEmoji(locked ? '🔓' : '🔒')
      .setStyle(locked ? ButtonStyle.Success : ButtonStyle.Danger),
  );

  return v2(['### Balso kanalo valdymas', state, row], { color: locked ? 0xe03030 : 0x57f287 });
}
