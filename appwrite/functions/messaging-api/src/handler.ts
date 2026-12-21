import {
  MAX_REQUEST_BODY_BYTES,
  MessagingError,
  deriveAppwriteUserId,
  hashForLog,
} from './domain.js';
import type { AuthenticatedCaller, createMessagingService } from './service.js';

export interface FunctionRequest {
  method: string;
  path?: string;
  headers: Record<string, string | undefined>;
  bodyRaw?: string;
}

export interface FunctionResponse {
  json: (data: unknown, status?: number, headers?: Record<string, string>) => unknown;
}

export interface FunctionContext {
  req: FunctionRequest;
  res: FunctionResponse;
  log: (message: string) => void;
  error: (message: string) => void;
}

export interface VerifiedAppwriteAccount {
  $id: string;
  prefs?: Record<string, unknown>;
}

export interface MessagingApiDependencies {
  verifyAppwriteJwt: (jwt: string) => Promise<VerifiedAppwriteAccount>;
  service: ReturnType<typeof createMessagingService>;
}

function getHeader(headers: Record<string, string | undefined>, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return value;
  }
  return undefined;
}

function parseJsonBody(bodyRaw: string | undefined): Record<string, unknown> {
  const raw = typeof bodyRaw === 'string' ? bodyRaw : '';
  if (Buffer.byteLength(raw, 'utf8') > MAX_REQUEST_BODY_BYTES) {
    throw new MessagingError(413, 'payload_too_large', 'Request payload exceeds 32 KB limit.');
  }
  if (!raw.trim()) {
    throw new MessagingError(400, 'invalid_json', 'JSON request body is required.');
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Body must be an object');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new MessagingError(400, 'invalid_json', 'Request body must be a valid JSON object.');
  }
}

type ErrorCategory =
  | 'unauthorized_or_scope'
  | 'not_found'
  | 'conflict'
  | 'invalid_request_or_schema'
  | 'rate_limited_upstream'
  | 'upstream_unavailable'
  | 'unexpected_error';

const SAFE_IDENTIFIER_PATTERN = /^[A-Za-z0-9_]{1,64}$/;
const MAX_SAFE_ERROR_MESSAGE_LENGTH = 240;

function sanitizeHttpCode(err: unknown): number | null {
  const code = (err as { code?: unknown })?.code;
  if (typeof code === 'number' && Number.isInteger(code) && code >= 100 && code <= 599) {
    return code;
  }
  return null;
}

function sanitizeErrorType(err: unknown): string | null {
  const type = (err as { type?: unknown })?.type;
  if (typeof type === 'string' && SAFE_IDENTIFIER_PATTERN.test(type)) {
    return type;
  }
  return null;
}

function sanitizeErrorName(err: unknown): string {
  if (err instanceof Error && SAFE_IDENTIFIER_PATTERN.test(err.name)) {
    return err.name;
  }
  return 'unknown';
}

function classifyErrorCategory(err: unknown): ErrorCategory {
  const code = sanitizeHttpCode(err);
  const type = (sanitizeErrorType(err) ?? '').toLowerCase();

  if (code === 401 || code === 403 || type.includes('unauthorized') || type.includes('scope')) {
    return 'unauthorized_or_scope';
  }
  if (code === 404 || type.includes('not_found')) {
    return 'not_found';
  }
  if (code === 409 || type.includes('conflict') || type.includes('already_exists')) {
    return 'conflict';
  }
  if (code === 400 || type.includes('invalid') || type.includes('argument') || type.includes('structure')) {
    return 'invalid_request_or_schema';
  }
  if (code === 429) {
    return 'rate_limited_upstream';
  }
  if (
    (code !== null && code >= 500) ||
    (err instanceof Error &&
      (err.name === 'TypeError' || err.name === 'AbortError' || err.name === 'FetchError'))
  ) {
    return 'upstream_unavailable';
  }
  return 'unexpected_error';
}

/**
 * Produces a bounded, scrubbed diagnostic message suitable for server logs.
 * Strips credentials, tokens, keys, emails, UUIDs, derived Appwrite IDs, and known caller IDs.
 */
function scrubErrorMessage(err: unknown, sensitiveLiterals: readonly string[] = []): string | null {
  const raw = err instanceof Error ? err.message : '';
  if (typeof raw !== 'string' || !raw.trim()) return null;

  let clean = raw.replace(/[\u0000-\u001F\u007F]/g, ' ');
  for (const literal of sensitiveLiterals) {
    if (literal && literal.length >= 4) {
      clean = clean.split(literal).join('[redacted]');
    }
  }

  clean = clean
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[email]')
    .replace(/eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, '[jwt]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\b(?:standard_[A-Za-z0-9_-]{8,}|sb_secret_[A-Za-z0-9_-]+)\b/gi, '[secret]')
    .replace(
      /\b(password|passwd|secret|token|apikey|api_key|authorization|jwt|uid|firebaseuid|email)\s*[:=]\s*[^\s,;]+/gi,
      '$1=[redacted]'
    )
    .replace(/\b(?:u|c|m|rl)_[a-f0-9]{32}\b/gi, '[id]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[uuid]')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return null;
  if (clean.length > MAX_SAFE_ERROR_MESSAGE_LENGTH) {
    return `${clean.slice(0, MAX_SAFE_ERROR_MESSAGE_LENGTH - 3)}...`;
  }
  return clean;
}

export function createMessagingApiHandler(deps: MessagingApiDependencies) {
  const responseHeaders = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };

  return async function handleMessagingApi({ req, res, log, error }: FunctionContext) {
    if ((req.method || 'GET').toUpperCase() !== 'POST') {
      return res.json({ error: 'Method not allowed.' }, 405, {
        ...responseHeaders,
        Allow: 'POST',
      });
    }

    let stage = 'request.parse_headers';
    const sensitiveLiterals: string[] = [];

    try {
      // Strictly authenticate via x-appwrite-user-jwt (NEVER trust x-appwrite-user-id).
      const userJwt = getHeader(req.headers, 'x-appwrite-user-jwt')?.trim();
      if (!userJwt) {
        return res.json(
          { error: 'Unauthorized: missing authenticated user JWT.', code: 'missing_jwt' },
          401,
          responseHeaders
        );
      }
      sensitiveLiterals.push(userJwt);

      stage = 'auth.verify_jwt';
      let account: VerifiedAppwriteAccount;
      try {
        account = await deps.verifyAppwriteJwt(userJwt);
      } catch {
        return res.json(
          { error: 'Unauthorized: invalid or expired session token.', code: 'invalid_jwt' },
          401,
          responseHeaders
        );
      }

      const firebaseUid =
        typeof account.prefs?.firebaseUid === 'string' ? account.prefs.firebaseUid.trim() : '';
      if (!firebaseUid) {
        return res.json(
          { error: 'Account is not linked to a verified Firebase identity.', code: 'unlinked_account' },
          403,
          responseHeaders
        );
      }
      sensitiveLiterals.push(firebaseUid, account.$id);

      const expectedAppwriteId = deriveAppwriteUserId(firebaseUid);
      if (account.$id !== expectedAppwriteId) {
        error(`messaging-api identity mismatch aw=${hashForLog(account.$id)}`);
        return res.json(
          { error: 'Account identity mapping check failed.', code: 'identity_mismatch' },
          403,
          responseHeaders
        );
      }

      const caller: AuthenticatedCaller = {
        appwriteUserId: account.$id,
        firebaseUid,
      };

      stage = 'request.parse_body';
      const body = parseJsonBody(req.bodyRaw);
      if (typeof body.sellerUid === 'string' && body.sellerUid.trim()) {
        sensitiveLiterals.push(body.sellerUid.trim());
      }
      const action = typeof body.action === 'string' ? body.action.trim() : '';
      const setStage = (op: string) => {
        stage = op;
      };

      switch (action) {
        case 'openOrGetConversation': {
          stage = 'openOrGetConversation.start';
          const result = await deps.service.openOrGetConversation(
            caller,
            {
              sellerUid: body.sellerUid,
              listingId: body.listingId,
            },
            setStage
          );
          return res.json(result, result.created ? 201 : 200, responseHeaders);
        }

        case 'sendMessage': {
          stage = 'sendMessage.start';
          const result = await deps.service.sendMessage(
            caller,
            {
              conversationId: body.conversationId,
              body: body.body,
              clientTempId: body.clientTempId,
              attachmentFileId: body.attachmentFileId,
            },
            setStage
          );
          return res.json(result, result.deduplicated ? 200 : 201, responseHeaders);
        }

        case 'markConversationRead': {
          stage = 'markConversationRead.start';
          const result = await deps.service.markConversationRead(
            caller,
            {
              conversationId: body.conversationId,
              readUpToCreatedAt: body.readUpToCreatedAt,
            },
            setStage,
            (diag) => {
              const convIdForHash =
                typeof body.conversationId === 'string' ? body.conversationId : '';
              log(
                JSON.stringify({
                  event: 'messaging_api_read_receipt',
                  callerRef: hashForLog(caller.appwriteUserId),
                  conversationRef: convIdForHash ? hashForLog(convIdForHash) : null,
                  ...diag,
                })
              );
            }
          );
          return res.json(result, 200, responseHeaders);
        }

        case 'ackDelivered': {
          stage = 'ackDelivered.start';
          const result = await deps.service.ackDelivered(
            caller,
            {
              conversationId: body.conversationId,
              messageIds: body.messageIds,
            },
            (diag) => {
              const convIdForHash =
                typeof body.conversationId === 'string' ? body.conversationId : '';
              log(
                JSON.stringify({
                  event: 'messaging_api_ack_delivered',
                  callerRef: hashForLog(caller.appwriteUserId),
                  conversationRef: convIdForHash ? hashForLog(convIdForHash) : null,
                  ...diag,
                })
              );
            }
          );
          return res.json(result, 200, responseHeaders);
        }

        case 'deleteOrphanAttachment': {
          stage = 'deleteOrphanAttachment.start';
          const result = await deps.service.deleteOrphanAttachment(caller, {
            fileId: body.fileId,
          });
          return res.json(result, 200, responseHeaders);
        }

        default:
          return res.json(
            { error: 'Unsupported action.', code: 'unknown_action' },
            400,
            responseHeaders
          );
      }
    } catch (err) {
      if (err instanceof MessagingError) {
        log(`messaging-api rejected stage=${stage} code=${err.code} status=${err.status}`);
        return res.json({ error: err.message, code: err.code }, err.status, responseHeaders);
      }
      error(
        JSON.stringify({
          event: 'messaging_api_internal_error',
          operation: stage,
          category: classifyErrorCategory(err),
          upstreamStatus: sanitizeHttpCode(err),
          upstreamType: sanitizeErrorType(err),
          errorName: sanitizeErrorName(err),
          message: scrubErrorMessage(err, sensitiveLiterals),
        })
      );
      return res.json({ error: 'Messaging operation failed.' }, 500, responseHeaders);
    }
  };
}
