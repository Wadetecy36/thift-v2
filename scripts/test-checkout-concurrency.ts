import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { getLocalSupabaseDatabaseConnection } from './localSupabaseDatabase';

interface SqlResult {
  code: number;
  stdout: string;
  stderr: string;
}

function getDatabaseConnection() {
  const configuredUrl = process.env.THRIFTED_TEST_DATABASE_URL;
  return getLocalSupabaseDatabaseConnection(
    configuredUrl ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
    { allowAlternateLocalPort: Boolean(configuredUrl) }
  );
}

function runSql(sql: string): Promise<SqlResult> {
  const connection = getDatabaseConnection();
  return new Promise((resolve, reject) => {
    const process = spawn(
      'psql',
      [
        '--no-psqlrc',
        '--tuples-only',
        '--no-align',
        '--set=ON_ERROR_STOP=1',
        '--host',
        connection.host,
        '--port',
        connection.port,
        '--username',
        connection.username,
        '--dbname',
        connection.database,
        '--command',
        sql,
      ],
      {
        env: {
          ...globalThis.process.env,
          PGPASSWORD: connection.password,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    let stdout = '';
    let stderr = '';
    process.stdout.setEncoding('utf8');
    process.stderr.setEncoding('utf8');
    process.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    process.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    process.on('error', reject);
    process.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

const sellerUid = `checkout-concurrency-${randomUUID()}`;
const listingId = randomUUID();
const idempotencyKeys = [randomUUID(), randomUUID()] as const;
const duplicateIdempotencyKey = randomUUID();

const setupSql = `
  insert into public.profiles (id, full_name)
  values ('${sellerUid}', 'Concurrency Seller')
  on conflict (id) do nothing;

  insert into public.seller_profiles (user_id, shop_name, location)
  values ('${sellerUid}', 'Concurrency Shop', 'Accra')
  on conflict (user_id) do nothing;

  insert into public.listings (
    id, seller_id, category_id, title, description, gender, price_pesewas,
    condition, size, location, delivery_option, status, stock
  )
  values (
    '${listingId}', '${sellerUid}',
    (select id from public.categories where slug = 'vintage'),
    'Concurrency fixture listing',
    'A one-unit listing for concurrent COD checkout coverage.',
    'Unisex', 1000, 'Used', 'M', 'Accra', 'Rider Delivery', 'published', 1
  )
  on conflict (id) do update
    set status = 'published', stock = 1;
`;

function checkoutSql(buyerUid: string, key: string, lane: number): string {
  const buyerName = `Concurrency Buyer ${lane}`;
  const address = `${lane} Test Lane, Accra`;
  const phone = `024555000${lane}`;
  const claims = JSON.stringify({
    sub: buyerUid,
    iss: 'https://securetoken.google.com/thrifted-173b8',
    aud: 'thrifted-173b8',
  });

  return `
    begin;
    set local role anon;
    select set_config('request.jwt.claims', '${claims}', true);
    select pg_sleep(0.2);
    select (public.place_cod_order(
      '${key}',
      '${buyerName}',
      '${phone}',
      'Accra',
      '${address}',
      null,
      '[{"listing_id":"${listingId}","quantity":1,"expected_unit_price_pesewas":1000}]'::jsonb
    )).id;
    commit;
  `;
}

async function main() {
  try {
    const setup = await runSql(setupSql);
    assert.equal(setup.code, 0, setup.stderr || setup.stdout);

    const attempts = await Promise.all([
      runSql(checkoutSql(`checkout-buyer-a-${randomUUID()}`, idempotencyKeys[0], 1)),
      runSql(checkoutSql(`checkout-buyer-b-${randomUUID()}`, idempotencyKeys[1], 2)),
    ]);

    const successes = attempts.filter((result) => result.code === 0);
    const failures = attempts.filter((result) => result.code !== 0);
    assert.equal(successes.length, 1, attempts.map((result) => result.stderr).join('\n'));
    assert.equal(failures.length, 1, 'the competing checkout must be rejected');
    assert.match(failures[0].stderr, /does not have enough stock/i);

    const state = await runSql(`
      select listing.stock::text || ':' || (
        select count(*)::text from public.orders
        where idempotency_key in ('${idempotencyKeys[0]}', '${idempotencyKeys[1]}')
      )
      from public.listings as listing
      where id = '${listingId}';
    `);
    assert.equal(state.code, 0, state.stderr);
    assert.equal(state.stdout.trim(), '0:1');

    const resetStock = await runSql(
      `update public.listings set stock = 1 where id = '${listingId}';`
    );
    assert.equal(resetStock.code, 0, resetStock.stderr || resetStock.stdout);

    const duplicateAttempts = await Promise.all([
      runSql(checkoutSql('checkout-duplicate-buyer', duplicateIdempotencyKey, 3)),
      runSql(checkoutSql('checkout-duplicate-buyer', duplicateIdempotencyKey, 3)),
    ]);
    assert.deepEqual(
      duplicateAttempts.map((result) => result.code),
      [0, 0],
      duplicateAttempts.map((result) => result.stderr).join('\n')
    );
    const duplicateOrderIds = duplicateAttempts.map((result) =>
      result.stdout.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0]
    );
    assert.ok(duplicateOrderIds[0]);
    assert.equal(duplicateOrderIds[0], duplicateOrderIds[1]);

    const duplicateState = await runSql(`
      select listing.stock::text || ':' || (
        select count(*)::text from public.orders
        where idempotency_key = '${duplicateIdempotencyKey}'
      )
      from public.listings as listing
      where id = '${listingId}';
    `);
    assert.equal(duplicateState.code, 0, duplicateState.stderr);
    assert.equal(duplicateState.stdout.trim(), '0:1');
    console.log('Concurrent checkout tests passed: stock serialization and duplicate idempotency.');
  } finally {
    const cleanup = await runSql(`
      delete from public.orders
      where idempotency_key in ('${idempotencyKeys[0]}', '${idempotencyKeys[1]}', '${duplicateIdempotencyKey}');
      delete from public.listings where id = '${listingId}';
      delete from public.seller_profiles where user_id = '${sellerUid}';
      delete from public.profiles where id = '${sellerUid}';
    `);
    assert.equal(cleanup.code, 0, cleanup.stderr || cleanup.stdout);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  globalThis.process.exitCode = 1;
});
