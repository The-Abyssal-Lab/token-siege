// The shield: the prompt cache, refilled by each main-loop request that
// touches it and drained in 20 still steps over its lifetime.

import type { Shield } from '../types'

import { fmtClock } from './format'

export const SHIELD_STEPS = 20

export function ttlMs(ttl: Shield['ttl']): number {
  return ttl === '1h' ? 3_600_000 : 300_000
}

export function bustAt(shield: Shield): number {
  return shield.at + ttlMs(shield.ttl)
}

/** 20 when just refilled, 0 once the cache has busted; never between steps. */
export function shieldSteps(shield: Shield | null, now: number): number {
  if (shield === null) return 0
  const left = bustAt(shield) - now
  if (left <= 0) return 0
  return Math.min(SHIELD_STEPS, Math.ceil((SHIELD_STEPS * left) / ttlMs(shield.ttl)))
}

export function isHolding(shield: Shield | null, now: number): boolean {
  return shieldSteps(shield, now) > 0
}

/** How long one step lasts, for the timer that redraws the bar. */
export function stepMs(shield: Shield): number {
  return ttlMs(shield.ttl) / SHIELD_STEPS
}

/** Which lifetime a request wrote; a read alone keeps the last one written. */
export function ttlOfRequest(
  usage: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number },
  previous: Shield['ttl'] | undefined,
): Shield['ttl'] {
  if ((usage.ephemeral_1h_input_tokens ?? 0) > 0) return '1h'
  if ((usage.ephemeral_5m_input_tokens ?? 0) > 0) return '5m'
  return previous ?? '5m'
}

export type WarmAdvice = { verdict: 'now' | 'wait' | 'skip'; text: string }

/** When warming up pays: in the last stretch before the bust, never after. */
export function warmAdvice(shield: Shield | null, now: number): WarmAdvice {
  if (!isHolding(shield, now) || shield === null) {
    return { verdict: 'skip', text: 'skip: the cache is down, a warm-up would only write it again.' }
  }
  const left = bustAt(shield) - now
  const lastStretch = shield.ttl === '1h' ? 10 * 60_000 : 2 * 60_000
  const mins = Math.max(1, Math.round(left / 60_000))
  if (left <= lastStretch) {
    return { verdict: 'now', text: `now: it busts at ${fmtClock(bustAt(shield))}. A warm-up keeps it for another ${shield.ttl}.` }
  }
  const window = shield.ttl === '1h' ? '10' : '2'
  return { verdict: 'wait', text: `wait: no need yet: the shield holds ${mins} more min. Warm up in the last ${window} min.` }
}

/**
 * A warm-up costs a tiny prompt and reply (~100 real tokens) and reads the
 * cache, which the shield blocks; letting it bust costs writing the whole
 * conversation to the cache again on the next prompt.
 */
export function warmCost(contextTokens: number | undefined): { cost: number; saves: number } {
  return { cost: 100, saves: contextTokens ?? 0 }
}
