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

/** Picks from a searchable dropdown (note template, note folder) in the open settings UI */
export async function pickChoice(name: string, value: string) {
  const row = setting(name);
  await row.$('.choices').waitForExist();
  await row.scrollIntoView({ block: 'center' });
  await row.$('.choices').click();
  const item = row.$(`.choices__list--dropdown .choices__item[data-value="${value}"]`);
  await item.waitForDisplayed();
  await item.click();
  await browser.pause(1200);
}

/** The values a searchable dropdown offers, without the empty placeholder */
export async function choiceValues(name: string): Promise<string[]> {
  const row = setting(name);
  await row.$('.choices').waitForExist();
  await row.scrollIntoView({ block: 'center' });
  await row.$('.choices').click();
  const values = await browser.execute(
    (el) =>
      Array.from(
        (el as unknown as HTMLElement).querySelectorAll<HTMLElement>(
          '.choices__list--dropdown .choices__item--choice'
        ),
        (item) => item.dataset.value ?? ''
      ),
    await row
  );
  await row.$('.choices').click();
  return values.filter(Boolean).sort();
}

/** The rotate icon beside a toggle or dropdown */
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
