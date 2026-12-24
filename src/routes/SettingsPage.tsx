import { useEffect, useState } from 'react'
import AppHeader from '../components/AppHeader'
import VersionInfo from '../components/VersionInfo'
import Feedback from '../components/Feedback'
import { useAuth } from '../auth/AuthProvider'
import {
  createHousehold,
  demoteToFriend,
  fetchProfiles,
  leaveHousehold,
  promoteToMember,
  removeFriend,
  removeMember,
  setDisplayName,
  setHouseholdName,
  switchHousehold,
  useHouseholds,
} from '../data/household'
import { StillWorking } from '../components/StillWorking'
import { createInvite, inviteLink, listInvites, revokeInvites } from '../data/invites'
import {
  disableNotifications,
  enableNotifications,
  sendTestNotification,
  setTimersNote,
  timersNoteOn,
  useNotifications,
} from '../data/notifications'
import { describeFirestoreError } from '../lib/errors'
import { setScorePreference, useScorePreference } from '../data/ratingPrefs'
import { RATING_MAX, TOP_RATED_MIN, type ScorePreference } from '../lib/ratings'
import type { Household, HouseholdRole, UserProfile } from '../lib/types'

function displayNameFor(profile: UserProfile): string {
  return profile.displayName ?? profile.email ?? `${profile.uid.slice(0, 6)}…`
}

/** Switch between the kitchens you belong to, or start a new one. */
function KitchenSwitcher() {
  const { user, profile, household, refresh } = useAuth()
  // Live, so a kitchen whose first read failed (no connection yet) appears as
  // soon as it can, and a rename shows without reopening Settings.
  const { kitchens: loaded, pending } = useHouseholds(profile?.householdIds ?? [])
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const [switchingTo, setSwitchingTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!user || !household) return null

  const switchTo = async (id: string) => {
    if (id === household.id || busy) return
    setBusy(true)
    setSwitchingTo(id)
    setError(null)
    try {
      await switchHousehold(user.uid, id)
      await refresh()
    } catch (cause) {
      setError(describeFirestoreError(cause, 'switch kitchens'))
    } finally {
      setBusy(false)
      setSwitchingTo(null)
    }
  }

  const create = async () => {
    const name = newName.trim()
    if (!name || busy) return
    setBusy(true)
    setError(null)
    try {
      await createHousehold(user.uid, name)
      await refresh()
      setCreating(false)
      setNewName('')
    } catch (cause) {
      setError(describeFirestoreError(cause, 'create a kitchen'))
    } finally {
      setBusy(false)
    }
  }

  const sublabel = (k: Household): string => {
    const owner = k.ownerUid === user.uid
    const others = k.memberUids.length + k.friendUids.length - 1
    if (others <= 0) return 'Just you'
    const parts = [`${k.memberUids.length} ${k.memberUids.length === 1 ? 'member' : 'members'}`]
    if (k.friendUids.length) {
      parts.push(`${k.friendUids.length} ${k.friendUids.length === 1 ? 'guest' : 'guests'}`)
    }
    const role = owner ? 'you own' : k.memberUids.includes(user.uid) ? 'member' : 'guest'
    return `${parts.join(', ')} · ${role}`
  }

  // The active kitchen is already in hand, so it's listed even before its own
  // read answers. Active first, then the rest by name.
  const kitchens = loaded.some((k) => k.id === household.id) ? loaded : [household, ...loaded]
  const stillLoading = pending - (loaded.some((k) => k.id === household.id) ? 0 : 1)
  const sorted = [...kitchens].sort((a, b) =>
    a.id === household.id ? -1 : b.id === household.id ? 1 : a.name.localeCompare(b.name),
  )

  return (
    <section>
      <h3 className="mb-1 font-serif text-[1.375rem] font-semibold leading-7">
        Your kitchens
      </h3>
      <ul className="space-y-2">
        {sorted.map((k) => {
          const active = k.id === household.id
          return (
            <li key={k.id}>
              <button
                type="button"
                onClick={() => switchTo(k.id)}
                disabled={active || busy}
                className={`flex w-full items-center gap-3 rounded-xl border py-3 pl-4 pr-3 text-left transition active:scale-[0.99] ${
                  active ? 'border-transparent bg-accent-soft' : 'border-edge bg-card'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{k.name}</span>
                  <span className="block text-sm text-ink-soft">
                    {sublabel(k)}
                  </span>
                </span>
                {active ? (
                  <span className="shrink-0 text-sm font-semibold">Active</span>
                ) : switchingTo === k.id ? (
                  <span className="shrink-0 text-sm text-ink-soft">Switching…</span>
                ) : (
                  <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-ink-faint" fill="none" aria-hidden="true">
                    <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            </li>
          )
        })}
        {stillLoading > 0 && (
          <li className="rounded-xl border border-dashed border-line p-3 text-sm text-ink-faint" role="status">
            {stillLoading === 1 ? 'Loading 1 more kitchen…' : `Loading ${stillLoading} more kitchens…`}
          </li>
        )}
      </ul>

      {creating ? (
        <div className="mt-2 flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Kitchen name"
            aria-label="New kitchen name"
            maxLength={60}
            autoCapitalize="words"
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-edge bg-card px-3 text-base outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={create}
            disabled={!newName.trim() || busy}
            className="min-h-11 shrink-0 rounded-xl bg-accent px-4 font-semibold text-white transition active:scale-[0.98] disabled:opacity-50 dark:text-stone-900"
          >
            {busy ? 'Creating…' : 'Create'}
          </button>
          <button
            type="button"
            onClick={() => {
              setCreating(false)
              setNewName('')
            }}
            className="min-h-11 shrink-0 rounded-xl border border-edge px-3 font-semibold bg-card"
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="mt-1 min-h-11 font-semibold text-accent underline underline-offset-2"
        >
          New kitchen
        </button>
      )}

      <StillWorking busy={busy} />
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </section>
  )
}

interface RowAction {
  label: string
  run: () => Promise<void>
  confirm?: string
  danger?: boolean
}

/** Who's in the kitchen, by name, with you and the owner marked. */
function PeopleList() {
  const { user, profile, household, refresh } = useAuth()
  const [profiles, setProfiles] = useState<Map<string, UserProfile>>(new Map())
  const [busy, setBusy] = useState<{ uid: string; label: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const memberUids = household?.memberUids ?? []
  const friendUids = household?.friendUids ?? []
  // Refetch when the roster changes — and also when your own name changes, so a
  // rename shows up here without leaving the screen.
  const rosterKey = [...memberUids, ...friendUids].sort().join(',')
  const selfName = profile?.displayName ?? ''

  useEffect(() => {
    if (!rosterKey) return
    let live = true
    fetchProfiles(rosterKey.split(','))
      .then((loaded) => {
        if (live) setProfiles(new Map(loaded.map((p) => [p.uid, p])))
      })
      .catch(() => {
        // Non-fatal — fall back to the uid-based placeholder below.
      })
    return () => {
      live = false
    }
  }, [rosterKey, selfName])

  if (!user || !household) return null

  const youAreOwner = user.uid === household.ownerUid
  const youAreMember = memberUids.includes(user.uid)

  const perform = async (uid: string, action: RowAction) => {
    if (action.confirm && !confirm(action.confirm)) return
    setError(null)
    setBusy({ uid, label: action.label })
    try {
      await action.run()
      // Membership isn't a live subscription, so pull the fresh household.
      await refresh()
    } catch (cause) {
      setError(describeFirestoreError(cause, 'update the kitchen'))
    } finally {
      setBusy(null)
    }
  }

  // Which actions the current viewer may take on a given person.
  const actionsFor = (uid: string, tag: 'member' | 'friend', name: string): RowAction[] => {
    const isYou = uid === user.uid
    const isOwnerRow = uid === household.ownerUid

    if (isYou) {
      // The owner can't leave (it would orphan the kitchen); everyone else can.
      return isOwnerRow
        ? []
        : [{ label: 'Leave', danger: true, confirm: 'Leave this kitchen? You’ll lose access until you’re invited back.', run: () => leaveHousehold(household.id, uid, tag) }]
    }

    if (youAreOwner) {
      return tag === 'member'
        ? [
            { label: 'Make guest', run: () => demoteToFriend(household.id, uid) },
            { label: 'Remove', danger: true, confirm: `Remove ${name} from the kitchen?`, run: () => removeMember(household.id, uid) },
          ]
        : [
            { label: 'Make member', run: () => promoteToMember(household.id, uid) },
            { label: 'Remove', danger: true, confirm: `Remove ${name} from the kitchen?`, run: () => removeFriend(household.id, uid) },
          ]
    }

    // A non-owner member may still manage read-only guests.
    if (youAreMember && tag === 'friend') {
      return [{ label: 'Remove', danger: true, confirm: `Remove ${name} from the kitchen?`, run: () => removeFriend(household.id, uid) }]
    }

    return []
  }

  const row = (uid: string, tag: 'member' | 'friend') => {
    const rowProfile =
      profiles.get(uid) ??
      ({ uid, displayName: null, email: null, photoURL: null, householdIds: [], defaultHouseholdId: null, pendingInvite: null } as UserProfile)
    const name = displayNameFor(rowProfile)
    const badges = [
      uid === user.uid ? 'you' : null,
      uid === household.ownerUid ? 'owner' : null,
      tag === 'friend' ? 'guest' : null,
    ].filter(Boolean) as string[]
    const actions = actionsFor(uid, tag, name)

    return (
      <li key={uid} className="py-2">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent">
            {name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate">{name}</span>
          {badges.length > 0 && <span className="shrink-0 text-sm text-ink-soft">{badges.join(', ')}</span>}
        </div>
        {actions.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-2 pl-12">
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                disabled={busy !== null}
                onClick={() => perform(uid, action)}
                className={`min-h-11 rounded-xl border border-edge bg-card px-4 font-semibold transition active:scale-[0.98] disabled:opacity-50 ${
                  action.danger ? 'text-red-600 dark:text-red-400' : ''
                }`}
              >
                {busy?.uid === uid && busy.label === action.label ? 'Saving…' : action.label}
              </button>
            ))}
          </div>
        )}
      </li>
    )
  }

  return (
    <section>
      <h3 className="mb-1 font-serif text-[1.375rem] font-semibold leading-7">
        In this kitchen
      </h3>
      <ul className="divide-y divide-line">
        {memberUids.map((uid) => row(uid, 'member'))}
        {friendUids.map((uid) => row(uid, 'friend'))}
      </ul>
      <StillWorking busy={busy !== null} />
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {youAreMember && !youAreOwner && (
        <p className="mt-2 text-sm text-ink-soft">
          Only the kitchen’s owner can remove or change members. You can manage guests.
        </p>
      )}
    </section>
  )
}

function useCopied() {
  const [copied, setCopied] = useState(false)
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard can be blocked; the code stays visible to copy by hand.
    }
  }
  return { copied, copy }
}

function InvitePanel({ role }: { role: HouseholdRole }) {
  const { user, household } = useAuth()
  const { copied, copy } = useCopied()
  const [code, setCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const householdId = household?.id
  const isMember = !!user && !!household && household.memberUids.includes(user.uid)

  // Show the link again after a reopen: an invite lives in Firestore, not just
  // in this component's state, so look up any outstanding one on mount.
  useEffect(() => {
    if (!householdId || !isMember) return
    let live = true
    listInvites(householdId, role)
      .then((invites) => {
        if (live && invites.length > 0) setCode(invites[0].code)
      })
      .catch(() => {
        // Non-fatal — the panel just falls back to the "Create" button.
      })
    return () => {
      live = false
    }
  }, [householdId, role, isMember])

  if (!user || !household || !isMember) return null

  const generate = async () => {
    setBusy(true)
    setError(null)
    try {
      // Retire any earlier links of this role so live invites don't pile up.
      await revokeInvites(household.id, role)
      setCode(await createInvite(household.id, household.name, user.uid, role))
    } catch (cause) {
      setError(describeFirestoreError(cause, 'create an invite'))
    } finally {
      setBusy(false)
    }
  }

  const revoke = async () => {
    setBusy(true)
    setError(null)
    try {
      await revokeInvites(household.id, role)
      setCode(null)
    } catch (cause) {
      setError(describeFirestoreError(cause, 'revoke the invite'))
    } finally {
      setBusy(false)
    }
  }

  const link = code ? inviteLink(code) : null
  // User-facing label: a 'friend' role is shown as "guest" everywhere in the UI
  // (the data model keeps the 'friend' role/keys — see firestore.rules).
  const label = role === 'friend' ? 'guest' : 'member'

  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <h3 className="font-semibold">Invite a {label}</h3>
      <p className="mt-1 text-sm text-ink-soft">
        {role === 'member'
          ? 'A member shares everything in this kitchen — recipes and the grocery list. You can add as many as you like.'
          : 'A guest can view, copy, and cook your recipes (all of them, unless you hide one), but can’t edit them or see your grocery list.'}
      </p>

      {!code ? (
        <button
          type="button"
          onClick={generate}
          disabled={busy}
          className="mt-3 min-h-11 rounded-xl bg-accent px-4 font-semibold text-white transition active:scale-[0.98] disabled:opacity-50 dark:text-stone-900"
        >
          {busy ? 'Creating…' : `Create ${label} invite`}
        </button>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="break-all rounded-xl bg-paper px-3 py-2 text-sm text-ink-soft">
            {link}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => link && copy(link)}
              className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-white transition active:scale-[0.98] dark:text-stone-900"
            >
              {copied ? 'Copied' : 'Copy link'}
            </button>
            <button
              type="button"
              onClick={revoke}
              disabled={busy}
              className="min-h-11 rounded-xl border border-edge px-4 transition active:scale-[0.98] disabled:opacity-50 font-semibold bg-card"
            >
              {busy ? 'Revoking…' : 'Revoke'}
            </button>
          </div>
          <p className="text-sm text-ink-soft">
            Send this link to the person you’re inviting. Anyone with it can join
            as a {label} until you revoke it.
          </p>
        </div>
      )}

      <StillWorking busy={busy} note={code ? 'The link works until this is done.' : undefined} />
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}

/** Rename the shared kitchen. Members only. */
function KitchenNameEditor() {
  const { user, household, refresh } = useAuth()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const current = household?.name ?? ''
  useEffect(() => {
    setName(current)
  }, [current])

  if (!user || !household || !household.memberUids.includes(user.uid)) return null

  const trimmed = name.trim()
  const dirty = trimmed !== current && trimmed.length > 0

  const save = async () => {
    if (!dirty) return
    setBusy(true)
    setError(null)
    try {
      await setHouseholdName(household.id, trimmed)
      await refresh()
      setSaved(true)
      setTimeout(() => setSaved(false), 1800)
    } catch (cause) {
      setError(describeFirestoreError(cause, 'rename the kitchen'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-line bg-card p-4">
      <h3 className="font-semibold">Kitchen name</h3>
      <p className="mt-1 text-sm text-ink-soft">Everyone in the kitchen sees this.</p>
      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={60}
          autoCapitalize="words"
          aria-label="Kitchen name"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-edge bg-paper px-3 text-base outline-none focus:border-accent"
        />
        <button
          type="button"
          onClick={save}
          disabled={!dirty || busy}
          className="min-h-11 shrink-0 rounded-xl bg-accent px-4 font-semibold text-white transition active:scale-[0.98] disabled:opacity-50 dark:text-stone-900"
        >
          {busy ? 'Saving…' : saved ? 'Saved' : 'Save'}
        </button>
      </div>
      <StillWorking busy={busy} />
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </section>
  )
}

/** Set your own screen name — the name members see on recipes and the roster. */
function NameEditor() {
  const { user, profile, refresh } = useAuth()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Seed the field from the stored name once it's loaded.
  const current = profile?.displayName ?? ''
  useEffect(() => {
    setName(current)
  }, [current])

  if (!user) return null

  const trimmed = name.trim()
  const dirty = trimmed !== current && trimmed.length > 0

  const save = async () => {
    if (!dirty) return
    setBusy(true)
    setError(null)
    try {
      await setDisplayName(user.uid, trimmed)
      await refresh()
      setSaved(true)
      setTimeout(() => setSaved(false), 1800)
    } catch (cause) {
      setError(describeFirestoreError(cause, 'save your name'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-line bg-card p-4">
      <h3 className="font-semibold">Your name</h3>
      <p className="mt-1 text-sm text-ink-soft">
        What the people in your kitchen see on recipes and the member list.
      </p>
      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={40}
          autoCapitalize="words"
          aria-label="Your name"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-edge bg-paper px-3 text-base outline-none focus:border-accent"
        />
        <button
          type="button"
          onClick={save}
          disabled={!dirty || busy}
          className="min-h-11 shrink-0 rounded-xl bg-accent px-4 font-semibold text-white transition active:scale-[0.98] disabled:opacity-50 dark:text-stone-900"
        >
          {busy ? 'Saving…' : saved ? 'Saved' : 'Save'}
        </button>
      </div>
      <StillWorking busy={busy} />
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </section>
  )
}

/**
 * When a recipe has your score and the kitchen's average, which one it goes
 * by — on its kitchen card and for Top rated (one score, so a card in Top
 * rated always shows what put it there). On this phone.
 */
function RatingSettings() {
  const prefer = useScorePreference()
  const options: Array<[ScorePreference, string]> = [
    ['mine', 'My score'],
    ['kitchen', 'Kitchen average'],
  ]
  return (
    <section className="rounded-xl border border-line bg-card p-4">
      <h3 className="font-semibold">Ratings</h3>
      <p className="mt-1 text-sm text-ink-soft">
        When a recipe has your score and the kitchen’s average, which one counts — on recipe cards and for
        Top rated ({TOP_RATED_MIN}/{RATING_MAX} and up). A recipe with only one uses that one.
      </p>
      <div role="group" aria-label="Score to use" className="mt-3 grid grid-cols-2 divide-x divide-edge overflow-clip rounded-xl border border-edge">
        {options.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={prefer === value}
            onClick={() => setScorePreference(value)}
            className={`min-h-12 px-3 font-semibold transition ${
              prefer === value ? 'bg-accent text-white dark:text-stone-900' : 'active:bg-accent-soft'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}

/** Notifications on this phone: imports ready for review, and timers. */
function NotificationSettings() {
  const state = useNotifications()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const run = async (fn: () => Promise<string | null | void>, done?: string) => {
    setBusy(true)
    setMessage(null)
    try {
      const problem = await fn()
      if (problem) setMessage({ text: problem, error: true })
      else if (done) setMessage({ text: done, error: false })
    } catch (cause) {
      setMessage({ text: cause instanceof Error ? cause.message : 'Something went wrong — try again.', error: true })
    } finally {
      setBusy(false)
    }
  }
  const button = 'min-h-11 rounded-xl px-4 font-semibold transition active:scale-[0.98] disabled:opacity-50'

  return (
    <section className="rounded-xl border border-line bg-card p-4">
      <h3 className="font-semibold">Notifications on this phone</h3>
      <p className="mt-1 text-sm text-ink-soft">
        When an imported recipe is ready for review, and when a kitchen timer finishes — even with the app closed.
      </p>
      {state.support === 'needs-home-screen' ? (
        <p className="mt-3 text-sm text-ink-soft">
          On iPhone they work in the Home Screen app: in Safari tap <span className="font-semibold text-ink">Share › Add to Home Screen</span>, then
          open Kitchen from your Home Screen and turn them on here.
        </p>
      ) : state.support === 'unsupported' ? (
        <p className="mt-3 text-sm text-ink-soft">This browser can’t show notifications.</p>
      ) : state.on ? (
        <>
          <label className="mt-3 flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              checked={timersNoteOn()}
              onChange={(e) => setTimersNote(e.target.checked)}
              className="size-6 shrink-0 accent-[var(--color-accent)]"
            />
            <span>Show running timers when I leave the app</span>
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void run(sendTestNotification, 'Sent — it should arrive in a moment.')} className={`${button} border border-edge bg-card`}>
              Send a test
            </button>
            <button type="button" disabled={busy} onClick={() => void run(disableNotifications, 'Turned off on this phone.')} className={`${button} border border-edge bg-card`}>
              Turn off
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(enableNotifications, 'Turned on. Try “Send a test”.')}
          className={`${button} mt-3 bg-accent text-white dark:text-stone-900`}
        >
          {busy ? 'Turning on…' : 'Turn on notifications'}
        </button>
      )}
      {state.blocked && !state.on && state.support === 'ok' && (
        <p className="mt-2 text-sm text-ink-soft">
          They’re blocked for this app right now. On iPhone: Settings › Notifications › Kitchen › Allow Notifications.
        </p>
      )}
      {message && (
        <p role={message.error ? 'alert' : 'status'} className={`mt-2 text-sm ${message.error ? 'text-red-600 dark:text-red-400' : 'text-ink-soft'}`}>
          {message.text}
        </p>
      )}
    </section>
  )
}

export default function SettingsPage() {
  const { user, household, signOut } = useAuth()
  if (!user || !household) return null

  const youAreMember = household.memberUids.includes(user.uid)

  return (
    <div className="min-h-dvh">
      <AppHeader title="Settings" back />

      <main className="pad-safe-bottom mx-auto max-w-3xl space-y-6 px-4 py-5">
        {/* Near the top so friends find it: a box to send feedback to the
            owner — or, for the owner, the inbox. */}
        <Feedback />

        <KitchenSwitcher />

        <PeopleList />

        {youAreMember && <KitchenNameEditor />}

        {youAreMember && (
          <section className="space-y-3">
            {/* A fresh panel per kitchen: one must never show, or claim to
                revoke, another's link. */}
            <InvitePanel key={`${household.id} member`} role="member" />
            <InvitePanel key={`${household.id} friend`} role="friend" />
          </section>
        )}

        <NameEditor />

        <RatingSettings />

        <NotificationSettings />

        <section className="rounded-xl border border-line bg-card p-4">
          <h3 className="font-semibold">Signed in</h3>
          <p className="mt-1 text-sm text-ink-soft">{user.email}</p>
          <button
            type="button"
            onClick={signOut}
            className="mt-3 min-h-11 rounded-xl border border-edge px-4 transition active:scale-[0.98] font-semibold bg-card"
          >
            Sign out
          </button>
        </section>

        <VersionInfo />
      </main>
    </div>
  )
}
