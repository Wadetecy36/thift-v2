export const THRIFTED_PROJECT_ID = 'thrifted-173b8';
export const EXECUTION_ENV = 'THRIFTED_ROLE_BACKFILL_AUTHORIZED';

export function validateBackfillAuthorization(
  projectId: string | undefined,
  execute: boolean,
  executionAuthorized: string | undefined
): void {
  if (projectId !== THRIFTED_PROJECT_ID) {
    throw new Error(
      `Refusing backfill: FIREBASE_PROJECT_ID must be ${THRIFTED_PROJECT_ID}`
    );
  }
  if (execute && executionAuthorized !== 'YES') {
    throw new Error(
      `Refusing execution: set ${EXECUTION_ENV}=YES for this explicit backfill`
    );
  }
}
