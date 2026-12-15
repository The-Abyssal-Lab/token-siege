// The Tower sheet's three readings, as labels a player reads at a glance:
// the 5-hour reserve (the tower's health), the cache ward (warm or cold) and
// context rot (how degraded the context is: not the reserve). Pure.

import type { Ctx, Learn, Rate, Shield } from '../types'

import { type Forecast, fmtLeft } from './forecast'
import { fmtClock, fmtTok } from './format'
import { hpOf, tokensPerPercent } from './rate'
import { cracksOf, rotStage, type RotStage } from './rot'
import { bustAt, SHIELD_STEPS, shieldSteps } from './shield'

export type Reserve = {
  /** 0 to 100 left, or null before the first reading. */
  left: number | null
  /** "68% LEFT", or "NO READING". */
  label: string
  /** "~47.6M of 70.0M tok · refills 14:05", what fits of it. */
  detail: string
  /** "At this pace: falls in ~1h 40m, before the reset." and the week, when known. */
  outlook: string[]
  /** full ≥ 50, low ≥ 25, critical below: a second cue besides the colour. */
  level: 'full' | 'low' | 'critical' | 'unknown'
}

/** The forecast and the week as sentences for the reserve card. */
export function outlookLines(f: Forecast | undefined, week: Rate | null | undefined): string[] {
  const lines: string[] = []
  if (f?.kind === 'falls') lines.push(`At this pace: falls in ~${fmtLeft(f.inMs).toLowerCase()} (${fmtClock(f.at)}), before the reset.`)
  else if (f?.kind === 'holds') lines.push(`At this pace: holds until the reset, ~${Math.round(f.leftAtReset)}% to spare.`)
  if (week) {
    const left = Math.round(Math.max(0, 100 - week.percent))
    lines.push(`Weekly siege: ${left}% left${week.resetsAt ? `, refills ${new Date(week.resetsAt).toLocaleDateString(undefined, { weekday: 'short' })} ${fmtClock(week.resetsAt)}` : ''}.`)
  }
  return lines
}

export function reserveOf(rate: Rate | null, learn: Learn, forecast?: Forecast, week?: Rate | null): Reserve {
  const outlook = outlookLines(forecast, week)
  const hp = hpOf(rate)
  const refill = rate?.resetsAt ? `refills ${fmtClock(rate.resetsAt)}` : undefined
  if (hp === null) {
    return { left: null, label: 'NO READING', detail: 'Waits for the first API response of a subscription plan.', level: 'unknown', outlook }
  }
  const per = tokensPerPercent(learn)
  const amount = per === null ? 'learning how many tokens 1% holds' : `~${fmtTok(per * hp)} of ${fmtTok(per * 100)} tok`
  return {
    left: hp,
    label: `${Math.round(hp)}% LEFT`,
    detail: [amount, refill].filter(Boolean).join(' · '),
    level: hp >= 50 ? 'full' : hp >= 25 ? 'low' : 'critical',
    outlook,
  }
}

export type Ward = {
  isWarm: boolean
  /** "WARM" or "COLD": the state never rests on colour alone. */
  label: 'WARM' | 'COLD'
  /** 0 to 20 rune pips left. */
  pips: number
  detail: string
}

export function wardOf(shield: Shield | null, now: number): Ward {
  const pips = shieldSteps(shield, now)
  if (shield === null) return { isWarm: false, label: 'COLD', pips: 0, detail: 'No cache yet: the next prompt writes it.' }
  const at = fmtClock(bustAt(shield))
  if (pips === 0) return { isWarm: false, label: 'COLD', pips, detail: `Went cold at ${at}: the next prompt rewrites the whole cache.` }
  const ward = shield.ttl === '1h' ? '1-hour ward' : '5-min ward'
  return { isWarm: true, label: 'WARM', pips, detail: `fades ${at} · ${ward}` }
}

export const WARD_PIPS = SHIELD_STEPS

export type RotLabel = 'CLEAR' | 'FRAYING' | 'ROTTING' | 'ROTTEN'

const ROT_LABELS: Record<RotStage, RotLabel> = { fresh: 'CLEAR', hazy: 'FRAYING', rotting: 'ROTTING', rotten: 'ROTTEN' }

export type Rot = {
  stage: RotStage
  label: RotLabel
  /** 0 to 100: how far up the tower the blight climbs. */
  height: number
  cracks: number
  /** Always about the context, never the reserve. */
  detail: string
  /** "41% of context used", the detail's first half. */
  used: string
  /** "no compactions" or "1 compaction", the detail's second half. */
  compacted: string
}

export function rotOf(ctx: Ctx): Rot {
  const stage = rotStage(ctx.percent, ctx.compactions)
  const n = ctx.compactions
  const compacted = n === 0 ? 'no compactions' : `${n} compaction${n === 1 ? '' : 's'}`
  const used = `${ctx.percent ?? 0}% of context used`
  return {
    stage,
    label: ROT_LABELS[stage],
    height: Math.max(0, Math.min(100, ctx.percent ?? 0)),
    cracks: cracksOf(n),
    detail: `${used} · ${compacted}`,
    used,
    compacted,
  }
}
