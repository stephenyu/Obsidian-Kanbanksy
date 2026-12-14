// Opening a board and finding things on it
import { browser } from '@wdio/globals';

export { archive, board, frontmatter, list, settings } from '../../test/boards';

/** Selectors are scoped to the active tab */
export const activeLeaf = '.workspace-leaf.mod-active';
export const sel = {
  root: `${activeLeaf} .kanban-plugin`,
  lane: `${activeLeaf} .kanban-plugin__lane-wrapper`,
  card: '.kanban-plugin__item-wrapper',
  cardText: '.kanban-plugin__item-markdown',
  editor: '.cm-content',
};

/** Runs a command; the plugin's own are `kanbanksy:<id>` */
export async function command(id: string) {
  const ran = await browser.executeObsidian(
    ({ app }, id) => (app as any).commands.executeCommandById(id),
    id
  );
  if (!ran) throw new Error(`command ${id} is not available`);
}

export async function openFile(path: string) {
  await browser.executeObsidian(async ({ app, obsidian }, path) => {
    const file = app.vault.getAbstractFileByPath(path);
    if (!(file instanceof obsidian.TFile)) throw new Error(`${path} is not in the vault`);
    const leaf = app.workspace.getLeaf(false);
    await leaf.openFile(file);
    app.workspace.setActiveLeaf(leaf, { focus: true });
  }, path);
}

/** Card texts as shown, list by list */
export function boardText(): Promise<string[][]> {
  return browser.execute(
    (lane, card, text) =>
      Array.from(document.querySelectorAll(lane), (l) =>
        Array.from(l.querySelectorAll(card), (c) =>
          (c.querySelector<HTMLElement>(text)?.innerText ?? '').trim()
        )
      ),
    sel.lane,
    sel.card,
    sel.cardText
  );
}

export async function expectCards(expected: string[][]) {
  let actual: string[][] = [];
  await browser
    .waitUntil(async () => {
      actual = await boardText();
      return JSON.stringify(actual) === JSON.stringify(expected);
    })
    .catch(() => {});
  expect(actual).toEqual(expected);
}

/** Opens a board and waits until its lists are on screen */
export async function openBoard(path: string) {
  await openFile(path);
  await browser.$(sel.root).waitForExist();
  await browser.waitUntil(
    () =>
      browser.execute(
        (lane, card, text) => {
          const lanes = document.querySelectorAll(lane);
          const cards = document.querySelectorAll(`${lane} ${card}`);
          return (
            lanes.length > 0 &&
            Array.from(cards).every((c) => !!c.querySelector(`${text} .markdown-preview-view`))
          );
        },
        sel.lane,
        sel.card,
        sel.cardText
      ),
    { timeoutMsg: `${path} did not render` }
  );
}

export const lane = async (index: number) => (await browser.$$(sel.lane))[index];

export async function card(laneIndex: number, cardIndex: number) {
  const cards = await (await lane(laneIndex)).$$(sel.card);
  return cards[cardIndex];
}
