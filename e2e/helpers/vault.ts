// The vault: per-test reset, and reading what the plugin saved
import { browser } from '@wdio/globals';
import { strict as assert } from 'assert';
import { readFile, readdir, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { obsidianPage } from 'wdio-obsidian-service';

import { otherPlugins } from './plugins';
import { closeOverlays } from './ui';

export const fixtureDir = (area: string) =>
  fileURLToPath(new URL(`../vault/${area}`, import.meta.url));

/** The text of a fixture file, as it is in the repository */
export const fixture = (area: string, path: string) =>
  readFile(join(fixtureDir(area), path), 'utf8');

/** Read from disk, not from Obsidian's cache */
export const readVaultFile = async (path: string): Promise<string> =>
  await browser.executeObsidian(({ app }, path) => app.vault.adapter.read(path), path);

export const vaultFileExists = async (path: string): Promise<boolean> =>
  await browser.executeObsidian(({ app }, path) => app.vault.adapter.exists(path), path);

/** Every file in the vault outside the config folder, sorted */
export const listVaultFiles = (): Promise<string[]> =>
  browser.executeObsidian(({ app }) =>
    app.vault
      .getFiles()
      .map((f) => f.path)
      .sort()
  );

/** Changes a file the way sync or another editor would */
export const writeVaultFile = (path: string, content: string) => obsidianPage.write(path, content);

// Obsidian saves about 2 s after a change, and the settings dialog waits 1 s before that
const saveTimeout = 10 * 1000;

/**
 * Waits for the debounced save, then asserts the exact file. It polls, so use
 * expectUnchanged() to show that something does not get written.
 */
export async function expectFile(path: string, expected: string) {
  let actual = '';
  await browser
    .waitUntil(async () => (actual = await readVaultFile(path)) === expected, {
      timeout: saveTimeout,
      interval: 200,
    })
    .catch(() => {});
  assert.equal(actual, expected);
}

/**
 * Waits until the file differs from `before`, then returns it. For output with
 * random ids or the current time: assert on the result with a full-string regex.
 */
export async function waitForChange(path: string, before: string): Promise<string> {
  let actual = before;
  await browser
    .waitUntil(async () => (actual = await readVaultFile(path)) !== before, {
      timeout: saveTimeout,
      interval: 200,
    })
    .catch(() => {});
  assert.notEqual(actual, before, `${path} was not saved`);
  return actual;
}

/** Gives a pending save time to land, then asserts the file is as given */
export async function expectUnchanged(path: string, expected: string) {
  await browser.pause(3500);
  assert.equal(await readVaultFile(path), expected);
}

/** Refuse to run against anything but the sandboxed copy of a test vault */
export async function assertSandbox() {
  const vault = await browser.executeObsidian(({ app }) => (app.vault.adapter as any).basePath);
  assert.ok(
    (await realpath(vault)).startsWith(await realpath(tmpdir())),
    `${vault} is not a sandbox vault`
  );
}

interface FixtureFile {
  path: string;
  base64: string;
}

async function fixtureFiles(area: string, folder = ''): Promise<FixtureFile[]> {
  const files: FixtureFile[] = [];
  for (const entry of await readdir(join(fixtureDir(area), folder), { withFileTypes: true })) {
    const path = folder ? `${folder}/${entry.name}` : entry.name;
    if (entry.name.startsWith('.')) continue;
    if (entry.isDirectory()) files.push(...(await fixtureFiles(area, path)));
    else files.push({ path, base64: await readFile(join(fixtureDir(area), path), 'base64') });
  }
  return files;
}

// Not obsidianPage.resetVault(): in wdio-obsidian-service 3.5 it deletes the
// whole .obsidian folder, installed plugins included
async function replaceFiles(area: string) {
  await browser.executeObsidian(
    async ({ app, obsidian }, files) => {
      const wanted = new Map(files.map((f) => [f.path, f.base64]));
      const folders = new Set<string>();
      for (const { path } of files) {
        const parts = path.split('/').slice(0, -1);
        parts.forEach((_, i) => folders.add(parts.slice(0, i + 1).join('/')));
      }

      const clean = async (folder: any) => {
        for (const child of [...folder.children]) {
          if (child instanceof obsidian.TFolder) {
            await clean(child);
            if (!folders.has(child.path)) await app.vault.delete(child, true);
          } else if (!wanted.has(child.path)) {
            await app.vault.delete(child, true);
          }
        }
      };
      await clean(app.vault.getRoot());

      for (const folder of Array.from(folders).sort()) {
        if (!app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
      }
      for (const [path, base64] of wanted) {
        const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const file = app.vault.getAbstractFileByPath(path);
        if (!(file instanceof obsidian.TFile)) {
          await app.vault.createBinary(path, data.buffer);
          continue;
        }
        const current = new Uint8Array(await app.vault.adapter.readBinary(path));
        if (current.length !== data.length || current.some((byte, i) => byte !== data[i])) {
          await app.vault.modifyBinary(file, data.buffer);
        }
      }
    },
    await fixtureFiles(area)
  );
}

let corePlugins: string[] | undefined;

/**
 * Puts everything a test can change back: open tabs and dialogs, the files of
 * e2e/vault/<area>/ (and no others) at the vault root, the plugin's global
 * settings, the app config and the enabled plugins.
 */
export async function resetVault(area: string) {
  await closeOverlays();
  await browser.executeObsidian(async ({ app }) => {
    const leaves: any[] = [];
    app.workspace.iterateAllLeaves((leaf: any) => {
      if (
        leaf.getRoot() !== app.workspace.leftSplit &&
        leaf.getRoot() !== app.workspace.rightSplit
      ) {
        leaves.push(leaf);
      }
    });
    leaves.forEach((leaf) => leaf.detach());
    // Room for several lists, so drop targets are on screen
    (app.workspace as any).leftSplit.collapse();
    (app.workspace as any).rightSplit.collapse();
    (window as any).require('electron').remote.getCurrentWindow().setSize(1280, 900);
  });
  // A tiling window manager ignores setSize, and a short window clips menus, so
  // that clicks land on the wrong item
  await browser.waitUntil(() => browser.execute(() => window.innerHeight >= 800), {
    timeoutMsg: 'the window did not take the 1280x900 size the tests need',
  });
  // A board saves when its tab closes. Let that land before the files are replaced
  await browser.pause(300);

  corePlugins = await browser.executeObsidian(
    async ({ app }, initial, others) => {
      const a = app as any;
      for (const id of others) {
        if (a.plugins.enabledPlugins.has(id)) await a.plugins.disablePluginAndSave(id);
      }

      const internal = Object.values<any>(a.internalPlugins.plugins);
      const wanted = initial ?? internal.filter((p) => p.enabled).map((p) => p.instance.id);
      for (const p of internal) {
        const on = wanted.includes(p.instance.id);
        if (on && !p.enabled) await p.enable();
        if (!on && p.enabled) await p.disable();
        if (p.instance.id === 'daily-notes' || p.instance.id === 'templates') {
          p.instance.options = {};
        }
      }

      const config: Record<string, unknown> = {
        // Native menus cannot be driven by WebDriver
        nativeMenus: false,
        useMarkdownLinks: false,
        useTab: true,
        newLinkFormat: 'shortest',
        newFileLocation: 'root',
        attachmentFolderPath: '/',
        smartIndentList: true,
      };
      for (const [key, value] of Object.entries(config)) (app.vault as any).setConfig(key, value);

      const kanban = a.plugins.plugins.kanbanksy;
      kanban.settings = {};
      // The settings tab keeps its own reference to the settings object
      kanban.settingsTab.settingsManager.settings = kanban.settings;
      await kanban.saveSettings();
      kanban.kanbanFileModes = {};
      return wanted;
    },
    corePlugins ?? null,
    otherPlugins
  );

  await replaceFiles(area);

  // Links and linked page metadata need the cache
  await browser.waitUntil(() =>
    browser.executeObsidian(({ app }) =>
      app.vault.getMarkdownFiles().every((f) => !!app.metadataCache.getFileCache(f))
    )
  );
}
