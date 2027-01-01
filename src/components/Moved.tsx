import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { isIos, isStandalone } from '../data/notifications'
import { NEW_ADDRESS, newHome } from '../lib/moved'

/**
 * "The app has a new address", over the app at its old one (src/lib/moved.ts).
 * It lies on top rather than replacing the app, so anything added without
 * signal is still sent. "Not now" lasts until the app is next opened: someone
 * may be halfway through dinner.
 *
 * It names the email they're signed in with and where the password is: the phone
 * saved it for the old address, so it won't offer it at the new one.
 */
export default function Moved() {
  const { user } = useAuth()
  const [hidden, setHidden] = useState(false)
  const [copied, setCopied] = useState(false)
  const link = newHome(NEW_ADDRESS, window.location)
  if (!link || hidden) return null

  // An iPhone's Home Screen app opens links inside itself, where the new one
  // can't be added to the Home Screen, so the link has to go to Safari by hand.
  const byHand = isIos() && isStandalone()
  const isAndroid = /Android/.test(navigator.userAgent)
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
            Your recipes and lists are already there. This old app won’t get updates any more.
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
          {isAndroid && <li>Open the browser’s menu (three dots), then tap Add to Home screen.</li>}
          <li>
            {isIos() || isAndroid ? 'Open the new app and sign in' : 'Sign in'}{' '}
            {user?.email ? (
              <>
                as <strong className="break-words">{user.email}</strong>, with the same password.
              </>
            ) : (
              'with the same email and password.'
            )}
            <span className="mt-1 block text-ink-soft">
              Forgotten the password? Search “github” in {isIos() ? 'the Passwords app' : 'your saved passwords'}.
              It’s saved under the old address, cwang427.github.io.
            </span>
          </li>
          <li>If you use notifications, turn them on in the new app’s Settings.</li>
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
