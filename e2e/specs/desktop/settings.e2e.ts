// The 'settings' rows of e2e/FEATURES.md. Fixtures: e2e/vault/settings/
import { useVault } from '../../helpers/area';
import { expectCards, openBoard } from '../../helpers/board';

describe('settings', function () {
  useVault('settings');

  it('opens its fixture board', async function () {
    await openBoard('Settings.md');
    await expectCards([['Water the plants', 'Sharpen the pencils'], ['Oil the gate hinge']]);
  });
});
