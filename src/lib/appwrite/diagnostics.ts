export type MessagingDiagnosticDetails = Record<string, string | number | boolean | null | undefined>;

export interface MessagingDiagnosticEntry {
  ts: string;
  seq: number;
  event: string;
  details?: MessagingDiagnosticDetails;
}

const MAX_BUFFER_ENTRIES = 120;
const ringBuffer: MessagingDiagnosticEntry[] = [];
let nextSeq = 1;
const requestCounters = new Map<string, number>();

/**
 * Produces a non-reversible short tag from an already-hashed Appwrite user ID (`u_<32hex>`).
 * Never pass a raw Firebase UID, email, token, or secret into this helper.
 */
export function maskAppwriteUserId(appwriteUserId: string | null | undefined): string {
  if (!appwriteUserId) return 'none';
  const trimmed = appwriteUserId.trim();
  if (!trimmed) return 'none';
  if (trimmed.startsWith('u_') && trimmed.length >= 10) {
    return trimmed.slice(0, 10);
  }
  return `id_${trimmed.length}`;
}

export function nextMessagingRequestId(prefix: string): string {
  const next = (requestCounters.get(prefix) ?? 0) + 1;
  requestCounters.set(prefix, next);
  return `${prefix}_${next}`;
}

export function getServiceWorkerDiagnosticState(): {
  supported: boolean;
  hasController: boolean;
  controllerState: string | null;
} {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { supported: false, hasController: false, controllerState: null };
  }
  const controller = navigator.serviceWorker.controller;
  return {
    supported: true,
    hasController: Boolean(controller),
    controllerState: controller?.state ?? null,
  };
}

/**
 * Emits structured, privacy-safe messaging lifecycle diagnostics.
 * Never logs tokens, secrets, raw Firebase UIDs, emails, or message bodies.
 */
export function logMessagingDiagnostic(event: string, details?: MessagingDiagnosticDetails): void {
  const entry: MessagingDiagnosticEntry = {
    ts: new Date().toISOString(),
    seq: nextSeq++,
    event,
    ...(details ? { details } : {}),
  };

  ringBuffer.push(entry);
  if (ringBuffer.length > MAX_BUFFER_ENTRIES) {
    ringBuffer.splice(0, ringBuffer.length - MAX_BUFFER_ENTRIES);
  }

  if (typeof console !== 'undefined' && typeof console.info === 'function') {
    if (details) {
      console.info(`[THRIFTED:msg] #${entry.seq} ${entry.ts} ${event}`, details);
    } else {
      console.info(`[THRIFTED:msg] #${entry.seq} ${entry.ts} ${event}`);
    }
  }
}

export function getMessagingDiagnosticsSnapshot(): MessagingDiagnosticEntry[] {
  return ringBuffer.map((item) => ({
    ...item,
    ...(item.details ? { details: { ...item.details } } : {}),
  }));
}
