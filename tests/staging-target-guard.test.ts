import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO_ROOT = process.cwd();
const TSX_BIN = path.resolve(REPO_ROOT, 'node_modules/.bin/tsx');
const PRODUCTION_REF = 'fatpbzvkmqamfuemrcrc';

function runGuard(overrides: Record<string, string | undefined>): {
  status: number | null;
  output: string;
} {
  const env = { ...process.env };
  delete env.STAGING_SUPABASE_REF;
  delete env.SUPABASE_URL;
  delete env.VITE_SUPABASE_URL;
  delete env.VITE_MEDIA_WORKER_URL;
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
  const result = spawnSync(TSX_BIN, ['scripts/assertStagingTarget.ts'], {
    cwd: REPO_ROOT,
    env,
    encoding: 'utf8',
  });
  return {
    status: result.status,
    output: `${result.stdout ?? ''}\n${result.stderr ?? ''}`,
  };
}

test('staging target guard fails closed without a verified staging ref', () => {
  const missing = runGuard({});
  assert.notEqual(missing.status, 0);
  assert.match(missing.output, /STAGING_SUPABASE_REF must be set/);

  const malformed = runGuard({ STAGING_SUPABASE_REF: 'not-a-ref' });
  assert.notEqual(malformed.status, 0);
  assert.match(malformed.output, /exactly 20 lowercase letters/);

  const production = runGuard({ STAGING_SUPABASE_REF: PRODUCTION_REF });
  assert.notEqual(production.status, 0);
  assert.match(production.output, /must not be the production project ref/);
});

test('staging target guard refuses to pass for an unlinked or mismatched staging ref', () => {
  const result = runGuard({ STAGING_SUPABASE_REF: 'abcdefghijklmnopqrst' });
  assert.notEqual(result.status, 0);
  assert.match(result.output, /Staging target guard refused operation/);
  assert.match(
    result.output,
    /No linked Supabase project|production|does not match STAGING_SUPABASE_REF/
  );
});

test('default config and staging Worker config stay isolated from production', () => {
  const config = fs.readFileSync(path.resolve(REPO_ROOT, 'supabase/config.toml'), 'utf8');
  assert.match(config, /^project_id = "thrifted-local"$/m);
  assert.doesNotMatch(config, new RegExp(PRODUCTION_REF));
  assert.doesNotMatch(config, /thrifted-media\.mensahdenzel285\.workers\.dev/);

  const stagingWorker = fs.readFileSync(
    path.resolve(REPO_ROOT, 'workers/media/wrangler.staging.toml'),
    'utf8'
  );
  assert.match(stagingWorker, /^name = "thrifted-media-staging"$/m);
  assert.match(stagingWorker, /^bucket_name = "thrifted-media-staging"$/m);
  assert.match(stagingWorker, /^preview_bucket_name = "thrifted-media-staging-preview"$/m);
  assert.match(stagingWorker, /REPLACE_WITH_APPROVED_STAGING_ORIGIN\.invalid/);
  assert.match(stagingWorker, /REPLACE_WITH_VERIFIED_STAGING_REF\.supabase\.co/);
  assert.doesNotMatch(stagingWorker, new RegExp(PRODUCTION_REF));
  assert.doesNotMatch(stagingWorker, /bucket_name = "thrifted-media"/);
  assert.doesNotMatch(stagingWorker, /preview_bucket_name = "thrifted-media-preview"/);
  assert.doesNotMatch(stagingWorker, /https:\/\/thift-v2\.vercel\.app/);

  const packageJson = JSON.parse(
    fs.readFileSync(path.resolve(REPO_ROOT, 'package.json'), 'utf8')
  ) as { scripts: Record<string, string> };
  const remoteScripts = Object.entries(packageJson.scripts).filter(([name]) => name.includes('staging'));
  assert.ok(remoteScripts.length >= 3);
  for (const [name, command] of remoteScripts) {
    assert.match(command, /assertStagingTarget\.ts/, `${name} must be guarded by the staging target check`);
    assert.doesNotMatch(command, /--linked/);
    assert.doesNotMatch(command, new RegExp(PRODUCTION_REF));
  }
});
