# Feature inventory

Every behaviour of the plugin, taken from `src/`, for the functional tests (T14). One row per feature.
Fill in **Test** with the `it()` name and set **Status**: `todo`, `pass`, `known failure <task>`,
`not testable: <why>` or `not tested: <why>`. Edit only the rows of your own area.

## Writing a spec

- A spec is `e2e/specs/desktop/<area>.e2e.ts`, calls `useVault('<area>')`, and gets the files of
  `e2e/vault/<area>/` (and nothing else) at the vault root before each test. These specs are desktop only;
  mobile runs `specs/board.e2e.ts` and `specs/mobile/mobile.e2e.ts`.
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
| C01 | cards | Add a card with the button under a list | "Add a card" button (`.kanban-plugin__new-item-button`), type, Enter | card at end of list; `- [ ] text` in file; input cleared and stays open | - | C01 adds cards with the button under a list and keeps the form open | pass |
| C02 | cards | Close the add-card form | Escape, or click outside the form | form gone, button back, typed text discarded | - | C02 closes the add form on Escape and on a click outside, dropping the text | pass |
| C03 | cards | Add a card in prepend-compact mode | "Add a card" icon in list header (only with `new-card-insertion-method: prepend-compact`) | form at top of list; card first | - | C03 adds a card at the top from the header icon in prepend-compact mode | pass |
| C04 | cards | Multi-line card | Shift+Enter in the card editor (default `new-line-trigger`), then Enter | continuation lines indented with a tab (spaces if `useTab` is off) | - | C04 indents the lines of a multi-line card (useTab true); C04 indents the lines of a multi-line card (useTab false) | pass |
| C05 | cards | Smart list continuation in card editor | new line after `- item` inside a card (app `smartIndentList` on/off) | next line starts with `- ` only when on | - | C05 continues a list inside a card only with smartIndentList (true); C05 continues a list inside a card only with smartIndentList (false) | pass |
| C06 | cards | Card added to a "Complete" list is checked | add a card to a list marked complete | saved as `- [x]` | - | C06 checks a card added to a Complete list | pass |
| C07 | cards | Cancel button discards a card edit | "Cancel" x button on a card being edited (`[aria-label="Cancel"]`) | old text kept | - | C07 discards an edit with the Cancel button | pass |
| C08 | cards | Edit card by double-click | double-click card, change text, Enter | new text in DOM and file | - | C08 edits a card after a double-click | pass |
| C09 | cards | Cancel card edit | Escape while editing | file unchanged | - | C09 leaves the file alone when an edit is cancelled with Escape | pass |
| C10 | cards | Edit card from menu | card menu > "Edit card" | editor opens on the card | - | C10 opens the editor from the card menu | pass |
| C11 | cards | Submit with Mod+Enter | Mod+Enter in the editor (Meta on macOS, Ctrl elsewhere) under each `new-line-trigger` | submits or adds a line per setting | - | C11 handles Mod+Enter with new-line-trigger shift-enter; C11 handles Mod+Enter with new-line-trigger enter; BUG-C5: C11 Mod+Enter submits a card edit with Obsidian's default hotkeys | pass; known failure BUG-C5 |
| C12 | cards | Dragging cancels an open edit | start dragging another card while editing | editor closes without saving | - | C12 closes an open edit without saving when another card is dragged | pass |
| C13 | cards | Open card menu | "More options" button, or right-click on a card | Obsidian menu; not opened by right-click on a link | - | C13 opens from the button and from a right-click, but not from a link | pass |
| C14 | cards | New note from card | card menu > "New note from card" | note named from the first line (links, tags, illegal characters stripped), opened in a split; card first line becomes a link | - | C14 makes a note from a card and links it from the first line; C14 strips Markdown links and quotes from the new note name | pass |
| C15 | cards | Copy link to card | card menu > "Copy link to card" (stub `navigator.clipboard.writeText`) | clipboard `[[Board#^id]]`; `^id` appended to the card; existing id reused | - | C15 copies a block link, adding an id once; C15 reuses the block id a card already has | pass |
| C16 | cards | Split card | card menu > "Split card" (only for multi-line cards) | one card per non-empty line | - | C16 splits a multi-line card into one card per non-empty line; C16 offers no Split card for a single line; BUG-C1: C16 split keeps the cards of a completed card checked | pass; known failure BUG-C1 |
| C17 | cards | Duplicate card | card menu > "Duplicate card" | identical card above | - | C17 duplicates a card | pass |
| C18 | cards | Insert card before | card menu > "Insert card before" | empty card above in edit mode | - | C18 Insert card before opens an empty card in edit mode | pass |
| C19 | cards | Insert card after | card menu > "Insert card after" | empty card below in edit mode | - | C19 Insert card after opens an empty card in edit mode | pass |
| C20 | cards | Move to top | card menu > "Move to top" | card first in list | - | C20 moves a card to the top of its list | pass |
| C21 | cards | Move to bottom | card menu > "Move to bottom" | card last in list | - | C21 moves a card to the bottom of its list | pass |
| C22 | cards | Archive card | card menu > "Archive card" | card gone; line under `***` / `## Archive` | - | C22 archives a card | pass |
| C23 | cards | Delete card | card menu > "Delete card" | card removed, not archived | - | C23 deletes a card without archiving it | pass |
| C24 | cards | Move to list | card menu > "Move to list" submenu (flat on phones; hidden with one list) | card at top of chosen list; current list checked. Does not check/uncheck for Complete lists | - | C24 moves a card to the top of another list, checked or not as it was; C24 offers no lists to move to when there is only one | pass |
| C25 | cards | Card checkbox | click checkbox (shown with `show-checkboxes`) | `[ ]` <-> `[x]`; `is-complete` class | - | C25 checks and unchecks a card with its checkbox; C25 shows no card checkbox by default | pass |
| C26 | cards | Archive button on Complete list | list marked complete, `show-checkboxes` off: box icon on each card (aria "Archive card") | card archived | - | C26 archives a card of a Complete list with its box icon | pass |
| C27 | cards | Ctrl/Cmd-hover checkbox to archive | hover checkbox holding Ctrl/Cmd, click the icon | card archived | - | C27 archives from the checkbox while Ctrl/Cmd is held | pass |
| C28 | cards | Checkbox inside card text | click a nested `- [ ]` task in a card | only that line toggles; second and later boxes map correctly | - | C28 toggles only the clicked task inside a card; BUG-C2: C28 a numbered task in a card toggles its own line; BUG-C3: C28 a task written inside a code block does not shift the checkboxes | pass; known failure BUG-C2, BUG-C3 |
| C29 | cards | Checkbox in an embedded note is inert | click a task inside `![[note]]` in a card | neither file changes | - | C29 ignores a click on a task inside an embedded note; BUG-C7: C29 a task below an embedded note with tasks can be checked | pass; known failure BUG-C7 |
| C30 | cards | Custom check characters kept | card with `- [/]` or `- [-]`, then edit or move it | character preserved; `data-task` attribute set | - | C30 keeps custom check characters through an edit and a move | pass |
| C31 | cards | Tasks plugin toggle | click card checkbox / nested task with Tasks enabled, incl. a recurring `🔁` task | Tasks done date and next recurrence written | tasks | C31 writes the done date, and the next card of a recurring task; C31 toggles a task inside a card the Tasks way | pass |
| C32 | cards | Tasks custom statuses | Tasks done/pre-done statuses with Complete lists | configured symbols used | tasks | C32 uses the Tasks done status into and out of a Complete list; BUG-C6: C32 uses a custom done status on the way into a Complete list | pass; known failure BUG-C6 |
| C33 | cards | Date trigger suggest | type `@` in a card editor, click a day | `@{YYYY-MM-DD}` inserted | - | C33 inserts the day clicked in the @ suggest | pass |
| C34 | cards | Date suggest keyboard | after `@`: arrows move by day/week (month wrap at week ends), Enter picks, Escape closes | inserted date matches | - | C34 picks with the arrows and Enter, and closes with Escape | pass |
| C35 | cards | Time trigger suggest | type `@@` in a card editor, filter, pick | `@@{HH:mm}` inserted; 15-minute steps, hours bold | - | C35 suggests quarter hours after @@, with the hours bold | pass |
| C36 | cards | Date/time widgets in the editor | edit a card holding `@{..}` / `@@{..}` | shown as formatted widgets, raw text kept on save | - | C36 shows dates and times as widgets in the editor and keeps the raw text | pass |
| C37 | cards | Add date from menu | card menu > "Add date", pick | ` @{date}` appended | - | C37 appends a date from the menu | pass |
| C38 | cards | Edit date from menu | card menu > "Edit date", pick | date replaced in place | - | C38 replaces a date in place from the menu | pass |
| C39 | cards | Remove date | card menu > "Remove date" | date text removed | - | C39 removes a date | pass |
| C40 | cards | Add time from menu | card menu > "Add time" (only with a date), pick from time picker | ` @@{time}` appended | - | C40 appends a time from the menu, offered only with a date | pass |
| C41 | cards | Edit time from menu | card menu > "Edit time" | time replaced; current one selected in picker | - | C41 replaces a time, with the current one selected | pass |
| C42 | cards | Remove time | card menu > "Remove time" | time text removed | - | C42 removes a time | pass |
| C43 | cards | Change date by clicking it | click the date (footer with `move-dates`, or inline in the body) | date picker; file updated | - | C43 changes a date clicked in the card text; C43 changes a date clicked in the card footer | pass |
| C44 | cards | Change time by clicking it | click the time | time picker; file updated | - | C44 changes a time clicked in the card text; C44 changes a time clicked in the card footer | pass |
| C45 | cards | Close pickers | Escape or click outside | picker removed; file unchanged | - | C45 closes the date picker on Escape and on a click outside; C45 closes the time picker on Escape and on a click outside | pass |
| C46 | cards | Linked date from picker | pick a date with `link-date-to-daily-note` on; also app "use Markdown links" on | `@[[date]]` or `@[date](folder/date.md)` | daily-notes | C46 links dates to daily notes with wiki links, and edits and removes them; C46 writes Markdown links to daily notes when the app uses them; BUG-C4: C46 a date written as a Markdown link can be edited from the menu | pass; known failure BUG-C4 |
| C47 | cards | Markdown rendering in cards | headings, bold, code, lists, embeds, images in card text | rendered in card | - | C47 renders Markdown in a card | pass |
| C48 | cards | Open internal link | click (Mod-click, middle-click) a `[[link]]` or date link in a card | note opens (new pane with modifier) | - | C48 opens a link in the same tab, or a new one with Mod or middle click; C48 opens the daily note of a clicked date link | pass |
| C49 | cards | Unresolved link style | card linking a missing note | `is-unresolved` class | - | C49 marks a link to a missing note as unresolved | pass |
| C50 | cards | Internal link context menu | right-click a link in a card | Obsidian link menu, not the card menu | - | C50 shows Obsidian's link menu on a right-click on a link | pass |
| C51 | cards | Link hover preview | hover an internal link | `hover-link` workspace event (spy on it) | - | C51 asks for a hover preview of a link | pass |
| C52 | cards | External link click and menu | click / right-click an http link | `window.open` called (stub it); external link menu | - | C52 opens an external link and shows its menu | pass |
| C53 | cards | Link suggestions in card editor | type `[[` in the editor, pick a note | link inserted; picking does not close the add form | - | C53 completes a [[ link in the add form and keeps the form open | pass |
| C54 | cards | Rename of linked note | rename a note that a card links to | board file and card show the new name (Obsidian updates it) | - | C54 follows the rename of a linked note | pass |
| C55 | cards | Drag card within a list | pointer drag (helpers/dnd.ts) | new order in file | - | C55 reorders cards within a list | pass |
| C56 | cards | Drag card to another list | pointer drag | moved; also onto an empty list | - | C56 moves a card to another list, and onto an empty one | pass |
| C57 | cards | Drag into/out of a Complete list | pointer drag | checked on the way in, unchecked on the way out | - | C57 checks a card dragged into a Complete list and unchecks it on the way out | pass |
| C58 | cards | Drag onto a collapsed list | drag a card onto a collapsed list | appended at the top of that list | - | C58 puts a card dropped on a collapsed list at its top | pass |
| C59 | cards | Drag clears the sort marker | sort a list, drag a card into it, sort again | sort direction starts ascending again | - | C59 forgets how a list was sorted when a card is dragged into it | pass |
| C60 | cards | Drag auto-scroll | drag a card to the edge of a long list or wide board | list/board scrolls | - | C60 scrolls a long list while a card is held at its bottom edge; C60 scrolls a wide board while a card is held at its right edge | pass |
| C61 | cards | Drag card between two boards | two boards side by side, drag across | removed from one file, added to the other; position per `new-card-insertion-method` | - | C61 moves a card to where it is dropped on another board; C61 appends a card dropped on a collapsed list of another board; C61 prepends a card dropped on a collapsed list of another board | pass |
| C62 | cards | Drop text or a URL | synthetic HTML5 `DragEvent` (`view: window`) with text/plain, text/uri-list or text/html on a list | new card(s); HTML converted to Markdown | - | C62 makes a card of dropped plain text; C62 makes a card of dropped several lines of text; C62 makes a card of dropped a URL; C62 makes a card of dropped HTML | pass |
| C63 | cards | Drop a note, several notes, a folder or a link | drag from file explorer / a link (set `app.dragManager.draggable`, synthetic drop) | one card per file as a link; link keeps alias | - | C63 links a note when dropped; C63 links several notes when dropped; C63 links the notes of a folder, not of its subfolders, when dropped; C63 links a link with its alias when dropped; C63 links a link to a missing note when dropped | pass |
| C64 | cards | Drop OS files | synthetic drop with `DataTransfer` files (a real Finder drag is impossible) | attachment created; card links it | - | C64 saves dropped files as attachments and links them | pass |
| C65 | cards | Drag over "Add a card" opens the form | dragover on the button or header icon | form opens | - | C65 opens the add form when something is dragged over the button; C65 opens the add form when something is dragged over the header icon | pass |
| C66 | cards | Drop into a Complete list | synthetic drop | card saved checked (Tasks done date with Tasks) | - | C66 checks a card dropped into a Complete list; C66 adds the done date of Tasks to a card dropped into a Complete list | pass |
| C67 | cards | Paste into a card editor | paste event in the editor | Obsidian editor default only: the plugin passes no paste handler | - | C67 pastes text into a card editor | pass |
| C68 | cards | Plugin clipboard handling of files and images | `handleElectronPaste`, `getFileListFromClipboard`, Shift for plain text in `components/Item/helpers.ts` | none: only reachable from drop, never from paste (dead code) | - |  | not testable: unreachable from the UI (`onPaste` is never passed to `MarkdownEditor`) |
| C69 | cards | Mobile: Submit button and toolbar | mobile editor | Submit saves; Enter adds a line | - | mobile.e2e.ts: adds a card with Submit; Enter adds a line; edits a card with Submit | pass |

## Area: boards (64 rows)

Spec `e2e/specs/desktop/boards.e2e.ts`, fixtures `e2e/vault/boards/`.

| Id | Area | Feature | Trigger | Observable | Needs | Test | Status |
|---|---|---|---|---|---|---|---|
| B01 | boards | Create board: command | command `create-new-kanban-board` | `Untitled Kanban.md` with `kanban-plugin: board`, opens as board | - | creates a board from the command | pass |
| B02 | boards | Create board: ribbon | ribbon icon "Create new board" | same | - | creates a board from the ribbon | pass |
| B03 | boards | Create board: folder menu | `file-menu` on a folder > "New kanban board" | file created in that folder | - | creates a board in a folder from its menu | pass |
| B04 | boards | Convert empty note | command `convert-to-kanban` (offered only for an empty note) | frontmatter written; board view; unavailable otherwise | - | converts an empty note, and only an empty one | pass |
| B05 | boards | Boards open as board view | open a file with `kanban-plugin` frontmatter | view type `kanbanksy` | - | opens a board as a board from the file explorer | pass |
| B06 | boards | Legacy `basic` format | frontmatter `kanban-plugin: basic` | opens as board | - | opens the legacy basic format and saves it as board | pass |
| B07 | boards | Toggle board/markdown | command `toggle-kanban-view` | switches both ways; only for boards | - | toggles between board and markdown, on boards only | pass |
| B08 | boards | Open as markdown: header button | header "Open as markdown" | markdown editor; stays markdown while open | - | the header button opens markdown, and the file stays markdown | pass |
| B09 | boards | Open as markdown: pane menu | "More options" menu of the tab > "Open as markdown" (also "Open board settings", "Archive completed cards") | each item works | - | the pane menu opens settings, archives and opens markdown | pass |
| B10 | boards | Open as kanban board: menus | file-menu in a markdown tab, or explorer menu of a board > "Open as kanban board" | board view | - | opens markdown as a board from the tab menus | pass |
| B11 | boards | Reopen after markdown mode | close the tab, open the file again | board view again | - | opens as a board again after its tab is closed | pass |
| B12 | boards | Editing in markdown shows on the board | edit the file in markdown, switch back; or edit while board open in another pane | board updates | - | shows what was typed in markdown when switched back; updates an open board while another pane edits the markdown | pass |
| B13 | boards | Removing the frontmatter key | file changes so it is no longer a board | tab switches to markdown | - | switches to markdown when the frontmatter key goes | pass |
| B14 | boards | External change while open | write the file (sync) | board re-renders with new cards | - | re-renders when the file is written by something else | pass |
| B15 | boards | Same board in two panes | split, edit in one | both update; one save | - | keeps two panes of one board together with one save | pass |
| B16 | boards | Rename or move the board file | rename in vault | board stays open and keeps saving to the new path | - | keeps saving after the file is renamed and moved | pass |
| B17 | boards | Popout window | move the board to a new window | renders and saves there | - | renders and saves in a popout window | pass |
| B18 | boards | Empty read blocks saving | file reads as empty | error "This file reads as empty"; nothing written; recovers when content arrives | - | writes nothing while the file reads as empty, then recovers | pass |
| B19 | boards | Parse error view | broken frontmatter or settings JSON | "Error:" with message; file untouched | - | shows an error for broken settings and leaves the file alone; shows an error for frontmatter broken while open | pass |
| B20 | boards | Refresh when app becomes visible | dispatch `visibilitychange` / reload layout | blank board redrawn | - | draws a blank board again when the app becomes visible | pass |
| B21 | boards | Disable the plugin | disable with boards open | tabs switch to markdown; no DOM left | - | leaves markdown tabs and no board DOM when disabled | pass |
| B22 | boards | Text the board does not show is kept | a note above the first list, then any change | the board is shown with a banner and is not saved; Open as markdown works | - | T9: a board with a note above the first list is shown, not saved, and opens as markdown (primitives.e2e.ts) | pass |
| B22b | boards | A board with text it does not show is not saved (mobile) | open a board with a note above the first list on mobile | banner shown, file unchanged | - | T9: shows a board that has text it does not show, and does not save it (mobile.e2e.ts) | pass |
| B23 | boards | Ordinary board survives a change byte for byte | any change on a board with blockids, `%%` comments, `<br>`, tags, dates, links | only the changed line differs (unit tests in test/roundTrip.test.ts cover the parser) | - | changes only the line that was changed (a `<br>` is also rewritten, as roundTrip.test.ts expects) | pass |
| B24 | boards | `cssclasses` frontmatter | `cssclasses:` / `cssclass:` on the board | classes on `.kanban-plugin` | - | puts the cssclasses / cssclass of the file on the board | pass |
| B25 | boards | Add list: header button | header "Add a list" | list form; new `## name` in file; board scrolls to it | - | adds a list from the header button and scrolls to it | pass |
| B26 | boards | Add list: command | command `add-kanban-lane` | same form | - | adds a list from the command | pass |
| B27 | boards | Add list form shows on an empty board | open a board with no lists | form open and cannot be dismissed | - | keeps the add list form open on a board with no lists | pass |
| B28 | boards | Add list form: buttons and keys | "Add list", "Done", Enter, Escape, click outside; adding several in a row | as labelled | - | adds several lists with Enter and the button, and closes | pass |
| B29 | boards | Add list marked complete | toggle "Mark cards in this list as complete" in the form | `**Complete**` under the heading | - | BUG-B5: the add list form marks the new list complete | known failure BUG-B5 |
| B30 | boards | List with a card limit | title `Name (3)` | count `n/3`; `wip-exceeded` when over | - | counts cards against the limit of a list | pass |
| B31 | boards | Edit list title | double-click header, or menu "Edit list"; Enter / Escape / "Close" x | heading changed or not | - | renames a list by double-click and Enter, not by Escape or x; BUG-B4: a title closed with x is not applied by the next edit | pass; known failure BUG-B4 |
| B32 | boards | Toggle Complete on an existing list | list in edit mode: checkbox | `**Complete**` added/removed; cards not re-checked | - | marks a list complete and unmarks it without touching cards | pass |
| B33 | boards | Collapse / expand a list | chevron in header | `collapse-horizontal`; `list-collapse` in settings block; survives reopen | - | collapses and expands a list, and remembers it | pass |
| B34 | boards | Drag a list | drag the grip (helpers/dnd.ts dragList) | headings reordered; `list-collapse` follows | - | drags a list, and the collapsed state goes with it; BUG-B2: a collapsed list stays collapsed when dragged | pass; known failure BUG-B2 |
| B35 | boards | Drag a list to another board | two boards side by side | moved between files | - | drags a list to another board | pass |
| B36 | boards | Archive cards of a list | list menu > "Archive cards" > "Yes, archive cards" / "Cancel" | cards to archive, list stays; empty list needs no confirm | - | archives the cards of a list after confirming | pass |
| B37 | boards | Insert list before / after | list menu > "Insert list before" / "Insert list after" | empty list in edit mode at that place | - | insert list before / after adds an empty list there, which can be named; BUG-B3: ... opens the new list for editing | pass; known failure BUG-B3 |
| B38 | boards | Archive list | list menu > "Archive list" > "Yes, archive list" | heading removed, cards archived | - | archives a list after confirming | pass |
| B39 | boards | Delete list | list menu > "Delete list" > "Yes, delete list" | heading and cards removed | - | deletes a list and its cards after confirming | pass |
| B40 | boards | Sort by card text | list menu > "Sort by" > "Sort by card text", twice | ascending then descending | - | sorts by card text, then the other way | pass |
| B41 | boards | Sort by date | "Sort by date" (only when a card has a date) | by date/time, undated last; reverses | - | sorts by date and time, undated last, then the other way; offers date and tag sorting only when a card has them | pass |
| B42 | boards | Sort by tags | "Sort by tags" (only with tags) | by `tag-sort` order then name; reverses | - | sorts by the tag order, then by name, then the other way | pass |
| B43 | boards | Sort by inline/task field | "Sort by <field>" for Dataview or Tasks fields in the list | sorted by value; reverses | dataview, tasks | sorts by a Dataview field and a Tasks field | pass |
| B44 | boards | View as board/table/list: commands | commands `view-board`, `view-table`, `view-list` | layout changes; frontmatter `kanban-plugin:` updated | - | switches view from the commands | pass |
| B45 | boards | View menu in the header | header "Board view" > "View as board", "View as table", "View as list" | same; current one checked | - | switches view from the header menu, with the current one checked | pass |
| B46 | boards | List view | `kanban-plugin: list` | lists stacked (`__vertical`); collapse vertical; drag works | - | stacks the lists in list view; collapsing and dragging work | pass |
| B47 | boards | Table view columns | `kanban-plugin: table` | Card and List columns; Date, Tags, inline and linked metadata columns when moved out of the body | - | shows columns for dates, tags, inline and linked metadata (inline columns need dataview) | pass |
| B48 | boards | Table sort | click a column header (asc/desc/off) | rows reorder; file unchanged | - | sorts the table up, down and off without writing | pass |
| B49 | boards | Table column resize | drag a column edge; double-click resets | `table-sizing` saved | - | saves a dragged column width, and double-click resets it | pass |
| B50 | boards | Table: move card to another list | icon in the List cell > pick list | card moves | - | moves a card to another list from the List cell (does not check it, like C24) | pass |
| B51 | boards | Table: card menu, edit, checkbox | right-click / double-click / checkbox in Card cell | same effects as board view | - | has the card menu, editing and checkbox in the Card cell | pass |
| B52 | boards | Table: change date and time | click them in the Date column | file updated | - | changes the date and time from the Date column | pass |
| B53 | boards | Open search | header "Search...", or Mod+F (`editor:open-search` through the command patch) | search box focused; button toggles | - | opens from the header button, which also closes it; opens with Mod+F | pass |
| B54 | boards | Filter cards | type (250 ms debounce) | non-matching cards hidden, lists without matches collapsed, matches highlighted; add forms hidden; file unchanged | - | filters cards, collapses lists without matches and highlights | pass |
| B55 | boards | Search dates, tags and linked metadata | query a date, `#tag`, or metadata value | matching cards shown | - | finds cards by date, tag and linked metadata | pass |
| B56 | boards | Close search | Escape or the x button | all cards back | - | closes with Escape and with the x | pass |
| B57 | boards | Search in table view | same box | rows filtered, cells marked | - | filters the rows of the table and marks cells | pass |
| B58 | boards | Header buttons present | open a board (not on phones) | settings, view, search, markdown, archive, add list; each hidden by its `show-*` setting (see settings area) | - | has the six buttons in the header | pass |
| B59 | boards | Archive completed: header button | header "Archive completed cards" | checked cards and all cards of Complete lists move to the archive, no confirm | - | archives completed cards from the header, without asking | pass |
| B60 | boards | Archive completed: command | command `archive-completed-cards` | same | - | archives completed cards from the command | pass |
| B61 | boards | Open board settings: header, command, menu | header gear, command `open-board-settings`, pane menu | settings dialog titled with the file name | - | opens the board settings three ways | pass |
| B62 | boards | Commands unavailable off a board | run board commands on a markdown note | not offered | - | offers board commands on a board only | pass |
| B63 | boards | Previous / next daily note on a daily board | `daily-notes:goto-prev` / `goto-next` while a board named by date is open | neighbouring daily note opens | daily-notes | daily-notes:goto-prev / goto-next opens the neighbouring daily note of a board | pass |
| B64 | boards | Mobile file menu | mobile: "Add a list", "Archive completed cards" (listed more than once, BUG-B1), view items, settings | each works | - | mobile.e2e.ts: adds a list / archives completed cards / switches view / opens the board settings from the file menu; BUG-B1: the file menu lists each item once | pass; known failure BUG-B1 |

## Area: settings (61 rows)

Spec `e2e/specs/desktop/settings.e2e.ts`, fixtures `e2e/vault/settings/`.

| Id | Area | Feature | Trigger | Observable | Needs | Test | Status |
|---|---|---|---|---|---|---|---|
| S01 | settings | Global settings tab | Settings > Kanbanksy: change any setting | stored in plugin `data.json`; open boards re-render | - | S01 a change in the settings tab goes to data.json and re-renders every open board; S01 keeps both of two global settings changed within a second | pass |
| S02 | settings | Per-board settings dialog | board settings dialog | written to the `%% kanban:settings` block of that board only | - | S02 the board dialog writes to the settings block of that board only; S02 a change in the board dialog keeps cards that arrived while it was open; S02 a change in the board dialog keeps a setting that arrived while it was open; S02 keeps both of two board settings changed within a second | pass |
| S03 | settings | Board setting overrides global | set both differently | board value wins | - | S03 a board toggle overrides the global one; S03 a board dropdown overrides the global one; BUG-S1: a board label overrides a global one for the same key | pass; known failure BUG-S1 |
| S04 | settings | Reset to default | rotate icon beside a toggle or dropdown | key removed; global/default applies | - | S04 reset on a board toggle removes its key, and the global value applies; S04 reset in the settings tab removes the key from data.json; S04 reset on a dropdown removes its key, and the global value applies; S04 reset shows every header button toggle on again; S04 reset shows "Move dates" off again; S04 reset shows "Move task data" off again | pass |
| S05 | settings | Settings in frontmatter | a known setting key in the board frontmatter | applied; moved to the settings block on save | - | S05 applies a setting from the frontmatter and moves it to the settings block | pass |
| S06 | settings | Settings changed by sync | file changes a setting while open | board re-renders (see T12 for cards arriving with it) | - | S06 re-renders when sync changes a setting; BUG-S9: a setting that sync removes stays removed; S06 keeps a card that sync brings together with a setting | pass; known failure BUG-S9 |
| S07 | settings | Board format (`kanban-plugin`) | view commands (Board format) | `board`/`table`/`list`; no dialog control, set by the view commands | - | S07 the view commands write the board format | pass |
| S08 | settings | Collapsed lists (`list-collapse`) | list chevron (Collapsed lists) | array of booleans, no dialog control | - | S08 the list chevron saves which lists are collapsed, and reopening keeps it | pass |
| S09 | settings | Column widths (`table-sizing`) | table resize (Column widths) | map of column widths, no dialog control | - | S09 dragging a table column edge saves the column width | pass |
| S10 | settings | Display card checkbox (`show-checkboxes`) | global settings tab and board dialog: "Display card checkbox" | checkbox on every card | - | S10 "Display card checkbox" in the settings tab and on a board | pass |
| S11 | settings | New line trigger (`new-line-trigger`) | global settings tab and board dialog: "New line trigger" | Enter vs Shift+Enter swaps in card and list editors | - | S11 "New line trigger" from the settings tab swaps Enter and Shift+Enter; S11 "New line trigger" from the board dialog swaps Enter and Shift+Enter; S11 by default Enter submits a card and a list | pass |
| S12 | settings | Prepend / append new cards (`new-card-insertion-method`) | global settings tab and board dialog: "Prepend / append new cards" | Prepend, Prepend (compact), Append: where new cards go | - | S12 "append" from the settings tab places new cards and the add button; S12 "prepend" from the settings tab places new cards and the add button; S12 "prepend-compact" from the settings tab places new cards and the add button; S12 "Prepend / append new cards" on a board | pass |
| S13 | settings | Hide card counts in list titles (`hide-card-count`) | global settings tab and board dialog: "Hide card counts in list titles" | no count in headers | - | S13 "Hide card counts in list titles" in the settings tab and on a board | pass |
| S14 | settings | List width (`lane-width`) | global settings tab and board dialog: "List width" | list width in px; invalid input marked and unset | - | S14 "List width" in the settings tab and on a board; S14 an invalid list width is marked, and the key is removed | pass |
| S15 | settings | Expand lists to full width in list view (`full-list-lane-width`) | global settings tab and board dialog: "Expand lists to full width in list view" | 100% width in list view only | - | S15 "Expand lists to full width in list view" from the settings tab applies in list view only; S15 "Expand lists to full width in list view" from the board dialog applies in list view only | pass |
| S16 | settings | Maximum number of archived cards (`max-archive-size`) | global settings tab and board dialog: "Maximum number of archived cards" | oldest archived cards dropped; -1 unlimited | - | S16 a board limit drops the oldest archived cards; S16 a global limit trims open boards, and no limit keeps everything; S16 the limit keeps the cards a list has just archived; S16 the limit keeps the cards of a list that has just been archived; S16 a board can set -1 to lift a global limit; S16 a limit of 0 keeps no archived cards | pass |
| S17 | settings | Note template (`new-note-template`) | global settings tab and board dialog: "Note template" | template text in "New note from card" notes (no template plugin, core Templates, Templater) | templates, templater | S17 "Note template" with no template plugin: global, then the board over it; S17 "Note template" is run by core Templates; S17 "Note template" is run by Templater | pass |
| S18 | settings | Note folder (`new-note-folder`) | global settings tab and board dialog: "Note folder" | new notes go there; default follows the vault setting | - | S18 "Note folder" in the settings tab and on a board; S18 without a note folder, new notes follow the vault setting | pass |
| S19 | settings | Template folder limits the template list | Templates/Templater folder set; warning when neither is on | dropdown choices and "No template plugins are currently enabled." | templates, templater | S19 the template list holds the files of the Templates folder; S19 without a template plugin it lists every file and says so; BUG-S10: the Templater folder limits the template list | pass; known failure BUG-S10 |
| S20 | settings | Move tags to card footer (`move-tags`) | global settings tab and board dialog: "Move tags to card footer" | tags removed from body and shown below (`__item-tags`) | - | S20 "Move tags to card footer" in the settings tab and on a board | pass |
| S21 | settings | Tag click action (`tag-action`) | global settings tab and board dialog: "Tag click action" | click a tag (body or footer): board search vs Obsidian search (default) | - | S21 a tag in the card body opens Obsidian search by default; S21 "Tag click action" set to board search on a board, for a tag in the card body; S21 a tag in the card footer opens Obsidian search by default; S21 "Tag click action" set to board search in the settings tab, for a tag in the card footer | pass |
| S22 | settings | Tag sort order (`tag-sort`) | global settings tab and board dialog: "Tag sort order" | used by list and table tag sorting | - | S22 "Tag sort order" from a board decides the list sort by tags; S22 "Tag sort order" from the settings tab decides the table sort by tags | pass |
| S23 | settings | Tag sort editor | "Add tag" / Enter / Escape, delete, drag to rearrange in settings | list saved in that order | - | S23 the tag sort editor adds, clears, deletes and reorders tags | pass |
| S24 | settings | Tag colors (`tag-colors`) | global settings tab and board dialog: "Tag colors" | CSS variables on tags in body and footer | - | S24 "Tag colors" from the settings tab colour tags in the body and the footer; S24 "Tag colors" from the board dialog colour tags in the body and the footer | pass |
| S25 | settings | Tag color editor | "Add tag color", tag input, colour pickers, delete | entries saved; default colours | - | S25 the tag colour editor saves new entries without colours and deletes them; BUG-S5: a six digit hex colour can be typed into a colour box | pass; known failure BUG-S5 |
| S26 | settings | Tag classes on cards | card with tags | `has-tag-<name>` classes | - | S26 cards get a class for each tag | pass |
| S27 | settings | Move dates to card footer (`move-dates`) | global settings tab and board dialog: "Move dates to card footer" | date removed from body, shown below; file text unchanged | - | S27 "Move dates to card footer" in the settings tab and on a board | pass |
| S28 | settings | Date trigger (`date-trigger`) | global settings tab and board dialog: "Date trigger" | custom trigger used by parsing, suggest, menus | - | S28 "Date trigger" from the settings tab is used to read and write dates; S28 "Date trigger" from the board dialog is used to read and write dates | pass |
| S29 | settings | Time trigger (`time-trigger`) | global settings tab and board dialog: "Time trigger" | same for times | - | S29 "Time trigger" from the settings tab is used to read and write times; S29 "Time trigger" from the board dialog is used to read and write times | pass |
| S30 | settings | Date format (`date-format`) | global settings tab and board dialog: "Date format" | format written and parsed; default from Daily notes / Templates / `YYYY-MM-DD` | daily-notes, templates | S30 "Date format" from the settings tab is used to read and write dates; S30 "Date format" from the board dialog is used to read and write dates; BUG-S8: a board "Date format" change shows in its dates; S30 the default date format comes from Daily notes; S30 the default date format comes from Templates | pass; known failure BUG-S8 |
| S31 | settings | Time format (`time-format`) | global settings tab and board dialog: "Time format" | format written and parsed; default from Templates or `HH:mm` | templates | S31 "Time format" from the settings tab is used to read and write times; S31 "Time format" from the board dialog is used to read and write times; S31 the default time format comes from Templates | pass |
| S32 | settings | Date display format (`date-display-format`) | global settings tab and board dialog: "Date display format" | shown format only | - | S32 "Date display format" from the settings tab changes what is shown, not the file; S32 "Date display format" on a board changes the date in the footer; BUG-S6: a board display format applies to a date in the card body | pass; known failure BUG-S6 |
| S33 | settings | Date and time shown for linked metadata | metadata value with a time of day (`date-time-display-format`, derived, no control) | date plus time format | - | S33 a linked date with a time of day shows the time too | pass |
| S34 | settings | Show relative date (`show-relative-date`) | global settings tab and board dialog: "Show relative date" | "today", "yesterday", "tomorrow", "in N days" (depends on the clock) | - | S34 "Show relative date" from the settings tab; S34 "Show relative date" from the board dialog | pass |
| S35 | settings | Link dates to daily notes (`link-date-to-daily-note`) | global settings tab and board dialog: "Link dates to daily notes" | dates written and shown as links | daily-notes | S35 "Link dates to daily notes" from the settings tab writes and shows dates as links; S35 "Link dates to daily notes" from the board dialog writes and shows dates as links; S35 linked dates are markdown links when the vault uses them; BUG-S7: "Edit date" works on a date written before linking was on | pass; known failure BUG-S7 |
| S36 | settings | Display date colors (`date-colors`) | global settings tab and board dialog: "Display date colors" | colour on matching dates in body, footer, table and metadata (depends on the clock) | - | S36 "Display date colors" from the settings tab colour body and footer dates; S36 "Display date colors" from the board dialog colour body and footer dates; S36 date colours reach the table and linked metadata | pass |
| S37 | settings | Date color rules editor | "Add date color": today / before now / after now / between (hours, days, weeks, months), colours, delete | rules saved; today wins over ranges | - | S37 the rules editor: today wins over ranges, and rules can be deleted; S37 a range in hours before now; S37 a range in weeks before now; S37 a range in months before now | pass |
| S38 | settings | Date state classes | card dated past / today / future (depends on the clock) | `is-past`, `is-today`, `is-future` | - | S38 cards are classed as past, today or future | pass |
| S39 | settings | Add date and time to archived cards (`archive-with-date`) | global settings tab and board dialog: "Add date and time to archived cards" | archive line gets a stamp, via every archive route (depends on the clock) | - | S39 "Add date and time to archived cards" from the settings tab; S39 "Add date and time to archived cards" from the board dialog; S39 cards archived through the button on a card in a Complete list are stamped; S39 cards archived through "Archive completed cards" are stamped; S39 cards archived through the list menu "Archive cards" are stamped; S39 cards archived through the list menu "Archive list" are stamped | pass |
| S40 | settings | Add archive date/time after card title (`append-archive-date`) | global settings tab and board dialog: "Add archive date/time after card title" | stamp after the title | - | S40 "Add archive date/time after card title" from the settings tab; S40 "Add archive date/time after card title" from the board dialog | pass |
| S41 | settings | Archive date/time separator (`archive-date-separator`) | global settings tab and board dialog: "Archive date/time separator" | separator between stamp and title | - | S41 "Archive date/time separator" from the settings tab; S41 "Archive date/time separator" from the board dialog | pass |
| S42 | settings | Archive date/time format (`archive-date-format`) | global settings tab and board dialog: "Archive date/time format" | stamp format; default date + time format | - | S42 "Archive date/time format" from the settings tab; S42 "Archive date/time format" from the board dialog; S42 the default stamp uses the date and time formats | pass |
| S43 | settings | Calendar: first day of week (`date-picker-week-start`) | global settings tab and board dialog: "Calendar: first day of week" | first column of the date picker | - | S43 "Calendar: first day of week" in the settings tab and on a board; S43 a board can start the week on Sunday over a global Monday | pass |
| S44 | settings | Inline metadata position (`inline-metadata-position`) | global settings tab and board dialog: "Inline metadata position" | Card body / Card footer / merged metadata table | dataview | S44 "Inline metadata position" from the settings tab: body, footer or table; S44 "Inline metadata position" from the board dialog: body, footer or table | pass |
| S45 | settings | Inline fields rendering | `[key:: value]`, `(key:: value)`, dates, links, arrays as values | footer or table shows key and value; Tasks and Dataview fields told apart | dataview, tasks | S45 inline fields: keys, values, dates, links and lists, apart from task data; BUG-S11: a link in an inline field is shown as a link | pass; known failure BUG-S11 |
| S46 | settings | Move task data to card footer (`move-task-metadata`) | global settings tab and board dialog: "Move task data to card footer" | Tasks emoji (priority, start, created, scheduled, due, done, cancelled, recurrence, id, depends on) shown below | tasks | S46 "Move task data to card footer" from the settings tab moves every kind of Tasks data; S46 "Move task data to card footer" from the board dialog moves every kind of Tasks data | pass |
| S47 | settings | Linked page metadata keys (`metadata-keys`) | global settings tab and board dialog: "Linked page metadata keys" | table under the card from the first linked note's frontmatter (wikilink or markdown link); global and board keys combined | - | BUG-S1: a board label overrides a global one for the same key; S47 "Linked page metadata keys" from the settings tab show a table under linking cards; S47 "Linked page metadata keys" from the board dialog show a table under linking cards; S47 global and board keys are both shown | pass; known failure BUG-S1 |
| S48 | settings | Linked metadata key editor | "Add key" / Enter / Escape, label, hide label, contains markdown, delete, drag | saved and applied to the table | - | S48 the key editor: add, clear, label, hide label, markdown, reorder, delete | pass |
| S49 | settings | Linked metadata value types | dates, links, lists, nested `a.b`, `tags` | each rendered; tags clickable and coloured | - | S49 linked values: dates, links, lists, nested keys and tags | pass |
| S50 | settings | Linked metadata from Dataview | inline field in the linked note | shown | dataview | S50 shows an inline field of the linked note through Dataview | pass |
| S51 | settings | Linked metadata updates | edit the linked note's frontmatter | card updates (2 s debounce) | - | S51 updates the card when the linked note changes; S51 drops a value that was removed from the linked note | pass |
| S52 | settings | Header button: Add a list (`show-add-list`) | global settings tab and board dialog: "Header button: Add a list" | header button shown/hidden | - | S52 header button "Add a list": settings tab, then the board over it | pass |
| S53 | settings | Header button: Archive completed cards (`show-archive-all`) | global settings tab and board dialog: "Header button: Archive completed cards" | header button shown/hidden | - | S53 header button "Archive completed cards": settings tab, then the board over it | pass |
| S54 | settings | Header button: Open as markdown (`show-view-as-markdown`) | global settings tab and board dialog: "Header button: Open as markdown" | header button shown/hidden | - | S54 header button "Open as markdown": settings tab, then the board over it | pass |
| S55 | settings | Header button: Open board settings (`show-board-settings`) | global settings tab and board dialog: "Header button: Open board settings" | header button shown/hidden | - | S55 header button "Open board settings": settings tab, then the board over it | pass |
| S56 | settings | Header button: Search (`show-search`) | global settings tab and board dialog: "Header button: Search" | header button shown/hidden | - | S56 header button "Search...": settings tab, then the board over it | pass |
| S57 | settings | Header button: Board view (`show-set-view`) | global settings tab and board dialog: "Header button: Board view" | header button shown/hidden | - | S57 header button "Board view": settings tab, then the board over it | pass |
| S58 | settings | Archive heading and Complete marker | board with `***` `## Archive` and `**Complete**` | read as archive and complete list; read in every language, written in English (unit tests) | - | S58 reads the archive heading and the Complete marker | pass |
| S59 | settings | Translated UI | other app languages | locale strings | - |  | not tested: the suite runs English; T10 covers the file markers in unit tests |
| S60 | settings | IME composition in settings inputs | compose text in the add-tag / add-key inputs | Enter during composition does not add | - |  | not testable: WebDriver cannot drive an input method |
| S61 | settings | Right-to-left column resize | app `rightToLeft` | resize direction flips | - | S61 right-to-left flips the direction of column resizing | pass |

## Bugs found while building this list

Not fixed. "Seen" was run in the sandbox; "code" is from reading the source.

| Bug | Where | Evidence | Rows |
|---|---|---|---|
| Two settings changed in the board dialog within 1 s: only the last is kept | `Settings.ts` `applySettingsUpdate` clears the earlier timer | seen | S02 |
| Cards that change while the settings dialog is open are reverted by the next setting change (the dialog keeps the board it opened with) | `KanbanView.getBoardSettings` | seen | S06 |
| "Reset to default" on a header-button toggle shows it off although the default is on; the same for inverted defaults on "Move dates"/"Move task data" (shows on) | `Settings.ts` | code | S04 |
| Text the board does not show is deleted on save (T9) | parser | fixed (03d5327) | B22 |
| BUG-B1: the mobile file menu lists "Archive completed cards" three times and "Open board settings" twice | `main.ts` `registerEvents`, `KanbanView.onPaneMenu` | seen | B64 |
| BUG-B2: dragging a collapsed list collapses another list, when `list-collapse` is shorter than the drop position (collapse the first list of a new board, then drag it) | `DragDropApp.tsx` `handleDrop` splices a short array | seen | B34 |
| BUG-B3: "Insert list before/after" leaves an unnamed list that is not in edit mode | `LaneHeader.tsx` sets edit state `null`, which `isEditing` reads as not editing | seen | B37 |
| BUG-B4: a list title typed and closed with x is applied by the next edit that ends with Enter | `LaneTitle.tsx` keeps `titleRef` when the state becomes `null` | seen | B31 |
| BUG-B5: "Mark cards in this list as complete" in the add list form does nothing | `LaneForm.tsx` `createLane` is memoised without `shouldMarkAsComplete` | seen | B29 |
| BUG-S1: a board's label for a metadata key is ignored when the global settings list the same key | `getLinkedPageMetadata` keeps the first of global + board keys | seen | S03, S47 |
| BUG-S2: "Archive cards" on a list, with the archive at its limit, permanently deletes the cards just archived | `archiveLane` puts them first, then the limit keeps the last N | fixed (c894077) | S16 |
| BUG-S3: -1 typed in "Maximum number of archived cards" is marked invalid, so a board cannot lift a global limit | `Settings.ts` accepts digits only | fixed (c894077) | S16 |
| BUG-S4: an archive limit of 0 keeps every archived card | `slice(-0)` | fixed (c894077) | S16 |
| BUG-S5: a six digit hex colour cannot be typed into a colour box (the first three digits are taken and rewritten) | `TagColorSettings.tsx` `ColorPickerInput` | seen | S25 |
| BUG-S6: a board's "Date display format" does not reach dates in the card body | `date-display-format` is not in `shouldRefreshBoard` | seen | S32 |
| BUG-S7: "Edit date" on a `@{date}` written before "Link dates to daily notes" was on does nothing | card menu date picker | seen | S35 |
| BUG-S8: a board's "Date format" change does not reach the dates shown until the board is reopened | cause not confirmed | seen | S30 |
| BUG-S9: a setting that sync removes stays, and is written back on the next save | `helpers/patch.ts` `diffApply` removes array items only | seen | S06 |
| BUG-S10: the Templater folder does not limit the "Note template" list | `getTemplatePlugins` reads `template_folder`; Templater 2.27.0 saves `templates_folder` | seen | S19 |
| BUG-S11: links and quoted lists in inline fields show as source text in the card footer | `InlineMetadata.tsx` parses the value with Dataview but renders the unparsed one (code) | seen | S45 |

## Strings in `en.ts` that nothing uses

`Error: current file is not a Kanban board`, `Error: cannot create Kanban, the current note is not empty`,
`Something went wrong`, `You may wish to open as markdown and inspect or edit the file.`,
`Are you sure you want to archive all completed cards on this board?` (archive-all asks nothing),
`Invalid Kanban file: problems parsing frontmatter`, `I don't know how to interpret this line:`, `Save`,
`Add card`, `Add label`, `Enter list title...`, `Move list`, `Unable to find`, `Open in default app`.
