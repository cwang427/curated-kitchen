/**
 * Pure-logic tests for what the sign-in screen tells people when signing in or
 * resetting a password goes wrong. No network, no Firebase.
 *
 *   npm run test:auth
 */
import { describeFirestoreError } from '../src/lib/errors'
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

console.log('Using the app')
const DATA_CODES = ['permission-denied', 'unauthenticated', 'unavailable', 'deadline-exceeded', 'auth/network-request-failed', 'internal', undefined]
const said = (code: string | undefined) =>
  describeFirestoreError(Object.assign(new Error('FirebaseError: Missing or insufficient permissions.'), { code }), 'save your score')
eq('every failure names what didn’t happen', DATA_CODES.filter((c) => !said(c).includes('save your score')), [])
eq('friends never read developer words', DATA_CODES.filter((c) => /fire(base|store)|rules|console|database/i.test(said(c))), [])
eq('no signal reads differently from not being allowed', said('unavailable') === said('permission-denied'), false)
eq('an unexpected failure keeps its code, to pass on', said('internal').includes('internal'), true)

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed > 0 ? 1 : 0)
