# Feature inventory

Every behaviour of the plugin, taken from `src/`, for the functional tests (T14). One row per feature.
Fill in **Test** with the `it()` name and set **Status**: `todo`, `pass`, `known failure <task>`,
`not testable: <why>` or `not tested: <why>`. Edit only the rows of your own area.

## Writing a spec

- A spec is `e2e/specs/desktop/<area>.e2e.ts`, calls `useVault('<area>')`, and gets the files of
  `e2e/vault/<area>/` (and nothing else) at the vault root before each test. Desktop only; mobile runs
  `specs/board.e2e.ts` alone.
- Build the plugin once before anyone starts: `npx -y yarn@1.22.22 build`. Then run one spec with
  `npx wdio run ./e2e/wdio.conf.mts --spec ./e2e/specs/desktop/<area>.e2e.ts`.
  Do not use `test:e2e` or `build` while others are testing: they rewrite `main.js` under them.
  Add `--mochaOpts.grep "part of a test name"` for a single test.
- Helpers are in `e2e/helpers/`; `specs/desktop/primitives.e2e.ts` shows each in use:
  - `vault.ts`: `expectFile` (waits for the debounced save), `expectUnchanged`, `waitForChange`,
    `readVaultFile`, `writeVaultFile`, `listVaultFiles`, `fixture`
  - `board.ts`: `openBoard`, `command`, `expectCards`, `lane`, `card`, and the `board`/`list`/`archive`
    builders that write the saved format
  - `ui.ts`: card and list menus, `addCard`, `editCard`, `type`, `pickDate`, `pickTime`, `setBoardSetting`
  - `dnd.ts`: `dragCard`, `dragList` (WebDriver pointer actions; the plugin's drag is its own). `lane`, `card` and `dragCard` only look
    in the active tab: the two-board rows need versions that take a tab
  - `plugins.ts`: `enableCorePlugin`, `enablePlugin` (undone by the next reset)
  - `knownFailure.ts`: `knownFailure('T13', 'name', async (bug) => { ... })`. Do the action and `waitForChange` outside
    `bug()`; assert only the symptom inside, so that an action that does nothing still fails
  - `area.ts`: `useVault`, `screenshot` (start the name with the area)
- Assert the exact file with `expectFile`, plus the DOM where the DOM is the feature.
- Stub `navigator.clipboard.writeText` and `window.open`; never touch the real clipboard or browser.
- Do not fix plugin bugs. Record them under "Bugs found" and use `knownFailure`.
- `obsidianPage.resetVault()` deletes `.obsidian` (installed plugins too) in wdio-obsidian-service
  3.5.0. Use `resetVault(area)` from `helpers/vault.ts`.

## Other plugins

| Needs | What it is | In the sandbox |
|---|---|---|
| daily-notes, templates | core plugins | `enableCorePlugin(id, options)` |
| dataview 0.5.68, tasks 8.7.0 (`obsidian-tasks-plugin`), templater 2.27.0 | community plugins | installed disabled by `wdio.conf.mts`; `enablePlugin(id)` |

All five load: see the primitives test "turns on the core and community plugins". The first run
downloads the community plugins into `.obsidian-cache`. Natural Language Dates (`nldates-obsidian`)
only changes the default date and time formats and is not installed.

## Area: cards (69 rows)

Spec `e2e/specs/desktop/cards.e2e.ts`, fixtures `e2e/vault/cards/`.

| Id | Area | Feature | Trigger | Observable | Needs | Test | Status |
|---|---|---|---|---|---|---|---|
| C01 | cards | Add a card with the button under a list | "Add a card" button (`.kanban-plugin__new-item-button`), type, Enter | card at end of list; `- [ ] text` in file; input cleared and stays open | - |  | todo |
| C02 | cards | Close the add-card form | Escape, or click outside the form | form gone, button back, typed text discarded | - |  | todo |
| C03 | cards | Add a card in prepend-compact mode | "Add a card" icon in list header (only with `new-card-insertion-method: prepend-compact`) | form at top of list; card first | - |  | todo |
| C04 | cards | Multi-line card | Shift+Enter in the card editor (default `new-line-trigger`), then Enter | continuation lines indented with a tab (spaces if `useTab` is off) | - |  | todo |
| C05 | cards | Smart list continuation in card editor | new line after `- item` inside a card (app `smartIndentList` on/off) | next line starts with `- ` only when on | - |  | todo |
| C06 | cards | Card added to a "Complete" list is checked | add a card to a list marked complete | saved as `- [x]` | - |  | todo |
| C07 | cards | Cancel button discards a card edit | "Cancel" x button on a card being edited (`[aria-label="Cancel"]`) | old text kept | - |  | todo |
| C08 | cards | Edit card by double-click | double-click card, change text, Enter | new text in DOM and file | - |  | todo |
| C09 | cards | Cancel card edit | Escape while editing | file unchanged | - |  | todo |
| C10 | cards | Edit card from menu | card menu > "Edit card" | editor opens on the card | - |  | todo |
| C11 | cards | Submit with Mod+Enter | Mod+Enter in the editor (Meta on macOS, Ctrl elsewhere) under each `new-line-trigger` | submits or adds a line per setting | - |  | todo |
| C12 | cards | Dragging cancels an open edit | start dragging another card while editing | editor closes without saving | - |  | todo |
| C13 | cards | Open card menu | "More options" button, or right-click on a card | Obsidian menu; not opened by right-click on a link | - |  | todo |
| C14 | cards | New note from card | card menu > "New note from card" | note named from the first line (links, tags, illegal characters stripped), opened in a split; card first line becomes a link | - |  | todo |
| C15 | cards | Copy link to card | card menu > "Copy link to card" (stub `navigator.clipboard.writeText`) | clipboard `[[Board#^id]]`; `^id` appended to the card; existing id reused | - |  | todo |
| C16 | cards | Split card | card menu > "Split card" (only for multi-line cards) | one card per non-empty line | - |  | todo |
| C17 | cards | Duplicate card | card menu > "Duplicate card" | identical card above | - |  | todo |
| C18 | cards | Insert card before | card menu > "Insert card before" | empty card above in edit mode | - |  | todo |
| C19 | cards | Insert card after | card menu > "Insert card after" | empty card below in edit mode | - |  | todo |
| C20 | cards | Move to top | card menu > "Move to top" | card first in list | - |  | todo |
| C21 | cards | Move to bottom | card menu > "Move to bottom" | card last in list | - |  | todo |
| C22 | cards | Archive card | card menu > "Archive card" | card gone; line under `***` / `## Archive` | - |  | todo |
| C23 | cards | Delete card | card menu > "Delete card" | card removed, not archived | - |  | todo |
| C24 | cards | Move to list | card menu > "Move to list" submenu (flat on phones; hidden with one list) | card at top of chosen list; current list checked. Does not check/uncheck for Complete lists | - |  | todo |
| C25 | cards | Card checkbox | click checkbox (shown with `show-checkboxes`) | `[ ]` <-> `[x]`; `is-complete` class | - |  | todo |
| C26 | cards | Archive button on Complete list | list marked complete, `show-checkboxes` off: box icon on each card (aria "Archive card") | card archived | - |  | todo |
| C27 | cards | Ctrl/Cmd-hover checkbox to archive | hover checkbox holding Ctrl/Cmd, click the icon | card archived | - |  | todo |
| C28 | cards | Checkbox inside card text | click a nested `- [ ]` task in a card | only that line toggles; second and later boxes map correctly | - |  | todo |
| C29 | cards | Checkbox in an embedded note is inert | click a task inside `![[note]]` in a card | neither file changes | - |  | todo |
| C30 | cards | Custom check characters kept | card with `- [/]` or `- [-]`, then edit or move it | character preserved; `data-task` attribute set | - |  | todo |
| C31 | cards | Tasks plugin toggle | click card checkbox / nested task with Tasks enabled, incl. a recurring `🔁` task | Tasks done date and next recurrence written | tasks |  | todo |
| C32 | cards | Tasks custom statuses | Tasks done/pre-done statuses with Complete lists | configured symbols used | tasks |  | todo |
| C33 | cards | Date trigger suggest | type `@` in a card editor, click a day | `@{YYYY-MM-DD}` inserted | - |  | todo |
| C34 | cards | Date suggest keyboard | after `@`: arrows move by day/week (month wrap at week ends), Enter picks, Escape closes | inserted date matches | - |  | todo |
| C35 | cards | Time trigger suggest | type `@@` in a card editor, filter, pick | `@@{HH:mm}` inserted; 15-minute steps, hours bold | - |  | todo |
| C36 | cards | Date/time widgets in the editor | edit a card holding `@{..}` / `@@{..}` | shown as formatted widgets, raw text kept on save | - |  | todo |
| C37 | cards | Add date from menu | card menu > "Add date", pick | ` @{date}` appended | - |  | todo |
| C38 | cards | Edit date from menu | card menu > "Edit date", pick | date replaced in place | - |  | todo |
| C39 | cards | Remove date | card menu > "Remove date" | date text removed | - |  | todo |
| C40 | cards | Add time from menu | card menu > "Add time" (only with a date), pick from time picker | ` @@{time}` appended | - |  | todo |
| C41 | cards | Edit time from menu | card menu > "Edit time" | time replaced; current one selected in picker | - |  | todo |
| C42 | cards | Remove time | card menu > "Remove time" | time text removed | - |  | todo |
| C43 | cards | Change date by clicking it | click the date (footer with `move-dates`, or inline in the body) | date picker; file updated | - |  | todo |
| C44 | cards | Change time by clicking it | click the time | time picker; file updated | - |  | todo |
| C45 | cards | Close pickers | Escape or click outside | picker removed; file unchanged | - |  | todo |
| C46 | cards | Linked date from picker | pick a date with `link-date-to-daily-note` on; also app "use Markdown links" on | `@[[date]]` or `@[date](folder/date.md)` | daily-notes |  | todo |
| C47 | cards | Markdown rendering in cards | headings, bold, code, lists, embeds, images in card text | rendered in card | - |  | todo |
| C48 | cards | Open internal link | click (Mod-click, middle-click) a `[[link]]` or date link in a card | note opens (new pane with modifier) | - |  | todo |
| C49 | cards | Unresolved link style | card linking a missing note | `is-unresolved` class | - |  | todo |
| C50 | cards | Internal link context menu | right-click a link in a card | Obsidian link menu, not the card menu | - |  | todo |
| C51 | cards | Link hover preview | hover an internal link | `hover-link` workspace event (spy on it) | - |  | todo |
| C52 | cards | External link click and menu | click / right-click an http link | `window.open` called (stub it); external link menu | - |  | todo |
| C53 | cards | Link suggestions in card editor | type `[[` in the editor, pick a note | link inserted; picking does not close the add form | - |  | todo |
| C54 | cards | Rename of linked note | rename a note that a card links to | board file and card show the new name (Obsidian updates it) | - |  | todo |
| C55 | cards | Drag card within a list | pointer drag (helpers/dnd.ts) | new order in file | - |  | todo |
| C56 | cards | Drag card to another list | pointer drag | moved; also onto an empty list | - |  | todo |
| C57 | cards | Drag into/out of a Complete list | pointer drag | checked on the way in, unchecked on the way out | - |  | todo |
| C58 | cards | Drag onto a collapsed list | drag a card onto a collapsed list | appended at the top of that list | - |  | todo |
| C59 | cards | Drag clears the sort marker | sort a list, drag a card into it, sort again | sort direction starts ascending again | - |  | todo |
| C60 | cards | Drag auto-scroll | drag a card to the edge of a long list or wide board | list/board scrolls | - |  | todo |
| C61 | cards | Drag card between two boards | two boards side by side, drag across | removed from one file, added to the other; position per `new-card-insertion-method` | - |  | todo |
| C62 | cards | Drop text or a URL | synthetic HTML5 `DragEvent` (`view: window`) with text/plain, text/uri-list or text/html on a list | new card(s); HTML converted to Markdown | - |  | todo |
| C63 | cards | Drop a note, several notes, a folder or a link | drag from file explorer / a link (set `app.dragManager.draggable`, synthetic drop) | one card per file as a link; link keeps alias | - |  | todo |
| C64 | cards | Drop OS files | synthetic drop with `DataTransfer` files (a real Finder drag is impossible) | attachment created; card links it | - |  | todo |
| C65 | cards | Drag over "Add a card" opens the form | dragover on the button or header icon | form opens | - |  | todo |
| C66 | cards | Drop into a Complete list | synthetic drop | card saved checked (Tasks done date with Tasks) | - |  | todo |
| C67 | cards | Paste into a card editor | paste event in the editor | Obsidian editor default only: the plugin passes no paste handler | - |  | todo |
| C68 | cards | Plugin clipboard handling of files and images | `handleElectronPaste`, `getFileListFromClipboard`, Shift for plain text in `components/Item/helpers.ts` | none: only reachable from drop, never from paste (dead code) | - |  | not testable: unreachable from the UI (`onPaste` is never passed to `MarkdownEditor`) |
| C69 | cards | Mobile: Submit button and toolbar | mobile editor | Submit saves; Enter adds a line | - |  | not tested: the functional suite is desktop only |

## Area: boards (64 rows)

Spec `e2e/specs/desktop/boards.e2e.ts`, fixtures `e2e/vault/boards/`.

| Id | Area | Feature | Trigger | Observable | Needs | Test | Status |
|---|---|---|---|---|---|---|---|
| B01 | boards | Create board: command | command `create-new-kanban-board` | `Untitled Kanban.md` with `kanban-plugin: board`, opens as board | - |  | todo |
| B02 | boards | Create board: ribbon | ribbon icon "Create new board" | same | - |  | todo |
| B03 | boards | Create board: folder menu | `file-menu` on a folder > "New kanban board" | file created in that folder | - |  | todo |
| B04 | boards | Convert empty note | command `convert-to-kanban` (offered only for an empty note) | frontmatter written; board view; unavailable otherwise | - |  | todo |
| B05 | boards | Boards open as board view | open a file with `kanban-plugin` frontmatter | view type `kanbanksy` | - |  | todo |
| B06 | boards | Legacy `basic` format | frontmatter `kanban-plugin: basic` | opens as board | - |  | todo |
| B07 | boards | Toggle board/markdown | command `toggle-kanban-view` | switches both ways; only for boards | - |  | todo |
| B08 | boards | Open as markdown: header button | header "Open as markdown" | markdown editor; stays markdown while open | - |  | todo |
| B09 | boards | Open as markdown: pane menu | "More options" menu of the tab > "Open as markdown" (also "Open board settings", "Archive completed cards") | each item works | - |  | todo |
| B10 | boards | Open as kanban board: menus | file-menu in a markdown tab, or explorer menu of a board > "Open as kanban board" | board view | - |  | todo |
| B11 | boards | Reopen after markdown mode | close the tab, open the file again | board view again | - |  | todo |
| B12 | boards | Editing in markdown shows on the board | edit the file in markdown, switch back; or edit while board open in another pane | board updates | - |  | todo |
| B13 | boards | Removing the frontmatter key | file changes so it is no longer a board | tab switches to markdown | - |  | todo |
| B14 | boards | External change while open | write the file (sync) | board re-renders with new cards | - |  | todo |
| B15 | boards | Same board in two panes | split, edit in one | both update; one save | - |  | todo |
| B16 | boards | Rename or move the board file | rename in vault | board stays open and keeps saving to the new path | - |  | todo |
| B17 | boards | Popout window | move the board to a new window | renders and saves there | - |  | todo |
| B18 | boards | Empty read blocks saving | file reads as empty | error "This file reads as empty"; nothing written; recovers when content arrives | - |  | todo |
| B19 | boards | Parse error view | broken frontmatter or settings JSON | "Error:" with message; file untouched | - |  | todo |
| B20 | boards | Refresh when app becomes visible | dispatch `visibilitychange` / reload layout | blank board redrawn | - |  | todo |
| B21 | boards | Disable the plugin | disable with boards open | tabs switch to markdown; no DOM left | - |  | todo |
| B22 | boards | Text the board does not show is kept | a note above the first list, then any change | note still in the file | - | T9: keeps a note written above the first list (primitives.e2e.ts) | known failure T9 |
| B23 | boards | Ordinary board survives a change byte for byte | any change on a board with blockids, `%%` comments, `<br>`, tags, dates, links | only the changed line differs (unit tests in test/roundTrip.test.ts cover the parser) | - |  | todo |
| B24 | boards | `cssclasses` frontmatter | `cssclasses:` / `cssclass:` on the board | classes on `.kanban-plugin` | - |  | todo |
| B25 | boards | Add list: header button | header "Add a list" | list form; new `## name` in file; board scrolls to it | - |  | todo |
| B26 | boards | Add list: command | command `add-kanban-lane` | same form | - |  | todo |
| B27 | boards | Add list form shows on an empty board | open a board with no lists | form open and cannot be dismissed | - |  | todo |
| B28 | boards | Add list form: buttons and keys | "Add list", "Done", Enter, Escape, click outside; adding several in a row | as labelled | - |  | todo |
| B29 | boards | Add list marked complete | toggle "Mark cards in this list as complete" in the form | `**Complete**` under the heading | - |  | todo |
| B30 | boards | List with a card limit | title `Name (3)` | count `n/3`; `wip-exceeded` when over | - |  | todo |
| B31 | boards | Edit list title | double-click header, or menu "Edit list"; Enter / Escape / "Close" x | heading changed or not | - |  | todo |
| B32 | boards | Toggle Complete on an existing list | list in edit mode: checkbox | `**Complete**` added/removed; cards not re-checked | - |  | todo |
| B33 | boards | Collapse / expand a list | chevron in header | `collapse-horizontal`; `list-collapse` in settings block; survives reopen | - |  | todo |
| B34 | boards | Drag a list | drag the grip (helpers/dnd.ts dragList) | headings reordered; `list-collapse` follows | - |  | todo |
| B35 | boards | Drag a list to another board | two boards side by side | moved between files | - |  | todo |
| B36 | boards | Archive cards of a list | list menu > "Archive cards" > "Yes, archive cards" / "Cancel" | cards to archive, list stays; empty list needs no confirm | - |  | todo |
| B37 | boards | Insert list before / after | list menu > "Insert list before" / "Insert list after" | empty list in edit mode at that place | - |  | todo |
| B38 | boards | Archive list | list menu > "Archive list" > "Yes, archive list" | heading removed, cards archived | - |  | todo |
| B39 | boards | Delete list | list menu > "Delete list" > "Yes, delete list" | heading and cards removed | - |  | todo |
| B40 | boards | Sort by card text | list menu > "Sort by" > "Sort by card text", twice | ascending then descending | - |  | todo |
| B41 | boards | Sort by date | "Sort by date" (only when a card has a date) | by date/time, undated last; reverses | - |  | todo |
| B42 | boards | Sort by tags | "Sort by tags" (only with tags) | by `tag-sort` order then name; reverses | - |  | todo |
| B43 | boards | Sort by inline/task field | "Sort by <field>" for Dataview or Tasks fields in the list | sorted by value; reverses | dataview, tasks |  | todo |
| B44 | boards | View as board/table/list: commands | commands `view-board`, `view-table`, `view-list` | layout changes; frontmatter `kanban-plugin:` updated | - |  | todo |
| B45 | boards | View menu in the header | header "Board view" > "View as board", "View as table", "View as list" | same; current one checked | - |  | todo |
| B46 | boards | List view | `kanban-plugin: list` | lists stacked (`__vertical`); collapse vertical; drag works | - |  | todo |
| B47 | boards | Table view columns | `kanban-plugin: table` | Card and List columns; Date, Tags, inline and linked metadata columns when moved out of the body | - |  | todo |
| B48 | boards | Table sort | click a column header (asc/desc/off) | rows reorder; file unchanged | - |  | todo |
| B49 | boards | Table column resize | drag a column edge; double-click resets | `table-sizing` saved | - |  | todo |
| B50 | boards | Table: move card to another list | icon in the List cell > pick list | card moves | - |  | todo |
| B51 | boards | Table: card menu, edit, checkbox | right-click / double-click / checkbox in Card cell | same effects as board view | - |  | todo |
| B52 | boards | Table: change date and time | click them in the Date column | file updated | - |  | todo |
| B53 | boards | Open search | header "Search...", or Mod+F (`editor:open-search` through the command patch) | search box focused; button toggles | - |  | todo |
| B54 | boards | Filter cards | type (250 ms debounce) | non-matching cards hidden, lists without matches collapsed, matches highlighted; add forms hidden; file unchanged | - |  | todo |
| B55 | boards | Search dates, tags and linked metadata | query a date, `#tag`, or metadata value | matching cards shown | - |  | todo |
| B56 | boards | Close search | Escape or the x button | all cards back | - |  | todo |
| B57 | boards | Search in table view | same box | rows filtered, cells marked | - |  | todo |
| B58 | boards | Header buttons present | open a board (not on phones) | settings, view, search, markdown, archive, add list; each hidden by its `show-*` setting (see settings area) | - |  | todo |
| B59 | boards | Archive completed: header button | header "Archive completed cards" | checked cards and all cards of Complete lists move to the archive, no confirm | - |  | todo |
| B60 | boards | Archive completed: command | command `archive-completed-cards` | same | - |  | todo |
| B61 | boards | Open board settings: header, command, menu | header gear, command `open-board-settings`, pane menu | settings dialog titled with the file name | - |  | todo |
| B62 | boards | Commands unavailable off a board | run board commands on a markdown note | not offered | - |  | todo |
| B63 | boards | Previous / next daily note on a daily board | `daily-notes:goto-prev` / `goto-next` while a board named by date is open | neighbouring daily note opens | daily-notes |  | todo |
| B64 | boards | Mobile file menu | mobile: "Add a list", "Archive completed cards" (added twice, see bugs), view items, settings | each works | - |  | not tested: the functional suite is desktop only |

## Area: settings (61 rows)

Spec `e2e/specs/desktop/settings.e2e.ts`, fixtures `e2e/vault/settings/`.

| Id | Area | Feature | Trigger | Observable | Needs | Test | Status |
|---|---|---|---|---|---|---|---|
| S01 | settings | Global settings tab | Settings > Kanbanksy: change any setting | stored in plugin `data.json`; open boards re-render | - |  | todo |
| S02 | settings | Per-board settings dialog | board settings dialog | written to the `%% kanban:settings` block of that board only | - |  | todo |
| S03 | settings | Board setting overrides global | set both differently | board value wins | - |  | todo |
| S04 | settings | Reset to default | rotate icon beside a toggle or dropdown | key removed; global/default applies | - |  | todo |
| S05 | settings | Settings in frontmatter | a known setting key in the board frontmatter | applied; moved to the settings block on save | - |  | todo |
| S06 | settings | Settings changed by sync | file changes a setting while open | board re-renders (see T12 for cards arriving with it) | - |  | todo |
| S07 | settings | Board format (`kanban-plugin`) | view commands (Board format) | `board`/`table`/`list`; no dialog control, set by the view commands | - |  | todo |
| S08 | settings | Collapsed lists (`list-collapse`) | list chevron (Collapsed lists) | array of booleans, no dialog control | - |  | todo |
| S09 | settings | Column widths (`table-sizing`) | table resize (Column widths) | map of column widths, no dialog control | - |  | todo |
| S10 | settings | Display card checkbox (`show-checkboxes`) | global settings tab and board dialog: "Display card checkbox" | checkbox on every card | - |  | todo |
| S11 | settings | New line trigger (`new-line-trigger`) | global settings tab and board dialog: "New line trigger" | Enter vs Shift+Enter swaps in card and list editors | - |  | todo |
| S12 | settings | Prepend / append new cards (`new-card-insertion-method`) | global settings tab and board dialog: "Prepend / append new cards" | Prepend, Prepend (compact), Append: where new cards go | - |  | todo |
| S13 | settings | Hide card counts in list titles (`hide-card-count`) | global settings tab and board dialog: "Hide card counts in list titles" | no count in headers | - |  | todo |
| S14 | settings | List width (`lane-width`) | global settings tab and board dialog: "List width" | list width in px; invalid input marked and unset | - |  | todo |
| S15 | settings | Expand lists to full width in list view (`full-list-lane-width`) | global settings tab and board dialog: "Expand lists to full width in list view" | 100% width in list view only | - |  | todo |
| S16 | settings | Maximum number of archived cards (`max-archive-size`) | global settings tab and board dialog: "Maximum number of archived cards" | oldest archived cards dropped; -1 unlimited | - |  | todo |
| S17 | settings | Note template (`new-note-template`) | global settings tab and board dialog: "Note template" | template text in "New note from card" notes (no template plugin, core Templates, Templater) | templates, templater |  | todo |
| S18 | settings | Note folder (`new-note-folder`) | global settings tab and board dialog: "Note folder" | new notes go there; default follows the vault setting | - |  | todo |
| S19 | settings | Template folder limits the template list | Templates/Templater folder set; warning when neither is on | dropdown choices and "No template plugins are currently enabled." | templates, templater |  | todo |
| S20 | settings | Move tags to card footer (`move-tags`) | global settings tab and board dialog: "Move tags to card footer" | tags removed from body and shown below (`__item-tags`) | - |  | todo |
| S21 | settings | Tag click action (`tag-action`) | global settings tab and board dialog: "Tag click action" | click a tag (body or footer): board search vs Obsidian search (default) | - |  | todo |
| S22 | settings | Tag sort order (`tag-sort`) | global settings tab and board dialog: "Tag sort order" | used by list and table tag sorting | - |  | todo |
| S23 | settings | Tag sort editor | "Add tag" / Enter / Escape, delete, drag to rearrange in settings | list saved in that order | - |  | todo |
| S24 | settings | Tag colors (`tag-colors`) | global settings tab and board dialog: "Tag colors" | CSS variables on tags in body and footer | - |  | todo |
| S25 | settings | Tag color editor | "Add tag color", tag input, colour pickers, delete | entries saved; default colours | - |  | todo |
| S26 | settings | Tag classes on cards | card with tags | `has-tag-<name>` classes | - |  | todo |
| S27 | settings | Move dates to card footer (`move-dates`) | global settings tab and board dialog: "Move dates to card footer" | date removed from body, shown below; file text unchanged | - |  | todo |
| S28 | settings | Date trigger (`date-trigger`) | global settings tab and board dialog: "Date trigger" | custom trigger used by parsing, suggest, menus | - |  | todo |
| S29 | settings | Time trigger (`time-trigger`) | global settings tab and board dialog: "Time trigger" | same for times | - |  | todo |
| S30 | settings | Date format (`date-format`) | global settings tab and board dialog: "Date format" | format written and parsed; default from Daily notes / Templates / `YYYY-MM-DD` | daily-notes, templates |  | todo |
| S31 | settings | Time format (`time-format`) | global settings tab and board dialog: "Time format" | format written and parsed; default from Templates or `HH:mm` | templates |  | todo |
| S32 | settings | Date display format (`date-display-format`) | global settings tab and board dialog: "Date display format" | shown format only | - |  | todo |
| S33 | settings | Date and time shown for linked metadata | metadata value with a time of day (`date-time-display-format`, derived, no control) | date plus time format | - |  | todo |
| S34 | settings | Show relative date (`show-relative-date`) | global settings tab and board dialog: "Show relative date" | "today", "yesterday", "tomorrow", "in N days" (depends on the clock) | - |  | todo |
| S35 | settings | Link dates to daily notes (`link-date-to-daily-note`) | global settings tab and board dialog: "Link dates to daily notes" | dates written and shown as links | daily-notes |  | todo |
| S36 | settings | Display date colors (`date-colors`) | global settings tab and board dialog: "Display date colors" | colour on matching dates in body, footer, table and metadata (depends on the clock) | - |  | todo |
| S37 | settings | Date color rules editor | "Add date color": today / before now / after now / between (hours, days, weeks, months), colours, delete | rules saved; today wins over ranges | - |  | todo |
| S38 | settings | Date state classes | card dated past / today / future (depends on the clock) | `is-past`, `is-today`, `is-future` | - |  | todo |
| S39 | settings | Add date and time to archived cards (`archive-with-date`) | global settings tab and board dialog: "Add date and time to archived cards" | archive line gets a stamp, via every archive route (depends on the clock) | - |  | todo |
| S40 | settings | Add archive date/time after card title (`append-archive-date`) | global settings tab and board dialog: "Add archive date/time after card title" | stamp after the title | - |  | todo |
| S41 | settings | Archive date/time separator (`archive-date-separator`) | global settings tab and board dialog: "Archive date/time separator" | separator between stamp and title | - |  | todo |
| S42 | settings | Archive date/time format (`archive-date-format`) | global settings tab and board dialog: "Archive date/time format" | stamp format; default date + time format | - |  | todo |
| S43 | settings | Calendar: first day of week (`date-picker-week-start`) | global settings tab and board dialog: "Calendar: first day of week" | first column of the date picker | - |  | todo |
| S44 | settings | Inline metadata position (`inline-metadata-position`) | global settings tab and board dialog: "Inline metadata position" | Card body / Card footer / merged metadata table | dataview |  | todo |
| S45 | settings | Inline fields rendering | `[key:: value]`, `(key:: value)`, dates, links, arrays as values | footer or table shows key and value; Tasks and Dataview fields told apart | dataview, tasks |  | todo |
| S46 | settings | Move task data to card footer (`move-task-metadata`) | global settings tab and board dialog: "Move task data to card footer" | Tasks emoji (priority, start, created, scheduled, due, done, cancelled, recurrence, id, depends on) shown below | tasks |  | todo |
| S47 | settings | Linked page metadata keys (`metadata-keys`) | global settings tab and board dialog: "Linked page metadata keys" | table under the card from the first linked note's frontmatter (wikilink or markdown link); global and board keys combined | - |  | todo |
| S48 | settings | Linked metadata key editor | "Add key" / Enter / Escape, label, hide label, contains markdown, delete, drag | saved and applied to the table | - |  | todo |
| S49 | settings | Linked metadata value types | dates, links, lists, nested `a.b`, `tags` | each rendered; tags clickable and coloured | - |  | todo |
| S50 | settings | Linked metadata from Dataview | inline field in the linked note | shown | dataview |  | todo |
| S51 | settings | Linked metadata updates | edit the linked note's frontmatter | card updates (2 s debounce) | - |  | todo |
| S52 | settings | Header button: Add a list (`show-add-list`) | global settings tab and board dialog: "Header button: Add a list" | header button shown/hidden | - |  | todo |
| S53 | settings | Header button: Archive completed cards (`show-archive-all`) | global settings tab and board dialog: "Header button: Archive completed cards" | header button shown/hidden | - |  | todo |
| S54 | settings | Header button: Open as markdown (`show-view-as-markdown`) | global settings tab and board dialog: "Header button: Open as markdown" | header button shown/hidden | - |  | todo |
| S55 | settings | Header button: Open board settings (`show-board-settings`) | global settings tab and board dialog: "Header button: Open board settings" | header button shown/hidden | - |  | todo |
| S56 | settings | Header button: Search (`show-search`) | global settings tab and board dialog: "Header button: Search" | header button shown/hidden | - |  | todo |
| S57 | settings | Header button: Board view (`show-set-view`) | global settings tab and board dialog: "Header button: Board view" | header button shown/hidden | - |  | todo |
| S58 | settings | Archive heading and Complete marker | board with `***` `## Archive` and `**Complete**` | read as archive and complete list; English only (other locales: T10, unit tests) | - |  | todo |
| S59 | settings | Translated UI | other app languages | locale strings | - |  | not tested: the suite runs English; T10 covers the file markers in unit tests |
| S60 | settings | IME composition in settings inputs | compose text in the add-tag / add-key inputs | Enter during composition does not add | - |  | not testable: WebDriver cannot drive an input method |
| S61 | settings | Right-to-left column resize | app `rightToLeft` | resize direction flips | - |  | todo |

## Bugs found while building this list

Not fixed. "Seen" was run in the sandbox; "code" is from reading the source.

| Bug | Where | Evidence | Rows |
|---|---|---|---|
| Two settings changed in the board dialog within 1 s: only the last is kept | `Settings.ts` `applySettingsUpdate` clears the earlier timer | seen | S02 |
| Cards that change while the settings dialog is open are reverted by the next setting change (the dialog keeps the board it opened with) | `KanbanView.getBoardSettings` | seen | S06 |
| Mobile file menu has "Archive completed cards" twice | `main.ts` `registerEvents` | code | B64 |
| "Reset to default" on a header-button toggle shows it off although the default is on; the same for inverted defaults on "Move dates"/"Move task data" (shows on) | `Settings.ts` | code | S04 |
| Text the board does not show is deleted on save (T9) | parser | seen | B22 |

## Strings in `en.ts` that nothing uses

`Error: current file is not a Kanban board`, `Error: cannot create Kanban, the current note is not empty`,
`Something went wrong`, `You may wish to open as markdown and inspect or edit the file.`,
`Are you sure you want to archive all completed cards on this board?` (archive-all asks nothing),
`Invalid Kanban file: problems parsing frontmatter`, `I don't know how to interpret this line:`, `Save`,
`Add card`, `Add label`, `Enter list title...`, `Move list`, `Unable to find`, `Open in default app`.
