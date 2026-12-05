// Health: the 5-hour window as hit points, what the tower looks like at each
// level, death, and how many tokens 1% of the window holds.

import type { Learn, Life, Rate } from '../types'

import { clamp, fmtClock, fmtTok, tenth } from './format'

/** HP = 100 minus the window's percent, to a tenth, 0 to 100. */
export function hpOf(rate: Rate | null): number | null {
  if (rate === null) return null
  return tenth(clamp(100 - rate.percent, 0, 100))
}

/** The tower's picture: stage 1 to 5 (assets/tower_stage_N.png), or down at 0 HP. */
export type Damage = 1 | 2 | 3 | 4 | 5 | 'down'

/** One stage per 20% of the window used: 0–20% is stage 1, 80–100% is stage 5, 100% is down. */
export function damageOf(hp: number | null): Damage {
  if (hp === null) return 1
  if (hp <= 0) return 'down'
  const used = 100 - hp
  return Math.min(5, Math.floor(used / 20) + 1) as Damage
}

/** The life the tower has after a new reading of its HP. */
export function lifeAfter(life: Life, hp: number | null, isReset: boolean): Life {
  if (isReset) return { mode: 'alive' }
  if (hp === null) return life
  if (hp <= 0 && life.mode === 'alive') return { mode: 'ko' }
  if (hp > 0 && life.mode !== 'alive') return { mode: 'alive' }
  return life
}

/** While resting, every typed prompt is held until the reset. */
export function isPromptHeld(life: Life): boolean {
  return life.mode === 'resting'
}

/** True when the window started over: it reset, or its percent fell. */
export function isWindowReset(before: Rate | null, after: Rate | null, now: number): boolean {
  if (before === null || after === null) return false
  if (after.percent + 0.5 < before.percent) return true
  if (before.resetsAt && after.resetsAt && before.resetsAt !== after.resetsAt) {
    return Date.parse(before.resetsAt) <= now
  }
  return false
}

/** A new sample: `tokens` real tokens moved the window by `percent` points. */
export function learnFrom(learn: Learn, tokens: number, percent: number): Learn {
  if (!(percent > 0) || !(tokens > 0) || percent > 50) return learn
  return { tokens: learn.tokens + tokens, percent: learn.percent + percent }
}

/** The mod shows "learning" until 2% of the window has been seen. */
export const LEARNED_AT_PERCENT = 2

export function tokensPerPercent(learn: Learn): number | null {
  if (learn.percent < LEARNED_AT_PERCENT) return null
  return learn.tokens / learn.percent
}

/** "~42.3M / 70.0M tok" once learned, else "46 / 100 HP · learning". */
export function healthText(rate: Rate | null, learn: Learn): string {
  const hp = hpOf(rate)
  if (hp === null) return 'no reading yet'
  const per = tokensPerPercent(learn)
  if (per === null) return `${Math.round(hp)} / 100 HP · learning`
  return `~${fmtTok(per * hp)} / ${fmtTok(per * 100)} tok`
}

/** "resets 14:05", or nothing when the window gave no time. */
export function resetText(rate: Rate | null): string | undefined {
  return rate?.resetsAt ? `resets ${fmtClock(rate.resetsAt)}` : undefined
}
