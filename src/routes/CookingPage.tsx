import { useEffect, useMemo, useState } from 'react'
import { Link, useAppNav } from '../components/nav'
import AppHeader from '../components/AppHeader'
import { ClockIcon, NextIcon, TogetherIcon } from '../components/Icons'
import { useAuth } from '../auth/AuthProvider'
import { useRecipes } from '../data/recipes'
import { clearBoard, useCookBoard } from '../data/cookBoard'
import { useCookSession } from '../data/cooksession'
import { buildTimeline, type AgendaItem } from '../lib/cookboard'
import { formatStepQuantity, parseStepText, splitStepText } from '../lib/quantity'
import type { Recipe } from '../lib/types'

/* ---------------------------------------------------------------- *
 * Cooking now — the multi-dish timeline
 *
 * A coordination view over everything you're cooking at once on this device. It
 * reads only what's real: where you are in each dish and its running timers
 * (which carry a wall-clock end time). So it can say truthfully which dishes have
 * nothing counting down and need you now, and exactly when each timer will ring —
 * a compact strip for the glance, an "Up next" list for the doing. It does not
 * predict the future shape of steps you haven't reached; that needs per-step
 * durations (a later phase). Cook-together (two phones, one recipe) is separate
 * and shown only as a link.
 * ---------------------------------------------------------------- */

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}:${rem.toString().padStart(2, '0')}`
}

/** Timer labels carry a " · Recipe" suffix; drop it where the dish is already named. */
function shortLabel(label: string): string {
  return label.split(' · ')[0]
}

/** One line of step prose with its {{ }} amounts scaled. */
function StepText({ line, scale }: { line: string; scale: number }) {
  return (
    <>
      {parseStepText(line).map((seg, i) =>
        seg.type === 'text' ? (
          <span key={i}>{seg.value}</span>
        ) : (
          <strong key={i} className="font-semibold tabular-nums">
            {formatStepQuantity(seg, scale)}
          </strong>
        ),
      )}
    </>
  )
}

/** The first cook-mode line of a dish's current step, or null. */
function currentLine(recipe: Recipe | undefined, stepIndex: number): string | null {
  if (!recipe || recipe.steps.length === 0) return null
  const step = recipe.steps[Math.min(stepIndex, recipe.steps.length - 1)]
  const lines = step.brief && step.brief.length > 0 ? step.brief : splitStepText(step.text)
  return lines[0] ?? step.text
}

export default function CookingPage() {
  const { goTo } = useAppNav()
  const { household } = useAuth()
  const householdId = household?.id ?? null
  const { recipes } = useRecipes(householdId)
  const { session } = useCookSession(householdId)
  const board = useCookBoard()

  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [])

  const recipeBySlug = useMemo(() => new Map(recipes.map((r) => [r.slug, r] as const)), [recipes])
  const scaleBySlug = useMemo(
    () => new Map(board.dishes.map((d) => [d.slug, d.scale] as const)),
    [board.dishes],
  )
  const timeline = useMemo(() => buildTimeline(board.dishes, now), [board.dishes, now])

  const cookHref = (slug: string) => `/r/${slug}/cook?x=${scaleBySlug.get(slug) ?? 1}`

  // Strip window: round the furthest live timer up to a friendly 5-minute mark.
  const horizonMin = timeline.horizonMs ? Math.max(5, Math.ceil(timeline.horizonMs / 60000 / 5) * 5) : 0
  const horizonMs = horizonMin * 60000

  const attentionCount = timeline.statuses.filter((s) => s.attention).length
  const soonest = timeline.statuses
    .map((s) => s.soonestEndsAt)
    .filter((e): e is number => e !== null)
    .sort((a, b) => a - b)[0]

  const empty = board.dishes.length === 0

  return (
    <div className="min-h-dvh">
      <AppHeader title="Cooking now" back cart />

      <main className="pad-safe-bottom mx-auto max-w-3xl px-4 py-4">
        {/* Two-phone cook-together is a separate mode; surface it as a link. */}
        {session && (
          <Link
            to={`/r/${session.recipeSlug}/cook?x=${session.scale}`}
            className="mb-4 flex min-h-14 items-center gap-3 rounded-xl bg-accent-soft py-2 pl-4 pr-3 transition active:scale-[0.99]"
          >
            <TogetherIcon />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Cooking together</span>
              <span className="block truncate text-sm text-ink-soft">{session.recipeTitle}</span>
            </span>
            <NextIcon className="size-5" />
          </Link>
        )}

        {empty ? (
          <div className="mt-16 space-y-3 text-center">
            <p className="font-serif text-xl font-semibold">Nothing cooking right now</p>
            <p className="mx-auto max-w-sm text-balance text-sm text-ink-soft">
              Start a recipe and it shows up here. Cook a few at once, and this timeline keeps them all in view.
            </p>
            <Link
              to="/"
              className="inline-grid h-14 place-items-center rounded-xl bg-accent px-6 font-semibold text-white dark:text-stone-900"
            >
              Browse recipes
            </Link>
          </div>
        ) : (
          <>
            {/* A one-line read on the whole session. */}
            <p className="mb-3 text-ink-soft">
              {board.dishes.length} {board.dishes.length === 1 ? 'dish' : 'dishes'} cooking
              {attentionCount > 0 && (
                <>
                  {' · '}
                  <span className="font-semibold text-ink">
                    {attentionCount} need{attentionCount === 1 ? 's' : ''} you now
                  </span>
                </>
              )}
              {attentionCount === 0 && soonest && (
                <> · next timer in {clock((soonest - now) / 1000)}</>
              )}
            </p>

            {/* The strip: one lane per dish, only meaningful while a timer runs. */}
            {timeline.horizonMs !== null && (
              <div className="border-y border-line py-3">
                <div className="mb-1 flex justify-between pl-30 text-sm text-ink-soft">
                  <span>Now</span>
                  {horizonMin >= 10 && <span>{Math.round(horizonMin / 2)} min</span>}
                  <span>{horizonMin} min</span>
                </div>

                <div>
                  {timeline.statuses.map((s) => {
                    const live = s.running.filter((t) => !t.done)
                    const rang = s.running.some((t) => t.done)
                    const stepCount = recipeBySlug.get(s.slug)?.steps.length
                    const barFrac = live[0] ? Math.min(1, (live[0].endsAt - now) / horizonMs) : 0
                    return (
                      <Link key={s.slug} to={cookHref(s.slug)} className="flex min-h-14 items-center gap-2 py-1.5">
                        <span className="w-28 shrink-0 pr-1">
                          <span className="line-clamp-2 text-sm font-semibold leading-tight">{s.title}</span>
                          <span className="block text-sm text-ink-soft">
                            Step {s.stepIndex + 1}
                            {stepCount ? ` of ${stepCount}` : ''}
                          </span>
                        </span>
                        <span className="relative h-9 flex-1 overflow-clip rounded-xl border border-line bg-card">
                          {/* The words sit over the bar, not inside it, so a
                              nearly finished timer still says what it is. */}
                          {live[0] && (
                            <>
                              <span className="absolute inset-y-0 left-0 bg-accent-soft" style={{ width: `${Math.max(barFrac * 100, 3)}%` }} />
                              <span className="absolute inset-0 flex items-center px-2.5 text-sm">
                                <span className="truncate">
                                  <span className="font-semibold tabular-nums">{clock(live[0].secondsLeft)}</span> {shortLabel(live[0].label)}
                                </span>
                              </span>
                            </>
                          )}
                          {/* Extra concurrent timers as end-cap dots. */}
                          {live.slice(1).map((t) => (
                            <span
                              key={t.id}
                              className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-accent bg-card"
                              style={{ left: `${Math.min(100, ((t.endsAt - now) / horizonMs) * 100)}%` }}
                              aria-hidden="true"
                            />
                          ))}
                          {rang && (
                            <span className="absolute inset-y-0 right-0 flex items-center bg-accent px-2.5 text-sm font-semibold text-white dark:text-stone-900">
                              Time’s up
                            </span>
                          )}
                          {live.length === 0 && !rang && (
                            <span className="absolute inset-0 flex items-center px-2.5 text-sm text-ink-soft">No timer running</span>
                          )}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Up next: the actual to-do surface, merged and time-sorted. */}
            <h2 className="mb-1 mt-6 font-serif text-[1.375rem] font-semibold leading-7">
              Up next
            </h2>
            <ul className="divide-y divide-line">
              {timeline.agenda.map((item) => (
                <AgendaRow
                  key={item.key}
                  item={item}
                  now={now}
                  recipe={recipeBySlug.get(item.dishSlug)}
                  stepIndex={
                    timeline.statuses.find((s) => s.slug === item.dishSlug)?.stepIndex ?? 0
                  }
                  scale={scaleBySlug.get(item.dishSlug) ?? 1}
                  onOpen={() => goTo(cookHref(item.dishSlug))}
                />
              ))}
            </ul>

            <div className="mt-6 flex items-center justify-between">
              <Link
                to="/"
                className="grid min-h-11 place-items-center font-semibold text-accent underline underline-offset-2"
              >
                Cook another recipe
              </Link>
              <button
                type="button"
                onClick={() => {
                  if (confirm('Clear the cooking timeline? This won’t change your recipes.')) {
                    clearBoard()
                  }
                }}
                className="min-h-11 text-ink-soft underline underline-offset-2"
              >
                Clear all
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

function AgendaRow({
  item,
  now,
  recipe,
  stepIndex,
  scale,
  onOpen,
}: {
  item: AgendaItem
  now: number
  recipe: Recipe | undefined
  stepIndex: number
  scale: number
  onOpen: () => void
}) {
  const stepCount = recipe?.steps.length
  const stepLabel = stepCount ? `step ${stepIndex + 1} of ${stepCount}` : null
  const line = currentLine(recipe, stepIndex)

  // "Now" for anything needing you, else the timer's live countdown.
  const when = item.kind === 'timer' && item.endsAt !== null ? clock((item.endsAt - now) / 1000) : 'Now'

  return (
    <li>
      <button type="button" onClick={onOpen} className="flex min-h-16 w-full items-center gap-3 py-3 text-left transition active:opacity-60">
        <span className={`w-16 shrink-0 text-lg font-semibold tabular-nums ${item.kind === 'now' ? 'text-accent' : ''}`}>{when}</span>

        <span className="min-w-0 flex-1">
          {item.done ? (
            <>
              <span className="block font-semibold">Time’s up: {shortLabel(item.label)}</span>
              <span className="block truncate text-sm text-ink-soft">{item.dishTitle}</span>
            </>
          ) : item.kind === 'now' ? (
            <>
              <span className="line-clamp-2">
                {line ? <StepText line={line} scale={scale} /> : 'Carry on with this dish'}
              </span>
              <span className="block truncate text-sm text-ink-soft">
                {item.dishTitle}
                {stepLabel && ` · ${stepLabel}`}
              </span>
            </>
          ) : (
            <>
              <span className="block font-semibold">{item.dishTitle}</span>
              <span className="block truncate text-sm text-ink-soft">
                {shortLabel(item.label)}
                {stepLabel && ` · ${stepLabel}`}
              </span>
            </>
          )}
        </span>

        {item.kind === 'timer' ? <ClockIcon className="size-5 text-ink-soft" /> : <NextIcon className="size-5 text-ink-soft" />}
      </button>
    </li>
  )
}
