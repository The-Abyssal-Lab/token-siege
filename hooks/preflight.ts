// "Prepare for attack": short, actionable advice before the next prompt, made
// locally from what the game already tracks (no AI, no tokens). Pure.
//
// - Context: how full it is and what to do; a fresh-session recommendation is
//   folded in here, and only when it changes what to do.
// - Cache: only once the game has seen the cache (a reading to go on), and
//   never as a promise: a prompt "may" reuse it.
// - Pattern: over the last prompts on record, with the sample size and one
//   takeaway; never more than that many prompts can show.
// - Reserve: only when it runs low.
// - Rules: the instruction files read with every prompt, Healthy / Needs
//   attention / Missing (rules.ts); only when the context breakdown listed them.

import type { AdviceLine, AiRead, Plan, Ctx, Rate, Shield, Trail } from '../types'

// Declared in the contract (types/index.d.ts), re-exported for the hooks.
export type { AdviceLine, AiRead, Plan }

import { fmtClock, fmtTok } from './format'
import { hpOf } from './rate'
import { rotStage } from './rot'
import type { RulesCheck } from './rules'
import { bustAt, isHolding, WARM_MIN_CONTEXT } from './shield'

/** One past prompt, as numbers only: never its text. Kept across sessions. */
export type PromptStat = {
  /** $.clock.now() milliseconds when it landed. */
  at: number
  /** Real tokens: uncached input + output + cache writes. */
  real: number
  /** Characters the prompt was typed in. */
  chars: number
  /** Read, Grep and Glob calls: how widely it searched. */
  reads: number
  /** Subagents it started. */
  agents: number
  /** Tokens of skills it loaded, roughly. */
  skillTokens: number
  /** Context tokens when it started. */
  contextAtStart?: number
  /** Real tokens its subagents spent, when that was kept. */
  agentReal?: number
}

/** How many past prompts the history keeps, and the fewest a pattern needs. */
export const HISTORY_SIZE = 30
export const PATTERN_MIN = 5

export function statOf(blow: { at: number; real: number; text: string; trail: Trail }, chars = blow.text.length): PromptStat {
  const t = blow.trail
  const reads = (t.tools.Read ?? 0) + (t.tools.Grep ?? 0) + (t.tools.Glob ?? 0)
  return {
    at: blow.at,
    real: blow.real,
    chars,
    reads,
    agents: t.agents,
    skillTokens: t.skills.reduce((sum, s) => sum + s.tokens, 0),
    contextAtStart: t.contextAtStart,
    agentReal: t.agentReal,
  }
}

/** The newest first, at most `HISTORY_SIZE`. */
export function pushHistory(history: readonly PromptStat[], stat: PromptStat): PromptStat[] {
  return [stat, ...history].slice(0, HISTORY_SIZE)
}

export function isPromptStat(v: unknown): v is PromptStat {
  const s = v as PromptStat
  return typeof v === 'object' && v !== null && typeof s.at === 'number' && typeof s.real === 'number' && typeof s.chars === 'number'
}

// ---------------------------------------------------------------- context

const line = (label: AdviceLine['label'], state: AdviceLine['state'], word: string, fact: string, ...todo: string[]): AdviceLine => ({
  label,
  state,
  word,
  fact,
  todo,
})

export function contextLine(ctx: Ctx): AdviceLine {
  if (ctx.percent === undefined) return line('Context', 'ok', 'No reading', 'No reading yet.', 'Send a prompt: the reading comes with its answer.')
  const p = Math.round(ctx.percent)
  const n = ctx.compactions
  switch (rotStage(ctx.percent, n)) {
    case 'fresh':
      return line('Context', 'ok', 'Low', `${p}% used.`, 'Carry on: plenty of room.')
    case 'hazy':
      return n >= 2
        ? line('Context', 'watch', 'Medium', `Compacted ${n} times.`, 'Finish this task here.', 'Start the next one with /clear.')
        : line('Context', 'watch', 'Medium', `${p}% used.`, 'Fine for this task: carry on.')
    case 'rotting':
      return n >= 4
        ? line('Context', 'problem', 'High', `Compacted ${n} times.`, 'Finish this task.', 'Then start fresh with /clear.')
        : line('Context', 'problem', 'High', `${p}% used.`, 'Name only the files you need.', 'Compact before a new task.')
    case 'rotten':
      return n >= 2
        ? line('Context', 'problem', 'Very high', `${p}% used after ${n} compactions.`, 'Start fresh with /clear.', 'Compacting no longer holds it.')
        : line('Context', 'problem', 'Very high', `${p}% used.`, 'Compact now.', 'Or /clear if the task changed.')
  }
}

// ---------------------------------------------------------------- cache

/**
 * Only with a reading to go on: the game has seen a request touch the cache.
 * Warm: a prompt now may reuse it. Cold: said only over a big context, where
 * the next prompt writing it again is worth knowing; never "warm it up".
 */
export function cacheLine(shield: Shield | null, now: number, contextTokens: number | undefined): AdviceLine | null {
  if (shield === null) return null
  if (isHolding(shield, now)) {
    const min = Math.max(1, Math.round((bustAt(shield) - now) / 60_000))
    return line('Cache', 'ok', 'Warm', `~${min} min left.`, 'A prompt now may reuse the cached conversation.')
  }
  if ((contextTokens ?? 0) < WARM_MIN_CONTEXT) return null
  return line(
    'Cache',
    'watch',
    'Cold',
    `Next prompt likely rewrites ~${fmtTok(contextTokens!)} tok.`,
    'Normal after a pause: nothing to fix.',
    'Group your next asks into one prompt.',
  )
}

// ---------------------------------------------------------------- pattern

/** A heavy prompt costs over this many times the median. */
const HEAVY_TIMES = 3

type Trait = { test: (s: PromptStat) => boolean; had: string; tip: string }

/** The habits a heavy prompt can share, each with one thing to try. */
const TRAITS: Trait[] = [
  { test: s => s.reads >= 15, had: 'read 15+ files', tip: 'name the files you want' },
  { test: s => s.agents > 0, had: 'started subagents', tip: 'ask for a direct answer when no wide search is needed' },
  { test: s => s.skillTokens >= 5_000, had: 'loaded big skills', tip: 'keep skill-heavy work to its own prompts' },
  { test: s => (s.contextAtStart ?? 0) >= 100_000, had: 'started on a 100k+ context', tip: 'compact or /clear between tasks' },
  { test: s => s.chars < 60, had: 'were short, open-ended prompts', tip: 'add the scope: files, goal, when it is done' },
]

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

/**
 * Which of the last prompts cost over 3x the usual, and the one habit most of
 * them share that the others mostly don't. Always with its sample size.
 */
export function patternLine(history: readonly PromptStat[]): AdviceLine {
  const n = history.length
  if (n < PATTERN_MIN) {
    return line('Pattern', 'ok', 'Too early', `${n} prompt${n === 1 ? '' : 's'} on record.`, `Keep going: a pattern needs ${PATTERN_MIN}.`)
  }
  const usual = median(history.map(s => s.real))
  const heavy = history.filter(s => s.real > usual * HEAVY_TIMES)
  const rest = history.filter(s => s.real <= usual * HEAVY_TIMES)
  const k = heavy.length
  const word = `${k} of ${n}`
  if (k === 0) return line('Pattern', 'ok', word, `None of your last ${n} cost over ${HEAVY_TIMES}× your usual.`, `Carry on: steady at ~${fmtTok(usual)} tok a prompt.`)
  const share = (group: PromptStat[], t: Trait) => (group.length ? group.filter(t.test).length / group.length : 0)
  const best = TRAITS.map(t => ({ t, h: share(heavy, t), lift: share(heavy, t) - share(rest, t) }))
    .filter(x => x.h >= 0.5 && x.lift >= 0.25)
    .sort((a, b) => b.lift - a.lift)[0]
  const lead = `of your last ${n} cost over ${HEAVY_TIMES}× your usual`
  if (!best) return line('Pattern', 'watch', word, `${k} ${lead}.`, 'No one habit stands out in so few.', 'Give each prompt its scope: files, goal, done when.')
  const who = k === 1 ? 'It' : 'Most'
  return line('Pattern', 'problem', word, `${k} ${lead}. ${who} ${best.t.had}.`, cap(`${best.t.tip}.`), `A hint from ${n} prompts, not proof.`)
}

// ---------------------------------------------------------------- reserve

/** Under this much of the window left, the reserve gets a line. */
export const RESERVE_LOW = 25

export function reserveLine(rate: Rate | null): AdviceLine | null {
  const hp = hpOf(rate)
  if (hp === null || hp >= RESERVE_LOW) return null
  const reset = rate?.resetsAt ? `Refills at ${fmtClock(rate.resetsAt)}.` : 'Refills at the reset.'
  return line('Reserve', 'problem', `${Math.round(hp)}% left`, reset, 'Keep prompts small.', 'Save big tasks for after the refill.')
}

// ---------------------------------------------------------------- rules

const RULES_STATE: Record<RulesCheck['status'], AdviceLine['state']> = { healthy: 'ok', attention: 'watch', missing: 'problem' }

/** The rules check as an advice line, or none when the files could not be listed. */
export function rulesLine(check: RulesCheck | null | undefined): AdviceLine | null {
  return check ? line('Rules', RULES_STATE[check.status], check.word, check.fact, ...check.todo) : null
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// ---------------------------------------------------------------- the plan

export function preparePlan(d: {
  ctx: Ctx
  shield: Shield | null
  rate: Rate | null
  history: readonly PromptStat[]
  now: number
  /** The instruction files' readiness (rules.ts), when they could be listed. */
  rules?: RulesCheck | null
}): Plan {
  const lines = [
    contextLine(d.ctx),
    cacheLine(d.shield, d.now, d.ctx.tokens),
    patternLine(d.history),
    reserveLine(d.rate),
    rulesLine(d.rules),
  ].filter((l): l is AdviceLine => l !== null)
  return { lines, sample: d.history.length, source: 'local', at: d.now }
}

// ---------------------------------------------------------------- AI deeper read (optional)
// Only when the person asks, after the sheet showed it uses AI and roughly
// what it costs. It sends the history's numbers and the plan's own lines,
// never a prompt's text.

export const AI_MODEL = 'haiku'
/** The longest answer it may write. */
export const AI_MAX_TOKENS = 250
/**
 * Input the engine adds around the request (its identity block), a guess on
 * the high side, so the estimate shown first is not an undercount.
 */
const AI_OVERHEAD_TOKENS = 1_000

export const AI_SYSTEM =
  'You help a Claude Code user spend fewer tokens. You get numbers about their recent prompts (never the prompts themselves) ' +
  'and a short local check. "Real tokens" are uncached input + output + cache writes. Find one pattern that the numbers support ' +
  'and say what to do differently next time. Do not overstate what a small sample shows, and never promise savings or a warm ' +
  'cache. At most three sentences, plain words, no markdown, no lists.'

/** One row per past prompt, numbers only: "1. 64k real, 2,300 chars, 18 reads, 0 subagents, skills 0, context 92k". */
export function aiPrompt(history: readonly PromptStat[], plan: Plan): string {
  const rows = history.map(
    (s, i) =>
      `${i + 1}. ${fmtTok(s.real)} real, ${s.chars} chars, ${s.reads} reads, ${s.agents} subagents, skills ${fmtTok(s.skillTokens)}` +
      (s.contextAtStart !== undefined ? `, context ${fmtTok(s.contextAtStart)}` : ''),
  )
  return [
    `The last ${history.length} prompts, newest first:`,
    ...rows,
    '',
    'The local check said:',
    ...plan.lines.map(l => `${l.label}: ${l.word} — ${l.fact} ${l.todo.join(' ')}`),
    '',
    'What is the one most useful pattern here, and what should they try?',
  ].join('\n')
}

/** Roughly how many tokens the call will use, rounded up to the next 500: said before it runs. */
export function aiEstimate(prompt: string): number {
  const input = Math.ceil((AI_SYSTEM.length + prompt.length) / 4) + AI_OVERHEAD_TOKENS
  return Math.ceil((input + AI_MAX_TOKENS) / 500) * 500
}

