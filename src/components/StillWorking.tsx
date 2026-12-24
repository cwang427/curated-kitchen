import { useEffect, useState } from 'react'
import { reconnect } from '../lib/firebase'

/**
 * Under a button that waits for the database: when no answer comes, say so and
 * open a fresh connection. A connection an iPhone let die while the app was in
 * the background still looks open, and Firestore waits ~45 s before giving up
 * on it — with nothing on screen, the tap seemed to have done nothing.
 *
 * `after` is longer where the work itself is slow (uploading photos).
 */
export function StillWorking({ busy, after = 5000, note, className = 'mt-2' }: {
  busy: boolean
  after?: number
  /** Anything the cook should know while it isn't done. */
  note?: string
  className?: string
}) {
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    if (!busy) return
    const id = setTimeout(() => {
      setWaiting(true)
      reconnect().catch(() => {}) // Whatever is waiting reports its own failure.
    }, after)
    return () => {
      clearTimeout(id)
      setWaiting(false)
    }
  }, [busy, after])

  if (!waiting) return null
  return (
    <p role="status" className={`text-sm text-ink-soft ${className}`}>
      No answer yet, so we’re reconnecting. Keep the app open.{note ? ` ${note}` : ''}
    </p>
  )
}
