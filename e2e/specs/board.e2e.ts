import { browser, expect } from '@wdio/globals';
import { readFile, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const boardPath = 'Board.md';
// The fixture ends in a newline that the plugin does not write, so any save shows up
const fixture = fileURLToPath(new URL(`../vault/${boardPath}`, import.meta.url));
const leaf = '.workspace-leaf-content[data-type="kanbanksy"]';
const cardsPerList = [3, 2, 1];

// Obsidian saves about 2 s after a change, so give a pending save time to land
const saveDelay = 3000;
// Time for the pane to repaint after a reopen, so the old DOM can't pass the check
const repaintDelay = 1500;

const emulateMobile = () =>
  !!(browser.requestedCapabilities as any)['wdio:obsidianOptions'].emulateMobile;

const screenshot = (name: string) => {
  const platform = emulateMobile() ? 'mobile' : 'desktop';
  const url = new URL(`../screenshots/${platform}-${name}.png`, import.meta.url);
  return browser.saveScreenshot(fileURLToPath(url));
};

async function closeBoard() {
  await browser.executeObsidian(({ app }) => app.workspace.detachLeavesOfType('kanbanksy'));
}

async function openBoard() {
  await browser.executeObsidian(async ({ app, obsidian }, path) => {
    const file = app.vault.getAbstractFileByPath(path);
    if (!(file instanceof obsidian.TFile)) throw new Error(`${path} is not in the vault`);
    await app.workspace.getLeaf(false).openFile(file);
  }, boardPath);
}

function countCards() {
  return browser.execute((leaf) => {
    const lists = document.querySelectorAll(`${leaf} .kanban-plugin__lane-wrapper`);
    return Array.from(lists, (l) => l.querySelectorAll('.kanban-plugin__item-wrapper').length);
  }, leaf);
}

async function expectBoard() {
  let counts: number[] = [];
  await browser
    .waitUntil(
      async () => {
        counts = await countCards();
        return counts.join() === cardsPerList.join();
      },
      { timeout: 10000 }
    )
    .catch(() => {});
  expect(counts).toEqual(cardsPerList);
}

async function expectFileUnchanged() {
  await browser.pause(saveDelay);
  // Read from disk, not from Obsidian's cache
  const onDisk = await browser.executeObsidian(
    ({ app }, path) => app.vault.adapter.read(path),
    boardPath
  );
  expect(Buffer.from(onDisk).equals(await readFile(fixture))).toBe(true);
}

describe('A board in Obsidian', function () {
  before(async function () {
    const vault = await browser.executeObsidian(({ app }) => (app.vault.adapter as any).basePath);
    // Refuse to run against anything but the sandboxed copy of the test vault
    expect((await realpath(vault)).startsWith(await realpath(tmpdir()))).toBe(true);
  });

  beforeEach(async function () {
    await closeBoard();
    await openBoard();
  });

  afterEach(async function () {
    if (this.currentTest?.state === 'failed') {
      await screenshot(`failed-${this.currentTest.title.replace(/\W+/g, '-')}`);
    }
  });

  it('runs on the intended platform and Obsidian version', async function () {
    const app = await browser.executeObsidian(({ obsidian }) => ({
      mobile: obsidian.Platform.isMobile,
      version: obsidian.apiVersion,
    }));
    expect(app).toEqual({ mobile: emulateMobile(), version: '1.15.1' });
  });

  it('opens in the kanbanksy view with every list and card', async function () {
    await expectBoard();
    const type = await browser.executeObsidian(({ app }) =>
      app.workspace.activeLeaf?.view.getViewType()
    );
    expect(type).toBe('kanbanksy');
    await screenshot('board');
  });

  it('has the board styles applied', async function () {
    await expectBoard();
    const style = await browser.execute((leaf) => {
      const content = getComputedStyle(document.querySelector(`${leaf} > .view-content`)!);
      const header = getComputedStyle(document.querySelector(`${leaf} > .view-header`)!);
      return {
        padding: [
          content.paddingTop,
          content.paddingRight,
          content.paddingBottom,
          content.paddingLeft,
        ],
        header: header.display,
      };
    }, leaf);
    expect(style).toEqual({ padding: ['0px', '0px', '0px', '0px'], header: 'flex' });
  });

  it('leaves the file unchanged when opened and closed', async function () {
    await expectBoard();
    await expectFileUnchanged();
    await closeBoard();
    await expectFileUnchanged();
  });

  it('survives its tab state being applied again', async function () {
    await expectBoard();
    await browser.executeObsidian(async ({ app }) => {
      const { leaf } = app.workspace.getLeavesOfType('kanbanksy')[0].view;
      await leaf.setViewState(leaf.getViewState());
    });
    await browser.pause(repaintDelay);
    await screenshot('reapplied');
    await expectBoard();
    await expectFileUnchanged();
  });

  it('survives the open file being opened again', async function () {
    await expectBoard();
    await openBoard();
    await browser.pause(repaintDelay);
    await screenshot('reopened');
    await expectBoard();
    await expectFileUnchanged();
  });
});
