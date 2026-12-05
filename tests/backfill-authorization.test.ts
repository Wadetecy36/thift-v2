import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBackfillAuthorization } from '../scripts/backfill-authorization';

test('backfill refuses an unexpected Firebase project', () => {
  assert.throws(
    () => validateBackfillAuthorization('other-project', false, undefined),
    /Refusing backfill/
  );
});

test('backfill dry-run requires no execution authorization', () => {
  assert.doesNotThrow(
    () => validateBackfillAuthorization('thrifted-173b8', false, undefined)
  );
});

test('backfill execute mode requires explicit authorization', () => {
  assert.throws(
    () => validateBackfillAuthorization('thrifted-173b8', true, undefined),
    /Refusing execution/
  );
  assert.doesNotThrow(
    () => validateBackfillAuthorization('thrifted-173b8', true, 'YES')
  );
});
