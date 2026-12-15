// Waves (variant B, a COMBO counter, 2026-12-15): prompts sent back to back,
// each landing within WAVE_GAP_MS of the one before, are one wave. Pure.

import type { Blow } from '../types'

/** The most time between two blows of one wave. */
export const WAVE_GAP_MS = 10 * 60 * 1000

export type Wave = {
  /** The wave's blows, newest first, as the Battle log lists them. */
  blows: Blow[]
  real: number
  /** From its first blow to its last, in ms. */
  spanMs: number
}

/** The blows (newest first) cut into waves, newest first; a lone blow is a wave of one. */
export function wavesOf(blows: readonly Blow[], gapMs = WAVE_GAP_MS): Wave[] {
  const waves: Wave[] = []
  let cur: Blow[] = []
  const close = () => {
    if (cur.length === 0) return
    waves.push({ blows: cur, real: cur.reduce((t, b) => t + b.real, 0), spanMs: cur[0]!.at - cur[cur.length - 1]!.at })
    cur = []
  }
  for (const b of blows) {
    const prev = cur[cur.length - 1]
    if (prev && prev.at - b.at > gapMs) close()
    cur.push(b)
  }
  close()
  return waves
}
