// Boards written by a test, synthetic HTML5 drops, and finding things for the card tests
import { browser } from '@wdio/globals';

import { activeLeaf, board, list, openBoard, sel } from './board';
import { writeVaultFile } from './vault';

/** `[title, ...lines]` per list, written as the plugin saves a board */
export const lanes = (...all: string[][]) =>
  all.map(([title, ...lines]) => list(title, ...lines)).join('');

export async function writeBoard(path: string, content: string) {
  await writeVaultFile(path, content);
  await browser.waitUntil(
    () =>
      browser.executeObsidian(({ app, obsidian }, path) => {
        const file = app.vault.getAbstractFileByPath(path);
        return (
          file instanceof obsidian.TFile && !!app.metadataCache.getFileCache(file)?.frontmatter
        );
      }, path),
    { timeoutMsg: `${path} was not indexed` }
  );
}

/** Writes a board with these lists and settings, opens it and returns its text */
export async function make(
  path: string,
  body: string,
  settings?: Record<string, unknown>
): Promise<string> {
  const content = board(body, settings);
  await writeBoard(path, content);
  await openBoard(path);
  return content;
}

/** An element in the given card of the board in the active tab */
export async function inCard(laneIndex: number, cardIndex: number, selector: string) {
  const lane = (await browser.$$(sel.lane))[laneIndex];
  const card = (await lane.$$(sel.card))[cardIndex];
  return card.$(selector);
}

export const count = (selector: string): Promise<number> =>
  browser.execute((s) => document.querySelectorAll(s).length, `${activeLeaf} ${selector}`);

/** Like count(), for the whole page */
export const countAll = (selector: string): Promise<number> =>
  browser.execute((s) => document.querySelectorAll(s).length, selector);

/** Tabs outside the sidebars, with the path each one shows */
export const rootTabs = (): Promise<string[]> =>
  browser.executeObsidian(({ app }) => {
    const paths: string[] = [];
    app.workspace.iterateRootLeaves((leaf: any) => {
      paths.push(leaf.view.file?.path ?? '');
    });
    return paths.sort();
  });

export const activePath = (): Promise<string> =>
  browser.executeObsidian(({ app }) => app.workspace.getActiveFile()?.path ?? '');

export interface Drop {
  /** DataTransfer strings by type */
  data?: Record<string, string>;
  /** Files put on the DataTransfer */
  files?: { name: string; type: string; content: string }[];
  /** What Obsidian's own drag manager holds, as when dragging from the file explorer */
  draggable?: { type: string; path?: string; paths?: string[]; linktext?: string };
}

/**
 * An HTML5 drag from outside the board, dropped on the element matching `target`.
 * The first dragover starts the drag, later ones find what is under the pointer.
 */
export async function htmlDrop(target: string, drop: Drop) {
  await browser.executeObsidian(
    async ({ app }, target, drop) => {
      const el = document.querySelector(target);
      if (!el) throw new Error(`${target} is not on screen`);
      const box = el.getBoundingClientRect();
      const at = { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
      const dataTransfer = new DataTransfer();
      for (const [type, value] of Object.entries(drop.data ?? {}))
        dataTransfer.setData(type, value);
      for (const file of drop.files ?? []) {
        dataTransfer.items.add(new File([file.content], file.name, { type: file.type }));
      }

      const manager = (app as any).dragManager;
      const d = drop.draggable;
      const byPath = (path: string) => app.vault.getAbstractFileByPath(path);
      manager.draggable = d
        ? {
            type: d.type,
            linktext: d.linktext,
            file: d.path ? byPath(d.path) : undefined,
            files: d.paths?.map(byPath),
          }
        : null;

      const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
      const send = (type: string) =>
        el.dispatchEvent(
          new DragEvent(type, {
            ...at,
            dataTransfer,
            bubbles: true,
            cancelable: true,
            view: window,
          })
        );
      try {
        for (let i = 0; i < 3; i++) {
          send('dragover');
          await wait(50);
        }
        send('drop');
        await wait(500);
      } finally {
        manager.draggable = null;
      }
    },
    target,
    drop
  );
}
