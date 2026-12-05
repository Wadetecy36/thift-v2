import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const MIGRATION_PATH = path.resolve(
  import.meta.dirname,
  '../supabase/migrations/20261205020000_firebase_anon_role_alignment.sql'
);

const RLS_TEST_PATH = path.resolve(
  import.meta.dirname,
  '../supabase/tests/database/rls.test.sql'
);

const sqlRaw = fs.readFileSync(MIGRATION_PATH, 'utf8');
const sql = sqlRaw.replace(/--.*$/gm, '');

test('is_thrifted_firebase_jwt validates sub, exact iss, and exact aud without requiring role claim', () => {
  const fnMatch = sql.match(
    /create or replace function public\.is_thrifted_firebase_jwt\(\)[\s\S]*?\$\$([\s\S]*?)\$\$;/i
  );
  assert.ok(fnMatch, 'is_thrifted_firebase_jwt() definition must exist');
  const body = fnMatch[1];

  assert.match(body, /nullif\(btrim\(auth\.jwt\(\)->>'sub'\), ''\) is not null/i);
  assert.match(body, /auth\.jwt\(\)->>'iss' = 'https:\/\/securetoken\.google\.com\/thrifted-173b8'/i);
  assert.match(body, /auth\.jwt\(\)->>'aud' = 'thrifted-173b8'/i);
  assert.match(body, /coalesce\(/i);
  assert.doesNotMatch(body, /'role'/i);

  assert.match(
    sql,
    /revoke all on function public\.is_thrifted_firebase_jwt\(\) from public;/i
  );
  assert.match(
    sql,
    /grant execute on function public\.is_thrifted_firebase_jwt\(\) to anon, authenticated;/i
  );
});

test('all 9 application tables enable RLS and enforce least-privilege anon grants', () => {
  const tables = [
    'profiles',
    'seller_profiles',
    'categories',
    'listings',
    'listing_images',
    'favorites',
    'addresses',
    'notification_preferences',
    'admin_users',
  ];

  for (const table of tables) {
    assert.match(
      sql,
      new RegExp(`alter table public\\.${table} enable row level security;`, 'i'),
      `RLS must be enabled on public.${table}`
    );
    assert.match(
      sql,
      new RegExp(
        `revoke all on table public\\.${table} from public, anon, authenticated;`,
        'i'
      ),
      `Broad defaults must be revoked on public.${table}`
    );
  }

  // Verify favorites SELECT grant for anon (fixes earlier omission)
  assert.match(
    sql,
    /grant select, insert, delete on table public\.favorites to anon, authenticated;/i
  );

  // Verify categories is strictly read-only for clients
  assert.doesNotMatch(
    sql,
    /\bgrant\s+[^;]*\b(insert|update|delete|all)\b[^;]*\bon\s+(table\s+)?public\.categories\b/i
  );

  // Verify admin_users has zero client write grants or policies
  assert.doesNotMatch(
    sql,
    /\bgrant\s+[^;]*\b(insert|update|delete|all)\b[^;]*\bon\s+(table\s+)?public\.admin_users\b/i
  );
  assert.doesNotMatch(
    sql,
    /\bcreate policy[^;]*\bon public\.admin_users[^;]*\bfor (insert|update|delete|all)\b/i
  );
});

test('is_thrifted_admin preserves SECURITY DEFINER with fixed empty search_path and no role claim check', () => {
  const fnMatch = sql.match(
    /create or replace function public\.is_thrifted_admin\(\)[\s\S]*?as\s*\$\$([\s\S]*?)\$\$;/i
  );
  assert.ok(fnMatch, 'is_thrifted_admin() definition must exist');
  const fullBlock = fnMatch[0];
  const body = fnMatch[1];

  assert.match(fullBlock, /security definer/i);
  assert.match(fullBlock, /set search_path = ''/i);
  assert.match(body, /public\.is_thrifted_firebase_jwt\(\) is true/i);
  assert.match(body, /from public\.admin_users/i);
  assert.match(body, /is_active is true/i);
  assert.doesNotMatch(body, /'role'/i);
  assert.match(sql, /revoke all on function public\.is_thrifted_admin\(\) from public;/i);
  assert.match(
    sql,
    /grant execute on function public\.is_thrifted_admin\(\) to anon, authenticated;/i
  );
});

test('storage.objects policies support anon and authenticated with strict path and JWT checks', () => {
  assert.doesNotMatch(sql, /auth\.jwt\(\)->>'role'\s*=\s*'authenticated'/i);

  const storagePolicies = [
    'read own or published product image objects',
    'sellers upload to own listing image paths',
    'sellers update own listing image objects',
    'sellers delete own listing image objects',
  ];

  for (const name of storagePolicies) {
    assert.match(
      sql,
      new RegExp(
        `create policy "${name}"\\s+on storage\\.objects for (select|insert|update|delete) to anon, authenticated`,
        'i'
      ),
      `Storage policy "${name}" must target anon, authenticated`
    );
  }
});

test('pgTAP test plan count matches exact number of assertions in rls.test.sql', () => {
  const rlsSql = fs.readFileSync(RLS_TEST_PATH, 'utf8');
  const planMatch = rlsSql.match(/select plan\((\d+)\);/);
  assert.ok(planMatch, 'rls.test.sql must declare select plan(N)');
  const declaredPlan = Number(planMatch[1]);
  const assertions = rlsSql.match(/^\s*select (is|ok)\(/gm) ?? [];
  assert.equal(
    assertions.length,
    declaredPlan,
    `Declared plan(${declaredPlan}) must match actual assertion count (${assertions.length})`
  );
});
