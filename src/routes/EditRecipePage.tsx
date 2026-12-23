import { useLocation, useParams } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import RecipeEditor from '../components/RecipeEditor'
import { useAuth } from '../auth/AuthProvider'
import { useRecipe } from '../data/recipes'
import { showAppNote } from '../data/importQueue'
import { Link, useAppNav } from '../components/nav'

/**
 * Edit an existing recipe in place. Loads the recipe, hands it to the same
 * editor used for authoring, and saves back to the same slug — so the URL is
 * stable and the recipe becomes app-owned on save. Members only.
 */
export default function EditRecipePage() {
  const { slug } = useParams<{ slug: string }>()
  const { user, household } = useAuth()
  const { recipe, loading, error } = useRecipe(slug)
  // Save, Cancel, the back arrow and the swipe all return to the recipe.
  const { goTo, goUp } = useAppNav()
  const fromReview = useLocation().pathname.startsWith('/review/')

  if (!user || !household) return null
  const isMember = household.memberUids.includes(user.uid)
  // An import awaiting review: saving adds it to the kitchen, seen by whoever
  // the import chose (it's members-only until then).
  const review = recipe?.review ?? null
  const onSaved = (slug: string, title: string) => {
    if (!review) return goUp()
    showAppNote({ text: 'Added to your kitchen', title, action: { label: 'Open', path: `/r/${slug}` } })
    // From the review list, back to it for the next one.
    if (fromReview) goTo('/add')
    else goUp()
  }


  return (
    <div className="min-h-dvh">
      {/* Back returns to the recipe being edited (same as Cancel), not the list. */}
      <AppHeader title="Edit recipe" back />

      <main className="pad-safe-bottom mx-auto max-w-3xl px-4 py-4">
        {!isMember ? (
          <p className="mt-10 text-center text-ink-soft">
            Only members can edit recipes in this kitchen.
          </p>
        ) : loading ? (
          <p className="mt-10 text-center text-ink-faint">Loading…</p>
        ) : error || !recipe ? (
          <div className="mt-16 space-y-3 text-center">
            <p className="font-serif text-xl font-semibold">{error ? 'Could not open that recipe' : 'Recipe not found'}</p>
            <Link to="/" className="inline-block text-accent underline">
              Back to all recipes
            </Link>
          </div>
        ) : (
          <RecipeEditor
            initial={review ? { ...recipe, visibility: review.visibility } : recipe}
            editingSlug={recipe.slug}
            approve={!!review}
            onSaved={onSaved}
            onCancel={goUp}
          />
        )}
      </main>
    </div>
  )
}
