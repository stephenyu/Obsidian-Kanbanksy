// The 'boards' rows of e2e/FEATURES.md. Fixtures: e2e/vault/boards/
import { useVault } from '../../helpers/area';
import { expectCards, openBoard } from '../../helpers/board';

describe('boards', function () {
  useVault('boards');

  it('opens its fixture board', async function () {
    await openBoard('Boards.md');
    await expectCards([['Water the plants', 'Sharpen the pencils'], ['Oil the gate hinge']]);
  });
});
