// Look ahead: when the tower falls at this window's pace, and the weekly
// siege. Pure. The pace is the window's own average (percent used over the
// time since the window opened), never a guess about prompts to come.

import type { Outlook, Rate } from '../types'

export type { Outlook }

/** How long the 5-hour window lasts. */
export const WINDOW_MS = 5 * 60 * 60 * 1000
/** Too early to tell: less than this much of the window has run, or used. */
export const FORECAST_MIN_MS = 15 * 60 * 1000
export const FORECAST_MIN_PERCENT = 2
/** A fall closer than this to the reset is still a fall, but a near one. */
export const FORECAST_NEAR_MS = 30 * 60 * 1000

export type Forecast =
  /** No reading, no reset time, or too little of the window to judge. */
  | { kind: 'unknown' }
  /** At this pace, the window lasts until it resets, with `leftAtReset` percent to spare. */
  | { kind: 'holds'; resetsAt: number; leftAtReset: number }
  /** At this pace, the tower falls `inMs` from now, before the reset. */
  | { kind: 'falls'; at: number; inMs: number; resetsAt: number; isNear: boolean }
  /** Already spent. */
  | { kind: 'down' }

/** When the window falls at its own average pace so far. */
export function forecastOf(rate: Rate | null, now: number): Forecast {
  if (rate === null || !rate.resetsAt) return { kind: 'unknown' }
  if (rate.percent >= 100) return { kind: 'down' }
  const resetsAt = Date.parse(rate.resetsAt)
  if (!Number.isFinite(resetsAt) || resetsAt <= now) return { kind: 'unknown' }
  const elapsed = now - (resetsAt - WINDOW_MS)
  if (elapsed < FORECAST_MIN_MS || rate.percent < FORECAST_MIN_PERCENT) return { kind: 'unknown' }
  const perMs = rate.percent / elapsed
  const inMs = (100 - rate.percent) / perMs
  const at = now + inMs
  if (at >= resetsAt) return { kind: 'holds', resetsAt, leftAtReset: Math.max(0, 100 - rate.percent - perMs * (resetsAt - now)) }
  return { kind: 'falls', at, inMs, resetsAt, isNear: resetsAt - at < FORECAST_NEAR_MS }
}

/** "1H 40M", "25M": short, for the strip and the status line. */
export function fmtLeft(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000))
  if (min < 60) return `${min}M`
  return `${Math.floor(min / 60)}H ${String(min % 60).padStart(2, '0')}M`
}

/** One line for the status line and the Tower sheet. */
export function forecastText(f: Forecast): string | undefined {
  if (f.kind === 'holds') return 'holds until the reset at this pace'
  if (f.kind === 'falls') return `falls in ~${fmtLeft(f.inMs).toLowerCase()} at this pace`
  return undefined
}

/** The 7-day window, when the last response reported one. */
export function weekOf(rateLimits: readonly { kind: string; percentUsed: number; resetsAt?: string }[]): Rate | null {
  const w = rateLimits.find(r => r.kind === 'seven_day')
  return w ? { percent: w.percentUsed, resetsAt: w.resetsAt } : null
}

/**
 * What the strip draws from the forecast and the week, coarse on purpose: the
 * bars layer reloads only when one of these changes. Minutes to the fall are
 * exact under an hour, else to the nearest 5.
 */
export function outlookOf(rate: Rate | null, week: Rate | null, now: number): Outlook {
  const f = forecastOf(rate, now)
  const out: Outlook = {}
  if (f.kind === 'falls') {
    const min = Math.max(1, Math.round(f.inMs / 60000))
    out.fallsInMin = min < 60 ? min : Math.round(min / 5) * 5
  }
  if (week !== null) out.weekLeft = Math.round(Math.min(100, Math.max(0, 100 - week.percent)))
  return out
}

export function isSameOutlook(a: Outlook, b: Outlook): boolean {
  return a.fallsInMin === b.fallsInMin && a.weekLeft === b.weekLeft
}

/** "1H 40M" from whole minutes, for the strip's banner. */
export const fmtMin = (min: number) => fmtLeft(min * 60000)
