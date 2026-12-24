import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth'
import { auth } from '../lib/firebase'
import { ensureUserAndHousehold } from '../data/household'
import { describeResetError, describeSignInError } from '../lib/authErrors'
import { describeFirestoreError, isNoConnection } from '../lib/errors'
import type { Household, UserProfile } from '../lib/types'

interface AuthState {
  user: User | null
  profile: UserProfile | null
  household: Household | null
  loading: boolean
  /** True while a sign-in attempt is in flight. */
  submitting: boolean
  error: string | null
  signIn: (email: string, password: string) => Promise<void>
  /** Email a link to set a new password. True once it's on its way. */
  resetPassword: (email: string) => Promise<boolean>
  signOut: () => Promise<void>
  /** Re-read the profile and active household — after a join or a switch. */
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [household, setHousehold] = useState<Household | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let stop = () => {}
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      stop()
      setUser(nextUser)

      if (!nextUser) {
        setProfile(null)
        setHousehold(null)
        setLoading(false)
        return
      }

      let live = true
      let retry: ReturnType<typeof setTimeout> | undefined
      stop = () => {
        live = false
        clearTimeout(retry)
      }
      const load = async () => {
        try {
          const result = await ensureUserAndHousehold(nextUser)
          if (!live) return
          setProfile(result.profile)
          setHousehold(result.household)
          setError(null)
        } catch (cause) {
          if (!live) return
          if (isNoConnection(cause)) {
            // Nobody has to reopen the app: it carries on when there's signal.
            setError('No connection. Your kitchen will open as soon as you’re back online.')
            retry = setTimeout(load, 3000)
          } else {
            // Not allowed, here, almost always means firestore.rules hasn't
            // been published yet (Actions › Check Firestore rules).
            setError(describeFirestoreError(cause, 'load your kitchen'))
          }
        }
        setLoading(false)
      }
      void load()
    })
    return () => {
      stop()
      unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null)
    setSubmitting(true)
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password)
      // onAuthStateChanged takes it from here.
    } catch (cause) {
      setError(describeSignInError((cause as { code?: string }).code))
    } finally {
      setSubmitting(false)
    }
  }, [])

  const resetPassword = useCallback(async (email: string) => {
    setError(null)
    setSubmitting(true)
    try {
      await sendPasswordResetEmail(auth, email.trim())
      return true
    } catch (cause) {
      const message = describeResetError((cause as { code?: string }).code)
      setError(message)
      return message === null
    } finally {
      setSubmitting(false)
    }
  }, [])

  const signOut = useCallback(async () => {
    setError(null)
    await firebaseSignOut(auth)
  }, [])

  const refresh = useCallback(async () => {
    if (!auth.currentUser) return
    const result = await ensureUserAndHousehold(auth.currentUser)
    setProfile(result.profile)
    setHousehold(result.household)
  }, [])

  const value = useMemo<AuthState>(
    () => ({ user, profile, household, loading, submitting, error, signIn, resetPassword, signOut, refresh }),
    [user, profile, household, loading, submitting, error, signIn, resetPassword, signOut, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside an AuthProvider')
  return context
}
