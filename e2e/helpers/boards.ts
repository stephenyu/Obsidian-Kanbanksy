// What the 'boards' specs need on top of the shared helpers: files made by a test,
// commands, header buttons, and lanes and cards of one pane instead of the active tab
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';

import { sel } from './board';
import { drag } from './dnd';
import { writeVaultFile } from './vault';

/** Writes a new file and waits until Obsidian knows its frontmatter and links */
export async function seed(path: string, content: string) {
  await writeVaultFile(path, content);
  await browser.waitUntil(
    () =>
      browser.executeObsidian(
        ({ app }, path, hasFrontmatter) => {
          const file = app.vault.getAbstractFileByPath(path);
          if (!file) return false;
          const cache = app.metadataCache.getFileCache(file as any);
          return !!cache && (!hasFrontmatter || !!cache.frontmatter);
        },
        path,
        content.startsWith('---\n\nkanban-plugin')
      ),
    { timeoutMsg: `${path} was not indexed` }
  );
}

export const viewType = () =>
  browser.executeObsidian(({ app }) => app.workspace.activeLeaf?.view.getViewType());

export const activeFile = () =>
  browser.executeObsidian(({ app }) => app.workspace.getActiveFile()?.path);

export async function expectViewType(type: string) {
  await browser.waitUntil(async () => (await viewType()) === type, {
    timeoutMsg: `the active view did not become ${type}`,
  });
}

/** Whether Obsidian would offer the command now */
export const available = (id: string) =>
  browser.executeObsidian(({ app }, id) => {
    const command = (app as any).commands.commands[id];
    if (!command) throw new Error(`there is no command ${id}`);
    if (command.checkCallback) return !!command.checkCallback(true);
    return true;
  }, id);

export const headerButton = (label: string) =>
  browser.$(`.workspace-leaf.mod-active .view-header [aria-label="${label}"]`);

/** The text of every match, in order */
export async function expectText(selector: string, expected: string[]) {
  let actual: string[] = [];
  const read = () =>
    browser.execute(
      (s) => Array.from(document.querySelectorAll(s), (el) => (el.textContent ?? '').trim()),
      selector
    );
  await browser
    .waitUntil(async () => JSON.stringify((actual = await read())) === JSON.stringify(expected))
    .catch(() => {});
  assert.deepEqual(actual, expected, selector);
}

export const count = (selector: string) =>
  browser.execute((s) => document.querySelectorAll(s).length, selector);

export async function expectCount(selector: string, expected: number) {
  await browser.waitUntil(async () => (await count(selector)) === expected).catch(() => {});
  assert.equal(await count(selector), expected, selector);
}

export type Pane = 'left' | 'right';
export const pane = (name: Pane) => `.workspace-leaf[data-test-pane="${name}"]`;

/** Opens two files side by side. The right one is active */
export async function openSplit(left: string, right: string) {
  await browser.executeObsidian(
    async ({ app }, paths) => {
      for (const [i, path] of paths.entries()) {
        const leaf: any = i
          ? app.workspace.getLeaf('split', 'vertical')
          : app.workspace.getLeaf(false);
        await leaf.openFile(app.vault.getAbstractFileByPath(path) as any);
        leaf.containerEl.dataset.testPane = i ? 'right' : 'left';
        app.workspace.setActiveLeaf(leaf, { focus: true });
      }
    },
    [left, right]
  );
  for (const name of ['left', 'right'] as const) {
    const rendered = `${pane(name)} ${sel.cardText} .markdown-preview-view`;
    await browser.waitUntil(async () => (await count(rendered)) > 0, {
      timeoutMsg: `the ${name} pane did not render`,
    });
  }
}

const paneLanes = (name: Pane) => `${pane(name)} .kanban-plugin__lane-wrapper`;

export async function paneLane(name: Pane, index: number) {
  return (await browser.$$(paneLanes(name)))[index];
}

/** Card texts of one pane, list by list */
const paneText = (name: Pane) =>
  browser.execute(
    (lanes, card, text) =>
      Array.from(document.querySelectorAll(lanes), (l) =>
        Array.from(l.querySelectorAll(card), (c) =>
          (c.querySelector<HTMLElement>(text)?.innerText ?? '').trim()
        )
      ),
    paneLanes(name),
    sel.card,
    sel.cardText
  );

export async function expectPaneCards(name: Pane, expected: string[][]) {
  await browser
    .waitUntil(async () => JSON.stringify(await paneText(name)) === JSON.stringify(expected))
    .catch(() => {});
  assert.deepEqual(await paneText(name), expected, `${name} pane`);
}

/** A point inside an element, as fractions of its size */
export async function at(el: any, fx: number, fy: number) {
  const { x, y } = await el.getLocation();
  const { width, height } = await el.getSize();
  return { x: Math.round(x + width * fx), y: Math.round(y + height * fy) };
}

/** Drags a list by its grip to the left or right half of a list header in another pane */
export async function dragPaneList(from: [Pane, number], to: [Pane, number], side: number) {
  const grip = await (await paneLane(...from)).$('.kanban-plugin__lane-grip');
  const header = await (await paneLane(...to)).$('.kanban-plugin__lane-header-wrapper');
  await drag(await at(grip, 0.5, 0.5), await at(header, side, 0.5), 20);
}
