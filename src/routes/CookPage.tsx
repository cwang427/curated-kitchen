import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Link, useAppNav } from '../components/nav'
import { PhotoStrip } from '../components/PhotoViewer'
import { useRecipe } from '../data/recipes'
import { useAuth } from '../auth/AuthProvider'
import {
  endCookSession,
  setSessionStep,
  setSessionTimers,
  startCookSession,
  useCookSession,
} from '../data/cooksession'
import { getDish, removeDish, upsertDish, useCookBoard } from '../data/cookBoard'
import { askToRate, markMade } from '../data/cooked'
import { photoSrc, usePhotoUrls } from '../data/photos'
import { timerRangHere } from '../data/notifications'
import { NotifyNudge } from '../components/ImportQueue'
import { formatIngredient, formatStepQuantity, ingredientsAtStep, parseStepText, splitStepText } from '../lib/quantity'
import type { CookDish, CookSession, Ingredient, Step, SyncTimer } from '../lib/types'

/* ---------------------------------------------------------------- *
 * Cook mode
 *
 * A full-screen, one-step-at-a-time view for actually cooking: big text, big
 * targets (hands are wet or full), the screen kept awake, and timers that keep
 * running in a tray as you move between steps — because you start a simmer on
 * step 4 and then go prep step 5 while it runs.
 *
 * "Cook together" mirrors the current step and the timers to a shared session
 * doc so both phones stay in step. Timers are stored endsAt-first (a wall-clock
 * epoch), so each phone derives its own countdown from a local tick and we only
 * write on real actions — never every second.
 * ---------------------------------------------------------------- */

/** A timer with its live countdown filled in for display. */
type DisplayTimer = SyncTimer & { done: boolean }

/**
 * Step photos in cook mode: one big image, or a horizontal strip of several.
 * A separate component so its usePhotoUrls hook stays out of CookPage's own
 * hook order (which has early returns before the current step is known).
 */
function CookStepPhotos({ ids }: { ids: string[] }) {
  const list = ids ?? []
  const photoUrls = usePhotoUrls(list)
  const photos = list
    .map((entry) => photoSrc(entry, photoUrls))
    .filter((src): src is string => !!src)
  return <PhotoStrip srcs={photos} className="mt-6" />
}

/** One line of step prose, with its {{ }} amounts scaled. */
function StepLine({ line, scale }: { line: string; scale: number }) {
  return (
    <>
      {parseStepText(line).map((seg, i) =>
        seg.type === 'text' ? (
          <span key={i}>{seg.value}</span>
        ) : (
          <strong key={i} className="font-semibold text-accent tabular-nums">
            {formatStepQuantity(seg, scale)}
          </strong>
        ),
      )}
    </>
  )
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}:${rem.toString().padStart(2, '0')}`
}

/** "2", "1.5", "0.5" — no trailing zeros, for the ×N scale badge. */
function fmtScale(scale: number): string {
  return String(Math.round(scale * 100) / 100)
}

/** A running timer that has reached its end time. */
function isDone(timer: SyncTimer, at: number): boolean {
  return timer.endsAt !== null && at >= timer.endsAt
}

/** A short beep via Web Audio; the context is unlocked by the tap that starts a timer. */
function useAlarm() {
  const ctxRef = useRef<AudioContext | null>(null)

  const unlock = useCallback(() => {
    if (!ctxRef.current) {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (Ctor) ctxRef.current = new Ctor()
    }
    void ctxRef.current?.resume()
  }, [])

  const ring = useCallback(() => {
    const ctx = ctxRef.current
    if (ctx) {
      void ctx.resume()
      // Three rising beeps.
      ;[0, 0.3, 0.6].forEach((offset, i) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.frequency.value = 660 + i * 220
        osc.connect(gain)
        gain.connect(ctx.destination)
        const t = ctx.currentTime + offset
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25)
        osc.start(t)
        osc.stop(t + 0.26)
      })
    }
    // No-op on iOS (unsupported), a nudge everywhere else.
    navigator.vibrate?.([200, 100, 200])
  }, [])

  return { unlock, ring }
}

/** Keep the screen awake while cooking; re-acquire when the app returns to foreground. */
function useWakeLock() {
  useEffect(() => {
    let sentinel: WakeLockSentinel | null = null
    let released = false

    const acquire = async () => {
      if (!('wakeLock' in navigator)) return
      try {
        sentinel = await navigator.wakeLock.request('screen')
      } catch {
        // Denied (e.g. low battery) — cooking still works, the screen may dim.
      }
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible' && !released) void acquire()
    }

    void acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      released = true
      document.removeEventListener('visibilitychange', onVisible)
      void sentinel?.release().catch(() => {})
    }
  }, [])
}

function TimerTray({
  timers,
  onToggle,
  onReset,
  onDismiss,
}: {
  timers: DisplayTimer[]
  onToggle: (id: string) => void
  onReset: (id: string) => void
  onDismiss: (id: string) => void
}) {
  if (timers.length === 0) return null
  return (
    <div className="space-y-2">
      {timers.map((timer) => (
        <div
          key={timer.id}
          className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${
            timer.done ? 'border-accent bg-accent-soft' : 'border-line bg-card'
          } ${timer.done ? 'animate-pulse' : ''}`}
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-ink-soft">{timer.label}</p>
            <p className="font-mono text-2xl tabular-nums">
              {timer.done ? "Time's up" : clock(timer.remaining)}
            </p>
          </div>
          {timer.done ? (
            <button
              type="button"
              onClick={() => onDismiss(timer.id)}
              className="min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-white dark:text-stone-900"
            >
              Dismiss
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onReset(timer.id)}
                aria-label="Reset timer"
                className="grid size-11 place-items-center rounded-full border border-line text-ink-soft"
              >
                ↺
              </button>
              <button
                type="button"
                onClick={() => onDismiss(timer.id)}
                aria-label="Remove timer"
                className="grid size-11 place-items-center rounded-full border border-line text-ink-soft"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => onToggle(timer.id)}
                className="min-h-11 min-w-16 rounded-full bg-accent px-4 text-sm font-semibold text-white dark:text-stone-900"
              >
                {timer.endsAt ? 'Pause' : 'Start'}
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  )
}

/** A running timer whose step isn't the one you're looking at — background work. */
type AwayTimer = DisplayTimer & { stepIndex: number; blurb: string }

/** A short, human label for a step: its first cook-mode line (or first sentence
 * of the prose), with {{ }} amount markers stripped — enough to say "which step". */
function stepBlurb(step: Step): string {
  const first =
    step.brief && step.brief.length > 0 ? step.brief[0] : splitStepText(step.text)[0] ?? step.text
  return first.replace(/\{\{\s*|\s*\}\}/g, '').trim()
}

/** Phrases that mean "stay here" — a step that needs the cook's constant hands. */
const HANDS_ON =
  /\b(constantly|continuously|keep (stirring|whisking|moving)|do(?:n['’]?t| not) (?:walk away|leave|stop)|watch(?:ing)? (?:closely|carefully)|stirring (?:constantly|continuously|often)|whisk(?:ing)? (?:constantly|continuously)|without (?:stirring|walking away))\b/i

/**
 * Is this step a mostly-unattended wait the cook can step away from? Prefer the
 * AI import's `handsOff` tag; for recipes imported before it (tag absent), fall
 * back to prose — treat a step as a wait unless it demands constant attention.
 * Only gates the "work ahead" nudge, which already requires a running timer.
 */
function stepIsHandsOff(step: Step): boolean {
  if (typeof step.handsOff === 'boolean') return step.handsOff
  const text = [step.text, ...(step.brief ?? [])].join(' ')
  return !HANDS_ON.test(text)
}

/**
 * "Meanwhile" band — a timer running for a step you've moved on from, so it stays
 * visible and one tap jumps you back. Tap anywhere to check on that step; when it
 * rings the band turns into a prominent "← Back to step N". This is the whole of
 * intra-recipe multitasking: focus stays on one step, background timers surface
 * here instead of being forgotten.
 */
function MeanwhileBand({ timer, onJump }: { timer: AwayTimer; onJump: () => void }) {
  const n = timer.stepIndex + 1
  if (timer.done) {
    return (
      <button
        type="button"
        onClick={onJump}
        className="flex w-full animate-pulse items-center gap-3 rounded-xl border border-accent bg-accent-soft px-3 py-2 text-left"
      >
        <span className="size-2.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-accent">
            Time’s up · Step {n}
          </span>
          <span className="block truncate text-sm font-medium">{timer.blurb}</span>
        </span>
        <span className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-sm font-semibold text-white dark:text-stone-900">
          ← Back to {n}
        </span>
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onJump}
      className="flex w-full items-center gap-3 rounded-xl border border-accent/40 bg-card px-3 py-2 text-left"
    >
      <span className="size-2.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-bold uppercase tracking-wide text-accent">
          Meanwhile · Step {n}
        </span>
        <span className="block truncate text-sm text-ink-soft">{timer.blurb}</span>
      </span>
      <span className="shrink-0 font-mono text-xl font-semibold tabular-nums">{clock(timer.remaining)}</span>
      <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-accent" fill="none" aria-hidden="true">
        <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

export default function CookPage() {
  const { slug } = useParams<{ slug: string }>()
  const [params] = useSearchParams()
  // ✕ and End cooking go up to the recipe — wherever cooking was started from
  // (the list's resume banner, the timeline), and the same place a swipe goes.
  const { goUp } = useAppNav()
  const { recipe, loading } = useRecipe(slug)
  const { user, household, profile } = useAuth()
  const householdId = household?.id ?? null
  const { session } = useCookSession(householdId)

  const scaleParam = Number(params.get('x')) || 1
  const board = useCookBoard()
  // Solo cooking resumes from this dish's saved progress on the cook board
  // (localStorage) when it's already there; otherwise it starts fresh.
  const [initialDish] = useState<CookDish | null>(() => (slug ? getDish(slug) : null))
  const [localIndex, setLocalIndex] = useState(() => initialDish?.stepIndex ?? 0)
  const [localTimers, setLocalTimers] = useState<SyncTimer[]>(() => initialDish?.timers ?? [])
  // The dish's original start time, preserved across every board write.
  const startedAtRef = useRef(initialDish?.startedAt ?? Date.now())
  // Mise en place: which of a step's ingredients you've gathered/measured.
  // Kept per-phone (personal), keyed by step + ingredient so each step tracks
  // its own and your ticks survive stepping Back and forth.
  const [prepped, setPrepped] = useState<Set<string>>(new Set())
  // A local clock the timers count down against, ticked every 500ms.
  const [now, setNow] = useState(() => Date.now())
  const { unlock, ring } = useAlarm()
  useWakeLock()
  const rungRef = useRef<Set<string>>(new Set())
  // A solo cook is "active" once resumed or advanced past step 1. From then on
  // every step change is saved — including stepping back to step 1 — so resume
  // always returns to the last step you were on, not the furthest you reached.
  const startedRef = useRef(initialDish !== null)

  // Synced when a session is live for *this* recipe. The session then owns the
  // scale, current step, and timers; otherwise we cook solo from local state.
  const synced = !!(session && recipe && session.recipeSlug === recipe.slug)
  const scale = synced ? session!.scale : scaleParam
  const timers = synced ? session!.timers : localTimers

  const byId = useMemo(
    () => new Map((recipe?.ingredients ?? []).map((i) => [i.id, i] as const)),
    [recipe],
  )

  // Tick the local clock; timers derive their countdown from it.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [])

  // Fire the alarm once as each running timer crosses zero. Ringing is local, so
  // both phones beep independently; a reset/pause clears the ring so it can fire
  // again next time.
  useEffect(() => {
    const rung = rungRef.current
    for (const timer of timers) {
      if (isDone(timer, now)) {
        if (!rung.has(timer.id)) {
          rung.add(timer.id)
          ring()
          // Rung here, on screen: no notification for it too.
          if (document.visibilityState === 'visible') timerRangHere(timer.id, timer.endsAt!)
        }
      } else {
        rung.delete(timer.id)
      }
    }
  }, [now, timers, ring])

  // When a session ends (here or on the other phone), keep cooking solo from
  // exactly where the shared session left off instead of snapping back.
  const prevSyncedRef = useRef(false)
  const lastSessionRef = useRef<CookSession | null>(null)
  useEffect(() => {
    if (synced && session) lastSessionRef.current = session
  }, [synced, session])
  useEffect(() => {
    if (prevSyncedRef.current && !synced) {
      const last = lastSessionRef.current
      if (last) {
        setLocalIndex(last.stepIndex)
        setLocalTimers(last.timers)
      }
    }
    prevSyncedRef.current = synced
  }, [synced])

  // Persist solo progress to this device's cook board so you can leave and
  // resume — and so several dishes coexist. Skipped while synced (the session
  // doc is the source of truth there). Until this cook is active, a fresh step-0
  // view isn't saved — so merely opening cook mode doesn't add a dish or clobber
  // another. Once active, every step is saved, including a step back to the start.
  useEffect(() => {
    if (synced || !slug || !recipe) return
    if (!startedRef.current && localIndex === 0 && localTimers.length === 0) return
    startedRef.current = true
    upsertDish({
      slug,
      title: recipe.title,
      scale: scaleParam,
      stepIndex: localIndex,
      timers: localTimers,
      startedAt: startedAtRef.current,
      updatedAt: Date.now(),
    })
  }, [synced, slug, recipe, scaleParam, localIndex, localTimers])

  const togglePrepped = (key: string) =>
    setPrepped((prev) => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })

  if (loading) {
    return <div className="grid min-h-dvh place-items-center text-ink-faint">Loading…</div>
  }
  if (!recipe) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div className="space-y-3">
          <p className="font-serif text-xl">Recipe not found</p>
          <Link to="/" className="text-accent underline">
            Back to recipes
          </Link>
        </div>
      </div>
    )
  }

  const steps = recipe.steps
  const index = Math.max(0, Math.min(synced ? session!.stepIndex : localIndex, steps.length - 1))
  const step: Step = steps[index]
  const stepIngredients = ingredientsAtStep(
    step.text,
    step.ingredientIds.map((id) => byId.get(id)).filter((i): i is Ingredient => i !== undefined),
  )
  // Prefer a hand-authored concise version; otherwise split the full prose into
  // its sentences so a paragraph reads as one action per line.
  const cookLines = step.brief && step.brief.length > 0 ? step.brief : splitStepText(step.text)

  // Fill in each timer's live countdown for display.
  const displayTimers: DisplayTimer[] = timers.map((timer) => {
    const running = timer.endsAt !== null
    const remaining = running ? Math.max(0, Math.round((timer.endsAt! - now) / 1000)) : timer.remaining
    return { ...timer, remaining, done: running && remaining <= 0 }
  })

  // A timer's step is encoded in its source ("<stepId>:<label>"). Split timers
  // into those for the step you're viewing (full controls, in the tray) and
  // those for a step you've moved on from (the "Meanwhile" bands). An orphan
  // whose step can't be found just stays in the tray.
  const stepIndexForSource = (source: string) => steps.findIndex((s) => source.startsWith(`${s.id}:`))
  const currentTimers: DisplayTimer[] = []
  const awayTimers: AwayTimer[] = []
  for (const t of displayTimers) {
    const si = stepIndexForSource(t.source)
    if (si === -1 || si === index) currentTimers.push(t)
    else awayTimers.push({ ...t, stepIndex: si, blurb: stepBlurb(steps[si]) })
  }
  // Rung ones first (they need you), then soonest to ring.
  awayTimers.sort((a, b) => Number(b.done) - Number(a.done) || a.remaining - b.remaining)
  // The current step is actively cooking — offer to work ahead while it runs.
  const currentStepCooking = currentTimers.some((t) => t.endsAt !== null && !t.done)

  // Route a timer change to the session (synced) or local state (solo). A no-op
  // update (same reference) is skipped so we don't write for nothing.
  const commitTimers = (updater: (prev: SyncTimer[]) => SyncTimer[]) => {
    const next = updater(timers)
    if (next === timers) return
    if (synced && householdId) void setSessionTimers(householdId, next)
    else setLocalTimers(next)
  }

  const goToStep = (next: number) => {
    unlock()
    const clamped = Math.max(0, Math.min(steps.length - 1, next))
    if (synced && householdId) void setSessionStep(householdId, clamped)
    else setLocalIndex(clamped)
  }

  const startTimer = (label: string, seconds: number) => {
    unlock()
    const source = `${step.id}:${label}`
    commitTimers((prev) => {
      // If this step's timer is already running/paused, don't duplicate it.
      if (prev.some((t) => t.source === source && !isDone(t, Date.now()))) return prev
      return [
        ...prev,
        {
          id: `${source}:${Date.now()}`,
          label: `${label} · ${recipe.title}`,
          total: seconds,
          endsAt: Date.now() + seconds * 1000,
          remaining: seconds,
          source,
          step: index + 1,
        },
      ]
    })
  }

  const toggleTimer = (id: string) => {
    unlock()
    commitTimers((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t
        return t.endsAt !== null
          ? { ...t, endsAt: null, remaining: Math.max(0, Math.round((t.endsAt - Date.now()) / 1000)) }
          : { ...t, endsAt: Date.now() + t.remaining * 1000 }
      }),
    )
  }

  const resetTimer = (id: string) => {
    unlock()
    commitTimers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, remaining: t.total, endsAt: null } : t)),
    )
  }

  const dismissTimer = (id: string) => commitTimers((prev) => prev.filter((t) => t.id !== id))

  const startSync = () => {
    if (!householdId || !user) return
    unlock()
    // This dish moves into the shared session; drop it from the solo board (the
    // other dishes on the board keep cooking).
    removeDish(recipe.slug)
    void startCookSession(householdId, user.uid, {
      recipeSlug: recipe.slug,
      recipeTitle: recipe.title,
      scale,
      stepIndex: index,
      timers,
      startedByName: profile?.displayName ?? user.email ?? null,
    })
  }

  const stopSync = () => {
    if (householdId) void endCookSession(householdId)
  }

  const finish = () => {
    // Finishing ends the shared session for everyone; cooking's done. Solo, it
    // takes just this dish off the board (any others keep cooking).
    if (synced && householdId) void endCookSession(householdId)
    else removeDish(recipe.slug)
    goUp()
  }

  // Finish ✓ on the last step means you made it: record that (yours — a
  // partner cooking together marks theirs from the recipe page) and have the
  // recipe page ask how it was. Ending early (End cooking, End) doesn't.
  const finishMade = () => {
    if (user) {
      markMade(user.uid, recipe.slug).catch(() => {
        // The recipe page's ✓ shows whether it took; the sheet can retry.
      })
      askToRate(recipe.slug)
    }
    finish()
  }

  const isFirst = index === 0
  const isLast = index === steps.length - 1
  const activeTimerRunning = displayTimers.some((t) => t.endsAt !== null && !t.done)
  // Cook-together writes the members-only session doc, so only offer it to
  // members of a shared kitchen (a guest cooking a shared recipe cooks solo).
  const isMember = !!(user && household && household.memberUids.includes(user.uid))
  const canSync = isMember && !!householdId && (household?.memberUids.length ?? 0) > 1
  // Other dishes cooking on this device right now — a jump to the timeline.
  const otherCount = board.dishes.filter((d) => d.slug !== recipe.slug).length

  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      {/* Top: exit + progress + timer tray */}
      <div className="pad-safe-top sticky top-0 z-10 space-y-3 border-b border-line bg-paper px-4 pb-3">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button
            type="button"
            onClick={goUp}
            aria-label="Exit cook mode"
            className="grid size-10 shrink-0 place-items-center rounded-full text-ink-soft transition active:bg-line"
          >
            <svg viewBox="0 0 24 24" className="size-6" fill="none" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{recipe.title}</p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{ width: `${((index + 1) / steps.length) * 100}%` }}
              />
            </div>
          </div>
          {scale !== 1 && (
            <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold tabular-nums text-accent">
              ×{fmtScale(scale)}
            </span>
          )}
          <span className="shrink-0 text-sm tabular-nums text-ink-faint">
            {index + 1}/{steps.length}
          </span>
        </div>

        {/* Cook-together control */}
        {synced ? (
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 rounded-xl border border-accent bg-accent-soft px-3 py-1.5 text-sm text-accent">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <span aria-hidden="true">⇄</span> Cooking together
            </span>
            <div className="flex shrink-0 items-center gap-3">
              {/* Stop syncing but keep cooking on this phone. */}
              <button type="button" onClick={stopSync} className="underline underline-offset-2">
                Cook solo
              </button>
              {/* Terminate for everyone and leave. */}
              <button type="button" onClick={finish} className="font-semibold underline underline-offset-2">
                End
              </button>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl gap-2">
            {canSync && (
              <button
                type="button"
                onClick={startSync}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-card px-3 py-1.5 text-sm text-ink-soft transition active:bg-line"
              >
                <span aria-hidden="true">⇄</span> Cook together
              </button>
            )}
            {/* End the cook from any step, without walking to Finish. */}
            <button
              type="button"
              onClick={finish}
              className={`${canSync ? 'shrink-0' : 'w-full'} rounded-xl border border-line bg-card px-4 py-1.5 text-sm text-ink-soft transition active:bg-line`}
            >
              End cooking
            </button>
          </div>
        )}

        {otherCount > 0 && (
          <div className="mx-auto max-w-2xl">
            <Link
              to="/cooking"
              className="flex items-center justify-center gap-1.5 text-sm text-accent underline underline-offset-2"
            >
              <span aria-hidden="true">⧉</span> {otherCount} other {otherCount === 1 ? 'dish' : 'dishes'} cooking — timeline
            </Link>
          </div>
        )}

        {awayTimers.length > 0 && (
          <div className="mx-auto max-w-2xl space-y-2">
            {awayTimers.map((t) => (
              <MeanwhileBand key={t.id} timer={t} onJump={() => goToStep(t.stepIndex)} />
            ))}
          </div>
        )}

        {currentTimers.length > 0 && (
          <div className="mx-auto max-w-2xl">
            <TimerTray
              timers={currentTimers}
              onToggle={toggleTimer}
              onReset={resetTimer}
              onDismiss={dismissTimer}
            />
          </div>
        )}
      </div>

      {/* Middle: the current step */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-6">
        {step.group && (
          <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-faint">
            {step.group}
          </p>
        )}

        {cookLines.length <= 1 ? (
          <p className="text-2xl leading-relaxed">
            <StepLine line={cookLines[0] ?? step.text} scale={scale} />
          </p>
        ) : (
          <ul className="space-y-4">
            {cookLines.map((line, i) => (
              <li key={i} className="flex gap-3">
                <span
                  className="mt-3.5 size-2 shrink-0 rounded-full bg-accent"
                  aria-hidden="true"
                />
                <span className="text-2xl leading-snug">
                  <StepLine line={line} scale={scale} />
                </span>
              </li>
            ))}
          </ul>
        )}

        <CookStepPhotos ids={step.images} />

        {stepIngredients.length > 0 && (
          <div className="mt-6">
            <p className="mb-2 text-sm font-medium text-ink-faint">
              What you need — tap as you go
            </p>
            <ul>
              {stepIngredients.map((ingredient) => {
                const f = formatIngredient(ingredient, scale)
                const key = `${step.id}:${ingredient.id}`
                const done = prepped.has(key)
                return (
                  <li key={ingredient.id}>
                    <label className="flex min-h-12 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => togglePrepped(key)}
                        className="size-6 shrink-0 accent-[var(--check)]"
                      />
                      <span className={`text-lg ${done ? 'text-ink-faint line-through' : ''}`}>
                        <span className="font-medium tabular-nums">
                          {[f.quantity, f.unit].filter(Boolean).join(' ')}
                        </span>{' '}
                        {f.item}
                        {f.prep && (
                          <span className={done ? '' : 'text-ink-soft'}>, {f.prep}</span>
                        )}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {step.temperature && (
          <p className="mt-6 inline-block rounded-full border border-line px-4 py-2 text-lg">
            🌡 {step.temperature.value}°{step.temperature.unit}
            {step.temperature.mode !== 'other' && ` ${step.temperature.mode}`}
          </p>
        )}

        {step.timers.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {step.timers.map((timer) => {
              const running = displayTimers.some(
                (t) => t.source === `${step.id}:${timer.label}` && !t.done,
              )
              return (
                <button
                  key={timer.label}
                  type="button"
                  onClick={() => startTimer(timer.label, timer.seconds)}
                  disabled={running}
                  className="min-h-14 rounded-2xl bg-accent px-5 text-lg font-semibold text-white transition active:scale-[0.98] disabled:opacity-50 dark:text-stone-900"
                >
                  {running ? `${timer.label} running…` : `⏱ Start ${timer.label} (${clock(timer.seconds)})`}
                </button>
              )
            })}
          </div>
        )}

        {/* With a timer running: offer alerts that reach you with the app closed. */}
        {activeTimerRunning && (
          <div className="mt-6">
            <NotifyNudge where="timers" />
          </div>
        )}
      </main>

      {/* Bottom: work-ahead nudge (when this step is cooking) + big navigation */}
      <div className="pad-safe-bottom sticky bottom-0 space-y-3 border-t border-line bg-paper px-4 pt-3">
        {/* Once the current step is cooking, invite moving on — its timer keeps
            running in the Meanwhile band and calls you back when it rings, so
            nothing's forgotten. Kept here so it's always visible, not buried
            below a long step. */}
        {currentStepCooking && stepIsHandsOff(step) && !isLast && (
          <button
            type="button"
            onClick={() => goToStep(index + 1)}
            className="mx-auto flex w-full max-w-2xl items-center gap-3 rounded-2xl border border-accent/30 bg-accent-soft px-4 py-2.5 text-left transition active:scale-[0.99]"
          >
            <span className="text-lg" aria-hidden="true">🍲</span>
            <span className="flex-1 text-sm leading-snug text-accent">
              <span className="font-semibold">This is cooking.</span> Work ahead — it keeps counting up top and calls you back when it’s done.
            </span>
            <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-accent" fill="none" aria-hidden="true">
              <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        <div className="mx-auto flex max-w-2xl gap-3">
          <button
            type="button"
            onClick={() => goToStep(index - 1)}
            disabled={isFirst}
            className="grid h-20 flex-1 place-items-center rounded-2xl border border-line text-lg font-semibold text-ink-soft transition active:scale-[0.98] disabled:opacity-30"
          >
            <span className="flex items-center gap-2">
              <svg viewBox="0 0 24 24" className="size-7" fill="none" aria-hidden="true">
                <path d="M15 19l-7-7 7-7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Back
            </span>
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={finishMade}
              className="grid h-20 flex-[1.4] place-items-center rounded-2xl bg-check text-xl font-bold text-white transition active:scale-[0.98]"
            >
              {activeTimerRunning ? 'Finish (timers still running)' : 'Finish ✓'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goToStep(index + 1)}
              className="grid h-20 flex-[1.4] place-items-center rounded-2xl bg-accent text-xl font-bold text-white transition active:scale-[0.98] dark:text-stone-900"
            >
              <span className="flex items-center gap-2">
                Next
                <svg viewBox="0 0 24 24" className="size-7" fill="none" aria-hidden="true">
                  <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
