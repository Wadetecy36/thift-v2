export type ImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';
export type PublicMediaPurpose = 'listings' | 'avatars';
export type MediaPurpose = PublicMediaPurpose | 'messages' | 'media';

export interface R2PutOptionsLike {
  httpMetadata?: {
    contentType?: string;
    cacheControl?: string;
    contentDisposition?: string;
  };
  customMetadata?: Record<string, string>;
}

export interface R2ObjectLike {
  key: string;
  size: number;
  etag?: string;
  httpEtag?: string;
  uploaded?: Date;
  httpMetadata?: {
    contentType?: string;
    cacheControl?: string;
  };
  customMetadata?: Record<string, string>;
}

export interface R2ObjectBodyLike extends R2ObjectLike {
  body: ReadableStream<Uint8Array<ArrayBuffer>>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
  head(key: string): Promise<R2ObjectLike | null>;
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView<ArrayBuffer> | ReadableStream<Uint8Array<ArrayBuffer>> | string | Blob,
    options?: R2PutOptionsLike
  ): Promise<R2ObjectLike | null>;
  delete(keys: string | string[]): Promise<void>;
}

export interface RateLimitBindingLike {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface WorkerEnv {
  MEDIA_BUCKET: R2BucketLike;
  FIREBASE_PROJECT_ID?: string;
  ALLOWED_ORIGINS?: string;
  MAX_UPLOAD_BYTES?: string;
  SIGNED_URL_TTL_SECONDS?: string;
  MEDIA_SIGNING_SECRET?: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  MEDIA_RATE_LIMITER?: RateLimitBindingLike;
}

export interface VerifiedFirebaseToken {
  uid: string;
  issuer: string;
  audience: string;
  expiresAt: number;
  issuedAt: number;
  rawToken: string;
  emailVerified?: boolean;
  signInProvider?: string;
}

export interface WorkerErrorOptions {
  status: number;
  code: string;
  message: string;
  headers?: Record<string, string>;
}

export class WorkerHttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers: Record<string, string>;

  constructor(options: WorkerErrorOptions) {
    super(options.message);
    this.name = 'WorkerHttpError';
    this.status = options.status;
    this.code = options.code;
    this.headers = options.headers ?? {};
  }
}
