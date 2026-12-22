# Kanbanksy

Markdown-backed Kanban boards for [Obsidian](https://obsidian.md/).

**Kanbanksy is a fork of [mgmeyers/obsidian-kanban](https://github.com/mgmeyers/obsidian-kanban)**, starting from version 2.0.51. The plugin is mgmeyers' work. This fork is maintained separately and is not affiliated with or endorsed by the original author. Please report Kanbanksy problems here, not upstream.

(The name is a pun on Banksy.)

## What is different

- **Blank boards.** Fixes a board showing nothing until Obsidian restarts, seen on iOS after returning to the app. The cause was the view unregistering itself before loading a file that was already open, which Obsidian then skipped.
- **Slow or early loads.** Guards against empty file reads, a missing mobile navbar, views added before the app root is ready, and card rendering that never finishes.
- **Returning to the app.** Open boards are redrawn when the layout is ready and when the app becomes visible again.
- **Separate identity.** Plugin ID `kanbanksy`, so it can be installed next to the original.

The blank-board fix has worked in early use on an iPhone. `git log 8501981..` explains each change since 2.0.51.

## Compatibility

Boards use the same Markdown format as the original (`kanban-plugin:` frontmatter), so no conversion is needed.

## Install

Kanbanksy is not in the community plugin directory. Build it (below), then:

1. Create `<vault>/.obsidian/plugins/kanbanksy/`.
2. Copy `main.js`, `manifest.json` and `styles.css` into it.
3. Optional: copy `data.json` from `plugins/obsidian-kanban/` to keep your settings.
4. In **Settings → Community plugins**, turn **Kanban** off and **Kanbanksy** on.

Enable only one of the two. Board tabs that were open under the original may need to be closed and reopened once.

## Build

Requires Node.js. The lockfile is for Yarn 1.

```sh
npx yarn@1 install --frozen-lockfile
npm run build
npm run typecheck
```

## Test

```sh
npm test            # unit tests
npm run test:e2e    # every feature in a sandboxed Obsidian, about 16 minutes
```

GitHub runs both on every push. On a pull request, the repository owner can comment:

- `/retest boards B40` to run one spec, limited to the tests that match. Specs: `board`, `boards`, `cards`, `primitives`, `settings`, `mobile` and `gates`. Not available on pull requests from forks.
- `/retest` to run the failed jobs again.

## Documentation

The [original plugin's documentation](https://publish.obsidian.md/kanban/) applies to boards and settings.

## License

[GNU GPL v3](LICENSE.md), the same as the original.
