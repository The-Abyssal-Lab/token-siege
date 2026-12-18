// The hit sounds (variant B, chiptune, 2026-12-15): off unless the person
// turns them on in the Tower sheet; one 8-bit blip per hit, sized by tier,
// played when the monster's strike lands. The clips are the plugin's own
// files in assets/sounds/. A terminal on Windows or Linux has no player and
// plays nothing. Pure.

import { phaseStart } from './blow'

/** $.store key: whether the person turned the sounds on. */
export const STORE_SOUND = 'token-siege.sound'

export type HitTier = 'small' | 'big' | 'horror'

/** Goblin to spider are small hits, the golem and the king big ones, the horror its own. */
export function hitTier(real: number): HitTier {
  return real >= 200_000 ? 'horror' : real >= 80_000 ? 'big' : 'small'
}

/** The clip for a hit, relative to the plugin's folder. */
export function hitClip(real: number): string {
  return `assets/sounds/hit-${hitTier(real)}.wav`
}

/** When the strike lands, from the blow's start: the sound plays then. */
export const HIT_AT_MS = phaseStart('impact')
