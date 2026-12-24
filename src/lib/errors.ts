/** The database couldn't be reached: no answer either way, so try again. */
export function isNoConnection(cause: unknown): boolean {
  const code = (cause as { code?: string })?.code ?? ''
  return code.includes('unavailable') || code.includes('deadline-exceeded') || code === 'auth/network-request-failed'
}

/**
 * Turn a Firestore/Auth failure into a message for whoever is cooking: what
 * didn't happen, and what to do next. Friends read these, so no developer
 * words (test:auth checks). For the app's owner: "can't … in this kitchen"
 * right after a release usually means the Firestore rules need publishing —
 * Actions › Check Firestore rules says so for certain.
 */
export function describeFirestoreError(cause: unknown, action: string): string {
  const code = (cause as { code?: string })?.code ?? ''

  if (code.includes('permission-denied')) {
    return `You can’t ${action} in this kitchen. If you should be able to, tell us with Send feedback in Settings.`
  }
  if (code.includes('unauthenticated')) {
    return `You’ve been signed out. Sign in again to ${action}.`
  }
  if (isNoConnection(cause)) {
    return `No connection, so we couldn’t ${action}. Check your signal and try again.`
  }
  // The code (not the raw message) — short enough to read out to someone.
  return `Couldn’t ${action}. Please try again${code ? ` (error: ${code})` : ''}.`
}
