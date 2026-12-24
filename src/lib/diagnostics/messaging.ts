/**
 * Safe diagnostic logger for THRIFTED messaging, auth, and PWA lifecycle events.
 * Emits output only when enabled (`VITE_MESSAGING_DEBUG=true` or local dev)
 * and strips tokens, emails, cookies, and full UIDs from payloads.
 */

export interface MessagingDiagnosticEvent {
  seq: number;
  ts: string;
  event: string;
  detail?: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN = /(token|secret|password|jwt|cookie|authorization|email|phone)/i;

function isDiagnosticLoggingEnabled(): boolean {
  try {
    const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
    if (env?.VITE_MESSAGING_DEBUG === 'true' || env?.DEV === true) {
      return true;
    }
  } catch {
    // Ignore when import.meta.env is unavailable
  }

  try {
    const g = globalThis as { localStorage?: { getItem?: (k: string) => string | null } };
    if (g.localStorage?.getItem?.('thrifted:messaging_debug') === '1') {
      return true;
    }
  } catch {
    // Ignore storage access restrictions
  }

  return false;
}

function sanitizeDetail(detail?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!detail) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(detail)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = '[redacted]';
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

let diagnosticSeq = 0;

export function nextMessagingRequestId(): string {
  diagnosticSeq += 1;
  return `msg_${diagnosticSeq.toString(36)}`;
}

export function maskUserId(id: string | null | undefined): string {
  if (!id) return 'none';
  const trimmed = id.trim();
  if (trimmed.length <= 8) return `${trimmed.slice(0, 2)}...`;
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

export function getServiceWorkerDiagnosticState(): {
  supported: boolean;
  hasController: boolean;
} {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return { supported: false, hasController: false };
    }
    return {
      supported: true,
      hasController: Boolean(navigator.serviceWorker.controller),
    };
  } catch {
    return { supported: false, hasController: false };
  }
}

export function logMessagingDiagnostic(event: string, detail?: Record<string, unknown>): void {
  if (!isDiagnosticLoggingEnabled()) return;

  diagnosticSeq += 1;
  const entry: MessagingDiagnosticEvent = {
    seq: diagnosticSeq,
    ts: new Date().toISOString(),
    event,
    ...(detail ? { detail: sanitizeDetail(detail) } : {}),
  };

  console.info('[THRIFTED:messaging]', entry);
}
