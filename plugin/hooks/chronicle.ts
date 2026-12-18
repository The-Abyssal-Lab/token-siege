// The Chronicle: the long history, one entry per day for 8 weeks, kept in
// $.store across sessions. Numbers only, never a prompt's text: each prompt
// adds its tokens, its monster, its rough-prompt verdict (the local check,
// reprompt.ts), and its project folder's and model's names. Pure.

import type { Chronicle, ChronicleDay } from '../types'

import { MONSTERS } from './monsters'

export type { Chronicle, ChronicleDay }

/** $.store key. */
export const STORE_CHRONICLE = 'token-siege.chronicle'
/** Days kept, the newest last. */
export const CHRONICLE_DAYS = 56
/** A heavy prompt (a skeleton king or worse) and a horror (200k and up). */
export const HEAVY_TOKENS = 100_000
export const HORROR_TOKENS = 200_000
/** Rows the project and model cards show; the rest fold into "others". */
export const SHARE_ROWS = 3

export const emptyChronicle = (): Chronicle => ({ days: [] })

/** "2026-12-15", local time. */
export function dayKey(at: number): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const blankDay = (day: string): ChronicleDay => ({
  day,
  prompts: 0,
  real: 0,
  blocked: 0,
  heavy: 0,
  horrors: 0,
  vague: 0,
  mixed: 0,
  knockouts: 0,
  monsters: {},
  projects: {},
  models: {},
})

/** The chronicle with `at`'s day changed by `change`, oldest days dropped. */
function onDay(c: Chronicle, at: number, change: (d: ChronicleDay) => ChronicleDay): Chronicle {
  const key = dayKey(at)
  const had = c.days.find(d => d.day === key)
  const others = c.days.filter(d => d.day !== key)
  const days = [...others, change(had ?? blankDay(key))].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-CHRONICLE_DAYS)
  return { ...c, days }
}

const plus = (m: Record<string, number>, k: string | undefined, n: number) => (k ? { ...m, [k]: (m[k] ?? 0) + n } : m)

/** "claude-opus-5-5" → "Opus", "claude-haiku-4-5-20251001" → "Haiku"; else the name as given. */
export function modelName(model: string | undefined): string | undefined {
  if (!model) return undefined
  const m = /(opus|sonnet|haiku|fable)/i.exec(model)
  return m ? m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1).toLowerCase() : model
}

/** The last part of a folder path: the project's name. */
export function projectName(root: string | null | undefined): string | undefined {
  if (!root) return undefined
  const parts = root.split(/[\\/]+/).filter(Boolean)
  return parts[parts.length - 1]
}

export type ChronicleBlow = {
  at: number
  real: number
  blocked: number
  rough: 'vague' | 'mixed' | null
  project?: string
  model?: string
}

export function addBlow(c: Chronicle, b: ChronicleBlow): Chronicle {
  const monster = [...MONSTERS].reverse().find(m => b.real >= m.from)!.id
  return onDay(c, b.at, d => ({
    ...d,
    prompts: d.prompts + 1,
    real: d.real + b.real,
    blocked: d.blocked + b.blocked,
    heavy: d.heavy + (b.real >= HEAVY_TOKENS ? 1 : 0),
    horrors: d.horrors + (b.real >= HORROR_TOKENS ? 1 : 0),
    vague: d.vague + (b.rough === 'vague' ? 1 : 0),
    mixed: d.mixed + (b.rough === 'mixed' ? 1 : 0),
    monsters: plus(d.monsters, monster, 1),
    projects: plus(d.projects, b.project, b.real),
    models: plus(d.models, modelName(b.model), b.real),
  }))
}

export function addKnockout(c: Chronicle, at: number): Chronicle {
  return { ...onDay(c, at, d => ({ ...d, knockouts: d.knockouts + 1 })), lastKnockoutAt: at }
}

/** Find my patterns ran: the habits card compares against this day from now on. */
export function markPatterns(c: Chronicle, at: number): Chronicle {
  return { ...c, patternsAt: at }
}

export function isChronicle(v: unknown): v is Chronicle {
  return typeof v === 'object' && v !== null && Array.isArray((v as Chronicle).days)
}

// ---------------------------------------------------------------- the pane's reading

export type Span = { prompts: number; real: number; blocked: number; knockouts: number; heavy: number; horrors: number; vague: number; mixed: number }

export type Habit = { name: string; before: number; after: number }

export type ChronicleView = {
  /** False until the first prompt is recorded. */
  hasData: boolean
  week: Span
  lastWeek: Span
  /** This week's real tokens against last week's, in %, when last week had any. */
  change?: number
  /** Of everything read (real + blocked), the share the shield blocked, in %. */
  shieldShare?: number
  /** The heaviest day of the last 7. */
  heaviest?: { day: string; real: number; horrors: number }
  lastKnockoutAt?: number
  /** The last 14 days, oldest first: real tokens and the day's first letter. */
  bars: { day: string; letter: string; real: number; isThisWeek: boolean; isToday: boolean }[]
  projects: [string, number][]
  models: [string, number][]
  habits: Habit[]
  /** When Find my patterns last ran, if it did. */
  patternsAt?: number
}

const DAY_MS = 24 * 60 * 60 * 1000

function spanOf(days: readonly ChronicleDay[]): Span {
  const s: Span = { prompts: 0, real: 0, blocked: 0, knockouts: 0, heavy: 0, horrors: 0, vague: 0, mixed: 0 }
  for (const d of days) for (const k of Object.keys(s) as (keyof Span)[]) s[k] += d[k]
  return s
}

/** A record's names by their summed tokens, the biggest first, past `rows` folded into "others". */
function sharesOf(days: readonly ChronicleDay[], pick: (d: ChronicleDay) => Record<string, number>, rows = SHARE_ROWS): [string, number][] {
  const sum: Record<string, number> = {}
  for (const d of days) for (const [k, n] of Object.entries(pick(d))) sum[k] = (sum[k] ?? 0) + n
  const all = Object.entries(sum).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  if (all.length <= rows) return all
  const rest = all.slice(rows).reduce((t, [, n]) => t + n, 0)
  return [...all.slice(0, rows), ['others', rest]]
}

/** The pane's figures: this week is today and the 6 days before; last week the 7 before that. */
export function chronicleView(c: Chronicle, now: number): ChronicleView {
  const keys = Array.from({ length: 14 }, (_, i) => dayKey(now - (13 - i) * DAY_MS))
  const byKey = new Map(c.days.map(d => [d.day, d]))
  const thisWeek = keys.slice(7).flatMap(k => byKey.get(k) ?? [])
  const prevWeek = keys.slice(0, 7).flatMap(k => byKey.get(k) ?? [])
  const week = spanOf(thisWeek)
  const lastWeek = spanOf(prevWeek)
  const heaviestDay = [...thisWeek].sort((a, b) => b.real - a.real)[0]
  const read = week.real + week.blocked
  const today = keys[13]!
  return {
    hasData: c.days.some(d => d.prompts > 0),
    week,
    lastWeek,
    change: lastWeek.real > 0 ? Math.round(((week.real - lastWeek.real) / lastWeek.real) * 100) : undefined,
    shieldShare: read > 0 ? Math.round((week.blocked / read) * 100) : undefined,
    heaviest: heaviestDay && heaviestDay.real > 0 ? { day: heaviestDay.day, real: heaviestDay.real, horrors: heaviestDay.horrors } : undefined,
    lastKnockoutAt: c.lastKnockoutAt,
    bars: keys.map((k, i) => ({
      day: k,
      letter: 'SMTWTFS'[new Date(`${k}T12:00:00`).getDay()]!,
      real: byKey.get(k)?.real ?? 0,
      isThisWeek: i >= 7,
      isToday: k === today,
    })),
    projects: sharesOf(thisWeek, d => d.projects),
    models: sharesOf(thisWeek, d => d.models),
    habits: [
      { name: 'MANY TASKS IN ONE', before: lastWeek.mixed, after: week.mixed },
      { name: 'VAGUE ASKS', before: lastWeek.vague, after: week.vague },
      { name: 'PROMPTS OVER 100K', before: lastWeek.heavy, after: week.heavy },
    ],
    patternsAt: c.patternsAt,
  }
}
