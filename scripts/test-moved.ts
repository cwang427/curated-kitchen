/**
 * Tests for the "we've moved" notice (src/lib/moved.ts): who sees it, and where
 * its link goes. Shown only at the app's old GitHub address, never at the new one.
 *
 *   npm run test:moved
 */
import { NEW_ADDRESS, newHome } from '../src/lib/moved'

let passed = 0
let failed = 0
function eq(label: string, a: unknown, b: unknown): void {
  const ok = JSON.stringify(a) === JSON.stringify(b)
  if (ok) { console.log(`  ✓ ${label}`); passed++ }
  else { console.error(`  ✗ ${label} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); failed++ }
}

const NEW = 'https://new.example'
const OLD = 'https://cwang427.github.io/curated-kitchen'
const at = (link: string, address = NEW) => newHome(address, new URL(link))

console.log('before the move')
eq('no new address yet → no notice', at(`${OLD}/`, ''), null)

console.log('at the old address')
eq('the kitchen → the new kitchen', at(`${OLD}/`), 'https://new.example/')
eq('without the last slash too', at(OLD), 'https://new.example/')
eq('an invite link keeps its code', at(`${OLD}/?join=abc123`), 'https://new.example/?join=abc123')
eq('a recipe stays that recipe', at(`${OLD}/r/corn-chowder/cook`), 'https://new.example/r/corn-chowder/cook')
eq('a new address typed with a slash is the same', at(`${OLD}/r/corn-chowder`, `${NEW}/`), 'https://new.example/r/corn-chowder')

eq('and the real new address is the live one', at(`${OLD}/`, NEW_ADDRESS), 'https://curated-kitchen.pages.dev/')

console.log('anywhere else')
eq('the new address', at('https://new.example/r/corn-chowder'), null)
eq('a branch preview', at('https://claude-soup.new.example/'), null)
eq('a computer running it', at('http://localhost:5173/curated-kitchen/'), null)

console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
