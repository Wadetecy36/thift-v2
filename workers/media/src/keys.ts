import { type ImageMimeType, type MediaPurpose, WorkerHttpError } from './types';

export const PUBLIC_MEDIA_PURPOSES = new Set<MediaPurpose>(['listings', 'avatars']);
export const ALLOWED_MEDIA_PURPOSES: readonly MediaPurpose[] = [
  'listings',
  'avatars',
  'messages',
  'media',
];

const UUID_LOWER_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SAFE_UID_REGEX = /^[A-Za-z0-9._:-]{1,128}$/;

const STANDARD_OBJECT_KEY_REGEX =
  /^([A-Za-z0-9._:-]{1,128})\/(listings|avatars|media)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp)$/;
const MESSAGE_OBJECT_KEY_REGEX =
  /^([A-Za-z0-9._:-]{1,128})\/(messages)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp)$/;

const MIME_TO_EXT: Record<ImageMimeType, 'jpg' | 'png' | 'webp'> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EXT_TO_MIME: Record<'jpg' | 'png' | 'webp', ImageMimeType> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export interface ParsedMediaObjectKey {
  key: string;
  ownerUid: string;
  purpose: MediaPurpose;
  conversationId: string | null;
  objectId: string;
  extension: 'jpg' | 'png' | 'webp';
  expectedMime: ImageMimeType;
  isPublicPurpose: boolean;
}

export function isSafeFirebaseUid(uid: unknown): uid is string {
  if (typeof uid !== 'string') return false;
  if (!uid || uid !== uid.trim()) return false;
  if (uid.includes('..') || uid.includes('/') || uid.includes('\\') || uid.includes('\0')) {
    return false;
  }
  return SAFE_UID_REGEX.test(uid);
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_LOWER_REGEX.test(value.trim().toLowerCase());
}

export function normalizeMediaPurpose(rawPurpose: unknown): MediaPurpose {
  if (rawPurpose === undefined || rawPurpose === null || rawPurpose === '') {
    return 'media';
  }
  if (typeof rawPurpose !== 'string') {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_purpose',
      message: 'Media purpose must be listings, avatars, messages, or media.',
    });
  }
  const clean = rawPurpose.trim().toLowerCase();
  if (
    clean === 'listings' ||
    clean === 'avatars' ||
    clean === 'messages' ||
    clean === 'media'
  ) {
    return clean;
  }
  throw new WorkerHttpError({
    status: 400,
    code: 'invalid_purpose',
    message: 'Media purpose must be listings, avatars, messages, or media.',
  });
}

export function generateServerObjectKey(params: {
  ownerUid: string;
  purpose: MediaPurpose;
  mimeType: ImageMimeType;
  conversationId?: string | null;
  objectUuid?: string;
}): string {
  const { ownerUid, purpose, mimeType } = params;
  if (!isSafeFirebaseUid(ownerUid)) {
    throw new WorkerHttpError({
      status: 401,
      code: 'invalid_subject',
      message: 'Authenticated user ID is invalid.',
    });
  }

  const objectUuid = (params.objectUuid ?? crypto.randomUUID()).toLowerCase();
  const ext = MIME_TO_EXT[mimeType];

  if (purpose === 'messages') {
    const cleanConvId = params.conversationId?.trim().toLowerCase();
    if (!cleanConvId || !UUID_LOWER_REGEX.test(cleanConvId)) {
      throw new WorkerHttpError({
        status: 400,
        code: 'invalid_conversation_id',
        message: 'A valid conversationId UUID is required for message attachments.',
      });
    }
    const candidate = `${ownerUid}/messages/${cleanConvId}/${objectUuid}.${ext}`;
    if (!MESSAGE_OBJECT_KEY_REGEX.test(candidate)) {
      throw new WorkerHttpError({
        status: 500,
        code: 'key_generation_failed',
        message: 'Failed to generate a valid message attachment key.',
      });
    }
    return candidate;
  }

  const candidate = `${ownerUid}/${purpose}/${objectUuid}.${ext}`;
  if (!STANDARD_OBJECT_KEY_REGEX.test(candidate)) {
    throw new WorkerHttpError({
      status: 500,
      code: 'key_generation_failed',
      message: 'Failed to generate a valid storage key.',
    });
  }
  return candidate;
}

export function parseAndValidateObjectKey(rawPathKey: string): ParsedMediaObjectKey {
  if (!rawPathKey || rawPathKey.length > 512) {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_object_key',
      message: 'Invalid media object key.',
    });
  }

  if (
    /%2e|%2f|%5c|%00/i.test(rawPathKey) ||
    rawPathKey.includes('\\') ||
    rawPathKey.includes('\0')
  ) {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_object_key',
      message: 'Invalid media object key.',
    });
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPathKey);
  } catch {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_object_key',
      message: 'Invalid media object key.',
    });
  }

  if (
    !decoded ||
    decoded.startsWith('/') ||
    decoded.includes('\\') ||
    decoded.includes('\0') ||
    decoded.includes('..') ||
    decoded.length > 512
  ) {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_object_key',
      message: 'Invalid media object key.',
    });
  }

  const msgMatch = MESSAGE_OBJECT_KEY_REGEX.exec(decoded);
  if (msgMatch) {
    const [, ownerUid, , conversationId, objectId, ext] = msgMatch;
    if (!ownerUid || !isSafeFirebaseUid(ownerUid) || !conversationId || !objectId || !ext) {
      throw new WorkerHttpError({
        status: 400,
        code: 'invalid_object_key',
        message: 'Invalid media object key.',
      });
    }
    const typedExt = ext as 'jpg' | 'png' | 'webp';
    return {
      key: decoded,
      ownerUid,
      purpose: 'messages',
      conversationId,
      objectId,
      extension: typedExt,
      expectedMime: EXT_TO_MIME[typedExt],
      isPublicPurpose: false,
    };
  }

  const stdMatch = STANDARD_OBJECT_KEY_REGEX.exec(decoded);
  if (stdMatch) {
    const [, ownerUid, purpose, objectId, ext] = stdMatch;
    if (!ownerUid || !isSafeFirebaseUid(ownerUid) || !purpose || !objectId || !ext) {
      throw new WorkerHttpError({
        status: 400,
        code: 'invalid_object_key',
        message: 'Invalid media object key.',
      });
    }
    const typedPurpose = purpose as MediaPurpose;
    const typedExt = ext as 'jpg' | 'png' | 'webp';
    return {
      key: decoded,
      ownerUid,
      purpose: typedPurpose,
      conversationId: null,
      objectId,
      extension: typedExt,
      expectedMime: EXT_TO_MIME[typedExt],
      isPublicPurpose: PUBLIC_MEDIA_PURPOSES.has(typedPurpose),
    };
  }

  throw new WorkerHttpError({
    status: 400,
    code: 'invalid_object_key',
    message: 'Invalid media object key.',
  });
}
