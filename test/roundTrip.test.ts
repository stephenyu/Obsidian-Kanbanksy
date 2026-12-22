import { describe, expect, it } from 'vitest';

import { archive, board, frontmatter, list, settings } from './boards';
import { openBoard } from './harness';

async function saved(md: string, options?: { useTab: boolean }) {
  const b = await openBoard(md, options);
  expect(b.errors()).toEqual([]);
  return b.save();
}

const fullSettings = {
  'lane-width': 300,
  'tag-colors': [{ tagKey: '#garden', color: '#fff', backgroundColor: '#060' }],
  'list-collapse': [false, false, false, false],
};

const fullBoard = board(
  list(
    'Ideas (3)',
    '- [ ] Plant the **north** bed #garden #soil/compost',
    '- [ ] Order seeds @{2030-03-01} @@{09:30}',
    '- [ ] Call the nursery @[[2030-03-02]]',
    '- [ ] Read [[Seed catalogue|the catalogue]] and ![[bed-plan.png]]',
    '- [ ] Compare [prices](Prices.md) with <https://example.com/seeds>',
    '- [ ] Water the seedlings ^water-01',
    '- [ ] Build a cold frame',
    '    ',
    '    Use the old window.',
    '    - [ ] cut the wood',
    '    - [x] find hinges',
    '- [ ] Note the `#not-a-tag` %% private %%',
    '- [ ] '
  ) +
    list('Doing', '- [/] Turn the compost', '- [x] Sharpen the shears', '- [-] Buy a greenhouse') +
    list('Nothing here') +
    list('Done', '**Complete**', '- [x] Clear the shed') +
    archive('- [x] Fix the gate', '- [ ] Paint the fence ^paint-01'),
  fullSettings
);

describe('a board that survives load and save unchanged', () => {
  it('is read as lists, cards, an archive and settings', async () => {
    const b = await openBoard(fullBoard);
    const lanes = b.board().children;
    const ideas = lanes[0].children.map((i) => i.data);

    expect(b.errors()).toEqual([]);
    expect(b.lanes()).toEqual(['Ideas', 'Doing', 'Nothing here', 'Done']);
    expect(lanes.map((l) => l.data.maxItems)).toEqual([3, 0, 0, 0]);
    expect(lanes.map((l) => l.data.shouldMarkItemsComplete)).toEqual([false, false, false, true]);
    expect(lanes[1].children.map((i) => i.data.checkChar)).toEqual(['/', 'x', '-']);
    expect(ideas[0].metadata.tags).toEqual(['#garden', '#soil/compost']);
    expect(ideas[1].metadata).toMatchObject({ dateStr: '2030-03-01', timeStr: '09:30' });
    expect(ideas[2].metadata.dateStr).toBe('2030-03-02');
    expect(ideas[5].blockId).toBe('water-01');
    expect(ideas[6].titleRaw).toBe(
      'Build a cold frame\n\nUse the old window.\n- [ ] cut the wood\n- [x] find hinges'
    );
    expect(ideas[7].metadata.tags).toEqual([]);
    expect(b.archive()).toEqual(['Fix the gate', 'Paint the fence']);
    expect(b.board().data.settings).toMatchObject(fullSettings);
  });

  it('is saved byte for byte', async () => {
    expect(await saved(fullBoard)).toBe(fullBoard);
  });

  it('keeps everything else when a list is added', async () => {
    const b = await openBoard(fullBoard);
    b.addList('Later');

    expect(b.disk()).toBe(fullBoard.replace('\n***\n', '\n' + list('Later') + '***\n'));
  });

  it('keeps tags and dates in the text when they are shown in the card footer', async () => {
    const md = board(list('Todo', '- [ ] Prune #garden @{2030-03-01} @@{09:30} the roses'), {
      'move-tags': true,
      'move-dates': true,
    });

    expect(await saved(md)).toBe(md);
  });

  it('keeps custom date and time triggers', async () => {
    const md = board(list('Todo', '- [ ] Prune !{2030-03-01} !!{09:30}'), {
      'date-trigger': '!',
      'time-trigger': '!!',
    });

    expect(await saved(md)).toBe(md);
  });

  it('keeps tab indented cards when Obsidian indents with tabs', async () => {
    const md = board(list('Todo', '- [ ] Build a cold frame', '\tUse the old window.'));

    expect(await saved(md, { useTab: true })).toBe(md);
  });

  it('keeps flat frontmatter properties and unknown settings', async () => {
    const md =
      frontmatter('owner: Sam') + list('Todo', '- [ ] a') + '\n\n' + settings({ 'made-up': 1 });

    expect(await saved(md)).toBe(md);
  });
});

// Normalisations of markdown that the plugin writes another way. They pin what happens today
describe('a board that is rewritten on save', () => {
  const plain = board(list('Todo', '- [ ] a'));
  const card = (...lines: string[]) => board(list('Todo', ...lines));

  it.each([
    ['a bullet without a checkbox gains one', card('- a'), plain],
    ['a * bullet becomes -', card('* [ ] a'), plain],
    ['a numbered card becomes a bullet', card('1. [ ] a'), plain],
    ['a ### heading becomes a ## list', plain.replace('## Todo', '### Todo'), plain],
    ['an underlined heading becomes ##', plain.replace('## Todo', 'Todo\n----'), plain],
    ['closing #s on a heading go', plain.replace('## Todo', '## Todo ##'), plain],
    [
      'zeros in a list limit go',
      plain.replace('Todo', 'Todo (007)'),
      plain.replace('Todo', 'Todo (7)'),
    ],
    ['spaces at the end of a card go', card('- [ ] a   '), plain],
    ['a final newline goes', plain + '\n', plain],
    ['CRLF becomes LF', plain.replace(/\n/g, '\r\n'), plain],
    ['the basic board type becomes board', plain.replace('plugin: board', 'plugin: basic'), plain],
    ['a missing settings block is added', frontmatter() + list('Todo', '- [ ] a'), plain],
    ['a 2 space indent becomes 6 spaces', card('- [ ] a', '  b'), card('- [ ] a', '      b')],
    ['an unindented second line is indented', card('- [ ] a', 'b'), card('- [ ] a', '    b')],
    [
      'tabs become spaces if Obsidian indents with spaces',
      card('- [ ] a', '\tb'),
      card('- [ ] a', '    b'),
    ],
    [
      'a blank line in a card gains spaces',
      card('- [ ] a', '', '    b'),
      card('- [ ] a', '    ', '    b'),
    ],
    ['a <br> becomes a line break', card('- [ ] a<br>b'), card('- [ ] a', '    b')],
    [
      'a block id on the last line of a card moves to the first',
      card('- [ ] a', '    b ^id1'),
      card('- [ ] a ^id1', '    b'),
    ],
  ])('%s', async (_name, before, after) => {
    expect(await saved(before)).toBe(after);
    expect(await saved(after)).toBe(after);
  });

  it('moves a setting from the frontmatter to the settings block', async () => {
    const md = frontmatter('lane-width: 300') + list('Todo', '- [ ] a') + '\n\n' + settings();

    // The stand-in YAML parser reads 300 as text; Obsidian would read a number
    expect(await saved(md)).toBe(board(list('Todo', '- [ ] a'), { 'lane-width': '300' }));
  });
});

// Each of these asserts that the file is left alone, which is what T9 should do
describe('text the board does not show', () => {
  const todo = list('Todo', '- [ ] a');

  const cases: [string, string][] = [
    ['a paragraph under a list heading', board(list('Todo', 'Ask Sam first.', '', '- [ ] a'))],
    ['a paragraph after the cards', board(list('Todo', '- [ ] a', '', 'Ask Sam first.'))],
    ['text before the first list', board('Ask Sam first.\n\n' + todo)],
    [
      'a second set of cards in a list',
      board(list('Todo', '- [ ] a', '', 'Later:', '', '- [ ] b')),
    ],
    ['a table', board(list('Todo', '- [ ] a', '', '| x |', '| - |', '| 1 |'))],
    ['a code block', board(list('Todo', '- [ ] a', '', '```', 'code', '```'))],
    ['a quote', board(list('Todo', '- [ ] a', '', '> quoted'))],
    ['a comment', board(list('Todo', '- [ ] a', '', '%% remember %%'))],
    ['a note after the archived cards', board(todo + archive('- [x] b', '', 'Old.'))],
    ['a **Complete** marker below the cards', board(list('Done', '- [x] a', '', '**Complete**'))],
    ['a note after the settings', board(todo) + '\n\nAsk Sam first.'],
  ];

  for (const [name, md] of cases) {
    it(`T9: keeps ${name}`, async () => {
      const b = await openBoard(md);
      b.save();

      expect(b.disk()).toBe(md);
    });
  }

  // The same note also stops the settings above it from being read
  it('T9: keeps the settings when a note follows them', async () => {
    const md = board(todo, { 'lane-width': 300 }) + '\n\nAsk Sam first.';
    const b = await openBoard(md);
    b.save();

    expect(b.board().data.settings['lane-width']).toBe(300);
    expect(b.disk()).toBe(md);
  });

  it('T9: names the text it would delete, with its line', async () => {
    const b = await openBoard(board(list('Todo', '- [ ] a', '', 'Ask Sam first.')));

    expect(b.board().data.dropped).toEqual([{ line: 11, text: 'Ask Sam first.' }]);
    expect(b.cards()).toEqual(['a']);
  });

  it('T9: does not write the changes made on a blocked board', async () => {
    const md = board(list('Todo', '- [ ] a', '', 'Ask Sam first.'));
    const b = await openBoard(md);
    b.addList('Later');

    expect(b.lanes()).toEqual(['Todo', 'Later']);
    expect(b.disk()).toBe(md);
  });

  it('T9: saves again once the file is fixed elsewhere', async () => {
    const b = await openBoard(board(list('Todo', '- [ ] a', '', 'Ask Sam first.')));
    await b.changeOnDisk(board(list('Todo', '- [ ] a')));

    expect(b.board().data.dropped).toEqual([]);
    b.addList('Later');
    expect(b.disk()).toContain('## Later');
  });

  it('T9: blocks a board that gains a note elsewhere', async () => {
    const clean = board(list('Todo', '- [ ] a'));
    const noted = board(list('Todo', '- [ ] a', '', 'Ask Sam first.'));
    const b = await openBoard(clean);
    await b.changeOnDisk(noted);
    b.addList('Later');

    expect(b.board().data.dropped).toHaveLength(1);
    expect(b.disk()).toBe(noted);
  });
});

describe('markers written by a device in another language', () => {
  const markers = [
    ['de', 'Fertiggestellt', 'Archiv'],
    ['it', 'Completato', 'Archivio'],
    ['ja', '完了', 'アーカイブ'],
    ['ko', '완료됨', '보관됨'],
    ['pt-BR', 'Concluído', 'Arquivado'],
    ['ru', 'Выполнено', 'Архивировать'],
    ['zh', '完成', '归档'],
  ];

  for (const [language, complete, archived] of markers) {
    it(`T10: reads ${language} markers and writes English ones`, async () => {
      const english = board(list('Done', '**Complete**', '- [x] a') + archive('- [x] b'), {});
      const b = await openBoard(
        english.replace('**Complete**', `**${complete}**`).replace('## Archive', `## ${archived}`)
      );

      expect({
        lists: b.lanes(),
        completes: b.board().children[0].data.shouldMarkItemsComplete,
        archive: b.archive(),
      }).toEqual({ lists: ['Done'], completes: true, archive: ['b'] });
      expect(b.save()).toBe(english);
    });
  }
});

describe('when the file changes elsewhere while the board is open', () => {
  const tagColors = [{ tagKey: '#garden', color: '#fff', backgroundColor: '#060' }];
  const before = board(list('Todo', '- [ ] a'), { 'tag-colors': tagColors });
  const after = (value: Record<string, unknown>) =>
    board(list('Todo', '- [ ] a', '- [ ] From the phone'), { 'tag-colors': tagColors, ...value });

  async function changed(value: Record<string, unknown>) {
    const b = await openBoard(before);
    await b.changeOnDisk(after(value));
    expect(b.errors()).toEqual([]);
    return b;
  }

  it('keeps a new card when the settings are the same', async () => {
    const b = await changed({});
    b.addList('Later');

    expect(b.cards()).toEqual(['a', 'From the phone']);
    expect(b.disk()).toContain('From the phone');
  });

  it.each([
    ['the date format', { 'date-format': 'DD/MM/YYYY' }],
    ['the date trigger', { 'date-trigger': '!' }],
    ['the tag colours', { 'tag-colors': [{ ...tagColors[0], color: '#000' }] }],
  ])('takes the settings when %s changes', async (_name, value) => {
    const b = await changed(value);

    expect(b.board().data.settings).toMatchObject(value);
  });

  for (const [name, value] of [
    ['the date format', { 'date-format': 'DD/MM/YYYY' }],
    ['the date trigger', { 'date-trigger': '!' }],
    ['the tag colours', { 'tag-colors': [{ ...tagColors[0], color: '#000' }] }],
  ] as const) {
    it(`T12: keeps a new card that arrives with a change to ${name}`, async () => {
      const b = await changed(value);

      expect(b.cards()).toEqual(['a', 'From the phone']);
      b.addList('Later');
      expect(b.disk()).toContain('From the phone');
    });
  }
});

// Losses that no roadmap task covers yet
describe('other losses', () => {
  const plain = board(list('Todo', '- [ ] a'));

  const cases: [string, string][] = [
    ['a ^ inside a card', board(list('Todo', '- [ ] Area is r^2'))],
    ['a ^ inside a list title', plain.replace('Todo', 'Powers of 2^10')],
    ['a block id on a list heading', plain.replace('Todo', 'Todo ^list-1')],
    ['a <br> written as code', board(list('Todo', '- [ ] Type `<br>` here'))],
    ['a checked card with no text', board(list('Todo', '- [x] '))],
    ['(0) at the end of a list title', plain.replace('Todo', 'Version (0)')],
    ['an empty archive', board(list('Todo', '- [ ] a') + archive(''))],
    ['an HTML entity at the end of a card', board(list('Todo', '- [ ] Salt &amp;'))],
    ['an HTML entity at the end of a line', board(list('Todo', '- [ ] Salt &amp;', '    b &gt;'))],
    ['an HTML entity at the end of a list title', plain.replace('Todo', 'Salt &amp;')],
    [
      'an HTML entity at the end of an archived card',
      board(list('Todo', '- [ ] a') + archive('- [x] Salt &#38;')),
    ],
  ];

  for (const [name, md] of cases) {
    it(`no task: keeps ${name}`, async () => {
      expect(await saved(md)).toBe(md);
    });
  }

  it('no task: opens a board that embeds a missing note', async () => {
    const b = await openBoard(board(list('Todo', '- [ ] ![plan](Missing.md)')));

    expect(b.errors()).toEqual([]);
  });
});
