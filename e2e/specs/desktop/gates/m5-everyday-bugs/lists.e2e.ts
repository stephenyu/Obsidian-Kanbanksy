// Gate tests for docs/work/m5-everyday-bugs (T18, desktop). Each test is the known failure of
// the same name in specs/desktop/boards.e2e.ts, with the assertion that was inside bug() made
// plain. BUG-B1 is in specs/mobile/gates/m5-everyday-bugs/. Fixtures: e2e/vault/boards/
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';

import { useVault } from '../../../../helpers/area';
import { activeLeaf, board, list, openBoard } from '../../../../helpers/board';
import { count, expectCount, expectText, headerButton, seed } from '../../../../helpers/boards';
import { dragList } from '../../../../helpers/dnd';
import { keys, openListMenu, pickMenu, selectAll, type } from '../../../../helpers/ui';
import { expectFile, expectUnchanged, waitForChange } from '../../../../helpers/vault';

const path = 'T.md';

const water = '- [ ] Water the plants';
const sharpen = '- [ ] Sharpen the pencils';
const oil = '- [x] Oil the gate hinge';

/** Two lists, To do and Done (marked complete) */
const two = (value?: Record<string, unknown>, todo = [water, sharpen]) =>
  board(list('To do', ...todo) + list('Done', '**Complete**', oil), value);

const three = (value?: Record<string, unknown>) =>
  board(list('One', '- [ ] a') + list('Two', '- [ ] b') + list('Three', '- [ ] c'), value);

async function start(content: string, file = path) {
  await seed(file, content);
  await openBoard(file);
}

const form = `${activeLeaf} .kanban-plugin__lane-form-wrapper`;
const titles = `${activeLeaf} .kanban-plugin__lane-title-text`;
const lanes = `${activeLeaf} .kanban-plugin__lane-wrapper`;
const titleEditor = `${lanes} .kanban-plugin__lane-title .cm-content`;
const closeX = `${activeLeaf} .kanban-plugin__lane-header-wrapper [aria-label="Close"]`;

const laneTitle = async (index: number) =>
  (await browser.$$(lanes))[index].$('.kanban-plugin__lane-title');

/** Which lists are collapsed on screen */
const collapsed = () =>
  browser.execute(
    (s) =>
      Array.from(document.querySelectorAll(s), (l) => l.classList.contains('collapse-horizontal')),
    lanes
  );

const toggleCollapse = async (index: number) =>
  (await browser.$$(lanes))[index].$('.kanban-plugin__lane-collapse').click();

const menu = async (lane: number, item: string) => {
  await openListMenu(lane);
  await pickMenu(item);
};

describe('gates m5-everyday-bugs: lists', function () {
  useVault('boards');

  it('BUG-B5: the add list form marks the new list complete', async function () {
    const added = (body: string, collapse: boolean[]) =>
      board(list('To do', water, sharpen) + list('Done', '**Complete**', oil) + body, {
        'list-collapse': collapse,
      });
    await start(two());
    await headerButton('Add a list').click();
    const toggle = browser.$(`${form} .checkbox-container`);
    await type('Shipped');
    await toggle.click();
    await expect(toggle).toHaveElementClass('is-enabled');
    await browser.$(`${form} .kanban-plugin__lane-action-add`).click();
    await expect(toggle).not.toHaveElementClass('is-enabled');
    const saved = await waitForChange(path, two());
    assert.equal(saved, added(list('Shipped', '**Complete**'), [false]));
  });

  it('BUG-B4: a title closed with x is not applied by the next edit', async function () {
    await start(two());
    await openListMenu(0);
    await pickMenu('Edit list');
    await selectAll();
    await type('Thrown away');
    await browser.$(closeX).click();
    await expectText(titles, ['To do', 'Done']);
    await expectUnchanged(path, two());

    // Edit again and press Enter without typing
    await (await laneTitle(0)).doubleClick();
    await type('');
    await browser.keys([keys.enter]);
    await expectCount(titleEditor, 0);
    await expectUnchanged(path, two());
    await expectText(titles, ['To do', 'Done']);
  });

  // Collapsing the first list saves [true]; the lists after it have no entry
  it('BUG-B2: a collapsed list stays collapsed when dragged', async function () {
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
    assert.equal(shown.filter(Boolean).length, 1, `${names} ${shown}`);
    assert.equal(names[shown.indexOf(true)], 'One', `${names} ${shown}`);
  });

  for (const [item, index] of [
    ['Insert list before', 1],
    ['Insert list after', 2],
  ] as const) {
    const inserted = (name: string) => {
      const next = index === 1 ? '## Two' : '## Three';
      return three({ 'list-collapse': [false] }).replace(next, `${list(name)}${next}`);
    };

    it(`BUG-B3: ${item.toLowerCase()} opens the new list for editing`, async function () {
      await start(three());
      await menu(1, item);
      const saved = await waitForChange(path, three());
      assert.equal(saved, inserted(''));
      await expectCount(lanes, 4);
      await browser.pause(1000);
      assert.equal(await count(titleEditor), 1);
      // The title can be typed straight away
      await type('New');
      await browser.keys([keys.enter]);
      const names = ['One', 'Two', 'Three'];
      names.splice(index, 0, 'New');
      await expectText(titles, names);
      await expectFile(path, inserted('New'));
    });
  }
});
