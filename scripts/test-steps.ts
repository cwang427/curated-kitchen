/**
 * Pure-logic tests for splitStepText — the cook-mode sentence splitter that
 * turns a step paragraph into one-action-per-line bullets — and for how much of
 * each ingredient a step uses. No DOM.
 *
 *   npm run test:steps
 */
import { formatIngredient, ingredientsAtStep, unstatedIngredients, isDivided, splitStepText } from '../src/lib/quantity'
import type { Ingredient } from '../src/lib/types'

let passed = 0
let failed = 0
function eq(label: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a === e) {
    console.log(`  ✓ ${label}`)
    passed++
  } else {
    console.error(`  ✗ ${label}\n     got  ${a}\n     want ${e}`)
    failed++
  }
}

console.log('splitStepText')

eq('a single sentence stays one line', splitStepText('Preheat the oven to 350°F.'), [
  'Preheat the oven to 350°F.',
])

eq(
  'splits a two-sentence step',
  splitStepText('Heat the oil until shimmering. Add the ribs in a single layer.'),
  ['Heat the oil until shimmering.', 'Add the ribs in a single layer.'],
)

// The mid-sentence "(180°C)" period-free parenthetical and the em-dash clause
// must not trigger a split.
eq('does not split on a parenthetical or em-dash', splitStepText('Preheat to 350°F (180°C) — or use a slow cooker.'), [
  'Preheat to 350°F (180°C) — or use a slow cooker.',
])

// A {{ }} token never contains a terminator, so it is never broken.
const tokenStep =
  'Transfer {{2-3 tbsp}} of the pasta water into the skillet. Stir in the butter.'
eq('keeps a {{ }} token intact across a split', splitStepText(tokenStep), [
  'Transfer {{2-3 tbsp}} of the pasta water into the skillet.',
  'Stir in the butter.',
])

// A decimal inside a sentence ("1.5") isn't a sentence boundary (no space after
// the period), so it stays on one line.
eq('a decimal is not a sentence boundary', splitStepText('Simmer for 1.5 hours until tender.'), [
  'Simmer for 1.5 hours until tender.',
])

eq('trims and drops empty fragments', splitStepText('Cook until done.   Serve hot.  '), [
  'Cook until done.',
  'Serve hot.',
])

console.log('isDivided')
eq('"divided" in prep', isDivided({ prep: 'divided', note: null }), true)
eq('"divided" in a note, any case', isDivided({ prep: 'softened', note: 'Divided, plus more for the pan' }), true)
eq('not divided', isDivided({ prep: 'finely diced', note: null }), false)
eq('a word that merely contains it doesn’t count', isDivided({ prep: 'undivided attention', note: null }), false)

// What cook mode's "What you need" list and the recipe page's chips show for a
// step: the part this step uses, when the step's text plainly says it.
console.log('ingredientsAtStep')
const ing = (item: string, quantity: number | null, unit: string | null, more: Partial<Ingredient> = {}): Ingredient => ({
  id: item, item, quantity, unit, quantityMax: null, itemPlural: null, canonical: item, prep: null, alt: null,
  note: null, optional: false, scalable: true, category: 'other', group: null, raw: item, ...more,
})
const shown = (text: string, used: Ingredient[], scale = 1): string[] =>
  ingredientsAtStep(text, used).map((i) => {
    const f = formatIngredient(i, scale)
    return [[f.quantity, f.unit, f.item].filter(Boolean).join(' '), f.prep].filter(Boolean).join(', ')
  })
// Cacio e pepe: 4 tbsp of oil, 3 in the first step and 1 in the last.
const oil = ing('extra-virgin olive oil', 4, 'tbsp', { note: 'divided' })
const butter = ing('unsalted butter', 2, 'tbsp')
const toast = 'Heat {{3 tbsp}} of the olive oil with about a teaspoon of black pepper in a medium skillet.'
eq('the first step shows its 3 tbsp, not the whole 4', shown(toast, [oil]), ['3 tbsp extra-virgin olive oil'])
eq('…and scales with the recipe', shown(toast, [oil], 2), ['6 tbsp extra-virgin olive oil'])
eq('the last step shows the remaining 1 tbsp',
  shown('Add the cheese and the remaining {{1 tbsp}} olive oil, and stir with a fork.', [oil]),
  ['1 tbsp extra-virgin olive oil'])
eq('the full name counts, hyphen or not',
  shown('Heat {{3 tbsp}} extra virgin olive oil until shimmering.', [oil]), ['3 tbsp extra-virgin olive oil'])
eq('an amount of something else (pasta water) isn’t taken for the butter’s',
  shown('Transfer {{1 tbsp}} of the starchy pasta water into the skillet, stir in the butter.', [butter]),
  ['2 tbsp unsalted butter'])
eq('no amount in the step: the whole amount, marked divided',
  shown('Drizzle with olive oil.', [oil]), ['4 tbsp extra-virgin olive oil, divided'])
eq('two amounts of it in one step: no guess',
  shown('Heat {{1 tbsp}} olive oil. Brown the ribs, then add {{1 tbsp}} olive oil.', [oil]),
  ['4 tbsp extra-virgin olive oil, divided'])
eq('two oils and the step just says "oil": no guess',
  shown('Heat {{1 tbsp}} of the oil.', [oil, ing('sesame oil', 2, 'tbsp')]),
  ['4 tbsp extra-virgin olive oil, divided', '2 tbsp sesame oil'])
eq('two oils, named: each its own',
  shown('Heat {{1 tbsp}} olive oil and {{1 tsp}} sesame oil.', [oil, ing('sesame oil', 2, 'tbsp')]),
  ['1 tbsp extra-virgin olive oil', '1 tsp sesame oil'])
eq('"butter mixture" isn’t butter',
  shown('Brush with {{1 tbsp}} butter mixture.', [butter]), ['2 tbsp unsalted butter'])
eq('a part in another unit of the same kind',
  shown('Melt {{4 tbsp}} of the butter in the pan.', [ing('unsalted butter', 1, 'cup', { prep: 'softened, divided' })]),
  ['4 tbsp unsalted butter, softened'])
eq('a weight for something listed by volume: no guess',
  shown('Melt {{14 g}} of the butter.', [butter]), ['2 tbsp unsalted butter'])
eq('counted things pluralize with the part',
  shown('Crack {{1}} egg into the bowl.', [ing('egg', 3, null)]), ['1 egg'])
eq('…and match in the plural', shown('Beat {{2}} of the eggs with the milk.', [ing('egg', 3, null)]), ['2 eggs'])
eq('more than the recipe has: the list wins',
  shown('Add {{3 tbsp}} butter.', [butter]), ['2 tbsp unsalted butter'])
eq('to taste stays without an amount',
  shown('Season with salt.', [ing('kosher salt', null, null, { prep: 'to taste' })]), ['kosher salt, to taste'])

console.log('\nwhat the recipe page adds under a step: only amounts its text leaves out')
const added = (text: string, used: Ingredient[]) => unstatedIngredients(text, used).map((i) => i.item)
eq('the text already gives the amount: nothing to add', added(toast, [oil]), [])
eq('the text leaves it out: listed', added('Drizzle with olive oil.', [oil]), ['extra-virgin olive oil'])
eq('only the ones it leaves out', added('Heat {{1 tbsp}} olive oil, then stir in the butter.', [oil, butter]), ['unsalted butter'])
eq('no amount to give: nothing to add', added('Season with salt.', [ing('kosher salt', null, null)]), [])

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed > 0 ? 1 : 0)
