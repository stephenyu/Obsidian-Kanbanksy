// Reads a "/retest <spec> [grep]" comment for .github/workflows/retest.yml.
// The comment is untrusted: only what this returns may reach a command.
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const specs = {
  board: './e2e/specs/board.e2e.ts',
  boards: './e2e/specs/desktop/boards.e2e.ts',
  cards: './e2e/specs/desktop/cards.e2e.ts',
  primitives: './e2e/specs/desktop/primitives.e2e.ts',
  settings: './e2e/specs/desktop/settings.e2e.ts',
  mobile: './e2e/specs/mobile/mobile.e2e.ts',
  // Not a file: wdio runs every spec with this in its path
  gates: '/gates/',
};

const command = /^\/retest(?: +([a-z]+)(?: +([A-Za-z0-9 |_-]{1,100}))?)?$/;

/** Returns null for anything that is not exactly a valid command */
export function parseRetest(comment) {
  const match = command.exec(comment.trim());
  if (!match) return null;

  const [, name, grep = ''] = match;
  if (!name) return { mode: 'failed', name: '', spec: '', grep: '' };
  if (!Object.hasOwn(specs, name)) return null;
  return { mode: 'spec', name, spec: specs[name], grep: grep.trim() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = parseRetest(process.env.COMMENT ?? '') ?? { mode: 'none' };
  const lines = Object.entries(result).map(([key, value]) => `${key}=${value}\n`);
  appendFileSync(process.env.GITHUB_OUTPUT, lines.join(''));
  console.log(result.mode === 'none' ? 'Not a valid /retest command, ignored' : result);
}
