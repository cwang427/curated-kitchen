import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { Link, useAppNav } from '../components/nav'
import AppHeader, { HEADER_BUTTON } from '../components/AppHeader'
import { MoreIcon } from '../components/Icons'
import { MenuSheet, type MenuAction } from '../components/Sheet'
import AddToListSheet from '../components/AddToListSheet'
import CopyRecipeSheet from '../components/CopyRecipeSheet'
import IngredientList from '../components/IngredientList'
import ScaleControl from '../components/ScaleControl'
import { StillWorking } from '../components/StillWorking'
import StepList from '../components/StepList'
import { useAuth } from '../auth/AuthProvider'
import HeartIcon from '../components/HeartIcon'
import MadeIt from '../components/MadeIt'
import { approveRecipe, deleteRecipe, setRecipeFavorite, useRecipe } from '../data/recipes'
import { showAppNote } from '../data/importQueue'
import { photoSrc, usePhotoUrls } from '../data/photos'
import PhotoViewer from '../components/PhotoViewer'
import { getDish, removeDish } from '../data/cookBoard'
import { describeFirestoreError } from '../lib/errors'
import { SCALE_PRESETS, formatMinutes, formatYield } from '../lib/quantity'

function useToggleSet() {
  const [ids, setIds] = useState<Set<string>>(new Set())
  const toggle = useCallback((id: string) => {
    setIds((current) => {
      const next = new Set(current)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }, [])
  return [ids, toggle] as const
}

export default function RecipePage() {
  const { slug } = useParams<{ slug: string }>()
  const { goTo, goUp } = useAppNav()
  // Opened from "Recipes awaiting review" (its parent is Add a recipe).
  const fromReview = useLocation().pathname.startsWith('/review/')
  const { user, household } = useAuth()
  const { recipe, loading, error } = useRecipe(slug)
  const coverUrls = usePhotoUrls(recipe?.cover ? [recipe.cover.photo] : [])
  const [viewingCover, setViewingCover] = useState(false)
  // This recipe's dish on the cook board, if a solo cook is in progress here.
  const dish = useMemo(() => (slug ? getDish(slug) : null), [slug])
  const [scale, setScale] = useState(1)
  const [doneSteps, toggleStep] = useToggleSet()
  const [showAddToList, setShowAddToList] = useState(false)
  const [showCopy, setShowCopy] = useState(false)
  const [showMore, setShowMore] = useState(false)
  const [approving, setApproving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // A deleted recipe is gone from this phone at once, before the server
  // answers: say so, rather than "Recipe not found".
  if (deleting) {
    return (
      <div className="min-h-dvh">
        <AppHeader title={null} back />
        <div className="mt-16 px-4 text-center">
          <p className="text-ink-soft">Deleting…</p>
          <StillWorking busy />
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="min-h-dvh">
        <AppHeader title={null} back />
        <p className="mt-16 text-center text-ink-faint">Loading…</p>
      </div>
    )
  }

  if (error || !recipe) {
    return (
      <div className="min-h-dvh">
        <AppHeader title={null} back />
        <div className="mx-auto max-w-3xl space-y-3 px-4 py-16 text-center">
          <p className="font-serif text-xl font-semibold">
            {error ? 'Could not open that recipe' : 'Recipe not found'}
          </p>
          {error && <p className="text-sm text-ink-soft">{error}</p>}
          <Link to="/" className="inline-block py-2.5 font-semibold text-accent underline underline-offset-2">
            Back to all recipes
          </Link>
        </div>
      </div>
    )
  }

  const times = [
    ['Active', recipe.times.activeMin],
    ['Prep', recipe.times.prepMin],
    ['Cook', recipe.times.cookMin],
    ['Total', recipe.times.totalMin],
  ].filter((time): time is [string, number] => time[1] !== null)

  const attribution = [recipe.source.author, recipe.source.name, recipe.source.book]
    .filter(Boolean)
    .join(' · ')

  const isMember = !!(user && household && household.memberUids.includes(user.uid))

  // An import awaiting review: shown just as it will look in the kitchen,
  // with what to do about it pinned at the bottom from the start.
  const inReview = !!recipe.review && isMember

  const onApprove = async () => {
    setApproving(true)
    try {
      await approveRecipe(recipe)
      showAppNote({ text: 'Added to your kitchen', title: recipe.title, action: { label: 'Open', path: `/r/${recipe.slug}` } })
      // Back to the list for the next one (opened from the kitchen, it just
      // becomes an ordinary recipe where it is).
      if (fromReview) goUp()
    } catch (cause) {
      alert(describeFirestoreError(cause, 'approve the recipe'))
    } finally {
      setApproving(false)
    }
  }

  const onDelete = async () => {
    // The repo→Firestore sync is retired, so a delete is permanent for every
    // recipe (nothing re-creates it on push anymore).
    const question = inReview
      ? `Delete “${recipe.title}”? It won’t be added to your kitchen.`
      : `Delete “${recipe.title}”? This can’t be undone.`
    if (!confirm(question)) return
    setDeleting(true)
    try {
      await deleteRecipe(recipe.slug)
      // Up to the kitchen, not a new page: a swipe mustn't land on the deleted recipe.
      goUp()
    } catch (cause) {
      setDeleting(false)
      alert(describeFirestoreError(cause, 'delete the recipe'))
    }
  }

  // Everything that isn't cooking or shopping. Editing and deleting are the
  // members'; copying makes an independent copy in a kitchen you're a member
  // of, so guests can save a recipe into their own.
  const actions: MenuAction[] = [
    ...(dish
      ? [{
          label: 'Start cooking over',
          detail: 'Back to step 1, with its timers cleared',
          onSelect: () => {
            removeDish(recipe.slug)
            goTo(`/r/${recipe.slug}/cook?x=${scale}`)
          },
        }]
      : []),
    ...(isMember ? [{ label: 'Edit recipe', onSelect: () => goTo(`/r/${recipe.slug}/edit`) }] : []),
    { label: 'Copy to another kitchen', onSelect: () => setShowCopy(true) },
    ...(isMember ? [{ label: 'Delete recipe', onSelect: () => void onDelete(), danger: true }] : []),
  ]
  const canCook = recipe.steps.length > 0

  return (
    <div className="min-h-dvh">
      <AppHeader
        title={null}
        back
        before={
          // Favorite is kitchen-wide: members toggle it, guests just see it
          // when it's set. Not for an import awaiting review.
          inReview ? null : isMember ? (
            <button
              type="button"
              aria-pressed={recipe.favorite}
              aria-label={recipe.favorite ? 'Remove from favorites' : 'Add to favorites'}
              onClick={() => void setRecipeFavorite(recipe.slug, !recipe.favorite)}
              className={`${HEADER_BUTTON} active:scale-90 ${recipe.favorite ? 'text-accent' : ''}`}
            >
              <HeartIcon filled={recipe.favorite} />
            </button>
          ) : recipe.favorite ? (
            <span role="img" aria-label="Favorite" className="grid size-11 shrink-0 place-items-center text-accent">
              <HeartIcon filled />
            </span>
          ) : null
        }
        after={
          inReview ? null : (
            <button type="button" onClick={() => setShowMore(true)} aria-label="More" aria-haspopup="dialog" className={HEADER_BUTTON}>
              <MoreIcon />
            </button>
          )
        }
      />
      {showMore && <MenuSheet title="More" actions={actions} onClose={() => setShowMore(false)} />}

      <main className="mx-auto max-w-3xl px-4 pt-1">
        {inReview && (
          <div role="note" className="mb-5 rounded-xl bg-accent-soft p-4">
            <p className="font-semibold">Awaiting review</p>
            <p className="mt-0.5 text-ink-soft">
              This is how it will look in your kitchen. Approve adds it there; Edit lets you fix anything first.
            </p>
            {recipe.review?.note && <p className="mt-1 text-ink-soft">{recipe.review.note}</p>}
          </div>
        )}
        {recipe.cover && (
          // The small inline thumbnail shows instantly; the full photo replaces
          // it once its doc has loaded. Tap for the full-screen viewer.
          <button type="button" onClick={() => setViewingCover(true)} aria-label="View photo" className="mb-5 block w-full">
            <img
              src={photoSrc(recipe.cover.photo, coverUrls) ?? recipe.cover.thumb}
              alt=""
              className="aspect-[3/2] max-h-96 w-full rounded-xl object-cover"
            />
          </button>
        )}
        {viewingCover && recipe.cover && (
          <PhotoViewer
            photos={[photoSrc(recipe.cover.photo, coverUrls) ?? recipe.cover.thumb]}
            start={0}
            onClose={() => setViewingCover(false)}
          />
        )}
        <header>
          <h1 className="text-balance font-serif text-[1.75rem] font-semibold leading-9">{recipe.title}</h1>
          {recipe.subtitle && <p className="mt-1 text-ink-soft">{recipe.subtitle}</p>}

          {attribution && (
            <p className="mt-1 text-ink-soft">
              {recipe.source.url ? (
                <a
                  href={recipe.source.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="-my-1.5 inline-block py-2.5 text-accent underline underline-offset-2"
                >
                  {attribution}
                </a>
              ) : (
                attribution
              )}
              {recipe.source.note && <span className="block text-sm">{recipe.source.note}</span>}
            </p>
          )}

          {times.length > 0 && (
            <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-2 border-y border-line py-3">
              {times.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-ink-soft">{label}</dt>
                  <dd className="font-semibold">{formatMinutes(value)}</dd>
                </div>
              ))}
            </dl>
          )}

          {/* Your score, and everyone else's here. Like the favorite, it waits
              until an import is approved. */}
          {!inReview && <div className={times.length > 0 ? 'border-b border-line py-3' : 'mt-4 border-y border-line py-3'}><MadeIt recipe={recipe} /></div>}
        </header>

        {recipe.description && (
          <p className="mt-5 text-pretty leading-relaxed text-ink-soft">{recipe.description}</p>
        )}

        {showAddToList && (
          <AddToListSheet recipe={recipe} scale={scale} onClose={() => setShowAddToList(false)} />
        )}

        <section className="mt-7" aria-labelledby="ingredients-heading">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="ingredients-heading" className={HEADING}>Ingredients</h2>
            <p className="text-ink-soft" aria-live="polite">{formatYield(recipe.yield, scale)}</p>
          </div>
          <div className="mb-5">
            <ScaleControl scale={scale} onChange={setScale} />
          </div>
          <IngredientList
            ingredients={recipe.ingredients}
            groups={recipe.groups}
            scale={scale}
          />
        </section>

        {recipe.equipment.length > 0 && (
          <section className="mt-7" aria-labelledby="equipment-heading">
            <h2 id="equipment-heading" className={`mb-3 ${HEADING}`}>
              Equipment
            </h2>
            <ul className="list-disc space-y-2 pl-6 marker:text-ink-faint">
              {recipe.equipment.map((item) => (
                <li key={item} className="pl-1">
                  {item}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-7" aria-labelledby="steps-heading">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="steps-heading" className={HEADING}>Method</h2>
            {/* The control is well above by now, so say it when it matters. */}
            {scale !== 1 && (
              <p className="text-ink-soft">Amounts are {SCALE_PRESETS.find(([value]) => value === scale)?.[1] ?? `${scale}×`}</p>
            )}
          </div>
          <StepList
            steps={recipe.steps}
            ingredients={recipe.ingredients}
            groups={recipe.groups}
            scale={scale}
            done={doneSteps}
            onToggle={toggleStep}
          />
        </section>

        {recipe.notes.length > 0 && (
          <section className="mt-7" aria-labelledby="notes-heading">
            <h2 id="notes-heading" className={`mb-3 ${HEADING}`}>
              Notes
            </h2>
            <ul className="list-disc space-y-2 pl-6 marker:text-ink-faint">
              {recipe.notes.map((note) => (
                <li key={note} className="pl-1 leading-relaxed">
                  {note}
                </li>
              ))}
            </ul>
          </section>
        )}

        {showCopy && <CopyRecipeSheet recipe={recipe} onClose={() => setShowCopy(false)} />}
        {/* Room to scroll the end of the recipe clear of the bottom bar. */}
        <div aria-hidden className="h-32" />
      </main>

      {/* What people open a recipe to do, always in reach. Groceries works for
          guests too: it goes to one of THEIR own kitchens (the sheet picks),
          never this shared list. */}
      {!inReview && (
        <BottomBar>
          <button type="button" onClick={() => setShowAddToList(true)} className={`${BAR_BUTTON} border border-edge bg-card`}>
            Add to groceries
          </button>
          {canCook && (
            <Link to={`/r/${recipe.slug}/cook?x=${dish ? dish.scale : scale}`} className={`${BAR_BUTTON} bg-accent text-white dark:text-stone-900`}>
              {dish ? 'Resume cooking' : 'Start cooking'}
            </Link>
          )}
        </BottomBar>
      )}

      {inReview && (
        <BottomBar status={<StillWorking busy={approving} className="mb-2" />}>
          <button
            type="button"
            onClick={onDelete}
            disabled={approving}
            className={`${BAR_BUTTON} border border-edge bg-card text-red-600 dark:text-red-400`}
          >
            Delete
          </button>
          <button
            type="button"
            onClick={() => goTo(fromReview ? `/review/${recipe.slug}/edit` : `/r/${recipe.slug}/edit`)}
            disabled={approving}
            className={`${BAR_BUTTON} border border-edge bg-card`}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => void onApprove()}
            disabled={approving}
            className={`${BAR_BUTTON} flex-[1.4] bg-accent text-white dark:text-stone-900`}
          >
            {approving ? 'Approving…' : 'Approve'}
          </button>
        </BottomBar>
      )}
    </div>
  )
}

const HEADING = 'font-serif text-[1.375rem] font-semibold leading-7'
const BAR_BUTTON = 'grid h-14 flex-1 place-items-center rounded-xl text-center font-semibold transition active:scale-[0.99] disabled:opacity-60'

/** The buttons pinned under a recipe, within thumb's reach. */
function BottomBar({ children, status }: { children: ReactNode; status?: ReactNode }) {
  return (
    <div className="pad-safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper pt-3">
      <div className="mx-auto mb-1 max-w-3xl px-4">
        {status}
        <div className="flex gap-3">{children}</div>
      </div>
    </div>
  )
}
