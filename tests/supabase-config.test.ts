import assert from 'node:assert/strict';
import test from 'node:test';
import { readSupabaseConfig } from '../src/lib/supabase/client';
import { readFirebaseConfig } from '../src/lib/firebase/client';

test('Supabase configuration reports missing required environment variables', () => {
  assert.throws(
    () => readSupabaseConfig({}),
    /Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY/
  );
});

test('Supabase configuration accepts HTTPS and local development URLs', () => {
  assert.deepEqual(
    readSupabaseConfig({
      VITE_SUPABASE_URL: 'https://example.supabase.co/',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'publishable-test-key',
    }),
    {
      url: 'https://example.supabase.co',
      publishableKey: 'publishable-test-key',
    }
  );

  assert.equal(
    readSupabaseConfig({
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'publishable-test-key',
    }).url,
    'http://127.0.0.1:54321'
  );
});

test('Supabase configuration rejects insecure remote URLs and secret keys', () => {
  assert.throws(
    () =>
      readSupabaseConfig({
        VITE_SUPABASE_URL: 'http://example.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'publishable-test-key',
      }),
    /must use HTTPS/
  );

  assert.throws(
    () =>
      readSupabaseConfig({
        VITE_SUPABASE_URL: 'https://example.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_do_not_use',
      }),
    /must not contain a Supabase secret/
  );

  assert.throws(
    () =>
      readSupabaseConfig({
        VITE_SUPABASE_URL: 'https://example.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'header.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature',
      }),
    /must not contain a Supabase secret/
  );
});

test('Firebase web configuration reports missing public settings', () => {
  assert.throws(
    () => readFirebaseConfig({}),
    /VITE_FIREBASE_API_KEY/
  );
});

test('Firebase web configuration preserves the THRIFTED project settings', () => {
  const config = readFirebaseConfig({
    VITE_FIREBASE_API_KEY: 'public-api-key',
    VITE_FIREBASE_AUTH_DOMAIN: 'thrifted-173b8.firebaseapp.com',
    VITE_FIREBASE_PROJECT_ID: 'thrifted-173b8',
    VITE_FIREBASE_STORAGE_BUCKET: 'thrifted-173b8.appspot.com',
    VITE_FIREBASE_MESSAGING_SENDER_ID: '123456',
    VITE_FIREBASE_APP_ID: '1:123456:web:abc',
  });
  assert.equal(config.projectId, 'thrifted-173b8');
});
