import { tagLabel } from './tags'

/** What the kitchen's Filter sheet has on. Pure, for test:tags. */
export interface KitchenFilters {
  /** Only recipes whose score is 7/10 or better. */
  topRated: boolean
  /** Longest total time, in minutes. */
  maxTime: number | null
  tags: string[]
}

export const NO_FILTERS: KitchenFilters = { topRated: false, maxTime: null, tags: [] }

/** The time choices, in the order the sheet offers them. */
export const TIME_CHOICES: Array<{ label: string; max: number | null }> = [
  { label: 'Any time', max: null },
  { label: '20 min or less', max: 20 },
  { label: '30 min or less', max: 30 },
  { label: '45 min or less', max: 45 },
  { label: '1 hr or less', max: 60 },
]

/** The filters that are on, in words — so the kitchen always says why it's
 * showing fewer recipes, with the sheet closed. */
export function filterLabels({ topRated, maxTime, tags }: KitchenFilters): string[] {
  const time = maxTime === null ? null : (TIME_CHOICES.find((c) => c.max === maxTime)?.label ?? `${maxTime} min or less`)
  return [...(topRated ? ['Top rated'] : []), ...(time ? [time] : []), ...tags.map(tagLabel)]
}
