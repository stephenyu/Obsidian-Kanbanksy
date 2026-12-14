// The 'cards' rows of e2e/FEATURES.md. Fixtures: e2e/vault/cards/
import { useVault } from '../../helpers/area';
import { expectCards, openBoard } from '../../helpers/board';

describe('cards', function () {
  useVault('cards');

  it('opens its fixture board', async function () {
    await openBoard('Cards.md');
    await expectCards([['Water the plants', 'Sharpen the pencils'], ['Oil the gate hinge']]);
  });
});
