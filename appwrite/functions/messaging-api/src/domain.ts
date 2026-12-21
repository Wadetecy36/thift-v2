import { createHash } from 'node:crypto';
import { Permission, Role } from 'node-appwrite';

export const MAX_MESSAGE_BODY_LENGTH = 2000;
export const MAX_PREVIEW_LENGTH = 280;
export const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;
export const MAX_REQUEST_BODY_BYTES = 32 * 1024;
export const MAX_READ_BATCH_SIZE = 50;
export const MAX_DELIVERY_ACK_BATCH_SIZE = 50;

export const ALLOWED_ATTACHMENT_MIMES = new Set(['image/webp', 'image/jpeg', 'image/png']);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const APPWRITE_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;

export class MessagingError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'MessagingError';
    this.status = status;
    this.code = code;
  }
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

export function hashForLog(value: string): string {
  return sha256Hex(`thrifted-log-v1:${value.trim()}`).slice(0, 12);
}

export function hashRateLimitKey(scope: string, value: string): string {
  return sha256Hex(`thrifted-rl-v1:uid:${scope}:${value.trim()}`);
}

export function rateLimitRowIdFromKeyHash(keyHash: string): string {
  return `rl_${keyHash.slice(0, 32)}`;
}

/**
 * Must match auth-bridge's deterministic mapping exactly.
 */
export function deriveAppwriteUserId(firebaseUid: string): string {
  const clean = firebaseUid.trim();
  if (!clean) {
    throw new MessagingError(400, 'invalid_uid', 'Firebase UID must be a non-empty string.');
  }
  return `u_${sha256Hex(`thrifted-fb-uid-v1:${clean}`).slice(0, 32)}`;
}

/**
 * One canonical conversation per (buyerUid, sellerUid, listingId).
 */
export function deriveConversationId(buyerUid: string, sellerUid: string, listingId: string): string {
  return `c_${sha256Hex(`thrifted-conv-v1:${buyerUid}:${sellerUid}:${listingId}`).slice(0, 32)}`;
}

export function deriveConversationKey(buyerUid: string, sellerUid: string, listingId: string): string {
  return sha256Hex(`thrifted-conv-key-v1:${buyerUid}:${sellerUid}:${listingId}`);
}

/**
 * Deterministic message ID enables strict idempotency on flaky client retries.
 */
export function deriveMessageId(
  conversationId: string,
  senderAppwriteId: string,
  clientTempId: string
): string {
  return `m_${sha256Hex(`thrifted-msg-v1:${conversationId}:${senderAppwriteId}:${clientTempId}`).slice(0, 32)}`;
}

/**
 * Participant-only read permissions for conversation rows, message rows, and locked attachments.
 * No client update/delete permissions are granted.
 */
export function buildParticipantReadPermissions(
  buyerAppwriteId: string,
  sellerAppwriteId: string
): string[] {
  if (buyerAppwriteId === sellerAppwriteId) {
    return [Permission.read(Role.user(buyerAppwriteId))];
  }
  return [
    Permission.read(Role.user(buyerAppwriteId)),
    Permission.read(Role.user(sellerAppwriteId)),
  ];
}

/**
 * Confirms a file's permissions grant access exclusively to the authenticated uploader
 * (never `any`, `users`, `guests`, `team:*`, or another user ID) and include `read`.
 */
export function isStrictSingleUserPermissionList(
  permissions: readonly string[],
  expectedAppwriteId: string
): boolean {
  if (!Array.isArray(permissions) || permissions.length === 0) return false;

  const allowedRole = `user:${expectedAppwriteId}`;
  const permPattern = /^(read|write|update|delete|create)\("([^"]+)"\)$/;
  let hasReadForCaller = false;

  for (const raw of permissions) {
    if (typeof raw !== 'string') return false;
    const match = permPattern.exec(raw.trim());
    if (!match) return false;
    const [, action, role] = match;
    if (role !== allowedRole) return false;
    if (action === 'read') hasReadForCaller = true;
  }

  return hasReadForCaller;
}

/**
 * Verifies actual binary magic bytes so spoofed extensions/MIME types are rejected.
 */
export function detectImageMimeFromMagicBytes(
  bytes: Uint8Array
): 'image/webp' | 'image/jpeg' | 'image/png' | null {
  if (bytes.byteLength < 12) return null;

  // WebP: "RIFF" ???? "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  return null;
}

export function validateUuid(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new MessagingError(400, 'invalid_input', `${fieldName} must be a valid UUID.`);
  }
  const clean = value.trim().toLowerCase();
  if (!UUID_REGEX.test(clean)) {
    throw new MessagingError(400, 'invalid_input', `${fieldName} must be a valid UUID.`);
  }
  return clean;
}

export function validateFirebaseUid(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new MessagingError(400, 'invalid_input', `${fieldName} is required.`);
  }
  const clean = value.trim();
  if (!clean || clean.length > 128 || /[\u0000-\u001F\u007F]/.test(clean)) {
    throw new MessagingError(400, 'invalid_input', `${fieldName} is invalid.`);
  }
  return clean;
}

export function validateAppwriteId(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new MessagingError(400, 'invalid_input', `${fieldName} is required.`);
  }
  const clean = value.trim();
  if (!APPWRITE_ID_REGEX.test(clean)) {
    throw new MessagingError(400, 'invalid_input', `${fieldName} format is invalid.`);
  }
  return clean;
}

export function validateClientTempId(value: unknown): string {
  if (typeof value !== 'string') {
    throw new MessagingError(400, 'invalid_input', 'clientTempId is required.');
  }
  const clean = value.trim();
  if (!/^[A-Za-z0-9._:-]{6,64}$/.test(clean)) {
    throw new MessagingError(
      400,
      'invalid_input',
      'clientTempId must be 6-64 characters using letters, digits, ., _, :, or -.'
    );
  }
  return clean;
}

export function validateMessageBody(value: unknown, hasAttachment: boolean): string {
  if (value === undefined || value === null) {
    if (hasAttachment) return '';
    throw new MessagingError(400, 'invalid_input', 'Message body cannot be empty.');
  }
  if (typeof value !== 'string') {
    throw new MessagingError(400, 'invalid_input', 'Message body must be a string.');
  }
  const clean = value.replace(/\u0000/g, '').trim();
  if (!clean && !hasAttachment) {
    throw new MessagingError(400, 'invalid_input', 'Message body cannot be empty.');
  }
  if (clean.length > MAX_MESSAGE_BODY_LENGTH) {
    throw new MessagingError(
      400,
      'body_too_long',
      `Message body must be ${MAX_MESSAGE_BODY_LENGTH} characters or fewer.`
    );
  }
  return clean;
}

export function validateIsoTimestamp(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new MessagingError(400, 'invalid_input', `${fieldName} must be an ISO timestamp.`);
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    throw new MessagingError(400, 'invalid_input', `${fieldName} is not a valid timestamp.`);
  }
  return new Date(parsed).toISOString();
}

export function truncatePreview(body: string, hasAttachment: boolean): string {
  const normalized = body.replace(/\s+/g, ' ').trim();
  if (!normalized) return hasAttachment ? '[Photo]' : '';
  if (normalized.length <= MAX_PREVIEW_LENGTH) return normalized;
  return `${normalized.slice(0, MAX_PREVIEW_LENGTH - 1)}…`;
}

export function isNotFoundError(err: unknown): boolean {
  const candidate = err as { code?: number; type?: string };
  if (candidate?.code !== 404) return false;
  const type = typeof candidate.type === 'string' ? candidate.type.toLowerCase() : '';
  if (!type) return true;
  return (
    type === 'row_not_found' ||
    type === 'document_not_found' ||
    type === 'storage_file_not_found' ||
    type === 'file_not_found'
  );
}

export function isConflictError(err: unknown): boolean {
  const candidate = err as { code?: number; type?: string; message?: string };
  if (candidate?.code === 409) return true;
  const type = typeof candidate?.type === 'string' ? candidate.type.toLowerCase() : '';
  if (type.includes('conflict') || type.includes('already_exists')) return true;
  const msg = typeof candidate?.message === 'string' ? candidate.message.toLowerCase() : '';
  return msg.includes('conflict') || msg.includes('modified outside');
}
