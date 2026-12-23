import { SCALE_PRESETS } from '../lib/quantity'

interface Props {
  scale: number
  onChange: (scale: number) => void
}

/** How much to make: one joined control, the full width of the page, so each
 * choice is a real target. What it makes ("Serves 4–6") sits by the heading. */
export default function ScaleControl({ scale, onChange }: Props) {
  return (
    <div role="group" aria-label="How much to make" className="flex divide-x divide-edge overflow-clip rounded-xl border border-edge bg-card">
      {SCALE_PRESETS.map(([value, label]) => (
        <button
          key={value}
          type="button"
          onClick={() => onChange(value)}
          aria-pressed={scale === value}
          className={`h-12 flex-1 font-semibold transition ${
            scale === value ? 'bg-accent text-white dark:text-stone-900' : 'active:bg-accent-soft'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
