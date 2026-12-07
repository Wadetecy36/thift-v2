/**
 * Safely decodes a URL path segment without throwing URIError on malformed
 * percent-encoded sequences (e.g. `#/product/%E0%A4%A`).
 */
export function safeDecodeRouteParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Maps Firebase Authentication error codes/messages to plain-language,
 * non-enumerating user messages without exposing raw SDK internals.
 */
export function formatFirebaseAuthError(err: unknown, fallback = 'Authentication failed. Please try again.'): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Choose a stronger password with at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support for help.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled before completing.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting authentication. Check your connection and retry.';
    case 'auth/unauthorized-domain':
      return 'Sign-in is not yet enabled on this preview domain. Please contact the administrator.';
    default: {
      if (err instanceof Error && err.message.includes('Firebase is not configured')) {
        return 'Account sign-in is unavailable right now because authentication is not configured for this environment.';
      }
      return fallback;
    }
  }
}
