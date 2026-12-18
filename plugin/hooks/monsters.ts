// Which monster deals a prompt's hit: the bigger the hit, the stronger the
// monster. It goes by the prompt's real tokens, the number the hit shows.

import { HORROR_ALT, horrorSvg } from './abyssal-horror'
import { GOBLIN_ALT, goblinSvg } from './goblin'
import { helpersFor } from './helpers'
import { BEE_ALT, beeSvg } from './poison-bee'
import { KING_ALT, kingSvg } from './skeleton-king'
import { SKELETON_ALT, skeletonSvg } from './skeleton-warrior'
import { SPIDER_ALT, spiderSvg } from './spider'
import { GOLEM_ALT, golemSvg } from './stone-golem'

export type Monster = {
  id: 'goblin' | 'poison-bee' | 'skeleton-warrior' | 'spider' | 'stone-golem' | 'skeleton-king' | 'abyssal-horror'
  /** The smallest hit it deals, in real tokens; it deals every hit up to the next monster's. */
  from: number
  /** Its layer for a blow `elapsedMs` in, with a little helper for each of the prompt's subagents (helpers.ts). */
  svg: (elapsedMs: number, agents?: number) => string
  /** What a reader hears for its layer. */
  alt: string
}

/** Weakest first. The last one has no upper limit. */
export const MONSTERS: readonly [Monster, ...Monster[]] = [
  { id: 'goblin', from: 0, svg: goblinSvg, alt: GOBLIN_ALT },
  { id: 'poison-bee', from: 20_000, svg: beeSvg, alt: BEE_ALT },
  { id: 'skeleton-warrior', from: 40_000, svg: skeletonSvg, alt: SKELETON_ALT },
  { id: 'spider', from: 60_000, svg: spiderSvg, alt: SPIDER_ALT },
  { id: 'stone-golem', from: 80_000, svg: golemSvg, alt: GOLEM_ALT },
  { id: 'skeleton-king', from: 100_000, svg: kingSvg, alt: KING_ALT },
  { id: 'abyssal-horror', from: 200_000, svg: horrorSvg, alt: HORROR_ALT },
]

/** The monster that deals a hit of `real` tokens. */
export function monsterFor(real: number): Monster {
  let monster = MONSTERS[0]
  for (const m of MONSTERS) if (real >= m.from) monster = m
  return monster
}

/** What a reader hears for its layer, helpers included. */
export function monsterAlt(monster: Monster, agents: number): string {
  return helpersFor(agents) > 0 ? `${monster.alt}, with helpers for ${agents} subagent${agents === 1 ? '' : 's'}` : monster.alt
}
