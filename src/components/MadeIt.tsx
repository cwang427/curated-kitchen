import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { markMade, setMyRating, takeRatePrompt, unmarkMade, useKitchenCooked, useMyCooked } from '../data/cooked'
import { describeFirestoreError } from '../lib/errors'
import { RATING_MAX, describeOthers, formatScore, kitchenScore, othersWhoMade } from '../lib/ratings'
import type { Recipe } from '../lib/types'
import CheckIcon from './CheckIcon'
import Sheet from './Sheet'

const SCORES = Array.from({ length: RATING_MAX }, (_, i) => i + 1)

/**
 * "How was it?" — your score, 1–10, as ten big buttons (two rows of five, so
 * each is a real target with wet hands). A tap saves at once; tapping the lit
 * one again clears it. Opened from the recipe page, and after cook mode's
 * Finish ✓ (which has already marked it made).
 */
export function RateSheet({ slug, title, onClose }: { slug: string; title: string; onClose: () => void }) {
  const { user } = useAuth()
  const entry = useMyCooked()[slug] ?? null
  const [error, setError] = useState<string | null>(null)
  if (!user) return null

  // Writes go to the phone's copy first (the listener shows them at once) and
  // reach Firestore when they can, so nothing waits on the network here.
  const save = (write: Promise<void>, what: string) => {
    setError(null)
    write.catch((cause) => setError(describeFirestoreError(cause, what)))
  }
  const pick = (score: number) =>
    save(setMyRating(user.uid, slug, entry?.rating === score ? null : score, entry), 'save your score')
  const remove = () => {
    if (entry?.rating != null && !confirm(`Remove your ${entry.rating}/${RATING_MAX} for this recipe too?`)) return
    unmarkMade(user.uid, slug).catch((cause) => alert(describeFirestoreError(cause, 'update this recipe')))
    onClose()
  }

  return (
    <Sheet title="How was it?" onClose={onClose}>
        <div className="mx-auto max-w-md space-y-4 px-4 py-4">
          <div>
            <p className="font-semibold">{title}</p>
            {entry ? (
              <p className="mt-0.5 flex items-center gap-1 text-sm text-check">
                <CheckIcon className="size-4" /> You made this
              </p>
            ) : (
              <p className="mt-0.5 text-sm text-ink-soft">Pick a score. That marks it as made, too.</p>
            )}
          </div>

          <div>
            <div role="group" aria-label={`Your score, 1 to ${RATING_MAX}`} className="grid grid-cols-5 gap-2">
              {SCORES.map((score) => {
                const lit = entry?.rating === score
                return (
                  <button
                    key={score}
                    type="button"
                    aria-pressed={lit}
                    aria-label={`${score} out of ${RATING_MAX}`}
                    onClick={() => pick(score)}
                    className={`h-14 rounded-xl text-lg font-semibold tabular-nums transition active:scale-95 ${
                      lit ? 'bg-accent text-white dark:text-stone-900' : 'border border-edge bg-card'
                    }`}
                  >
                    {score}
                  </button>
                )
              })}
            </div>
            <div className="mt-1.5 flex justify-between text-sm text-ink-soft">
              <span>1 · not again</span>
              <span>{RATING_MAX} · loved it</span>
            </div>
          </div>

          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

          {entry ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="grid h-14 w-full place-items-center rounded-xl bg-accent font-semibold text-white transition active:scale-[0.99] dark:text-stone-900"
              >
                Done
              </button>
              <button
                type="button"
                onClick={remove}
                className="min-h-11 w-full text-center text-ink-soft underline underline-offset-2"
              >
                I haven’t made this
              </button>
            </>
          ) : (
            <>
              {/* Made it but would rather not score it. */}
              <button
                type="button"
                onClick={() => {
                  markMade(user.uid, slug).catch((cause) => alert(describeFirestoreError(cause, 'mark it as made')))
                  onClose()
                }}
                className="grid h-14 w-full place-items-center rounded-xl border border-edge bg-card font-semibold transition active:scale-[0.99]"
              >
                Mark as made, no score
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 w-full text-center text-ink-soft underline underline-offset-2"
              >
                Cancel
              </button>
            </>
          )}
        </div>
    </Sheet>
  )
}

/**
 * Under a recipe's times: what you gave it, then the kitchen's average and who
 * else made it, with the button that changes yours beside them. Each person has
 * their own: a couple can disagree, and a guest can rate what they cook from a
 * kitchen they visit.
 */
export default function MadeIt({ recipe }: { recipe: Recipe }) {
  const { user, household } = useAuth()
  const entry = useMyCooked()[recipe.slug] ?? null
  const kitchen = useKitchenCooked()
  const [rating, setRating] = useState(false)
  // The kitchen's people are the active kitchen's; a recipe opened from
  // another kitchen (by link) shows just yours.
  const here = !!household && recipe.householdId === household.id
  const others = here ? othersWhoMade(recipe.slug, kitchen) : []
  const average = here ? kitchenScore(recipe.slug, entry, kitchen) : null

  // Cook mode's Finish ✓ lands here asking how it was. In an effect, not a
  // state initializer, so React's dev-mode double render can't swallow it.
  useEffect(() => {
    if (takeRatePrompt(recipe.slug)) setRating(true)
  }, [recipe.slug])

  if (!user) return null

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="font-semibold">
          {!entry ? 'Made it?' : entry.rating === null ? 'You made this' : `You gave it ${entry.rating}/${RATING_MAX}`}
        </p>
        {others.length > 0 && (
          <p className="text-sm text-ink-soft">
            {average !== null && `Kitchen average ${formatScore(average)}/${RATING_MAX} · `}
            {describeOthers(others)}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => setRating(true)}
        className="min-h-11 shrink-0 rounded-xl border border-edge bg-card px-4 font-semibold transition active:scale-[0.98]"
      >
        {entry?.rating != null ? 'Change score' : 'Rate it'}
      </button>
      {rating && <RateSheet slug={recipe.slug} title={recipe.title} onClose={() => setRating(false)} />}
    </div>
  )
}
