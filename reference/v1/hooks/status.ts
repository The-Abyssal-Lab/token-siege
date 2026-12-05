// The terminal's status line, which carries the strip where no strip is drawn:
// `♥ ~42.3M / 70.0M tok · resets 14:05 · 👾 Dragon -120k tok · 🛡 busts 14:32`

import type { Blow, Learn, Life, Rate, Shield } from '../types'

import { fmtClock, fmtTok } from './format'
import { monsterById } from './monsters'
import { healthText, resetText } from './rate'
import { bustAt, isHolding } from './shield'

export function statusLine(d: {
  rate: Rate | null
  learn: Learn
  last: Blow | undefined
  shield: Shield | null
  life: Life
  now: number
}): string {
  const parts: string[] = []
  if (d.life.mode === 'resting') parts.push('🪦 resting')
  else if (d.life.mode === 'ko') parts.push('💥 KNOCKED OUT')
  else if (d.life.mode === 'potion') parts.push('🧪 on a potion')
  parts.push(`♥ ${healthText(d.rate, d.learn)}`)
  const reset = resetText(d.rate)
  if (reset) parts.push(reset)
  if (d.last) parts.push(`👾 ${monsterById(d.last.monster).name} -${fmtTok(d.last.real)} tok`)
  parts.push(d.shield && isHolding(d.shield, d.now) ? `🛡 busts ${fmtClock(bustAt(d.shield))}` : '🛡 down')
  return parts.join(' · ')
}
