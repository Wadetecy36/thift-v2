import { getFirebaseAuth } from '../firebase/client';

export const MAX_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MiB — matches Cloudflare Worker limit
export const ALLOWED_MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type MediaImageMimeType = (typeof ALLOWED_MEDIA_MIME_TYPES)[number];
export type MediaPurpose = 'listings' | 'avatars' | 'messages' | 'media';

export interface MediaWorkerEnvironment {
  VITE_MEDIA_WORKER_URL?: string;
}

export interface MediaAuthProvider {
  getIdToken(forceRefresh?: boolean): Promise<string | null>;
}

export interface UploadedMediaResult {
  key: string;
  purpose: MediaPurpose;
  conversationId: string | null;
  contentType: MediaImageMimeType;
  sizeBytes: number;
  uploadedAt: string;
  /** Direct HTTPS retrieval URL for public purposes (`listings`, `avatars`). Null for `messages`. */
  url: string | null;
}

export interface SignedMediaResult {
  key: string;
  conversationId: string | null;
  signedUrl: string;
  expiresAt: number;
}

export class MediaClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds: number | null;

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfterSeconds: number | null = null
  ) {
    super(message);
    this.name = 'MediaClientError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STANDARD_KEY_REGEX =
  /^([A-Za-z0-9._:-]{1,128})\/(listings|avatars|media)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp)$/;
const MESSAGE_KEY_REGEX =
  /^([A-Za-z0-9._:-]{1,128})\/(messages)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp)$/;
const TRAVERSAL_REGEX = /(^\/|(^|\/)\.\.(\/|$))/;

const SIGNED_URL_REFRESH_BUFFER_SECONDS = 30;
const DEFAULT_SIGN_TTL_SECONDS = 180;

function readRuntimeEnv(): MediaWorkerEnvironment {
  const metaEnv = (import.meta as unknown as { env?: MediaWorkerEnvironment }).env;
  if (metaEnv && typeof metaEnv === 'object') {
    return metaEnv;
  }
  const processEnv = (
    globalThis as { process?: { env?: MediaWorkerEnvironment } }
  ).process?.env;
  return processEnv ?? {};
}

export function readMediaWorkerBaseUrl(
  env: MediaWorkerEnvironment = readRuntimeEnv()
): string {
  const candidate = env.VITE_MEDIA_WORKER_URL?.trim();
  if (!candidate) {
    throw new MediaClientError(
      500,
      'media_worker_url_not_configured',
      'Media Worker URL is not configured. Set VITE_MEDIA_WORKER_URL for the target environment.'
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new MediaClientError(
      500,
      'invalid_worker_url',
      'Media Worker URL must be a valid HTTPS URL or localhost development URL.'
    );
  }

  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new MediaClientError(
      500,
      'insecure_worker_url',
      'Media Worker URL must use HTTPS.'
    );
  }

  return parsed.toString().replace(/\/+$/, '');
}

export function normalizeMediaMime(rawMime: string): MediaImageMimeType | null {
  const base = rawMime.trim().toLowerCase().split(';', 1)[0]?.trim() ?? '';
  if (base === 'image/jpg' || base === 'image/jpeg') return 'image/jpeg';
  if (base === 'image/png') return 'image/png';
  if (base === 'image/webp') return 'image/webp';
  return null;
}

export interface MediaFileLike {
  name?: string;
  type: string;
  size: number;
}

export function validateMediaFile(file: MediaFileLike): string | null {
  const displayName = file.name?.trim() || 'Selected file';
  const normalized = normalizeMediaMime(file.type || '');
  if (!normalized) {
    return `"${displayName}" must be a JPEG, PNG, or WebP image.`;
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return `"${displayName}" is empty.`;
  }
  if (file.size > MAX_MEDIA_UPLOAD_BYTES) {
    return `"${displayName}" exceeds the 5 MiB upload limit.`;
  }
  return null;
}

export function isValidR2MediaKey(
  key: string,
  expectedPurpose?: MediaPurpose,
  expectedOwnerUid?: string
): boolean {
  if (!key || TRAVERSAL_REGEX.test(key) || key.length > 512) {
    return false;
  }

  const standardMatch = STANDARD_KEY_REGEX.exec(key);
  if (standardMatch) {
    const [, uid, purpose] = standardMatch;
    if (expectedPurpose && purpose !== expectedPurpose) return false;
    if (expectedOwnerUid !== undefined && uid !== expectedOwnerUid) return false;
    return true;
  }

  const messageMatch = MESSAGE_KEY_REGEX.exec(key);
  if (messageMatch) {
    const [, uid, purpose] = messageMatch;
    if (expectedPurpose && purpose !== expectedPurpose) return false;
    if (expectedOwnerUid !== undefined && uid !== expectedOwnerUid) return false;
    return true;
  }

  return false;
}

export function extractConversationIdFromMessageKey(key: string): string | null {
  const match = MESSAGE_KEY_REGEX.exec(key.trim());
  return match ? match[3].toLowerCase() : null;
}

export function isPublicR2Purpose(purpose: MediaPurpose): boolean {
  return purpose === 'listings' || purpose === 'avatars';
}

/**
 * Resolves a public Worker URL (`https://.../v1/media/<key>`) for non-private
 * R2 purposes (`listings`, `avatars`). Never builds public URLs for `messages/`.
 */
export function buildPublicMediaUrl(key: string, baseUrl?: string): string | null {
  const trimmed = key.trim();
  const standardMatch = STANDARD_KEY_REGEX.exec(trimmed);
  if (!standardMatch) return null;
  const purpose = standardMatch[2] as MediaPurpose;
  if (!isPublicR2Purpose(purpose)) return null;
  const cleanBase = (baseUrl ?? readMediaWorkerBaseUrl()).replace(/\/+$/, '');
  return `${cleanBase}/v1/media/${trimmed}`;
}

/**
 * Extracts an R2 object key from either a raw R2 key or a full Worker media URL.
 */
export function extractR2MediaKeyFromUrl(
  value: string | null | undefined,
  expectedPurpose?: MediaPurpose,
  baseUrl?: string
): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (isValidR2MediaKey(trimmed, expectedPurpose)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const workerOrigin = new URL(baseUrl ?? readMediaWorkerBaseUrl()).origin;
    if (parsed.origin !== workerOrigin) {
      return null;
    }
    const prefix = '/v1/media/';
    if (!parsed.pathname.startsWith(prefix)) {
      return null;
    }
    const key = parsed.pathname.slice(prefix.length);
    return isValidR2MediaKey(key, expectedPurpose) ? key : null;
  } catch {
    return null;
  }
}

function getDefaultFirebaseAuthProvider(): MediaAuthProvider {
  return {
    async getIdToken(forceRefresh = false): Promise<string | null> {
      const user = getFirebaseAuth().currentUser;
      if (!user) return null;
      return user.getIdToken(forceRefresh);
    },
  };
}

interface ParsedErrorBody {
  error?: unknown;
  message?: unknown;
}

async function parseWorkerErrorResponse(
  response: Response,
  fallbackMessage: string
): Promise<MediaClientError> {
  const retryAfterHeader = response.headers.get('Retry-After');
  const retryAfterSeconds =
    retryAfterHeader && /^\d+$/.test(retryAfterHeader.trim())
      ? Number(retryAfterHeader.trim())
      : null;

  let code = `http_${response.status}`;
  let message = fallbackMessage;

  try {
    const body = (await response.json()) as ParsedErrorBody;
    if (typeof body?.error === 'string' && body.error.trim()) {
      code = body.error.trim();
    }
    if (typeof body?.message === 'string' && body.message.trim()) {
      message = body.message.trim();
    }
  } catch {
    // Non-JSON body; retain fallback message and HTTP status
  }

  if (response.status === 401 && message === fallbackMessage) {
    message = 'Your session expired. Sign in again to upload or view private media.';
  } else if (response.status === 403 && message === fallbackMessage) {
    message = 'You do not have permission to access this media.';
  } else if (response.status === 413 && message === fallbackMessage) {
    message = 'This image exceeds the 5 MiB upload limit.';
  } else if (response.status === 429 && message === fallbackMessage) {
    message = 'Too many media requests right now. Please wait a moment and try again.';
  }

  return new MediaClientError(response.status, code, message, retryAfterSeconds);
}

function buildUploadDedupeKey(
  purpose: MediaPurpose,
  file: Blob,
  conversationId?: string
): string | null {
  if (typeof File !== 'undefined' && file instanceof File) {
    return `${purpose}|${conversationId ?? ''}|${file.name}|${file.size}|${file.type}|${file.lastModified}`;
  }
  const maybeFile = file as { name?: string; lastModified?: number };
  if (typeof maybeFile.name === 'string') {
    return `${purpose}|${conversationId ?? ''}|${maybeFile.name}|${file.size}|${file.type}|${maybeFile.lastModified ?? 0}`;
  }
  return null;
}

export interface CreateMediaClientOptions {
  baseUrl?: string;
  authProvider?: MediaAuthProvider;
  fetchFn?: typeof fetch;
  nowSeconds?: () => number;
}

export function createMediaClient(options: CreateMediaClientOptions = {}) {
  const getBaseUrl = () =>
    options.baseUrl
      ? readMediaWorkerBaseUrl({ VITE_MEDIA_WORKER_URL: options.baseUrl })
      : readMediaWorkerBaseUrl();
  const authProvider = options.authProvider ?? getDefaultFirebaseAuthProvider();
  const fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const nowSeconds = options.nowSeconds ?? (() => Math.floor(Date.now() / 1000));

  const signedUrlCache = new Map<string, SignedMediaResult>();
  const signInFlight = new Map<string, Promise<SignedMediaResult>>();
  const uploadInFlight = new Map<string, Promise<UploadedMediaResult>>();

  async function requireBearerToken(forceRefresh = false): Promise<string> {
    let token: string | null = null;
    try {
      token = await authProvider.getIdToken(forceRefresh);
    } catch {
      token = null;
    }
    const clean = token?.trim();
    if (!clean) {
      throw new MediaClientError(
        401,
        'auth_token_unavailable',
        'Sign in with your THRIFTED account to upload or access private media.'
      );
    }
    return clean;
  }

  /**
   * Executes an authenticated Worker request, refreshing the Firebase ID token
   * once if the Worker rejects with HTTP 401 (expired/stale token).
   */
  async function fetchWithFirebaseAuth(
    url: string,
    makeInit: (token: string) => RequestInit
  ): Promise<Response> {
    const initialToken = await requireBearerToken(false);
    let response: Response;
    try {
      response = await fetchFn(url, makeInit(initialToken));
    } catch (err) {
      throw new MediaClientError(
        503,
        'network_error',
        err instanceof Error && err.message.trim()
          ? `Could not reach media service: ${err.message.trim()}`
          : 'Could not reach the media service. Check your connection and try again.'
      );
    }

    if (response.status === 401) {
      let refreshedToken: string | null = null;
      try {
        refreshedToken = await authProvider.getIdToken(true);
      } catch {
        refreshedToken = null;
      }
      const cleanRefreshed = refreshedToken?.trim();
      if (cleanRefreshed) {
        try {
          response = await fetchFn(url, makeInit(cleanRefreshed));
        } catch (err) {
          throw new MediaClientError(
            503,
            'network_error',
            err instanceof Error && err.message.trim()
              ? `Could not reach media service: ${err.message.trim()}`
              : 'Could not reach the media service. Check your connection and try again.'
          );
        }
      }
    }

    return response;
  }

  async function uploadMediaInternal(params: {
    file: Blob & { name?: string };
    purpose: MediaPurpose;
    conversationId?: string;
  }): Promise<UploadedMediaResult> {
    const validationErr = validateMediaFile({
      name: params.file.name,
      type: params.file.type,
      size: params.file.size,
    });
    if (validationErr) {
      throw new MediaClientError(400, 'invalid_media_file', validationErr);
    }

    if (params.purpose === 'messages') {
      const convId = params.conversationId?.trim();
      if (!convId || !UUID_REGEX.test(convId)) {
        throw new MediaClientError(
          400,
          'invalid_conversation_id',
          'A valid conversation ID is required to upload chat attachments.'
        );
      }
    } else if (params.conversationId !== undefined) {
      throw new MediaClientError(
        400,
        'unexpected_conversation_id',
        'Conversation IDs are only valid for chat attachment uploads.'
      );
    }

    const baseUrl = getBaseUrl();
    const uploadEndpoint = `${baseUrl}/v1/media`;
    const fileName =
      typeof params.file.name === 'string' && params.file.name.trim()
        ? params.file.name.trim()
        : `upload.${normalizeMediaMime(params.file.type) === 'image/png' ? 'png' : normalizeMediaMime(params.file.type) === 'image/webp' ? 'webp' : 'jpg'}`;

    const buildFormData = () => {
      const formData = new FormData();
      formData.set('file', params.file, fileName);
      formData.set('purpose', params.purpose);
      if (params.purpose === 'messages' && params.conversationId) {
        formData.set('conversationId', params.conversationId.trim());
      }
      return formData;
    };

    const response = await fetchWithFirebaseAuth(uploadEndpoint, (token) => ({
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: buildFormData(),
    }));

    if (!response.ok) {
      throw await parseWorkerErrorResponse(response, 'Image upload failed.');
    }

    const payload = (await response.json()) as {
      ok?: boolean;
      key?: unknown;
      purpose?: unknown;
      conversationId?: unknown;
      contentType?: unknown;
      sizeBytes?: unknown;
      uploadedAt?: unknown;
      url?: unknown;
    };

    if (typeof payload.key !== 'string' || !isValidR2MediaKey(payload.key, params.purpose)) {
      throw new MediaClientError(
        502,
        'invalid_worker_response',
        'Media Worker returned an invalid object key.'
      );
    }

    const resolvedUrl =
      typeof payload.url === 'string' && payload.url.startsWith('http')
        ? payload.url
        : buildPublicMediaUrl(payload.key, baseUrl);

    return {
      key: payload.key,
      purpose: params.purpose,
      conversationId:
        typeof payload.conversationId === 'string' ? payload.conversationId : null,
      contentType:
        normalizeMediaMime(
          typeof payload.contentType === 'string' ? payload.contentType : params.file.type
        ) ?? 'image/jpeg',
      sizeBytes:
        typeof payload.sizeBytes === 'number' ? payload.sizeBytes : params.file.size,
      uploadedAt:
        typeof payload.uploadedAt === 'string'
          ? payload.uploadedAt
          : new Date().toISOString(),
      url: isPublicR2Purpose(params.purpose) ? resolvedUrl : null,
    };
  }

  async function uploadMedia(params: {
    file: Blob & { name?: string };
    purpose: MediaPurpose;
    conversationId?: string;
  }): Promise<UploadedMediaResult> {
    const dedupeKey = buildUploadDedupeKey(
      params.purpose,
      params.file,
      params.conversationId?.trim()
    );
    if (dedupeKey) {
      const existing = uploadInFlight.get(dedupeKey);
      if (existing) return existing;
    }

    const promise = uploadMediaInternal(params).finally(() => {
      if (dedupeKey) uploadInFlight.delete(dedupeKey);
    });
    if (dedupeKey) {
      uploadInFlight.set(dedupeKey, promise);
    }
    return promise;
  }

  async function uploadListingImage(file: Blob & { name?: string }): Promise<UploadedMediaResult> {
    return uploadMedia({ file, purpose: 'listings' });
  }

  async function uploadAvatar(file: Blob & { name?: string }): Promise<UploadedMediaResult> {
    return uploadMedia({ file, purpose: 'avatars' });
  }

  async function uploadMessageAttachment(
    file: Blob & { name?: string },
    conversationId: string
  ): Promise<UploadedMediaResult> {
    return uploadMedia({ file, purpose: 'messages', conversationId });
  }

  async function signMessageAttachment(
    key: string,
    opts?: { conversationId?: string; ttlSeconds?: number; forceRefresh?: boolean }
  ): Promise<SignedMediaResult> {
    const cleanKey = key.trim();
    if (!isValidR2MediaKey(cleanKey, 'messages')) {
      throw new MediaClientError(
        400,
        'invalid_attachment_key',
        'Invalid chat attachment key.'
      );
    }

    const keyConversationId = extractConversationIdFromMessageKey(cleanKey);
    const requestedConversationId = opts?.conversationId?.trim().toLowerCase();
    if (
      requestedConversationId &&
      keyConversationId &&
      requestedConversationId !== keyConversationId
    ) {
      throw new MediaClientError(
        403,
        'cross_conversation_access_denied',
        'Attachment does not belong to this conversation.'
      );
    }

    const cacheKey = `${cleanKey}|${requestedConversationId ?? ''}`;
    if (!opts?.forceRefresh) {
      const cached = signedUrlCache.get(cacheKey);
      if (
        cached &&
        cached.expiresAt - nowSeconds() > SIGNED_URL_REFRESH_BUFFER_SECONDS
      ) {
        return cached;
      }
      const inFlight = signInFlight.get(cacheKey);
      if (inFlight) {
        return inFlight;
      }
    }

    const promise = (async (): Promise<SignedMediaResult> => {
      const baseUrl = getBaseUrl();
      const response = await fetchWithFirebaseAuth(`${baseUrl}/v1/media/sign`, (token) => ({
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          key: cleanKey,
          ...(requestedConversationId ? { conversationId: requestedConversationId } : {}),
          ttlSeconds: opts?.ttlSeconds ?? DEFAULT_SIGN_TTL_SECONDS,
        }),
      }));

      if (!response.ok) {
        signedUrlCache.delete(cacheKey);
        throw await parseWorkerErrorResponse(
          response,
          'Could not authorize private chat attachment.'
        );
      }

      const payload = (await response.json()) as {
        key?: unknown;
        conversationId?: unknown;
        signedUrl?: unknown;
        expiresAt?: unknown;
      };

      if (
        typeof payload.signedUrl !== 'string' ||
        !payload.signedUrl.startsWith('http') ||
        typeof payload.expiresAt !== 'number'
      ) {
        throw new MediaClientError(
          502,
          'invalid_worker_response',
          'Media Worker returned an invalid signed URL payload.'
        );
      }

      const result: SignedMediaResult = {
        key: cleanKey,
        conversationId:
          typeof payload.conversationId === 'string'
            ? payload.conversationId
            : keyConversationId,
        signedUrl: payload.signedUrl,
        expiresAt: payload.expiresAt,
      };
      signedUrlCache.set(cacheKey, result);
      return result;
    })().finally(() => {
      signInFlight.delete(cacheKey);
    });

    signInFlight.set(cacheKey, promise);
    return promise;
  }

  async function deleteMedia(
    key: string,
    opts?: { ignoreNotFound?: boolean }
  ): Promise<boolean> {
    const cleanKey = key.trim();
    if (!isValidR2MediaKey(cleanKey)) {
      throw new MediaClientError(400, 'invalid_object_key', 'Invalid media object key.');
    }

    const baseUrl = getBaseUrl();
    const response = await fetchWithFirebaseAuth(
      `${baseUrl}/v1/media/${cleanKey}`,
      (token) => ({
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
    );

    if (response.status === 404 && opts?.ignoreNotFound) {
      return false;
    }

    if (!response.ok) {
      throw await parseWorkerErrorResponse(response, 'Could not delete media object.');
    }

    for (const cacheKey of signedUrlCache.keys()) {
      if (cacheKey.startsWith(`${cleanKey}|`)) {
        signedUrlCache.delete(cacheKey);
      }
    }
    return true;
  }

  function invalidateSignedUrl(key: string) {
    const cleanKey = key.trim();
    for (const cacheKey of signedUrlCache.keys()) {
      if (cacheKey.startsWith(`${cleanKey}|`)) {
        signedUrlCache.delete(cacheKey);
      }
    }
  }

  function clearSignedUrlCache() {
    signedUrlCache.clear();
  }

  return {
    getBaseUrl,
    uploadMedia,
    uploadListingImage,
    uploadAvatar,
    uploadMessageAttachment,
    signMessageAttachment,
    deleteMedia,
    invalidateSignedUrl,
    clearSignedUrlCache,
  };
}

let defaultMediaClient: ReturnType<typeof createMediaClient> | undefined;

export function getMediaClient() {
  if (!defaultMediaClient) {
    defaultMediaClient = createMediaClient();
  }
  return defaultMediaClient;
}
