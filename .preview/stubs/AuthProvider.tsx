import { useState, type ReactNode } from 'react'

export function AuthProvider({ children }: { children: ReactNode }) {
  return <>{children}</>
}

// One object, like the real provider's state: effects that depend on `user`
// must not run again on every render.
const USER = { uid: 'u', displayName: 'Cassidy', email: 'c@example.com', photoURL: null }

/**
 * Add ?signedout to the preview URL to render the sign-in screen instead of
 * the app. Errors can be previewed with ?signedout&error.
 */
export function useAuth() {
  const params = new URLSearchParams(window.location.search)
  const signedOut = params.has('signedout')
  // ?asmember previews a non-owner member's view (the partner owns the kitchen).
  const ownerUid = params.has('asmember') ? 'partner_uid' : 'u'
  // ?asfriend previews a guest's view: 'u' is a read-only friend of this
  // kitchen, not a member (the couple owns it).
  const asFriend = params.has('asfriend')
  const [submitting, setSubmitting] = useState(false)

  return {
    user: signedOut ? null : USER,
    profile: signedOut ? null : { uid: 'u', displayName: 'Cassidy', email: 'c@example.com', photoURL: null, householdIds: ['hh_preview', 'hh_personal'], defaultHouseholdId: 'hh_preview', pendingInvite: null },
    household: signedOut
      ? null
      : asFriend
        ? { id: 'hh_preview', name: 'The Shared Kitchen', ownerUid: 'partner_uid', memberUids: ['partner_uid'], friendUids: ['u'], createdAt: null }
        : { id: 'hh_preview', name: 'Cassidy’s Kitchen', ownerUid, memberUids: ['u', 'partner_uid'], friendUids: ['friend_uid'], createdAt: null },
    loading: false,
    submitting,
    error: params.has('error') ? 'That email and password don’t match an account.' : null,
    signIn: async () => {
      setSubmitting(true)
      setTimeout(() => setSubmitting(false), 900)
    },
    resetPassword: async () => {
      await new Promise((r) => setTimeout(r, 300))
      return !params.has('error')
    },
    signOut: async () => {},
    refresh: async () => {},
  } as never
}
