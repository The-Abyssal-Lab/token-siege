// Context rot: how full the context is, and what compactions leave behind.

export type RotStage = 'fresh' | 'hazy' | 'rotting' | 'rotten'

export const ROT_STAGES: readonly RotStage[] = ['fresh', 'hazy', 'rotting', 'rotten']

/**
 * Fresh under 25%, hazy under 50, rotting under 75, rotten from 75.
 * Two compactions keep it at least hazy and four at least rotting, until /clear.
 */
export function rotStage(percent: number | undefined, compactions: number): RotStage {
  const p = percent ?? 0
  let i = p < 25 ? 0 : p < 50 ? 1 : p < 75 ? 2 : 3
  if (compactions >= 4) i = Math.max(i, 2)
  else if (compactions >= 2) i = Math.max(i, 1)
  return ROT_STAGES[i]!
}

/** Every monster comes armored while the context is rotten. */
export function isArmored(stage: RotStage): boolean {
  return stage === 'rotten'
}

/** One plain sentence of advice for each stage. */
export function rotAdvice(stage: RotStage, compactions: number): string {
  switch (stage) {
    case 'fresh':
      return 'Under 25% of the context used: Claude still remembers the whole conversation well. Nothing to do, keep working.'
    case 'hazy':
      return compactions >= 2
        ? 'Compacted twice: details from early on are blurred. A /clear for the next task starts sharp.'
        : 'Getting fuller: early details start to blur. Fine for the same task; start new tasks with /clear.'
    case 'rotting':
      return compactions >= 4
        ? 'Compacted four times: Claude works from summaries of summaries. /clear when this task is done.'
        : 'Over half full: answers get slower and dearer, and early details slip. Compact now, or /clear for a new task.'
    case 'rotten':
      return 'Nearly full: every prompt re-reads a huge context and monsters come armored. Compact or clear before the next prompt.'
  }
}

/**
 * Which button the Tower sheet suggests for the context, if any: nothing
 * while it is fresh or hazy, Compact once it rots, and Clear once it is
 * rotten after compactions already failed to hold it back.
 */
export function rotSuggestion(stage: RotStage, compactions: number): 'compact' | 'clear' | null {
  if (stage === 'rotten') return compactions >= 2 ? 'clear' : 'compact'
  if (stage === 'rotting') return compactions >= 4 ? 'clear' : 'compact'
  return null
}

/** Sky cracks: one per compaction, at most four. */
export function cracksOf(compactions: number): number {
  return Math.min(4, Math.max(0, compactions))
}
