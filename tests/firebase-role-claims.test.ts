import assert from 'node:assert/strict';
import test from 'node:test';
import { withAuthenticatedRole } from '../functions/src/customClaims';

test('authenticated role merge preserves unrelated Firebase claims', () => {
  assert.deepEqual(
    withAuthenticatedRole({ admin: true, tenant: 'thrifted' }),
    { admin: true, tenant: 'thrifted', role: 'authenticated' }
  );
});

test('authenticated role merge overrides an existing role claim', () => {
  assert.deepEqual(
    withAuthenticatedRole({ role: 'anonymous', tenant: 'thrifted' }),
    { role: 'authenticated', tenant: 'thrifted' }
  );
});
