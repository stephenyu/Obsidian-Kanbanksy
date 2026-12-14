import update from 'immutability-helper';
import { TFile } from 'obsidian';
import { KanbanView } from 'src/KanbanView';
import { LaneTemplate } from 'src/components/types';
import KanbanPlugin from 'src/main';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const boardMd = (settings: Record<string, unknown> = { 'kanban-plugin': 'board' }) =>
  [
    '---',
    '',
    'kanban-plugin: board',
    '',
    '---',
    '',
    '## Todo',
    '',
    '- [ ] Keep me',
    '',
    '',
    '',
    '%% kanban:settings',
    '```',
    JSON.stringify(settings),
    '```',
    '%%',
  ].join('\n');

const settle = () => new Promise((res) => window.setTimeout(res, 50));

let disk: string;
let plugin: KanbanPlugin;
let view: KanbanView;
let file: TFile;
let fileChanged: (file: TFile) => void;
let setMarkdownView: ReturnType<typeof vi.fn>;
let processFrontMatter: ReturnType<typeof vi.fn>;
let modify: ReturnType<typeof vi.fn>;

function makeFile(path: string) {
  return Object.assign(new TFile(), { path, basename: path.replace(/\.md$/, '') });
}

// What Obsidian does when it reads the file: update view.data, then tell the view
async function readFile(data: string, clear = false) {
  disk = data;
  view.data = data;
  view.setViewData(data, clear);
  await settle();
}

// What happens when the user adds a list
function addList(title: string) {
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
}

async function anotherFileChanges() {
  fileChanged(makeFile('Other.md'));
  await settle();
}

const board = () => plugin.getStateManager(file).state;
const errors = () => board().data.errors;
const cards = () => board().children.flatMap((l) => l.children.map((i) => i.data.titleRaw));

beforeEach(() => {
  const noop = () => {};
  processFrontMatter = vi.fn();
  modify = vi.fn(async (_file: TFile, data: string) => {
    disk = data;
  });
  const app: any = {
    workspace: {
      on: noop,
      getLeavesOfType: (): unknown[] => [],
      requestSaveLayout: noop,
      registerHoverLinkSource: noop,
      unregisterHoverLinkSource: noop,
    },
    vault: {
      on: (name: string, cb: any) => {
        if (name === 'modify') fileChanged = cb;
      },
      getConfig: noop,
      read: async () => disk,
      modify,
    },
    metadataCache: { on: noop, getFirstLinkpathDest: noop, getFileCache: noop },
    fileManager: { processFrontMatter },
    internalPlugins: { plugins: {} },
    plugins: { plugins: {}, enabledPlugins: new Set() },
  };
  (globalThis as any).app = app;

  plugin = new (KanbanPlugin as any)(app, { id: 'kanbanksy', name: 'Kanbanksy' });
  plugin.mount = (win: Window) => {
    if (plugin.windowRegistry.has(win)) return;
    plugin.windowRegistry.set(win, { viewMap: new Map(), viewStateReceivers: [], appRoot: null });
  };
  setMarkdownView = vi.fn();
  plugin.setMarkdownView = setMarkdownView as any;
  plugin.load();
  plugin.registerEvents();

  file = makeFile('Board.md');
  view = new KanbanView({ id: 'leaf', app } as any, plugin);
  view.file = file;
  // Card pre-rendering needs the real Obsidian renderer
  view.prerender = async () => {};
  view.requestSave = () => {
    disk = view.getViewData();
  };
});

describe('when the file reads as empty', () => {
  beforeEach(async () => {
    await readFile(boardMd(), true);
    expect(cards()).toEqual(['Keep me']);
  });

  it('is not overwritten after another file changes', async () => {
    await readFile('');
    await anotherFileChanges();
    addList('New list');

    expect(disk).toBe('');
  });

  it('shows an error on the board and does not save', async () => {
    await readFile('');

    expect(errors()).toHaveLength(1);
    addList('New list');
    expect(disk).toBe('');
  });

  it('keeps one error however often other files change', async () => {
    await readFile('');
    await anotherFileChanges();
    await anotherFileChanges();

    expect(errors()).toHaveLength(1);
  });

  it('stays a board instead of switching to markdown', async () => {
    await readFile('');

    expect(setMarkdownView).not.toHaveBeenCalled();
    expect(plugin.getKanbanViews(window)).toEqual([view]);
  });

  it('does not write frontmatter into the file when the view is changed', async () => {
    await readFile('');
    view.setView('table');

    expect(processFrontMatter).not.toHaveBeenCalled();
  });

  it('recovers on the next non-empty read', async () => {
    await readFile('');
    await anotherFileChanges();
    await readFile(boardMd());

    expect(errors()).toEqual([]);
    expect(cards()).toEqual(['Keep me']);
    addList('New list');
    expect(disk).toContain('Keep me');
    expect(disk).toContain('## New list');
  });

  it('recovers when the app becomes visible again', async () => {
    await readFile('');
    disk = boardMd();
    await view.refresh();
    await settle();

    expect(errors()).toEqual([]);
    expect(cards()).toEqual(['Keep me']);
  });

  it('recovers when the board settings changed in the meantime', async () => {
    await readFile('');
    await readFile(
      boardMd({ 'kanban-plugin': 'board', 'date-trigger': '!' }).replace('Keep me', 'Changed')
    );

    expect(errors()).toEqual([]);
    expect(cards()).toEqual(['Changed']);
  });
});

describe('when the file reads as empty while the board is loading', () => {
  it('shows an error on first open, then recovers', async () => {
    await readFile('', true);

    expect(errors()).toHaveLength(1);
    expect(view.viewSettings['kanban-plugin']).toBeUndefined();

    await readFile(boardMd());
    expect(errors()).toEqual([]);
    expect(cards()).toEqual(['Keep me']);
  });

  it('does not save if the empty read arrives before the first parse ends', async () => {
    view.data = boardMd();
    view.setViewData(view.data, true);
    await readFile('');

    expect(errors()).toHaveLength(1);
    addList('New list');
    expect(disk).toBe('');
  });
});

describe('after refresh loads the board from disk', () => {
  beforeEach(async () => {
    // Obsidian's own debounced save, in place of the immediate one the other tests use
    view.requestSave = () => {
      view.dirty = true;
    };

    // The first read is empty, then the file arrives without a modify event
    disk = '';
    await view.onLoadFile(file);
    await settle();
    disk = boardMd();
    await view.refresh();
    await settle();

    expect(cards()).toEqual(['Keep me']);
  });

  it('keeps an unsaved edit when the file changes elsewhere', async () => {
    addList('New list');
    disk = disk.replace('Keep me', 'Changed elsewhere');
    await view.onModify(file);
    await settle();
    await view.save();

    expect(disk).toContain('Changed elsewhere');
    expect(disk).toContain('## New list');
  });

  it('does not rewrite the file when the tab is closed', async () => {
    await view.onUnloadFile(file);

    expect(modify).not.toHaveBeenCalled();
  });
});

describe('adding a view', () => {
  const expectNothingAdded = () => {
    expect(plugin.windowRegistry.size).toBe(0);
    expect(plugin.stateManagers.size).toBe(0);
  };

  it('does nothing when a read finishes after the plugin is turned off', async () => {
    let finishRead: (data: string) => void;
    view.app.vault.read = () => new Promise<string>((res) => (finishRead = res));

    const refreshing = view.refresh();
    plugin.unload();
    finishRead(boardMd());
    await refreshing;
    await settle();

    expectNothingAdded();
  });

  it('does nothing for a view with no file', () => {
    view.file = null;
    plugin.addView(view, boardMd(), false);

    expectNothingAdded();
  });
});
