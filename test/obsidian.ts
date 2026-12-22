// Just enough of the Obsidian API for the tests to load the plugin
import moment from 'moment';

export { moment };

export class Component {
  addChild<T>(child: T) {
    return child;
  }
  removeChild() {}
  register() {}
  registerEvent() {}
  registerDomEvent() {}
  onload() {}
  onunload() {}

  _loaded = false;
  // Unlike Obsidian's, doesn't call onload(): KanbanPlugin's needs far more of the app
  load() {
    this._loaded = true;
  }
  unload() {
    if (!this._loaded) return;
    this._loaded = false;
    this.onunload();
  }
}

export class Plugin extends Component {
  constructor(
    public app: any,
    public manifest: any
  ) {
    super();
  }
}

// The one region of base that text replaced
function change(base: string, text: string) {
  const max = Math.min(base.length, text.length);
  let start = 0;
  while (start < max && base[start] === text[start]) start++;
  let tail = 0;
  while (tail < max - start && base.at(-1 - tail) === text.at(-1 - tail)) tail++;

  return { start, end: base.length - tail, insert: text.slice(start, text.length - tail) };
}

// Obsidian merges with diff-match-patch. Enough for one edit on each side, apart from each other
function merge(base: string, mine: string, theirs: string) {
  const [first, second] = [change(base, mine), change(base, theirs)].sort(
    (a, b) => a.start - b.start
  );
  if (first.end > second.start) throw new Error('The stand-in cannot merge overlapping changes');

  return (
    base.slice(0, first.start) +
    first.insert +
    base.slice(first.end, second.start) +
    second.insert +
    base.slice(second.end)
  );
}

// The loading and saving logic follows TextFileView in Obsidian 1.15.1. requestSave()
// only marks the view as dirty: Obsidian saves 2s later, so tests call save() themselves
export abstract class TextFileView extends Component {
  app: any;
  file: any;
  data = '';
  lastSavedData: string | null = null;
  dirty = false;
  containerEl = document.createElement('div');
  contentEl = Object.assign(document.createElement('div'), { on: () => {} });
  requestSave = () => {
    this.dirty = true;
  };

  constructor(public leaf: any) {
    super();
    this.app = leaf.app;
  }
  addAction() {
    return Object.assign(document.createElement('a'), { addClass: () => {} });
  }

  abstract getViewData(): string;
  abstract setViewData(data: string, clear: boolean): void;
  abstract clear(): void;

  async onLoadFile(file: any) {
    await this.loadFileInternal(file, true);
  }
  async onUnloadFile(_file: any) {
    await this.save(true);
  }
  async onModify(file: any) {
    if (file === this.file) await this.loadFileInternal(file, false);
  }

  async save(clear?: boolean) {
    this.dirty = false;
    if (!this.file) return;

    const data = this.getViewData();
    if (this.lastSavedData !== data && this.lastSavedData !== null) {
      this.data = data;
      this.lastSavedData = data;
      await this.app.vault.modify(this.file, data);

      if (clear) {
        this.data = null;
        this.lastSavedData = null;
        this.clear();
      }
    }
  }

  async loadFileInternal(file: any, clear: boolean) {
    let data: string = await this.app.vault.read(file);
    const last = this.lastSavedData;
    this.lastSavedData = data;

    if (!clear && last) {
      if (last === data) return;

      if (this.dirty) {
        const mine = this.getViewData();
        if (mine === data) return;
        if (mine !== last) data = merge(last, mine, data);
      }
    }

    this.setData(data, clear);
  }

  setData(data: string, clear: boolean) {
    if (this.data === data && !clear) return;

    this.data = data;
    this.setViewData(data, clear);
  }
}

export class TFile {
  path: string;
  basename: string;
}

export class MarkdownView {}
export class TFolder {}
export class Modal {}
export class FuzzySuggestModal {}
export class PluginSettingTab {}
export class Setting {}
export class EditorSuggest {}
export class Menu {}
export class DropdownComponent {}
export class ToggleComponent {}
export class HoverPopover {}
export class Keymap {}
export class MarkdownRenderer {}
export class Vault {}

export const Platform = { isMobile: false, isPhone: false };

// Run straight away so tests don't have to wait
export function debounce<T extends (...args: any[]) => any>(fn: T) {
  return (...args: Parameters<T>) => {
    fn(...args);
  };
}

// Flat "key: value" frontmatter is all the fixtures use
export function parseYaml(yaml: string) {
  return Object.fromEntries(
    yaml
      .split('\n')
      .filter((line) => line.includes(':'))
      .map((line) => line.split(':').map((part) => part.trim()))
  );
}

export function stringifyYaml(value: Record<string, unknown>) {
  return Object.entries(value)
    .map(([k, v]) => `${k}: ${v}\n`)
    .join('');
}

export function getLinkpath(path: string) {
  return path;
}
export function parseLinktext(text: string) {
  return { path: text, subpath: '' };
}
export function htmlToMarkdown(html: string) {
  return html;
}
export function setIcon() {}
