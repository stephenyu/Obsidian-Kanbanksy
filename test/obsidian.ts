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
}

export class Plugin extends Component {
  constructor(
    public app: any,
    public manifest: any
  ) {
    super();
  }
  unload() {}
}

export class TextFileView extends Component {
  app: any;
  file: any;
  data = '';
  containerEl = document.createElement('div');
  contentEl = Object.assign(document.createElement('div'), { on: () => {} });
  requestSave = () => {};

  constructor(public leaf: any) {
    super();
    this.app = leaf.app;
  }
  addAction() {
    return Object.assign(document.createElement('a'), { addClass: () => {} });
  }
}

export class TFile {
  path: string;
  basename: string;
}

export class MarkdownView {}
export class TFolder {}
export class Modal {}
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
