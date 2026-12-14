import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// The Obsidian version the plugin is used with
const obsidianVersion = '1.15.1';

const otherPlugins = [
  { id: 'dataview', version: '0.5.68', enabled: false },
  { id: 'obsidian-tasks-plugin', version: '8.7.0', enabled: false },
  { id: 'templater-obsidian', version: '2.27.0', enabled: false },
];

const obsidian = (emulateMobile: boolean) => ({
  browserName: 'obsidian',
  'wdio:obsidianOptions': {
    appVersion: obsidianVersion,
    installerVersion: obsidianVersion,
    emulateMobile,
    // Installs the built main.js, manifest.json and styles.css. The others are
    // for desktop tests, which turn them on one at a time (e2e/helpers/plugins.ts)
    plugins: [path('..'), ...(emulateMobile ? [] : otherPlugins)],
    // Copied to a temporary directory, so tests never write to the fixture
    vault: path('./vault'),
  },
});

export const config: WebdriverIO.Config = {
  runner: 'local',
  framework: 'mocha',
  specs: [path('./specs/**/*.e2e.ts')],
  maxInstances: Number(process.env.WDIO_MAX_INSTANCES || 2),

  capabilities: [
    { ...obsidian(false), 'wdio:exclude': [path('./specs/mobile/**/*.e2e.ts')] },
    {
      ...obsidian(true),
      // Only the smoke test and specs/mobile run on mobile
      'wdio:exclude': [path('./specs/desktop/**/*.e2e.ts')],
      'goog:chromeOptions': {
        mobileEmulation: { deviceMetrics: { width: 390, height: 844 } },
      },
    },
  ],

  services: ['obsidian'],
  reporters: ['obsidian'],
  cacheDir: path('../.obsidian-cache'),

  mochaOpts: { ui: 'bdd', timeout: 60 * 1000 },
  waitforTimeout: 10 * 1000,
  logLevel: 'warn',

  onPrepare: async () => {
    await mkdir(path('./screenshots'), { recursive: true });
  },
};
