// Turning on other plugins. resetVault() turns them off again
import { browser } from '@wdio/globals';

/** Installed, disabled, by wdio.conf.mts */
export const otherPlugins = ['dataview', 'obsidian-tasks-plugin', 'templater-obsidian'] as const;
export type CommunityPlugin = (typeof otherPlugins)[number];

export async function enablePlugin(id: CommunityPlugin) {
  // The plugin checks app.plugins.enabledPlugins, which only AndSave updates
  await browser.executeObsidian(({ app }, id) => (app as any).plugins.enablePluginAndSave(id), id);
  await browser.waitUntil(
    () => browser.executeObsidian(({ app }, id) => !!(app as any).plugins.plugins[id], id),
    { timeoutMsg: `${id} did not load` }
  );
}

/** Daily notes or Templates, with their options (folder, format and so on) */
export async function enableCorePlugin(
  id: 'daily-notes' | 'outline' | 'templates',
  options: Record<string, unknown> = {}
) {
  await browser.executeObsidian(
    async ({ app }, id, options) => {
      const plugin = (app as any).internalPlugins.plugins[id];
      if (!plugin.enabled) await plugin.enable();
      plugin.instance.options = options;
    },
    id,
    options
  );
}
