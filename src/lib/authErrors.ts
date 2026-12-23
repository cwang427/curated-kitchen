/**
 * What the sign-in screen says when Firebase refuses — in words for the friends
 * using the app, who don't know what Firebase is.
 *
 * Recent versions collapse "wrong password" and "no such user" into
 * invalid-credential on purpose, so nobody can probe for which addresses have
 * an account. The messages here have to keep that secret too.
 */
export function describeSignInError(
  code: string | undefined,
  fallback = 'Couldn’t sign you in. Try again.',
): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password don’t match an account.'
    case 'auth/invalid-email':
      return 'That doesn’t look like an email address.'
    case 'auth/user-disabled':
      return 'That account has been switched off. Ask the person who invited you.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a minute and try again.'
    case 'auth/network-request-failed':
      return 'No connection. Check your internet and try again.'
    case 'auth/operation-not-allowed':
      return 'Signing in isn’t working right now. Tell the person who invited you.'
    default:
      return fallback
  }
}

/** The same for "Forgot password?" — null means tell them the email is on its way. */
export function describeResetError(code: string | undefined): string | null {
  // Saying "no such account" would tell a stranger who has one.
  if (code === 'auth/user-not-found') return null
  return describeSignInError(code, 'Couldn’t send the reset email. Try again.')
}
