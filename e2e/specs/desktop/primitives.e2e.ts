// One test per helper that the area specs build on. Fixtures: e2e/vault/primitives/
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';

import { useVault } from '../../helpers/area';
import { activeLeaf, archive, board, expectCards, list, openBoard } from '../../helpers/board';
import { dragCard } from '../../helpers/dnd';
import { expectKnownFailure, knownFailure } from '../../helpers/knownFailure';
import { enableCorePlugin, enablePlugin } from '../../helpers/plugins';
import {
  addCard,
  confirmListAction,
  editCard,
  openCardMenu,
  openListMenu,
  pickDate,
  pickMenu,
  setBoardSetting,
} from '../../helpers/ui';
import {
  expectFile,
  expectUnchanged,
  fixture,
  listVaultFiles,
  readVaultFile,
  resetVault,
  waitForChange,
  writeVaultFile,
} from '../../helpers/vault';

const path = 'Primitives.md';

const todo = [
  '- [ ] Water the plants',
  '- [ ] Sharpen the pencils',
  '- [ ] Label the jars @{2030-03-01}',
];
const doing = ['- [ ] Paint the fence', '- [ ] Sort the button box'];
const done = ['**Complete**', '- [x] Oil the gate hinge'];

const saved = (
  lists: { todo?: string[]; doing?: string[]; done?: string[] } = {},
  settings?: Record<string, unknown>
) =>
  board(
    list('To do', ...(lists.todo ?? todo)) +
      list('Doing', ...(lists.doing ?? doing)) +
      list('Done', ...(lists.done ?? done)),
    settings
  );

const shown = [
  ['Water the plants', 'Sharpen the pencils', 'Label the jars'],
  ['Paint the fence', 'Sort the button box'],
  ['Oil the gate hinge'],
];

describe('primitives', function () {
  useVault('primitives');

  it('reads the exact file once the debounced save has run', async function () {
    assert.equal(await fixture('primitives', path), saved());
    await openBoard(path);
    await expectCards([
      [shown[0][0], shown[0][1], 'Label the jars 2030-03-01'],
      shown[1],
      shown[2],
    ]);
    await expectUnchanged(path, saved());

    await addCard(1, 'Fix the latch');
    // Not on disk yet: Obsidian waits before it saves
    assert.equal(await readVaultFile(path), saved());
    await expectFile(path, saved({ doing: [...doing, '- [ ] Fix the latch'] }));
  });

  it('adds cards and edits one with the keyboard', async function () {
    await openBoard(path);
    await addCard(1, 'Fix the latch', 'Buy twine\nthe green one');
    await editCard(0, 0, 'Water the ferns');
    await editCard(0, 1, 'This is thrown away', 'escape');
    await expectFile(
      path,
      saved({
        todo: ['- [ ] Water the ferns', todo[1], todo[2]],
        doing: [...doing, '- [ ] Fix the latch', '- [ ] Buy twine\n\tthe green one'],
      })
    );
  });

  it('opens a card menu and picks an item and a submenu item', async function () {
    await openBoard(path);
    await openCardMenu(0, 0);
    await pickMenu('Duplicate card');
    await openCardMenu(1, 0);
    await pickMenu('Move to list', 'To do');
    await expectFile(
      path,
      saved({ todo: [doing[0], todo[0], todo[0], todo[1], todo[2]], doing: [doing[1]] })
    );
  });

  it('opens a list menu, picks from a submenu and confirms an action', async function () {
    await openBoard(path);
    await openListMenu(0);
    await pickMenu('Sort by', 'Sort by card text');
    await openListMenu(1);
    await pickMenu('Archive cards');
    await confirmListAction();
    await expectFile(
      path,
      board(
        list('To do', todo[2], todo[1], todo[0]) +
          list('Doing') +
          list('Done', ...done) +
          archive(...doing)
      )
    );
  });

  it('drags a card to another list and to another place in a list', async function () {
    await openBoard(path);
    await dragCard([0, 0], [1, 1]);
    await expectFile(
      path,
      saved({ todo: [todo[1], todo[2]], doing: [doing[0], todo[0], doing[1]] })
    );
    // Into the list that marks cards complete, after its last card
    await dragCard([1, 0], [2, 1]);
    await expectFile(
      path,
      saved({
        todo: [todo[1], todo[2]],
        doing: [todo[0], doing[1]],
        done: [...done, '- [x] Paint the fence'],
      })
    );
  });

  it('picks a date in the date picker', async function () {
    await openBoard(path);
    await openCardMenu(0, 2);
    await pickMenu('Edit date');
    await pickDate('2031-07-15');
    await expectFile(
      path,
      saved({ todo: [todo[0], todo[1], '- [ ] Label the jars @{2031-07-15}'] })
    );
  });

  it('changes a board setting in the settings dialog', async function () {
    await openBoard(path);
    await setBoardSetting('Display card checkbox', true);
    await expectFile(path, saved({}, { 'show-checkboxes': true }));
    await expect(
      browser.$$('.workspace-leaf.mod-active .kanban-plugin__item input.task-list-item-checkbox')
    ).toBeElementsArrayOfSize(6);
  });

  it('resets files, settings and plugins between tests', async function () {
    const files = await listVaultFiles();
    assert.deepEqual(files, ['Note above list.md', 'Primitives.md']);

    await openBoard(path);
    await addCard(0, 'Left over');
    await writeVaultFile('Stray note.md', 'left over');
    await enablePlugin('dataview');
    await browser.executeObsidian(async ({ plugins }) => {
      const kanban = (plugins as any).kanbanksy;
      kanban.settings = { 'lane-width': 500 };
      await kanban.saveSettings();
    });

    await resetVault('primitives');

    assert.deepEqual(await listVaultFiles(), files);
    await expectUnchanged(path, saved());
    assert.deepEqual(
      await browser.executeObsidian(async ({ app, plugins }) => [
        Array.from((app as any).plugins.enabledPlugins),
        await (plugins as any).kanbanksy.loadData(),
      ]),
      // The second one is the test service's own
      [['kanbanksy', 'wdio-obsidian-service-plugin'], {}]
    );
  });

  it('turns on the core and community plugins that some features need', async function () {
    await enableCorePlugin('daily-notes', { folder: 'Daily' });
    await enableCorePlugin('templates', { folder: 'Templates' });
    await enablePlugin('dataview');
    await enablePlugin('obsidian-tasks-plugin');
    await enablePlugin('templater-obsidian');
    await browser.waitUntil(() =>
      browser.executeObsidian(({ app }) => !!(app as any).plugins.plugins.dataview.api)
    );
    const apis = await browser.executeObsidian(({ app }) => {
      const { plugins } = (app as any).plugins;
      return [
        typeof plugins.dataview.api.page,
        typeof plugins['obsidian-tasks-plugin'].apiV1.executeToggleTaskDoneCommand,
        typeof plugins['templater-obsidian'].templater,
      ];
    });
    assert.deepEqual(apis, ['function', 'function', 'object']);
  });

  it('accepts a known failure only for a failed assertion', async function () {
    await expectKnownFailure((bug) => bug(() => assert.equal(1, 2)));
    await expectKnownFailure((bug) => bug(() => expect(1).toBe(2)));
    await expectKnownFailure((bug) => bug(() => expect(browser.$('.nope')).toExist({ wait: 100 })));
    await assert.rejects(
      expectKnownFailure((bug) => bug(() => assert.equal(1, 1))),
      /now passes/
    );
    await assert.rejects(
      expectKnownFailure((bug) =>
        bug(() => {
          throw new TypeError('unrelated');
        })
      ),
      TypeError
    );
    await assert.rejects(
      expectKnownFailure((bug) =>
        bug(() => browser.waitUntil(() => false, { timeout: 100, interval: 50 }))
      ),
      /waitUntil/
    );
    // An assertion that fails while setting up is a real failure
    await assert.rejects(
      expectKnownFailure(async () => assert.equal(1, 2)),
      assert.AssertionError
    );
    await assert.rejects(
      expectKnownFailure(async () => {}),
      /never reached/
    );
  });

  it('T9: a board with a note above the first list is shown, not saved, and opens as markdown', async function () {
    const note = 'Note above list.md';
    const before = await fixture('primitives', note);
    await openBoard(note);
    const blocked = `${activeLeaf} .kanban-plugin__blocked`;
    await expect(browser.$(blocked)).toBeDisplayed();
    await expect(browser.$(blocked)).toHaveText(expect.stringContaining('Ask Sam first.'));
    await expectCards([['Water the plants']]);

    await addCard(0, 'Fix the latch');
    await expectCards([['Water the plants', 'Fix the latch']]);
    await browser.saveScreenshot(
      '/private/tmp/claude-501/s/053803588912/scratchpad/m3/t9-blocked-desktop.png'
    );
    await expectUnchanged(note, before);

    await browser.$(`${blocked} button`).click();
    await browser.waitUntil(
      async () =>
        (await browser.executeObsidian(({ app }) =>
          app.workspace.activeLeaf?.view.getViewType()
        )) === 'markdown'
    );
    assert.equal(await readVaultFile(note), before);
  });
});
