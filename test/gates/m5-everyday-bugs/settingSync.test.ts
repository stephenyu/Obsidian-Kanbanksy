// Gate for BUG-S9 (docs/work/m5-everyday-bugs): what sync removes from a board file
// stays removed, and nothing else the file holds is lost on the way
import { describe, expect, it } from 'vitest';

import { board, list } from '../../boards';
import { openBoard } from '../../harness';

const lists = list('To do', '- [ ] Water the plants', '- [ ] Sharpen the pencils');

describe('BUG-S9: a setting that sync removes stays removed', () => {
  it('drops a removed setting from the board and from the next save', async () => {
    const b = await openBoard(board(lists, { 'show-checkboxes': true }));
    const synced = board(lists, { 'lane-width': 400 });
    await b.changeOnDisk(synced);
    expect(b.errors()).toEqual([]);
    expect(b.board().data.settings).not.toHaveProperty('show-checkboxes');
    expect(b.board().data.settings['lane-width']).toBe(400);
    expect(b.save()).toBe(synced);
  });

  it('drops a removed object setting, and keeps the cards that came with the change', async () => {
    const colors = [{ tagKey: '#garden', color: 'red', backgroundColor: 'blue' }];
    const b = await openBoard(board(lists, { 'tag-colors': colors, 'show-checkboxes': true }));
    const synced = board(
      list('To do', '- [ ] Water the plants', '- [ ] Added on the phone #garden'),
      { 'show-checkboxes': true }
    );
    await b.changeOnDisk(synced);
    expect(b.errors()).toEqual([]);
    expect(b.board().data.settings).not.toHaveProperty('tag-colors');
    expect(b.cards()).toEqual(['Water the plants', 'Added on the phone #garden']);
    expect(b.save()).toBe(synced);
  });

  it('keeps every card and setting when sync only adds one', async () => {
    const b = await openBoard(board(lists, { 'show-checkboxes': true }));
    const synced = board(lists, { 'show-checkboxes': true, 'lane-width': 400 });
    await b.changeOnDisk(synced);
    expect(b.errors()).toEqual([]);
    expect(b.save()).toBe(synced);
  });
});
