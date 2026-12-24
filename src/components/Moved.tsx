import { useState } from 'react'
import { isIos, isStandalone } from '../data/notifications'
import { NEW_ADDRESS, newHome } from '../lib/moved'

/**
 * "The app has a new address", over the app at its old one (src/lib/moved.ts).
 * It lies on top rather than replacing the app, so anything added without
 * signal is still sent. "Not now" lasts until the app is next opened: someone
 * may be halfway through dinner.
 */
export default function Moved() {
  const [hidden, setHidden] = useState(false)
  const [copied, setCopied] = useState(false)
  const link = newHome(NEW_ADDRESS, window.location)
  if (!link || hidden) return null

  // An iPhone's Home Screen app opens links inside itself, where the new one
  // can't be added to the Home Screen, so the link has to go to Safari by hand.
  const byHand = isIos() && isStandalone()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      // Clipboard can be blocked; the address stays visible to copy by hand.
    }
  }
  const main =
    'flex min-h-14 w-full items-center justify-center rounded-xl bg-accent font-semibold text-white transition active:scale-[0.99] dark:text-stone-900'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="moved-title"
      className="pad-safe-top fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-paper"
    >
      <div className="mx-auto flex min-h-full max-w-sm flex-col justify-center gap-6 px-6 py-8">
        <div className="space-y-2 text-center">
          <h1 id="moved-title" className="text-balance font-serif text-3xl font-semibold">
            Curated Kitchen has a new address
          </h1>
          <p className="text-balance text-ink-soft">
            Your recipes and lists are already there. This old one won’t get updates any more.
          </p>
        </div>

        <p className="select-text break-all rounded-xl border border-line bg-card px-4 py-3 text-center font-semibold">
          {link}
        </p>

        {byHand ? (
          <button type="button" onClick={() => void copy()} className={main}>
            {copied ? 'Copied. Now open Safari' : 'Copy the new address'}
          </button>
        ) : (
          <a href={link} target="_blank" rel="noopener" className={main}>
            Open the new one
          </a>
        )}

        <ol className="list-decimal space-y-2 pl-6">
          {byHand && <li>Open Safari and paste the address.</li>}
          {isIos() && <li>Tap Share, then Add to Home Screen.</li>}
          <li>Sign in with the same email and password.</li>
          <li>If you use notifications, turn them on again in Settings.</li>
          {isStandalone() && <li>Delete this old app.</li>}
        </ol>

        <button
          type="button"
          onClick={() => setHidden(true)}
          className="min-h-11 w-full font-semibold text-accent underline underline-offset-2"
        >
          Not now
        </button>
      </div>
    </div>
  )
}
