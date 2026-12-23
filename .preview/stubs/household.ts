import type { Household, UserProfile } from '../../src/lib/types'

const NAMES: Record<string, string> = {
  u: 'Cassidy',
  partner_uid: 'Jordan',
  friend_uid: 'Sam',
}

export async function fetchProfiles(uids: string[]): Promise<UserProfile[]> {
  return uids.map((uid) => ({
    uid,
    displayName: NAMES[uid] ?? null,
    email: `${uid}@example.com`,
    photoURL: null,
    householdIds: [],
    defaultHouseholdId: null,
    pendingInvite: null,
  }))
}

export async function setDisplayName(): Promise<void> {
  await new Promise((r) => setTimeout(r, 200))
}

export async function setHouseholdName(): Promise<void> {
  await new Promise((r) => setTimeout(r, 200))
}

export async function removeMember(): Promise<void> {}
export async function removeFriend(): Promise<void> {}
export async function promoteToMember(): Promise<void> {}
export async function demoteToFriend(): Promise<void> {}
export async function leaveHousehold(): Promise<void> {}

// One result kept between renders, like the real hook's state: a new array each
// time would set off CopyRecipeSheet's lookup again and again.
let kept: { kitchens: Household[]; pending: number } | null = null
export function useHouseholds(ids: string[]): { kitchens: Household[]; pending: number } {
  if (ids.length === 0) return NONE
  return (kept ??= previewKitchens(ids))
}
const NONE: { kitchens: Household[]; pending: number } = { kitchens: [], pending: 0 }
function previewKitchens(ids: string[]): { kitchens: Household[]; pending: number } {
  // Mirror the ?asfriend view: 'u' is a guest of the shared kitchen, a member
  // only of their own "Weeknight Solo". ?kitchensloading leaves the second
  // kitchen still on its way, to check the "Loading 1 more kitchen…" row.
  const params = new URLSearchParams(window.location.search)
  if (ids.length === 0) return { kitchens: [], pending: 0 }
  const all: Household[] = [
    params.has('asfriend')
      ? { id: 'hh_preview', name: 'The Shared Kitchen', ownerUid: 'partner_uid', memberUids: ['partner_uid'], friendUids: ['u'], createdAt: null }
      : { id: 'hh_preview', name: 'Cassidy’s Kitchen', ownerUid: 'u', memberUids: ['u', 'partner_uid'], friendUids: ['friend_uid'], createdAt: null },
    { id: 'hh_personal', name: 'Weeknight Solo', ownerUid: 'u', memberUids: ['u'], friendUids: [], createdAt: null },
  ]
  return params.has('kitchensloading') ? { kitchens: all.slice(0, 1), pending: 1 } : { kitchens: all, pending: 0 }
}
export async function createHousehold(): Promise<string> {
  return 'hh_new'
}
export async function switchHousehold(): Promise<void> {}
