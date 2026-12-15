// The 'settings' rows of e2e/FEATURES.md. Fixtures: e2e/vault/settings/
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';

import { useVault } from '../../helpers/area';
import {
  activeLeaf,
  archive,
  board,
  command,
  frontmatter,
  list,
  openBoard,
  openFile,
  settings,
} from '../../helpers/board';
import { drag } from '../../helpers/dnd';
import { knownFailure } from '../../helpers/knownFailure';
import { enableCorePlugin, enablePlugin } from '../../helpers/plugins';
import {
  changeSetting,
  choiceValues,
  closeGlobalSettings,
  dropdown,
  headerButton,
  openGlobalSettings,
  paste,
  pickChoice,
  pluginData,
  resetSetting,
  seedGlobal,
  setBoardSetting,
  setGlobalSetting,
  toggleIsOn,
} from '../../helpers/settings';
import {
  addCard,
  closeBoardSettings,
  confirmListAction,
  keys,
  openBoardSettings,
  openCardMenu,
  openListMenu,
  pickDate,
  pickMenu,
  pickTime,
  setting,
  type,
} from '../../helpers/ui';
import {
  expectFile,
  expectUnchanged,
  fixture,
  readVaultFile,
  vaultFileExists,
  waitForChange,
  writeVaultFile,
} from '../../helpers/vault';

const path = 'Settings.md';
const other = 'Other.md';

const todo = ['- [ ] Water the plants', '- [ ] Sharpen the pencils'];
const done = ['**Complete**', '- [x] Oil the gate hinge'];

interface Contents {
  todo?: string[];
  done?: string[];
  archived?: string[];
  settings?: Record<string, unknown>;
}

const file = (c: Contents = {}) =>
  board(
    list('To do', ...(c.todo ?? todo)) +
      list('Done', ...(c.done ?? done)) +
      (c.archived ? archive(...c.archived) : ''),
    c.settings
  );

/** Writes a file and waits until Obsidian has read it */
async function put(target: string, content: string) {
  await writeVaultFile(target, content);
  await browser.waitUntil(() =>
    browser.executeObsidian(({ app }, target) => {
      const file = app.vault.getAbstractFileByPath(target);
      return !!file && !!app.metadataCache.getFileCache(file as any);
    }, target)
  );
}

async function open(content = file(), target = path) {
  await put(target, content);
  await openBoard(target);
}

/** A day near today, as YYYY-MM-DD unless another format is given */
const day = (offset: number, format = 'YYYY-MM-DD'): Promise<string> =>
  browser.executeObsidian(
    ({ obsidian }, offset, format) => obsidian.moment().add(offset, 'day').format(format),
    offset,
    format
  );

const texts = (selector: string): Promise<string[]> =>
  browser.execute(
    (s) => Array.from(document.querySelectorAll(s), (el) => (el.textContent ?? '').trim()),
    `${activeLeaf} ${selector}`
  );

async function expectTexts(selector: string, expected: string[]) {
  let actual: string[] = [];
  await browser
    .waitUntil(async () => {
      actual = await texts(selector);
      return JSON.stringify(actual) === JSON.stringify(expected);
    })
    .catch(() => {});
  assert.deepEqual(actual, expected, selector);
}

const expectCount = async (selector: string, count: number) => {
  let actual = -1;
  await browser
    .waitUntil(async () => (actual = (await texts(selector)).length) === count)
    .catch(() => {});
  assert.equal(actual, count, selector);
};

const cardText = '.kanban-plugin__item-markdown';
const cardBox = '.kanban-plugin__item input.task-list-item-checkbox';
// Dates in the card body carry the same class, so this one names the footer
const footerDate = '.kanban-plugin__item-metadata .kanban-plugin__item-metadata-date';
const bodyDate = '.kanban-plugin__preview-date';
const count = '.kanban-plugin__lane-title-count';

/** An inline style or CSS variable of the first element that matches */
const styleOf = (selector: string, property: string): Promise<string> =>
  browser.execute(
    (s, p) => document.querySelector<HTMLElement>(s)?.style.getPropertyValue(p) ?? 'no element',
    `${activeLeaf} ${selector}`,
    property
  );

async function expectStyle(selector: string, property: string, expected: string) {
  let actual = '';
  await browser
    .waitUntil(async () => (actual = await styleOf(selector, property)) === expected)
    .catch(() => {});
  assert.equal(actual, expected, `${selector} ${property}`);
}

const $ = (selector: string) => browser.$(`${activeLeaf} ${selector}`);

/** The add-card editor of a list, left open */
async function openCardForm(laneIndex: number) {
  const lanes = await browser.$$(`${activeLeaf} .kanban-plugin__lane-wrapper`);
  await lanes[laneIndex].$('.kanban-plugin__new-item-button').click();
}

async function editDate(cardIndex: number, date: string, label = 'Edit date') {
  await openCardMenu(0, cardIndex);
  await pickMenu(label);
  await pickDate(date);
}

/** Closes the active tab and opens the board again, so it is read from the file */
async function reopen(target = path) {
  await browser.executeObsidian(({ app }) => (app.workspace as any).activeLeaf.detach());
  await browser.pause(300);
  await openBoard(target);
}

/** Templates is a core plugin that is on in a new vault */
const disableTemplates = () =>
  browser.executeObsidian(async ({ app }) => {
    const plugin = (app as any).internalPlugins.plugins.templates;
    if (plugin.enabled) await plugin.disable();
  });

const viewCommand = (view: 'board' | 'table' | 'list') => command(`kanbanksy:view-${view}`);

/** Opens a board that is saved in table view, which has no lists to wait for */
async function openTable(content: string) {
  await put(path, content);
  await openFile(path);
  await $('.kanban-plugin__table-wrapper tbody tr:first-child').waitForExist();
}

const tableFile = (c: Contents = {}) =>
  file({ ...c, settings: { ...c.settings } })
    .replace('kanban-plugin: board\n', 'kanban-plugin: table\n')
    .replace('{"kanban-plugin":"board"', '{"kanban-plugin":"table"');

/** The two places a setting can be changed */
const places = [
  { where: 'settings tab', global: true },
  { where: 'board dialog', global: false },
];

describe('settings', function () {
  useVault('settings');

  afterEach(async function () {
    // resetVault() does not put these back
    await browser.executeObsidian(({ app }) => {
      (app.vault as any).setConfig('rightToLeft', false);
      (app.vault as any).setConfig('newFileFolderPath', '/');
      (app.vault as any).setConfig('settingsPopoutWindow', undefined);
    });
    // A settings change is applied 1 s late and must not reach the next test
    await browser.pause(300);
  });

  it('opens its fixture board', async function () {
    assert.equal(await fixture('settings', path), file());
    await openBoard(path);
    await expectTexts(cardText, ['Water the plants', 'Sharpen the pencils', 'Oil the gate hinge']);
  });

  describe('where settings are stored', function () {
    it('S01 a change in the settings tab goes to data.json and re-renders every open board', async function () {
      await openBoard(path);
      await browser.executeObsidian(async ({ app }) => {
        const leaf = app.workspace.getLeaf('split');
        await leaf.openFile(app.vault.getAbstractFileByPath('Other.md') as any);
      });
      await browser.waitUntil(async () => (await browser.$$('.kanban-plugin__item')).length === 4);
      assert.equal(
        (await browser.$$(`.kanban-plugin__item input.task-list-item-checkbox`)).length,
        0
      );

      await setGlobalSetting('Display card checkbox', true);

      await browser.waitUntil(
        async () =>
          (await browser.$$(`.kanban-plugin__item input.task-list-item-checkbox`)).length === 4,
        { timeoutMsg: 'both boards should show checkboxes' }
      );
      assert.deepEqual(await pluginData(), { 'show-checkboxes': true });
      await expectUnchanged(path, file());
    });

    it('S02 the board dialog writes to the settings block of that board only', async function () {
      const untouched = await fixture('settings', other);
      await openBoard(other);
      await openBoard(path);
      await setBoardSetting('Display card checkbox', true);
      await expectFile(path, file({ settings: { 'show-checkboxes': true } }));
      await expectCount(cardBox, 3);
      assert.equal(await readVaultFile(other), untouched);
      assert.deepEqual(await pluginData(), {});
    });

    it('S03 a board toggle overrides the global one', async function () {
      await openBoard(path);
      await setGlobalSetting('Display card checkbox', true);
      await expectCount(cardBox, 3);
      await setBoardSetting('Display card checkbox', false);
      await expectCount(cardBox, 0);
      await expectFile(path, file({ settings: { 'show-checkboxes': false } }));
    });

    it('S03 a board dropdown overrides the global one', async function () {
      await openBoard(path);
      await setGlobalSetting('Prepend / append new cards', 'prepend');
      await setBoardSetting('Prepend / append new cards', 'append');
      await addCard(0, 'Fix the latch');
      await expectFile(
        path,
        file({
          todo: [...todo, '- [ ] Fix the latch'],
          settings: { 'new-card-insertion-method': 'append' },
        })
      );
    });

    knownFailure('BUG-S1', 'a board label overrides a global one for the same key', async (bug) => {
      const key = { metadataKey: 'status', shouldHideLabel: false, containsMarkdown: false };
      await seedGlobal({ 'metadata-keys': [{ ...key, label: 'Global label' }] });
      await open(
        file({
          todo: ['- [ ] Visit [[Alpha]]'],
          settings: { 'metadata-keys': [{ ...key, label: 'Board label' }] },
        })
      );
      await $('.kanban-plugin__meta-value').waitForExist();
      await expectTexts('.kanban-plugin__meta-value', ['growing']);
      const labels = await texts('.kanban-plugin__meta-key');
      await bug(() => assert.deepEqual(labels, ['Board label']));
    });

    it('S04 reset on a board toggle removes its key, and the global value applies', async function () {
      await seedGlobal({ 'show-checkboxes': true });
      await open(file({ settings: { 'show-checkboxes': false } }));
      await expectCount(cardBox, 0);
      await openBoardSettings();
      await resetSetting('Display card checkbox');
      assert.equal(await toggleIsOn('Display card checkbox'), true);
      await closeBoardSettings();
      await expectCount(cardBox, 3);
      await expectFile(path, file({ settings: {} }));
    });

    it('S04 reset in the settings tab removes the key from data.json', async function () {
      await openBoard(path);
      await setGlobalSetting('Display card checkbox', true);
      await expectCount(cardBox, 3);
      await openGlobalSettings();
      await resetSetting('Display card checkbox');
      assert.equal(await toggleIsOn('Display card checkbox'), false);
      await closeGlobalSettings();
      await expectCount(cardBox, 0);
      assert.deepEqual(await pluginData(), {});
    });

    it('S04 reset on a dropdown removes its key, and the global value applies', async function () {
      await enablePlugin('dataview');
      const card = ['- [ ] Paint [mood:: calm]'];
      await seedGlobal({ 'inline-metadata-position': 'footer' });
      await open(file({ todo: card, settings: { 'inline-metadata-position': 'body' } }));
      await expectCount('.kanban-plugin__item-task-inline-metadata-item', 0);
      await openBoardSettings();
      await resetSetting('Inline metadata position');
      assert.equal(await setting('Inline metadata position').$(dropdown).getValue(), 'footer');
      await closeBoardSettings();
      await expectCount('.kanban-plugin__item-task-inline-metadata-item', 1);
      await expectFile(path, file({ todo: card, settings: {} }));
    });

    it('S04 reset shows every header button toggle on again', async function () {
      const toggles = {
        'Add a list': 'show-add-list',
        'Archive completed cards': 'show-archive-all',
        'Open as markdown': 'show-view-as-markdown',
        'Open board settings': 'show-board-settings',
        'Search...': 'show-search',
        'Board view': 'show-set-view',
      };
      const off = Object.fromEntries(Object.values(toggles).map((key) => [key, false]));
      await open(file({ settings: off }));
      await headerButton('Search...').waitForExist({ reverse: true });
      await openBoardSettings();
      for (const name of Object.keys(toggles)) {
        await resetSetting(name);
        assert.equal(await toggleIsOn(name), true, name);
      }
      await headerButton('Search...').waitForExist();
      await expectFile(path, file({ settings: {} }));
    });

    it('S04 reset shows "Move dates" off again', async function () {
      const card = ['- [ ] Water the plants @{2030-03-01}'];
      await open(file({ todo: card, settings: { 'move-dates': true } }));
      await expectCount(footerDate, 1);
      await openBoardSettings();
      await resetSetting('Move dates to card footer');
      await expectCount(footerDate, 0);
      await expectFile(path, file({ todo: card, settings: {} }));
      assert.equal(await toggleIsOn('Move dates to card footer'), false);
    });

    it('S04 reset shows "Move task data" off again', async function () {
      await open(file({ settings: { 'move-task-metadata': true } }));
      await openBoardSettings();
      await resetSetting('Move task data to card footer');
      await expectFile(path, file({ settings: {} }));
      assert.equal(await toggleIsOn('Move task data to card footer'), false);
    });

    it('S05 applies a setting from the frontmatter and moves it to the settings block', async function () {
      const lists = list('To do', ...todo) + list('Done', ...done);
      const before = frontmatter('show-checkboxes: true') + lists + '\n\n' + settings();
      await open(before);
      await expectCount(cardBox, 3);
      await expectUnchanged(path, before);
      await addCard(0, 'Fix the latch');
      await expectFile(
        path,
        file({ todo: [...todo, '- [ ] Fix the latch'], settings: { 'show-checkboxes': true } })
      );
    });

    it('S06 re-renders when sync changes a setting', async function () {
      await openBoard(path);
      const synced = file({ settings: { 'show-checkboxes': true, 'lane-width': 400 } });
      await writeVaultFile(path, synced);
      await expectCount(cardBox, 3);
      await expectStyle('.kanban-plugin__lane-wrapper', 'width', '400px');
      await expectUnchanged(path, synced);
    });

    knownFailure('BUG-S9', 'a setting that sync removes stays removed', async (bug) => {
      await open(file({ settings: { 'show-checkboxes': true } }));
      await expectCount(cardBox, 3);
      // The new width shows that the synced file has been read
      const synced = file({ settings: { 'lane-width': 400 } });
      await writeVaultFile(path, synced);
      await expectStyle('.kanban-plugin__lane-wrapper', 'width', '400px');
      await addCard(0, 'Later');
      const after = await waitForChange(path, synced);
      assert.ok(after.includes('- [ ] Later'), after);
      await bug(() =>
        assert.equal(
          after,
          file({ todo: [...todo, '- [ ] Later'], settings: { 'lane-width': 400 } })
        )
      );
    });

    it('S06 keeps a card that sync brings together with a setting', async function () {
      const card = ['- [ ] Buy twine #garden'];
      const colors = [{ tagKey: '#garden', color: 'red', backgroundColor: 'blue' }];
      await open(file({ todo: card }));
      const synced = file({
        todo: [...card, '- [ ] Added on the phone'],
        settings: { 'tag-colors': colors },
      });
      await writeVaultFile(path, synced);
      await expectStyle(`${cardText} a.tag`, '--tag-color', 'red');
      await addCard(1, 'Later');
      const after = await waitForChange(path, synced);
      assert.ok(after.includes('- [x] Later'), after);
      assert.ok(after.includes('- [ ] Added on the phone'), after);
    });

    it('S02 a change in the board dialog keeps cards that arrived while it was open', async function () {
      await openBoard(path);
      await openBoardSettings();
      const synced = file({ todo: [...todo, '- [ ] Added on the phone'] });
      await writeVaultFile(path, synced);
      // The board behind the dialog shows the new card before anything is changed
      await expectTexts(cardText, [
        'Water the plants',
        'Sharpen the pencils',
        'Added on the phone',
        'Oil the gate hinge',
      ]);
      await changeSetting('Display card checkbox', true);
      await closeBoardSettings();
      const after = await waitForChange(path, synced);
      assert.ok(after.includes('"show-checkboxes":true'), after);
      assert.equal(
        after,
        file({
          todo: [...todo, '- [ ] Added on the phone'],
          settings: { 'show-checkboxes': true },
        })
      );
    });

    it('S02 a change in the board dialog keeps a setting that arrived while it was open', async function () {
      await openBoard(path);
      await openBoardSettings();
      const synced = file({ settings: { 'lane-width': 400 } });
      await writeVaultFile(path, synced);
      await expectStyle('.kanban-plugin__lane-wrapper', 'width', '400px');
      await changeSetting('Display card checkbox', true);
      await closeBoardSettings();
      await expectFile(path, file({ settings: { 'lane-width': 400, 'show-checkboxes': true } }));
    });

    it('S02 keeps both of two board settings changed within a second', async function () {
      await openBoard(path);
      await openBoardSettings();
      await setting('Display card checkbox').$('.checkbox-container').click();
      await setting('Hide card counts in list titles').$('.checkbox-container').click();
      await browser.pause(1500);
      await closeBoardSettings();
      const after = await waitForChange(path, file());
      assert.ok(after.includes('"hide-card-count":true'), after);
      assert.equal(after, file({ settings: { 'show-checkboxes': true, 'hide-card-count': true } }));
    });

    it('S01 keeps both of two global settings changed within a second', async function () {
      await openGlobalSettings();
      await setting('Display card checkbox').$('.checkbox-container').click();
      await setting('Hide card counts in list titles').$('.checkbox-container').click();
      await browser.pause(1500);
      await closeGlobalSettings();
      const data = await pluginData();
      assert.equal(data['hide-card-count'], true);
      assert.deepEqual(data, { 'show-checkboxes': true, 'hide-card-count': true });
    });
  });

  describe('views and layout', function () {
    it('S07 the view commands write the board format', async function () {
      await openBoard(path);
      const lists = list('To do', ...todo) + list('Done', ...done);
      const as = (view: string) =>
        `---\nkanban-plugin: ${view}\n---\n\n` + lists + '\n\n' + settings();
      await viewCommand('table');
      await $('.kanban-plugin__table-wrapper').waitForExist();
      await expectFile(path, as('table'));
      await viewCommand('list');
      await $('.kanban-plugin__board.kanban-plugin__vertical').waitForExist();
      await expectFile(path, as('list'));
      await viewCommand('board');
      await $('.kanban-plugin__board.kanban-plugin__horizontal').waitForExist();
      await expectFile(path, as('board'));
    });

    it('S08 the list chevron saves which lists are collapsed, and reopening keeps it', async function () {
      await openBoard(path);
      await (await browser.$$(`${activeLeaf} .kanban-plugin__lane-collapse`))[1].click();
      await expectCount('.kanban-plugin__lane-wrapper.collapse-horizontal', 1);
      const saved = file({ settings: { 'list-collapse': [null, true] } });
      await expectFile(path, saved);

      await browser.executeObsidian(({ app }) => app.workspace.activeLeaf!.detach());
      await openFile(path);
      await expectCount('.kanban-plugin__lane-wrapper.collapse-horizontal', 1);
      await expectCount('.kanban-plugin__item', 2);
      await expectUnchanged(path, saved);
    });

    async function resizeFirstColumn(by: number) {
      const resizer = $('.kanban-plugin__table-wrapper th:first-child .resizer');
      await resizer.waitForExist();
      const { x, y } = await resizer.getLocation();
      const { width, height } = await resizer.getSize();
      const from = { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
      await drag(from, { x: from.x + by, y: from.y });
    }

    const columnWidth = () => styleOf('.kanban-plugin__table-wrapper th > div', 'width');

    it('S09 dragging a table column edge saves the column width', async function () {
      await openTable(tableFile());
      assert.equal(await columnWidth(), '272px');
      await resizeFirstColumn(100);
      await expectFile(path, tableFile({ settings: { 'table-sizing': { card: 372 } } }));
      assert.equal(await columnWidth(), '372px');
    });

    it('S61 right-to-left flips the direction of column resizing', async function () {
      await browser.executeObsidian(({ app }) => (app.vault as any).setConfig('rightToLeft', true));
      await openTable(tableFile());
      await $('.kanban-plugin__table-wrapper th:first-child .resizer.rtl').waitForExist();
      assert.equal(await columnWidth(), '272px');
      await resizeFirstColumn(-100);
      await expectFile(path, tableFile({ settings: { 'table-sizing': { card: 372 } } }));
    });
  });

  describe('cards and lists', function () {
    it('S10 "Display card checkbox" in the settings tab and on a board', async function () {
      await openBoard(path);
      await expectCount(cardBox, 0);
      await setGlobalSetting('Display card checkbox', true);
      await expectCount(cardBox, 3);
      await expectUnchanged(path, file());
      await setGlobalSetting('Display card checkbox', false);
      await expectCount(cardBox, 0);
      await setBoardSetting('Display card checkbox', true);
      await expectCount(cardBox, 3);
      await expectFile(path, file({ settings: { 'show-checkboxes': true } }));
    });

    // Under 'enter', Enter is a new line and Shift+Enter submits. The default is the reverse
    async function typeCard(submit: 'enter' | 'shift-enter') {
      await openCardForm(0);
      await type('Buy twine');
      await browser.keys(submit === 'enter' ? [keys.shift, keys.enter] : [keys.enter]);
      await type('the green one');
      await browser.keys(submit === 'enter' ? [keys.enter] : [keys.shift, keys.enter]);
      await browser.keys([keys.escape]);
    }

    async function typeList(submit: 'enter' | 'shift-enter') {
      await command('kanbanksy:add-kanban-lane');
      await type('Someday');
      await browser.keys(submit === 'enter' ? [keys.enter] : [keys.shift, keys.enter]);
      await expectCount('.kanban-plugin__lane-wrapper', 3);
      await $('.kanban-plugin__lane-action-cancel').click();
    }

    const withList = (c: Contents) =>
      file(c).replace('\n\n\n\n\n%% kanban', `\n\n\n## Someday\n\n\n\n\n\n%% kanban`);

    for (const { where, global } of places) {
      it(`S11 "New line trigger" from the ${where} swaps Enter and Shift+Enter`, async function () {
        await openBoard(path);
        const set = global ? setGlobalSetting : setBoardSetting;
        await set('New line trigger', 'enter');
        await typeCard('shift-enter');
        await typeList('shift-enter');
        const lists =
          list('To do', ...todo, '- [ ] Buy twine\n\tthe green one') +
          list('Done', ...done) +
          list('Someday');
        const block = global ? settings() : settings({ 'new-line-trigger': 'enter' });
        const saved = await waitForChange(path, await fixture('settings', path));
        await expectFile(
          path,
          // The list-collapse key is written when a list is added
          frontmatter() + lists + '\n\n' + block.replace('}\n```', ',"list-collapse":[false]}\n```')
        ).catch((e) => {
          throw new Error(`${e.message}\n${saved}`);
        });
        if (global) assert.deepEqual(await pluginData(), { 'new-line-trigger': 'enter' });
      });
    }

    it('S11 by default Enter submits a card and a list', async function () {
      await openBoard(path);
      await typeCard('enter');
      await typeList('enter');
      await expectFile(
        path,
        frontmatter() +
          list('To do', ...todo, '- [ ] Buy twine\n\tthe green one') +
          list('Done', ...done) +
          list('Someday') +
          '\n\n' +
          settings({ 'list-collapse': [false] })
      );
    });

    const insertions = [
      { value: 'append', order: [...todo, '- [ ] Fix the latch'], form: false },
      { value: 'prepend', order: ['- [ ] Fix the latch', ...todo], form: false },
      { value: 'prepend-compact', order: ['- [ ] Fix the latch', ...todo], form: true },
    ];
    for (const { value, order, form } of insertions) {
      it(`S12 "${value}" from the settings tab places new cards and the add button`, async function () {
        await openBoard(path);
        // Set something else first, so that choosing the default is a real change
        if (value === 'append') await setGlobalSetting('Prepend / append new cards', 'prepend');
        await setGlobalSetting('Prepend / append new cards', value);
        const lane = (await browser.$$(`${activeLeaf} .kanban-plugin__lane-wrapper`))[0];
        if (form) {
          assert.equal(await lane.$('.kanban-plugin__new-item-button').isExisting(), false);
          await lane.$('[aria-label="Add a card"]').click();
          await type('Fix the latch');
          await browser.keys([keys.enter]);
          await browser.keys([keys.escape]);
        } else {
          const above = await browser.execute((s) => {
            const lane = document.querySelector(s)!;
            const button = lane.querySelector('.kanban-plugin__item-button-wrapper')!;
            const items = lane.querySelector('.kanban-plugin__lane-items')!;
            return button.getBoundingClientRect().top < items.getBoundingClientRect().top;
          }, `${activeLeaf} .kanban-plugin__lane-wrapper`);
          assert.equal(above, value === 'prepend');
          await addCard(0, 'Fix the latch');
        }
        await expectFile(path, file({ todo: order }));
      });
    }

    it('S12 "Prepend / append new cards" on a board', async function () {
      await openBoard(path);
      await setBoardSetting('Prepend / append new cards', 'prepend');
      await addCard(0, 'Fix the latch');
      await expectFile(
        path,
        file({
          todo: ['- [ ] Fix the latch', ...todo],
          settings: { 'new-card-insertion-method': 'prepend' },
        })
      );
    });

    it('S13 "Hide card counts in list titles" in the settings tab and on a board', async function () {
      await openBoard(path);
      await expectTexts(count, ['2', '1']);
      await setGlobalSetting('Hide card counts in list titles', true);
      await expectCount(count, 0);
      await expectUnchanged(path, file());
      await setGlobalSetting('Hide card counts in list titles', false);
      await expectTexts(count, ['2', '1']);
      await setBoardSetting('Hide card counts in list titles', true);
      await expectCount(count, 0);
      await expectFile(path, file({ settings: { 'hide-card-count': true } }));
    });

    const laneWidth = async () =>
      (await (await browser.$$(`${activeLeaf} .kanban-plugin__lane-wrapper`))[0].getSize()).width;

    it('S14 "List width" in the settings tab and on a board', async function () {
      await openBoard(path);
      await setGlobalSetting('List width', '400');
      await expectStyle('.kanban-plugin__lane-wrapper', 'width', '400px');
      assert.equal(await laneWidth(), 400);
      assert.deepEqual(await pluginData(), { 'lane-width': 400 });
      await setBoardSetting('List width', '320');
      await expectStyle('.kanban-plugin__lane-wrapper', 'width', '320px');
      assert.equal(await laneWidth(), 320);
      await expectFile(path, file({ settings: { 'lane-width': 320 } }));
    });

    it('S14 an invalid list width is marked, and the key is removed', async function () {
      await open(file({ settings: { 'lane-width': 400 } }));
      await openBoardSettings();
      const input = setting('List width').$('input');
      await changeSetting('List width', '-5');
      assert.ok(((await input.getAttribute('class')) ?? '').split(' ').includes('error'));
      await closeBoardSettings();
      await expectStyle('.kanban-plugin__lane-wrapper', 'width', '');
      await expectFile(path, file({ settings: {} }));
    });

    const fullWidth = 'Expand lists to full width in list view';

    for (const { where, global } of places) {
      it(`S15 "${fullWidth}" from the ${where} applies in list view only`, async function () {
        await openBoard(path);
        await (global ? setGlobalSetting : setBoardSetting)(fullWidth, true);
        await expectStyle('.kanban-plugin__lane-wrapper', 'width', '');
        await viewCommand('list');
        await expectStyle('.kanban-plugin__lane-wrapper', 'width', '100%');
        // The frontmatter and the settings block can be written one after the other
        const block = settings(global ? {} : { 'full-list-lane-width': true });
        await browser
          .waitUntil(async () => {
            const text = await readVaultFile(path);
            return text.includes('plugin: list') && text.endsWith(block);
          })
          .catch(() => {});
        assert.ok((await readVaultFile(path)).includes('plugin: list'), await readVaultFile(path));
        assert.ok((await readVaultFile(path)).endsWith(block), await readVaultFile(path));
        if (global) assert.deepEqual(await pluginData(), { 'full-list-lane-width': true });
      });
    }
  });

  describe('archive limit', function () {
    const archived = ['- [x] First old one', '- [x] Second old one', '- [x] Third old one'];
    const max = 'Maximum number of archived cards';

    it('S16 a board limit drops the oldest archived cards', async function () {
      await open(file({ archived }));
      await setBoardSetting(max, '2');
      await expectFile(
        path,
        file({ archived: archived.slice(1), settings: { 'max-archive-size': 2 } })
      );
      await openCardMenu(0, 0);
      await pickMenu('Archive card');
      await expectFile(
        path,
        file({
          todo: [todo[1]],
          archived: [archived[2], todo[0]],
          settings: { 'max-archive-size': 2 },
        })
      );
    });

    it('S16 a global limit trims open boards, and no limit keeps everything', async function () {
      await open(file({ archived }));
      await expectUnchanged(path, file({ archived }));
      await setGlobalSetting(max, '1');
      await expectFile(path, file({ archived: archived.slice(2) }));
      assert.deepEqual(await pluginData(), { 'max-archive-size': 1 });
    });

    it('S16 the limit keeps the cards a list has just archived', async function () {
      const settingsBlock = { 'max-archive-size': 2 };
      const before = file({ archived: archived.slice(1), settings: settingsBlock });
      await open(before);
      await openListMenu(0);
      await pickMenu('Archive cards');
      await confirmListAction();
      await expectCount('.kanban-plugin__item', 1);
      await expectFile(path, file({ todo: [], archived: todo, settings: settingsBlock }));
    });

    it('S16 the limit keeps the cards of a list that has just been archived', async function () {
      const settingsBlock = { 'max-archive-size': 2 };
      await open(file({ archived: archived.slice(1), settings: settingsBlock }));
      await openListMenu(0);
      await pickMenu('Archive list');
      await confirmListAction();
      await expectFile(
        path,
        board(list('Done', ...done) + archive(...todo), { ...settingsBlock, 'list-collapse': [] })
      );
    });

    it('S16 a board can set -1 to lift a global limit', async function () {
      await seedGlobal({ 'max-archive-size': 2 });
      await open(file({ archived: archived.slice(1) }));
      await openBoardSettings();
      await changeSetting(max, '-1');
      const input = setting(max).$('input');
      assert.equal(await input.getValue(), '-1');
      const classes = (await input.getAttribute('class')) ?? '';
      assert.ok(!classes.split(' ').includes('error'), 'marked as invalid');
      await closeBoardSettings();
      await openCardMenu(0, 0);
      await pickMenu('Archive card');
      await expectFile(
        path,
        file({
          todo: [todo[1]],
          archived: [...archived.slice(1), todo[0]],
          settings: { 'max-archive-size': -1 },
        })
      );
    });

    it('S16 a limit of 0 keeps no archived cards', async function () {
      await open(file({ archived }));
      await setBoardSetting(max, '0');
      await expectFile(path, file({ settings: { 'max-archive-size': 0 } }));
      // A limit of 0 must not look like no limit when the dialog is opened again
      await openBoardSettings();
      assert.equal(await setting(max).$('input').getValue(), '0');
      await closeBoardSettings();
    });
  });

  describe('new notes from cards', function () {
    const template = 'Note template';
    const folder = 'Note folder';
    const note = 'Water the plants.md';

    async function newNote() {
      await openCardMenu(0, 0);
      await pickMenu('New note from card');
    }

    const linked = (c: Contents = {}) =>
      file({ todo: ['- [ ] [[Water the plants]]', todo[1]], ...c });

    async function expectContent(target: string, expected: string) {
      let actual = '';
      await browser
        .waitUntil(async () => {
          if (!(await vaultFileExists(target))) return false;
          return (actual = await readVaultFile(target)) === expected;
        })
        .catch(() => {});
      assert.equal(actual, expected);
    }

    it('S17 "Note template" with no template plugin: global, then the board over it', async function () {
      await disableTemplates();
      await openBoard(path);
      await openGlobalSettings();
      await pickChoice(template, 'Plain.md');
      await closeGlobalSettings();
      assert.deepEqual(await pluginData(), { 'new-note-template': 'Plain.md' });
      await newNote();
      await expectContent(note, 'Another plain note.\n');
      await expectFile(path, linked());

      await openBoard(other);
      await openBoardSettings();
      await pickChoice(template, 'Notes/Keep.md');
      await closeBoardSettings();
      await openCardMenu(0, 0);
      await pickMenu('New note from card');
      await expectContent('Sweep the shed.md', 'A plain note.\n');
      await browser.waitUntil(async () =>
        (await readVaultFile(other)).includes('"new-note-template":"Notes/Keep.md"')
      );
    });

    it('S17 "Note template" is run by core Templates', async function () {
      await enableCorePlugin('templates', { folder: 'Templates' });
      await openBoard(path);
      await openBoardSettings();
      await pickChoice(template, 'Templates/Card.md');
      await closeBoardSettings();
      await newNote();
      await expectContent(note, '# Water the plants\n\nFrom the core template\n');
      await expectFile(path, linked({ settings: { 'new-note-template': 'Templates/Card.md' } }));
    });

    it('S17 "Note template" is run by Templater', async function () {
      await enablePlugin('templater-obsidian');
      await openBoard(path);
      await openBoardSettings();
      await pickChoice(template, 'Templater/Run.md');
      await closeBoardSettings();
      await newNote();
      await expectContent(note, '# Water the plants\n\nFrom the Templater template\n');
      await expectFile(path, linked({ settings: { 'new-note-template': 'Templater/Run.md' } }));
    });

    it('S18 "Note folder" in the settings tab and on a board', async function () {
      await openBoard(path);
      await openGlobalSettings();
      await pickChoice(folder, 'Notes');
      await closeGlobalSettings();
      assert.deepEqual(await pluginData(), { 'new-note-folder': 'Notes' });
      await newNote();
      await expectContent('Notes/Water the plants.md', '');
      await expectFile(path, linked());

      await openBoard(other);
      await openBoardSettings();
      await pickChoice(folder, 'Linked');
      await closeBoardSettings();
      await openCardMenu(0, 0);
      await pickMenu('New note from card');
      await expectContent('Linked/Sweep the shed.md', '');
    });

    it('S18 without a note folder, new notes follow the vault setting', async function () {
      await browser.executeObsidian(({ app }) => {
        (app.vault as any).setConfig('newFileLocation', 'folder');
        (app.vault as any).setConfig('newFileFolderPath', 'Notes');
      });
      await openBoard(path);
      await newNote();
      await expectContent('Notes/Water the plants.md', '');
    });

    it('S19 the template list holds the files of the Templates folder', async function () {
      await enableCorePlugin('templates', { folder: 'Templates' });
      await openBoard(path);
      await openBoardSettings();
      assert.deepEqual(await choiceValues(template), ['Templates/Card.md']);
      assert.ok(!(await setting(template).getText()).includes('No template plugins'));
    });

    it('S19 without a template plugin it lists every file and says so', async function () {
      await disableTemplates();
      await openBoard(path);
      await openGlobalSettings();
      const text = await setting(template).getText();
      assert.ok(text.includes('Note: No template plugins are currently enabled.'), text);
      const values = await choiceValues(template);
      assert.ok(values.includes('Plain.md') && values.includes('Templates/Card.md'), `${values}`);
    });

    knownFailure('BUG-S10', 'the Templater folder limits the template list', async (bug) => {
      await disableTemplates();
      await enablePlugin('templater-obsidian');
      // The key Templater 2.27.0 saves its folder under
      await browser.executeObsidian(({ app }) => {
        (app as any).plugins.plugins['templater-obsidian'].settings.templates_folder = 'Templater';
      });
      await openBoard(path);
      await openBoardSettings();
      const values = await choiceValues(template);
      assert.ok(values.includes('Templater/Run.md'), `${values}`);
      await bug(() => assert.deepEqual(values, ['Templater/Run.md']));
    });
  });

  describe('tags', function () {
    const card = ['- [ ] Buy twine #garden'];
    const footerTag = '.kanban-plugin__item-tags a.tag';
    const bodyTag = `${cardText} a.tag`;

    it('S20 "Move tags to card footer" in the settings tab and on a board', async function () {
      await open(file({ todo: card }));
      await expectTexts(bodyTag, ['#garden']);
      await expectCount(footerTag, 0);
      await setGlobalSetting('Move tags to card footer', true);
      await expectTexts(footerTag, ['#garden']);
      await expectCount(bodyTag, 0);
      await expectUnchanged(path, file({ todo: card }));
      await setGlobalSetting('Move tags to card footer', false);
      await expectCount(footerTag, 0);
      await setBoardSetting('Move tags to card footer', true);
      await expectTexts(footerTag, ['#garden']);
      await expectCount(bodyTag, 0);
      await expectFile(path, file({ todo: card, settings: { 'move-tags': true } }));
    });

    const searchQuery = () =>
      browser.execute(
        () =>
          document.querySelector<HTMLInputElement>(
            '.workspace-leaf-content[data-type="search"] .search-input-container input'
          )?.value ?? ''
      );

    for (const place of ['body', 'footer'] as const) {
      const tag = place === 'body' ? bodyTag : footerTag;
      const moved = { 'move-tags': place === 'footer' };

      it(`S21 a tag in the card ${place} opens Obsidian search by default`, async function () {
        await open(file({ todo: card, settings: moved }));
        await $(tag).click();
        await browser.waitUntil(async () => (await searchQuery()) === 'tag:#garden', {
          timeoutMsg: 'Obsidian search did not open for the tag',
        });
        await expectCount('.kanban-plugin__filter-input', 0);
      });

      const from = place === 'body' ? 'on a board' : 'in the settings tab';
      it(`S21 "Tag click action" set to board search ${from}, for a tag in the card ${place}`, async function () {
        await open(file({ todo: [...card, todo[0]], settings: moved }));
        if (place === 'body') await setBoardSetting('Tag click action', 'kanban');
        else await setGlobalSetting('Tag click action', 'kanban');
        await $(tag).click();
        await $('.kanban-plugin__filter-input').waitForExist();
        assert.equal(await $('.kanban-plugin__filter-input').getValue(), '#garden');
        await expectCount('.kanban-plugin__item', 1);
      });
    }

    const tagged = ['- [ ] Alpha #a', '- [ ] Bravo #b', '- [ ] Charlie #c'];
    const addTag =
      '.kanban-plugin__tag-sort-input-wrapper .kanban-plugin__setting-key-input-wrapper';
    const modalTags = () =>
      browser.execute(() =>
        Array.from(
          document.querySelectorAll<HTMLInputElement>(
            '.kanban-plugin__tag-sort-input-wrapper .kanban-plugin__setting-item-wrapper input'
          ),
          (input) => input.value
        )
      );

    async function typeTag(name: string, finish: 'enter' | 'button' | 'escape' = 'enter') {
      const input = browser.$(`${addTag} input`);
      await input.scrollIntoView({ block: 'center' });
      await input.click();
      await browser.keys(name.split(''));
      if (finish === 'button') await browser.$(`${addTag} button`).click();
      else await browser.keys([finish === 'enter' ? keys.enter : keys.escape]);
      await browser.pause(1200);
    }

    const sortByTags = async () => {
      await openListMenu(0);
      await pickMenu('Sort by', 'Sort by tags');
    };

    it('S22 "Tag sort order" from a board decides the list sort by tags', async function () {
      await open(file({ todo: tagged }));
      await openBoardSettings();
      await typeTag('c');
      await typeTag('a');
      await closeBoardSettings();
      await sortByTags();
      await expectFile(
        path,
        file({
          todo: [tagged[2], tagged[0], tagged[1]],
          settings: { 'tag-sort': [{ tag: '#c' }, { tag: '#a' }] },
        })
      );
    });

    it('S22 "Tag sort order" from the settings tab decides the table sort by tags', async function () {
      await openTable(tableFile({ todo: tagged, done: [], settings: { 'move-tags': true } }));
      await openGlobalSettings();
      await typeTag('c');
      await typeTag('b');
      await closeGlobalSettings();
      assert.deepEqual(await pluginData(), { 'tag-sort': [{ tag: '#c' }, { tag: '#b' }] });
      const header = browser.$(
        `//div[contains(@class,"kanban-plugin__table-header")][normalize-space(.)="Tags"]`
      );
      await header.click();
      await expectTexts(`.kanban-plugin__table-wrapper ${cardText}`, ['Charlie', 'Bravo', 'Alpha']);
      await header.click();
      await expectTexts(`.kanban-plugin__table-wrapper ${cardText}`, ['Alpha', 'Bravo', 'Charlie']);
    });

    it('S23 the tag sort editor adds, clears, deletes and reorders tags', async function () {
      await openBoard(path);
      await openBoardSettings();
      await typeTag('a');
      await typeTag('#b', 'button');
      await typeTag('dropped', 'escape');
      if (!(await browser.$('.modal.kanban-plugin__board-settings-modal').isExisting())) {
        await openBoardSettings();
      }
      await typeTag('c');
      assert.deepEqual(await modalTags(), ['#a', '#b', '#c']);

      const rows = '.kanban-plugin__tag-sort-input-wrapper .kanban-plugin__setting-item-wrapper';
      let items = await browser.$$(rows);
      await items[1].$('[aria-label="Delete"]').click();
      await browser.pause(1200);
      assert.deepEqual(await modalTags(), ['#a', '#c']);

      items = await browser.$$(rows);
      await items[1].$('[aria-label="Drag to rearrange"]').scrollIntoView({ block: 'center' });
      const center = async (el: ReturnType<typeof browser.$>) => {
        const { x, y } = await el.getLocation();
        const { width, height } = await el.getSize();
        return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
      };
      const from = await center(items[1].$('[aria-label="Drag to rearrange"]'));
      const to = await center(items[0].$('[aria-label="Drag to rearrange"]'));
      await drag(from, { x: to.x, y: to.y - 10 });
      await browser.pause(1200);
      assert.deepEqual(await modalTags(), ['#c', '#a']);
      await closeBoardSettings();
      await expectFile(path, file({ settings: { 'tag-sort': [{ tag: '#c' }, { tag: '#a' }] } }));
    });

    const colorRow = '.kanban-plugin__tag-color-input-wrapper .kanban-plugin__setting-item-wrapper';
    const colorInputs = async () => browser.$$(`${colorRow} input`);

    async function addTagColor() {
      const button = browser.$(
        '.kanban-plugin__tag-color-input-wrapper .kanban-plugin__add-tag-color-button'
      );
      await button.scrollIntoView({ block: 'center' });
      await button.click();
      await browser.$(colorRow).waitForExist();
    }

    /** Fills the only row of the tag colour editor: tag, background, text */
    async function fillTagColor(tag: string, background: string, text: string) {
      await addTagColor();
      const inputs = await colorInputs();
      await inputs[0].click();
      await browser.keys(tag.split(''));
      await paste((await colorInputs())[1] as any, background);
      await paste((await colorInputs())[2] as any, text);
      await browser.pause(1200);
    }

    const red = 'rgba(255, 0, 0, 1)';
    const blue = 'rgba(0, 0, 255, 1)';
    const garden = { tagKey: '#garden', color: blue, backgroundColor: red };

    for (const { where, global } of places) {
      it(`S24 "Tag colors" from the ${where} colour tags in the body and the footer`, async function () {
        await open(file({ todo: card }));
        await (global ? openGlobalSettings() : openBoardSettings());
        await fillTagColor('garden', red, blue);
        await (global ? closeGlobalSettings() : closeBoardSettings());
        await expectStyle(bodyTag, '--tag-color', blue);
        await expectStyle(bodyTag, '--tag-background', red);
        if (global) {
          assert.deepEqual(await pluginData(), { 'tag-colors': [garden] });
          await expectUnchanged(path, file({ todo: card }));
          await setGlobalSetting('Move tags to card footer', true);
        } else {
          await setBoardSetting('Move tags to card footer', true);
          await expectFile(
            path,
            file({ todo: card, settings: { 'tag-colors': [garden], 'move-tags': true } })
          );
        }
        await expectStyle(footerTag, '--tag-color', blue);
        await expectStyle(footerTag, '--tag-background', red);
      });
    }

    it('S25 the tag colour editor saves new entries without colours and deletes them', async function () {
      await openBoard(path);
      await openBoardSettings();
      await addTagColor();
      await browser.pause(1200);
      await closeBoardSettings();
      await expectFile(
        path,
        file({ settings: { 'tag-colors': [{ tagKey: '', color: '', backgroundColor: '' }] } })
      );
      await openBoardSettings();
      await browser.$(`${colorRow} [aria-label="Delete"]`).click();
      await browser.pause(1200);
      await closeBoardSettings();
      await expectFile(path, file({ settings: { 'tag-colors': [] } }));
    });

    knownFailure('BUG-S5', 'a six digit hex colour can be typed into a colour box', async (bug) => {
      await openBoard(path);
      await openBoardSettings();
      await addTagColor();
      const input = (await colorInputs())[1];
      await input.click();
      await browser.keys([keys.mod, 'a']);
      await browser.keys('#ff8800'.split(''));
      const typed = await input.getValue();
      assert.notEqual(typed, '');
      await bug(() => assert.equal(typed, '#ff8800'));
    });

    it('S26 cards get a class for each tag', async function () {
      await open(file({ todo: ['- [ ] Buy twine #garden #shed/tools', todo[0]] }));
      const classes = await browser.execute(
        (s) =>
          Array.from(document.querySelectorAll(s), (el) =>
            Array.from(el.classList).filter((c) => c.startsWith('has-tag-'))
          ),
        `${activeLeaf} .kanban-plugin__item`
      );
      assert.deepEqual(classes, [['has-tag-garden', 'has-tag-shed/tools'], [], []]);
    });
  });

  describe('dates and times', function () {
    const moveDates = 'Move dates to card footer';
    const dated = ['- [ ] Label the jars @{2030-03-01}'];
    const picker = '.kanban-plugin__date-picker';

    it('S27 "Move dates to card footer" in the settings tab and on a board', async function () {
      await open(file({ todo: dated }));
      await expectTexts(`${cardText} ${bodyDate}`, ['2030-03-01']);
      await setGlobalSetting(moveDates, true);
      await expectTexts(footerDate, ['2030-03-01']);
      await expectCount(bodyDate, 0);
      await expectTexts(cardText, ['Label the jars', 'Oil the gate hinge']);
      await expectUnchanged(path, file({ todo: dated }));
      await setGlobalSetting(moveDates, false);
      await expectTexts(`${cardText} ${bodyDate}`, ['2030-03-01']);
      await setBoardSetting(moveDates, true);
      await expectTexts(footerDate, ['2030-03-01']);
      await expectTexts(cardText, ['Label the jars', 'Oil the gate hinge']);
      await expectFile(path, file({ todo: dated, settings: { 'move-dates': true } }));
    });

    for (const { where, global } of places) {
      const set = global ? setGlobalSetting : setBoardSetting;
      const block = (value: Record<string, unknown>) => (global ? {} : value);

      it(`S28 "Date trigger" from the ${where} is used to read and write dates`, async function () {
        const cards = ['- [ ] Label the jars due:{2030-03-01}', '- [ ] Fold the sheets'];
        await open(file({ todo: cards }));
        await expectCount(bodyDate, 0);
        await set('Date trigger', 'due:');
        await expectTexts(bodyDate, ['2030-03-01']);
        await editDate(0, '2031-07-15');
        await editDate(1, '2031-07-16', 'Add date');
        // Typing the trigger in a card editor opens the date picker
        await openCardForm(0);
        await type('Air the rugs due:');
        await browser.$(picker).waitForExist();
        await pickDate('2031-07-17');
        // Enter sent at once after the pick is lost
        await browser.pause(500);
        await browser.keys([keys.enter]);
        await browser.keys([keys.escape]);
        await expectFile(
          path,
          file({
            todo: [
              '- [ ] Label the jars due:{2031-07-15}',
              '- [ ] Fold the sheets due:{2031-07-16}',
              '- [ ] Air the rugs due:{2031-07-17}',
            ],
            settings: block({ 'date-trigger': 'due:' }),
          })
        );
      });

      it(`S29 "Time trigger" from the ${where} is used to read and write times`, async function () {
        const cards = [
          '- [ ] Call Robin @{2030-03-01} at:{10:30}',
          '- [ ] Fold the sheets @{2030-03-01}',
        ];
        await open(file({ todo: cards }));
        await expectCount('.kanban-plugin__preview-time', 0);
        await set('Time trigger', 'at:');
        await expectTexts('.kanban-plugin__preview-time', ['10:30']);
        await openCardMenu(0, 0);
        await pickMenu('Edit time');
        await pickTime('11:45');
        await openCardMenu(0, 1);
        await pickMenu('Add time');
        await pickTime('09:15');
        await openCardForm(0);
        await type('Air the rugs at:');
        const suggestion = browser.$('//div[contains(@class,"suggestion-item")][.="14:00"]');
        await suggestion.waitForExist();
        await suggestion.scrollIntoView({ block: 'center' });
        await suggestion.click();
        await browser.pause(500);
        await browser.keys([keys.enter]);
        await browser.keys([keys.escape]);
        await expectFile(
          path,
          file({
            todo: [
              '- [ ] Call Robin @{2030-03-01} at:{11:45}',
              '- [ ] Fold the sheets @{2030-03-01} at:{09:15}',
              '- [ ] Air the rugs at:{14:00}',
            ],
            settings: block({ 'time-trigger': 'at:' }),
          })
        );
      });

      it(`S30 "Date format" from the ${where} is used to read and write dates`, async function () {
        const cards = ['- [ ] Label the jars @{01/03/2030}'];
        await open(file({ todo: cards, settings: { 'move-dates': true } }));
        await set('Date format', 'DD/MM/YYYY');
        // On a board the dates shown do not follow until it is reopened: BUG-S8
        if (!global) await reopen();
        await expectTexts(footerDate, ['01/03/2030']);
        await editDate(0, '2031-07-15');
        await expectFile(
          path,
          file({
            todo: ['- [ ] Label the jars @{15/07/2031}'],
            settings: { 'move-dates': true, ...block({ 'date-format': 'DD/MM/YYYY' }) },
          })
        );
        if (!global) await reopen();
        await expectTexts(footerDate, ['15/07/2031']);
      });

      it(`S31 "Time format" from the ${where} is used to read and write times`, async function () {
        const cards = ['- [ ] Call Robin @{2030-03-01} @@{2:30 pm}'];
        await open(file({ todo: cards, settings: { 'move-dates': true } }));
        await set('Time format', 'h:mm a');
        await openCardMenu(0, 0);
        await pickMenu('Edit time');
        assert.equal(
          await browser.$('.kanban-plugin__time-picker-item.is-selected').getText(),
          '2:30 pm'
        );
        await pickTime('4:15 pm');
        await expectFile(
          path,
          file({
            todo: ['- [ ] Call Robin @{2030-03-01} @@{4:15 pm}'],
            settings: { 'move-dates': true, ...block({ 'time-format': 'h:mm a' }) },
          })
        );
      });
    }

    knownFailure('BUG-S8', 'a board "Date format" change shows in its dates', async (bug) => {
      const cards = ['- [ ] Label the jars @{01/03/2030}'];
      await open(file({ todo: cards, settings: { 'move-dates': true } }));
      await setBoardSetting('Date format', 'DD/MM/YYYY');
      await expectFile(
        path,
        file({ todo: cards, settings: { 'move-dates': true, 'date-format': 'DD/MM/YYYY' } })
      );
      await browser
        .waitUntil(async () => (await texts(footerDate))[0] === '01/03/2030', { timeout: 3000 })
        .catch(() => {});
      const shown = await texts(footerDate);
      await bug(() => assert.deepEqual(shown, ['01/03/2030']));
    });

    const defaults = [
      { from: 'Daily notes', id: 'daily-notes' as const, options: { format: 'DD.MM.YYYY' } },
      { from: 'Templates', id: 'templates' as const, options: { dateFormat: 'DD.MM.YYYY' } },
    ];
    for (const { from, id, options } of defaults) {
      it(`S30 the default date format comes from ${from}`, async function () {
        await enableCorePlugin(id, options);
        await open(file({ todo: ['- [ ] Label the jars @{01.03.2030}', todo[0]] }));
        await expectTexts(bodyDate, ['01.03.2030']);
        await editDate(1, '2031-07-15', 'Add date');
        await expectFile(
          path,
          file({
            todo: ['- [ ] Label the jars @{01.03.2030}', '- [ ] Water the plants @{15.07.2031}'],
          })
        );
      });
    }

    it('S31 the default time format comes from Templates', async function () {
      await enableCorePlugin('templates', { timeFormat: 'HH.mm' });
      await open(file({ todo: [`${todo[0]} @{2030-03-01}`] }));
      await openCardMenu(0, 0);
      await pickMenu('Add time');
      await pickTime('16.15');
      await expectFile(path, file({ todo: [`${todo[0]} @{2030-03-01} @@{16.15}`] }));
    });

    const display = 'Date display format';

    it('S32 "Date display format" from the settings tab changes what is shown, not the file', async function () {
      await open(file({ todo: dated }));
      await setGlobalSetting(display, 'D MMM YYYY');
      await expectTexts(bodyDate, ['1 Mar 2030']);
      await setGlobalSetting(moveDates, true);
      await expectTexts(footerDate, ['1 Mar 2030']);
      assert.deepEqual(await pluginData(), {
        'date-display-format': 'D MMM YYYY',
        'move-dates': true,
      });
      await expectUnchanged(path, file({ todo: dated }));
    });

    it('S32 "Date display format" on a board changes the date in the footer', async function () {
      await open(file({ todo: dated, settings: { 'move-dates': true } }));
      await setBoardSetting(display, 'D MMM YYYY');
      await expectTexts(footerDate, ['1 Mar 2030']);
      await expectFile(
        path,
        file({
          todo: dated,
          settings: { 'move-dates': true, 'date-display-format': 'D MMM YYYY' },
        })
      );
    });

    knownFailure(
      'BUG-S6',
      'a board display format applies to a date in the card body',
      async (bug) => {
        await open(file({ todo: dated }));
        await setBoardSetting(display, 'D MMM YYYY');
        await expectFile(
          path,
          file({ todo: dated, settings: { 'date-display-format': 'D MMM YYYY' } })
        );
        const shown = await texts(bodyDate);
        await bug(() => assert.deepEqual(shown, ['1 Mar 2030']));
      }
    );

    it('S33 a linked date with a time of day shows the time too', async function () {
      const key = (metadataKey: string) => ({
        metadataKey,
        label: '',
        shouldHideLabel: false,
        containsMarkdown: false,
      });
      await open(
        file({
          todo: ['- [ ] Visit [[Alpha]]'],
          settings: {
            'metadata-keys': [key('when'), key('day')],
            'date-display-format': 'D MMM YYYY',
            'time-format': 'h:mm a',
          },
        })
      );
      await expectTexts('.kanban-plugin__meta-value', ['15 Jul 2031 2:30 pm', '16 Jul 2031']);
    });

    const relative = 'Show relative date';
    const relativeText = '.kanban-plugin__item-metadata-date-relative';

    for (const { where, global } of places) {
      it(`S34 "${relative}" from the ${where}`, async function () {
        const cards = await Promise.all(
          [0, -1, 1, 5].map(async (n) => `- [ ] Card ${n} @{${await day(n)}}`)
        );
        await open(file({ todo: cards }));
        await expectCount(relativeText, 0);
        await (global ? setGlobalSetting : setBoardSetting)(relative, true);
        await expectTexts(relativeText, ['today', 'yesterday', 'tomorrow', 'in 5 days']);
        if (global) assert.deepEqual(await pluginData(), { 'show-relative-date': true });
        else {
          await expectFile(path, file({ todo: cards, settings: { 'show-relative-date': true } }));
        }
      });
    }

    const linkDates = 'Link dates to daily notes';
    const dateLink = '.kanban-plugin__preview-date-link a.internal-link';

    for (const { where, global } of places) {
      it(`S35 "${linkDates}" from the ${where} writes and shows dates as links`, async function () {
        await enableCorePlugin('daily-notes', { folder: 'Daily' });
        await openBoard(path);
        await (global ? setGlobalSetting : setBoardSetting)(linkDates, true);
        await editDate(0, '2031-07-15', 'Add date');
        const block: Record<string, unknown> = global ? {} : { 'link-date-to-daily-note': true };
        const cards = ['- [ ] Water the plants @[[2031-07-15]]', todo[1]];
        await expectFile(path, file({ todo: cards, settings: block }));
        await expectTexts(dateLink, ['2031-07-15']);
        await (global ? setGlobalSetting : setBoardSetting)(moveDates, true);
        await expectTexts(`${footerDate} a.internal-link`, ['2031-07-15']);
        await editDate(0, '2031-07-16');
        await expectTexts(`${footerDate} a.internal-link`, ['2031-07-16']);
        await expectFile(
          path,
          file({
            todo: ['- [ ] Water the plants @[[2031-07-16]]', todo[1]],
            settings: global ? {} : { ...block, 'move-dates': true },
          })
        );
      });
    }

    it('S35 linked dates are markdown links when the vault uses them', async function () {
      await enableCorePlugin('daily-notes', { folder: 'Daily' });
      await browser.executeObsidian(({ app }) =>
        (app.vault as any).setConfig('useMarkdownLinks', true)
      );
      await open(file({ settings: { 'link-date-to-daily-note': true } }));
      await editDate(0, '2031-07-15', 'Add date');
      await expectFile(
        path,
        file({
          todo: ['- [ ] Water the plants @[2031-07-15](Daily/2031-07-15.md)', todo[1]],
          settings: { 'link-date-to-daily-note': true },
        })
      );
    });

    knownFailure(
      'BUG-S7',
      '"Edit date" works on a date written before linking was on',
      async (bug) => {
        await enableCorePlugin('daily-notes', { folder: 'Daily' });
        await open(file({ todo: dated }));
        await setBoardSetting(linkDates, true);
        const before = file({ todo: dated, settings: { 'link-date-to-daily-note': true } });
        await expectFile(path, before);
        await editDate(0, '2031-07-15');
        await browser.pause(3500);
        const after = await readVaultFile(path);
        await bug(() =>
          assert.equal(
            after,
            file({
              todo: ['- [ ] Label the jars @[[2031-07-15]]'],
              settings: { 'link-date-to-daily-note': true },
            })
          )
        );
      }
    );

    const dateColors = '.kanban-plugin__date-color-input-wrapper';
    const rules = `${dateColors} .kanban-plugin__setting-item-wrapper`;

    interface Rule {
      is: 'today' | 'before' | 'after' | 'between';
      color: keyof typeof rgb;
      distance?: string;
      unit?: string;
      direction?: 'before' | 'after';
    }

    /** Adds a rule in the open settings UI and fills it */
    async function addRule(rule: Rule) {
      const before = (await browser.$$(rules)).length;
      const button = browser.$(`${dateColors} .kanban-plugin__add-tag-color-button`);
      await button.scrollIntoView({ block: 'center' });
      await button.click();
      await browser.waitUntil(async () => (await browser.$$(rules)).length === before + 1);
      const row = async () => (await browser.$$(rules))[before];
      const select = async (i: number) => (await (await row()).$$('select.dropdown'))[i];
      await (await select(0)).selectByAttribute('value', rule.is);
      if (rule.distance) await (await row()).$('input[type="number"]').setValue(rule.distance);
      if (rule.unit) {
        await (await (await row()).$$('select.dropdown'))[1].selectByAttribute('value', rule.unit);
      }
      if (rule.direction) {
        await (
          await (await row()).$$('select.dropdown')
        )[2].selectByAttribute('value', rule.direction);
      }
      // The first colour box is the background
      const input = (await (await row()).$$('.kanban-plugin__color-picker-wrapper input'))[0];
      await paste(input as any, rgb[rule.color]);
      await browser.pause(1200);
    }

    const rgb = {
      red: 'rgba(255, 0, 0, 1)',
      blue: 'rgba(0, 0, 255, 1)',
      green: 'rgba(0, 128, 0, 1)',
      gold: 'rgba(255, 215, 0, 1)',
    };

    /** The background colour set on the date of each card, '' for none */
    const backgrounds = (selector: string) =>
      browser.execute(
        (s) =>
          Array.from(document.querySelectorAll<HTMLElement>(s), (el) =>
            el.style.getPropertyValue('--date-background-color')
          ),
        `${activeLeaf} ${selector}`
      );

    async function expectBackgrounds(selector: string, expected: string[]) {
      let actual: string[] = [];
      await browser
        .waitUntil(async () => {
          actual = await backgrounds(selector);
          return JSON.stringify(actual) === JSON.stringify(expected);
        })
        .catch(() => {});
      assert.deepEqual(actual, expected, selector);
    }

    const datedCards = (offsets: number[]) =>
      Promise.all(offsets.map(async (n) => `- [ ] Card ${n} @{${await day(n)}}`));

    for (const { where, global } of places) {
      it(`S36 "Display date colors" from the ${where} colour body and footer dates`, async function () {
        const cards = await datedCards([0, -5]);
        await open(file({ todo: cards }));
        await (global ? openGlobalSettings() : openBoardSettings());
        await addRule({ is: 'today', color: 'red' });
        await (global ? closeGlobalSettings() : closeBoardSettings());
        const body = '.kanban-plugin__preview-date-wrapper';
        const footer = '.kanban-plugin__item-metadata-date-wrapper';
        await expectBackgrounds(body, [rgb.red, '']);
        if (global) {
          const data = await pluginData();
          assert.equal((data['date-colors'] as any[])[0].backgroundColor, rgb.red);
          await expectUnchanged(path, file({ todo: cards }));
        }
        await (global ? setGlobalSetting : setBoardSetting)(moveDates, true);
        await expectBackgrounds(footer, [rgb.red, '']);
        if (!global) {
          const rule = {
            distance: 1,
            unit: 'days',
            direction: 'after',
            isToday: true,
            backgroundColor: rgb.red,
          };
          await expectFile(
            path,
            file({ todo: cards, settings: { 'date-colors': [rule], 'move-dates': true } })
          );
        }
      });
    }

    it('S36 date colours reach the table and linked metadata', async function () {
      const rules = [{ isToday: true, backgroundColor: rgb.red }];
      await put('Linked/Gamma.md', `---\nday: ${await day(0)}\n---\n`);
      const settingsBlock = {
        'move-dates': true,
        'date-colors': rules,
        'metadata-keys': [
          { metadataKey: 'day', label: '', shouldHideLabel: false, containsMarkdown: false },
        ],
      };
      await open(
        file({
          todo: [`- [ ] Visit [[Gamma]] @{${await day(0)}}`],
          done: [],
          settings: settingsBlock,
        })
      );
      await expectBackgrounds('.kanban-plugin__meta-value .kanban-plugin__date', [rgb.red]);
      await viewCommand('table');
      await expectBackgrounds(
        '.kanban-plugin__table-wrapper .kanban-plugin__item-metadata-date-wrapper',
        [rgb.red]
      );
    });

    it('S37 the rules editor: today wins over ranges, and rules can be deleted', async function () {
      // today, 2 days ago, in 2 days, in 30 days
      const cards = await datedCards([0, -2, 2, 30]);
      await open(file({ todo: cards }));
      await openBoardSettings();
      await addRule({ is: 'between', distance: '3', direction: 'after', color: 'gold' });
      await addRule({ is: 'today', color: 'red' });
      await addRule({ is: 'before', color: 'blue' });
      await addRule({ is: 'after', color: 'green' });
      await closeBoardSettings();
      const body = '.kanban-plugin__preview-date-wrapper';
      await expectBackgrounds(body, [rgb.red, rgb.blue, rgb.gold, rgb.green]);
      const saved = [
        {
          isToday: false,
          distance: 3,
          unit: 'days',
          direction: 'after',
          backgroundColor: rgb.gold,
        },
        { distance: 1, unit: 'days', direction: 'after', isToday: true, backgroundColor: rgb.red },
        {
          distance: 1,
          unit: 'days',
          direction: 'after',
          isBefore: true,
          backgroundColor: rgb.blue,
        },
        {
          distance: 1,
          unit: 'days',
          direction: 'after',
          isAfter: true,
          backgroundColor: rgb.green,
        },
      ];
      await expectFile(path, file({ todo: cards, settings: { 'date-colors': saved } }));

      await openBoardSettings();
      await (await browser.$$(rules))[1].$('[aria-label="Delete"]').click();
      await browser.pause(1200);
      await closeBoardSettings();
      // Without the rule for today, the range that starts today takes it
      await expectBackgrounds(body, [rgb.gold, rgb.blue, rgb.gold, rgb.green]);
      await expectFile(
        path,
        file({ todo: cards, settings: { 'date-colors': [saved[0], saved[2], saved[3]] } })
      );
    });

    const ranges = [
      { unit: 'hours', distance: '72', inside: 1 },
      { unit: 'weeks', distance: '2', inside: 10 },
      { unit: 'months', distance: '2', inside: 40 },
    ];
    for (const { unit, distance, inside } of ranges) {
      it(`S37 a range in ${unit} before now`, async function () {
        const cards = await datedCards([-inside, inside, -100]);
        await open(file({ todo: cards }));
        await openBoardSettings();
        await addRule({ is: 'between', distance, unit, direction: 'before', color: 'red' });
        await closeBoardSettings();
        await expectBackgrounds('.kanban-plugin__preview-date-wrapper', [rgb.red, '', '']);
      });
    }

    it('S38 cards are classed as past, today or future', async function () {
      await open(file({ todo: await datedCards([-1, 0, 1]) }));
      const classes = await browser.execute(
        (s) =>
          Array.from(document.querySelectorAll(s), (el) =>
            Array.from(el.classList).filter((c) => /^is-(past|today|future)$/.test(c))
          ),
        `${activeLeaf} .kanban-plugin__item`
      );
      assert.deepEqual(classes, [['is-past'], ['is-today'], ['is-future'], []]);
    });

    const weekStart = 'Calendar: first day of week';

    async function firstWeekday() {
      await openCardMenu(0, 0);
      await pickMenu('Add date');
      await browser.$('.flatpickr-calendar.inline').waitForDisplayed();
      const weekday = (await browser.$$('.flatpickr-weekday'))[0];
      const text = (await weekday.getText()).trim();
      await browser.keys([keys.escape]);
      await browser.$(picker).waitForExist({ reverse: true });
      return text;
    }

    it('S43 "Calendar: first day of week" in the settings tab and on a board', async function () {
      await openBoard(path);
      assert.equal(await firstWeekday(), 'Sun');
      await setGlobalSetting(weekStart, '1');
      assert.equal(await firstWeekday(), 'Mon');
      assert.deepEqual(await pluginData(), { 'date-picker-week-start': 1 });
      await setBoardSetting(weekStart, '3');
      assert.equal(await firstWeekday(), 'Wed');
      await expectFile(path, file({ settings: { 'date-picker-week-start': 3 } }));
    });

    it('S43 a board can start the week on Sunday over a global Monday', async function () {
      await seedGlobal({ 'date-picker-week-start': 1 });
      await openBoard(path);
      assert.equal(await firstWeekday(), 'Mon');
      await setBoardSetting(weekStart, '0');
      await expectFile(path, file({ settings: { 'date-picker-week-start': 0 } }));
      assert.equal(await firstWeekday(), 'Sun');
    });
  });

  describe('archive stamps', function () {
    const withDate = 'Add date and time to archived cards';
    const after = 'Add archive date/time after card title';
    const separator = 'Archive date/time separator';
    const format = 'Archive date/time format';

    async function archiveCard() {
      await openCardMenu(0, 0);
      await pickMenu('Archive card');
    }

    const stamp = /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.source;

    for (const { where, global } of places) {
      it(`S39 "${withDate}" from the ${where}`, async function () {
        await openBoard(path);
        await (global ? setGlobalSetting : setBoardSetting)(withDate, true);
        const before = file({ settings: global ? {} : { 'archive-with-date': true } });
        await expectFile(path, before);
        await archiveCard();
        const saved = await waitForChange(path, before);
        const written = saved.match(new RegExp(`- \\[ \\] (${stamp}) Water the plants`));
        assert.ok(written, saved);
        assert.equal(written[1].slice(0, 10), await day(0));
        assert.equal(
          saved,
          file({
            todo: [todo[1]],
            archived: [written[0]],
            settings: global ? {} : { 'archive-with-date': true },
          })
        );
      });
    }

    // Brackets make moment write the text as it is, so the file is exact
    const stamped = { 'archive-with-date': true, 'archive-date-format': '[STAMP]' };
    const plants = '- [ ] STAMP Water the plants';
    const pencils = '- [ ] STAMP Sharpen the pencils';
    const hinge = '- [x] STAMP Oil the gate hinge';

    const routes: Array<{ name: string; run: () => Promise<unknown>; expected: () => string }> = [
      {
        name: 'the button on a card in a Complete list',
        run: () => $('[aria-label="Archive card"]').click(),
        expected: () => file({ done: ['**Complete**'], archived: [hinge] }),
      },
      {
        name: '"Archive completed cards"',
        run: () => command('kanbanksy:archive-completed-cards'),
        expected: () => file({ done: ['**Complete**'], archived: [hinge] }),
      },
      {
        name: 'the list menu "Archive cards"',
        run: async () => {
          await openListMenu(0);
          await pickMenu('Archive cards');
          await confirmListAction();
        },
        expected: () => file({ todo: [], archived: [plants, pencils] }),
      },
      {
        name: 'the list menu "Archive list"',
        run: async () => {
          await openListMenu(0);
          await pickMenu('Archive list');
          await confirmListAction();
        },
        expected: () =>
          board(list('Done', ...done) + archive(plants, pencils), { 'list-collapse': [] }),
      },
    ];

    for (const route of routes) {
      it(`S39 cards archived through ${route.name} are stamped`, async function () {
        await seedGlobal(stamped);
        await openBoard(path);
        await route.run();
        await expectFile(path, route.expected());
      });
    }

    const variants = [
      {
        row: 'S40',
        name: after,
        value: true as boolean | string,
        key: 'append-archive-date',
        saved: true as unknown,
        line: '- [ ] Water the plants STAMP',
        seed: stamped as Record<string, unknown>,
      },
      {
        row: 'S41',
        name: separator,
        value: '::',
        key: 'archive-date-separator',
        saved: '::',
        line: '- [ ] STAMP :: Water the plants',
        seed: stamped,
      },
      {
        row: 'S42',
        name: format,
        value: '[DAY] YYYY',
        key: 'archive-date-format',
        saved: '[DAY] YYYY',
        line: '- [ ] DAY YEAR Water the plants',
        seed: { 'archive-with-date': true },
      },
    ];

    for (const v of variants) {
      for (const { where, global } of places) {
        it(`${v.row} "${v.name}" from the ${where}`, async function () {
          const line = v.line.replace('YEAR', await day(0, 'YYYY'));
          await seedGlobal(v.seed);
          await openBoard(path);
          await (global ? setGlobalSetting : setBoardSetting)(v.name, v.value);
          if (global) assert.deepEqual(await pluginData(), { ...v.seed, [v.key]: v.saved });
          await archiveCard();
          await expectFile(
            path,
            file({
              todo: [todo[1]],
              archived: [line],
              settings: global ? {} : { [v.key]: v.saved },
            })
          );
        });
      }
    }

    it('S42 the default stamp uses the date and time formats', async function () {
      const block = {
        'archive-with-date': true,
        'date-format': 'YYYY',
        'time-format': '[at] YYYY',
      };
      await open(file({ settings: block }));
      await archiveCard();
      const year = await day(0, 'YYYY');
      await expectFile(
        path,
        file({
          todo: [todo[1]],
          archived: [`- [ ] ${year} at ${year} Water the plants`],
          settings: block,
        })
      );
    });
  });

  describe('header buttons', function () {
    const buttons = [
      { row: 'S52', name: 'Add a list', key: 'show-add-list' },
      { row: 'S53', name: 'Archive completed cards', key: 'show-archive-all' },
      { row: 'S54', name: 'Open as markdown', key: 'show-view-as-markdown' },
      { row: 'S55', name: 'Open board settings', key: 'show-board-settings' },
      { row: 'S56', name: 'Search...', key: 'show-search' },
      { row: 'S57', name: 'Board view', key: 'show-set-view' },
    ];

    for (const { row, name, key } of buttons) {
      it(`${row} header button "${name}": settings tab, then the board over it`, async function () {
        await openBoard(path);
        await headerButton(name).waitForExist();
        await setGlobalSetting(name, false);
        await headerButton(name).waitForExist({ reverse: true });
        assert.deepEqual(await pluginData(), { [key]: false });
        await expectUnchanged(path, file());
        await setBoardSetting(name, true);
        await headerButton(name).waitForExist();
        await expectFile(path, file({ settings: { [key]: true } }));
        // Only this button follows the setting
        for (const b of buttons) assert.ok(await headerButton(b.name).isExisting(), b.name);
      });
    }
  });

  describe('metadata', function () {
    const inline = '.kanban-plugin__item-task-inline-metadata-item';
    const metaKeys = '.kanban-plugin__meta-key';
    const metaValues = '.kanban-plugin__meta-value';
    const position = 'Inline metadata position';
    const fields = ['- [ ] Paint [mood:: calm]'];

    const key = (metadataKey: string, extra: Record<string, unknown> = {}) => ({
      metadataKey,
      label: '',
      shouldHideLabel: false,
      containsMarkdown: false,
      ...extra,
    });

    for (const { where, global } of places) {
      it(`S44 "${position}" from the ${where}: body, footer or table`, async function () {
        await enablePlugin('dataview');
        await open(file({ todo: fields }));
        const set = global ? setGlobalSetting : setBoardSetting;
        await expectCount(inline, 0);
        await expectCount(metaKeys, 0);
        assert.ok((await texts(cardText))[0].includes('mood'));

        await set(position, 'footer');
        await expectTexts(inline, ['mood: calm']);
        await expectTexts(cardText, ['Paint', 'Oil the gate hinge']);

        await set(position, 'metadata-table');
        await expectCount(inline, 0);
        await expectTexts(metaKeys, ['mood']);
        await expectTexts(metaValues, ['calm']);
        await expectTexts(cardText, ['Paint', 'Oil the gate hinge']);

        if (global) {
          assert.deepEqual(await pluginData(), { 'inline-metadata-position': 'metadata-table' });
          await expectUnchanged(path, file({ todo: fields }));
        } else {
          await expectFile(
            path,
            file({ todo: fields, settings: { 'inline-metadata-position': 'metadata-table' } })
          );
        }
      });
    }

    it('S45 inline fields: keys, values, dates, links and lists, apart from task data', async function () {
      await enablePlugin('dataview');
      await enablePlugin('obsidian-tasks-plugin');
      const card = [
        '- [ ] Paint [mood:: calm] (effort:: 3) [when:: 2031-07-15] [owner:: [[Alpha]]] [hues:: "red", "blue"] 📅 2031-07-20',
      ];
      await open(
        file({
          todo: card,
          settings: { 'inline-metadata-position': 'footer', 'move-task-metadata': true },
        })
      );
      await browser.waitUntil(async () => (await texts(inline)).length === 6);
      const shown = await browser.execute(
        (s) =>
          Array.from(document.querySelectorAll(s), (el) => [
            Array.from(el.classList)
              .find((c) => c.startsWith('kanban-plugin__inline-metadata__'))!
              .split('__')[2],
            (el.textContent ?? '').trim(),
            el.classList.contains('is-task-metadata'),
          ]),
        `${activeLeaf} ${inline}`
      );
      // Links and quoted lists show as source text today (BUG-S11). Either form passes here
      const plain = shown.map(([key, text, isTask]) => [
        key,
        String(text).replace(/[[\]"]/g, ''),
        isTask,
      ]);
      assert.deepEqual(plain, [
        ['mood', 'mood: calm', false],
        ['effort', 'effort: 3', false],
        ['when', 'when: 2031-07-15', false],
        ['owner', 'owner: Alpha', false],
        ['hues', 'hues: red, blue', false],
        ['due', '📅2031-07-20', true],
      ]);
      await expectTexts(cardText, ['Paint', 'Oil the gate hinge']);
      await expectUnchanged(
        path,
        file({
          todo: card,
          settings: { 'inline-metadata-position': 'footer', 'move-task-metadata': true },
        })
      );
    });

    knownFailure('BUG-S11', 'a link in an inline field is shown as a link', async (bug) => {
      await enablePlugin('dataview');
      await open(
        file({
          todo: ['- [ ] Paint [owner:: [[Alpha]]] [hues:: "red", "blue"]'],
          settings: { 'inline-metadata-position': 'footer' },
        })
      );
      await browser.waitUntil(async () => (await texts(inline)).length === 2);
      await browser.pause(500);
      const links = (await texts(`${inline} a.internal-link`)).length;
      const shown = await texts(inline);
      await bug(() => {
        assert.equal(links, 1);
        assert.equal(shown[1], 'hues: red, blue');
      });
    });

    const task = [
      '- [ ] Ship it ⏫ 🛫 2031-01-01 ➕ 2031-01-02 ⏳ 2031-01-03 📅 2031-01-04 🔁 every week 🆔 abc123 ⛔ def456',
      '- [ ] Close it ✅ 2031-01-05 ❌ 2031-01-06',
    ];
    const moveTask = 'Move task data to card footer';
    const taskData = [
      '⏫',
      '🛫2031-01-01',
      '➕2031-01-02',
      '⏳2031-01-03',
      '📅2031-01-04',
      '🔁every week',
      '🆔abc123',
      '⛔def456',
      '✅2031-01-05',
      '❌2031-01-06',
    ];

    for (const { where, global } of places) {
      it(`S46 "${moveTask}" from the ${where} moves every kind of Tasks data`, async function () {
        await enablePlugin('obsidian-tasks-plugin');
        await open(file({ todo: task }));
        await expectCount(inline, 0);
        assert.ok((await texts(cardText))[0].includes('📅'));
        await (global ? setGlobalSetting : setBoardSetting)(moveTask, true);
        await expectTexts(inline, taskData);
        await expectTexts(cardText, ['Ship it', 'Close it', 'Oil the gate hinge']);
        if (global) {
          assert.deepEqual(await pluginData(), { 'move-task-metadata': true });
          await expectUnchanged(path, file({ todo: task }));
        } else {
          await expectFile(path, file({ todo: task, settings: { 'move-task-metadata': true } }));
        }
      });
    }

    const keyInput = '.kanban-plugin__setting-key-input-wrapper';
    const keyEditor = `.kanban-plugin__draggable-setting-container`;
    const keyRows = `${keyEditor} .kanban-plugin__setting-item-wrapper`;

    async function addKey(name: string, finish: 'enter' | 'button' | 'escape' = 'enter') {
      const input = browser.$(`${keyEditor} ${keyInput} input`);
      await input.scrollIntoView({ block: 'center' });
      await input.click();
      await browser.keys(name.split(''));
      if (finish === 'button') await browser.$(`${keyEditor} ${keyInput} button`).click();
      else await browser.keys([finish === 'enter' ? keys.enter : keys.escape]);
      await browser.pause(1200);
    }

    const keyNames = () =>
      browser.execute(
        (s) => Array.from(document.querySelectorAll(s), (row) => row.querySelector('input')!.value),
        keyRows
      );

    const visit = ['- [ ] Visit [[Alpha]]', '- [ ] Then [Alpha again](Linked/Alpha.md)'];

    for (const { where, global } of places) {
      it(`S47 "Linked page metadata keys" from the ${where} show a table under linking cards`, async function () {
        await open(file({ todo: visit }));
        await expectCount(metaKeys, 0);
        await (global ? openGlobalSettings() : openBoardSettings());
        await addKey('status');
        await (global ? closeGlobalSettings() : closeBoardSettings());
        await expectTexts(metaKeys, ['status', 'status']);
        await expectTexts(metaValues, ['growing', 'growing']);
        if (global) {
          assert.deepEqual(await pluginData(), { 'metadata-keys': [key('status')] });
          await expectUnchanged(path, file({ todo: visit }));
        } else {
          await expectFile(
            path,
            file({ todo: visit, settings: { 'metadata-keys': [key('status')] } })
          );
        }
      });
    }

    it('S47 global and board keys are both shown', async function () {
      await seedGlobal({ 'metadata-keys': [key('status')] });
      await open(file({ todo: [visit[0]], settings: { 'metadata-keys': [key('plot.bed')] } }));
      await expectTexts(metaKeys, ['status', 'plot.bed']);
      await expectTexts(metaValues, ['growing', 'north']);
    });

    it('S48 the key editor: add, clear, label, hide label, markdown, reorder, delete', async function () {
      await put('Linked/Delta.md', '---\nkind: "**bold** herb"\nstatus: growing\n---\n');
      const card = ['- [ ] Visit [[Delta]]'];
      await open(file({ todo: card }));
      await openBoardSettings();
      await addKey('status');
      await addKey('dropped', 'escape');
      if (!(await browser.$('.modal.kanban-plugin__board-settings-modal').isExisting())) {
        await openBoardSettings();
      }
      await addKey('kind', 'button');
      assert.deepEqual(await keyNames(), ['status', 'kind']);

      const row = async (i: number) => (await browser.$$(keyRows))[i];
      const label = (await (await row(0)).$$('input'))[1];
      await label.click();
      await browser.keys('State'.split(''));
      await browser.pause(1200);
      await (await row(1)).$('.checkbox-container[aria-label="Hide label"]').click();
      await browser.pause(1200);
      await (await row(1)).$('.checkbox-container[aria-label="Field contains markdown"]').click();
      await browser.pause(1200);
      await closeBoardSettings();
      await expectTexts(metaKeys, ['State']);
      await expectTexts(metaValues, ['growing', 'bold herb']);
      await expectTexts(`${metaValues} strong`, ['bold']);
      const status = key('status', { label: 'State' });
      const kind = key('kind', { shouldHideLabel: true, containsMarkdown: true });
      await expectFile(path, file({ todo: card, settings: { 'metadata-keys': [status, kind] } }));

      await openBoardSettings();
      const handle = async (i: number) => (await row(i)).$('[aria-label="Drag to rearrange"]');
      await (await handle(1)).scrollIntoView({ block: 'center' });
      const center = async (el: any) => {
        const { x, y } = await el.getLocation();
        const { width, height } = await el.getSize();
        return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
      };
      const from = await center(await handle(1));
      const to = await center(await handle(0));
      await drag(from, { x: to.x, y: to.y - 20 });
      await browser.pause(1200);
      assert.deepEqual(await keyNames(), ['kind', 'status']);
      await closeBoardSettings();
      await expectTexts(metaValues, ['bold herb', 'growing']);
      await expectFile(path, file({ todo: card, settings: { 'metadata-keys': [kind, status] } }));

      await openBoardSettings();
      await (await row(0)).$('[aria-label="Delete"]').click();
      await browser.pause(1200);
      await closeBoardSettings();
      await expectTexts(metaValues, ['growing']);
      await expectFile(path, file({ todo: card, settings: { 'metadata-keys': [status] } }));
    });

    it('S49 linked values: dates, links, lists, nested keys and tags', async function () {
      const names = ['day', 'friend', 'helpers', 'plot.bed', 'tags'];
      await open(
        file({
          todo: [visit[0]],
          settings: {
            'metadata-keys': names.map((n) => key(n)),
            'tag-colors': [{ tagKey: '#herb', color: 'red', backgroundColor: 'blue' }],
            'tag-action': 'kanban',
          },
        })
      );
      await expectTexts(metaKeys, names);
      const cells = '.kanban-plugin__meta-value-wrapper';
      await expectTexts(cells, ['2031-07-16', 'Beta', 'Robin, Sam', 'north', '#herb#shade']);
      await expectCount(`${cells} .kanban-plugin__date`, 1);
      await expectCount(`${cells} a.internal-link`, 1);
      await expectTexts(`${cells} a.tag`, ['#herb', '#shade']);
      await expectStyle(`${cells} a.tag`, '--tag-color', 'red');
      await (await browser.$$(`${activeLeaf} ${cells} a.tag`))[0].click();
      await $('.kanban-plugin__filter-input').waitForExist();
      assert.equal(await $('.kanban-plugin__filter-input').getValue(), '#herb');
    });

    it('S50 shows an inline field of the linked note through Dataview', async function () {
      await enablePlugin('dataview');
      await browser.waitUntil(() =>
        browser.executeObsidian(
          ({ app }) =>
            (app as any).plugins.plugins.dataview.api?.page('Linked/Beta')?.mood === 'cheerful'
        )
      );
      await open(
        file({ todo: ['- [ ] Visit [[Beta]]'], settings: { 'metadata-keys': [key('mood')] } })
      );
      await expectTexts(metaKeys, ['mood']);
      await expectTexts(metaValues, ['cheerful']);
    });

    it('S51 updates the card when the linked note changes', async function () {
      const content = file({
        todo: [visit[0]],
        settings: { 'metadata-keys': [key('status')] },
      });
      await open(content);
      await expectTexts(metaValues, ['growing']);
      await writeVaultFile('Linked/Alpha.md', '---\nstatus: harvested\n---\n');
      await expectTexts(metaValues, ['harvested']);
      await expectUnchanged(path, content);
    });

    it('S51 drops a value that was removed from the linked note', async function () {
      await put('Linked/Epsilon.md', '---\nstatus: growing\nbed: north\n---\n');
      await open(
        file({
          todo: ['- [ ] Visit [[Epsilon]]'],
          settings: { 'metadata-keys': [key('status'), key('bed')] },
        })
      );
      await expectTexts(metaValues, ['growing', 'north']);
      await writeVaultFile('Linked/Epsilon.md', '---\nstatus: harvested\n---\n');
      // The changed value shows that the update has arrived
      await browser.waitUntil(async () => (await texts(metaValues))[0] === 'harvested');
      await expectTexts(metaValues, ['harvested']);
    });
  });

  describe('file markers', function () {
    it('S58 reads the archive heading and the Complete marker', async function () {
      const archived = ['- [x] An old one'];
      await open(file({ archived }));
      await expectTexts('.kanban-plugin__lane-title-text', ['To do', 'Done']);
      await expectCount('.kanban-plugin__item', 3);
      await addCard(1, 'Fix the latch');
      await expectFile(path, file({ done: [...done, '- [x] Fix the latch'], archived }));
    });
  });
});
