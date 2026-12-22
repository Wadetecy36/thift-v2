import type { User } from 'firebase/auth';
import { deriveAppwriteUserId, getAppwriteServices } from './client';
import {
  logMessagingDiagnostic,
  maskAppwriteUserId,
  nextMessagingRequestId,
} from './diagnostics';

export interface AppwriteMessagingIdentity {
  appwriteUserId: string;
  firebaseUid: string;
}

export interface AuthBridgeExchangeResponse {
  tokenId: string;
  secret: string;
  expiresInSeconds?: number;
}

export interface AppwriteAccountLike {
  get(): Promise<{
    $id: string;
    prefs?: Record<string, unknown>;
  }>;
  createSession(params: { tokenId: string; secret: string }): Promise<unknown>;
  deleteSession(params: { sessionId: string }): Promise<unknown>;
}

export type FirebaseTokenUserLike = Pick<User, 'uid' | 'getIdToken'>;

export interface AppwriteAuthManagerDependencies {
  authBridgeUrl: string;
  account: AppwriteAccountLike;
  fetchImpl?: typeof fetch;
  deriveUserId?: (firebaseUid: string) => Promise<string>;
}

export class AppwriteAuthBridgeError extends Error {
  readonly status: number | null;
  readonly code: string;

  constructor(message: string, options?: { status?: number | null; code?: string }) {
    super(message);
    this.name = 'AppwriteAuthBridgeError';
    this.status = options?.status ?? null;
    this.code = options?.code ?? 'auth_bridge_error';
  }
}

function getHttpStatusFromError(err: unknown): number | null {
  const code = (err as { code?: unknown })?.code;
  if (typeof code === 'number' && Number.isInteger(code)) return code;
  const responseStatus = (err as { response?: { status?: unknown } })?.response?.status;
  if (typeof responseStatus === 'number' && Number.isInteger(responseStatus)) return responseStatus;
  return null;
}

async function parseSafeBridgeError(response: Response): Promise<{ code: string; message: string }> {
  try {
    const raw = await response.text();
    if (!raw) {
      return { code: `http_${response.status}`, message: 'Unable to establish messaging session.' };
    }
    const parsed = JSON.parse(raw) as { error?: unknown; code?: unknown };
    const code = typeof parsed.code === 'string' && parsed.code.trim() ? parsed.code.trim() : `http_${response.status}`;
    const rawMsg = typeof parsed.error === 'string' ? parsed.error.trim() : '';
    if (response.status === 401) {
      return { code, message: rawMsg || 'Your sign-in session expired. Please sign in again.' };
    }
    if (response.status === 403) {
      return { code, message: rawMsg || 'Messaging access is unavailable from this origin or account.' };
    }
    if (response.status === 429) {
      return { code, message: 'Too many messaging sign-in attempts. Please wait a moment and retry.' };
    }
    return { code, message: rawMsg || 'Unable to connect to messaging service right now.' };
  } catch {
    return { code: `http_${response.status}`, message: 'Unable to connect to messaging service right now.' };
  }
}

export function createAppwriteAuthSessionManager(deps: AppwriteAuthManagerDependencies) {
  const fetchFn = deps.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const deriveId = deps.deriveUserId ?? deriveAppwriteUserId;

  let cachedIdentity: AppwriteMessagingIdentity | null = null;
  let inFlightPromise: Promise<AppwriteMessagingIdentity> | null = null;
  let inFlightFirebaseUid: string | null = null;
  let sessionEpoch = 0;

  async function exchangeTokenWithBridge(firebaseToken: string): Promise<AuthBridgeExchangeResponse> {
    const response = await fetchFn(deps.authBridgeUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${firebaseToken}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });

    if (!response.ok) {
      const parsed = await parseSafeBridgeError(response);
      throw new AppwriteAuthBridgeError(parsed.message, {
        status: response.status,
        code: parsed.code,
      });
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new AppwriteAuthBridgeError('Invalid response from messaging authentication bridge.', {
        status: response.status,
        code: 'invalid_bridge_response',
      });
    }

    const tokenId = typeof (payload as { tokenId?: unknown })?.tokenId === 'string'
      ? (payload as { tokenId: string }).tokenId.trim()
      : '';
    const secret = typeof (payload as { secret?: unknown })?.secret === 'string'
      ? (payload as { secret: string }).secret.trim()
      : '';
    const expiresInSeconds =
      typeof (payload as { expiresInSeconds?: unknown })?.expiresInSeconds === 'number'
        ? (payload as { expiresInSeconds: number }).expiresInSeconds
        : undefined;

    if (!tokenId || !secret) {
      throw new AppwriteAuthBridgeError('Incomplete messaging token returned by authentication bridge.', {
        status: response.status,
        code: 'invalid_bridge_token',
      });
    }

    return { tokenId, secret, expiresInSeconds };
  }

  async function checkExistingMatchingSession(
    firebaseUid: string,
    expectedAppwriteId: string,
    reqId: string
  ): Promise<boolean> {
    try {
      const account = await deps.account.get();
      const linkedUid = typeof account.prefs?.firebaseUid === 'string' ? account.prefs.firebaseUid.trim() : '';
      const matched = account.$id === expectedAppwriteId && linkedUid === firebaseUid;
      logMessagingDiagnostic('appwrite.account.get_ok', {
        reqId,
        expectedTag: maskAppwriteUserId(expectedAppwriteId),
        actualTag: maskAppwriteUserId(account.$id),
        hasLinkedUid: Boolean(linkedUid),
        matched,
      });
      if (matched) {
        return true;
      }
      // Different Appwrite user is currently active in browser cookies: clear it cleanly first.
      logMessagingDiagnostic('appwrite.session.mismatch_clearing', {
        reqId,
        expectedTag: maskAppwriteUserId(expectedAppwriteId),
        actualTag: maskAppwriteUserId(account.$id),
      });
      try {
        await deps.account.deleteSession({ sessionId: 'current' });
      } catch {
        // Ignore session cleanup failures before creating replacement session
      }
      return false;
    } catch (err) {
      const status = getHttpStatusFromError(err);
      logMessagingDiagnostic('appwrite.account.get_error', {
        reqId,
        expectedTag: maskAppwriteUserId(expectedAppwriteId),
        status: status ?? null,
      });
      if (status === 401 || status === 403 || status === 404) {
        return false;
      }
      // Network or transient error checking session; proceed carefully or propagate network failure
      return false;
    }
  }

  async function establishSession(
    firebaseUser: FirebaseTokenUserLike,
    epoch: number,
    reqId: string
  ): Promise<AppwriteMessagingIdentity> {
    const firebaseUid = firebaseUser.uid.trim();
    if (!firebaseUid) {
      throw new AppwriteAuthBridgeError('Sign in to access messages.', { code: 'unauthenticated' });
    }

    const expectedAppwriteId = await deriveId(firebaseUid);
    const expectedTag = maskAppwriteUserId(expectedAppwriteId);
    logMessagingDiagnostic('appwrite.session.ensure_start', {
      reqId,
      epoch,
      expectedTag,
      hasCachedIdentity: Boolean(cachedIdentity),
    });

    if (
      cachedIdentity &&
      cachedIdentity.firebaseUid === firebaseUid &&
      cachedIdentity.appwriteUserId === expectedAppwriteId
    ) {
      const stillValid = await checkExistingMatchingSession(firebaseUid, expectedAppwriteId, reqId);
      if (epoch !== sessionEpoch) {
        logMessagingDiagnostic('appwrite.session.cancelled', { reqId, stage: 'post_cache_check', epoch });
        throw new AppwriteAuthBridgeError('Messaging sign-in was cancelled.', { code: 'session_cancelled' });
      }
      if (stillValid) {
        logMessagingDiagnostic('appwrite.session.reused_cached', { reqId, epoch, accountTag: expectedTag });
        return cachedIdentity;
      }
      cachedIdentity = null;
    } else {
      const existingMatches = await checkExistingMatchingSession(firebaseUid, expectedAppwriteId, reqId);
      if (epoch !== sessionEpoch) {
        logMessagingDiagnostic('appwrite.session.cancelled', { reqId, stage: 'post_existing_check', epoch });
        throw new AppwriteAuthBridgeError('Messaging sign-in was cancelled.', { code: 'session_cancelled' });
      }
      if (existingMatches) {
        cachedIdentity = {
          appwriteUserId: expectedAppwriteId,
          firebaseUid,
        };
        logMessagingDiagnostic('appwrite.session.reused_cookie', { reqId, epoch, accountTag: expectedTag });
        return cachedIdentity;
      }
    }

    let firebaseToken = await firebaseUser.getIdToken(false);
    if (!firebaseToken) {
      firebaseToken = await firebaseUser.getIdToken(true);
    }
    if (!firebaseToken) {
      throw new AppwriteAuthBridgeError('Unable to verify your Firebase session.', {
        code: 'missing_firebase_token',
      });
    }
    if (epoch !== sessionEpoch) {
      logMessagingDiagnostic('appwrite.session.cancelled', { reqId, stage: 'post_firebase_token', epoch });
      throw new AppwriteAuthBridgeError('Messaging sign-in was cancelled.', { code: 'session_cancelled' });
    }

    let bridgeToken: AuthBridgeExchangeResponse;
    try {
      logMessagingDiagnostic('appwrite.bridge.exchange_start', { reqId, attempt: 1, expectedTag });
      bridgeToken = await exchangeTokenWithBridge(firebaseToken);
      logMessagingDiagnostic('appwrite.bridge.exchange_ok', { reqId, attempt: 1, expectedTag });
    } catch (err) {
      const bridgeStatus = err instanceof AppwriteAuthBridgeError ? err.status : null;
      logMessagingDiagnostic('appwrite.bridge.exchange_error', { reqId, attempt: 1, status: bridgeStatus });
      if (err instanceof AppwriteAuthBridgeError && err.status === 401) {
        const refreshedToken = await firebaseUser.getIdToken(true);
        if (epoch !== sessionEpoch) {
          logMessagingDiagnostic('appwrite.session.cancelled', { reqId, stage: 'post_token_refresh', epoch });
          throw new AppwriteAuthBridgeError('Messaging sign-in was cancelled.', { code: 'session_cancelled' });
        }
        logMessagingDiagnostic('appwrite.bridge.exchange_start', { reqId, attempt: 2, expectedTag });
        bridgeToken = await exchangeTokenWithBridge(refreshedToken);
        logMessagingDiagnostic('appwrite.bridge.exchange_ok', { reqId, attempt: 2, expectedTag });
      } else {
        throw err;
      }
    }

    if (epoch !== sessionEpoch) {
      logMessagingDiagnostic('appwrite.session.cancelled', { reqId, stage: 'post_bridge', epoch });
      throw new AppwriteAuthBridgeError('Messaging sign-in was cancelled.', { code: 'session_cancelled' });
    }

    await deps.account.createSession({
      tokenId: bridgeToken.tokenId,
      secret: bridgeToken.secret,
    });
    logMessagingDiagnostic('appwrite.session.created', { reqId, epoch, expectedTag });

    if (epoch !== sessionEpoch) {
      logMessagingDiagnostic('appwrite.session.cancelled', { reqId, stage: 'post_create_session', epoch });
      try {
        await deps.account.deleteSession({ sessionId: 'current' });
      } catch {
        // Best-effort cleanup of a session created after sign-out/switch
      }
      throw new AppwriteAuthBridgeError('Messaging sign-in was cancelled.', { code: 'session_cancelled' });
    }

    const verifiedAccount = await deps.account.get();
    const linkedUid =
      typeof verifiedAccount.prefs?.firebaseUid === 'string'
        ? verifiedAccount.prefs.firebaseUid.trim()
        : '';

    if (epoch !== sessionEpoch) {
      logMessagingDiagnostic('appwrite.session.cancelled', { reqId, stage: 'post_verify_get', epoch });
      try {
        await deps.account.deleteSession({ sessionId: 'current' });
      } catch {
        // Best-effort cleanup of a session created after sign-out/switch
      }
      throw new AppwriteAuthBridgeError('Messaging sign-in was cancelled.', { code: 'session_cancelled' });
    }

    if (verifiedAccount.$id !== expectedAppwriteId || linkedUid !== firebaseUid) {
      logMessagingDiagnostic('appwrite.session.identity_mismatch', {
        reqId,
        expectedTag,
        actualTag: maskAppwriteUserId(verifiedAccount.$id),
        hasLinkedUid: Boolean(linkedUid),
      });
      try {
        await deps.account.deleteSession({ sessionId: 'current' });
      } catch {
        // Ignore cleanup failure
      }
      throw new AppwriteAuthBridgeError('Messaging account verification mismatch.', {
        code: 'identity_mismatch',
      });
    }

    cachedIdentity = {
      appwriteUserId: verifiedAccount.$id,
      firebaseUid,
    };
    logMessagingDiagnostic('appwrite.session.verified', {
      reqId,
      epoch,
      accountTag: maskAppwriteUserId(verifiedAccount.$id),
    });
    return cachedIdentity;
  }

  return {
    async ensureSession(firebaseUser: FirebaseTokenUserLike): Promise<AppwriteMessagingIdentity> {
      const cleanUid = firebaseUser.uid.trim();
      if (inFlightPromise && inFlightFirebaseUid === cleanUid) {
        return inFlightPromise;
      }

      if (inFlightFirebaseUid && inFlightFirebaseUid !== cleanUid) {
        sessionEpoch += 1;
        cachedIdentity = null;
      }

      const epoch = sessionEpoch;
      const reqId = nextMessagingRequestId('auth');
      const promise = establishSession(firebaseUser, epoch, reqId).finally(() => {
        if (inFlightPromise === promise) {
          inFlightPromise = null;
          inFlightFirebaseUid = null;
        }
      });

      inFlightPromise = promise;
      inFlightFirebaseUid = cleanUid;
      return promise;
    },

    async clearSession(): Promise<void> {
      sessionEpoch += 1;
      cachedIdentity = null;
      inFlightPromise = null;
      inFlightFirebaseUid = null;
      logMessagingDiagnostic('appwrite.session.clear_start', { epoch: sessionEpoch });
      try {
        await deps.account.deleteSession({ sessionId: 'current' });
        logMessagingDiagnostic('appwrite.session.clear_ok', { epoch: sessionEpoch });
      } catch (err) {
        const status = getHttpStatusFromError(err);
        logMessagingDiagnostic('appwrite.session.clear_error', {
          epoch: sessionEpoch,
          status: status ?? null,
        });
        if (status !== 401 && status !== 404) {
          // Best-effort sign-out cleanup; do not block Firebase sign-out
        }
      }
    },

    getCachedIdentity(): AppwriteMessagingIdentity | null {
      return cachedIdentity;
    },
  };
}

let defaultManager: ReturnType<typeof createAppwriteAuthSessionManager> | undefined;

function getDefaultAuthManager() {
  if (defaultManager) return defaultManager;
  const services = getAppwriteServices();
  defaultManager = createAppwriteAuthSessionManager({
    authBridgeUrl: services.config.authBridgeUrl,
    account: services.account,
  });
  return defaultManager;
}

export function ensureAppwriteSession(firebaseUser: FirebaseTokenUserLike): Promise<AppwriteMessagingIdentity> {
  return getDefaultAuthManager().ensureSession(firebaseUser);
}

export async function clearAppwriteSession(): Promise<void> {
  if (!defaultManager) return;
  await defaultManager.clearSession();
}
