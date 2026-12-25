import { type WorkerEnv, WorkerHttpError } from './types';

export const DEFAULT_ALLOWED_ORIGIN = 'https://thift-v2.vercel.app';
const ALLOWED_METHODS = 'GET, HEAD, POST, DELETE, OPTIONS';
const ALLOWED_HEADERS = 'Authorization, Content-Type';
const EXPOSED_HEADERS = 'Content-Length, Content-Type, ETag, Retry-After';

export function parseAllowedOrigins(rawOrigins: string | undefined): Set<string> {
  const source = rawOrigins?.trim() ? rawOrigins : DEFAULT_ALLOWED_ORIGIN;
  const result = new Set<string>();

  for (const part of source.split(',')) {
    const trimmed = part.trim();
    if (!trimmed || trimmed === '*') continue;
    try {
      const parsed = new URL(trimmed);
      const isLocalDev =
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      if (parsed.protocol === 'https:' || isLocalDev) {
        result.add(parsed.origin);
      }
    } catch {
      // Ignore invalid origin strings
    }
  }

  if (result.size === 0) {
    result.add(DEFAULT_ALLOWED_ORIGIN);
  }
  return result;
}

export function resolveCorsContext(
  request: Request,
  env: Pick<WorkerEnv, 'ALLOWED_ORIGINS'>
): {
  origin: string | null;
  allowedOrigins: Set<string>;
  isAllowed: boolean;
} {
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
  const originHeader = request.headers.get('origin')?.trim() || null;
  if (!originHeader) {
    return { origin: null, allowedOrigins, isAllowed: true };
  }

  return {
    origin: originHeader,
    allowedOrigins,
    isAllowed: allowedOrigins.has(originHeader),
  };
}

export function assertMutatingRequestOrigin(
  request: Request,
  env: Pick<WorkerEnv, 'ALLOWED_ORIGINS'>
): void {
  const method = request.method.toUpperCase();
  if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH' && method !== 'DELETE') {
    return;
  }

  const cors = resolveCorsContext(request, env);
  if (cors.origin && !cors.isAllowed) {
    throw new WorkerHttpError({
      status: 403,
      code: 'cors_origin_denied',
      message: 'Origin is not authorized to access this endpoint.',
    });
  }
}

export function buildPreflightResponse(
  request: Request,
  env: Pick<WorkerEnv, 'ALLOWED_ORIGINS'>
): Response {
  const cors = resolveCorsContext(request, env);
  if (!cors.origin || !cors.isAllowed) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: {
          code: 'cors_origin_denied',
          message: 'Origin is not authorized to access this endpoint.',
        },
      }),
      {
        status: 403,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
          Vary: 'Origin',
        },
      }
    );
  }

  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': cors.origin,
      'Access-Control-Allow-Methods': ALLOWED_METHODS,
      'Access-Control-Allow-Headers': ALLOWED_HEADERS,
      'Access-Control-Max-Age': '86400',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      Vary: 'Origin',
    },
  });
}

export function applyCorsAndSecurityHeaders(
  response: Response,
  request: Request,
  env: Pick<WorkerEnv, 'ALLOWED_ORIGINS'>
): Response {
  const cors = resolveCorsContext(request, env);
  const headers = new Headers(response.headers);

  const existingVary = headers.get('Vary');
  if (!existingVary) {
    headers.set('Vary', 'Origin');
  } else if (!existingVary.toLowerCase().includes('origin')) {
    headers.set('Vary', `${existingVary}, Origin`);
  }

  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');

  if (cors.origin && cors.isAllowed) {
    headers.set('Access-Control-Allow-Origin', cors.origin);
    headers.set('Access-Control-Expose-Headers', EXPOSED_HEADERS);
  } else {
    headers.delete('Access-Control-Allow-Origin');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
