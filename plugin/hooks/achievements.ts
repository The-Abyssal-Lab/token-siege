// Achievements and the tower's upgrades (variant B, torches and a wall,
// 2026-12-15): earned from the Chronicle's numbers, kept once earned (the
// Chronicle's `earned`), each one adding a cosmetic piece to the tower. Pure.

import type { Chronicle, ChronicleDay } from '../types'

import { dayKey } from './chronicle'

export type AchievementId = 'held' | 'cache' | 'lean' | 'clean'

export type Achievement = {
  id: AchievementId
  name: string
  /** How it is earned, in one short line. */
  goal: string
  /** What it adds to the tower. */
  upgrade: string
  /** The icon's colour when earned. */
  color: string
}

/** A whole 5-hour window, with prompts in it, whose reserve never fell under this. */
export const HELD_MIN_HP = 30
/** A day with at least this many prompts and this share of its reads from cache. */
export const CACHE_MIN_PROMPTS = 5
export const CACHE_SHARE = 0.8
/** 7 days with at least this many prompts and this much less than the 7 before. */
export const LEAN_MIN_PROMPTS = 5
export const LEAN_DROP = 0.2
/** Days with prompts in a row (days without any skipped) with no abyssal horror. */
export const CLEAN_DAYS = 3

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'held', name: 'HELD THE LINE', goal: `A whole 5-hour window that never fell under ${HELD_MIN_HP}%.`, upgrade: 'the left torch', color: '#f5c76b' },
  { id: 'cache', name: 'CACHE MASTER', goal: `A day of ${CACHE_MIN_PROMPTS}+ prompts with ${CACHE_SHARE * 100}% of reads from cache.`, upgrade: 'the ward stone', color: '#5fd3dc' },
  { id: 'lean', name: 'LEAN WEEK', goal: `7 days of ${LEAN_MIN_PROMPTS}+ prompts, ${LEAN_DROP * 100}% fewer tokens than the 7 before.`, upgrade: 'the stone wall', color: '#9ab84a' },
  { id: 'clean', name: 'NO HORRORS', goal: `${CLEAN_DAYS} days of prompts in a row without an abyssal horror.`, upgrade: 'the right torch', color: '#f18acb' },
]

const DAY_MS = 24 * 60 * 60 * 1000

/** Days with prompts, newest first, counted while none had a horror. */
export function cleanStreak(days: readonly ChronicleDay[]): number {
  let n = 0
  for (const d of [...days].reverse()) {
    if (d.prompts === 0) continue
    if (d.horrors > 0) break
    n++
  }
  return n
}

function sumDays(days: readonly ChronicleDay[], from: number, to: number, key: (d: ChronicleDay) => string): { prompts: number; real: number } {
  const s = { prompts: 0, real: 0 }
  for (const d of days) {
    const at = Date.parse(`${key(d)}T12:00:00`)
    if (at >= from && at < to) {
      s.prompts += d.prompts
      s.real += d.real
    }
  }
  return s
}

/** Which achievements the Chronicle's days meet now (`held` is earned at a window's end, not here). */
export function metNow(c: Chronicle, now: number): AchievementId[] {
  const met: AchievementId[] = []
  if (c.days.some(d => d.prompts >= CACHE_MIN_PROMPTS && d.blocked / Math.max(1, d.real + d.blocked) >= CACHE_SHARE)) met.push('cache')
  const end = Date.parse(`${dayKey(now)}T12:00:00`) + DAY_MS
  const week = sumDays(c.days, end - 7 * DAY_MS, end, d => d.day)
  const before = sumDays(c.days, end - 14 * DAY_MS, end - 7 * DAY_MS, d => d.day)
  if (week.prompts >= LEAN_MIN_PROMPTS && before.real > 0 && week.real <= before.real * (1 - LEAN_DROP)) met.push('lean')
  if (cleanStreak(c.days) >= CLEAN_DAYS) met.push('clean')
  return met
}

/** The Chronicle with every achievement met now marked earned, and the ones new this time. */
export function earn(c: Chronicle, ids: readonly AchievementId[], at: number): { chronicle: Chronicle; fresh: Achievement[] } {
  const had = c.earned ?? {}
  const fresh = ids.filter(id => had[id] === undefined)
  if (fresh.length === 0) return { chronicle: c, fresh: [] }
  const earned = { ...had }
  for (const id of fresh) earned[id] = at
  return { chronicle: { ...c, earned }, fresh: ACHIEVEMENTS.filter(a => fresh.includes(a.id)) }
}

// ---------------------------------------------------------------- the 5-hour window, for HELD THE LINE

/** The live window's lowest reserve and prompts, kept in the Chronicle so a restart doesn't lose it. */
export function noteWindow(c: Chronicle, resetsAt: string | undefined, hp: number | null, prompted: boolean): Chronicle {
  if (!resetsAt || hp === null) return c
  const w = c.window?.resetsAt === resetsAt ? c.window : { resetsAt, low: 100, prompts: 0 }
  const next = { resetsAt, low: Math.min(w.low, hp), prompts: w.prompts + (prompted ? 1 : 0) }
  if (c.window && next.low === c.window.low && next.prompts === c.window.prompts && next.resetsAt === c.window.resetsAt) return c
  return { ...c, window: next }
}

/** At or past the window's reset: did it hold? */
export function windowHeld(c: Chronicle, now: number): boolean {
  const w = c.window
  return !!w && Date.parse(w.resetsAt) <= now && w.prompts > 0 && w.low >= HELD_MIN_HP
}

// ---------------------------------------------------------------- the tower's upgrades

/** Each earned achievement's piece, drawn beside the tower on the strip (art pixels, 300 by 64). */
const pixels = (map: string[], pal: Record<string, string>, x0: number, y0: number) =>
  map.flatMap((r, y) => [...r].map((ch, x) => (pal[ch] ? `<rect x="${x0 + x}" y="${y0 + y}" width="1" height="1" fill="${pal[ch]}"/>` : ''))).join('')

const TORCH = ['.2.', '232', '.2.', '.1.', '.1.', '.1.']
const TORCH_PAL = { 1: '#5a3a22', 2: '#f1a33c', 3: '#ffe08a' }
const WALL = ['1111111111', '1212121212', '1111111111']
const WALL_PAL = { 1: '#2b2f5a', 2: '#4a4f8a' }
const STONE = ['.111.', '12321', '12221', '11111']
const STONE_PAL = { 1: '#2b2f5a', 2: '#3d5d75', 3: '#5fd3dc' }

/** The pieces, in the tower's box (its left edge at `x`), for the achievements earned. */
export function upgradesSvg(earned: readonly AchievementId[], x: number): string {
  const has = new Set(earned)
  return (
    (has.has('lean') ? pixels(WALL, WALL_PAL, x - 12, 54) : '') +
    (has.has('cache') ? pixels(STONE, STONE_PAL, x - 6, 53) : '') +
    (has.has('held') ? pixels(TORCH, TORCH_PAL, x + 3, 46) : '') +
    (has.has('clean') ? pixels(TORCH, TORCH_PAL, x + 20, 46) : '')
  )
}

/** "torches lit, a wall built": what the earned pieces are, for a reader. */
export function upgradesAlt(earned: readonly AchievementId[]): string {
  const pieces = ACHIEVEMENTS.filter(a => earned.includes(a.id)).map(a => a.upgrade)
  return pieces.length === 0 ? '' : ` Upgrades: ${pieces.join(', ')}.`
}

// ---------------------------------------------------------------- the shields (Chronicle pane)

const ICONS: Record<AchievementId, string[]> = {
  held: ['.........', '1...1...1', '11.111.11', '111111111', '122222221', '121212121', '122222221', '111111111', '.........'],
  cache: ['..11111..', '.1222221.', '.1233321.', '.1233321.', '.1223221.', '..12221..', '..12221..', '...121...', '....1....'],
  lean: ['......11.', '.....121.', '....1221.', '...1221..', '..1221...', '.1221....', '.121.....', '1.1......', '.........'],
  clean: ['....1....', '...121...', '..1221...', '..12321..', '.123321..', '.1233321.', '.1233321.', '..12221..', '...111...'],
}

/** A heraldic shield with the achievement's icon: lit when earned, grey while locked. */
export function shieldSvg(a: Achievement, isEarned: boolean, scale = 5): string {
  const lock = '#3a3358'
  const pal = isEarned ? { 1: '#0d0f1e', 2: a.color, 3: '#ffffff' } : { 1: '#0d0f1e', 2: lock, 3: lock }
  const w = 13
  const h = 15.5
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">` +
    `<path d="M0.5 0.5h12v8.5l-6 6l-6-6z" fill="${isEarned ? '#291b45' : '#1a1730'}" stroke="${isEarned ? '#7544a8' : lock}" stroke-width="1"/>` +
    pixels(ICONS[a.id], pal, 2, 2) +
    `</svg>`
  )
}
