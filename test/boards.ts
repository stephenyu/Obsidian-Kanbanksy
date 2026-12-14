// Invented boards, laid out the way the plugin writes them

export const settings = (value: Record<string, unknown> = {}) =>
  [
    '%% kanban:settings',
    '```',
    JSON.stringify({ 'kanban-plugin': 'board', ...value }),
    '```',
    '%%',
  ].join('\n');

export const frontmatter = (...lines: string[]) =>
  ['---', '', 'kanban-plugin: board', ...lines, '', '---', '', ''].join('\n');

// A list is followed by two blank lines
export const list = (title: string, ...lines: string[]) =>
  [`## ${title}`, '', ...lines, '', '', ''].join('\n');

export const archive = (...lines: string[]) => ['***', '', '## Archive', '', ...lines].join('\n');

// Lists, then the archive if there is one, then the settings after two blank lines
export const board = (body: string, value?: Record<string, unknown>) =>
  frontmatter() + body + '\n\n' + settings(value);
