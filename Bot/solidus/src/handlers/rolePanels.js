import { ROLE_BUTTON_PREFIX, toggleRoleFromButton } from '../services/rolePanels.js';

export function registerRolePanels(client) {
  client.on('interactionCreate', async (interaction) => {
    if (!interaction.isButton() || !interaction.inGuild()) return;
    if (!interaction.customId.startsWith(ROLE_BUTTON_PREFIX)) return;
    await toggleRoleFromButton(interaction).catch((err) => console.error('[role-panels]', err));
  });
}
