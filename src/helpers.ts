import { App, TFile, moment } from 'obsidian';

import { frontmatterKey } from './parsers/common';

// The Periodic Notes plugin takes over daily notes when its own are turned on
function getDailyNoteSettings(app: App): { format: string; folder: string } {
  const periodic = (app as any).plugins.getPlugin('periodic-notes')?.settings?.daily;
  const settings = periodic?.enabled
    ? periodic
    : (app as any).internalPlugins.getPluginById('daily-notes')?.instance?.options;

  return { format: settings?.format || 'YYYY-MM-DD', folder: settings?.folder?.trim() || '' };
}

function getDailyNoteDate(app: App, file: TFile) {
  const format = getDailyNoteSettings(app).format.split('/').pop();
  return moment(file.basename, format, true);
}

export function gotoNextDailyNote(app: App, file: TFile) {
  const date = getDailyNoteDate(app, file);

  if (!date.isValid()) {
    return;
  }

  const dailyNotePlugin = (app as any).internalPlugins.plugins['daily-notes'].instance;

  dailyNotePlugin.gotoNextExisting(date);
}

export function gotoPrevDailyNote(app: App, file: TFile) {
  const date = getDailyNoteDate(app, file);

  if (!date.isValid()) {
    return;
  }

  const dailyNotePlugin = (app as any).internalPlugins.plugins['daily-notes'].instance;

  dailyNotePlugin.gotoPreviousExisting(date);
}

export function buildLinkToDailyNote(app: App, dateStr: string) {
  const dailyNoteSettings = getDailyNoteSettings(app);
  const shouldUseMarkdownLinks = !!(app.vault as any).getConfig('useMarkdownLinks');

  if (shouldUseMarkdownLinks) {
    return `[${dateStr}](${
      dailyNoteSettings.folder ? `${encodeURIComponent(dailyNoteSettings.folder)}/` : ''
    }${encodeURIComponent(dateStr)}.md)`;
  }

  return `[[${dateStr}]]`;
}

export function hasFrontmatterKeyRaw(data: string) {
  if (!data) return false;

  const match = data.match(/---\s+([\w\W]+?)\s+---/);

  if (!match) {
    return false;
  }

  if (!match[1].contains(frontmatterKey)) {
    return false;
  }

  return true;
}

export function hasFrontmatterKey(file: TFile) {
  if (!file) return false;
  const cache = app.metadataCache.getFileCache(file);
  return !!cache?.frontmatter?.[frontmatterKey];
}

export function laneTitleWithMaxItems(title: string, maxItems?: number) {
  if (!maxItems) return title;
  return `${title} (${maxItems})`;
}
