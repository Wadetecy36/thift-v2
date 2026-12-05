import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  EXECUTION_ENV,
  validateBackfillAuthorization,
} from './backfill-authorization';

const EXECUTE_FLAG = '--execute';

async function main() {
  const execute = process.argv.includes(EXECUTE_FLAG);
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  validateBackfillAuthorization(
    projectId,
    execute,
    process.env[EXECUTION_ENV]
  );

  initializeApp({ projectId });

  const auth = getAuth();
  let pageToken: string | undefined;
  let updated = 0;
  let unchanged = 0;
  let failures = 0;
  const affected: Array<{ uid: string; claims: Record<string, unknown> }> = [];

  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const user of page.users) {
      const existingClaims = user.customClaims ?? {};
      if (existingClaims.role === 'authenticated') {
        unchanged += 1;
        continue;
      }

      affected.push({ uid: user.uid, claims: existingClaims });
    }
    pageToken = page.pageToken;
  } while (pageToken);

  if (affected.length > 0) {
    console.log('Affected Firebase UIDs:');
    for (const account of affected) console.log(account.uid);
  } else {
    console.log('Affected Firebase UIDs: none');
  }

  if (execute) {
    for (const account of affected) {
      try {
        await auth.setCustomUserClaims(account.uid, {
          ...account.claims,
          role: 'authenticated',
        });
        updated += 1;
      } catch {
        failures += 1;
        console.error(`Failed to update Firebase UID ${account.uid}`);
      }
    }
    console.log(
      `Firebase role backfill complete: ${updated} updated, ${unchanged} unchanged, ${failures} failed`
    );
  } else {
    console.log(
      `Firebase role backfill dry-run: ${affected.length} would be updated, ${unchanged} already authenticated`
    );
  }
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
