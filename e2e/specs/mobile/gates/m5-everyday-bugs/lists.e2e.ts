// Gate tests for docs/work/m5-everyday-bugs (T18, mobile). BUG-B1 is the known failure of the
// same name in specs/mobile/mobile.e2e.ts, made plain; the B64 tests here replace the
// "entry N of the file menu" tests there, which only exist because of BUG-B1.
// wdio.conf.mts runs this on the emulated phone only. Fixtures: e2e/vault/boards/
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';

import { useVault } from '../../../../helpers/area';
import { archive, board, list, openBoard } from '../../../../helpers/board';
import { headerButton } from '../../../../helpers/boards';
import { menuTitles, pickMenu } from '../../../../helpers/ui';
import { expectFile, expectUnchanged } from '../../../../helpers/vault';

const path = 'Boards.md';
const water = '- [ ] Water the plants';
const sharpen = '- [ ] Sharpen the pencils';
const oil = '- [x] Oil the gate hinge';
const two = (todo = [water, sharpen]) =>
  board(list('To do', ...todo) + list('Done', '**Complete**', oil));

describe('gates m5-everyday-bugs: mobile lists', function () {
  useVault('boards');

  beforeEach(async function () {
    await openBoard(path);
    const phone = await browser.executeObsidian(({ obsidian }) => obsidian.Platform.isPhone);
    assert.equal(phone, true);
  });

  const openFileMenu = async () => {
    await headerButton('More options').click();
    await browser.waitUntil(async () => (await menuTitles()).includes('Add a list'));
  };

  it('BUG-B1: the file menu lists each item once', async function () {
    await openFileMenu();
    const titles = await menuTitles();
    const times = (title: string) => titles.filter((t) => t === title).length;
    const ours = ['Add a list', 'Archive completed cards', 'Open board settings'];
    assert.deepEqual(ours.map(times), [1, 1, 1], titles.join());
  });

  it('B64: archives completed cards from the file menu', async function () {
    await openFileMenu();
    await pickMenu('Archive completed cards');
    await expectFile(
      path,
      board(list('To do', water, sharpen) + list('Done', '**Complete**') + archive(oil))
    );
  });

  it('B64: opens the board settings from the file menu', async function () {
    await openFileMenu();
    await pickMenu('Open board settings');
    await expect(browser.$('.modal.kanban-plugin__board-settings-modal')).toBeDisplayed();
    await expectUnchanged(path, two());
  });
});
