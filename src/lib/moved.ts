/**
 * The app moved from GitHub Pages to Cloudflare Pages, and a Home Screen app
 * can't follow it by itself: each person adds the new one once. Setting
 * NEW_ADDRESS makes the copy at the old address say so (components/Moved.tsx).
 * Phones keep that copy, so the notice still shows after the old site is gone.
 */
export const NEW_ADDRESS: string = 'https://curated-kitchen.pages.dev'

const OLD_HOST = 'cwang427.github.io'
const OLD_BASE = /^\/curated-kitchen\/?/

/** The same screen at the new address (an invite link keeps its code), or null
 * when there's nothing to say: not announced, or not at the old address. */
export function newHome(newAddress: string, here: Pick<URL, 'hostname' | 'pathname' | 'search'>): string | null {
  if (!newAddress || here.hostname !== OLD_HOST) return null
  return new URL(here.pathname.replace(OLD_BASE, '/') + here.search, newAddress).toString()
}
