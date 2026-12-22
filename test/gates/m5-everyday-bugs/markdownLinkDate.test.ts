// Gate for BUG-C4 (docs/work/m5-everyday-bugs): a date written as a Markdown link to a
// daily note (`@[date](path)`, what the plugin writes when the vault uses Markdown links)
// is read as the card's date, like `@{date}` and `@[[date]]`, and the file round-trips
import { describe, expect, it } from 'vitest';

import { board, list } from '../../boards';
import { openBoard } from '../../harness';

const linkDates = { 'link-date-to-daily-note': true };

describe('BUG-C4: a date written as a Markdown link is the card date', () => {
  for (const [name, date] of [
    ['wiki link', '@[[2031-07-15]]'],
    ['Markdown link', '@[2031-07-15](Daily/2031-07-15.md)'],
  ]) {
    it(`reads a ${name} date and saves the file unchanged`, async () => {
      const md = board(list('To do', `- [ ] Water the plants ${date}`), linkDates);
      const b = await openBoard(md);
      expect(b.errors()).toEqual([]);
      const item = b.board().children[0].children[0];
      expect(item.data.metadata.date?.format('YYYY-MM-DD')).toBe('2031-07-15');
      expect(item.data.titleRaw).toBe(`Water the plants ${date}`);
      expect(b.save()).toBe(md);
    });
  }

  it('keeps the Markdown link date in the file when dates move to the footer', async () => {
    const md = board(list('To do', '- [ ] Water the plants @[2031-07-15](Daily/2031-07-15.md)'), {
      ...linkDates,
      'move-dates': true,
    });
    const b = await openBoard(md);
    expect(b.errors()).toEqual([]);
    expect(b.board().children[0].children[0].data.metadata.date?.format('YYYY-MM-DD')).toBe(
      '2031-07-15'
    );
    expect(b.save()).toBe(md);
  });

  it('does not read an ordinary Markdown link as a date', async () => {
    const md = board(list('To do', '- [ ] Compare [prices](Prices.md)'), linkDates);
    const b = await openBoard(md);
    expect(b.board().children[0].children[0].data.metadata.date).toBeUndefined();
    expect(b.save()).toBe(md);
  });
});
