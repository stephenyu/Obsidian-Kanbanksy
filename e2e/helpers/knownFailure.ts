// mocha has no it.fails
import { strict as assert } from 'assert';

/** Marks the assertion that the bug makes false */
export type Bug = (assertion: () => unknown) => Promise<void>;

// node:assert, and the matchers of expect() from @wdio/globals
const isAssertion = (e: unknown) =>
  e instanceof assert.AssertionError || (e instanceof Error && 'matcherResult' in e);

/**
 * Passes only if an assertion inside `bug()` fails. Everything else still fails
 * the test: a failure while setting up, a timeout or a TypeError inside bug(),
 * a body that never calls bug(), and a bug that no longer happens.
 */
export async function expectKnownFailure(body: (bug: Bug) => Promise<void>) {
  let failed = false;
  let asserted = false;
  await body(async (assertion) => {
    asserted = true;
    try {
      await assertion();
    } catch (e) {
      if (!isAssertion(e)) throw e;
      failed = true;
    }
  });
  assert.ok(asserted, 'the test never reached its bug() assertion');
  assert.ok(failed, 'this known failure now passes: turn it into an ordinary test');
}

/**
 * A test for a bug that is not fixed here. `task` is the id in docs/ROADMAP.md,
 * or 'no task'. To expect an error that the plugin throws, assert on it inside
 * bug(), for example `assert.deepEqual(await pageErrors(), [])`.
 */
export function knownFailure(task: string, name: string, body: (bug: Bug) => Promise<void>) {
  it(`${task}: ${name} [known failure]`, async function () {
    await expectKnownFailure(body);
  });
}
