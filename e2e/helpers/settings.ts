// The two settings UIs (the plugin's settings tab and the board dialog) and what they write
import { browser } from '@wdio/globals';

import { activeLeaf } from './board';
import { closeBoardSettings, openBoardSettings, setting } from './ui';

// Obsidian puts a hidden copy of each dropdown beside it, to measure its width
export const dropdown = 'select.dropdown:not(.is-measuring)';

const tab = '.modal.mod-settings .vertical-tab-content.kanban-plugin__board-settings-modal';

/** Settings > Kanbanksy */
export async function openGlobalSettings() {
  await browser.executeObsidian(({ app }) => {
    // Obsidian 1.15 opens settings in a window of its own unless told not to
    (app.vault as any).setConfig('settingsPopoutWindow', false);
    (app as any).setting.open();
    (app as any).setting.openTabById('kanbanksy');
  });
  await browser.$(tab).waitForDisplayed();
}

export async function closeGlobalSettings() {
  // Not by key or button: Escape does not reach this window's settings in the sandbox
  await browser.executeObsidian(({ app }) => (app as any).setting.close());
  await browser.$('.modal.mod-settings').waitForExist({ reverse: true });
}

/**
 * changeSetting() of ui.ts, for dropdowns too: a boolean flips a toggle to that
 * state, a string picks a dropdown value or fills a text box.
 */
export async function changeSetting(name: string, value: boolean | string) {
  const row = setting(name);
  await row.waitForExist();
  await row.scrollIntoView({ block: 'center' });
  if (typeof value === 'boolean') {
    const toggle = row.$('.checkbox-container');
    const on = ((await toggle.getAttribute('class')) ?? '').includes('is-enabled');
    if (on !== value) await toggle.click();
  } else if (await row.$(dropdown).isExisting()) {
    await row.$(dropdown).selectByAttribute('value', value);
  } else {
    await row.$('input').setValue(value);
  }
  // The plugin applies a change after 1 s and drops it if another one comes first
  await browser.pause(1200);
}

/** Changes one setting of the open board in its dialog */
export async function setBoardSetting(name: string, value: boolean | string) {
  await openBoardSettings();
  await changeSetting(name, value);
  await closeBoardSettings();
}

/** Changes one setting in the settings tab */
export async function setGlobalSetting(name: string, value: boolean | string) {
  await openGlobalSettings();
  await changeSetting(name, value);
  await closeGlobalSettings();
}

/** What the plugin has stored in its data.json */
export async function pluginData(): Promise<Record<string, unknown>> {
  const json: string = await browser.executeObsidian(({ app }) =>
    app.vault.adapter.read(`${app.vault.configDir}/plugins/kanbanksy/data.json`)
  );
  return JSON.parse(json);
}

/** Global settings as a starting point, without the UI. Call before opening a board */
export async function seedGlobal(value: Record<string, unknown>) {
  await browser.executeObsidian(async ({ plugins }, value) => {
    const kanban = (plugins as any).kanbanksy;
    kanban.settings = value;
    kanban.settingsTab.settingsManager.settings = value;
    await kanban.saveSettings();
  }, value);
}

const pathModal = '.modal-container .prompt';

async function openPathPicker(name: string) {
  const row = setting(name);
  await row.waitForExist();
  await row.scrollIntoView({ block: 'center' });
  await row.$('button').click();
  await browser.$(`${pathModal} .suggestion-item:first-child`).waitForDisplayed();
}

/** Picks a path (note template, note folder) in the open settings UI */
export async function pickPath(name: string, value: string) {
  await openPathPicker(name);
  await browser.$(`${pathModal} input`).setValue(value);
  await browser
    .$(`//div[contains(@class, "suggestion-item")][normalize-space()="${value}"]`)
    .click();
  await browser.$(pathModal).waitForExist({ reverse: true });
  await browser.pause(1200);
}

/** The paths a picker offers */
export async function offeredPaths(name: string): Promise<string[]> {
  await openPathPicker(name);
  const paths = await browser.$$(`${pathModal} .suggestion-item`).map((item) => item.getText());
  await browser.keys('Escape');
  await browser.$(pathModal).waitForExist({ reverse: true });
  return paths.sort();
}

/** The rotate icon beside a toggle, dropdown or path */
export async function resetSetting(name: string) {
  const row = setting(name);
  await row.scrollIntoView({ block: 'center' });
  await row.$('[aria-label="Reset to default"]').click();
  await browser.pause(1200);
}

export async function toggleIsOn(name: string) {
  const classes = await setting(name).$('.checkbox-container').getAttribute('class');
  return (classes ?? '').includes('is-enabled');
}

/** Puts a whole value into an input at once, as pasting it does */
export async function paste(input: ReturnType<typeof browser.$>, value: string) {
  await browser.execute(
    (el, value) => {
      const input = el as unknown as HTMLInputElement;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    await input,
    value
  );
  await browser.pause(100);
}

/** A button in the header of the active tab */
export const headerButton = (label: string) =>
  browser.$(`${activeLeaf} .view-actions [aria-label="${label}"]`);
