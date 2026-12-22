// Loads a board file into a real KanbanView, StateManager and parser, and saves it again
import update from 'immutability-helper';
import { TFile } from 'obsidian';
import { KanbanView } from 'src/KanbanView';
import { LaneTemplate } from 'src/components/types';
import KanbanPlugin from 'src/main';
import { vi } from 'vitest';

const settle = () => new Promise((res) => window.setTimeout(res, 50));

export async function openBoard(md: string, { useTab = false } = {}) {
  let disk = md;
  const noop = () => {};
  let onModify: (file: TFile) => void;
  const app: any = {
    workspace: {
      on: noop,
      getLeavesOfType: (): unknown[] => [],
      requestSaveLayout: noop,
      registerHoverLinkSource: noop,
      unregisterHoverLinkSource: noop,
    },
    vault: {
      on: (name: string, fn: typeof onModify) => {
        if (name === 'modify') onModify = fn;
      },
      getConfig: (key: string) => (key === 'useTab' ? useTab : undefined),
      read: async () => disk,
      modify: async (_file: TFile, data: string) => {
        disk = data;
      },
    },
    metadataCache: { on: noop, getFirstLinkpathDest: noop, getFileCache: noop, resolvedLinks: {} },
    fileManager: { processFrontMatter: noop },
    internalPlugins: { plugins: {} },
    plugins: { plugins: {}, enabledPlugins: new Set() },
  };
  (globalThis as any).app = app;

  const plugin: KanbanPlugin = new (KanbanPlugin as any)(app, {
    id: 'kanbanksy',
    name: 'Kanbanksy',
  });
  plugin.mount = (win: Window) => {
    if (plugin.windowRegistry.has(win)) return;
    plugin.windowRegistry.set(win, { viewMap: new Map(), viewStateReceivers: [], appRoot: null });
  };
  plugin.setMarkdownView = vi.fn() as any;
  plugin.load();
  plugin.registerEvents();

  const file = Object.assign(new TFile(), { path: 'Board.md', basename: 'Board' });
  const view = new KanbanView({ id: 'leaf', app } as any, plugin);
  view.file = file;
  // Card pre-rendering needs the real Obsidian renderer
  view.prerender = async () => {};
  view.requestSave = () => {
    disk = view.getViewData();
  };
  // Every save the board asks for, whether or not it differs from the file
  const requestSaveToDisk = vi.spyOn(view, 'requestSaveToDisk');

  // What Obsidian does when it reads the file: update view.data, then tell the view
  const read = async (data: string, clear = false) => {
    disk = data;
    view.data = data;
    view.setViewData(data, clear);
    await settle();
  };

  await read(md, true);

  const state = () => plugin.getStateManager(file).state;

  return {
    board: state,
    lanes: () => state().children.map((l) => l.data.title),
    cards: () => state().children.flatMap((l) => l.children.map((i) => i.data.titleRaw)),
    archive: () => state().data.archive.map((i) => i.data.titleRaw),
    errors: () => state().data.errors,
    disk: () => disk,
    // The file changes elsewhere while the board is open
    changeOnDisk: (data: string) => read(data),
    // Notes the board links to, as Obsidian keeps them. Undefined before it has read the board
    setLinks(...paths: string[]) {
      app.metadataCache.resolvedLinks[file.path] = Object.fromEntries(paths.map((p) => [p, 1]));
    },
    // Another note changes. Returns whether the board was parsed again
    changeNote(path: string) {
      const parse = vi.spyOn(plugin.getStateManager(file).parser, 'mdToBoard');
      onModify(path === file.path ? file : Object.assign(new TFile(), { path }));
      const parsed = parse.mock.calls.length > 0;
      parse.mockRestore();
      return parsed;
    },
    fail: () => plugin.getStateManager(file).setError(new Error('Invented')),
    // Something on the board is used without changing it. Returns what the board asked to
    // save, or undefined if it didn't ask
    save(): string | undefined {
      requestSaveToDisk.mockClear();
      plugin.getStateManager(file).setState((board) => ({ ...board }));
      return requestSaveToDisk.mock.lastCall?.[0];
    },
    addList(title: string) {
      plugin.getStateManager(file).setState((board) =>
        update(board, {
          children: {
            $push: [
              {
                ...LaneTemplate,
                id: title,
                children: [],
                data: { title, shouldMarkItemsComplete: false },
              },
            ],
          },
        })
      );
    },
  };
}
