import type { ReactNode } from 'react'

/** Line icons drawn from the current text colour, one weight throughout. */
function Line({ className = 'size-6', children }: { className?: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}
interface Props {
  className?: string
}

/** A steaming bowl: a recipe with no photo, and anything about cooking now. */
export const BowlIcon = (p: Props) => (
  <Line {...p}>
    <path d="M3.5 11.500h17a8.5 8.5 0 0 1-5.5 7.900V21H9v-1.600a8.5 8.5 0 0 1-5.5-7.900zM9 8.500c-1.2-1.3 1.2-2.2 0-3.700M12.5 8.500c-1.2-1.3 1.2-2.2 0-3.700M16 8.500c-1.2-1.3 1.2-2.2 0-3.7" />
  </Line>
)
export const ClockIcon = (p: Props) => (
  <Line {...p}>
    <circle cx="12" cy="13" r="7.5" />
    <path d="M12 9v4l2.5 2M9.5 3h5" />
  </Line>
)
export const ThermometerIcon = (p: Props) => (
  <Line {...p}>
    <path d="M14 14V5a2.5 2.5 0 0 0-5 0v9a4 4 0 1 0 5 0zM11.5 9v8" />
  </Line>
)
export const FilterIcon = (p: Props) => (
  <Line {...p}>
    <path d="M4 7h16M7 12h10M10 17h4" />
  </Line>
)
export const SearchIcon = (p: Props) => (
  <Line {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5" />
  </Line>
)
export const CloseIcon = (p: Props) => (
  <Line {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Line>
)
export const NextIcon = (p: Props) => (
  <Line {...p}>
    <path d="M9 5l7 7-7 7" />
  </Line>
)
export const ArrowIcon = (p: Props) => (
  <Line {...p}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Line>
)
/** Two people — cooking the same recipe on two phones. */
export const TogetherIcon = (p: Props) => (
  <Line {...p}>
    <circle cx="9" cy="8.5" r="3" />
    <path d="M3.5 19a5.5 5.5 0 0 1 11 0M15.5 6a3 3 0 0 1 0 5.200M17 14.200a5.5 5.5 0 0 1 3.5 4.8" />
  </Line>
)
export const MoreIcon = ({ className = 'size-6' }: Props) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="currentColor" aria-hidden="true">
    <circle cx="5.5" cy="12" r="1.9" />
    <circle cx="12" cy="12" r="1.9" />
    <circle cx="18.5" cy="12" r="1.9" />
  </svg>
)
