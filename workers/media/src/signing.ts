import { base64UrlToUint8Array, uint8ArrayToBase64Url } from './auth';
import { type WorkerEnv, WorkerHttpError } from './types';

export const DEFAULT_SIGNED_URL_TTL_SECONDS = 300; // 5 minutes
export const MAX_SIGNED_URL_TTL_SECONDS = 900; // 15 minutes max
const MIN_SECRET_LENGTH = 16;

export function resolveSignedUrlTtlSeconds(
  env: Pick<WorkerEnv, 'SIGNED_URL_TTL_SECONDS'>,
  requestedTtlSeconds?: unknown
): number {
  const envRaw = env.SIGNED_URL_TTL_SECONDS?.trim();
  const envDefault = envRaw ? Number.parseInt(envRaw, 10) : DEFAULT_SIGNED_URL_TTL_SECONDS;
  const fallback =
    Number.isFinite(envDefault) && envDefault > 0
      ? Math.min(envDefault, MAX_SIGNED_URL_TTL_SECONDS)
      : DEFAULT_SIGNED_URL_TTL_SECONDS;

  if (requestedTtlSeconds === undefined || requestedTtlSeconds === null) {
    return fallback;
  }

  if (typeof requestedTtlSeconds !== 'number' || !Number.isInteger(requestedTtlSeconds)) {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_ttl',
      message: 'Signed URL TTL must be an integer number of seconds.',
    });
  }

  if (requestedTtlSeconds < 30 || requestedTtlSeconds > MAX_SIGNED_URL_TTL_SECONDS) {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_ttl',
      message: `Signed URL TTL must be between 30 and ${MAX_SIGNED_URL_TTL_SECONDS} seconds.`,
    });
  }

  return requestedTtlSeconds;
}

async function importHmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  const cleanSecret = secret.trim();
  if (cleanSecret.length < MIN_SECRET_LENGTH) {
    throw new WorkerHttpError({
      status: 500,
      code: 'signing_secret_unconfigured',
      message: 'Media URL signing is not configured.',
    });
  }

  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(cleanSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage]
  );
}

function buildSigningPayload(
  objectKey: string,
  expiresAtSeconds: number
): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(`GET\n${objectKey}\n${expiresAtSeconds}`);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const copy = new Uint8Array(buffer);
  copy.set(encoded);
  return copy;
}

export async function signMediaObjectAccess(params: {
  objectKey: string;
  secret: string;
  ttlSeconds: number;
  nowSeconds?: number;
}): Promise<{ expiresAt: number; signature: string }> {
  const nowSeconds = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ttl = Math.min(Math.max(Math.trunc(params.ttlSeconds), 30), MAX_SIGNED_URL_TTL_SECONDS);
  const expiresAt = nowSeconds + ttl;

  const key = await importHmacKey(params.secret, 'sign');
  const macBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    buildSigningPayload(params.objectKey, expiresAt)
  );
  return {
    expiresAt,
    signature: uint8ArrayToBase64Url(new Uint8Array(macBuffer)),
  };
}

export async function verifyMediaObjectSignature(params: {
  objectKey: string;
  expParam: string | null;
  sigParam: string | null;
  secret: string | undefined;
  nowSeconds?: number;
}): Promise<{ expiresAt: number; remainingSeconds: number }> {
  if (!params.secret || params.secret.trim().length < MIN_SECRET_LENGTH) {
    throw new WorkerHttpError({
      status: 403,
      code: 'signed_urls_disabled',
      message: 'Signed media URLs are not enabled.',
    });
  }

  if (!params.expParam || !params.sigParam || !/^\d+$/.test(params.expParam)) {
    throw new WorkerHttpError({
      status: 403,
      code: 'invalid_signature',
      message: 'Media access signature is invalid.',
    });
  }

  const expiresAt = Number.parseInt(params.expParam, 10);
  const nowSeconds = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(expiresAt) || nowSeconds >= expiresAt) {
    throw new WorkerHttpError({
      status: 403,
      code: 'signature_expired',
      message: 'Media access URL has expired.',
    });
  }

  let signatureBytes: Uint8Array<ArrayBuffer>;
  try {
    signatureBytes = base64UrlToUint8Array(params.sigParam);
  } catch {
    throw new WorkerHttpError({
      status: 403,
      code: 'invalid_signature',
      message: 'Media access signature is invalid.',
    });
  }

  const key = await importHmacKey(params.secret, 'verify');
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    signatureBytes,
    buildSigningPayload(params.objectKey, expiresAt)
  );

  if (!valid) {
    throw new WorkerHttpError({
      status: 403,
      code: 'invalid_signature',
      message: 'Media access signature is invalid.',
    });
  }

  return {
    expiresAt,
    remainingSeconds: Math.max(1, expiresAt - nowSeconds),
  };
}
