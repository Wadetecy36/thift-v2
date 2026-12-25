import { DEFAULT_FIREBASE_PROJECT_ID, extractBearerToken } from './auth';
import {
  generateServerObjectKey,
  isValidUuid,
  parseAndValidateObjectKey,
} from './keys';
import {
  enforcePreAuthIpLimit,
  enforceUserWriteLimit,
  type RateLimiter,
} from './rateLimit';
import {
  resolveSignedUrlTtlSeconds,
  signMediaObjectAccess,
  verifyMediaObjectSignature,
} from './signing';
import { verifyConversationParticipant } from './supabase';
import { type VerifiedFirebaseToken, type WorkerEnv, WorkerHttpError } from './types';
import {
  readRequestBodyWithLimit,
  resolveMaxUploadBytes,
  validateUploadedImageRequest,
} from './validation';

const MAX_JSON_BODY_BYTES = 4096;

export interface HandlerDeps {
  verifyIdToken: (token: string, projectId?: string) => Promise<VerifiedFirebaseToken>;
  verifyConversationParticipant: typeof verifyConversationParticipant;
  fetchFn?: typeof fetch;
  rateLimiter: RateLimiter;
  nowMs: () => number;
}

export function jsonResponse(
  payload: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export function methodNotAllowed(allowedMethods: readonly string[]): Response {
  return jsonResponse(
    {
      ok: false,
      error: {
        code: 'method_not_allowed',
        message: 'HTTP method is not allowed for this endpoint.',
      },
    },
    405,
    { Allow: allowedMethods.join(', ') }
  );
}

function getFirebaseProjectId(env: WorkerEnv): string {
  return env.FIREBASE_PROJECT_ID?.trim() || DEFAULT_FIREBASE_PROJECT_ID;
}

function requireMediaBucket(env: WorkerEnv) {
  if (!env.MEDIA_BUCKET) {
    throw new WorkerHttpError({
      status: 500,
      code: 'storage_not_configured',
      message: 'Media storage bucket is not configured.',
    });
  }
  return env.MEDIA_BUCKET;
}

async function authenticateRequest(
  request: Request,
  env: WorkerEnv,
  deps: HandlerDeps
): Promise<VerifiedFirebaseToken> {
  const token = extractBearerToken(request.headers.get('authorization'));
  return deps.verifyIdToken(token, getFirebaseProjectId(env));
}

export async function handleHealth(request: Request): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return methodNotAllowed(['GET', 'HEAD', 'OPTIONS']);
  }
  if (method === 'HEAD') {
    return new Response(null, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
  return jsonResponse({ ok: true, service: 'thrifted-media-worker' }, 200);
}

export async function handleUploadMedia(
  request: Request,
  env: WorkerEnv,
  deps: HandlerDeps
): Promise<Response> {
  if (request.method.toUpperCase() !== 'POST') {
    return methodNotAllowed(['POST', 'OPTIONS']);
  }

  await enforcePreAuthIpLimit(deps.rateLimiter, request, env, 'write');
  const auth = await authenticateRequest(request, env, deps);
  await enforceUserWriteLimit(deps.rateLimiter, auth.uid, env);

  const bucket = requireMediaBucket(env);
  const maxUploadBytes = resolveMaxUploadBytes(env);
  const validated = await validateUploadedImageRequest(request, maxUploadBytes);

  if (validated.purpose === 'messages') {
    if (!validated.conversationId) {
      throw new WorkerHttpError({
        status: 400,
        code: 'invalid_conversation_id',
        message: 'A valid conversationId UUID is required for message attachments.',
      });
    }
    await deps.verifyConversationParticipant({
      env,
      firebaseIdToken: auth.rawToken,
      viewerUid: auth.uid,
      conversationId: validated.conversationId,
      fetchFn: deps.fetchFn,
    });
  }

  const objectKey = generateServerObjectKey({
    ownerUid: auth.uid,
    purpose: validated.purpose,
    mimeType: validated.contentType,
    conversationId: validated.conversationId,
  });
  const uploadedAt = new Date(deps.nowMs()).toISOString();
  const isPublicPurpose =
    validated.purpose === 'listings' || validated.purpose === 'avatars';

  const customMetadata: Record<string, string> = {
    ownerUid: auth.uid,
    purpose: validated.purpose,
    uploadedAt,
  };
  if (validated.conversationId) {
    customMetadata.conversationId = validated.conversationId;
  }

  await bucket.put(objectKey, validated.bytes, {
    httpMetadata: {
      contentType: validated.contentType,
      cacheControl: isPublicPurpose ? 'public, max-age=300' : 'private, no-store',
    },
    customMetadata,
  });

  const baseUrl = new URL(request.url);
  const objectUrl = `${baseUrl.origin}/v1/media/${objectKey}`;

  return jsonResponse(
    {
      ok: true,
      key: objectKey,
      purpose: validated.purpose,
      conversationId: validated.conversationId,
      contentType: validated.contentType,
      sizeBytes: validated.sizeBytes,
      uploadedAt,
      url: isPublicPurpose ? objectUrl : null,
      signedUrl: null,
      expiresAt: null,
    },
    201
  );
}

export async function handleSignMediaUrl(
  request: Request,
  env: WorkerEnv,
  deps: HandlerDeps
): Promise<Response> {
  if (request.method.toUpperCase() !== 'POST') {
    return methodNotAllowed(['POST', 'OPTIONS']);
  }

  await enforcePreAuthIpLimit(deps.rateLimiter, request, env, 'write');
  const auth = await authenticateRequest(request, env, deps);
  await enforceUserWriteLimit(deps.rateLimiter, auth.uid, env);

  const contentType = request.headers.get('content-type') ?? '';
  if (!/^application\/json\b/i.test(contentType)) {
    throw new WorkerHttpError({
      status: 415,
      code: 'unsupported_content_type',
      message: 'Content-Type must be application/json.',
    });
  }

  const rawBody = await readRequestBodyWithLimit(request, MAX_JSON_BODY_BYTES);
  let body: { key?: unknown; conversationId?: unknown; ttlSeconds?: unknown };
  try {
    body = JSON.parse(new TextDecoder().decode(rawBody)) as {
      key?: unknown;
      conversationId?: unknown;
      ttlSeconds?: unknown;
    };
  } catch {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_json',
      message: 'Malformed JSON body.',
    });
  }

  if (!body || typeof body.key !== 'string') {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_object_key',
      message: 'A valid media object key is required.',
    });
  }

  const parsedKey = parseAndValidateObjectKey(body.key);

  if (parsedKey.isPublicPurpose) {
    throw new WorkerHttpError({
      status: 400,
      code: 'signing_not_required_for_public_media',
      message: 'Public listings and avatars media can be retrieved directly without signing.',
    });
  }

  if (parsedKey.purpose !== 'messages' || !parsedKey.conversationId) {
    throw new WorkerHttpError({
      status: 403,
      code: 'forbidden_signing_scope',
      message: 'Signed retrieval URLs are restricted to conversation message attachments.',
    });
  }

  if (body.conversationId !== undefined && body.conversationId !== null) {
    if (typeof body.conversationId !== 'string' || !isValidUuid(body.conversationId)) {
      throw new WorkerHttpError({
        status: 400,
        code: 'invalid_conversation_id',
        message: 'Invalid conversationId UUID.',
      });
    }
    if (body.conversationId.trim().toLowerCase() !== parsedKey.conversationId) {
      throw new WorkerHttpError({
        status: 403,
        code: 'cross_conversation_access_denied',
        message: 'Attachment does not belong to the specified conversation.',
      });
    }
  }

  const bucket = requireMediaBucket(env);
  const head = await bucket.head(parsedKey.key);
  if (!head) {
    throw new WorkerHttpError({
      status: 404,
      code: 'object_not_found',
      message: 'Media object not found.',
    });
  }

  if (
    head.customMetadata?.conversationId &&
    head.customMetadata.conversationId.toLowerCase() !== parsedKey.conversationId
  ) {
    throw new WorkerHttpError({
      status: 403,
      code: 'cross_conversation_access_denied',
      message: 'Attachment conversation metadata mismatch.',
    });
  }

  // Always verify Supabase conversation participation using the caller's Firebase JWT;
  // object ownership alone must NEVER grant signed access to private chat attachments.
  await deps.verifyConversationParticipant({
    env,
    firebaseIdToken: auth.rawToken,
    viewerUid: auth.uid,
    conversationId: parsedKey.conversationId,
    fetchFn: deps.fetchFn,
  });

  if (!env.MEDIA_SIGNING_SECRET) {
    throw new WorkerHttpError({
      status: 500,
      code: 'signing_secret_unconfigured',
      message: 'Media URL signing is not configured.',
    });
  }

  const ttlSeconds = resolveSignedUrlTtlSeconds(env, body.ttlSeconds);
  const signed = await signMediaObjectAccess({
    objectKey: parsedKey.key,
    secret: env.MEDIA_SIGNING_SECRET,
    ttlSeconds,
    nowSeconds: Math.floor(deps.nowMs() / 1000),
  });

  const origin = new URL(request.url).origin;
  const signedUrl = `${origin}/v1/media/${parsedKey.key}?exp=${signed.expiresAt}&sig=${encodeURIComponent(
    signed.signature
  )}`;

  return jsonResponse({
    ok: true,
    key: parsedKey.key,
    conversationId: parsedKey.conversationId,
    signedUrl,
    expiresAt: signed.expiresAt,
  });
}

export async function handleMediaObjectRequest(
  request: Request,
  rawKey: string,
  env: WorkerEnv,
  deps: HandlerDeps
): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'DELETE') {
    return methodNotAllowed(['GET', 'HEAD', 'DELETE', 'OPTIONS']);
  }

  const parsedKey = parseAndValidateObjectKey(rawKey);
  const bucket = requireMediaBucket(env);

  if (method === 'DELETE') {
    await enforcePreAuthIpLimit(deps.rateLimiter, request, env, 'write');
    const auth = await authenticateRequest(request, env, deps);
    await enforceUserWriteLimit(deps.rateLimiter, auth.uid, env);

    if (parsedKey.ownerUid !== auth.uid) {
      throw new WorkerHttpError({
        status: 403,
        code: 'forbidden_object_access',
        message: 'You do not have permission to delete this media object.',
      });
    }

    const head = await bucket.head(parsedKey.key);
    if (!head) {
      throw new WorkerHttpError({
        status: 404,
        code: 'object_not_found',
        message: 'Media object not found.',
      });
    }

    if (head.customMetadata?.ownerUid && head.customMetadata.ownerUid !== auth.uid) {
      throw new WorkerHttpError({
        status: 403,
        code: 'forbidden_object_access',
        message: 'You do not have permission to delete this media object.',
      });
    }

    await bucket.delete(parsedKey.key);
    return jsonResponse({
      ok: true,
      deleted: true,
      key: parsedKey.key,
    });
  }

  // GET / HEAD retrieval through the Worker (R2 remains strictly private)
  await enforcePreAuthIpLimit(deps.rateLimiter, request, env, 'read');

  let cacheControl = 'private, no-store';

  if (parsedKey.isPublicPurpose) {
    // Only listings/ and avatars/ are publicly retrievable through the Worker
    cacheControl = 'public, max-age=300';
  } else if (parsedKey.purpose === 'messages') {
    // Private chat attachments require a valid, short-lived HMAC signature minted
    // after Supabase conversation participation verification (never raw Bearer ownership).
    const url = new URL(request.url);
    const expParam = url.searchParams.get('exp');
    const sigParam = url.searchParams.get('sig');
    if (expParam === null && sigParam === null) {
      throw new WorkerHttpError({
        status: 401,
        code: 'signed_url_required',
        message: 'A valid signed retrieval URL is required for private message attachments.',
      });
    }

    await verifyMediaObjectSignature({
      objectKey: parsedKey.key,
      expParam,
      sigParam,
      secret: env.MEDIA_SIGNING_SECRET,
      nowSeconds: Math.floor(deps.nowMs() / 1000),
    });
    cacheControl = 'private, no-store';
  } else {
    // Internal/default 'media' purpose remains restricted to authenticated owner
    const auth = await authenticateRequest(request, env, deps);
    if (parsedKey.ownerUid !== auth.uid) {
      throw new WorkerHttpError({
        status: 403,
        code: 'forbidden_object_access',
        message: 'You do not have permission to access this media object.',
      });
    }
  }

  const applyObjectResponseHeaders = (meta: {
    size: number;
    etag?: string;
    httpEtag?: string;
    customMetadata?: Record<string, string>;
  }): Headers => {
    if (meta.customMetadata?.ownerUid && meta.customMetadata.ownerUid !== parsedKey.ownerUid) {
      throw new WorkerHttpError({
        status: 403,
        code: 'forbidden_object_access',
        message: 'Media object ownership metadata mismatch.',
      });
    }
    if (
      parsedKey.conversationId &&
      meta.customMetadata?.conversationId &&
      meta.customMetadata.conversationId.toLowerCase() !== parsedKey.conversationId
    ) {
      throw new WorkerHttpError({
        status: 403,
        code: 'cross_conversation_access_denied',
        message: 'Attachment conversation metadata mismatch.',
      });
    }

    const headers = new Headers();
    headers.set('Content-Type', parsedKey.expectedMime);
    headers.set('Content-Length', String(meta.size));
    headers.set('Content-Disposition', 'inline');
    headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
    headers.set('Cache-Control', cacheControl);
    if (meta.httpEtag || meta.etag) {
      headers.set('ETag', meta.httpEtag ?? meta.etag!);
    }
    return headers;
  };

  if (method === 'HEAD') {
    const headObj = await bucket.head(parsedKey.key);
    if (!headObj) {
      throw new WorkerHttpError({
        status: 404,
        code: 'object_not_found',
        message: 'Media object not found.',
      });
    }
    return new Response(null, { status: 200, headers: applyObjectResponseHeaders(headObj) });
  }

  const getObj = await bucket.get(parsedKey.key);
  if (!getObj) {
    throw new WorkerHttpError({
      status: 404,
      code: 'object_not_found',
      message: 'Media object not found.',
    });
  }

  return new Response(getObj.body, {
    status: 200,
    headers: applyObjectResponseHeaders(getObj),
  });
}
