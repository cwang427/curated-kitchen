import { useScorePreference } from '../data/ratingPrefs'
import { TIME_CHOICES, type KitchenFilters } from '../lib/kitchenFilters'
import { TAG_GROUPS, tagLabel } from '../lib/tags'
import { RATING_MAX, TOP_RATED_MIN } from '../lib/ratings'
import Sheet from './Sheet'

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`min-h-11 rounded-xl border px-3.5 transition ${
        on ? 'border-accent bg-accent font-semibold text-white dark:text-stone-900' : 'border-edge bg-card'
      }`}
    >
      {children}
    </button>
  )
}

/**
 * Everything that narrows the kitchen's list, behind one Filter button: score,
 * total time, and the tags its recipes actually use. Each tap applies at once —
 * the button at the bottom says how many recipes are left and closes the sheet.
 */
export default function FilterSheet({
  filters,
  onChange,
  tags,
  count,
  onClose,
}: {
  filters: KitchenFilters
  onChange: (filters: KitchenFilters) => void
  /** Tags in use in this kitchen; the others would only find nothing. */
  tags: string[]
  count: number
  onClose: () => void
}) {
  const prefer = useScorePreference()
  const toggleTag = (tag: string) =>
    onChange({
      ...filters,
      tags: filters.tags.includes(tag) ? filters.tags.filter((t) => t !== tag) : [...filters.tags, tag],
    })
  const groups = TAG_GROUPS.map((g) => ({ ...g, tags: g.tags.filter((t) => tags.includes(t)) })).filter((g) => g.tags.length)

  return (
    <Sheet
      title="Filter"
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="mb-1 h-14 w-full rounded-xl bg-accent text-lg font-semibold text-white transition active:scale-[0.99] dark:text-stone-900"
        >
          {count === 0 ? 'No recipes match' : `Show ${count} ${count === 1 ? 'recipe' : 'recipes'}`}
        </button>
      }
    >
      <div className="space-y-6 px-4 py-5">
        <section>
          <h3 className="mb-2 font-semibold">Score</h3>
          <Choice on={filters.topRated} onClick={() => onChange({ ...filters, topRated: !filters.topRated })}>
            {`Top rated (${TOP_RATED_MIN}/${RATING_MAX} or higher)`}
          </Choice>
          <p className="mt-2 text-sm text-ink-soft">
            {prefer === 'mine'
              ? 'Goes by your score, or the kitchen’s average if you haven’t scored it.'
              : 'Goes by the kitchen’s average, or your score if nobody else has scored it.'}
          </p>
        </section>
        <section>
          <h3 className="mb-2 font-semibold">Total time</h3>
          <div className="flex flex-wrap gap-2">
            {TIME_CHOICES.map(({ label, max }) => (
              <Choice key={label} on={filters.maxTime === max} onClick={() => onChange({ ...filters, maxTime: max })}>
                {label}
              </Choice>
            ))}
          </div>
        </section>
        {groups.map((group) => (
          <section key={group.key}>
            <h3 className="mb-2 font-semibold">{group.label}</h3>
            <div className="flex flex-wrap gap-2">
              {group.tags.map((tag) => (
                <Choice key={tag} on={filters.tags.includes(tag)} onClick={() => toggleTag(tag)}>
                  {tagLabel(tag)}
                </Choice>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Sheet>
  )
}
