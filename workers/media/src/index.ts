import { createFirebaseTokenVerifier } from './auth';
import {
  applyCorsAndSecurityHeaders,
  assertMutatingRequestOrigin,
  buildPreflightResponse,
} from './cors';
import {
  handleHealth,
  handleMediaObjectRequest,
  handleSignMediaUrl,
  handleUploadMedia,
  jsonResponse,
  type HandlerDeps,
} from './handlers';
import { createRateLimiter, type RateLimiter } from './rateLimit';
import { verifyConversationParticipant } from './supabase';
import { type WorkerEnv, WorkerHttpError } from './types';

export interface CreateMediaWorkerOptions {
  jwksUrl?: string;
  fetchFn?: typeof fetch;
  nowMs?: () => number;
  rateLimiter?: RateLimiter;
}

const MEDIA_OBJECT_PREFIX = '/v1/media/';

export function createMediaWorker(options: CreateMediaWorkerOptions = {}) {
  const nowMs = options.nowMs ?? (() => Date.now());
  const verifier = createFirebaseTokenVerifier({
    jwksUrl: options.jwksUrl,
    fetchFn: options.fetchFn,
    nowMs,
  });
  const rateLimiter = options.rateLimiter ?? createRateLimiter(nowMs);

  const deps: HandlerDeps = {
    verifyIdToken: verifier.verifyIdToken,
    verifyConversationParticipant,
    fetchFn: options.fetchFn,
    rateLimiter,
    nowMs,
  };

  return {
    verifier,
    rateLimiter,

    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
      const method = request.method.toUpperCase();
      if (method === 'OPTIONS') {
        return buildPreflightResponse(request, env);
      }

      try {
        assertMutatingRequestOrigin(request, env);

        const url = new URL(request.url);
        const pathname = url.pathname;

        let response: Response;
        if (pathname === '/health') {
          response = await handleHealth(request);
        } else if (pathname === '/v1/media' || pathname === '/v1/media/') {
          response = await handleUploadMedia(request, env, deps);
        } else if (pathname === '/v1/media/sign') {
          response = await handleSignMediaUrl(request, env, deps);
        } else if (pathname.startsWith(MEDIA_OBJECT_PREFIX)) {
          const rawKey = pathname.slice(MEDIA_OBJECT_PREFIX.length);
          response = await handleMediaObjectRequest(request, rawKey, env, deps);
        } else {
          response = jsonResponse(
            {
              ok: false,
              error: {
                code: 'not_found',
                message: 'Endpoint not found.',
              },
            },
            404
          );
        }

        return applyCorsAndSecurityHeaders(response, request, env);
      } catch (err) {
        if (err instanceof WorkerHttpError) {
          const errorResponse = jsonResponse(
            {
              ok: false,
              error: {
                code: err.code,
                message: err.message,
              },
            },
            err.status,
            err.headers
          );
          return applyCorsAndSecurityHeaders(errorResponse, request, env);
        }

        const fallback = jsonResponse(
          {
            ok: false,
            error: {
              code: 'internal_error',
              message: 'An unexpected error occurred while processing media.',
            },
          },
          500
        );
        return applyCorsAndSecurityHeaders(fallback, request, env);
      }
    },
  };
}

const defaultWorker = createMediaWorker();

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return defaultWorker.fetch(request, env);
  },
};
