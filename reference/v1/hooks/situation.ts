// "My take": a short first-person read of the whole situation for the top
// of the Tower pane. It weighs the window, the context, the cache and the
// session together and ends on one call. Written by rules, so it costs no
// tokens.

import type { Blow, Ctx, Life, Rate, Shield, Totals } from '../types'

import { fmtClock, fmtTok } from './format'
import { monsterById } from './monsters'
import { hpOf } from './rate'
import { rotStage } from './rot'
import { bustAt, isHolding } from './shield'

export type Situation = {
  rate: Rate | null
  life: Life
  context: Ctx
  shield: Shield | null
  totals: Totals
  blows: readonly Blow[]
  now: number
}

/** A prompt count past which the session reads as a long one. */
export const LONG_SESSION = 25
/** A blow this heavy gets a mention. */
export const HEAVY_BLOW = 90_000

export function situationThought(s: Situation): string {
  const until = s.rate?.resetsAt ? ` until ${fmtClock(s.rate.resetsAt)}` : ' until the reset'
  if (s.life.mode === 'resting')
    return `You're resting, and that's the smart move: nothing can hit you${until}. Use the time to plan what you'll ask next, so the fresh window goes further.`
  if (s.life.mode === 'ko')
    return `Your window is spent. If the work can wait, rest${until}. Drink a potion only if you really need to keep going, and keep those prompts small.`

  const hp = hpOf(s.rate)
  const stage = rotStage(s.context.percent, s.context.compactions)
  const ctxPct = s.context.percent === undefined ? '' : ` at ${Math.round(s.context.percent)}%`
  const isHeavyContext = stage === 'rotting' || stage === 'rotten'
  const holding = isHolding(s.shield, s.now)
  const isLong = s.totals.prompts >= LONG_SESSION
  const last = s.blows[0]
  const parts: string[] = []

  // The window.
  if (s.life.mode === 'potion') parts.push(`You're fighting past your limit on a potion${until}.`)
  else if (hp === null) parts.push("I haven't seen a reading of your 5-hour window yet, so I can't judge the limit.")
  else if (hp < 10) parts.push(`You're about to hit your limit: only ${hp}% of the window is left${until}.`)
  else if (hp < 25) parts.push(`You're running low, with ${hp}% of the window left${until}.`)
  else if (hp < 50) parts.push(`You've spent over half the window (${hp}% left), so it's time to pace yourself.`)
  else parts.push(`You're in good shape on the limit, with ${hp}% of the window left.`)

  // The context.
  if (stage === 'rotten')
    parts.push(`The context is rotten${ctxPct}, and that's what's making every prompt heavy: each one rereads all of it.`)
  else if (stage === 'rotting') parts.push(`The context is rotting${ctxPct}, so prompts are getting heavier.`)
  else if (stage === 'hazy') parts.push(`The context is getting hazy${ctxPct} but it's still fine.`)
  else parts.push('The context is fresh.')
  if (s.context.compactions >= 2) parts.push(`It's been compacted ${s.context.compactions} times, so a /clear would do more than another compact.`)

  // The cache.
  if (s.shield === null) parts.push('No cache is written yet.')
  else if (holding && isHeavyContext)
    parts.push(`The cache still holds until ${fmtClock(bustAt(s.shield))}, so act before then while rereading it is cheap.`)
  else if (holding) parts.push(`The cache holds until ${fmtClock(bustAt(s.shield))}, so a follow-up before then is cheap.`)
  else if (isHeavyContext) parts.push('The cache is down, so the next prompt pays full price for that whole conversation.')
  else parts.push('The cache is down, but the context is small, so it costs little.')

  // The session.
  if (isLong) parts.push(`${s.totals.prompts} prompts in, this is a long session.`)
  if (last && last.real >= HEAVY_BLOW) parts.push(`That last ${monsterById(last.monster).name} (-${fmtTok(last.real)}) was a heavy hit.`)

  parts.push(verdict(hp, s.life, stage, s.context.compactions, holding, isLong))
  return parts.join(' ')
}

function verdict(
  hp: number | null,
  life: Life,
  stage: ReturnType<typeof rotStage>,
  compactions: number,
  holding: boolean,
  isLong: boolean,
): string {
  const isLow = life.mode === 'potion' || (hp !== null && hp < 25)
  if (isLow && stage === 'rotten') return 'My call: /clear now and restart from a short note of where you are. Every prompt in this context burns what little you have left.'
  if (isLow) return 'My call: finish only what matters, keep prompts short and targeted, and stop before the window runs out.'
  if (stage === 'rotten') return compactions >= 2 ? 'My call: /clear and start fresh.' : `My call: compact now${holding ? ' while the cache holds' : ''}.`
  if (stage === 'rotting') return isLong ? 'My call: compact soon, or /clear when you switch tasks.' : 'My call: compact before the next big task.'
  if (isLong) return 'My call: keep going, but /clear when you move to a new task.'
  return 'My call: keep going.'
}
