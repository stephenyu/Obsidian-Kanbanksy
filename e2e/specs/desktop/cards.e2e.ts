// The 'cards' rows of e2e/FEATURES.md. Fixtures: e2e/vault/cards/
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';

import { useVault } from '../../helpers/area';
import {
  archive,
  board,
  card,
  expectCards,
  lane,
  list,
  openBoard,
  openFile,
  sel,
} from '../../helpers/board';
import {
  activePath,
  count,
  countAll,
  htmlDrop,
  inCard,
  lanes,
  make,
  rootTabs,
  writeBoard,
} from '../../helpers/cards';
import { drag, dragCard } from '../../helpers/dnd';
import { knownFailure } from '../../helpers/knownFailure';
import { enableCorePlugin, enablePlugin } from '../../helpers/plugins';
import {
  addCard,
  editCard,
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
  waitForChange,
} from '../../helpers/vault';

const path = 'Cards.md';

const water = '- [ ] Water the plants';
const sharpen = '- [ ] Sharpen the pencils';
const labels = '- [ ] Label the jars';
const paint = '- [ ] Paint the fence';
const oil = '- [x] Oil the gate hinge';
const complete = '**Complete**';

const todo = ['To do', water, sharpen, labels];
const doing = ['Doing', paint];
const done = ['Done', complete, oil];

const two = (...first: string[]) => lanes(['To do', ...first], doing);

const button = '.kanban-plugin__new-item-button';
const form = '.kanban-plugin__item-form';
const datePicker = '.kanban-plugin__date-picker';
const timePicker = '.kanban-plugin__time-picker';
const suggestions = '.suggestion-container';

const click = async (l: number, c: number, selector: string) =>
  (await inCard(l, c, selector)).click();

const menu = async (l: number, c: number, ...items: string[]) => {
  await openCardMenu(l, c);
  await pickMenu(...items);
};

const openAddForm = async (l: number) => (await lane(l)).$(button).click();

const editorText = () =>
  browser.execute(() =>
    Array.from(document.activeElement?.querySelectorAll('.cm-line') ?? [], (el) => {
      const line = el.cloneNode(true) as HTMLElement;
      line.querySelector('.cm-placeholder')?.remove();
      return (line.textContent ?? '').replace(/​/g, '');
    })
  );

const gone = (selector: string) => browser.$(selector).waitForExist({ reverse: true });

const today = (): Promise<string> =>
  browser.execute(() => (window as any).moment().format('YYYY-MM-DD'));

const addDays = (date: string, days: number): Promise<string> =>
  browser.execute(
    (date, days) => (window as any).moment(date).add(days, 'day').format('YYYY-MM-DD'),
    date,
    days
  );

const setConfig = (key: string, value: unknown) =>
  browser.executeObsidian(
    ({ app }, key, value) => (app.vault as any).setConfig(key, value),
    key,
    value
  );

/** Puts an editor at the end of the card's last line */
async function startEdit(l: number, c: number) {
  await (await card(l, c)).$('.kanban-plugin__item-title').doubleClick();
  await selectAll();
  await browser.keys([keys.right]);
}

const modClick = async (el: ReturnType<typeof browser.$>, button: 'left' | 'middle' = 'left') => {
  if (button === 'middle') return el.click({ button: 'middle' });
  await browser.action('key').down(keys.mod).perform(true);
  await el.click();
  await browser.releaseActions();
};

const menuEntry = (title: string) =>
  browser.$(`//div[contains(concat(" ",@class," ")," menu-item ")][normalize-space(.)="${title}"]`);

const rightClick = (selector: string) => browser.$(selector).click({ button: 'right' });

describe('cards', function () {
  useVault('cards');

  describe('adding', function () {
    it('C01 adds cards with the button under a list and keeps the form open', async function () {
      await make(path, two(water));
      await openAddForm(0);
      await type('Feed the cat');
      await browser.keys([keys.enter]);
      assert.deepEqual(await editorText(), ['']);
      await expect(browser.$(`${sel.lane} ${form}`)).toExist();
      await type('Mend the net');
      await browser.keys([keys.enter]);
      await expectCards([
        ['Water the plants', 'Feed the cat', 'Mend the net'],
        ['Paint the fence'],
      ]);
      await expectFile(path, board(two(water, '- [ ] Feed the cat', '- [ ] Mend the net')));
    });

    it('C02 closes the add form on Escape and on a click outside, dropping the text', async function () {
      const before = await make(path, two(water));
      for (const close of [
        () => browser.keys([keys.escape]),
        async () => (await lane(1)).$('.kanban-plugin__lane-title').click(),
      ]) {
        await openAddForm(0);
        await type('Never saved');
        await close();
        await gone(`${sel.lane} ${form}`);
        await expect((await lane(0)).$(button)).toBeDisplayed();
      }
      await openAddForm(0);
      assert.deepEqual(await editorText(), ['']);
      await browser.keys([keys.escape]);
      await expectUnchanged(path, before);
    });

    it('C03 adds a card at the top from the header icon in prepend-compact mode', async function () {
      const settings = { 'new-card-insertion-method': 'prepend-compact' };
      await make(path, two(water, sharpen), settings);
      assert.equal(await count(button), 0);
      await (await lane(0)).$('[aria-label="Add a card"]').click();
      await browser.$(`${sel.lane} ${form}`).waitForExist();
      assert.ok(
        await browser.execute(
          (lane) =>
            !!(
              document
                .querySelector(`${lane} .kanban-plugin__item-form`)!
                .compareDocumentPosition(
                  document.querySelector(`${lane} .kanban-plugin__lane-items`)!
                ) & Node.DOCUMENT_POSITION_FOLLOWING
            ),
          sel.lane
        ),
        'the form is not above the cards'
      );
      await type('Feed the cat');
      await browser.keys([keys.enter]);
      await browser.keys([keys.escape]);
      await expectFile(path, board(two('- [ ] Feed the cat', water, sharpen), settings));
    });

    for (const [useTab, indent] of [
      [true, '\t'],
      [false, '    '],
    ] as const) {
      it(`C04 indents the lines of a multi-line card (useTab ${useTab})`, async function () {
        await make(path, two(water));
        await setConfig('useTab', useTab);
        await addCard(0, 'Buy twine\nthe green one\ntwo rolls');
        await expectFile(
          path,
          board(two(water, `- [ ] Buy twine\n${indent}the green one\n${indent}two rolls`))
        );
      });
    }

    for (const [smart, second] of [
      [true, '- eggs'],
      [false, 'eggs'],
    ] as const) {
      it(`C05 continues a list inside a card only with smartIndentList (${smart})`, async function () {
        await make(path, two(water));
        await setConfig('smartIndentList', smart);
        await addCard(0, 'Shopping\n- milk\neggs');
        await expectFile(path, board(two(water, `- [ ] Shopping\n\t- milk\n\t${second}`)));
      });
    }

    it('C06 checks a card added to a Complete list', async function () {
      await make(path, lanes(todo, done));
      await addCard(1, 'Fix the latch');
      await expectFile(path, board(lanes(todo, [...done, '- [x] Fix the latch'])));
    });
  });

  describe('editing', function () {
    it('C07 discards an edit with the Cancel button', async function () {
      const before = await make(path, two(water));
      await startEdit(0, 0);
      await type(' and the herbs');
      await click(0, 0, '[aria-label="Cancel"]');
      await gone(`${sel.lane} ${sel.editor}`);
      await expectCards([['Water the plants'], ['Paint the fence']]);
      await expectUnchanged(path, before);
    });

    it('C08 edits a card after a double-click', async function () {
      await make(path, two(water, sharpen));
      await editCard(0, 1, 'Sharpen the shears');
      await expectCards([['Water the plants', 'Sharpen the shears'], ['Paint the fence']]);
      await expectFile(path, board(two(water, '- [ ] Sharpen the shears')));
    });

    it('C09 leaves the file alone when an edit is cancelled with Escape', async function () {
      const before = await make(path, two(water));
      await editCard(0, 0, 'Thrown away', 'escape');
      await gone(`${sel.lane} ${sel.editor}`);
      await expectCards([['Water the plants'], ['Paint the fence']]);
      await expectUnchanged(path, before);
    });

    it('C10 opens the editor from the card menu', async function () {
      await make(path, two(water, sharpen));
      await menu(0, 1, 'Edit card');
      await (await inCard(0, 1, sel.editor)).waitForExist();
      assert.equal(await count(sel.editor), 1);
      await selectAll();
      await type('Sharpen the shears');
      await browser.keys([keys.enter]);
      await expectFile(path, board(two(water, '- [ ] Sharpen the shears')));
    });

    // Obsidian's own Mod+Enter hotkey takes the key before the card editor (BUG-C5)
    const hotkey = 'editor:open-link-in-new-leaf';

    describe('with Mod+Enter free of hotkeys', function () {
      beforeEach(async function () {
        await browser.executeObsidian(
          ({ app }, id) => (app as any).hotkeyManager.setHotkeys(id, []),
          hotkey
        );
      });
      afterEach(async function () {
        await browser.executeObsidian(
          ({ app }, id) => (app as any).hotkeyManager.removeHotkeys(id),
          hotkey
        );
      });

      for (const trigger of ['shift-enter', 'enter'] as const) {
        // With 'enter', Enter adds a line and Mod+Enter submits. Otherwise the reverse
        const [newLine, submit] =
          trigger === 'enter'
            ? [[keys.enter], [keys.mod, keys.enter]]
            : [[keys.mod, keys.enter], [keys.enter]];

        it(`C11 handles Mod+Enter with new-line-trigger ${trigger}`, async function () {
          const settings = { 'new-line-trigger': trigger };
          await make(path, two(water), settings);
          await startEdit(0, 0);
          await browser.keys(newLine);
          await type('and the herbs');
          assert.deepEqual(await editorText(), ['Water the plants', 'and the herbs']);
          await browser.keys(submit);
          await gone(`${sel.lane} ${sel.editor}`);

          await openAddForm(0);
          await type('Feed the cat');
          await browser.keys(newLine);
          await type('twice');
          await browser.keys(submit);
          assert.deepEqual(await editorText(), ['']);
          await browser.keys([keys.escape]);
          await expectFile(
            path,
            board(two(`${water}\n\tand the herbs`, '- [ ] Feed the cat\n\ttwice'), settings)
          );
        });
      }
    });

    knownFailure(
      'BUG-C5',
      "C11 Mod+Enter submits a card edit with Obsidian's default hotkeys",
      async (bug) => {
        await make(path, two(water), { 'new-line-trigger': 'enter' });
        await startEdit(0, 0);
        await browser.execute(() => {
          const w = window as any;
          w.sawModEnter = false;
          window.addEventListener(
            'keydown',
            (e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) w.sawModEnter = true;
            },
            { capture: true, once: false }
          );
        });
        await browser.keys([keys.mod, keys.enter]);
        await browser.pause(500);
        assert.ok(await browser.execute(() => (window as any).sawModEnter), 'the key was not sent');
        await bug(async () => assert.equal(await count(sel.editor), 0));
      }
    );

    it('C12 closes an open edit without saving when another card is dragged', async function () {
      await make(path, two(water, sharpen));
      await startEdit(0, 0);
      await type(' and the herbs');
      await dragCard([0, 1], [1, 1]);
      await gone(`${sel.lane} ${sel.editor}`);
      await expectCards([['Water the plants'], ['Paint the fence', 'Sharpen the pencils']]);
      await expectFile(path, board(lanes(['To do', water], ['Doing', paint, sharpen])));
    });
  });

  describe('menu', function () {
    it('C13 opens from the button and from a right-click, but not from a link', async function () {
      await make(path, two('- [ ] Visit [[Shed]] today'));
      await openCardMenu(0, 0);
      const fromButton = await menuTitles();
      assert.ok(fromButton.includes('Duplicate card'), String(fromButton));
      await browser.keys([keys.escape]);
      await gone('.menu');

      // The right half of the card, past the end of the link
      const el = await card(0, 0);
      await el.click({ button: 'right', x: Math.floor((await el.getSize()).width / 4) });
      await browser.$('.menu').waitForExist();
      assert.deepEqual(await menuTitles(), fromButton);
      await browser.keys([keys.escape]);
      await gone('.menu');

      await rightClick(`${sel.lane} a.internal-link`);
      await browser.$('.menu').waitForExist();
      const fromLink = await menuTitles();
      assert.ok(!fromLink.includes('Edit card'), String(fromLink));
      assert.equal(await countAll('.menu'), 1);
    });

    it('C14 makes a note from a card and links it from the first line', async function () {
      const rest = '\n\tbring gloves';
      await make(path, two(`- [ ] Plan: the #garden [[Shed]] trip?${rest}`));
      await menu(0, 0, 'New note from card');
      const note = 'Plan the garden Shed trip';
      await expectFile(path, board(two(`- [ ] [[${note}]]${rest}`)));
      assert.ok((await listVaultFiles()).includes(`${note}.md`));
      assert.deepEqual(await rootTabs(), [path, `${note}.md`]);
      assert.equal(await activePath(), `${note}.md`);
      assert.equal(await readVaultFile(`${note}.md`), '');
    });

    it('C14 strips Markdown links and quotes from the new note name', async function () {
      await make(path, two('- [ ] Read [the guide](https://example.com) "now"'));
      await menu(0, 0, 'New note from card');
      await expectFile(path, board(two('- [ ] [[Read the guide now]]')));
      assert.ok((await listVaultFiles()).includes('Read the guide now.md'));
    });

    describe('copy link to card', function () {
      // Not the real clipboard
      beforeEach(async function () {
        await browser.execute(() => {
          const w = window as any;
          w.copied = [];
          w.realWriteText = navigator.clipboard.writeText;
          navigator.clipboard.writeText = async (text: string) => void w.copied.push(text);
        });
      });
      afterEach(async function () {
        await browser.execute(() => {
          navigator.clipboard.writeText = (window as any).realWriteText;
        });
      });
      const copied = (): Promise<string[]> => browser.execute(() => (window as any).copied);

      it('C15 copies a block link, adding an id once', async function () {
        const before = await make(path, two(water));
        await menu(0, 0, 'Copy link to card');
        const after = await waitForChange(path, before);
        const id = after.match(/Water the plants \^([a-z0-9]{4,6})\n/)?.[1];
        assert.ok(id, after);
        assert.equal(after, board(two(`${water} ^${id}`)));
        assert.deepEqual(await copied(), [`[[Cards#^${id}]]`]);
        await expectCards([['Water the plants'], ['Paint the fence']]);

        await menu(0, 0, 'Copy link to card');
        assert.deepEqual(await copied(), [`[[Cards#^${id}]]`, `[[Cards#^${id}]]`]);
        await expectUnchanged(path, after);
      });

      it('C15 reuses the block id a card already has', async function () {
        const before = await make(path, two(`${water} ^keep01`));
        await menu(0, 0, 'Copy link to card');
        assert.deepEqual(await copied(), ['[[Cards#^keep01]]']);
        await expectUnchanged(path, before);
      });
    });

    it('C16 splits a multi-line card into one card per non-empty line', async function () {
      await make(path, two('- [ ] Buy seeds\n\tweed the bed\n\n\twater it', sharpen));
      await menu(0, 0, 'Split card');
      await expectFile(
        path,
        board(two('- [ ] Buy seeds', '- [ ] weed the bed', '- [ ] water it', sharpen))
      );
    });

    it('C16 offers no Split card for a single line', async function () {
      await make(path, two(water));
      await openCardMenu(0, 0);
      assert.ok(!(await menuTitles()).includes('Split card'));
    });

    knownFailure('BUG-C1', 'C16 split keeps the cards of a completed card checked', async (bug) => {
      const before = await make(path, lanes(['Done', complete, '- [x] Oil\n\tand wipe']));
      await menu(0, 0, 'Split card');
      const after = await waitForChange(path, before);
      assert.match(after, /\] Oil\n- \[.\] and wipe\n/);
      await bug(() =>
        assert.equal(after, board(lanes(['Done', complete, '- [x] Oil', '- [x] and wipe'])))
      );
    });

    it('C17 duplicates a card', async function () {
      await make(path, two(water, sharpen));
      await menu(0, 1, 'Duplicate card');
      await expectCards([
        ['Water the plants', 'Sharpen the pencils', 'Sharpen the pencils'],
        ['Paint the fence'],
      ]);
      await expectFile(path, board(two(water, sharpen, sharpen)));
    });

    for (const [row, item, expected] of [
      ['C18', 'Insert card before', [water, '- [ ] Feed the cat', sharpen]],
      ['C19', 'Insert card after', [water, sharpen, '- [ ] Feed the cat']],
    ] as const) {
      it(`${row} ${item} opens an empty card in edit mode`, async function () {
        await make(path, two(water, sharpen));
        await menu(0, 1, item);
        const at = row === 'C18' ? 1 : 2;
        await (await inCard(0, at, sel.editor)).waitForExist();
        assert.deepEqual(await editorText(), ['']);
        await type('Feed the cat');
        await browser.keys([keys.enter]);
        await expectFile(path, board(two(...expected)));
      });
    }

    it('C20 moves a card to the top of its list', async function () {
      await make(path, two(water, sharpen, labels));
      await menu(0, 2, 'Move to top');
      await expectFile(path, board(two(labels, water, sharpen)));
    });

    it('C21 moves a card to the bottom of its list', async function () {
      await make(path, two(water, sharpen, labels));
      await menu(0, 0, 'Move to bottom');
      await expectFile(path, board(two(sharpen, labels, water)));
    });

    it('C22 archives a card', async function () {
      await make(path, two(water, sharpen));
      await menu(0, 0, 'Archive card');
      await expectCards([['Sharpen the pencils'], ['Paint the fence']]);
      await expectFile(path, board(two(sharpen) + archive(water)));
    });

    it('C23 deletes a card without archiving it', async function () {
      await make(path, two(water, sharpen));
      await menu(0, 0, 'Delete card');
      await expectCards([['Sharpen the pencils'], ['Paint the fence']]);
      await expectFile(path, board(two(sharpen)));
    });

    it('C24 moves a card to the top of another list, checked or not as it was', async function () {
      await make(path, lanes(todo, doing, done));
      await openCardMenu(0, 1);
      const item = menuEntry('Move to list');
      await item.moveTo();
      await browser.waitUntil(async () => (await menuTitles()).includes('Doing'));
      const checked = await browser.execute(() => {
        const menus = document.querySelectorAll('.menu');
        const items = menus[menus.length - 1].querySelectorAll('.menu-item');
        return Array.from(items, (el) => [
          el.querySelector('.menu-item-title')!.textContent,
          !!el.querySelector('.mod-checked') || el.classList.contains('mod-checked'),
        ]);
      });
      assert.deepEqual(checked, [
        ['To do', true],
        ['Doing', false],
        ['Done', false],
      ]);
      await pickMenu('Done');
      await expectFile(
        path,
        board(lanes(['To do', water, labels], doing, ['Done', complete, sharpen, oil]))
      );
    });

    it('C24 offers no lists to move to when there is only one', async function () {
      const before = await make(path, lanes(todo));
      await openCardMenu(0, 0);
      const item = menuEntry('Move to list');
      if (await item.isExisting()) await item.moveTo();
      await browser.pause(500);
      const titles = await menuTitles();
      assert.ok(!titles.includes('To do'), String(titles));
      await expectUnchanged(path, before);
    });
  });

  describe('checkboxes', function () {
    const shown = { 'show-checkboxes': true };
    const box = 'input.task-list-item-checkbox';
    const prefix = '.kanban-plugin__item-prefix-button-wrapper';

    it('C25 checks and unchecks a card with its checkbox', async function () {
      const before = await make(path, two(water), shown);
      const item = async () => (await inCard(0, 0, box)).parentElement().$('..').$('..').$('..');
      await click(0, 0, box);
      await expectFile(path, board(two('- [x] Water the plants'), shown));
      await expect(await item()).toHaveElementClass('is-complete');
      await click(0, 0, box);
      await expectFile(path, before);
      await expect(await item()).not.toHaveElementClass('is-complete');
    });

    it('C25 shows no card checkbox by default', async function () {
      await make(path, two(water));
      assert.equal(await count(`.kanban-plugin__item ${box}`), 0);
    });

    it('C26 archives a card of a Complete list with its box icon', async function () {
      await make(path, lanes(['To do', water], done));
      assert.equal(await count('.kanban-plugin__item [aria-label="Archive card"]'), 1);
      await click(1, 0, '[aria-label="Archive card"]');
      await expectFile(path, board(lanes(['To do', water], ['Done', complete]) + archive(oil)));
    });

    it('C27 archives from the checkbox while Ctrl/Cmd is held', async function () {
      await make(path, two(water, sharpen), shown);
      await (await inCard(0, 0, prefix)).moveTo();
      await browser.action('key').down(keys.mod).perform(true);
      const icon = await inCard(0, 0, `${prefix} a.clickable-icon`);
      await icon.waitForExist();
      assert.equal(await (await inCard(0, 0, box)).isExisting(), false);
      await icon.click();
      await browser.releaseActions();
      await expectFile(path, board(two(sharpen) + archive(water), shown));
    });

    it('C28 toggles only the clicked task inside a card', async function () {
      const text = (a: string, b: string, c: string) =>
        two(`- [ ] Pack\n\t- [${a}] tent\n\t- [${b}] stove\n\t- [${c}] map`);
      await make(path, text(' ', ' ', ' '));
      const nth = async (i: number) => (await (await card(0, 0)).$$(box))[i];
      await (await nth(1)).click();
      await expectFile(path, board(text(' ', 'x', ' ')));
      await browser.waitUntil(async () => (await (await nth(1)).isSelected()) === true);
      await (await nth(2)).click();
      await expectFile(path, board(text(' ', 'x', 'x')));
      await browser.waitUntil(async () => (await (await nth(2)).isSelected()) === true);
      await (await nth(1)).click();
      await expectFile(path, board(text(' ', ' ', 'x')));
    });

    knownFailure('BUG-C2', 'C28 a numbered task in a card toggles its own line', async (bug) => {
      const before = await make(path, two('- [ ] Trip\n\t1. [ ] book\n\t- [ ] pack'));
      await (await (await card(0, 0)).$$(box))[0].click();
      const after = await waitForChange(path, before);
      await bug(() => assert.equal(after, board(two('- [ ] Trip\n\t1. [x] book\n\t- [ ] pack'))));
    });

    knownFailure(
      'BUG-C3',
      'C28 a task written inside a code block does not shift the checkboxes',
      async (bug) => {
        const text = (code: string, real: string) =>
          two(`- [ ] Note\n\t\`\`\`\n\t- [${code}] sample\n\t\`\`\`\n\t- [${real}] real`);
        const before = await make(path, text(' ', ' '));
        await (await (await card(0, 0)).$$(box))[0].click();
        const after = await waitForChange(path, before);
        await bug(() => assert.equal(after, board(text(' ', 'x'))));
      }
    );

    it('C29 ignores a click on a task inside an embedded note', async function () {
      const before = await make(path, two('- [ ] ![[Chores]]'));
      const task = browser.$(`${sel.lane} .markdown-embed ${box}`);
      await task.waitForExist();
      await task.click();
      await expectUnchanged(path, before);
      assert.equal(await readVaultFile('Chores.md'), '- [ ] Sweep the step\n');
    });

    knownFailure(
      'BUG-C7',
      'C29 a task below an embedded note with tasks can be checked',
      async (bug) => {
        const text = (check: string) => two(`- [ ] Both\n\t![[Chores]]\n\t\n\t- [${check}] mine`);
        await make(path, text(' '));
        await browser.$(`${sel.lane} .markdown-embed ${box}`).waitForExist();
        const all = await (await card(0, 0)).$$(box);
        assert.equal(await all.length, 2);
        // The first box is the embed's, the second the card's own
        const boxes = await browser.execute(
          (s) =>
            Array.from(document.querySelectorAll<HTMLElement>(s), (el) => [
              !!el.closest('.markdown-embed'),
              el.dataset.checkboxIndex,
            ]),
          `${sel.lane} .kanban-plugin__item-markdown ${box}`
        );
        console.log('C29 boxes [in embed, index]', JSON.stringify(boxes));
        assert.deepEqual(
          boxes.map(([embedded]) => embedded),
          [true, false]
        );
        await browser.execute(() => {
          const w = window as any;
          w.released = [];
          window.addEventListener(
            'pointerup',
            (e) => w.released.push((e.target as HTMLElement).className),
            true
          );
        });
        await all[1].click();
        assert.match(
          String(await browser.execute(() => (window as any).released)),
          /task-list-item-checkbox/
        );
        await browser.pause(3500);
        const after = await readVaultFile(path);
        assert.equal(await readVaultFile('Chores.md'), '- [ ] Sweep the step\n');
        await bug(() => assert.equal(after, board(text('x'))));
      }
    );

    it('C30 keeps custom check characters through an edit and a move', async function () {
      await make(path, two('- [/] Half done', '- [-] Dropped', water), shown);
      const attr = async (l: number, c: number) =>
        (await inCard(l, c, box)).getAttribute('data-task');
      assert.equal(await attr(0, 0), '/');
      assert.equal(await attr(0, 1), '-');
      await editCard(0, 0, 'Half painted');
      await menu(0, 1, 'Move to bottom');
      await expectFile(path, board(two('- [/] Half painted', water, '- [-] Dropped'), shown));
      await dragCard([0, 0], [1, 1]);
      await expectFile(
        path,
        board(
          lanes(['To do', water, '- [-] Dropped'], ['Doing', paint, '- [/] Half painted']),
          shown
        )
      );
      assert.equal(await attr(1, 1), '/');
    });

    describe('with the Tasks plugin', function () {
      it('C31 writes the done date, and the next card of a recurring task', async function () {
        await enablePlugin('obsidian-tasks-plugin');
        const day = await today();
        const recurring = '- [ ] Water 🔁 every day 📅 2030-01-01';
        await make(path, two(recurring, sharpen), shown);
        await click(0, 1, box);
        await expectFile(path, board(two(recurring, `- [x] Sharpen the pencils ✅ ${day}`), shown));
        await click(0, 0, box);
        await expectFile(
          path,
          board(
            two(
              '- [ ] Water 🔁 every day 📅 2030-01-02',
              `- [x] Water 🔁 every day 📅 2030-01-01 ✅ ${day}`,
              `- [x] Sharpen the pencils ✅ ${day}`
            ),
            shown
          )
        );
      });

      it('C31 toggles a task inside a card the Tasks way', async function () {
        await enablePlugin('obsidian-tasks-plugin');
        const day = await today();
        await make(path, two('- [ ] Pack\n\t- [ ] tent'));
        await (await card(0, 0)).$(box).click();
        await expectFile(path, board(two(`- [ ] Pack\n\t- [x] tent ✅ ${day}`)));
      });

      const tasksData = '.obsidian/plugins/obsidian-tasks-plugin/data.json';
      const write = (data: string | null) =>
        browser.executeObsidian(
          async ({ app }, path, data) => {
            if (data !== null) await app.vault.adapter.write(path, data);
            else if (await app.vault.adapter.exists(path)) await app.vault.adapter.remove(path);
          },
          tasksData,
          data
        );
      const status = (symbol: string, next: string, kind: string) => ({
        symbol,
        name: kind,
        nextStatusSymbol: next,
        availableAsCommand: false,
        type: kind,
      });

      afterEach(async function () {
        await write(null);
      });

      it('C32 uses the Tasks done status into and out of a Complete list', async function () {
        await enablePlugin('obsidian-tasks-plugin');
        const day = await today();
        await make(path, lanes(['To do', water, sharpen], ['Done', complete]));
        await dragCard([0, 0], [1, 0]);
        await expectFile(
          path,
          board(lanes(['To do', sharpen], ['Done', complete, `- [x] Water the plants ✅ ${day}`]))
        );
        await dragCard([1, 0], [0, 1]);
        await expectFile(path, board(lanes(['To do', sharpen, water], ['Done', complete])));
      });

      knownFailure(
        'BUG-C6',
        'C32 uses a custom done status on the way into a Complete list',
        async (bug) => {
          // To do -> '>' -> Done (D)
          await write(
            JSON.stringify({
              statusSettings: {
                coreStatuses: [status(' ', '>', 'TODO')],
                customStatuses: [status('>', 'D', 'IN_PROGRESS'), status('D', ' ', 'DONE')],
              },
            })
          );
          await enablePlugin('obsidian-tasks-plugin');
          const day = await today();
          // Tasks itself has the statuses
          assert.equal(
            await browser.executeObsidian(({ app }) =>
              (app as any).plugins.plugins[
                'obsidian-tasks-plugin'
              ].apiV1.executeToggleTaskDoneCommand('- [>] x', 'Cards.md')
            ),
            `- [D] x ✅ ${day}`
          );
          const before = await make(path, lanes(['To do', water], ['Done', complete]));
          await dragCard([0, 0], [1, 0]);
          const after = await waitForChange(path, before);
          assert.match(after, /## Done\n\n\*\*Complete\*\*\n- \[.\] Water the plants/);
          await bug(() =>
            assert.equal(
              after,
              board(lanes(['To do'], ['Done', complete, `- [D] Water the plants ✅ ${day}`]))
            )
          );
        }
      );
    });
  });

  describe('dates and times', function () {
    const due = '- [ ] Label the jars @{2030-03-01}';
    const timed = '- [ ] Call @{2030-03-01} @@{14:30}';

    const typeInForm = async (text: string) => {
      await openAddForm(0);
      await type(text);
    };
    const submitAndClose = async () => {
      await browser.keys([keys.enter]);
      await browser.keys([keys.escape]);
    };
    const suggestOpen = () => browser.$(`${suggestions} .flatpickr-calendar`).waitForDisplayed();

    it('C33 inserts the day clicked in the @ suggest', async function () {
      await make(path, two(water));
      await typeInForm('Call @');
      await suggestOpen();
      const day = (await today()).slice(0, 8) + '15';
      const days = `${suggestions} .flatpickr-day:not(.prevMonthDay):not(.nextMonthDay)`;
      await browser.waitUntil(async () => (await countAll(days)) >= 28);
      await (await browser.$$(days))[14].click();
      await gone(`${suggestions} .flatpickr-calendar`);
      // The editor shows the date as a widget
      assert.deepEqual(await editorText(), [`Call ${day} `]);
      await submitAndClose();
      await expectFile(path, board(two(water, `- [ ] Call @{${day}}`)));
    });

    it('C34 picks with the arrows and Enter, and closes with Escape', async function () {
      await make(path, two(water));
      const day = await today();
      const insert = async (...presses: string[]) => {
        await type('@');
        await suggestOpen();
        for (const key of presses) await browser.keys([key]);
        await browser.keys([keys.enter]);
        await gone(`${suggestions} .flatpickr-calendar`);
        const [line] = await editorText();
        await browser.keys([keys.enter]);
        return line.match(/\d{4}-\d\d-\d\d/)![0];
      };
      await openAddForm(0);
      const picked = [
        await insert(),
        await insert(keys.down),
        await insert(keys.down, keys.down, keys.up),
      ];
      assert.deepEqual(picked, [day, await addDays(day, 7), await addDays(day, 7)]);

      // Right past the last column of a week goes on to the next month, left past
      // the first to the one before
      const weekday: number = await browser.execute(() => (window as any).moment().weekday());
      const saturday = await addDays(day, 6 - weekday);
      const toSaturday = Array(6 - weekday).fill(keys.right);
      const right = await insert(...toSaturday, keys.right);
      const month = (date: string, by: number): Promise<string> =>
        browser.execute(
          (date, by) => (window as any).moment(date).add(by, 'month').format('YYYY-MM'),
          date,
          by
        );
      const weekdayOf = (date: string): Promise<number> =>
        browser.execute((date) => (window as any).moment(date).weekday(), date);
      assert.equal(right.slice(0, 7), await month(saturday, 1), `right of ${saturday}: ${right}`);
      assert.equal(await weekdayOf(right), 0);

      const sunday = await addDays(day, -weekday);
      const left = await insert(...Array(weekday).fill(keys.left), keys.left);
      assert.equal(left.slice(0, 7), await month(sunday, -1), `left of ${sunday}: ${left}`);
      assert.equal(await weekdayOf(left), 6);

      await type('@');
      await suggestOpen();
      await browser.keys([keys.escape]);
      await gone(`${suggestions} .flatpickr-calendar`);
      await expect(browser.$(`${sel.lane} ${form}`)).toExist();
      await submitAndClose();
      await expectFile(
        path,
        board(two(water, ...[...picked, right, left].map((d) => `- [ ] @{${d}}`), '- [ ] @'))
      );
    });

    it('C35 suggests quarter hours after @@, with the hours bold', async function () {
      await make(path, two(water));
      await typeInForm('Call @@');
      await browser.waitUntil(async () => (await countAll(`${suggestions} .suggestion-item`)) > 0);
      const all = await browser.execute(
        (s) =>
          Array.from(document.querySelectorAll(`${s} .suggestion-item`), (el) => [
            el.textContent!,
            !!el.querySelector('strong'),
          ]),
        suggestions
      );
      assert.equal(all.length, 96);
      assert.deepEqual(all.slice(0, 5), [
        ['00:00', true],
        ['00:15', false],
        ['00:30', false],
        ['00:45', false],
        ['01:00', true],
      ]);
      await type('9');
      await browser.waitUntil(
        async () => (await countAll(`${suggestions} .suggestion-item`)) === 4
      );
      await (await browser.$$(`${suggestions} .suggestion-item`))[1].click();
      await browser.waitUntil(
        async () => (await countAll(`${suggestions} .suggestion-item`)) === 0
      );
      // The editor shows the time as a widget
      assert.deepEqual(await editorText(), ['Call 09:15 ']);
      await submitAndClose();
      await expectFile(path, board(two(water, '- [ ] Call @@{09:15}')));
    });

    it('C36 shows dates and times as widgets in the editor and keeps the raw text', async function () {
      const settings = { 'date-display-format': 'D MMM YYYY' };
      await make(path, two(timed), settings);
      // Not a double-click: a click on a date opens its picker
      await menu(0, 0, 'Edit card');
      await browser.$(`${sel.lane} .cm-kanban-date`).waitForExist();
      assert.equal(await browser.$(`${sel.lane} .cm-kanban-date`).getText(), '1 Mar 2030');
      assert.equal(await browser.$(`${sel.lane} .cm-kanban-time`).getText(), '14:30');
      await selectAll();
      await browser.keys([keys.left]);
      await type('Please ');
      await browser.keys([keys.enter]);
      await expectFile(path, board(two('- [ ] Please Call @{2030-03-01} @@{14:30}'), settings));
    });

    it('C37 appends a date from the menu', async function () {
      await make(path, two(water));
      await menu(0, 0, 'Add date');
      await pickDate('2031-07-15');
      await gone(datePicker);
      await expectFile(path, board(two(`${water} @{2031-07-15}`)));
    });

    it('C38 replaces a date in place from the menu', async function () {
      await make(path, two('- [ ] Label @{2030-03-01} the jars'));
      await menu(0, 0, 'Edit date');
      await expect(browser.$(`${datePicker} .flatpickr-day.selected`)).toHaveAttribute(
        'aria-label',
        'March 1, 2030'
      );
      await pickDate('2031-07-15');
      await expectFile(path, board(two('- [ ] Label @{2031-07-15} the jars')));
    });

    it('C39 removes a date', async function () {
      await make(path, two('- [ ] Label @{2030-03-01} the jars'));
      await menu(0, 0, 'Remove date');
      await expectFile(path, board(two('- [ ] Label the jars')));
    });

    it('C40 appends a time from the menu, offered only with a date', async function () {
      await make(path, two(water, due));
      await openCardMenu(0, 0);
      const titles = await menuTitles();
      assert.ok(titles.includes('Add date') && !titles.includes('Add time'), String(titles));
      await browser.keys([keys.escape]);
      await menu(0, 1, 'Add time');
      await pickTime('14:15');
      await gone(timePicker);
      await expectFile(path, board(two(water, `${due} @@{14:15}`)));
    });

    it('C41 replaces a time, with the current one selected', async function () {
      await make(path, two(timed));
      await menu(0, 0, 'Edit time');
      const selected = browser.$(`${timePicker} .is-selected`);
      await selected.waitForExist();
      assert.equal(await selected.getAttribute('data-value'), '14:30');
      assert.equal(await countAll(`${timePicker} .is-selected`), 1);
      await pickTime('16:45');
      await expectFile(path, board(two('- [ ] Call @{2030-03-01} @@{16:45}')));
    });

    it('C42 removes a time', async function () {
      await make(path, two(timed));
      await menu(0, 0, 'Remove time');
      await expectFile(path, board(two('- [ ] Call @{2030-03-01}')));
    });

    for (const moveDates of [false, true]) {
      const where = moveDates ? 'in the card footer' : 'in the card text';
      const scope = moveDates ? '.kanban-plugin__item-metadata' : '.kanban-plugin__item-markdown';
      const settings = moveDates ? { 'move-dates': true } : undefined;

      it(`C43 changes a date clicked ${where}`, async function () {
        await make(path, two(timed), settings);
        await click(0, 0, `${scope} .kanban-plugin__item-metadata-date`);
        await pickDate('2031-07-15');
        await expectFile(path, board(two('- [ ] Call @{2031-07-15} @@{14:30}'), settings));
      });

      it(`C44 changes a time clicked ${where}`, async function () {
        await make(path, two(timed), settings);
        await click(0, 0, `${scope} .kanban-plugin__item-metadata-time`);
        await pickTime('16:45');
        await expectFile(path, board(two('- [ ] Call @{2030-03-01} @@{16:45}'), settings));
      });
    }

    for (const [name, item, picker] of [
      ['date', 'Edit date', datePicker],
      ['time', 'Edit time', timePicker],
    ]) {
      it(`C45 closes the ${name} picker on Escape and on a click outside`, async function () {
        const before = await make(path, two(timed));
        for (const close of [
          () => browser.keys([keys.escape]),
          async () => (await lane(1)).$('.kanban-plugin__lane-title').click(),
        ]) {
          await menu(0, 0, item);
          await browser.$(picker).waitForDisplayed();
          await browser.pause(200);
          await close();
          await gone(picker);
        }
        await expectUnchanged(path, before);
      });
    }

    const wiki = (date: string) => `@[[${date}]]`;
    const markdownLink = (date: string) => `@[${date}](Daily/${date}.md)`;
    const linkDates = { 'link-date-to-daily-note': true };

    const useDailyNotes = async (markdown: boolean) => {
      await enableCorePlugin('daily-notes', { folder: 'Daily' });
      await setConfig('useMarkdownLinks', markdown);
    };

    /** Adds a date from the menu, then a card with a date from the @ suggest */
    async function addLinkedDates(link: (date: string) => string) {
      await make(path, two(water), linkDates);
      await menu(0, 0, 'Add date');
      await pickDate('2031-07-15');
      await expectFile(path, board(two(`${water} ${link('2031-07-15')}`), linkDates));
      await openAddForm(0);
      await type('Call @');
      await suggestOpen();
      await browser.keys([keys.enter]);
      await gone(`${suggestions} .flatpickr-calendar`);
      const call = `- [ ] Call ${link(await today())}`;
      await submitAndClose();
      await expectFile(path, board(two(`${water} ${link('2031-07-15')}`, call), linkDates));
      return call;
    }

    it('C46 links dates to daily notes with wiki links, and edits and removes them', async function () {
      await useDailyNotes(false);
      const call = await addLinkedDates(wiki);
      await menu(0, 0, 'Edit date');
      await pickDate('2031-08-20');
      await expectFile(path, board(two(`${water} ${wiki('2031-08-20')}`, call), linkDates));
      await menu(0, 0, 'Remove date');
      await expectFile(path, board(two(water, call), linkDates));
    });

    it('C46 writes Markdown links to daily notes when the app uses them', async function () {
      await useDailyNotes(true);
      await addLinkedDates(markdownLink);
    });

    knownFailure(
      'BUG-C4',
      'C46 a date written as a Markdown link can be edited from the menu',
      async (bug) => {
        await useDailyNotes(true);
        await make(path, two(`${water} ${markdownLink('2031-07-15')}`), linkDates);
        await expect(browser.$(`${sel.lane} a.internal-link`)).toHaveText('2031-07-15');
        await openCardMenu(0, 0);
        const titles = await menuTitles();
        assert.ok(titles.includes('Duplicate card'), String(titles));
        await bug(() => assert.ok(titles.includes('Edit date'), String(titles)));
      }
    );
  });

  describe('content and links', function () {
    const link = `${sel.lane} .kanban-plugin__item a.internal-link`;

    it('C47 renders Markdown in a card', async function () {
      await make(
        path,
        two(
          '- [ ] # Big\n\t**bold** and `code`\n\t\n\t- first\n\t- second\n\t\n\t![[Shed]]\n\t![[dot.png]]'
        )
      );
      const md = `${sel.lane} .kanban-plugin__item-markdown`;
      await expect(browser.$(`${md} h1`)).toHaveText('Big');
      await expect(browser.$(`${md} strong`)).toHaveText('bold');
      await expect(browser.$(`${md} code`)).toHaveText('code');
      await expect(browser.$$(`${md} ul li`)).toBeElementsArrayOfSize(2);
      await browser.waitUntil(() =>
        browser.execute(
          (md) =>
            !!document
              .querySelector(`${md} .markdown-embed`)
              ?.textContent?.includes('A shed with a red door.'),
          md
        )
      );
      await browser.$(`${md} img`).waitForExist();
      assert.ok(
        await browser.execute(
          (md) => document.querySelector<HTMLImageElement>(`${md} img`)!.naturalWidth === 1,
          md
        ),
        'the image did not load'
      );
    });

    it('C48 opens a link in the same tab, or a new one with Mod or middle click', async function () {
      for (const [how, tabs] of [
        ['plain', ['Shed.md']],
        ['mod', [path, 'Shed.md']],
        ['middle', [path, 'Shed.md']],
      ] as const) {
        await browser.executeObsidian(({ app }) => {
          const leaves: any[] = [];
          app.workspace.iterateRootLeaves((leaf: any) => void leaves.push(leaf));
          leaves.forEach((leaf) => leaf.detach());
        });
        await make(path, two('- [ ] Visit [[Shed]]'));
        const a = browser.$(link);
        if (how === 'plain') await a.click();
        else await modClick(a, how === 'middle' ? 'middle' : 'left');
        await browser.waitUntil(async () => (await rootTabs()).includes('Shed.md'), {
          timeoutMsg: `${how} click did not open the note`,
        });
        assert.deepEqual(await rootTabs(), tabs, how);
      }
    });

    it('C48 opens the daily note of a clicked date link', async function () {
      await enableCorePlugin('daily-notes');
      await writeBoard('2030-03-01.md', '---\nkind: day\n---\nThe day.\n');
      await make(path, two('- [ ] Meet @[[2030-03-01]]'), { 'link-date-to-daily-note': true });
      await browser.$(link).click();
      await browser.waitUntil(async () => (await activePath()) === '2030-03-01.md');
    });

    it('C49 marks a link to a missing note as unresolved', async function () {
      await make(path, two('- [ ] [[Shed]]', '- [ ] [[Nowhere]]'));
      await expect(await inCard(0, 1, 'a.internal-link')).toHaveElementClass('is-unresolved');
      await expect(await inCard(0, 0, 'a.internal-link')).not.toHaveElementClass('is-unresolved');
    });

    it("C50 shows Obsidian's link menu on a right-click on a link", async function () {
      await make(path, two('- [ ] [[Shed]]'));
      await rightClick(link);
      await browser.$('.menu').waitForExist();
      const titles = await menuTitles();
      assert.ok(titles.includes('Open in new tab'), String(titles));
      assert.ok(!titles.includes('Edit card') && !titles.includes('Archive card'), String(titles));
    });

    it('C51 asks for a hover preview of a link', async function () {
      await make(path, two('- [ ] [[Shed]]'));
      await browser.executeObsidian(({ app }) => {
        const w = window as any;
        w.hovered = [];
        w.hoverRef = (app.workspace as any).on('hover-link', (e: any) =>
          w.hovered.push([e.linktext, e.sourcePath, e.source])
        );
      });
      try {
        // The pointer may already be where the link is, and then no mouseover fires
        await (await lane(1)).$('.kanban-plugin__lane-title').moveTo();
        await browser.$(link).moveTo();
        await browser.waitUntil(() => browser.execute(() => (window as any).hovered.length > 0));
        assert.deepEqual(await browser.execute(() => (window as any).hovered[0]), [
          'Shed',
          path,
          'preview',
        ]);
      } finally {
        await browser.executeObsidian(({ app }) => app.workspace.offref((window as any).hoverRef));
      }
    });

    it('C52 opens an external link and shows its menu', async function () {
      await make(path, two('- [ ] [a site](https://example.com/page)'));
      await browser.execute(() => {
        const w = window as any;
        w.opened = [];
        w.realOpen = window.open;
        window.open = (...args: any[]) => (w.opened.push(args[0]), null);
      });
      try {
        const external = `${sel.lane} a.external-link`;
        await browser.$(external).click();
        await browser.pause(300);
        assert.deepEqual(await browser.execute(() => (window as any).opened), [
          'https://example.com/page',
        ]);
        await rightClick(external);
        await browser.$('.menu').waitForExist();
        const titles = await menuTitles();
        assert.ok(titles.includes('Copy URL'), String(titles));
        assert.ok(!titles.includes('Edit card'), String(titles));
      } finally {
        await browser.execute(() => {
          window.open = (window as any).realOpen;
        });
      }
    });

    it('C53 completes a [[ link in the add form and keeps the form open', async function () {
      await make(path, two(water));
      await openAddForm(0);
      await type('See [[She');
      const suggestion = browser.$(
        `//div[contains(@class,"suggestion-container")]//div[contains(@class,"suggestion-item")][contains(.,"Shed")]`
      );
      await suggestion.waitForDisplayed();
      await suggestion.click();
      await expect(browser.$(`${sel.lane} ${form}`)).toExist();
      await browser.waitUntil(async () => (await editorText())[0]?.includes('Shed'));
      await browser.keys([keys.enter]);
      await browser.keys([keys.escape]);
      await expectFile(path, board(two(water, '- [ ] See [[Shed]]')));
    });

    it('C54 follows the rename of a linked note', async function () {
      await setConfig('alwaysUpdateLinks', true);
      try {
        await make(path, two('- [ ] Visit [[Shed]]'));
        await browser.executeObsidian(async ({ app }) => {
          await app.fileManager.renameFile(app.vault.getAbstractFileByPath('Shed.md')!, 'Barn.md');
        });
        await expectFile(path, board(two('- [ ] Visit [[Barn]]')));
        await expectCards([['Visit Barn'], ['Paint the fence']]);
        await expect(browser.$(link)).toHaveAttribute('data-href', 'Barn');
      } finally {
        await setConfig('alwaysUpdateLinks', false);
      }
    });
  });

  describe('dragging', function () {
    it('C55 reorders cards within a list', async function () {
      await make(path, two(water, sharpen, labels));
      await dragCard([0, 0], [0, 2]);
      await expectFile(path, board(two(sharpen, labels, water)));
      await dragCard([0, 2], [0, 0]);
      await expectFile(path, board(two(water, sharpen, labels)));
      await dragCard([0, 2], [0, 1]);
      await expectFile(path, board(two(water, labels, sharpen)));
    });

    it('C56 moves a card to another list, and onto an empty one', async function () {
      await make(path, lanes(todo, doing, ['Empty']));
      await dragCard([0, 1], [1, 0]);
      await expectFile(
        path,
        board(lanes(['To do', water, labels], ['Doing', sharpen, paint], ['Empty']))
      );
      await dragCard([0, 0], [2, 0]);
      await expectFile(
        path,
        board(lanes(['To do', labels], ['Doing', sharpen, paint], ['Empty', water]))
      );
    });

    it('C57 checks a card dragged into a Complete list and unchecks it on the way out', async function () {
      await make(path, lanes(['To do', water, sharpen], done));
      await dragCard([0, 0], [1, 0]);
      await expectFile(
        path,
        board(lanes(['To do', sharpen], ['Done', complete, '- [x] Water the plants', oil]))
      );
      await dragCard([1, 1], [0, 0]);
      await expectFile(
        path,
        board(
          lanes(
            ['To do', '- [ ] Oil the gate hinge', sharpen],
            ['Done', complete, '- [x] Water the plants']
          )
        )
      );
    });

    it('C58 puts a card dropped on a collapsed list at its top', async function () {
      const settings = { 'list-collapse': [false, true] };
      await make(path, two(water, sharpen), settings);
      const target = (await lane(1)).$('.kanban-plugin__lane-header-wrapper');
      await dragOnto(await card(0, 1), target);
      await expectFile(path, board(lanes(['To do', water], ['Doing', sharpen, paint]), settings));
    });

    it('C59 forgets how a list was sorted when a card is dragged into it', async function () {
      await make(path, lanes(['To do', '- [ ] b', '- [ ] a'], ['Doing', '- [ ] c']));
      const sort = async () => {
        await openListMenu(0);
        await pickMenu('Sort by', 'Sort by card text');
      };
      await sort();
      await expectFile(path, board(lanes(['To do', '- [ ] a', '- [ ] b'], ['Doing', '- [ ] c'])));
      // Without a drag, the second sort reverses
      await sort();
      await expectFile(path, board(lanes(['To do', '- [ ] b', '- [ ] a'], ['Doing', '- [ ] c'])));
      await sort();
      await expectFile(path, board(lanes(['To do', '- [ ] a', '- [ ] b'], ['Doing', '- [ ] c'])));
      await dragCard([1, 0], [0, 0]);
      await expectFile(path, board(lanes(['To do', '- [ ] c', '- [ ] a', '- [ ] b'], ['Doing'])));
      await sort();
      await expectFile(path, board(lanes(['To do', '- [ ] a', '- [ ] b', '- [ ] c'], ['Doing'])));
    });

    const scrollOf = (selector: string, side: 'scrollTop' | 'scrollLeft'): Promise<number> =>
      browser.execute((s, side) => document.querySelector(s)![side], selector, side);

    /** Drags the first card to `to` and holds it there while `check` runs */
    async function hold(to: { x: number; y: number }, check: () => Promise<unknown>) {
      const el = await card(0, 0);
      const { x, y } = await el.getLocation();
      const { width } = await el.getSize();
      const from = { x: Math.round(x + width / 2), y: Math.round(y + 10) };
      const action = browser.action('pointer', { parameters: { pointerType: 'mouse' } });
      action
        .move({ ...from, duration: 0 })
        .down()
        .pause(100);
      for (let i = 1; i <= 10; i++) {
        action
          .move({
            x: Math.round(from.x + ((to.x - from.x) * i) / 10),
            y: Math.round(from.y + ((to.y - from.y) * i) / 10),
            duration: 30,
          })
          .pause(30);
      }
      await action.perform(true);
      try {
        await check();
      } finally {
        await browser.releaseActions();
        await browser.pause(500);
      }
    }

    it('C60 scrolls a long list while a card is held at its bottom edge', async function () {
      const cards = Array.from({ length: 40 }, (_, i) => `- [ ] Card ${i + 1}`);
      await make(path, lanes(['To do', ...cards]));
      const items = `${sel.lane} .kanban-plugin__lane-items`;
      assert.equal(await scrollOf(items, 'scrollTop'), 0);
      const box = await browser.$(items);
      const { x, y } = await box.getLocation();
      const { width, height } = await box.getSize();
      await hold({ x: Math.round(x + width / 2), y: Math.round(y + height - 8) }, () =>
        browser.waitUntil(async () => (await scrollOf(items, 'scrollTop')) > 100, {
          timeoutMsg: 'the list did not scroll',
        })
      );
    });

    it('C60 scrolls a wide board while a card is held at its right edge', async function () {
      const all = Array.from({ length: 10 }, (_, i) => [`List ${i + 1}`, `- [ ] Card ${i + 1}`]);
      await make(path, lanes(...all));
      const scroller = `${sel.root} .kanban-plugin__board`;
      assert.equal(await scrollOf(scroller, 'scrollLeft'), 0);
      const box = await browser.$(scroller);
      const { x, y } = await box.getLocation();
      const { width } = await box.getSize();
      await hold({ x: Math.round(x + width - 8), y: Math.round(y + 150) }, () =>
        browser.waitUntil(async () => (await scrollOf(scroller, 'scrollLeft')) > 100, {
          timeoutMsg: 'the board did not scroll',
        })
      );
    });

    async function twoBoards(settings?: Record<string, unknown>) {
      const other = lanes(['Later', '- [ ] Rake', '- [ ] Dig'], ['Folded', '- [ ] Prune']);
      await writeBoard('Other.md', board(other, settings));
      await make(path, lanes(['To do', water, sharpen]));
      await browser.executeObsidian(async ({ app }) => {
        const leaf = (app.workspace as any).getLeaf('split', 'vertical');
        await leaf.openFile(app.vault.getAbstractFileByPath('Other.md'));
      });
      // Not the card of a collapsed list
      const shown = settings ? 4 : 5;
      await browser.waitUntil(
        async () => (await countAll('.kanban-plugin__item-wrapper')) === shown
      );
      await browser.pause(500);
    }

    /** The nth list on screen: 0 is Cards.md, then the lists of Other.md */
    const anyLane = async (i: number) =>
      (await browser.$$('.mod-root .kanban-plugin__lane-wrapper'))[i];

    it('C61 moves a card to where it is dropped on another board', async function () {
      await twoBoards();
      const source = (await (await anyLane(0)).$$(sel.card))[0];
      const target = (await (await anyLane(1)).$$(sel.card))[1];
      await dragOnto(source, target, 0.25);
      await expectFile(path, board(lanes(['To do', sharpen])));
      await expectFile(
        'Other.md',
        board(lanes(['Later', '- [ ] Rake', water, '- [ ] Dig'], ['Folded', '- [ ] Prune']))
      );
    });

    for (const [method, folded] of [
      ['append', ['- [ ] Prune', water]],
      ['prepend', [water, '- [ ] Prune']],
    ] as const) {
      it(`C61 ${method}s a card dropped on a collapsed list of another board`, async function () {
        const settings = { 'new-card-insertion-method': method, 'list-collapse': [false, true] };
        await twoBoards(settings);
        const source = (await (await anyLane(0)).$$(sel.card))[0];
        await dragOnto(source, (await anyLane(2)).$('.kanban-plugin__lane-header-wrapper'));
        await expectFile(path, board(lanes(['To do', sharpen])));
        await expectFile(
          'Other.md',
          board(lanes(['Later', '- [ ] Rake', '- [ ] Dig'], ['Folded', ...folded]), settings)
        );
      });
    }
  });

  describe('dropping from outside', function () {
    // Its middle is over the only card, so new cards go in before that one
    const firstList = `${sel.lane}:first-child .kanban-plugin__lane-items`;
    const dropped = (...cards: string[]) => board(two(...cards, water));
    const setup = () => make(path, two(water));

    for (const [name, data, expected] of [
      ['plain text', { 'text/plain': 'Feed the cat' }, '- [ ] Feed the cat'],
      [
        'several lines of text',
        { 'text/plain': 'Feed the cat\nand the dog' },
        '- [ ] Feed the cat\n\tand the dog',
      ],
      ['a URL', { 'text/uri-list': 'https://example.com/a' }, '- [ ] https://example.com/a'],
      [
        'HTML',
        {
          'text/html': '<b>Bold</b> <a href="https://example.com/b">link</a>',
          'text/plain': 'Bold link',
        },
        '- [ ] **Bold** [link](https://example.com/b)',
      ],
    ] as const) {
      it(`C62 makes a card of dropped ${name}`, async function () {
        await setup();
        await htmlDrop(firstList, { data });
        await expectFile(path, dropped(expected));
      });
    }

    for (const [name, drop, expected] of [
      ['a note', { draggable: { type: 'file', path: 'Shed.md' } }, ['- [ ] [[Shed]]']],
      [
        'several notes',
        { draggable: { type: 'files', paths: ['Shed.md', 'Chores.md'] } },
        ['- [ ] [[Shed]]', '- [ ] [[Chores]]'],
      ],
      [
        'the notes of a folder, not of its subfolders,',
        { draggable: { type: 'folder', path: 'Shelf' } },
        ['- [ ] [[Jars]]', '- [ ] [[Keys]]'],
      ],
      [
        'a link with its alias',
        {
          draggable: { type: 'link', path: 'Shed.md', linktext: 'Shed' },
          data: { 'text/html': '<a>the red shed</a>' },
        },
        ['- [ ] [[Shed|the red shed]]'],
      ],
      [
        'a link to a missing note',
        {
          draggable: { type: 'link', linktext: 'Nowhere' },
          data: { 'text/html': '<a>not yet</a>' },
        },
        ['- [ ] [[Nowhere|not yet]]'],
      ],
    ] as const) {
      it(`C63 links ${name} when dropped`, async function () {
        await setup();
        await htmlDrop(firstList, drop as any);
        await expectFile(path, dropped(...expected));
      });
    }

    it('C64 saves dropped files as attachments and links them', async function () {
      await setup();
      await htmlDrop(firstList, {
        files: [{ name: 'list.txt', type: 'text/plain', content: 'nails\n' }],
      });
      await expectFile(path, dropped('- [ ] [[list.txt]]'));
      assert.equal(await readVaultFile('list.txt'), 'nails\n');
    });

    it('C65 opens the add form when something is dragged over the button', async function () {
      const before = await setup();
      await dragOver(`${sel.lane}:first-child ${button}`);
      await browser.$(`${sel.lane} ${form}`).waitForExist();
      await browser.keys([keys.escape]);
      await expectUnchanged(path, before);
    });

    it('C65 opens the add form when something is dragged over the header icon', async function () {
      await make(path, two(water), { 'new-card-insertion-method': 'prepend-compact' });
      await dragOver(`${sel.lane}:first-child [aria-label="Add a card"]`);
      await browser.$(`${sel.lane} ${form}`).waitForExist();
    });

    it('C66 checks a card dropped into a Complete list', async function () {
      await make(path, lanes(done));
      await htmlDrop(firstList, { data: { 'text/plain': 'Fix the latch' } });
      await expectFile(path, board(lanes(['Done', complete, '- [x] Fix the latch', oil])));
    });

    it('C66 adds the done date of Tasks to a card dropped into a Complete list', async function () {
      await enablePlugin('obsidian-tasks-plugin');
      const day = await today();
      await make(path, lanes(done));
      await htmlDrop(firstList, { data: { 'text/plain': 'Fix the latch' } });
      await expectFile(
        path,
        board(lanes(['Done', complete, `- [x] Fix the latch ✅ ${day}`, oil]))
      );
    });
  });

  it('C67 pastes text into a card editor', async function () {
    await make(path, two(water));
    await openAddForm(0);
    await type('Buy ');
    await browser.execute(() => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', 'brass hinges');
      document.activeElement!.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true })
      );
    });
    await browser.keys([keys.enter]);
    await browser.keys([keys.escape]);
    await expectFile(path, board(two(water, '- [ ] Buy brass hinges')));
  });
});

type El = ReturnType<typeof browser.$> | WebdriverIO.Element;

/** Drags one element onto another, `fy` of the way down it */
async function dragOnto(source: El, target: El, fy = 0.5) {
  const at = async (el: El, f: number) => {
    const { x, y } = await (await el).getLocation();
    const { width, height } = await (await el).getSize();
    return { x: Math.round(x + width / 2), y: Math.round(y + height * f) };
  };
  await drag(await at(source, 0.5), await at(target, fy));
}

const dragOver = (selector: string) =>
  browser.execute((selector) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/plain', 'something');
    document
      .querySelector(selector)!
      .dispatchEvent(
        new DragEvent('dragover', { dataTransfer, bubbles: true, cancelable: true, view: window })
      );
  }, selector);
