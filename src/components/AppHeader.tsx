import type { ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Link, useAppNav } from './nav'
import { useReviewRecipes } from '../data/recipes'
import { useFeedback } from '../data/feedback'

interface Props {
  /** The screen's name; the kitchen's own name when left out. `null` for none
   * (a recipe's title is on its page, and once is enough). */
  title?: string | null
  /** Show a back chevron to this screen's parent (a recipe → the kitchen, cook
   * mode → its recipe; see components/nav.tsx) — the same place a swipe goes. */
  back?: boolean
  /** Override for screens with their own inner steps (Add a recipe's import
   * screens). */
  onBack?: () => void
  /** Show the "add a recipe" shortcut (members only). */
  add?: boolean
  /** Show the grocery-list (cart) shortcut. */
  cart?: boolean
  /** This screen's own buttons, before and after the cart. */
  before?: ReactNode
  after?: ReactNode
}

/** Every round icon button up here: 44pt, no outline. */
export const HEADER_BUTTON = 'relative grid size-11 shrink-0 place-items-center rounded-full transition active:bg-line'

export default function AppHeader({ title, back, onBack, add, cart, before, after }: Props) {
  const { user, profile, household } = useAuth()
  // Email/password accounts carry no auth displayName, so prefer the profile's.
  const displayName = profile?.displayName ?? user?.displayName ?? user?.email ?? '?'
  // Members only: adding recipes and the grocery list are both
  // member actions — a guest (friend) can't read or write them, so hide the
  // shortcuts rather than offer a tap that errors.
  const isMember = !!user && !!household && household.memberUids.includes(user.uid)
  const canAdd = add && isMember
  // Imports waiting for someone to look them over, counted on the "+".
  const waiting = useReviewRecipes().recipes.length
  // Feedback waiting for the app's owner, counted on their initial (Settings).
  const feedback = useFeedback()
  const openFeedback = feedback.owner ? feedback.items.filter((f) => !f.done).length : 0
  const { goUp } = useAppNav()

  return (
    // Sticky: the header (with its shortcuts) stays at the top while you scroll.
    <header className="pad-safe-top sticky top-0 z-20 bg-paper">
      <div className={`mx-auto flex max-w-3xl items-center gap-1 pb-1 pr-2 ${back ? 'pl-2' : 'pl-4'}`}>
        {back && (
          <button type="button" onClick={onBack ?? goUp} aria-label="Back" className={HEADER_BUTTON}>
            <BackChevron />
          </button>
        )}
        {title === null ? (
          <span className="flex-1" />
        ) : (
          <h1 className={`min-w-0 flex-1 truncate font-serif font-semibold ${back ? 'text-2xl' : 'text-[1.75rem] leading-10'}`}>
            {title ?? household?.name ?? 'Curated Kitchen'}
          </h1>
        )}

        {before}
        {canAdd && (
          <Link
            to="/add"
            title="Add a recipe"
            aria-label={waiting ? `Add a recipe — ${waiting} awaiting review` : 'Add a recipe'}
            className={HEADER_BUTTON}
          >
            <svg viewBox="0 0 24 24" className="size-6" fill="none" aria-hidden="true">
              <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            {waiting > 0 && (
              <span
                aria-hidden
                className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-semibold text-white dark:text-stone-900"
              >
                {waiting}
              </span>
            )}
          </Link>
        )}
        {cart && isMember && (
          <Link
            to="/list"
            title="Grocery list"
            aria-label="Grocery list"
            className={HEADER_BUTTON}
          >
            <svg viewBox="0 0 24 24" className="size-6" fill="none" aria-hidden="true">
              <path
                d="M4 5h2l1.5 10.5A2 2 0 0 0 9.5 17h7a2 2 0 0 0 2-1.6L20 8H7"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="10" cy="20" r="1.2" fill="currentColor" />
              <circle cx="17" cy="20" r="1.2" fill="currentColor" />
            </svg>
          </Link>
        )}
        {after}
        {/* Settings hangs off the kitchen, so its button is only there. */}
        {!back && <Link
          to="/settings"
          title="Settings"
          aria-label={openFeedback ? `Settings — ${openFeedback} feedback waiting` : 'Settings'}
          className={HEADER_BUTTON}
        >
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt=""
              referrerPolicy="no-referrer"
              className="size-9 rounded-full"
            />
          ) : (
            <span className="grid size-9 place-items-center rounded-full bg-accent-soft font-semibold text-accent">
              {displayName.slice(0, 1).toUpperCase()}
            </span>
          )}
          {openFeedback > 0 && (
            <span
              aria-hidden
              className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-semibold text-white dark:text-stone-900"
            >
              {openFeedback}
            </span>
          )}
        </Link>}
      </div>
    </header>
  )
}

function BackChevron() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="none" aria-hidden="true">
      <path d="M15 19l-7-7 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
