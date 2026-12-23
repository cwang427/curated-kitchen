import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CloseIcon } from './Icons'

/**
 * A panel that slides over the bottom of the screen, within thumb's reach:
 * the kitchen's filters, and the "More" menus. Portaled to <body> so a
 * parent's spacing can't cut it short (see PhotoViewer). Tapping outside, ✕ or
 * Escape closes it.
 */
export default function Sheet({
  title,
  onClose,
  footer,
  children,
}: {
  title: string
  onClose: () => void
  /** Stays put under the scrolling content. */
  footer?: ReactNode
  children: ReactNode
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-30 flex flex-col justify-end bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="mx-auto flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-2xl bg-paper"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line py-1 pl-4 pr-2">
          <h2 className="font-serif text-xl font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-12 place-items-center rounded-full transition active:bg-line">
            <CloseIcon />
          </button>
        </div>
        <div className={`overflow-y-auto overscroll-contain ${footer ? '' : 'pad-safe-bottom'}`}>{children}</div>
        {footer && <div className="pad-safe-bottom shrink-0 border-t border-line px-4 pt-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export interface MenuAction {
  label: string
  /** What it does, when the label alone could be misread. */
  detail?: string
  onSelect: () => void
  danger?: boolean
}

/** A sheet of actions — what "More" (•••) opens. */
export function MenuSheet({ title, actions, onClose }: { title: string; actions: MenuAction[]; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <ul className="divide-y divide-line px-4">
        {actions.map((action) => (
          <li key={action.label}>
            <button
              type="button"
              onClick={() => {
                onClose()
                action.onSelect()
              }}
              className={`block min-h-14 w-full py-3 text-left font-semibold transition active:opacity-60 ${
                action.danger ? 'text-red-600 dark:text-red-400' : ''
              }`}
            >
              {action.label}
              {action.detail && <span className="block text-sm font-normal text-ink-soft">{action.detail}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
