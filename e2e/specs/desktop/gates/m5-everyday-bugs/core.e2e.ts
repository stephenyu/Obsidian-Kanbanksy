// Gate tests for docs/work/m5-everyday-bugs, package P2 (parser and board state, opus):
// BUG-C4, C6 (from specs/desktop/cards.e2e.ts) and BUG-S1, S6, S8, S9 (from
// specs/desktop/settings.e2e.ts). Each test is the known failure of the same name, with the
// assertion that was inside bug() made plain. The vitest gates of this package are in
// test/gates/m5-everyday-bugs/.
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';

import { useVault } from '../../../../helpers/area';
import { activeLeaf, archive, board, list, openBoard, sel } from '../../../../helpers/board';
import { lanes, make } from '../../../../helpers/cards';
import { dragCard } from '../../../../helpers/dnd';
import { enableCorePlugin, enablePlugin } from '../../../../helpers/plugins';
import { seedGlobal, setBoardSetting } from '../../../../helpers/settings';
import { addCard, menuTitles, openCardMenu, pickDate, pickMenu } from '../../../../helpers/ui';
import { expectFile, waitForChange, writeVaultFile } from '../../../../helpers/vault';

describe('gates m5-everyday-bugs: core, cards', function () {
  useVault('cards');

  const path = 'Cards.md';
  const water = '- [ ] Water the plants';
  const complete = '**Complete**';
  const two = (...first: string[]) =>
    lanes(['To do', ...first], ['Doing', '- [ ] Paint the fence']);

  const today = (): Promise<string> =>
    browser.execute(() => (window as any).moment().format('YYYY-MM-DD'));

  const setConfig = (key: string, value: unknown) =>
    browser.executeObsidian(
      ({ app }, key, value) => (app.vault as any).setConfig(key, value),
      key,
      value
    );

  afterEach(async function () {
    await setConfig('useMarkdownLinks', false);
  });

  describe('with the Tasks plugin', function () {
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

    it('BUG-C6: C32 uses a custom done status on the way into a Complete list', async function () {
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
          (app as any).plugins.plugins['obsidian-tasks-plugin'].apiV1.executeToggleTaskDoneCommand(
            '- [>] x',
            'Cards.md'
          )
        ),
        `- [D] x ✅ ${day}`
      );
      const before = await make(path, lanes(['To do', water], ['Done', complete]));
      await dragCard([0, 0], [1, 0]);
      const after = await waitForChange(path, before);
      assert.equal(
        after,
        board(lanes(['To do'], ['Done', complete, `- [D] Water the plants ✅ ${day}`]))
      );
    });
  });

  it('BUG-C4: C46 a date written as a Markdown link can be edited from the menu', async function () {
    await enableCorePlugin('daily-notes', { folder: 'Daily' });
    await setConfig('useMarkdownLinks', true);
    const linkDates = { 'link-date-to-daily-note': true };
    const markdownLink = (date: string) => `@[${date}](Daily/${date}.md)`;
    await make(path, two(`${water} ${markdownLink('2031-07-15')}`), linkDates);
    await expect(browser.$(`${sel.lane} a.internal-link`)).toHaveText('2031-07-15');
    await openCardMenu(0, 0);
    const titles = await menuTitles();
    assert.ok(titles.includes('Duplicate card'), String(titles));
    assert.ok(titles.includes('Edit date'), String(titles));
    // And the edit is written back as a Markdown link
    await pickMenu('Edit date');
    await pickDate('2031-08-20');
    await expectFile(path, board(two(`${water} ${markdownLink('2031-08-20')}`), linkDates));
  });
});

describe('gates m5-everyday-bugs: core, settings', function () {
  useVault('settings');

  const path = 'Settings.md';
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

  const cardBox = '.kanban-plugin__item input.task-list-item-checkbox';
  // Dates in the card body carry the same class, so this one names the footer
  const footerDate = '.kanban-plugin__item-metadata .kanban-plugin__item-metadata-date';
  const bodyDate = '.kanban-plugin__preview-date';
  const dated = ['- [ ] Label the jars @{2030-03-01}'];

  afterEach(async function () {
    // A settings change is applied 1 s late and must not reach the next test
    await browser.pause(300);
  });

  it('BUG-S1: a board label overrides a global one for the same key', async function () {
    const key = { metadataKey: 'status', shouldHideLabel: false, containsMarkdown: false };
    await seedGlobal({ 'metadata-keys': [{ ...key, label: 'Global label' }] });
    await open(
      file({
        todo: ['- [ ] Visit [[Alpha]]'],
        settings: { 'metadata-keys': [{ ...key, label: 'Board label' }] },
      })
    );
    await browser.$(`${activeLeaf} .kanban-plugin__meta-value`).waitForExist();
    await expectTexts('.kanban-plugin__meta-value', ['growing']);
    await expectTexts('.kanban-plugin__meta-key', ['Board label']);
  });

  it('BUG-S9: a setting that sync removes stays removed', async function () {
    await open(file({ settings: { 'show-checkboxes': true } }));
    await expectCount(cardBox, 3);
    // The new width shows that the synced file has been read
    const synced = file({ settings: { 'lane-width': 400 } });
    await writeVaultFile(path, synced);
    await expectStyle('.kanban-plugin__lane-wrapper', 'width', '400px');
    await expectCount(cardBox, 0);
    await addCard(0, 'Later');
    const after = await waitForChange(path, synced);
    assert.equal(after, file({ todo: [...todo, '- [ ] Later'], settings: { 'lane-width': 400 } }));
  });

  it('BUG-S8: a board "Date format" change shows in its dates', async function () {
    const cards = ['- [ ] Label the jars @{01/03/2030}'];
    await open(file({ todo: cards, settings: { 'move-dates': true } }));
    await setBoardSetting('Date format', 'DD/MM/YYYY');
    await expectFile(
      path,
      file({ todo: cards, settings: { 'move-dates': true, 'date-format': 'DD/MM/YYYY' } })
    );
    await expectTexts(footerDate, ['01/03/2030']);
  });

  it('BUG-S6: a board display format applies to a date in the card body', async function () {
    await open(file({ todo: dated }));
    await setBoardSetting('Date display format', 'D MMM YYYY');
    await expectFile(
      path,
      file({ todo: dated, settings: { 'date-display-format': 'D MMM YYYY' } })
    );
    await expectTexts(bodyDate, ['1 Mar 2030']);
  });
});
