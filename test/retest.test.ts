import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { parseRetest, specs } from '../.github/scripts/parse-retest.mjs';

describe('/retest command', () => {
  it('reads a spec and a grep', () => {
    expect(parseRetest('/retest boards B40')).toEqual({
      mode: 'spec',
      name: 'boards',
      spec: './e2e/specs/desktop/boards.e2e.ts',
      grep: 'B40',
    });
    expect(parseRetest('/retest settings S35|S30\r\n')).toMatchObject({ grep: 'S35|S30' });
    expect(parseRetest('/retest cards')).toMatchObject({ mode: 'spec', name: 'cards', grep: '' });
  });

  it('re-runs the failed jobs when it stands alone', () => {
    expect(parseRetest('/retest')).toMatchObject({ mode: 'failed' });
  });

  it.each([
    '/retestboards',
    '/retest unknown',
    '/retest constructor',
    '/retest ../boards',
    '/retest boards $(id)',
    '/retest boards `id`',
    '/retest boards "; id',
    '/retest boards B40\nspec=evil',
    '/retest\nboards',
    `/retest boards ${'a'.repeat(101)}`,
    'please /retest',
    '',
  ])('ignores %j', (comment) => {
    expect(parseRetest(comment)).toBeNull();
  });

  it('has a name for every spec file outside the gates', () => {
    const files = globSync('e2e/specs/**/*.e2e.ts').filter((file) => !file.includes('/gates/'));
    const named = Object.values(specs).filter((spec) => spec !== specs.gates);
    expect(named.sort()).toEqual(files.map((file) => `./${file}`).sort());
  });

  it('never puts the comment into a script', () => {
    const workflow = readFileSync('.github/workflows/retest.yml', 'utf8');
    expect(workflow.match(/^.*\$\{\{ github\.event\.comment\.body.*$/gm)).toEqual([
      '          COMMENT: ${{ github.event.comment.body }}',
    ]);
  });
});
