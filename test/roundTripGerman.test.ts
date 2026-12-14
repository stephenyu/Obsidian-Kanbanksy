import { describe, expect, it, vi } from 'vitest';

import { archive, board, list } from './boards';
import { openBoard } from './harness';

// The language is read once, when the plugin is imported
vi.hoisted(() => {
  window.localStorage.getItem = () => 'de';
});

const withMarkers = (complete: string, archived: string) =>
  board(
    list('Done', `**${complete}**`, '- [x] a') +
      archive('- [x] b').replace('## Archive', `## ${archived}`)
  );

const english = withMarkers('Complete', 'Archive');
const german = withMarkers('Fertiggestellt', 'Archiv');

async function read(md: string) {
  const b = await openBoard(md);
  expect(b.errors()).toEqual([]);

  return {
    lists: b.lanes(),
    completes: b.board().children[0].data.shouldMarkItemsComplete,
    archive: b.archive(),
  };
}

const expected = { lists: ['Done'], completes: true, archive: ['b'] };

describe('on a German device', () => {
  it('reads German markers', async () => {
    expect(await read(german)).toEqual(expected);
  });

  it.fails('T10: reads English markers', async () => {
    expect(await read(english)).toEqual(expected);
  });

  it.fails('T10: writes English markers', async () => {
    const b = await openBoard(german);

    expect(b.save()).toBe(english);
  });
});
