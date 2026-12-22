import { describe, expect, it } from 'vitest';

import { getDateRegEx } from '../src/components/Item/helpers';

const remove = (t: string, d: string) => t.replace(getDateRegEx('@', d)!, () => '').trim();
const edit = (t: string, d: string, w: string) =>
  t.replace(getDateRegEx('@', d)!, (_, pre: string) => pre + '@' + w);

describe('getDateRegEx', () => {
  it('ignores a markdown-link mention before the date', () => {
    const t = 'Plan @[Sprint 12](Sprints/S12.md) due @{2031-07-15}';
    expect(remove(t, '2031-07-15')).toBe('Plan @[Sprint 12](Sprints/S12.md) due');
    expect(edit(t, '2031-07-15', '{2032-01-01}')).toBe(
      'Plan @[Sprint 12](Sprints/S12.md) due @{2032-01-01}'
    );
  });
  it('ignores a wiki mention before the date', () => {
    const t = 'Call @[[Anna]] @{2030-03-01}';
    expect(remove(t, '2030-03-01')).toBe('Call @[[Anna]]');
    expect(edit(t, '2030-03-01', '{2030-04-01}')).toBe('Call @[[Anna]] @{2030-04-01}');
  });
  it('handles the three date forms', () => {
    expect(remove('a @{2030-03-01} b', '2030-03-01')).toBe('a b');
    expect(remove('a @[[2030-03-01]]', '2030-03-01')).toBe('a');
    expect(remove('a @[2030-03-01](Daily/2030-03-01.md)', '2030-03-01')).toBe('a');
  });
  it('works with no mention and does not expand $&', () => {
    expect(edit('Task @{2030-03-01}', '2030-03-01', '[[$&]]')).toBe('Task @[[$&]]');
  });
  it('does not match without a date string', () => {
    expect(getDateRegEx('@')).toBeNull();
  });
});
