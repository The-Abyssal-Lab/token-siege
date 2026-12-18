// Small text helpers shared by the strip, the status line and the panes.

/** 950, 9k, 120k, 1.8M. */
export function fmtTok(n: number): string {
  const abs = Math.abs(n)
  if (abs < 1000) return String(Math.round(n))
  if (abs < 999_500) return `${Math.round(n / 1000)}k`
  return `${(n / 1_000_000).toFixed(1)}M`
}

/** 14:05, local time, from milliseconds or an ISO instant. */
export function fmtClock(at: number | string): string {
  const d = new Date(at)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

/** 8 SEC, 2 MIN 14 SEC, 1 H 05 MIN. Units are spelled out: the pixel font draws S and 5 alike. */
export function fmtDuration(ms: number): string {
  const sec = Math.max(1, Math.round(ms / 1000))
  if (sec < 60) return `${sec} SEC`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} MIN ${String(sec % 60).padStart(2, '0')} SEC`
  return `${Math.floor(min / 60)} H ${String(min % 60).padStart(2, '0')} MIN`
}

/** The first `max` characters of a prompt, on one line, with an ellipsis. */
export function clip(text: string, max: number): string {
  const one = text.replace(/\s+/g, ' ').trim()
  return one.length <= max ? one : `${one.slice(0, max - 1).trimEnd()}…`
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n))
}

/** Rounded to a tenth, as the life bar follows the window. */
export function tenth(n: number): number {
  return Math.round(n * 10) / 10
}
