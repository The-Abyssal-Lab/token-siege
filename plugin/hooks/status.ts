// The terminal's status line, which carries the strip where no strip is drawn
// (variant D, adaptive, 2026-12-15): quiet while all is well, loud when the
// tower will fall before the reset.
//
//   ♥ 62% · 🛡 warm · week 72%
//   ⚠ TOWER FALLS IN ~40M · 38% left · reset 16:30 · week 41%
//   💥 KNOCKED OUT · refills 16:30

import type { Blow, Learn, Life, Rate, Shield } from '../types'

import { fmtLeft, forecastOf } from './forecast'
import { fmtClock } from './format'
import { hpOf } from './rate'
import { isHolding } from './shield'

export function statusLine(d: {
  rate: Rate | null
  learn: Learn
  last: Blow | undefined
  shield: Shield | null
  life: Life
  now: number
  week?: Rate | null
}): string {
  const refills = d.rate?.resetsAt ? ` · refills ${fmtClock(d.rate.resetsAt)}` : ''
  const week = d.week ? ` · week ${Math.round(Math.max(0, 100 - d.week.percent))}%` : ''
  if (d.life.mode === 'resting') return `🪦 RESTING${refills}`
  if (d.life.mode === 'ko') return `💥 KNOCKED OUT${refills}`
  const hp = hpOf(d.rate)
  if (hp === null) return `♥ no reading yet · 🛡 ${d.shield && isHolding(d.shield, d.now) ? 'warm' : 'cold'}${week}`
  const f = forecastOf(d.rate, d.now)
  if (f.kind === 'falls') {
    const reset = d.rate?.resetsAt ? ` · reset ${fmtClock(d.rate.resetsAt)}` : ''
    return `⚠ TOWER FALLS IN ~${fmtLeft(f.inMs)} · ${Math.round(hp)}% left${reset}${week}`
  }
  return `♥ ${Math.round(hp)}% · 🛡 ${d.shield && isHolding(d.shield, d.now) ? 'warm' : 'cold'}${week}`
}
