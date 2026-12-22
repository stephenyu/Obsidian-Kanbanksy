// The rows of e2e/FEATURES.md that only exist on mobile (B64, C69). wdio.conf.mts runs this on
// the emulated phone only. Fixtures: e2e/vault/boards/
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';

import { screenshot, useVault } from '../../helpers/area';
import {
  activeLeaf,
  board,
  card,
  expectCards,
  frontmatter,
  lane,
  list,
  openBoard,
} from '../../helpers/board';
import { expectViewType, headerButton, seed } from '../../helpers/boards';
import { keys, menuTitles, pickMenu, selectAll, type } from '../../helpers/ui';
import { expectFile, expectUnchanged, readVaultFile } from '../../helpers/vault';

const path = 'Boards.md';
const water = '- [ ] Water the plants';
const sharpen = '- [ ] Sharpen the pencils';
const oil = '- [x] Oil the gate hinge';
const two = (todo = [water, sharpen]) =>
  board(list('To do', ...todo) + list('Done', '**Complete**', oil));

const submit = `${activeLeaf} .kanban-plugin__item-submit-button`;
const form = `${activeLeaf} .kanban-plugin__lane-form-wrapper`;

describe('mobile', function () {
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

  it('B64: adds a list from the file menu', async function () {
    await openFileMenu();
    await pickMenu('Add a list');
    await expect(browser.$(form)).toBeDisplayed();
    await type('Later');
    // Enter adds a line on mobile, so the button saves
    await browser.$(`${form} .kanban-plugin__lane-action-add`).click();
    await expectFile(
      path,
      board(list('To do', water, sharpen) + list('Done', '**Complete**', oil) + list('Later'), {
        'list-collapse': [false],
      })
    );
  });

  it('B64: switches view from the file menu', async function () {
    for (const view of ['table', 'list', 'board']) {
      await openFileMenu();
      await pickMenu(`View as ${view}`);
      let actual = '';
      await browser.waitUntil(async () =>
        (actual = await readVaultFile(path)).includes(`kanban-plugin: ${view}\n`)
      );
      await browser.pause(2500);
      assert.equal(
        await readVaultFile(path),
        `---\nkanban-plugin: ${view}\n---\n\n` + two().slice(frontmatter().length)
      );
    }
  });

  async function expectEditing() {
    await expect(browser.$(submit)).toBeDisplayed();
    await expect(browser.$('.mobile-toolbar')).toBeDisplayed();
  }

  it('C69: adds a card with Submit; Enter adds a line', async function () {
    await (await lane(0)).$('.kanban-plugin__new-item-button').click();
    await type('Fix the latch');
    await expectEditing();
    await browser.keys([keys.enter]);
    await type('on the side gate');
    await expectUnchanged(path, two());
    await browser.$(submit).click();
    await expectFile(path, two([water, sharpen, '- [ ] Fix the latch\n\ton the side gate']));
  });

  it('C69: edits a card with Submit', async function () {
    await (await card(0, 0)).$('.kanban-plugin__item-title').doubleClick();
    await selectAll();
    await type('Water the ferns');
    await expectEditing();
    await browser.keys([keys.enter]);
    await type('twice');
    await screenshot('boards-mobile-editor');
    await browser.$(submit).click();
    await expectCards([['Water the ferns\ntwice', 'Sharpen the pencils'], ['Oil the gate hinge']]);
    await expectFile(path, two(['- [ ] Water the ferns\n\ttwice', sharpen]));
    await expect(browser.$(submit)).not.toExist();
  });

  it('T9: shows a board that has text it does not show, and does not save it', async function () {
    const noted = two().replace('## To do', 'Ask Sam first.\n\n## To do');
    await seed('Noted.md', noted);
    await openBoard('Noted.md');
    const blocked = `${activeLeaf} .kanban-plugin__blocked`;
    await expect(browser.$(blocked)).toBeDisplayed();
    await expectCards([['Water the plants', 'Sharpen the pencils'], ['Oil the gate hinge']]);
    await screenshot('boards-mobile-blocked');
    await expectUnchanged('Noted.md', noted);
    await browser.$(`${blocked} button`).click();
    await expectViewType('markdown');
  });
});
