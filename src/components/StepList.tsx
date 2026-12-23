import { formatDuration, formatIngredient, formatStepQuantity, formatTemperature, unstatedIngredients, isDivided, parseStepText } from '../lib/quantity'
import { photoSrc, usePhotoUrls } from '../data/photos'
import CheckIcon from './CheckIcon'
import { ClockIcon, ThermometerIcon } from './Icons'
import { PhotoStrip } from './PhotoViewer'
import type { Ingredient, Step } from '../lib/types'

interface Props {
  steps: Step[]
  ingredients: Ingredient[]
  groups: string[]
  scale: number
  done: Set<string>
  onToggle: (id: string) => void
}

function StepRow({
  step,
  index,
  ingredients,
  scale,
  done,
  onToggle,
}: {
  step: Step
  index: number
  ingredients: Map<string, Ingredient>
  scale: number
  done: boolean
  onToggle: () => void
}) {
  const unstated = unstatedIngredients(
    step.text,
    step.ingredientIds.map((id) => ingredients.get(id)).filter((i): i is Ingredient => i !== undefined),
  )

  const stepImages = step.images ?? []
  const photoUrls = usePhotoUrls(stepImages)
  const photos = stepImages
    .map((entry) => photoSrc(entry, photoUrls))
    .filter((src): src is string => !!src)

  return (
    <li className="flex gap-2">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={done}
        aria-label={`Mark step ${index} ${done ? 'not done' : 'done'}`}
        className="-ml-1 -mt-2 grid size-11 shrink-0 place-items-center"
      >
        <span
          className={`grid size-9 place-items-center rounded-full border font-semibold tabular-nums transition ${
            done ? 'border-check bg-check text-white dark:text-stone-900' : 'border-edge bg-card'
          }`}
        >
          {done ? <CheckIcon /> : index}
        </span>
      </button>

      {/* min-w-0: let a wide photo row scroll inside the step instead of
          stretching the page sideways. */}
      <div className={`min-w-0 flex-1 space-y-2 pb-2 ${done ? 'opacity-60' : ''}`}>
        <p className="leading-relaxed">
          {parseStepText(step.text).map((segment, i) =>
            segment.type === 'text' ? (
              <span key={i}>{segment.value}</span>
            ) : (
              <strong key={i} className="font-semibold text-accent tabular-nums">
                {formatStepQuantity(segment, scale)}
              </strong>
            ),
          )}
        </p>

        {/* Only amounts the text leaves out, as plain words: it used to be a
            row of pills, which looked like buttons and did nothing. */}
        {unstated.length > 0 && (
          <p className="text-sm text-ink-soft">
            Uses{' '}
            {unstated
              .map((ingredient) => {
                const formatted = formatIngredient(ingredient, scale)
                const text = [formatted.quantity, formatted.unit, formatted.item].filter(Boolean).join(' ')
                // The whole recipe's amount, so say when it's split between steps.
                return isDivided(ingredient) && formatted.quantity ? `${text} (divided)` : text
              })
              .join(', ')}
          </p>
        )}
        {(step.timers.length > 0 || step.temperature) && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
            {step.temperature && (
              <li className="flex items-center gap-1.5">
                <ThermometerIcon className="size-5" />
                {formatTemperature(step.temperature)}
              </li>
            )}
            {step.timers.map((timer) => (
              <li key={timer.label} className="flex items-center gap-1.5">
                <ClockIcon className="size-5" />
                {timer.label}, {formatDuration(timer.seconds)}
              </li>
            ))}
          </ul>
        )}

        <PhotoStrip srcs={photos} className="pt-1" />
      </div>
    </li>
  )
}

export default function StepList({
  steps,
  ingredients,
  groups,
  scale,
  done,
  onToggle,
}: Props) {
  const byId = new Map(ingredients.map((i) => [i.id, i]))

  // Number steps continuously across groups so "step 7" means one thing.
  let counter = 0
  const numbered = steps.map((step) => ({ step, index: ++counter }))

  const ungrouped = numbered.filter(({ step }) => !step.group)
  const sections = groups
    .map((group) => ({ group, items: numbered.filter(({ step }) => step.group === group) }))
    .filter((section) => section.items.length > 0)

  return (
    <div className="space-y-6">
      {ungrouped.length > 0 && (
        <ol className="space-y-4">
          {ungrouped.map(({ step, index }) => (
            <StepRow
              key={step.id}
              step={step}
              index={index}
              ingredients={byId}
              scale={scale}
              done={done.has(step.id)}
              onToggle={() => onToggle(step.id)}
            />
          ))}
        </ol>
      )}

      {sections.map(({ group, items }) => (
        <div key={group}>
          <h3 className="mb-3 font-semibold">
            {group}
          </h3>
          <ol className="space-y-4">
            {items.map(({ step, index }) => (
              <StepRow
                key={step.id}
                step={step}
                index={index}
                ingredients={byId}
                scale={scale}
                done={done.has(step.id)}
                onToggle={() => onToggle(step.id)}
              />
            ))}
          </ol>
        </div>
      ))}
    </div>
  )
}
