// Gate tests for docs/work/m5-everyday-bugs, package P4 (settings UI): BUG-S5, S10, S11.
// BUG-S1, S6, S8, S9 are in core.e2e.ts and BUG-S7 in cards.e2e.ts next to this.
// Each test is the known failure of the same name in specs/desktop/settings.e2e.ts, with the
// assertion that was inside bug() made plain. Fixtures: e2e/vault/settings/
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';

import { useVault } from '../../../../helpers/area';
import { activeLeaf, board, list, openBoard } from '../../../../helpers/board';
import { enablePlugin } from '../../../../helpers/plugins';
import { choiceValues } from '../../../../helpers/settings';
import { keys, openBoardSettings } from '../../../../helpers/ui';
import { writeVaultFile } from '../../../../helpers/vault';

const path = 'Settings.md';

const file = (todo: string[], settings?: Record<string, unknown>) =>
  board(
    list('To do', ...todo) + list('Done', '**Complete**', '- [x] Oil the gate hinge'),
    settings
  );

/** Writes a board, waits until Obsidian has read it, and opens it */
async function open(content: string, target = path) {
  await writeVaultFile(target, content);
  await browser.waitUntil(() =>
    browser.executeObsidian(({ app }, target) => {
      const file = app.vault.getAbstractFileByPath(target);
      return !!file && !!app.metadataCache.getFileCache(file as any);
    }, target)
  );
  await openBoard(target);
}

const texts = (selector: string): Promise<string[]> =>
  browser.execute(
    (s) => Array.from(document.querySelectorAll(s), (el) => (el.textContent ?? '').trim()),
    `${activeLeaf} ${selector}`
  );

/** Templates is a core plugin that is on in a new vault */
const disableTemplates = () =>
  browser.executeObsidian(async ({ app }) => {
    const plugin = (app as any).internalPlugins.plugins.templates;
    if (plugin.enabled) await plugin.disable();
  });

describe('gates m5-everyday-bugs: settings', function () {
  useVault('settings');

  afterEach(async function () {
    // A settings change is applied 1 s late and must not reach the next test
    await browser.pause(300);
  });

  it('BUG-S10: the Templater folder limits the template list', async function () {
    await disableTemplates();
    await enablePlugin('templater-obsidian');
    // The key Templater 2.27.0 saves its folder under
    await browser.executeObsidian(({ app }) => {
      (app as any).plugins.plugins['templater-obsidian'].settings.templates_folder = 'Templater';
    });
    await openBoard(path);
    await openBoardSettings();
    assert.deepEqual(await choiceValues('Note template'), ['Templater/Run.md']);
  });

  it('BUG-S5: a six digit hex colour can be typed into a colour box', async function () {
    const wrapper = '.kanban-plugin__tag-color-input-wrapper';
    const colorRow = `${wrapper} .kanban-plugin__setting-item-wrapper`;
    await openBoard(path);
    await openBoardSettings();
    const button = browser.$(`${wrapper} .kanban-plugin__add-tag-color-button`);
    await button.scrollIntoView({ block: 'center' });
    await button.click();
    await browser.$(colorRow).waitForExist();
    const input = (await browser.$$(`${colorRow} input`))[1];
    await input.click();
    await browser.keys([keys.mod, 'a']);
    await browser.keys('#ff8800'.split(''));
    assert.equal(await input.getValue(), '#ff8800');
  });

  it('BUG-S11: a link in an inline field is shown as a link', async function () {
    const inline = '.kanban-plugin__item-task-inline-metadata-item';
    await enablePlugin('dataview');
    await open(
      file(['- [ ] Paint [owner:: [[Alpha]]] [hues:: "red", "blue"]'], {
        'inline-metadata-position': 'footer',
      })
    );
    await browser.waitUntil(async () => (await texts(inline)).length === 2);
    await browser.pause(500);
    assert.equal((await texts(`${inline} a.internal-link`)).length, 1);
    assert.equal((await texts(inline))[1], 'hues: red, blue');
  });
});
