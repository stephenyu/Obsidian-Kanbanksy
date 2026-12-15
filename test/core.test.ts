// Parser and board state (docs/work/m5-everyday-bugs, P2): the narrow edges of the fixes
// for BUG-C4, S1, S8 and S9
import { TFile } from 'obsidian';
import { StateManager } from 'src/StateManager';
import { diff, diffApply } from 'src/helpers/patch';
import { describe, expect, it } from 'vitest';

import { board, list } from './boards';
import { openBoard } from './harness';

describe('BUG-S9: diffApply removes object keys only from the board settings', () => {
  const state = () => ({
    data: { settings: { 'kanban-plugin': 'board', 'show-checkboxes': true }, frontmatter: {} },
    children: [{ data: { metadata: { fileMetadata: { status: 'growing' } } } }],
  });

  it('removes a setting and leaves the old state alone', () => {
    const before = state();
    const after = diffApply(before, [
      { op: 'remove', path: ['data', 'settings', 'show-checkboxes'] },
    ]);
    expect(after.data.settings).toEqual({ 'kanban-plugin': 'board' });
    expect(before.data.settings).toHaveProperty('show-checkboxes', true);
  });

  it('keeps an object key the new board does not have anywhere else', () => {
    const before = state();
    const next = { ...before, children: [{ data: { metadata: {} } }] };
    const ops = diff(before, next);
    expect(ops).toContainEqual({
      op: 'remove',
      path: ['children', 0, 'data', 'metadata', 'fileMetadata'],
    });
    const after = diffApply(before, ops);
    expect(after.children[0].data.metadata.fileMetadata).toEqual({ status: 'growing' });
  });

  // This marks how narrow the removal is, not what should happen: a frontmatter key that
  // sync removes still comes back on the next save
  it('keeps a key under frontmatter', () => {
    const after = diffApply({ data: { settings: {}, frontmatter: { tag: 'x' } } }, [
      { op: 'remove', path: ['data', 'frontmatter', 'tag'] },
    ]);
    expect(after.data.frontmatter).toEqual({ tag: 'x' });
  });
});

// A StateManager on a fake view, for what the harness does not reach
async function manager(md: string, global: Record<string, unknown> = {}) {
  const noop = () => {};
  const app: any = {
    workspace: { editorSuggest: { suggests: [] } },
    vault: { getConfig: noop },
    metadataCache: { getFirstLinkpathDest: noop, getFileCache: noop },
    internalPlugins: { plugins: {}, getPluginById: noop },
    plugins: { plugins: {}, enabledPlugins: new Set() },
  };
  (globalThis as any).app = app;
  const file = Object.assign(new TFile(), { path: 'Board.md', basename: 'Board' });
  const view: any = {
    file,
    data: md,
    prerender: async () => {},
    populateViewState: noop,
    initHeaderButtons: noop,
    validatePreviewCache: noop,
    requestSaveToDisk: noop,
  };
  const sm = new StateManager(app, view, md, noop, () => global as any);
  await new Promise((res) => window.setTimeout(res, 50));
  return sm;
}

const lists = list('To do', '- [ ] Label the jars @{2030-03-01}');

describe('BUG-S1: a board metadata key replaces the global one with the same name', () => {
  const key = (metadataKey: string, label: string) => ({
    metadataKey,
    label,
    shouldHideLabel: false,
    containsMarkdown: false,
  });

  it('keeps the global order, with board-only keys after, each key once', async () => {
    const sm = await manager(
      board(lists, { 'metadata-keys': [key('plot.bed', 'Bed'), key('status', 'Board')] }),
      { 'metadata-keys': [key('status', 'Global'), key('kind', 'Kind')] }
    );
    expect(sm.getSetting('metadata-keys').map((k) => k.label)).toEqual(['Board', 'Kind', 'Bed']);
  });

  it('uses the global keys when the board has none', async () => {
    const sm = await manager(board(lists), { 'metadata-keys': [key('status', 'Global')] });
    expect(sm.getSetting('metadata-keys').map((k) => k.label)).toEqual(['Global']);
  });
});

describe('BUG-S8: a setting that follows another one tells its receivers', () => {
  it('a board date format change reaches the date display format', async () => {
    const sm = await manager(board(lists, { 'date-format': 'YYYY-MM-DD' }));
    const seen: string[] = [];
    sm.settingsNotifiers.set('date-display-format', [
      () => seen.push(sm.getSetting('date-display-format')),
    ]);
    sm.setState(
      (b) => ({
        ...b,
        data: { ...b.data, settings: { ...b.data.settings, 'date-format': 'DD/MM/YYYY' } },
      }),
      false
    );
    expect(seen).toEqual(['DD/MM/YYYY']);
  });

  it('a change to another setting does not call them', async () => {
    const sm = await manager(board(lists, { 'date-format': 'YYYY-MM-DD' }));
    let calls = 0;
    sm.settingsNotifiers.set('date-display-format', [() => calls++]);
    sm.settingsNotifiers.set('metadata-keys', [() => calls++]);
    sm.setState(
      (b) => ({ ...b, data: { ...b.data, settings: { ...b.data.settings, 'lane-width': 400 } } }),
      false
    );
    expect(calls).toBe(0);
  });
});

describe('BUG-C4: only a date trigger right before a Markdown link makes it a date', () => {
  const linkDates = { 'link-date-to-daily-note': true };

  for (const [name, card] of [
    ['a link whose text is not a date', '- [ ] Compare @[prices](Prices.md)'],
    ['a mention with a number', '- [ ] Plan @[Sprint 12](Sprints/Sprint%2012.md)'],
    ['a trigger inside a word', '- [ ] Mail me@[2031-07-15](Daily/2031-07-15.md)'],
    ['a link with no trigger', '- [ ] See [2031-07-15](Daily/2031-07-15.md)'],
  ]) {
    it(`does not read ${name} as a date, and saves it unchanged`, async () => {
      const md = board(list('To do', card), { ...linkDates, 'move-dates': true });
      const b = await openBoard(md);
      const item = b.board().children[0].children[0];
      expect(item.data.metadata.date).toBeUndefined();
      expect(b.save()).toBe(md);
    });
  }

  it('moves a Markdown link date, trigger and all, out of the card body', async () => {
    const md = board(list('To do', '- [ ] Water @[2031-07-15](Daily/2031-07-15.md) now'), {
      ...linkDates,
      'move-dates': true,
    });
    const b = await openBoard(md);
    const item = b.board().children[0].children[0];
    expect(item.data.metadata.dateStr).toBe('2031-07-15');
    expect(item.data.title).not.toContain('@');
    expect(item.data.title).not.toContain('2031');
    expect(b.save()).toBe(md);
  });
});
