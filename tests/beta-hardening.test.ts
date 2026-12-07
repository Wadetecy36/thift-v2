import assert from 'node:assert/strict';
import test from 'node:test';
import { formatFirebaseAuthError, safeDecodeRouteParam } from '../src/lib/safety.ts';
import { sanitizePostLoginRedirect } from '../src/lib/supabase/admin.ts';
import { MAX_SOURCE_IMAGE_BYTES, validateImageFile } from '../src/lib/supabase/storage.ts';

test('safeDecodeRouteParam decodes valid percent-encoded strings', () => {
  assert.equal(safeDecodeRouteParam('prod-01'), 'prod-01');
  assert.equal(safeDecodeRouteParam('vintage%20jacket'), 'vintage jacket');
  assert.equal(safeDecodeRouteParam('order%2F2026%20ref'), 'order/2026 ref');
});

test('safeDecodeRouteParam returns raw string without throwing on malformed percent sequences', () => {
  assert.doesNotThrow(() => safeDecodeRouteParam('%E0%A4%A'));
  assert.equal(safeDecodeRouteParam('%E0%A4%A'), '%E0%A4%A');
  assert.equal(safeDecodeRouteParam('bad%ZZparam'), 'bad%ZZparam');
  assert.equal(safeDecodeRouteParam('%'), '%');
});

test('formatFirebaseAuthError maps credential failures to identical non-enumerating copy', () => {
  const invalidCred = formatFirebaseAuthError({ code: 'auth/invalid-credential' });
  const wrongPassword = formatFirebaseAuthError({ code: 'auth/wrong-password' });
  const userNotFound = formatFirebaseAuthError({ code: 'auth/user-not-found' });

  assert.equal(invalidCred, wrongPassword);
  assert.equal(wrongPassword, userNotFound);
  assert.ok(!invalidCred.includes('auth/'));
});

test('formatFirebaseAuthError maps common Firebase error codes without leaking raw codes', () => {
  const cases = [
    'auth/invalid-email',
    'auth/email-already-in-use',
    'auth/weak-password',
    'auth/too-many-requests',
    'auth/user-disabled',
    'auth/popup-closed-by-user',
    'auth/cancelled-popup-request',
    'auth/popup-blocked',
    'auth/network-request-failed',
    'auth/unauthorized-domain',
  ];

  for (const code of cases) {
    const message = formatFirebaseAuthError({ code });
    assert.ok(message.length > 10, `Expected descriptive message for ${code}`);
    assert.ok(!message.includes('auth/'), `Message leaked raw Firebase code for ${code}`);
  }
});

test('formatFirebaseAuthError handles unconfigured Firebase and unknown errors safely', () => {
  const unconfigured = formatFirebaseAuthError(new Error('Firebase is not configured for local dev.'));
  assert.match(unconfigured, /unavailable/i);
  assert.ok(!unconfigured.includes('local dev'));

  const unknown = formatFirebaseAuthError(new Error('Firebase: Error (auth/internal-error).'), 'Custom fallback');
  assert.equal(unknown, 'Custom fallback');
});

test('validateImageFile rejects SVG, non-images, empty files, and oversized uploads', () => {
  const svgErr = validateImageFile({ name: 'malicious.svg', type: 'image/svg+xml', size: 1024 });
  assert.ok(svgErr !== null);

  const pdfErr = validateImageFile({ name: 'receipt.pdf', type: 'application/pdf', size: 2048 });
  assert.ok(pdfErr !== null);

  const emptyErr = validateImageFile({ name: 'empty.jpg', type: 'image/jpeg', size: 0 });
  assert.ok(emptyErr !== null);

  const bigErr = validateImageFile({
    name: 'huge.png',
    type: 'image/png',
    size: MAX_SOURCE_IMAGE_BYTES + 1,
  });
  assert.ok(bigErr !== null);
});

test('validateImageFile accepts valid JPEG, PNG, and WebP files within size limit', () => {
  assert.equal(validateImageFile({ name: 'jacket.jpg', type: 'image/jpeg', size: 512_000 }), null);
  assert.equal(validateImageFile({ name: 'dress.png', type: 'image/png', size: 1_024_000 }), null);
  assert.equal(validateImageFile({ name: 'shoes.webp', type: 'image/webp', size: MAX_SOURCE_IMAGE_BYTES }), null);
});

test('sanitizePostLoginRedirect allows relative internal paths and blocks open redirects', () => {
  assert.equal(sanitizePostLoginRedirect('/admin'), '/admin');
  assert.equal(sanitizePostLoginRedirect('/profile?tab=1'), '/profile?tab=1');
  assert.equal(sanitizePostLoginRedirect(null), '/profile');
  assert.equal(sanitizePostLoginRedirect(''), '/profile');
  assert.equal(sanitizePostLoginRedirect('//evil.com'), '/profile');
  assert.equal(sanitizePostLoginRedirect('https://evil.com/phish'), '/profile');
  assert.equal(sanitizePostLoginRedirect('/\\evil.com'), '/profile');
  assert.equal(sanitizePostLoginRedirect('/admin\r\nSet-Cookie: a=b'), '/profile');
});
