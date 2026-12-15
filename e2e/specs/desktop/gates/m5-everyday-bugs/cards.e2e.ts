// Gate tests for docs/work/m5-everyday-bugs, package P1 (cards UI): BUG-C1, C2, C3, C5, C7, S7.
// Each test is the known failure of the same name in specs/desktop/cards.e2e.ts (BUG-S7: in
// specs/desktop/settings.e2e.ts, here on the cards fixtures), with the assertion that was
// inside bug() made plain. Fixtures: e2e/vault/cards/
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';

import { useVault } from '../../../../helpers/area';
import { board, card, sel } from '../../../../helpers/board';
import { count, lanes, make } from '../../../../helpers/cards';
import { enableCorePlugin } from '../../../../helpers/plugins';
import { setBoardSetting } from '../../../../helpers/settings';
import { keys, openCardMenu, pickDate, pickMenu, selectAll } from '../../../../helpers/ui';
import { expectFile, readVaultFile, waitForChange } from '../../../../helpers/vault';

const path = 'Cards.md';

const water = '- [ ] Water the plants';
const paint = '- [ ] Paint the fence';
const complete = '**Complete**';
const doing = ['Doing', paint];
const two = (...first: string[]) => lanes(['To do', ...first], doing);

const box = 'input.task-list-item-checkbox';

const menu = async (l: number, c: number, ...items: string[]) => {
  await openCardMenu(l, c);
  await pickMenu(...items);
};

/** Puts an editor at the end of the card's last line */
async function startEdit(l: number, c: number) {
  await (await card(l, c)).$('.kanban-plugin__item-title').doubleClick();
  await selectAll();
  await browser.keys([keys.right]);
}

describe('gates m5-everyday-bugs: cards', function () {
  useVault('cards');

  it('BUG-C1: C16 split keeps the cards of a completed card checked', async function () {
    const before = await make(path, lanes(['Done', complete, '- [x] Oil\n\tand wipe']));
    await menu(0, 0, 'Split card');
    const after = await waitForChange(path, before);
    assert.equal(after, board(lanes(['Done', complete, '- [x] Oil', '- [x] and wipe'])));
  });

  it('BUG-C2: C28 a numbered task in a card toggles its own line', async function () {
    const before = await make(path, two('- [ ] Trip\n\t1. [ ] book\n\t- [ ] pack'));
    await (await (await card(0, 0)).$$(box))[0].click();
    const after = await waitForChange(path, before);
    assert.equal(after, board(two('- [ ] Trip\n\t1. [x] book\n\t- [ ] pack')));
  });

  it('BUG-C3: C28 a task written inside a code block does not shift the checkboxes', async function () {
    const text = (code: string, real: string) =>
      two(`- [ ] Note\n\t\`\`\`\n\t- [${code}] sample\n\t\`\`\`\n\t- [${real}] real`);
    const before = await make(path, text(' ', ' '));
    await (await (await card(0, 0)).$$(box))[0].click();
    const after = await waitForChange(path, before);
    assert.equal(after, board(text(' ', 'x')));
  });

  it('BUG-C7: C29 a task below an embedded note with tasks can be checked', async function () {
    const text = (check: string) => two(`- [ ] Both\n\t![[Chores]]\n\t\n\t- [${check}] mine`);
    const before = await make(path, text(' '));
    await browser.$(`${sel.lane} .markdown-embed ${box}`).waitForExist();
    const all = await (await card(0, 0)).$$(box);
    assert.equal(await all.length, 2);
    // The first box is the embed's, the second the card's own
    const embedded = await browser.execute(
      (s) =>
        Array.from(
          document.querySelectorAll<HTMLElement>(s),
          (el) => !!el.closest('.markdown-embed')
        ),
      `${sel.lane} .kanban-plugin__item-markdown ${box}`
    );
    assert.deepEqual(embedded, [true, false]);
    await all[1].click();
    const after = await waitForChange(path, before);
    assert.equal(after, board(text('x')));
    assert.equal(await readVaultFile('Chores.md'), '- [ ] Sweep the step\n');
  });

  it("BUG-C5: C11 Mod+Enter submits a card edit with Obsidian's default hotkeys", async function () {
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
    assert.equal(await count(sel.editor), 0);
  });

  it('BUG-S7: "Edit date" works on a date written before linking was on', async function () {
    await enableCorePlugin('daily-notes', { folder: 'Daily' });
    const linkDates = { 'link-date-to-daily-note': true };
    const dated = '- [ ] Label the jars @{2030-03-01}';
    await make(path, two(dated));
    await setBoardSetting('Link dates to daily notes', true);
    await expectFile(path, board(two(dated), linkDates));
    await menu(0, 0, 'Edit date');
    await pickDate('2031-07-15');
    await expectFile(path, board(two('- [ ] Label the jars @[[2031-07-15]]'), linkDates));
  });
});
