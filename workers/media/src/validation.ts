import { isValidUuid, normalizeMediaPurpose } from './keys';
import { type ImageMimeType, type MediaPurpose, type WorkerEnv, WorkerHttpError } from './types';

export const DEFAULT_MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MiB (matches src/lib/supabase/storage.ts)
export const ABSOLUTE_MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MiB hard ceiling
export const MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024; // 64 KiB for boundaries & metadata fields
export const ALLOWED_IMAGE_MIME_TYPES: readonly ImageMimeType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

const FORBIDDEN_CLIENT_PATH_FIELDS = ['key', 'path', 'storagepath', 'objectkey', 'filename'] as const;

export interface ValidatedUploadPayload {
  bytes: Uint8Array<ArrayBuffer>;
  contentType: ImageMimeType;
  sizeBytes: number;
  purpose: MediaPurpose;
  conversationId: string | null;
}

export function resolveMaxUploadBytes(env: Pick<WorkerEnv, 'MAX_UPLOAD_BYTES'>): number {
  const raw = env.MAX_UPLOAD_BYTES?.trim();
  if (!raw) return DEFAULT_MAX_UPLOAD_BYTES;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_MAX_UPLOAD_BYTES;
  }
  return Math.min(parsed, ABSOLUTE_MAX_UPLOAD_BYTES);
}

/**
 * Inspects file header magic bytes to determine real image format independent
 * of client-supplied MIME headers or filenames.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): ImageMimeType | null {
  if (bytes.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A + minimum header size (24 bytes)
  if (
    bytes.length >= 24 &&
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

  // WebP: "RIFF" <4-byte size> "WEBP"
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
    const riffSize =
      (bytes[4]! | (bytes[5]! << 8) | (bytes[6]! << 16) | (bytes[7]! << 24)) >>> 0;
    if (riffSize >= 4) {
      return 'image/webp';
    }
  }

  return null;
}

export async function readRequestBodyWithLimit(
  request: Request,
  maxRequestBytes: number
): Promise<Uint8Array<ArrayBuffer>> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader !== null) {
    if (!/^\d+$/.test(contentLengthHeader.trim())) {
      throw new WorkerHttpError({
        status: 400,
        code: 'invalid_content_length',
        message: 'Invalid Content-Length header.',
      });
    }
    const declaredLength = Number.parseInt(contentLengthHeader.trim(), 10);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      throw new WorkerHttpError({
        status: 400,
        code: 'invalid_content_length',
        message: 'Invalid Content-Length header.',
      });
    }
    if (declaredLength > maxRequestBytes) {
      throw new WorkerHttpError({
        status: 413,
        code: 'payload_too_large',
        message: `Request exceeds the maximum allowed size of ${maxRequestBytes} bytes.`,
      });
    }
  }

  if (!request.body) {
    throw new WorkerHttpError({
      status: 400,
      code: 'empty_body',
      message: 'Request body is required.',
    });
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxRequestBytes) {
        await reader.cancel().catch(() => undefined);
        throw new WorkerHttpError({
          status: 413,
          code: 'payload_too_large',
          message: `Request exceeds the maximum allowed size of ${maxRequestBytes} bytes.`,
        });
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(new ArrayBuffer(totalBytes));
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

function normalizeDeclaredMime(rawType: string): string {
  return rawType.split(';', 1)[0]?.trim().toLowerCase() ?? '';
}

function isUploadedBlob(value: unknown): value is Blob {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Blob).arrayBuffer === 'function' &&
    typeof (value as Blob).size === 'number' &&
    typeof (value as Blob).type === 'string'
  );
}

export async function validateUploadedImageRequest(
  request: Request,
  maxUploadBytes: number
): Promise<ValidatedUploadPayload> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!/^multipart\/form-data\b/i.test(contentType)) {
    throw new WorkerHttpError({
      status: 415,
      code: 'unsupported_content_type',
      message: 'Upload requests must use multipart/form-data.',
    });
  }

  const maxRequestBytes = maxUploadBytes + MAX_MULTIPART_OVERHEAD_BYTES;
  const boundedBody = await readRequestBodyWithLimit(request, maxRequestBytes);

  let formData: FormData;
  try {
    const parserRequest = new Request(request.url, {
      method: 'POST',
      headers: { 'content-type': contentType },
      body: boundedBody,
    });
    formData = await parserRequest.formData();
  } catch {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_multipart_payload',
      message: 'Malformed multipart upload payload.',
    });
  }

  for (const [fieldName] of formData.entries()) {
    if (
      FORBIDDEN_CLIENT_PATH_FIELDS.includes(
        fieldName.trim().toLowerCase() as (typeof FORBIDDEN_CLIENT_PATH_FIELDS)[number]
      )
    ) {
      throw new WorkerHttpError({
        status: 400,
        code: 'client_key_forbidden',
        message: 'Storage keys are generated server-side and cannot be supplied by clients.',
      });
    }
  }

  const purposeValue = formData.get('purpose');
  const purpose = normalizeMediaPurpose(purposeValue);

  const rawConvId = formData.get('conversationId');
  let conversationId: string | null = null;
  if (purpose === 'messages') {
    if (typeof rawConvId !== 'string' || !isValidUuid(rawConvId)) {
      throw new WorkerHttpError({
        status: 400,
        code: 'invalid_conversation_id',
        message: 'A valid conversationId UUID is required when uploading message attachments.',
      });
    }
    conversationId = rawConvId.trim().toLowerCase();
  } else if (rawConvId !== null && rawConvId !== '') {
    throw new WorkerHttpError({
      status: 400,
      code: 'unexpected_conversation_id',
      message: 'conversationId is only valid for messages attachments.',
    });
  }

  const fileEntries = formData.getAll('file');
  if (fileEntries.length === 0) {
    throw new WorkerHttpError({
      status: 400,
      code: 'missing_file',
      message: 'A "file" form field is required.',
    });
  }
  if (fileEntries.length > 1) {
    throw new WorkerHttpError({
      status: 400,
      code: 'multiple_files_not_allowed',
      message: 'Only one image file may be uploaded per request.',
    });
  }

  const candidate = fileEntries[0];
  if (!isUploadedBlob(candidate)) {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_file_field',
      message: 'The "file" field must be an uploaded image file.',
    });
  }

  if (candidate.size <= 0) {
    throw new WorkerHttpError({
      status: 400,
      code: 'empty_file',
      message: 'Uploaded image file cannot be empty.',
    });
  }

  if (candidate.size > maxUploadBytes) {
    throw new WorkerHttpError({
      status: 413,
      code: 'file_too_large',
      message: `Image exceeds the maximum upload size of ${maxUploadBytes} bytes.`,
    });
  }

  const declaredMime = normalizeDeclaredMime(candidate.type);
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(declaredMime as ImageMimeType)) {
    throw new WorkerHttpError({
      status: 415,
      code: 'unsupported_media_type',
      message: 'Only JPEG, PNG, and WebP images are permitted.',
    });
  }

  const fileBuffer = await candidate.arrayBuffer();
  const bytes = new Uint8Array(fileBuffer);

  if (bytes.byteLength === 0) {
    throw new WorkerHttpError({
      status: 400,
      code: 'empty_file',
      message: 'Uploaded image file cannot be empty.',
    });
  }

  if (bytes.byteLength > maxUploadBytes) {
    throw new WorkerHttpError({
      status: 413,
      code: 'file_too_large',
      message: `Image exceeds the maximum upload size of ${maxUploadBytes} bytes.`,
    });
  }

  const detectedMime = detectImageMimeFromBytes(bytes);
  if (!detectedMime) {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_image_signature',
      message: 'Uploaded file does not match a valid JPEG, PNG, or WebP signature.',
    });
  }

  if (detectedMime !== declaredMime) {
    throw new WorkerHttpError({
      status: 400,
      code: 'mime_signature_mismatch',
      message: 'Uploaded file content does not match its declared image MIME type.',
    });
  }

  return {
    bytes,
    contentType: detectedMime,
    sizeBytes: bytes.byteLength,
    purpose,
    conversationId,
  };
}
