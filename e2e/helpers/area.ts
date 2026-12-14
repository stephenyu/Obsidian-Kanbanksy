// The hooks every desktop spec starts with
import { browser } from '@wdio/globals';
import { fileURLToPath } from 'node:url';

import { assertSandbox, resetVault } from './vault';

export const screenshot = (name: string) =>
  browser.saveScreenshot(fileURLToPath(new URL(`../screenshots/${name}.png`, import.meta.url)));

/**
 * Resets the vault to e2e/vault/<area>/ before each test, and saves a screenshot
 * named after the area when one fails.
 */
export function useVault(area: string) {
  before(async function () {
    await assertSandbox();
  });

  beforeEach(async function () {
    await resetVault(area);
  });

  afterEach(async function () {
    if (this.currentTest?.state === 'failed') {
      const title = this.currentTest.title.replace(/\W+/g, '-').slice(0, 80);
      await screenshot(`${area}-failed-${title}`);
    }
  });
}
