// The 'boards' rows of e2e/FEATURES.md. Fixtures: e2e/vault/boards/, and files each test makes
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';
import { obsidianPage } from 'wdio-obsidian-service';

import { screenshot, useVault } from '../../helpers/area';
import {
  activeLeaf,
  archive,
  board,
  command,
  expectCards,
  frontmatter,
  list,
  openBoard,
  openFile,
  sel,
  settings,
} from '../../helpers/board';
import {
  activeFile,
  at,
  available,
  count,
  dragPaneList,
  expectCount,
  expectPaneCards,
  expectText,
  expectViewType,
  headerButton,
  openSplit,
  pane,
  paneLane,
  seed,
  viewType,
} from '../../helpers/boards';
import { drag, dragCard, dragList } from '../../helpers/dnd';
import { knownFailure } from '../../helpers/knownFailure';
import { enableCorePlugin, enablePlugin } from '../../helpers/plugins';
import {
  addCard,
  closeBoardSettings,
  confirmListAction,
  keys,
  menuTitles,
  openCardMenu,
  openListMenu,
  pickDate,
  pickMenu,
  pickTime,
  selectAll,
  type,
} from '../../helpers/ui';
import {
  expectFile,
  expectUnchanged,
  listVaultFiles,
  readVaultFile,
  vaultFileExists,
  waitForChange,
  writeVaultFile,
} from '../../helpers/vault';

const path = 'T.md';

const water = '- [ ] Water the plants';
const sharpen = '- [ ] Sharpen the pencils';
const paint = '- [ ] Paint the fence';
const oil = '- [x] Oil the gate hinge';

/** Two lists, To do and Done (marked complete) */
const two = (value?: Record<string, unknown>, todo = [water, sharpen]) =>
  board(list('To do', ...todo) + list('Done', '**Complete**', oil), value);
const twoShown = [['Water the plants', 'Sharpen the pencils'], ['Oil the gate hinge']];

const three = (value?: Record<string, unknown>) =>
  board(list('One', '- [ ] a') + list('Two', '- [ ] b') + list('Three', '- [ ] c'), value);

async function start(content: string, file = path) {
  await seed(file, content);
  await openBoard(file);
}

const root = `${activeLeaf} .kanban-plugin`;
const form = `${activeLeaf} .kanban-plugin__lane-form-wrapper`;
const titles = `${activeLeaf} .kanban-plugin__lane-title-text`;
const lanes = `${activeLeaf} .kanban-plugin__lane-wrapper`;
const searchInput = `${activeLeaf} input.kanban-plugin__filter-input`;
const shownCards = `${activeLeaf} .kanban-plugin__item-wrapper`;
const table = `${activeLeaf} .kanban-plugin__table-wrapper`;

const laneTitle = async (index: number) =>
  (await browser.$$(lanes))[index].$('.kanban-plugin__lane-title');

/** Which lists are collapsed on screen */
const collapsed = (direction = 'horizontal') =>
  browser.execute(
    (s, cls) => Array.from(document.querySelectorAll(s), (l) => l.classList.contains(cls)),
    lanes,
    `collapse-${direction}`
  );

const toggleCollapse = async (index: number) =>
  (await browser.$$(lanes))[index].$('.kanban-plugin__lane-collapse').click();

/** The text of the table body, row by row */
const rows = () =>
  browser.execute(
    (s) =>
      Array.from(document.querySelectorAll(`${s} tbody tr`), (tr) =>
        Array.from(tr.querySelectorAll('td'), (td) => (td as HTMLElement).innerText.trim())
      ),
    table
  );

async function expectRows(expected: string[][]) {
  await browser
    .waitUntil(async () => JSON.stringify(await rows()) === JSON.stringify(expected))
    .catch(() => {});
  assert.deepEqual(await rows(), expected);
}

const columns = () => browser.$$(`${table} thead th`);

async function search(query: string) {
  if (!(await browser.$(searchInput).isExisting())) await headerButton('Search...').click();
  await browser.$(searchInput).setValue(query);
}

const modal = '.modal.kanban-plugin__board-settings-modal';

/** Opens the left sidebar with the file explorer in it */
async function showExplorer() {
  await browser.executeObsidian(async ({ app }) => {
    (app.workspace as any).leftSplit.expand();
    await app.workspace.revealLeaf(app.workspace.getLeavesOfType('file-explorer')[0]);
  });
}

/** Sorts the given list from its menu */
async function sortBy(lane: number, item: string) {
  await openListMenu(lane);
  await pickMenu('Sort by', item);
}

async function sortTitles(lane: number) {
  await openListMenu(lane);
  const item = browser.$('//div[contains(@class,"menu-item-title")][normalize-space(.)="Sort by"]');
  await item.moveTo();
  await browser.pause(500);
  const all = await menuTitles();
  await browser.keys([keys.escape]);
  await browser.keys([keys.escape]);
  return all.filter((t) => t.startsWith('Sort by '));
}

describe('boards', function () {
  useVault('boards');

  describe('creating and opening', function () {
    const untitled = 'Untitled Kanban.md';

    async function expectNewBoard(file: string) {
      await browser.waitUntil(() => vaultFileExists(file), { timeoutMsg: `no ${file}` });
      await expectViewType('kanbanksy');
      assert.equal(await activeFile(), file);
      await expect(browser.$(form)).toBeDisplayed();
      await expectUnchanged(file, frontmatter());
    }

    it('B01: creates a board from the command', async function () {
      await command('kanbanksy:create-new-kanban-board');
      await expectNewBoard(untitled);
    });

    it('B02: creates a board from the ribbon', async function () {
      await browser.$('.side-dock-ribbon-action[aria-label="Create new board"]').click();
      await expectNewBoard(untitled);
    });

    it('B03: creates a board in a folder from its menu', async function () {
      await showExplorer();
      await browser.$('.nav-folder-title[data-path="Projects"]').click({ button: 'right' });
      await pickMenu('New kanban board');
      await expectNewBoard(`Projects/${untitled}`);
      assert.equal(await vaultFileExists(untitled), false);
    });

    it('B04: converts an empty note, and only an empty one', async function () {
      const convert = 'kanbanksy:convert-to-kanban';
      await openFile('Note.md');
      assert.equal(await available(convert), false);
      await openBoard('Boards.md');
      assert.equal(await available(convert), false);

      await openFile('Empty.md');
      await expectViewType('markdown');
      assert.equal(await available(convert), true);
      await command(convert);
      await expectFile('Empty.md', frontmatter());
      await expectViewType('kanbanksy');
      await expect(browser.$(form)).toBeDisplayed();
      assert.equal(await readVaultFile('Note.md'), 'Just a note about the shed.\n');
    });

    it('B05: opens a board as a board from the file explorer', async function () {
      await showExplorer();
      await browser.$('.nav-file-title[data-path="Boards.md"]').click();
      await expectViewType('kanbanksy');
      await expectCards(twoShown);
    });

    it('B06: opens the legacy basic format and saves it as board', async function () {
      const basic = two().replace('kanban-plugin: board', 'kanban-plugin: basic');
      await start(basic);
      await expectViewType('kanbanksy');
      await expectCards(twoShown);
      await expectUnchanged(path, basic);
      await addCard(0, 'Fix the latch');
      await expectFile(path, two(undefined, [water, sharpen, '- [ ] Fix the latch']));
    });
  });

  describe('markdown mode', function () {
    const editor = `${activeLeaf} .markdown-source-view .cm-content`;

    async function expectMarkdown() {
      await expectViewType('markdown');
      await expect(browser.$(editor)).toBeDisplayed();
      await expectCount(`${activeLeaf} .kanban-plugin__lane-wrapper`, 0);
    }

    async function moreOptions(item: string) {
      await headerButton('More options').waitForClickable();
      await headerButton('More options').click();
      await pickMenu(item);
    }

    // Markdown tabs have no title bar here, so their menu is on the tab
    async function tabMenu(item: string) {
      await browser.$('.workspace-tabs.mod-active .workspace-tab-header.is-active').click({
        button: 'right',
      });
      await pickMenu(item);
    }

    const showTitleBar = (show: boolean) =>
      browser.executeObsidian(({ app }, show) => {
        (app.vault as any).setConfig('showViewHeader', show);
      }, show);

    it('B07: toggles between board and markdown, on boards only', async function () {
      const toggle = 'kanbanksy:toggle-kanban-view';
      await openFile('Note.md');
      assert.equal(await available(toggle), false);

      await start(two());
      await command(toggle);
      await expectMarkdown();
      await command(toggle);
      await expectViewType('kanbanksy');
      await expectCards(twoShown);
      await expectUnchanged(path, two());
    });

    it('B08: the header button opens markdown, and the file stays markdown', async function () {
      await start(two());
      await headerButton('Open as markdown').click();
      await expectMarkdown();
      await openFile(path);
      await expectMarkdown();
      await writeVaultFile(path, two(undefined, [water]));
      await browser.pause(3000);
      await expectMarkdown();
      await expectUnchanged(path, two(undefined, [water]));
    });

    it('B09: the pane menu opens settings, archives and opens markdown', async function () {
      await start(two());
      await moreOptions('Open board settings');
      await expect(browser.$(modal)).toBeDisplayed();
      await closeBoardSettings();

      await moreOptions('Archive completed cards');
      const archived = board(
        list('To do', water, sharpen) + list('Done', '**Complete**') + archive(oil)
      );
      await expectFile(path, archived);

      await moreOptions('Open as markdown');
      await expectMarkdown();
    });

    it('B10: opens markdown as a board from the tab menus', async function () {
      await start(two());
      await headerButton('Open as markdown').click();
      await expectMarkdown();
      await tabMenu('Open as kanban board');
      await expectViewType('kanbanksy');
      await expectCards(twoShown);

      // With the tab title bar on, markdown has its own "More options" button
      await headerButton('Open as markdown').click();
      await expectMarkdown();
      await showTitleBar(true);
      try {
        await moreOptions('Open as kanban board');
        await expectViewType('kanbanksy');
        await expectCards(twoShown);
      } finally {
        await showTitleBar(false);
      }
      await expectUnchanged(path, two());
    });

    // The file explorer's own menu has no such item on Obsidian 1.15.1
    it('B10: opens a markdown board in the sidebar as a board from its tab', async function () {
      await seed(path, two());
      // A sidebar tab that was switched to markdown
      await browser.executeObsidian(async ({ app, plugins }) => {
        const leaf = app.workspace.getRightLeaf(false)!;
        (app.workspace as any).rightSplit.expand();
        (plugins as any).kanbanksy.kanbanFileModes[(leaf as any).id] = 'markdown';
        await leaf.setViewState({ type: 'markdown', state: { file: 'T.md' } });
        await app.workspace.revealLeaf(leaf);
      });
      const tab = '.mod-right-split .workspace-tab-header[data-type="markdown"]';
      await browser.$(tab).click({ button: 'right' });
      await pickMenu('Open as kanban board');
      await expectCount('.mod-right-split .kanban-plugin__item-wrapper', 3);
      await expectCount(tab, 0);
      await expectUnchanged(path, two());
    });

    it('B11: opens as a board again after its tab is closed', async function () {
      await start(two());
      await headerButton('Open as markdown').click();
      await expectMarkdown();
      await command('workspace:close');
      await openFile(path);
      await expectViewType('kanbanksy');
      await expectCards(twoShown);
    });

    it('B12: shows what was typed in markdown when switched back', async function () {
      await start(two());
      await headerButton('Open as markdown').click();
      await expectMarkdown();
      await browser.$(editor).$('.cm-line*=Sharpen the pencils').click();
      await browser.keys(['']); // End
      await browser.keys([keys.enter]);
      await browser.keys('Fix the latch'.split(''));
      await expectFile(path, two(undefined, [water, sharpen, '- [ ] Fix the latch']));
      await command('kanbanksy:toggle-kanban-view');
      await expectCards([[...twoShown[0], 'Fix the latch'], twoShown[1]]);
    });

    it('B12: updates an open board while another pane edits the markdown', async function () {
      await seed(path, two());
      await openSplit(path, path);
      await headerButton('Open as markdown').click();
      await expectMarkdown();
      await browser
        .$(`${pane('right')} .cm-content`)
        .$('.cm-line*=Sharpen the pencils')
        .click();
      await browser.keys(['']);
      await browser.keys([keys.enter]);
      await browser.keys('Fix the latch'.split(''));
      await expectPaneCards('left', [[...twoShown[0], 'Fix the latch'], twoShown[1]]);
      await expectFile(path, two(undefined, [water, sharpen, '- [ ] Fix the latch']));
    });

    it('B13: switches to markdown when the frontmatter key goes', async function () {
      await start(two());
      const plain = '## To do\n\n- [ ] Water the plants\n';
      await writeVaultFile(path, plain);
      await expectMarkdown();
      await expectUnchanged(path, plain);
    });
  });

  describe('the open file', function () {
    it('B14: re-renders when the file is written by something else', async function () {
      await start(two());
      const synced = two(undefined, [water, sharpen, '- [ ] From the phone']);
      await writeVaultFile(path, synced);
      await expectCards([[...twoShown[0], 'From the phone'], twoShown[1]]);
      await expectUnchanged(path, synced);
    });

    it('B15: keeps two panes of one board together with one save', async function () {
      await seed(path, two());
      await openSplit(path, path);
      await browser.executeObsidian(({ app }) => {
        (window as any).__writes = 0;
        app.vault.on('modify', (file) => {
          if (file.path === 'T.md') (window as any).__writes++;
        });
      });
      const column = await paneLane('left', 0);
      await column.$('.kanban-plugin__new-item-button').click();
      await type('Fix the latch');
      await browser.keys([keys.enter]);
      await browser.keys([keys.escape]);

      const shown = [[...twoShown[0], 'Fix the latch'], twoShown[1]];
      await expectPaneCards('left', shown);
      await expectPaneCards('right', shown);
      await expectFile(path, two(undefined, [water, sharpen, '- [ ] Fix the latch']));
      await browser.pause(3500);
      assert.equal(await browser.execute(() => (window as any).__writes), 1);
    });

    it('B16: keeps saving after the file is renamed and moved', async function () {
      await start(two());
      const title = browser.$(`${activeLeaf} .view-header-title`);
      await title.click();
      await browser.keys([keys.mod, 'a']);
      await browser.keys('Renamed'.split(''));
      await browser.keys([keys.enter]);
      await browser.waitUntil(() => vaultFileExists('Renamed.md'));
      await expectViewType('kanbanksy');
      await addCard(0, 'Fix the latch');
      await expectFile('Renamed.md', two(undefined, [water, sharpen, '- [ ] Fix the latch']));

      await browser.executeObsidian(async ({ app }) => {
        const file = app.vault.getAbstractFileByPath('Renamed.md')!;
        await app.fileManager.renameFile(file, 'Projects/Moved.md');
      });
      await expectViewType('kanbanksy');
      await addCard(0, 'Buy twine');
      await expectFile(
        'Projects/Moved.md',
        two(undefined, [water, sharpen, '- [ ] Fix the latch', '- [ ] Buy twine'])
      );
      assert.equal(await vaultFileExists(path), false);
      assert.equal(await vaultFileExists('Renamed.md'), false);
    });

    it('B18: writes nothing while the file reads as empty, then recovers', async function () {
      await start(two());
      await writeVaultFile(path, '');
      await expect(browser.$(`${activeLeaf} .view-content`)).toHaveText(
        expect.stringContaining('This file reads as empty')
      );
      await expectCount(lanes, 0);
      // Neither of these may write a board over the file
      await command('kanbanksy:archive-completed-cards');
      await command('kanbanksy:view-table');
      await expectUnchanged(path, '');

      const back = two(undefined, [water]);
      await writeVaultFile(path, back);
      await expectCards([['Water the plants'], twoShown[1]]);
      await expectUnchanged(path, back);
    });

    async function expectError(message: string) {
      const content = browser.$(`${activeLeaf} .view-content`);
      await expect(content).toHaveText(expect.stringContaining('Error:'));
      await expect(content).toHaveText(expect.stringContaining(message));
      await expectCount(lanes, 0);
    }

    it('B19: shows an error for broken settings and leaves the file alone', async function () {
      const broken = two().replace('{"kanban-plugin":"board"}', '{"kanban-plugin":');
      await seed(path, broken);
      await openFile(path);
      await expectViewType('kanbanksy');
      await expectError('SyntaxError');
      await command('kanbanksy:archive-completed-cards');
      await expectUnchanged(path, broken);

      await writeVaultFile(path, two());
      await expectCards(twoShown);
    });

    it('B19: shows an error for frontmatter broken while open', async function () {
      await start(two());
      const broken = two().replace('kanban-plugin: board\n', 'kanban-plugin: board\nbad: [\n');
      await writeVaultFile(path, broken);
      await expectError('Error');
      await expectUnchanged(path, broken);
    });

    it('B20: draws a blank board again when the app becomes visible', async function () {
      await start(two());
      // A tab that never got its board on screen: registered with nothing
      await browser.executeObsidian(({ app, plugins }) => {
        (plugins as any).kanbanksy.removeView(app.workspace.getLeavesOfType('kanbanksy')[0].view);
      });
      await expectCount(lanes, 0);
      await browser.execute(() => document.dispatchEvent(new Event('visibilitychange')));
      await expectCards(twoShown);
      await expectUnchanged(path, two());
    });
  });

  describe('what a save keeps', function () {
    it('B23: changes only the line that was changed', async function () {
      const cards = [
        '- [ ] Water the seedlings ^water-01',
        '- [ ] Note the plan %% private %%',
        '- [ ] Order seeds #garden #soil/compost @{2030-03-01} @@{09:30}',
        '- [ ] Read [[Seed catalogue|the catalogue]] and [prices](Prices.md)',
        '- [ ] Call @[[2030-03-02]] <https://example.com/seeds>',
        '- [ ] Build a cold frame\n\tUse the old window.\n\t- [x] find hinges',
      ];
      const body = (...last: string[]) =>
        list('Ideas (9)', ...cards, ...last) +
        list('Done', '**Complete**', oil) +
        archive('- [x] Fix the gate', '- [ ] Paint the fence ^paint-01');
      const settingsValue = { 'lane-width': 300 };
      await start(board(body('- [ ] a<br>b'), settingsValue));
      await addCard(1, 'Fix the latch');
      // <br> is the old way to write a line break; a save rewrites it (test/roundTrip.test.ts)
      await expectFile(
        path,
        board(body('- [ ] a\n\tb'), settingsValue).replace(oil, `${oil}\n- [x] Fix the latch`)
      );
    });

    for (const [key, value] of [
      ['cssclasses', '\n  - garden\n  - wide'],
      ['cssclass', ' garden'],
    ]) {
      it(`B24: puts the ${key} of the file on the board`, async function () {
        const content = two().replace('board\n\n---', `board\n${key}:${value}\n\n---`);
        await start(content);
        await expect(browser.$(root)).toHaveElementClass('garden');
        if (key === 'cssclasses') await expect(browser.$(root)).toHaveElementClass('wide');
        await addCard(0, 'Fix the latch');
        await expectFile(path, content.replace(sharpen, `${sharpen}\n- [ ] Fix the latch`));
      });
    }
  });

  describe('adding lists', function () {
    const empty = () => board('');
    const added = (body: string, collapse: boolean[]) =>
      board(list('To do', water, sharpen) + list('Done', '**Complete**', oil) + body, {
        'list-collapse': collapse,
      });

    it('B25: adds a list from the header button and scrolls to it', async function () {
      const names = ['A', 'B', 'C', 'D', 'E'];
      const body = names.map((n) => list(n)).join('');
      await start(board(body));
      const scroller = () =>
        browser.execute((s) => {
          const el = document.querySelector(s)!;
          return [el.scrollLeft, el.scrollWidth - el.clientWidth];
        }, `${activeLeaf} .kanban-plugin__board`);
      assert.equal((await scroller())[0], 0);

      await headerButton('Add a list').click();
      await type('Later');
      await browser.keys([keys.enter]);
      await expectText(titles, [...names, 'Later']);
      await expectFile(path, board(body + list('Later'), { 'list-collapse': [false] }));
      await browser.waitUntil(async () => {
        const [left, max] = await scroller();
        return max > 0 && left >= max - 1;
      });
    });

    it('B26: adds a list from the command', async function () {
      await start(two());
      await expectCount(form, 0);
      await command('kanbanksy:add-kanban-lane');
      await type('Later');
      await browser.keys([keys.enter]);
      await expectFile(path, added(list('Later'), [false]));
    });

    it('B27: keeps the add list form open on a board with no lists', async function () {
      await seed(path, empty());
      await openFile(path);
      await expect(browser.$(form)).toBeDisplayed();
      await browser.$(`${form} .cm-content`).click();
      await browser.keys([keys.escape]);
      await browser.$(`${form} .kanban-plugin__lane-action-cancel`).click();
      await browser.$(`${activeLeaf} .kanban-plugin__board`).click();
      await browser.pause(500);
      await expect(browser.$(form)).toBeDisplayed();
      await expectUnchanged(path, empty());
    });

    it('B28: adds several lists with Enter and the button, and closes', async function () {
      await start(two());
      const open = async () => {
        await headerButton('Add a list').click();
        await browser.$(form).waitForDisplayed();
      };
      await open();
      await type('Enter list');
      await browser.keys([keys.enter]);
      await type('Button list');
      await browser.$(`${form} .kanban-plugin__lane-action-add`).click();
      await expectText(titles, ['To do', 'Done', 'Enter list', 'Button list']);
      await expect(browser.$(form)).toBeDisplayed();
      await browser.$(`${form} .kanban-plugin__lane-action-cancel`).click();
      await expectCount(form, 0);

      await open();
      await type('Thrown away');
      await browser.keys([keys.escape]);
      await expectCount(form, 0);

      await open();
      await (await laneTitle(0)).click();
      await expectCount(form, 0);

      await expectFile(path, added(list('Enter list') + list('Button list'), [false, false]));
    });

    knownFailure('BUG-B5', 'the add list form marks the new list complete', async (bug) => {
      await start(two());
      await headerButton('Add a list').click();
      const toggle = browser.$(`${form} .checkbox-container`);
      await type('Shipped');
      await toggle.click();
      await expect(toggle).toHaveElementClass('is-enabled');
      await browser.$(`${form} .kanban-plugin__lane-action-add`).click();
      await expect(toggle).not.toHaveElementClass('is-enabled');
      const saved = await waitForChange(path, two());
      const complete = added(list('Shipped', '**Complete**'), [false]);
      const ordinary = added(list('Shipped'), [false]);
      assert.ok(saved === complete || saved === ordinary, saved);
      await bug(() => assert.equal(saved, complete));
    });

    it('B30: counts cards against the limit of a list', async function () {
      await start(board(list('Doing (2)', '- [ ] a')));
      const counter = `${activeLeaf} .kanban-plugin__lane-title-count`;
      await expectText(titles, ['Doing']);
      await expectText(counter, ['1/2']);
      await addCard(0, 'b');
      await expectText(counter, ['2/2']);
      await expect(browser.$(counter)).not.toHaveElementClass('wip-exceeded');
      await addCard(0, 'c');
      await expectText(counter, ['3/2']);
      await expect(browser.$(counter)).toHaveElementClass('wip-exceeded');
      await expectFile(path, board(list('Doing (2)', '- [ ] a', '- [ ] b', '- [ ] c')));
    });
  });

  describe('lists', function () {
    const closeX = `${activeLeaf} .kanban-plugin__lane-header-wrapper [aria-label="Close"]`;

    async function retitle(title: string) {
      await selectAll();
      await type(title);
    }

    it('B31: renames a list by double-click and Enter, not by Escape or x', async function () {
      await start(two());
      await (await laneTitle(0)).doubleClick();
      await retitle('Thrown away');
      await browser.keys([keys.escape]);
      await expectText(titles, ['To do', 'Done']);

      await openListMenu(0);
      await pickMenu('Edit list');
      await retitle('Also thrown away');
      await browser.$(closeX).click();
      await expectText(titles, ['To do', 'Done']);
      await expectUnchanged(path, two());

      await (await laneTitle(0)).doubleClick();
      await retitle('Now (4)');
      await browser.keys([keys.enter]);
      await expectText(titles, ['Now', 'Done']);
      await expectText(`${activeLeaf} .kanban-plugin__lane-title-count`, ['2/4', '1']);
      await expectFile(path, two().replace('## To do', '## Now (4)'));
    });

    knownFailure('BUG-B4', 'a title closed with x is not applied by the next edit', async (bug) => {
      await start(two());
      await openListMenu(0);
      await pickMenu('Edit list');
      await retitle('Thrown away');
      await browser.$(closeX).click();
      await expectText(titles, ['To do', 'Done']);
      await expectUnchanged(path, two());

      // Edit again and press Enter without typing
      await (await laneTitle(0)).doubleClick();
      await type('');
      await browser.keys([keys.enter]);
      await expectCount(`${lanes} .kanban-plugin__lane-title .cm-content`, 0);
      await browser.pause(3500);
      const saved = await readVaultFile(path);
      assert.ok(saved === two() || saved === two().replace('## To do', '## Thrown away'), saved);
      await bug(() => assert.equal(saved, two()));
    });

    it('B32: marks a list complete and unmarks it without touching cards', async function () {
      await start(two());
      const toggle = browser.$(
        `${activeLeaf} .kanban-plugin__lane-setting-wrapper .checkbox-container`
      );
      const flip = async (lane: number) => {
        await openListMenu(lane);
        await pickMenu('Edit list');
        await toggle.click();
        await browser.$(closeX).click();
      };
      await flip(0);
      await expectFile(path, two().replace('## To do\n\n', '## To do\n\n**Complete**\n'));
      await flip(1);
      await expectFile(
        path,
        two()
          .replace('## To do\n\n', '## To do\n\n**Complete**\n')
          .replace('## Done\n\n**Complete**\n', '## Done\n\n')
      );
    });

    it('B33: collapses and expands a list, and remembers it', async function () {
      await start(three());
      await toggleCollapse(1);
      assert.deepEqual(await collapsed(), [false, true, false]);
      await expectFile(path, three({ 'list-collapse': [null, true] }));

      await command('workspace:close');
      await openBoard(path);
      assert.deepEqual(await collapsed(), [false, true, false]);

      await toggleCollapse(1);
      assert.deepEqual(await collapsed(), [false, false, false]);
      await expectFile(path, three({ 'list-collapse': [null, false] }));
    });

    const reordered = (order: string[], value?: Record<string, unknown>) => {
      const cards: Record<string, string> = { One: '- [ ] a', Two: '- [ ] b', Three: '- [ ] c' };
      return board(order.map((n) => list(n, cards[n])).join(''), value);
    };

    it('B34: drags a list, and the collapsed state goes with it', async function () {
      const value = { 'list-collapse': [false, true, false] };
      await start(three(value));
      await dragList(0, 2);
      await expectText(titles, ['Two', 'Three', 'One']);
      assert.deepEqual(await collapsed(), [true, false, false]);
      await expectFile(
        path,
        reordered(['Two', 'Three', 'One'], { 'list-collapse': [true, false, false] })
      );
    });

    // Collapsing the first list saves [true]; the lists after it have no entry
    knownFailure('BUG-B2', 'a collapsed list stays collapsed when dragged', async (bug) => {
      await start(three());
      await toggleCollapse(0);
      await expectFile(path, three({ 'list-collapse': [true] }));
      await dragList(0, 2);
      await waitForChange(path, three({ 'list-collapse': [true] }));
      // Wherever it landed, "One" is no longer first
      const names = await browser.execute(
        (s) => Array.from(document.querySelectorAll(s), (el) => el.textContent!.trim()),
        titles
      );
      assert.notEqual(names[0], 'One', names.join());
      const shown = await collapsed();
      await screenshot('boards-collapse-after-drag');
      assert.equal(shown.filter(Boolean).length, 1, `${names} ${shown}`);
      await bug(() => assert.equal(names[shown.indexOf(true)], 'One'));
    });

    it('B35: drags a list to another board', async function () {
      await seed('A.md', board(list('One', '- [ ] a') + list('Two', '- [ ] b')));
      await seed('B.md', board(list('Three', '- [ ] c')));
      await openSplit('A.md', 'B.md');
      await dragPaneList(['left', 1], ['right', 0], 0.25);
      await expectPaneCards('left', [['a']]);
      await expectPaneCards('right', [['b'], ['c']]);
      await expectFile('A.md', board(list('One', '- [ ] a'), { 'list-collapse': [] }));
      await expectFile(
        'B.md',
        // The source had no entry for the list, so it arrives as null
        board(list('Two', '- [ ] b') + list('Three', '- [ ] c'), { 'list-collapse': [null] })
      );
    });

    const menu = async (lane: number, item: string) => {
      await openListMenu(lane);
      await pickMenu(item);
    };
    const confirmText = `${activeLeaf} .kanban-plugin__action-confirm-text`;
    const cancel = () => browser.$(`${activeLeaf} .kanban-plugin__cancel-action-button`).click();

    it('B36: archives the cards of a list after confirming', async function () {
      const before = board(list('To do', water, sharpen) + list('Empty'));
      await start(before);
      await menu(0, 'Archive cards');
      await expectText(confirmText, ['Are you sure you want to archive all cards in this list?']);
      await cancel();
      await expectCount(confirmText, 0);
      await expectUnchanged(path, before);

      // Nothing to lose, so no question
      await menu(1, 'Archive cards');
      await expectCount(confirmText, 0);

      await menu(0, 'Archive cards');
      await confirmListAction();
      await expectFile(path, board(list('To do') + list('Empty') + archive(water, sharpen)));
      await expectText(titles, ['To do', 'Empty']);
    });

    for (const [item, index] of [
      ['Insert list before', 1],
      ['Insert list after', 2],
    ] as const) {
      const inserted = (name: string) => {
        const next = index === 1 ? '## Two' : '## Three';
        return three({ 'list-collapse': [false] }).replace(next, `${list(name)}${next}`);
      };

      it(`B37: ${item.toLowerCase()} adds an empty list there, which can be named`, async function () {
        await start(three());
        await menu(1, item);
        await expectFile(path, inserted(''));
        const names = ['One', 'Two', 'Three'];
        names.splice(index, 0, '');
        await expectCount(lanes, 4);
        const header = (await browser.$$(lanes))[index].$('.kanban-plugin__lane-header-wrapper');
        await header.doubleClick();
        await type('New');
        await browser.keys([keys.enter]);
        names[index] = 'New';
        await expectText(titles, names);
        await expectFile(path, inserted('New'));
      });

      knownFailure(
        'BUG-B3',
        `${item.toLowerCase()} opens the new list for editing`,
        async (bug) => {
          await start(three());
          await menu(1, item);
          const saved = await waitForChange(path, three());
          assert.equal(saved, inserted(''));
          await expectCount(lanes, 4);
          await browser.pause(1000);
          await screenshot('boards-inserted-list');
          await bug(async () =>
            assert.equal(await count(`${lanes} .kanban-plugin__lane-title .cm-content`), 1)
          );
        }
      );
    }

    it('B38: archives a list after confirming', async function () {
      const before = board(list('To do', water) + list('Doing', paint) + archive(oil));
      await start(before);
      await menu(1, 'Archive list');
      await cancel();
      await expectUnchanged(path, before);
      await menu(1, 'Archive list');
      await confirmListAction();
      await expectText(titles, ['To do']);
      await expectFile(
        path,
        board(list('To do', water) + archive(paint, oil), { 'list-collapse': [] })
      );
    });

    it('B39: deletes a list and its cards after confirming', async function () {
      const before = board(list('To do', water) + list('Doing', paint));
      await start(before);
      await menu(1, 'Delete list');
      await cancel();
      await expectUnchanged(path, before);
      await menu(1, 'Delete list');
      await confirmListAction();
      await expectText(titles, ['To do']);
      await expectFile(path, board(list('To do', water), { 'list-collapse': [] }));
    });
  });

  describe('sorting a list', function () {
    async function sorted(
      content: (...cards: string[]) => string,
      cards: string[],
      item: string,
      first: number[],
      second: number[]
    ) {
      await start(content(...cards));
      await sortBy(0, item);
      await expectFile(path, content(...first.map((i) => cards[i])));
      await sortBy(0, item);
      await expectFile(path, content(...second.map((i) => cards[i])));
    }
    const one =
      (value?: Record<string, unknown>) =>
      (...cards: string[]) =>
        board(list('To do', ...cards), value);

    it('B40: sorts by card text, then the other way', async function () {
      const cards = ['- [ ] pear', '- [ ] apple', '- [ ] quince'];
      await sorted(one(), cards, 'Sort by card text', [1, 0, 2], [2, 0, 1]);
      await expectCards([['quince', 'pear', 'apple']]);
    });

    it('B41: sorts by date and time, undated last, then the other way', async function () {
      const cards = [
        '- [ ] none',
        '- [ ] late @{2030-05-01}',
        '- [ ] noon @{2030-03-01} @@{12:00}',
        '- [ ] dawn @{2030-03-01} @@{06:00}',
      ];
      await sorted(one(), cards, 'Sort by date', [3, 2, 1, 0], [0, 1, 2, 3]);
    });

    it('B41: offers date and tag sorting only when a card has them', async function () {
      await start(
        board(
          list('Plain', '- [ ] a') +
            list('Dated', '- [ ] b @{2030-01-01}') +
            list('Tagged', '- [ ] c #x')
        )
      );
      assert.deepEqual(await sortTitles(0), ['Sort by card text']);
      assert.deepEqual(await sortTitles(1), ['Sort by card text', 'Sort by date']);
      assert.deepEqual(await sortTitles(2), ['Sort by card text', 'Sort by tags']);
    });

    it('B42: sorts by the tag order, then by name, then the other way', async function () {
      const value = { 'tag-sort': [{ tag: '#urgent' }, { tag: '#soon' }] };
      const cards = [
        '- [ ] none',
        '- [ ] zed #zed',
        '- [ ] soon #soon',
        '- [ ] ant #ant',
        '- [ ] urgent #urgent',
      ];
      await sorted(one(value), cards, 'Sort by tags', [4, 2, 3, 1, 0], [1, 3, 2, 4, 0]);
    });

    it('B43: sorts by a Dataview field and a Tasks field', async function () {
      await enablePlugin('dataview');
      await enablePlugin('obsidian-tasks-plugin');
      const cards = [
        '- [ ] none',
        '- [ ] b [effort:: 3] 📅 2030-03-01',
        '- [ ] c [effort:: 1] 📅 2030-04-01',
        '- [ ] a [effort:: 2] 📅 2030-05-01',
      ];
      await start(one()(...cards));
      assert.deepEqual(await sortTitles(0), ['Sort by card text', 'Sort by effort', 'Sort by due']);
      await sortBy(0, 'Sort by effort');
      await expectFile(path, one()(cards[2], cards[3], cards[1], cards[0]));
      await sortBy(0, 'Sort by effort');
      await expectFile(path, one()(cards[1], cards[3], cards[2], cards[0]));
      // By due date: b 03-01, c 04-01, a 05-01, then the card without one
      await sortBy(0, 'Sort by due');
      await expectFile(path, one()(cards[1], cards[2], cards[3], cards[0]));
      await sortBy(0, 'Sort by due');
      await expectFile(path, one()(cards[3], cards[2], cards[1], cards[0]));
    });
  });

  describe('views', function () {
    const layout = () =>
      browser.execute((s) => {
        const el = document.querySelector(s)!;
        if (el.querySelector('.kanban-plugin__table-wrapper')) return 'table';
        const b = el.querySelector('.kanban-plugin__board')!;
        return b.classList.contains('kanban-plugin__vertical') ? 'list' : 'board';
      }, root);

    async function expectLayout(view: string) {
      await browser.waitUntil(async () => (await layout()) === view, {
        timeoutMsg: `the layout did not become ${view}`,
      });
    }

    /** The view is written to the frontmatter; the rest of the file stays */
    async function expectViewFile(view: string) {
      let actual = '';
      await browser.waitUntil(async () =>
        (actual = await readVaultFile(path)).includes(`kanban-plugin: ${view}\n`)
      );
      await browser.pause(2500);
      actual = await readVaultFile(path);
      assert.equal(
        actual,
        `---\nkanban-plugin: ${view}\n---\n\n` + two().slice(frontmatter().length)
      );
    }

    it('B44: switches view from the commands', async function () {
      await start(two());
      for (const view of ['table', 'list', 'board']) {
        await command(`kanbanksy:view-${view}`);
        await expectLayout(view);
        await expectViewFile(view);
      }
    });

    it('B45: switches view from the header menu, with the current one checked', async function () {
      await start(two());
      const checked = () =>
        browser.execute(() =>
          Array.from(document.querySelectorAll('.menu .menu-item'))
            .filter(
              (el) => el.querySelector('.mod-checked') || el.classList.contains('mod-checked')
            )
            .map((el) => el.querySelector('.menu-item-title')!.textContent)
        );
      let current = 'board';
      for (const view of ['table', 'list', 'board']) {
        await headerButton('Board view').click();
        assert.deepEqual(await checked(), [`View as ${current}`]);
        await pickMenu(`View as ${view}`);
        await expectLayout(view);
        await expectViewFile(view);
        current = view;
      }
    });

    const listed = (value: Record<string, unknown> = {}, todo = [water, sharpen]) =>
      two({ ...value }, todo)
        .replace('kanban-plugin: board', 'kanban-plugin: list')
        .replace('"kanban-plugin":"board"', '"kanban-plugin":"list"');

    it('B46: stacks the lists in list view; collapsing and dragging work', async function () {
      await start(listed());
      await expectLayout('list');
      const columnsAt = [];
      for (const lane of await browser.$$(lanes)) columnsAt.push(await lane.getLocation());
      assert.equal(columnsAt[0].x, columnsAt[1].x);
      assert.ok(columnsAt[1].y > columnsAt[0].y);

      await dragCard([0, 1], [0, 0]);
      await expectFile(path, listed({}, [sharpen, water]));
      await toggleCollapse(0);
      assert.deepEqual(await collapsed('vertical'), [true, false]);
      assert.deepEqual(await collapsed('horizontal'), [false, false]);
      await expectFile(path, listed({ 'list-collapse': [true] }, [sharpen, water]));
      await toggleCollapse(0);
      await expectFile(path, listed({ 'list-collapse': [false] }, [sharpen, water]));

      const grip = (await browser.$$(lanes))[1].$('.kanban-plugin__lane-grip');
      const target = (await browser.$$(lanes))[0].$('.kanban-plugin__lane-header-wrapper');
      await drag(await at(await grip, 0.5, 0.5), await at(await target, 0.5, 0.25));
      await expectText(titles, ['Done', 'To do']);
      const after = listed({ 'list-collapse': [null, false] }, [sharpen, water]);
      const done = list('Done', '**Complete**', oil);
      const todo = list('To do', sharpen, water);
      await expectFile(path, after.replace(todo + done, done + todo));
    });

    const tableBoard = (value: Record<string, unknown> = {}, body?: string) =>
      (
        frontmatter() +
        (body ?? list('To do', water, sharpen) + list('Done', '**Complete**', oil)) +
        '\n\n' +
        settings({ 'kanban-plugin': 'table', ...value })
      ).replace('kanban-plugin: board', 'kanban-plugin: table');

    async function startTable(content: string, expectedRows: number) {
      await seed(path, content);
      await openFile(path);
      await browser.waitUntil(async () => (await rows()).length === expectedRows);
      await browser.waitUntil(async () => (await count(`${table} .markdown-preview-view`)) > 0);
    }

    it('B47: shows columns for dates, tags, inline and linked metadata', async function () {
      // Inline fields are read only with Dataview on
      await enablePlugin('dataview');
      await startTable(tableBoard(), 3);
      await expectText(`${table} thead th`, ['Card', 'List']);
      await expectRows([
        ['Water the plants', 'To do'],
        ['Sharpen the pencils', 'To do'],
        ['Oil the gate hinge', 'Done'],
      ]);

      const value = {
        'move-dates': true,
        'move-tags': true,
        'inline-metadata-position': 'footer',
        'metadata-keys': [
          {
            metadataKey: 'season',
            label: 'Season',
            shouldHideLabel: false,
            containsMarkdown: false,
          },
        ],
      };
      const card = '- [ ] Order [[Seed catalogue]] #garden @{2030-03-01} [effort:: 3]';
      const content = tableBoard(value, list('To do', card));
      await seed('U.md', content);
      await openFile('U.md');
      await expectText(`${table} thead th`, ['Card', 'List', 'Date', 'Tags', 'effort', 'Season']);
      await expectRows([['Order Seed catalogue', 'To do', '2030-03-01', '#garden', '3', 'spring']]);
      await expectUnchanged('U.md', content);
    });

    it('B48: sorts the table up, down and off without writing', async function () {
      const content = tableBoard({}, list('To do', '- [ ] pear', '- [ ] apple', '- [ ] quince'));
      await startTable(content, 3);
      const header = (await columns())[0].$('.kanban-plugin__table-header');
      const order = (...names: string[]) => expectRows(names.map((n) => [n, 'To do']));
      await order('pear', 'apple', 'quince');
      await header.click();
      await order('apple', 'pear', 'quince');
      await header.click();
      await order('quince', 'pear', 'apple');
      await header.click();
      await order('pear', 'apple', 'quince');
      await expectUnchanged(path, content);
    });

    it('B49: saves a dragged column width, and double-click resets it', async function () {
      await startTable(tableBoard(), 3);
      const resizer = (await columns())[0].$('.resizer');
      const width = async () => (await (await columns())[0].getSize()).width;
      const before = await width();
      const from = await at(await resizer, 0.5, 0.5);
      await drag(from, { x: from.x + 100, y: from.y });
      await expectFile(path, tableBoard({ 'table-sizing': { card: 372 } }));
      assert.equal(Math.round((await width()) - before), 100);

      await (await columns())[0].$('.resizer').doubleClick();
      await expectFile(path, tableBoard({ 'table-sizing': {} }));
      assert.equal(Math.round(await width()), Math.round(before));
    });

    const cell = async (row: number, column: number) =>
      (await browser.$$(`${table} tbody tr`))[row].$$('td')[column];

    it('B50: moves a card to another list from the List cell', async function () {
      await startTable(tableBoard(), 3);
      await (await cell(0, 1)).$('.kanban-plugin__lane-menu').click();
      assert.deepEqual(await menuTitles(), ['To do', 'Done']);
      await pickMenu('Done');
      // Like "Move to list" in the card menu, this does not check the card
      await expectFile(
        path,
        tableBoard({}, list('To do', sharpen) + list('Done', '**Complete**', oil, water))
      );
      await expectRows([
        ['Sharpen the pencils', 'To do'],
        ['Oil the gate hinge', 'Done'],
        ['Water the plants', 'Done'],
      ]);
    });

    it('B51: has the card menu, editing and checkbox in the Card cell', async function () {
      const value = { 'show-checkboxes': true };
      const body = (...todo: string[]) =>
        list('To do', ...todo) + list('Done', '**Complete**', oil);
      await startTable(tableBoard(value, body(water, sharpen)), 3);
      const content = async (row: number) => (await cell(row, 0)).$('.kanban-plugin__item-title');

      await (await content(0)).click({ button: 'right' });
      await pickMenu('Duplicate card');
      await expectFile(path, tableBoard(value, body(water, water, sharpen)));

      await (await content(2)).doubleClick();
      await selectAll();
      await type('Sharpen the knives');
      await browser.keys([keys.enter]);
      const knives = '- [ ] Sharpen the knives';
      await expectFile(path, tableBoard(value, body(water, water, knives)));

      await (await cell(2, 0)).$('input.task-list-item-checkbox').click();
      await expectFile(path, tableBoard(value, body(water, water, '- [x] Sharpen the knives')));
    });

    it('B52: changes the date and time from the Date column', async function () {
      const value = { 'move-dates': true };
      const body = (card: string) => list('To do', card);
      await startTable(tableBoard(value, body('- [ ] a @{2030-03-01} @@{09:30}')), 1);
      await (await cell(0, 2)).$('.kanban-plugin__item-metadata-date').click();
      await pickDate('2031-07-15');
      await expectFile(path, tableBoard(value, body('- [ ] a @{2031-07-15} @@{09:30}')));
      await (await cell(0, 2)).$('.kanban-plugin__item-metadata-time').click();
      await pickTime('14:45');
      await expectFile(path, tableBoard(value, body('- [ ] a @{2031-07-15} @@{14:45}')));
    });
  });

  describe('search', function () {
    const content = () =>
      board(
        list('To do', water, sharpen) + list('Doing', paint) + list('Done', '**Complete**', oil)
      );

    const focused = () =>
      browser.execute(
        () => !!document.activeElement?.classList.contains('kanban-plugin__filter-input')
      );

    it('B53: opens from the header button, which also closes it', async function () {
      await start(content());
      await headerButton('Search...').click();
      await browser.waitUntil(focused);
      await headerButton('Search...').click();
      await expectCount(searchInput, 0);
    });

    it('B53: opens with Mod+F', async function () {
      await start(content());
      await browser.keys([keys.mod, 'f']);
      await browser.waitUntil(focused);
    });

    const forms = `${activeLeaf} .kanban-plugin__new-item-button`;

    async function expectFiltered() {
      await expectText(`${shownCards} .markdown-preview-view`, [
        'Water the plants',
        'Paint the fence',
      ]);
      assert.deepEqual(await collapsed(), [false, false, true]);
      await expectCount(forms, 0);
      await expectText(`${shownCards} mark`, ['the', 'the']);
    }

    it('B54: filters cards, collapses lists without matches and highlights', async function () {
      await start(
        board(
          list('To do', water, '- [ ] Buy twine') +
            list('Doing', paint) +
            list('Done', '**Complete**', '- [x] Oil a hinge')
        )
      );
      const before = await readVaultFile(path);
      await search('the');
      await expectFiltered();
      await screenshot('boards-search');
      await expectUnchanged(path, before);
    });

    it('B55: finds cards by date, tag and linked metadata', async function () {
      const value = {
        'move-tags': true,
        'move-dates': true,
        'metadata-keys': [
          {
            metadataKey: 'season',
            label: 'Season',
            shouldHideLabel: false,
            containsMarkdown: false,
          },
        ],
      };
      await start(
        board(
          list(
            'To do',
            '- [ ] dated @{2030-03-01}',
            '- [ ] tagged #garden',
            '- [ ] [[Seed catalogue]]'
          ),
          value
        )
      );
      const found = async (query: string, expected: string) => {
        await search(query);
        await expectText(`${shownCards} .kanban-plugin__item-title .markdown-preview-view`, [
          expected,
        ]);
      };
      await found('2030-03-01', 'dated');
      await found('march', 'dated');
      await found('#garden', 'tagged');
      await expectCount(`${shownCards} .is-search-match`, 1);
      await found('spring', 'Seed catalogue');
      await expectText(`${shownCards} .is-search-match`, ['spring']);
    });

    it('B56: closes with Escape and with the x', async function () {
      await start(content());
      const all = [
        'Water the plants',
        'Sharpen the pencils',
        'Paint the fence',
        'Oil the gate hinge',
      ];
      const text = `${shownCards} .markdown-preview-view`;

      await search('paint');
      await expectText(text, ['Paint the fence']);
      await browser.keys([keys.escape]);
      await expectCount(searchInput, 0);
      await expectText(text, all);

      await search('paint');
      await expectText(text, ['Paint the fence']);
      await browser.$(`${activeLeaf} .kanban-plugin__search-cancel-button`).click();
      await expectCount(searchInput, 0);
      await expectText(text, all);
      assert.deepEqual(await collapsed(), [false, false, false]);
    });

    it('B57: filters the rows of the table and marks cells', async function () {
      const table_ = content()
        .replace('kanban-plugin: board', 'kanban-plugin: table')
        .replace('"kanban-plugin":"board"', '"kanban-plugin":"table"');
      await seed(path, table_);
      await openFile(path);
      await browser.waitUntil(async () => (await rows()).length === 4);
      await search('paint');
      await expectRows([['Paint the fence', 'Doing']]);
      await expectText(`${table} td.mod-search-match`, ['Paint the fence']);
      // Typed, not setValue(''): the box filters on input events
      await browser.$(searchInput).click();
      await browser.keys([keys.mod, 'a']);
      await browser.keys([keys.backspace]);
      await browser.waitUntil(async () => (await rows()).length === 4);
      await expectUnchanged(path, table_);
    });
  });

  describe('header buttons and commands', function () {
    const mixed = () =>
      board(
        list('To do', water, '- [x] ticked', '- [/] started', '- [-] dropped') +
          list('Done', '**Complete**', oil, paint)
      );
    const cleared = () =>
      board(
        list('To do', water, '- [/] started', '- [-] dropped') +
          list('Done', '**Complete**') +
          archive('- [x] ticked', oil, paint)
      );

    it('B58: has the six buttons in the header', async function () {
      await start(two());
      for (const label of [
        'Open board settings',
        'Board view',
        'Search...',
        'Open as markdown',
        'Archive completed cards',
        'Add a list',
      ]) {
        await expect(headerButton(label)).toBeDisplayed();
      }
    });

    it('B59: archives completed cards from the header, without asking', async function () {
      await start(mixed());
      await headerButton('Archive completed cards').click();
      await expectCards([['Water the plants', 'started', 'dropped'], []]);
      await expectFile(path, cleared());
    });

    it('B60: archives completed cards from the command', async function () {
      await start(mixed());
      await command('kanbanksy:archive-completed-cards');
      await expectFile(path, cleared());
      await expectCards([['Water the plants', 'started', 'dropped'], []]);
    });

    it('B61: opens the board settings three ways', async function () {
      await start(two());
      const opened = async () => {
        await expect(browser.$(modal)).toBeDisplayed();
        await expect(browser.$(modal)).toHaveText(expect.stringMatching(/^\s*T\s*\n/));
        await closeBoardSettings();
      };
      await headerButton('Open board settings').click();
      await opened();
      await command('kanbanksy:open-board-settings');
      await opened();
      await headerButton('More options').click();
      await pickMenu('Open board settings');
      await opened();
      await expectUnchanged(path, two());
    });

    it('B62: offers board commands on a board only', async function () {
      const ids = [
        'archive-completed-cards',
        'toggle-kanban-view',
        'add-kanban-lane',
        'view-board',
        'view-table',
        'view-list',
        'open-board-settings',
      ].map((id) => `kanbanksy:${id}`);
      const offered = async () => {
        const result = [];
        for (const id of ids) result.push(await available(id));
        return result;
      };
      await start(two());
      assert.deepEqual(
        await offered(),
        ids.map(() => true)
      );
      await openFile('Note.md');
      assert.deepEqual(
        await offered(),
        ids.map(() => false)
      );
    });

    for (const [id, neighbour] of [
      ['daily-notes:goto-prev', '2030-03-01.md'],
      ['daily-notes:goto-next', '2030-03-03.md'],
    ]) {
      it(`B63: ${id} opens the neighbouring daily note of a board`, async function () {
        await enableCorePlugin('daily-notes', { format: 'YYYY-MM-DD' });
        await seed('2030-03-01.md', 'the day before\n');
        await seed('2030-03-03.md', 'the day after\n');
        await start(two(), '2030-03-02.md');
        // The command is not offered on a board, so its return value says nothing
        await browser.executeObsidian(
          ({ app }, id) => (app as any).commands.executeCommandById(id),
          id
        );
        await browser.waitUntil(async () => (await activeFile()) === neighbour, {
          timeoutMsg: `${neighbour} did not open`,
        });
      });
    }
  });

  describe('windows and unloading', function () {
    it('B21: leaves markdown tabs and no board DOM when disabled', async function () {
      await seed(path, two());
      await openSplit(path, 'Boards.md');
      try {
        await browser.executeObsidian(({ app }) => (app as any).plugins.disablePlugin('kanbanksy'));
        await browser.waitUntil(() =>
          browser.executeObsidian(({ app }) => {
            const types: string[] = [];
            app.workspace.iterateRootLeaves((leaf) => void types.push(leaf.view.getViewType()));
            return types.join() === 'markdown,markdown';
          })
        );
        await expectCount('[class*="kanban-plugin__"]', 0);
        await expectCount('.kanban-plugin', 0);
        await expectUnchanged(path, two());
      } finally {
        await browser.executeObsidian(({ app }) => (app as any).plugins.enablePlugin('kanbanksy'));
      }
    });

    it('B17: renders and saves in a popout window', async function () {
      await start(two());
      const main = await browser.getWindowHandle();
      const before = await browser.getWindowHandles();
      try {
        await browser.executeObsidian(({ app }) => {
          app.workspace.moveLeafToPopout(app.workspace.activeLeaf!);
        });
        await browser.waitUntil(
          async () => (await browser.getWindowHandles()).length === before.length + 1
        );
        const popout = (await browser.getWindowHandles()).find((h) => !before.includes(h))!;
        await browser.switchToWindow(popout);
        await expectCount(`.kanban-plugin ${sel.card}`, 3);
        await (await browser.$$('.kanban-plugin__new-item-button'))[0].click();
        await type('Fix the latch');
        await browser.keys([keys.enter]);
        await browser.keys([keys.escape]);
        await expectCount(`.kanban-plugin ${sel.card}`, 4);
        await screenshot('boards-popout');
      } finally {
        await browser.switchToWindow(main);
      }
      await expectFile(path, two(undefined, [water, sharpen, '- [ ] Fix the latch']));
    });
  });
});
