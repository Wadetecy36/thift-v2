import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const MIGRATION_PATH = path.resolve(
  import.meta.dirname,
  '../supabase/migrations/20261223190000_marketplace_messaging.sql'
);

const RLS_TEST_PATH = path.resolve(
  import.meta.dirname,
  '../supabase/tests/database/messaging_rls.test.sql'
);

const sqlRaw = fs.readFileSync(MIGRATION_PATH, 'utf8');
const sql = sqlRaw.replace(/--.*$/gm, '');

test('messaging migration creates marketplace_conversations and marketplace_messages with required constraints and indexes', () => {
  assert.match(sql, /\bbegin;/i);
  assert.match(sql, /\bcommit;/i);

  assert.match(sql, /create table public\.marketplace_conversations/i);
  assert.match(sql, /id uuid primary key default gen_random_uuid\(\)/i);
  assert.match(sql, /buyer_uid text not null/i);
  assert.match(sql, /seller_uid text not null/i);
  assert.match(sql, /listing_id uuid not null references public\.listings \(id\) on delete cascade/i);
  assert.match(sql, /last_message_at timestamptz/i);
  assert.match(sql, /buyer_unread_count integer not null default 0/i);
  assert.match(sql, /seller_unread_count integer not null default 0/i);
  assert.match(sql, /check \(buyer_uid <> seller_uid\)/i);
  assert.match(sql, /unique \(buyer_uid, seller_uid, listing_id\)/i);

  assert.match(sql, /create table public\.marketplace_messages/i);
  assert.match(
    sql,
    /conversation_id uuid not null references public\.marketplace_conversations \(id\) on delete cascade/i
  );
  assert.match(sql, /sender_uid text not null/i);
  assert.match(sql, /recipient_uid text not null/i);
  assert.match(sql, /body text not null/i);
  assert.match(sql, /delivered_at timestamptz/i);
  assert.match(sql, /read_at timestamptz/i);
  assert.match(sql, /attachment_key text/i);
  assert.match(sql, /attachment_url text/i);
  assert.match(sql, /attachment_mime text/i);
  assert.match(sql, /attachment_size_bytes integer/i);
  assert.match(sql, /check \(\s*read_at is null or delivered_at is not null\s*\)/i);

  // Performance & deterministic pagination indexes
  assert.match(
    sql,
    /create index marketplace_conversations_buyer_activity_idx\s+on public\.marketplace_conversations \(buyer_uid, last_message_at desc nulls last, created_at desc, id desc\)/i
  );
  assert.match(
    sql,
    /create index marketplace_conversations_seller_activity_idx\s+on public\.marketplace_conversations \(seller_uid, last_message_at desc nulls last, created_at desc, id desc\)/i
  );
  assert.match(
    sql,
    /create index marketplace_conversations_buyer_unread_idx\s+on public\.marketplace_conversations \(buyer_uid\)\s+where buyer_unread_count > 0/i
  );
  assert.match(
    sql,
    /create index marketplace_conversations_seller_unread_idx\s+on public\.marketplace_conversations \(seller_uid\)\s+where seller_unread_count > 0/i
  );
  assert.match(
    sql,
    /create index marketplace_messages_conv_created_asc_idx\s+on public\.marketplace_messages \(conversation_id, created_at asc, id asc\)/i
  );
  assert.match(
    sql,
    /create index marketplace_messages_conv_created_desc_idx\s+on public\.marketplace_messages \(conversation_id, created_at desc, id desc\)/i
  );
});

test('messaging tables enable and force RLS, use is_thrifted_firebase_jwt(), and enforce least-privilege grants', () => {
  for (const table of ['marketplace_conversations', 'marketplace_messages']) {
    assert.match(
      sql,
      new RegExp(`alter table public\\.${table} enable row level security;`, 'i'),
      `RLS must be enabled on public.${table}`
    );
    assert.match(
      sql,
      new RegExp(`alter table public\\.${table} force row level security;`, 'i'),
      `RLS must be forced on public.${table}`
    );
    assert.match(
      sql,
      new RegExp(`revoke all on table public\\.${table} from public, anon, authenticated;`, 'i'),
      `Broad defaults must be revoked on public.${table}`
    );
  }

  // Clients cannot UPDATE or DELETE conversations directly
  assert.match(
    sql,
    /grant select, insert on table public\.marketplace_conversations to anon, authenticated;/i
  );
  assert.doesNotMatch(
    sql,
    /\bgrant\s+[^;]*\b(update|delete|all)\b[^;]*\bon\s+table\s+public\.marketplace_conversations\b/i
  );

  // Clients can only SELECT, INSERT, and UPDATE(delivered_at, read_at) on messages (no DELETE)
  assert.match(
    sql,
    /grant select, insert, update \(delivered_at, read_at\)\s+on table public\.marketplace_messages to anon, authenticated;/i
  );
  assert.doesNotMatch(
    sql,
    /\bgrant\s+[^;]*\b(delete|all)\b[^;]*\bon\s+table\s+public\.marketplace_messages\b/i
  );

  // Restrictive Firebase JWT policies + admin oversight preservation
  assert.match(
    sql,
    /on public\.marketplace_conversations as restrictive to anon, authenticated\s+using \(\(select public\.is_thrifted_firebase_jwt\(\)\) is true\)/i
  );
  assert.match(
    sql,
    /on public\.marketplace_messages as restrictive to anon, authenticated\s+using \(\(select public\.is_thrifted_firebase_jwt\(\)\) is true\)/i
  );
  assert.match(sql, /\(select public\.is_thrifted_admin\(\)\) is true/i);
  assert.doesNotMatch(sql, /auth\.jwt\(\)->>'role'\s*=\s*'authenticated'/i);
});

test('all SECURITY DEFINER messaging helpers fix search_path to empty and validate Firebase JWT', () => {
  const securityDefinerFns = [
    'sync_conversation_on_message_insert',
    'sync_conversation_unread_on_message_read',
    'get_or_create_marketplace_conversation',
    'ack_marketplace_messages_delivered',
    'mark_marketplace_messages_read',
  ];

  for (const fnName of securityDefinerFns) {
    const fnRegex = new RegExp(
      `create or replace function public\\.${fnName}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$;`,
      'i'
    );
    const match = sql.match(fnRegex);
    assert.ok(match, `Expected function public.${fnName} in migration`);
    assert.match(match[0], /security definer/i, `${fnName} must declare security definer`);
    assert.match(match[0], /set search_path = ''/i, `${fnName} must set empty search_path`);
  }

  for (const rpcName of [
    'get_or_create_marketplace_conversation',
    'ack_marketplace_messages_delivered',
    'mark_marketplace_messages_read',
  ]) {
    const fnRegex = new RegExp(
      `create or replace function public\\.${rpcName}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$;`,
      'i'
    );
    const match = sql.match(fnRegex);
    assert.ok(match);
    assert.match(
      match[1],
      /public\.is_thrifted_firebase_jwt\(\) is not true/i,
      `${rpcName} must check is_thrifted_firebase_jwt()`
    );
  }
});

test('messaging migration adds tables idempotently to supabase_realtime without weakening existing tables', () => {
  assert.match(sql, /from pg_publication\s+where pubname = 'supabase_realtime'/i);
  assert.match(sql, /from pg_publication_tables\s+where pubname = 'supabase_realtime'/i);
  assert.match(sql, /'marketplace_conversations'/);
  assert.match(sql, /'marketplace_messages'/);
  assert.match(sql, /alter publication supabase_realtime add table public\.%I/i);
  assert.doesNotMatch(sql, /\bdrop\s+publication\b/i);
});

test('messaging_rls.test.sql covers all required buyer-seller messaging security and pagination checks with matching pgTAP plan', () => {
  const rlsSql = fs.readFileSync(RLS_TEST_PATH, 'utf8');
  const planMatch = rlsSql.match(/select plan\((\d+)\);/i);
  assert.ok(planMatch, 'messaging_rls.test.sql must declare select plan(N)');
  const declaredPlan = Number(planMatch[1]);
  assert.equal(declaredPlan, 28);
  const assertions = rlsSql.match(/^\s*select (is|ok)\(/gm) ?? [];
  assert.equal(
    assertions.length,
    declaredPlan,
    `Declared plan(${declaredPlan}) must match actual assertion count (${assertions.length})`
  );

  assert.match(rlsSql, /buyer can read their own marketplace conversation/i);
  assert.match(rlsSql, /seller can read their own marketplace conversation/i);
  assert.match(rlsSql, /unrelated user cannot read buyer-seller marketplace conversations/i);
  assert.match(rlsSql, /unrelated user cannot insert messages into another conversation/i);
  assert.match(rlsSql, /buyer cannot impersonate seller when inserting a message/i);
  assert.match(rlsSql, /self-conversation where buyer_uid equals seller_uid is rejected/i);
  assert.match(
    rlsSql,
    /message pagination ordering is deterministic using \(created_at, id\) on equal timestamps/i
  );
});
