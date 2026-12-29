import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCTION_SUPABASE_REF = 'fatpbzvkmqamfuemrcrc';
const PRODUCTION_WORKER_HOST = 'thrifted-media.mensahdenzel285.workers.dev';
const STAGING_REF_PATTERN = /^[a-z]{20}$/;
const STAGING_CONFIG_PLACEHOLDER = 'REPLACE_WITH_';

function fail(message: string): never {
  console.error(`Staging target guard refused operation: ${message}`);
  process.exit(1);
}

function readIfExists(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function assertNoProductionReferences(label: string, content: string): void {
  if (content.includes(PRODUCTION_SUPABASE_REF)) {
    fail(`${label} contains the production Supabase project reference.`);
  }
  if (content.includes(PRODUCTION_WORKER_HOST)) {
    fail(`${label} contains the production media Worker URL.`);
  }
}

const stagingRef = process.env.STAGING_SUPABASE_REF?.trim();
if (!stagingRef) {
  fail('STAGING_SUPABASE_REF must be set to the independently verified staging project ref.');
}
if (!STAGING_REF_PATTERN.test(stagingRef)) {
  fail('STAGING_SUPABASE_REF must be exactly 20 lowercase letters.');
}
if (stagingRef === PRODUCTION_SUPABASE_REF) {
  fail('STAGING_SUPABASE_REF must not be the production project ref.');
}

const configPath = path.join(REPO_ROOT, 'supabase/config.toml');
const config = readIfExists(configPath);
if (!config) fail('supabase/config.toml is missing.');
assertNoProductionReferences('supabase/config.toml', config);
if (!/^\s*project_id\s*=\s*"thrifted-local"\s*$/m.test(config)) {
  fail('supabase/config.toml must use the neutral local-only project_id "thrifted-local".');
}

const linkedRefPath = path.join(REPO_ROOT, 'supabase/.temp/project-ref');
const linkedRef = readIfExists(linkedRefPath)?.trim();
if (!linkedRef) {
  fail('No linked Supabase project was found. Link the verified staging project only after approval.');
}
if (linkedRef === PRODUCTION_SUPABASE_REF) {
  fail('The linked Supabase project is production. Do not run staging commands against it.');
}
if (linkedRef !== stagingRef) {
  fail('The linked Supabase project does not match STAGING_SUPABASE_REF.');
}

const linkedProjectPath = path.join(REPO_ROOT, 'supabase/.temp/linked-project.json');
const linkedProjectRaw = readIfExists(linkedProjectPath);
if (linkedProjectRaw) {
  try {
    const linkedProject = JSON.parse(linkedProjectRaw) as { ref?: unknown };
    if (linkedProject.ref !== stagingRef) {
      fail('supabase/.temp/linked-project.json does not match STAGING_SUPABASE_REF.');
    }
  } catch {
    fail('supabase/.temp/linked-project.json is not valid JSON.');
  }
}

for (const envName of ['SUPABASE_URL', 'VITE_SUPABASE_URL']) {
  const raw = process.env[envName]?.trim();
  if (!raw) continue;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    fail(`${envName} is not a valid URL.`);
  }
  if (parsed.hostname === `${PRODUCTION_SUPABASE_REF}.supabase.co`) {
    fail(`${envName} points at the production Supabase project.`);
  }
  if (parsed.hostname !== `${stagingRef}.supabase.co`) {
    fail(`${envName} does not point at the verified staging Supabase host.`);
  }
}

const mediaWorkerUrl = process.env.VITE_MEDIA_WORKER_URL?.trim();
if (mediaWorkerUrl) {
  let parsed: URL;
  try {
    parsed = new URL(mediaWorkerUrl);
  } catch {
    fail('VITE_MEDIA_WORKER_URL is not a valid URL.');
  }
  if (parsed.hostname === PRODUCTION_WORKER_HOST) {
    fail('VITE_MEDIA_WORKER_URL points at the production media Worker.');
  }
}

const stagingWorkerConfigPath = path.join(REPO_ROOT, 'workers/media/wrangler.staging.toml');
const stagingWorkerConfig = readIfExists(stagingWorkerConfigPath);
if (!stagingWorkerConfig) {
  fail('workers/media/wrangler.staging.toml is missing.');
}
assertNoProductionReferences('workers/media/wrangler.staging.toml', stagingWorkerConfig);
if (stagingWorkerConfig.includes(STAGING_CONFIG_PLACEHOLDER)) {
  fail('workers/media/wrangler.staging.toml still contains staging placeholders.');
}
if (!/^\s*name\s*=\s*"thrifted-media-staging"\s*$/m.test(stagingWorkerConfig)) {
  fail('Staging Worker config must use the dedicated name "thrifted-media-staging".');
}
if (!/^\s*bucket_name\s*=\s*"thrifted-media-staging"\s*$/m.test(stagingWorkerConfig)) {
  fail('Staging Worker config must use the staging R2 bucket.');
}
if (!/^\s*preview_bucket_name\s*=\s*"thrifted-media-staging-preview"\s*$/m.test(stagingWorkerConfig)) {
  fail('Staging Worker config must use the staging preview R2 bucket.');
}
for (const productionBucket of [
  'bucket_name = "thrifted-media"',
  'preview_bucket_name = "thrifted-media-preview"',
  'ALLOWED_ORIGINS = "https://thift-v2.vercel.app"',
]) {
  if (stagingWorkerConfig.includes(productionBucket)) {
    fail('Staging Worker config contains a production default.');
  }
}

console.log(`Staging target guard passed for ${stagingRef}.`);
