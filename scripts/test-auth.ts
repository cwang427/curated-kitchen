/**
 * Pure-logic tests for what the sign-in screen tells people when signing in or
 * resetting a password goes wrong. No network, no Firebase.
 *
 *   npm run test:auth
 */
import { describeResetError, describeSignInError } from '../src/lib/authErrors'

let passed = 0
let failed = 0
function eq(label: string, actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) === JSON.stringify(expected)) {
    console.log(`  ✓ ${label}`)
    passed++
  } else {
    console.error(`  ✗ ${label}\n     got  ${JSON.stringify(actual)}\n     want ${JSON.stringify(expected)}`)
    failed++
  }
}

const CODES = [
  'auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email',
  'auth/user-disabled', 'auth/too-many-requests', 'auth/network-request-failed',
  'auth/operation-not-allowed', 'auth/something-new', undefined,
]

console.log('Signing in')
eq('a wrong password and an unknown address read the same (no probing for accounts)',
  describeSignInError('auth/wrong-password'), describeSignInError('auth/user-not-found'))
eq('every failure says something', CODES.filter((c) => !describeSignInError(c)), [])
eq('friends never read "Firebase"', CODES.filter((c) => /firebase/i.test(describeSignInError(c))), [])

console.log('Resetting a password')
// null = tell them the email is on its way.
eq('an unknown address is not given away', describeResetError('auth/user-not-found'), null)
eq('no connection is said, not swallowed', describeResetError('auth/network-request-failed'),
  describeSignInError('auth/network-request-failed'))
eq('a mistyped address is said', describeResetError('auth/invalid-email'), describeSignInError('auth/invalid-email'))
eq('anything unexpected is said, and is about the reset', /reset|email/i.test(describeResetError('auth/something-new') ?? ''), true)
eq('…also with no code at all', /reset|email/i.test(describeResetError(undefined) ?? ''), true)
eq('friends never read "Firebase" here either', CODES.filter((c) => /firebase/i.test(describeResetError(c) ?? '')), [])

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed > 0 ? 1 : 0)
