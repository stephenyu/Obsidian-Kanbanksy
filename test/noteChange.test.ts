import { expect, it } from 'vitest';

import { board, list } from './boards';
import { openBoard } from './harness';

const lists = list('To do', '- [ ] Visit [[Alpha]]');

it('parses the board again only when a note it links to changes', async () => {
  const b = await openBoard(board(lists));
  b.setLinks('Alpha.md');

  expect(b.changeNote('Other.md')).toBe(false);
  expect(b.changeNote('Alpha.md')).toBe(true);
  expect(b.changeNote('Board.md')).toBe(false);
});

it('parses the board again when its links are not known yet', async () => {
  const b = await openBoard(board(lists));

  expect(b.changeNote('Other.md')).toBe(true);
});

it('parses the board again for a Dataview field that other notes can change', async () => {
  const key = { metadataKey: 'file.inlinks', label: '', shouldHideLabel: false };
  const b = await openBoard(board(lists, { 'metadata-keys': [key] }));
  b.setLinks('Alpha.md');

  expect(b.changeNote('Other.md')).toBe(true);
});

it('lets any change clear an error', async () => {
  const b = await openBoard(board(lists));
  b.setLinks('Alpha.md');
  b.fail();
  expect(b.errors()).toHaveLength(1);

  expect(b.changeNote('Other.md')).toBe(true);
  expect(b.errors()).toEqual([]);
});
