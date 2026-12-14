// Menus, keyboard editing, the date and time pickers, and the settings dialog
import { browser } from '@wdio/globals';

import { card, command, lane } from './board';

export const keys = {
  // Mod in CodeMirror: Command on macOS, Control elsewhere
  mod: process.platform === 'darwin' ? '' : '',
  shift: '',
  enter: '',
  escape: '',
  backspace: '',
  down: '',
  up: '',
  left: '',
  right: '',
};

const overlays =
  '.menu, .modal-container, .suggestion-container, .kanban-plugin__date-picker, .kanban-plugin__time-picker';

export async function closeOverlays() {
  for (let i = 0; i < 6; i++) {
    const open = await browser.execute((s) => !!document.querySelector(s), overlays);
    if (!open) return;
    await browser.keys([keys.escape]);
    await browser.pause(150);
  }
  await browser.execute((s) => document.querySelectorAll(s).forEach((el) => el.remove()), overlays);
}

/** The titles of every item in the open menus */
export function menuTitles(): Promise<string[]> {
  return browser.execute(() =>
    Array.from(document.querySelectorAll('.menu .menu-item-title'), (el) =>
      (el.textContent ?? '').trim()
    )
  );
}

const hasClass = (name: string) =>
  `contains(concat(" ", normalize-space(@class), " "), " ${name} ")`;

const menuItem = (title: string) =>
  browser.$(
    `//div[${hasClass('menu')}]//div[${hasClass('menu-item-title')}][normalize-space(.)="${title}"]`
  );

/** Picks from the open menu. Give the parent title first to go into a submenu */
export async function pickMenu(...titles: string[]) {
  for (const [i, title] of titles.entries()) {
    const item = menuItem(title);
    await item.waitForDisplayed();
    if (i < titles.length - 1) {
      await item.moveTo();
      await menuItem(titles[i + 1]).waitForDisplayed();
    } else {
      await item.click();
    }
  }
}

export async function openCardMenu(laneIndex: number, cardIndex: number) {
  const el = await card(laneIndex, cardIndex);
  await el.$('[aria-label="More options"]').click();
  await menuItem('Edit card').waitForDisplayed();
}

export async function openListMenu(laneIndex: number) {
  const el = await lane(laneIndex);
  await el.$('.kanban-plugin__lane-header-wrapper [aria-label="More options"]').click();
  await menuItem('Edit list').waitForDisplayed();
}

/** Confirms the question shown after "Archive cards", "Archive list" or "Delete list" */
export async function confirmListAction() {
  const button = browser.$('.kanban-plugin__confirm-action-button');
  await button.waitForClickable();
  await button.click();
}

async function focusedEditor() {
  await browser.waitUntil(
    () => browser.execute(() => !!document.activeElement?.classList.contains('cm-content')),
    { timeoutMsg: 'no card or list editor has focus' }
  );
}

/** Types into the focused editor. A newline in the text is Shift+Enter */
export async function type(text: string) {
  await focusedEditor();
  for (const [i, line] of text.split('\n').entries()) {
    if (i) await browser.keys([keys.shift, keys.enter]);
    if (line) await browser.keys(line.split(''));
  }
}

export async function selectAll() {
  await focusedEditor();
  await browser.keys([keys.mod, 'a']);
}

/** "Add a card" at the foot of a list. The form stays open until Escape */
export async function addCard(laneIndex: number, ...titles: string[]) {
  const el = await lane(laneIndex);
  await el.$('.kanban-plugin__new-item-button').click();
  for (const title of titles) {
    await type(title);
    await browser.keys([keys.enter]);
  }
  await browser.keys([keys.escape]);
}

/** Double-click a card, replace its text, press Enter (or Escape to cancel) */
export async function editCard(
  laneIndex: number,
  cardIndex: number,
  text: string,
  finish: 'enter' | 'escape' = 'enter'
) {
  const el = await card(laneIndex, cardIndex);
  await el.$('.kanban-plugin__item-title').doubleClick();
  await selectAll();
  await type(text);
  await browser.keys([finish === 'enter' ? keys.enter : keys.escape]);
}

const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Picks a day (YYYY-MM-DD) in the open date picker, from any month. The picker
 * opens on the card's date, or on today when the card has none.
 */
export async function pickDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  const picker = browser.$('.flatpickr-calendar.inline');
  await picker.waitForDisplayed();
  await picker.$('.flatpickr-monthDropdown-months').selectByAttribute('value', String(month - 1));
  await browser.execute((year) => {
    const input = document.querySelector<HTMLInputElement>('.flatpickr-calendar.inline .cur-year')!;
    input.value = String(year);
    // flatpickr reads the year on keyup
    input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
  }, year);
  await picker.$(`.flatpickr-day[aria-label="${months[month - 1]} ${day}, ${year}"]`).click();
}

/** Picks a time in the open time picker, written in the board's time format */
export async function pickTime(time: string) {
  const item = browser.$(`.kanban-plugin__time-picker-item[data-value="${time}"]`);
  await item.waitForExist();
  await item.scrollIntoView({ block: 'center' });
  await item.click();
}

const settingsModal = '.modal.kanban-plugin__board-settings-modal';

/** The row of a setting, found by its name, in whichever settings UI is open */
export function setting(name: string) {
  return browser.$(
    `//*[${hasClass('kanban-plugin__board-settings-modal')}]//div[${hasClass('setting-item')}]` +
      `[.//div[${hasClass('setting-item-name')}][normalize-space(.)="${name}"]]`
  );
}

export async function openBoardSettings() {
  await command('kanbanksy:open-board-settings');
  await browser.$(settingsModal).waitForDisplayed();
}

export async function closeBoardSettings() {
  await browser.keys([keys.escape]);
  await browser.$(settingsModal).waitForExist({ reverse: true });
}

/**
 * Changes one setting of the open board in its dialog. A boolean flips a toggle
 * to that state, a string picks a dropdown value or fills a text box.
 *
 * The plugin applies a change after 1 s and drops it if another setting changes
 * first, so this waits before returning.
 */
export async function setBoardSetting(name: string, value: boolean | string) {
  await openBoardSettings();
  await changeSetting(name, value);
  await closeBoardSettings();
}

export async function changeSetting(name: string, value: boolean | string) {
  const row = setting(name);
  await row.waitForExist();
  await row.scrollIntoView({ block: 'center' });
  if (typeof value === 'boolean') {
    const toggle = row.$('.checkbox-container');
    const on = ((await toggle.getAttribute('class')) ?? '').includes('is-enabled');
    if (on !== value) await toggle.click();
  } else if (await row.$('select.dropdown').isExisting()) {
    await row.$('select.dropdown').selectByAttribute('value', value);
  } else {
    await row.$('input').setValue(value);
  }
  await browser.pause(1200);
}
