import { useCallback, useMemo, useState } from 'react'
import { Link } from '../components/nav'
import AppHeader from '../components/AppHeader'
import FilterSheet from '../components/FilterSheet'
import { BowlIcon, CloseIcon, FilterIcon, NextIcon } from '../components/Icons'
import PullToRefresh from '../components/PullToRefresh'
import SearchInput from '../components/SearchInput'
import { useAuth } from '../auth/AuthProvider'
import { collectTags, setRecipeFavorite, useCoverUpgrade, useRecipeSearch, useRecipes } from '../data/recipes'
import { endCookSession, useCookSession } from '../data/cooksession'
import { removeDish, useCookBoard } from '../data/cookBoard'
import { effectiveTotalMinutes, formatMinutes } from '../lib/quantity'
import HeartIcon from '../components/HeartIcon'
import CheckIcon from '../components/CheckIcon'
import StarIcon from '../components/StarIcon'
import { useKitchenCooked, useMyCooked } from '../data/cooked'
import { RATING_MAX, TOP_RATED_MIN, formatScore, isTopRated, kitchenScore, recipeScore, type CookedEntry } from '../lib/ratings'
import { useScorePreference } from '../data/ratingPrefs'
import type { Recipe } from '../lib/types'
import { NO_FILTERS, filterLabels, type KitchenFilters } from '../lib/kitchenFilters'
import { kitchenSections } from '../lib/sections'

/** The "cooking now" banner at the top of the list — shared session or solo. */
function CookBanner({
  to,
  label,
  detail,
  onDismiss,
}: {
  to: string
  label: string
  detail: string
  /** When set, a × ends this cook instead of opening it (shown in place of the chevron). */
  onDismiss?: () => void
}) {
  return (
    <Link
      to={to}
      className="mb-3 flex items-center gap-3 rounded-xl bg-accent-soft py-2 pl-4 pr-2 transition active:scale-[0.99]"
    >
      <BowlIcon className="size-7 text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        <span className="block truncate text-sm text-ink-soft">{detail}</span>
      </span>
      {onDismiss ? (
        <button
          type="button"
          aria-label="End this cook"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onDismiss()
          }}
          className="grid size-11 shrink-0 place-items-center rounded-full transition active:bg-line"
        >
          <CloseIcon />
        </button>
      ) : (
        <NextIcon className="mr-2 size-6" />
      )}
    </Link>
  )
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * One recipe in the kitchen's two-column grid: its photo, its name and how
 * long it takes — what you pick tonight's dinner by. Everything else (source,
 * servings, tags) is on the recipe page, and Filter narrows the list by tag.
 */
function RecipeTile({
  recipe,
  cooked,
  score,
  canFavorite,
  onToggleFavorite,
}: {
  recipe: Recipe
  /** Your own ✓ and score for it, if you've made it. */
  cooked: CookedEntry | null
  /** The score it goes by (recipeScore): yours, the kitchen's, or none. */
  score: { score: number; yours: boolean } | null
  /** Members can toggle; guests only see a filled heart when it's a favorite. */
  canFavorite: boolean
  onToggleFavorite: () => void
}) {
  // Total time, start to finish — what "how long will this take?" means at a
  // glance, and the same figure the time filter uses.
  const time = formatMinutes(effectiveTotalMinutes(recipe.times))
  // One score, "★ 8/10" — just as much what you pick tonight's dinner by,
  // and the same one Top rated goes by (recipeScore): yours or the kitchen's
  // average, per Settings › Ratings when it has both. The star's colour says
  // whose: amber for yours, grey for the kitchen's. Your own score already
  // says you've made it, so the ✓ only shows without one. The key at the
  // end of the list says what each mark means.
  const heart = 'absolute right-0 top-0 grid size-12 place-items-center text-accent'
  const disc = 'grid size-9 place-items-center rounded-full bg-card'

  return (
    // The tile takes the row's own three lines (photo, name, time), so times line
    // up across a row and a row of short names leaves no gap.
    <div className="relative row-span-3 grid grid-rows-subgrid gap-y-0">
      <Link to={`/r/${recipe.slug}`} className="row-span-3 grid grid-rows-subgrid gap-y-0 transition active:opacity-70">
        {/* The card image stored inline on the recipe, so the list never
            fetches a photo doc per tile and nothing pops in while scrolling. */}
        {recipe.cover ? (
          <img src={recipe.cover.thumb} alt="" decoding="async" className="aspect-[3/2] w-full rounded-xl bg-accent-soft object-cover" />
        ) : (
          <span className="grid aspect-[3/2] w-full place-items-center rounded-xl bg-accent-soft text-accent">
            <BowlIcon className="size-14" />
          </span>
        )}
        <h3 className="mt-2 line-clamp-2 self-start text-pretty font-serif text-lg font-semibold leading-6">{recipe.title}</h3>
        <p className="mb-5 mt-1 flex min-h-5.5 items-center justify-between gap-2 text-sm text-ink-soft">
          <span>{time}</span>
          <span className="flex shrink-0 items-center gap-1 tabular-nums">
            {cooked && !score?.yours && (
              <>
                <CheckIcon className="size-4 text-check" />
                {score ? <span className="sr-only">You’ve made this.</span> : 'Made'}
              </>
            )}
            {score && (
              <>
                <StarIcon className={`size-4 ${score.yours ? 'text-accent' : 'text-ink-faint'}`} />
                <span className="sr-only">{score.yours ? 'Your score:' : 'Kitchen average:'}</span>
                {formatScore(score.score)}/{RATING_MAX}
              </>
            )}
          </span>
        </p>
      </Link>
      {/* The heart sits on the photo's corner, on its own disc so it reads
          against any picture. Beside the link, not inside it. */}
      {canFavorite ? (
        <button
          type="button"
          aria-pressed={recipe.favorite}
          aria-label={recipe.favorite ? `Remove ${recipe.title} from favorites` : `Add ${recipe.title} to favorites`}
          onClick={onToggleFavorite}
          className={`${heart} transition active:scale-90`}
        >
          <span className={disc}>
            <HeartIcon filled={recipe.favorite} className="size-5" />
          </span>
        </button>
      ) : recipe.favorite ? (
        <span role="img" aria-label="Favorite" className={heart}>
          <span className={disc}>
            <HeartIcon filled className="size-5" />
          </span>
        </span>
      ) : null}
    </div>
  )
}

export default function RecipeListPage() {
  const { household, user } = useAuth()
  const [nonce, setNonce] = useState(0)
  // A guest (friend, not member) may only read recipes shared 'friends', and
  // the grocery list and cook session are members-only — so scope their reads.
  const isMember = !!(user && household && household.memberUids.includes(user.uid))
  const { recipes, loading, error } = useRecipes(household?.id ?? null, nonce, !isMember)
  useCoverUpgrade(recipes, isMember)
  const { session } = useCookSession(isMember ? household?.id ?? null : null)
  // Solo cooks in progress on this device (the cook board).
  const board = useCookBoard()
  // Your own ✓s and scores, and everyone else's here (the kitchen's average).
  const cooked = useMyCooked()
  const kitchenCooked = useKitchenCooked()
  const [term, setTerm] = useState('')
  const [filters, setFilters] = useState<KitchenFilters>(NO_FILTERS)
  const { topRated, maxTime, tags: activeTags } = filters
  const [filtering, setFiltering] = useState(false)
  // Which filters are on, in words: said under the search box, so a short list
  // is never a mystery with the sheet closed.
  const on = filterLabels(filters)
  const prefer = useScorePreference()
  // Each recipe's score, once — the cards and the filter must agree.
  const scores = useMemo(() => {
    const out = new Map<string, ReturnType<typeof recipeScore>>()
    for (const r of recipes) {
      const mine = cooked[r.slug] ?? null
      out.set(r.slug, recipeScore(mine, kitchenScore(r.slug, mine, kitchenCooked), prefer))
    }
    return out
  }, [recipes, cooked, kitchenCooked, prefer])

  const tags = collectTags(recipes)
  const searched = useRecipeSearch(recipes, term, activeTags)
  // A time filter excludes recipes whose total time is unknown — we can't
  // claim they're under the limit.
  // Top rated leaves out anything without a score.
  const results = useMemo(
    () =>
      searched.filter((r) => {
        if (topRated && !isTopRated(scores.get(r.slug) ?? null)) return false
        if (maxTime === null) return true
        const total = effectiveTotalMinutes(r.times)
        return total !== null && total <= maxTime
      }),
    [searched, maxTime, topRated, scores],
  )

  // Favorites, then by course (appetizers, mains, sides…), then the rest.
  const sections = useMemo(() => kitchenSections(results, activeTags), [results, activeTags])

  // Re-subscribe, and hold the spinner briefly so the pull registers as a
  // deliberate action rather than a flash.
  const refresh = useCallback(async () => {
    setNonce((n) => n + 1)
    await sleep(700)
  }, [])

  // The key to the marks, naming only those now on the tiles.
  const shown = results.map((r) => ({ made: !!cooked[r.slug], score: scores.get(r.slug) ?? null }))
  const marks = [
    { on: shown.some((r) => r.score?.yours), icon: <StarIcon className="size-4 text-accent" />, meaning: 'Your score' },
    { on: shown.some((r) => r.score && !r.score.yours), icon: <StarIcon className="size-4 text-ink-faint" />, meaning: 'Kitchen average' },
    { on: shown.some((r) => r.made && r.score && !r.score.yours), icon: <CheckIcon className="size-4 text-check" />, meaning: 'You made it, no score yet' },
  ].filter((mark) => mark.on)

  return (
    // overflow-clip, not -hidden: it still hides the pull-to-refresh spinner's
    // resting spot above the page, but -hidden makes this div a scroll box, and
    // the sticky header then stuck to it instead of the screen (it scrolled away).
    <div className="relative min-h-dvh overflow-clip">
      <AppHeader add cart />

      <PullToRefresh onRefresh={refresh}>
      <main className="pad-safe-bottom mx-auto max-w-3xl px-4 pb-4 pt-1">
        {/* A live shared session takes priority; otherwise the solo cook board —
            several dishes open the timeline, one resumes that dish directly. */}
        {session ? (
          <CookBanner
            to={`/r/${session.recipeSlug}/cook?x=${session.scale}`}
            label={`Cooking now — tap to ${session.startedBy === user?.uid ? 'resume' : 'join'}`}
            detail={
              session.startedBy !== user?.uid && session.startedByName
                ? `${session.startedByName} · ${session.recipeTitle}`
                : session.recipeTitle
            }
            // Only the person who started a shared cook can end it from here.
            onDismiss={
              session.startedBy === user?.uid && household
                ? () => void endCookSession(household.id)
                : undefined
            }
          />
        ) : board.dishes.length > 1 ? (
          <CookBanner
            to="/cooking"
            label={`Cooking now — ${board.dishes.length} dishes`}
            detail={board.dishes.map((d) => d.title).join(', ')}
          />
        ) : board.dishes.length === 1 ? (
          <CookBanner
            to={`/r/${board.dishes[0].slug}/cook?x=${board.dishes[0].scale}`}
            label="Cooking now — tap to resume"
            detail={board.dishes[0].title}
            onDismiss={() => removeDish(board.dishes[0].slug)}
          />
        ) : null}
        <div className="flex gap-2">
          <SearchInput value={term} onChange={setTerm} placeholder="Search recipes" label="Search recipes, ingredients, and sources" />
          <button
            type="button"
            onClick={() => setFiltering(true)}
            aria-haspopup="dialog"
            className={`flex h-12 shrink-0 items-center gap-2 rounded-xl border px-3.5 font-semibold transition active:scale-[0.98] ${
              on.length ? 'border-accent bg-accent text-white dark:text-stone-900' : 'border-edge bg-card'
            }`}
          >
            <FilterIcon className="size-5.5" />
            Filter
          </button>
        </div>

        {on.length > 0 && (
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="text-sm text-ink-soft">Showing: {on.join(', ')}</p>
            <button type="button" onClick={() => setFilters(NO_FILTERS)} className="min-h-11 shrink-0 font-semibold text-accent underline underline-offset-2">
              Clear
            </button>
          </div>
        )}

        {filtering && (
          <FilterSheet filters={filters} onChange={setFilters} tags={tags} count={results.length} onClose={() => setFiltering(false)} />
        )}

        {error && (
          <p role="alert" className="mt-6 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        {loading && <p className="mt-8 text-center text-ink-faint">Loading recipes…</p>}

        {!loading && recipes.length === 0 && !error && (
          <div className="mt-16 space-y-2 text-center">
            <p className="font-serif text-xl font-semibold">
              {isMember ? 'No recipes yet' : 'Nothing shared with guests yet'}
            </p>
            <p className="mx-auto max-w-sm text-balance text-sm text-ink-soft">
              {isMember
                ? 'Tap + at the top to add your first recipe.'
                : 'Ask a member of this kitchen to share a recipe with guests.'}
            </p>
          </div>
        )}

        {!loading && recipes.length > 0 && results.length === 0 && (
          topRated ? (
            <div className="mt-16 space-y-2 text-center">
              <p className="font-serif text-xl font-semibold">Nothing rated {TOP_RATED_MIN}/{RATING_MAX} or higher{on.length > 1 || term ? ' here' : ' yet'}</p>
              <p className="mx-auto max-w-sm text-balance text-sm text-ink-soft">
                After you make a recipe, tap Rate it on its page. Scores of {TOP_RATED_MIN} and up show here.
              </p>
            </div>
          ) : (
            <p className="mt-16 text-center text-ink-soft">Nothing matches that.</p>
          )
        )}

        {/* Headings give a long kitchen landmarks: favorites, then each
            course. A kitchen with neither is just the one grid. */}
        {sections.map(({ key, label, recipes: list }) => (
            <section key={key} aria-labelledby={label ? `${key}-heading` : undefined} className="mt-5">
              {label && (
                <h2 id={`${key}-heading`} className="mb-3 font-serif text-[1.375rem] font-semibold leading-7">
                  {label}
                </h2>
              )}
              <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
                {list.map((recipe) => (
                  <RecipeTile
                    key={recipe.id}
                    recipe={recipe}
                    cooked={cooked[recipe.slug] ?? null}
                    score={scores.get(recipe.slug) ?? null}
                    canFavorite={isMember}
                    onToggleFavorite={() => void setRecipeFavorite(recipe.slug, !recipe.favorite)}
                  />
                ))}
              </div>
            </section>
        ))}
        {marks.length > 0 && (
          <ul aria-label="What the marks mean" className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-1 border-t border-line pt-4 text-sm text-ink-soft">
            {marks.map(({ icon, meaning }) => (
              <li key={meaning} className="flex items-center gap-1.5">{icon} {meaning}</li>
            ))}
          </ul>
        )}
      </main>
      </PullToRefresh>
    </div>
  )
}
