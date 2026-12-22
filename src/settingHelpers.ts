import { App, ButtonComponent, FuzzySuggestModal, Setting, TFile, TFolder, Vault } from 'obsidian';

import { SettingsManager } from './Settings';
import { getTemplatePlugins } from './components/helpers';
import { t } from './lang/helpers';

export const defaultDateTrigger = '@';
export const defaultTimeTrigger = '@@';
export const defaultMetadataPosition = 'body';

export function getFolderPaths(app: App) {
  const paths: string[] = [];

  Vault.recurseChildren(app.vault.getRoot(), (f) => {
    if (f instanceof TFolder) paths.push(f.path);
  });

  return paths;
}

export function getTemplatePaths(app: App) {
  const { templateFolder } = getTemplatePlugins(app);
  const folder = templateFolder ? app.vault.getAbstractFileByPath(templateFolder) : null;
  const paths: string[] = [];

  Vault.recurseChildren(folder instanceof TFolder ? folder : app.vault.getRoot(), (f) => {
    if (f instanceof TFile) paths.push(f.path);
  });

  return paths;
}

export function getTemplateWarning(app: App) {
  const { templatesEnabled, templaterPlugin } = getTemplatePlugins(app);

  return templatesEnabled || templaterPlugin
    ? undefined
    : t('Note: No template plugins are currently enabled.');
}

class PathModal extends FuzzySuggestModal<string> {
  constructor(
    app: App,
    private paths: string[],
    private onChoose: (path: string) => void
  ) {
    super(app);
    this.setPlaceholder(t('Search...'));
  }

  getItems() {
    return this.paths;
  }

  getItemText(path: string) {
    return path;
  }

  onChooseItem(path: string) {
    this.onChoose(path);
  }
}

interface AddPathPickerParams {
  getPaths: (app: App) => string[];
  key: 'new-note-folder' | 'new-note-template';
  warningText?: string;
  local: boolean;
  placeholder: string;
  manager: SettingsManager;
}

export function addPathPicker({
  getPaths,
  key,
  warningText,
  local,
  placeholder,
  manager,
}: AddPathPickerParams) {
  return (setting: Setting) => {
    let button: ButtonComponent;

    const showValue = () => {
      const [value, globalValue] = manager.getSetting(key, local);
      const inherited = globalValue ? `${globalValue} (${t('default')})` : placeholder;
      button.setButtonText((value as string) || inherited);
    };

    setting
      .addButton((b) => {
        button = b;
        showValue();
        b.onClick(() => {
          new PathModal(manager.app, getPaths(manager.app), (path) => {
            manager.applySettingsUpdate({ [key]: { $set: path } });
            showValue();
          }).open();
        });
      })
      .addExtraButton((b) => {
        b.setIcon('lucide-rotate-ccw')
          .setTooltip(t('Reset to default'))
          .onClick(() => {
            manager.applySettingsUpdate({ $unset: [key] });
            showValue();
          });
      });

    if (warningText) {
      setting.descEl.createDiv({}, (div) => {
        div.createEl('strong', { text: warningText });
      });
    }
  };
}
