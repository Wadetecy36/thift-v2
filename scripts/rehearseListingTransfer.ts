import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  parseListingTransferManifest,
  renderListingTransferSql,
  validateListingTransferManifest,
  type ListingTransferManifest,
} from './listingTransfer';

interface DatabaseConnection {
  host: string;
  port: string;
  username: string;
  password: string;
  database: string;
}

interface PsqlResult {
  code: number;
  stdout: string;
  stderr: string;
}

const REPO_ROOT = process.cwd();
const FIXTURE_PATH = path.resolve(
  REPO_ROOT,
  'supabase/production/listing-transfer/rehearsal-fixture.sql'
);
const TEARDOWN_PATH = path.resolve(
  REPO_ROOT,
  'supabase/production/listing-transfer/rehearsal-teardown.sql'
);
const EXAMPLE_MANIFEST_PATH = path.resolve(
  REPO_ROOT,
  'supabase/production/listing-transfer/manifest.example.json'
);

const LOCAL_DATABASE_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

function getDatabaseConnection(): DatabaseConnection {
  const rawUrl = process.env.THRIFTED_TEST_DATABASE_URL;
  if (!rawUrl) {
    throw new Error(
      'THRIFTED_TEST_DATABASE_URL is required (for example postgresql://postgres:postgres@127.0.0.1:55322/postgres); refusing to guess a database target.'
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('THRIFTED_TEST_DATABASE_URL is not a valid PostgreSQL URL.');
  }
  if (
    !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
    !LOCAL_DATABASE_HOSTS.has(parsed.hostname.toLowerCase()) ||
    parsed.pathname !== '/postgres'
  ) {
    throw new Error(
      'Refusing database writes: listing-transfer rehearsal may only use a local loopback Supabase database at /postgres.'
    );
  }
  return {
    host: parsed.hostname,
    port: parsed.port || '5432',
    username: decodeURIComponent(parsed.username || 'postgres'),
    password: decodeURIComponent(parsed.password),
    database: 'postgres',
  };
}

function runPsql(connection: DatabaseConnection, args: string[]): Promise<PsqlResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'psql',
      [
        '--no-psqlrc',
        '--set=ON_ERROR_STOP=1',
        '--host',
        connection.host,
        '--port',
        connection.port,
        '--username',
        connection.username,
        '--dbname',
        connection.database,
        ...args,
      ],
      {
        env: {
          ...process.env,
          PGPASSWORD: connection.password,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

function runFile(
  connection: DatabaseConnection,
  filePath: string,
  options: { variables?: Record<string, string>; scalar?: boolean } = {}
): Promise<PsqlResult> {
  const args: string[] = [];
  if (options.scalar) {
    args.push('--tuples-only', '--no-align');
  }
  for (const [key, value] of Object.entries(options.variables ?? {})) {
    args.push('--set', `${key}=${value}`);
  }
  args.push('--file', filePath);
  return runPsql(connection, args);
}

function runCommand(
  connection: DatabaseConnection,
  sql: string,
  options: { scalar?: boolean } = {}
): Promise<PsqlResult> {
  const args: string[] = [];
  if (options.scalar) {
    args.push('--tuples-only', '--no-align');
  }
  args.push('--command', sql);
  return runPsql(connection, args);
}

function lastJsonObject(stdout: string): Record<string, unknown> {
  const line = stdout
    .split('\n')
    .map((candidate) => candidate.trim())
    .reverse()
    .find((candidate) => candidate.startsWith('{') && candidate.endsWith('}'));
  if (!line) {
    throw new Error(`No JSON object found in preflight output:\n${stdout}`);
  }
  return JSON.parse(line) as Record<string, unknown>;
}

function numericScalar(result: PsqlResult, label: string): number {
  const line = result.stdout
    .split('\n')
    .map((candidate) => candidate.trim())
    .reverse()
    .find((candidate) => /^-?\d+$/.test(candidate));
  if (line === undefined) {
    throw new Error(
      `Expected numeric output for ${label}; stdout=${JSON.stringify(result.stdout)} stderr=${JSON.stringify(result.stderr)}`
    );
  }
  return Number(line);
}

function expectFailure(
  result: PsqlResult,
  expectedSubstring: string,
  label: string
): void {
  if (result.code === 0) {
    throw new Error(`Expected ${label} to fail, but it succeeded.`);
  }
  const combined = `${result.stderr}\n${result.stdout}`.toLowerCase();
  if (!combined.includes(expectedSubstring.toLowerCase())) {
    throw new Error(
      `Expected ${label} to fail with ${JSON.stringify(expectedSubstring)}, got:\n${result.stderr}\n${result.stdout}`
    );
  }
}

async function expectSqlSuccess(connection: DatabaseConnection, resultPromise: Promise<PsqlResult>, label: string) {
  const result = await resultPromise;
  assert.equal(result.code, 0, `${label} failed:\n${result.stderr}\n${result.stdout}`);
  return result;
}

function mergePreflightEvidence(
  base: ListingTransferManifest,
  preflight: Record<string, unknown>
): ListingTransferManifest {
  const listingHashes = new Map<string, string>();
  for (const entry of (preflight.listings as Array<{ id: string; immutableSha256: string }>) ?? []) {
    listingHashes.set(entry.id, entry.immutableSha256);
  }
  const imageHashes = new Map<string, string>();
  for (const entry of (preflight.images as Array<{ id: string; immutableSha256: string }>) ?? []) {
    imageHashes.set(entry.id, entry.immutableSha256);
  }
  const merged = {
    ...base,
    listings: base.listings.map((listing) => {
      const immutableSha256 = listingHashes.get(listing.id);
      if (!immutableSha256) throw new Error(`Preflight missing listing hash for ${listing.id}`);
      return { ...listing, immutableSha256 };
    }),
    images: base.images.map((image) => {
      const immutableSha256 = imageHashes.get(image.id);
      if (!immutableSha256) throw new Error(`Preflight missing image hash for ${image.id}`);
      return { ...image, immutableSha256 };
    }),
    history: preflight.history as Record<string, { count: number; sha256: string }>,
  };
  return validateListingTransferManifest(merged, { requireProductionEvidence: true });
}

function claimsJson(sub: string, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    sub,
    iss: 'https://securetoken.google.com/thrifted-173b8',
    aud: 'thrifted-173b8',
    ...extra,
  });
}

async function main(): Promise<void> {
  const connection = getDatabaseConnection();
  const workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'thrifted-transfer-rehearsal-'));
  const baseManifest = parseListingTransferManifest(
    fs.readFileSync(EXAMPLE_MANIFEST_PATH, 'utf8'),
    { requireProductionEvidence: false }
  );
  const manifestId = baseManifest.manifestId;

  const runTransferFile = (
    fileName: string,
    authorization = manifestId,
    extra: { scalar?: boolean } = {}
  ) =>
    runFile(connection, path.join(workdir, fileName), {
      variables: { transfer_authorization: authorization },
      ...extra,
    });

  try {
    console.log(`Rehearsing listing transfer against local database ${connection.host}:${connection.port}`);
    // Idempotent setup: clear any stale synthetic fixture, then load it.
    await expectSqlSuccess(connection, runFile(connection, TEARDOWN_PATH), 'teardown before fixture');
    await expectSqlSuccess(connection, runFile(connection, FIXTURE_PATH), 'fixture load');

    // 1. Generate and run read-only preflight to capture SHA-256 evidence.
    const initialSql = renderListingTransferSql(baseManifest, {
      requireProductionEvidence: false,
    });
    const preflightPath = path.join(workdir, 'preflight.sql');
    fs.writeFileSync(preflightPath, initialSql.preflight, 'utf8');
    const preflightResult = await expectSqlSuccess(
      connection,
      runTransferFile('preflight.sql', manifestId, { scalar: true }),
      'preflight run'
    );
    const preflightJson = lastJsonObject(preflightResult.stdout);
    assert.equal((preflightJson.listings as unknown[]).length, baseManifest.listings.length);
    assert.equal((preflightJson.images as unknown[]).length, baseManifest.images.length);
    assert.equal(Object.keys(preflightJson.history as object).length, 11);

    const manifest = mergePreflightEvidence(baseManifest, preflightJson);
    const sql = renderListingTransferSql(manifest, { requireProductionEvidence: true });
    for (const [name, content] of Object.entries(sql)) {
      fs.writeFileSync(path.join(workdir, `${name}.sql`), content, 'utf8');
    }
    console.log('Generated preflight/forward/rollback/verify SQL with complete SHA-256 evidence.');

    // 2. Authorization guard: wrong manifest id must refuse before touching rows.
    expectFailure(
      await runTransferFile('forward.sql', 'wrong-manifest-id'),
      'Transfer authorization mismatch',
      'forward with wrong authorization'
    );

    // 3. Forward failure guards (mutate fixture, expect refusal, restore).
    const guardCases: Array<{
      label: string;
      mutate: string;
      restore: string;
      expected: string;
    }> = [
      {
        label: 'wrong listing owner',
        mutate:
          "update public.listings set seller_id = 'local-seller-01-uid-0000001' where id = '11111111-1111-4111-8111-111111111112'",
        restore:
          "update public.listings set seller_id = 'local-seller-02-uid-0000001' where id = '11111111-1111-4111-8111-111111111112'",
        expected: 'Mixed or unexpected listing ownership state',
      },
      {
        label: 'wrong source image path',
        mutate:
          "update public.listing_images set storage_path = 'local-seller-01-uid-0000001/wrong/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.webp' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'",
        restore:
          "update public.listing_images set storage_path = 'local-seller-01-uid-0000001/11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.webp' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'",
        expected: 'Expected all 3 images at approved source paths',
      },
      {
        label: 'wrong image position',
        mutate:
          "update public.listing_images set position = 1 where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'",
        restore:
          "update public.listing_images set position = 0 where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'",
        expected: 'do not match the manifest listing/position snapshot',
      },
      {
        label: 'unexpected additional target image',
        mutate:
          "insert into public.listing_images (id, listing_id, storage_path, position) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9', '11111111-1111-4111-8111-111111111112', 'local-seller-02-uid-0000001/11111111-1111-4111-8111-111111111112/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9.webp', 0)",
        restore:
          "delete from public.listing_images where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9'",
        expected: 'Expected exactly 3 images across target listings',
      },
      {
        label: 'missing destination seller_profiles',
        mutate:
          "delete from public.seller_profiles where user_id = 'local-dest-uid-00000001'",
        restore:
          "insert into public.seller_profiles (user_id, shop_name, location) values ('local-dest-uid-00000001', 'Local Destination Shop', 'Accra')",
        expected: 'Destination seller_profiles row is missing',
      },
      {
        label: 'missing destination profiles',
        mutate:
          "delete from public.profiles where id = 'local-dest-uid-00000001'",
        restore:
          "insert into public.profiles (id, full_name, phone, default_location) values ('local-dest-uid-00000001', 'Local Destination Admin', '+233200000001', 'Accra'); insert into public.seller_profiles (user_id, shop_name, location) values ('local-dest-uid-00000001', 'Local Destination Shop', 'Accra')",
        expected: 'Destination profiles row is missing',
      },
      {
        label: 'inactive destination seller_users enrollment',
        mutate:
          "update public.seller_users set is_active = false where firebase_uid = 'local-dest-uid-00000001'",
        restore:
          "update public.seller_users set is_active = true where firebase_uid = 'local-dest-uid-00000001'",
        expected: 'Expected exactly one active seller_users row',
      },
      {
        label: 'multiple active seller_users rows',
        mutate:
          "insert into public.seller_users (firebase_uid, is_active) values ('local-seller-01-uid-0000001', true)",
        restore:
          "delete from public.seller_users where firebase_uid = 'local-seller-01-uid-0000001'",
        expected: 'Expected exactly one active seller_users row',
      },
      {
        label: 'tampered listing immutable evidence',
        mutate:
          "update public.listings set title = 'Local listing one tampered' where id = '11111111-1111-4111-8111-111111111111'",
        restore:
          "update public.listings set title = 'Local listing one' where id = '11111111-1111-4111-8111-111111111111'",
        expected: 'Listing immutable SHA-256 mismatch',
      },
      {
        label: 'tampered historical notification evidence',
        mutate:
          "begin; set local session_replication_role = replica; update public.notifications set title = 'Tampered title' where dedupe_key = 'local-rehearsal-offer-1'; commit",
        restore:
          "begin; set local session_replication_role = replica; update public.notifications set title = 'Offer accepted' where dedupe_key = 'local-rehearsal-offer-1'; commit",
        expected: 'Historical snapshot differs from the approved manifest SHA-256 snapshot',
      },
    ];

    for (const guardCase of guardCases) {
      await expectSqlSuccess(connection, runCommand(connection, guardCase.mutate), `${guardCase.label} mutate`);
      expectFailure(
        await runTransferFile('forward.sql'),
        guardCase.expected,
        `forward guard (${guardCase.label})`
      );
      await expectSqlSuccess(connection, runCommand(connection, guardCase.restore), `${guardCase.label} restore`);
    }

    const intactState = await expectSqlSuccess(
      connection,
      runCommand(
        connection,
        "select (select count(*) from public.listings where seller_id = 'local-dest-uid-00000001')::text || ':' || (select count(*) from public.listing_images where storage_path like 'local-dest-uid-00000001/%')::text || ':' || (select count(*) from public.listing_images where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3'))::text",
        { scalar: true }
      ),
      'failed-forward state check'
    );
    assert.equal(intactState.stdout.trim(), '0:0:3');

    const preflightAfterGuards = lastJsonObject(
      (
        await expectSqlSuccess(
          connection,
          runTransferFile('preflight.sql', manifestId, { scalar: true }),
          'preflight after guard failures'
        )
      ).stdout
    );
    assert.deepEqual(preflightAfterGuards, preflightJson, 'failed forward guards must leave baseline hashes intact');

    // 4. Successful forward.
    const forward = await expectSqlSuccess(connection, runTransferFile('forward.sql'), 'forward transfer');
    assert.match(forward.stderr, /applied: 6 listings and 3 images/i);
    const forwardState = await expectSqlSuccess(
      connection,
      runCommand(
        connection,
        "select (select count(*) from public.listings where seller_id = 'local-dest-uid-00000001')::text || ':' || (select count(*) from public.listing_images li join public.listings l on l.id = li.listing_id where l.seller_id = 'local-dest-uid-00000001' and li.storage_path like 'local-dest-uid-00000001/listings/%')::text || ':' || (select stock::text from public.listings where id = '11111111-1111-4111-8111-111111111113')",
        { scalar: true }
      ),
      'forward state check'
    );
    assert.equal(forwardState.stdout.trim(), '6:3:0');
    console.log('Forward transfer passed: 6 listings, 3 images, stock-zero preserved.');

    // 5. Resumability: re-run is an idempotent no-op and does not advance updated_at.
    const updatedBeforeRerun = numericScalar(
      await expectSqlSuccess(
        connection,
        runCommand(
          connection,
          "select count(*) from public.listings l join (values ('11111111-1111-4111-8111-111111111111'::uuid),('11111111-1111-4111-8111-111111111112'::uuid),('11111111-1111-4111-8111-111111111113'::uuid),('11111111-1111-4111-8111-111111111114'::uuid),('11111111-1111-4111-8111-111111111115'::uuid),('11111111-1111-4111-8111-111111111116'::uuid)) v(id) on v.id = l.id where l.updated_at > '2021-01-01T00:00:00Z'",
          { scalar: true }
        ),
        'updated_at advanced check'
      ),
      'advance check'
    );
    assert.equal(updatedBeforeRerun, 6);
    const rerun = await expectSqlSuccess(connection, runTransferFile('forward.sql'), 'forward resume');
    assert.match(rerun.stderr, /already applied; no changes made/i);
    const updatedAfterRerun = numericScalar(
      await expectSqlSuccess(
        connection,
        runCommand(
          connection,
          "select count(*) from public.listings l join (values ('11111111-1111-4111-8111-111111111111'::uuid),('11111111-1111-4111-8111-111111111112'::uuid),('11111111-1111-4111-8111-111111111113'::uuid),('11111111-1111-4111-8111-111111111114'::uuid),('11111111-1111-4111-8111-111111111115'::uuid),('11111111-1111-4111-8111-111111111116'::uuid)) v(id) on v.id = l.id where l.updated_at > '2021-01-01T00:00:00Z'",
          { scalar: true }
        ),
        'updated_at resume check'
      ),
      'resume advance check'
    );
    assert.equal(updatedAfterRerun, 6);

    // 6. Verify SQL (including stock-zero public visibility under anon RLS).
    const verify = await expectSqlSuccess(connection, runTransferFile('verify.sql'), 'verify transfer');
    assert.match(verify.stderr, /verified: 6 listings and 3 images applied/i);
    console.log('Verify passed including public visibility and stock-zero hidden checks.');

    // 7. RLS/authorization checks after transfer.
    const runAs = async (
      sqlPrefix: string,
      claims: string,
      sql: string
    ): Promise<number> => {
      const script = `begin; ${sqlPrefix} set local role authenticated; select set_config('request.jwt.claims', '${claims}', true); ${sql}; rollback;`;
      const result = await expectSqlSuccess(connection, runCommand(connection, script, { scalar: true }), 'RLS check');
      return numericScalar(result, 'RLS numeric output');
    };

    const destClaims = claimsJson('local-dest-uid-00000001');
    assert.equal(
      await runAs(
        '',
        destClaims,
        "with u as (update public.listing_images set storage_path = 'local-dest-uid-00000001/listings/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.webp' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' returning 1) select count(*) from u"
      ),
      1,
      'destination admin can update owned image path'
    );
    assert.equal(
      await runAs(
        "update public.admin_users set is_active = false where firebase_uid = 'local-dest-uid-00000001';",
        destClaims,
        "select count(*) from public.listing_images li where li.listing_id in ('11111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111112','11111111-1111-4111-8111-111111111113','11111111-1111-4111-8111-111111111114','11111111-1111-4111-8111-111111111115','11111111-1111-4111-8111-111111111116')"
      ),
      3,
      'enrolled destination seller can read owned target images'
    );
    assert.equal(
      await runAs(
        "update public.admin_users set is_active = false where firebase_uid = 'local-dest-uid-00000001';",
        destClaims,
        "with u as (update public.listings set title = 'Local listing two' where id = '11111111-1111-4111-8111-111111111112' returning 1) select count(*) from u"
      ),
      1,
      'enrolled destination seller can update owned listing'
    );
    assert.equal(
      await runAs(
        "update public.admin_users set is_active = false where firebase_uid = 'local-dest-uid-00000001';",
        destClaims,
        "with u as (update public.listing_images set storage_path = 'local-dest-uid-00000001/listings/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2.webp' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2' returning 1) select count(*) from u"
      ),
      1,
      'enrolled destination seller can update owned image path'
    );

    const seller1Claims = claimsJson('local-seller-01-uid-0000001');
    assert.equal(
      await runAs(
        '',
        seller1Claims,
        "with u as (update public.listings set title = 'Local listing one' where id = '11111111-1111-4111-8111-111111111111' returning 1) select count(*) from u"
      ),
      0,
      'former seller cannot update transferred listing'
    );
    assert.equal(
      await runAs(
        '',
        seller1Claims,
        "with u as (update public.listing_images set storage_path = 'local-dest-uid-00000001/listings/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.webp' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' returning 1) select count(*) from u"
      ),
      0,
      'former seller cannot update transferred image'
    );

    const customerClaims = claimsJson('local-customer-uid-00000001');
    assert.equal(
      await runAs(
        '',
        customerClaims,
        "with u as (update public.listing_images set storage_path = 'local-dest-uid-00000001/listings/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.webp' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' returning 1) select count(*) from u"
      ),
      0,
      'customer cannot update listing image'
    );

    const impostorClaims = claimsJson('local-email-impostor-000001', {
      email: 'local-impostor@example.invalid',
      email_verified: true,
    });
    assert.equal(
      await runAs(
        '',
        impostorClaims,
        "with u as (update public.listing_images set storage_path = 'local-dest-uid-00000001/listings/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.webp' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' returning 1) select count(*) from u"
      ),
      0,
      'email-claim impostor cannot update listing image'
    );
    console.log('RLS checks passed: admin, enrolled seller, former seller, customer, impostor.');

    // 8. Rollback failure guards.
    const rollbackGuardCases: Array<{
      label: string;
      mutate: string;
      restore: string;
      expected: string;
    }> = [
      {
        label: 'wrong destination image path',
        mutate:
          "update public.listing_images set storage_path = 'local-dest-uid-00000001/listings/wrong.webp' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'",
        restore:
          "update public.listing_images set storage_path = 'local-dest-uid-00000001/listings/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.webp' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'",
        expected: 'Rollback requires all 3 target images at approved destination paths',
      },
      {
        label: 'wrong current listing owner',
        mutate:
          "update public.listings set seller_id = 'local-seller-01-uid-0000001' where id = '11111111-1111-4111-8111-111111111111'",
        restore:
          "update public.listings set seller_id = 'local-dest-uid-00000001' where id = '11111111-1111-4111-8111-111111111111'",
        expected: 'Rollback requires all 6 target listings owned by destination',
      },
      {
        label: 'wrong rollback image position',
        mutate:
          "update public.listing_images set position = 1 where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'",
        restore:
          "update public.listing_images set position = 0 where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'",
        expected: 'do not match the manifest listing/position snapshot',
      },
    ];
    for (const rollbackCase of rollbackGuardCases) {
      await expectSqlSuccess(connection, runCommand(connection, rollbackCase.mutate), `${rollbackCase.label} mutate`);
      expectFailure(
        await runTransferFile('rollback.sql'),
        rollbackCase.expected,
        `rollback guard (${rollbackCase.label})`
      );
      await expectSqlSuccess(connection, runCommand(connection, rollbackCase.restore), `${rollbackCase.label} restore`);
    }

    // 9. Successful rollback restores exact pre-transfer immutable/history hashes.
    const rollback = await expectSqlSuccess(connection, runTransferFile('rollback.sql'), 'rollback transfer');
    assert.match(rollback.stderr, /rolled back: 6 listings and 3 images restored/i);
    const rollbackState = await expectSqlSuccess(
      connection,
      runCommand(
        connection,
        "select (select count(*) from public.listings where seller_id = 'local-dest-uid-00000001')::text || ':' || (select count(*) from public.listing_images where storage_path like 'local-dest-uid-00000001/%')::text || ':' || (select count(*) from public.listing_images li where li.storage_path = split_part(li.storage_path,'/',1) || '/' || li.listing_id || '/' || split_part(li.storage_path,'/',3))::text",
        { scalar: true }
      ),
      'rollback state check'
    );
    assert.equal(rollbackState.stdout.trim(), '0:0:2');

    const preflightAfterRollback = lastJsonObject(
      (
        await expectSqlSuccess(
          connection,
          runTransferFile('preflight.sql', manifestId, { scalar: true }),
          'preflight after rollback'
        )
      ).stdout
    );
    assert.deepEqual(preflightAfterRollback, preflightJson, 'rollback must restore exact immutable/history state');

    expectFailure(
      await runTransferFile('verify.sql'),
      'Verify requires all 6 target listings at destination',
      'verify after rollback'
    );
    console.log('Rollback passed: guards enforced and exact pre-transfer SHA-256 state restored.');

    console.log(
      JSON.stringify({
        ok: true,
        rehearsal: 'listing-transfer',
        checks: [
          'authorization-guard',
          'forward-guards',
          'forward-counts',
          'resumability',
          'verify-stock-zero',
          'rls-seller-auth',
          'rollback-guards',
          'rollback-hash-restore',
        ],
      })
    );
  } finally {
    try {
      await runFile(connection, TEARDOWN_PATH);
    } catch (error) {
      console.error(`Warning: rehearsal teardown failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    fs.rmSync(workdir, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
