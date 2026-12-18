// The three readings as drawn on a tower, shared by the strip and the Tower
// log so both read the same way:
// - the 5-hour reserve, a pink pixel oval close around the tower, lit
//   clockwise from the top for the share left;
// - the ward, a cyan pixel oval just outside the reserve ring: lit from the
//   foot up for the pips left while WARM, dim and broken when COLD;
// - context rot, a dark blight climbing the tower's own stones from its foot,
//   as high as the context is full, with a crack per compaction.
// Pure, crisp vector pixels, still (no animation). The callers mask the
// blight and cracks to the tower's own pixels.

import type { RotStage } from './rot'
import { SHIELD_STEPS } from './shield'

export type WardLook = { isWarm: boolean; pips: number }
export type RotLook = { stage: RotStage; height: number; cracks: number }

const WARD_LIT = '#5fd3dc'
const WARD_CAP = '#b4f2f5'
const WARD_DIM = '#2f5960'
const BLIGHT = ['#0f1a14', '#1f3a2a', '#3e5f2a'] as const
const BLIGHT_TIP = '#7a9a3a'
/** Once rotten, the blight turns toxic: brighter greens and lime tips, so the worst stage reads at a glance. */
const ROTTEN = ['#2a4a1e', '#4f7f2a', '#8fbf3a'] as const
const ROTTEN_TIP = '#c8f060'
const CRACK = '#0a0612'

const px = (x: number, y: number, fill: string) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`

const RING_LIT = '#f18acb'
const RING_LIT_2 = '#d65ca9'
const RING_SPENT = '#44245f'

/** Where the reserve ring stands, in the caller's art pixels. */
export type RingBox = { cx: number; cy: number; rx: number; ry: number; foot: number }

type Points = readonly (readonly [number, number])[]

const boxKey = (b: RingBox) => `${b.cx},${b.cy},${b.rx},${b.ry},${b.foot}`

/** Ring pixels per box: the boxes are fixed, so each is traced only once. */
const ringCache = new Map<string, Points>()
/** The same pixels ordered from the foot up, for the ward. */
const wardCache = new Map<string, Points>()

/** The ring's pixels, clockwise from the top, above the foot, without repeats. */
function ringPoints(b: RingBox): Points {
  const key = boxKey(b)
  const cached = ringCache.get(key)
  if (cached) return cached
  const seen = new Set<string>()
  const out: [number, number][] = []
  for (let i = 0; i < 400; i++) {
    const t = (i / 400) * 2 * Math.PI
    const x = Math.round(b.cx + b.rx * Math.sin(t) - 0.5)
    const y = Math.round(b.cy - b.ry * Math.cos(t))
    const k = `${x},${y}`
    if (y >= b.foot || seen.has(k)) continue
    seen.add(k)
    out.push([x, y])
  }
  ringCache.set(key, out)
  return out
}

/** The ring's pixels from the foot up, both sides together. */
function wardPoints(b: RingBox): Points {
  const key = boxKey(b)
  const cached = wardCache.get(key)
  if (cached) return cached
  const out = ringPoints(b)
    .map((p, i) => ({ p, i }))
    .sort((a, c) => c.p[1] - a.p[1] || a.i - c.i)
    .map(o => o.p)
  wardCache.set(key, out)
  return out
}

/**
 * The 5-hour reserve: a pink pixel oval around the tower, lit clockwise from
 * the top for the share left, the spent share dim. All dim before the first
 * reading (`left` null). It is what is left, never damage taken.
 */
export function reserveRingSvg(left: number | null, b: RingBox): string {
  const pts = ringPoints(b)
  const lit = left === null ? 0 : Math.round((pts.length * Math.max(0, Math.min(100, left))) / 100)
  return `<g>${pts
    .map(([x, y], i) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${i < lit ? (i % 6 === 0 ? RING_LIT_2 : RING_LIT) : RING_SPENT}"/>`)
    .join('')}</g>`
}

/**
 * The cache ward: a cyan pixel oval just outside the reserve ring. While
 * WARM it is lit from the foot up, both sides together, for the pips left,
 * the faded part dim, with a faint glow inside. When COLD it is all dim and
 * broken: every 4th pixel missing.
 */
export function wardSvg(w: WardLook, b: RingBox): string {
  const pts = wardPoints(b)
  const lit = w.isWarm ? Math.round((pts.length * Math.max(0, Math.min(SHIELD_STEPS, w.pips))) / SHIELD_STEPS) : 0
  const pixels = pts
    .map(([x, y], i) => {
      if (!w.isWarm && i % 4 === 3) return ''
      const fill = i < lit ? (i % 7 === 0 ? WARD_CAP : WARD_LIT) : WARD_DIM
      return `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`
    })
    .join('')
  const glow = w.isWarm ? `<ellipse cx="${b.cx}" cy="${b.cy}" rx="${b.rx}" ry="${b.ry}" fill="${WARD_LIT}" fill-opacity="0.08"/>` : ''
  return `<g${w.isWarm ? '' : ' opacity="0.8"'}>${glow}${pixels}</g>`
}

/** 0 to 2: a fixed, uneven edge, so the blight's top reads as creeping. */
const jag = (i: number) => ((i * 37 + 11) % 7) % 3

/** Where the tower's picture stands, in the caller's art pixels. */
export type StoneBox = { x0: number; width: number; top: number; h: number; foot: number }

/** The blight, from the foot up, across the box; the caller masks it to the stones. */
export function blightSvg(r: RotLook, s: StoneBox): string {
  if (r.height <= 0) return ''
  const top = s.foot - (s.h * r.height) / 100
  const isRotten = r.stage === 'rotten'
  const body = isRotten ? ROTTEN : BLIGHT
  const tip = isRotten ? ROTTEN_TIP : BLIGHT_TIP
  let out = ''
  for (let i = 0; i < s.width; i++) {
    const x = s.x0 + i
    const y = Math.max(s.top, Math.round(top - jag(x)))
    const h = s.foot - y
    if (h <= 0) continue
    // Darkest at the foot, lighter towards the creeping edge.
    out += `<rect x="${x}" y="${y}" width="1" height="${h}" fill="${body[1]}"/>`
    out += `<rect x="${x}" y="${Math.round(y + h / 2)}" width="1" height="${Math.ceil(h / 2)}" fill="${body[0]}"/>`
    if (x % 2 === 0) out += px(x, y, tip)
    else if (h > 2) out += px(x, y + 1, body[2])
  }
  // Mostly opaque once it rots, so the stage reads beyond the colour.
  const opacity = r.stage === 'fresh' ? 0.55 : r.stage === 'hazy' ? 0.7 : isRotten ? 0.9 : 0.85
  return `<g opacity="${opacity}">${out}</g>`
}

/** One jagged crack per compaction, at fixed places on the stones, around the middle `cx`. */
export function cracksSvg(n: number, cx: number, s: StoneBox): string {
  const spots: [number, number][] = [
    [-5, 0.35],
    [4, 0.55],
    [-2, 0.7],
    [2, 0.25],
  ]
  return spots
    .slice(0, n)
    .map(([dx, at]) => {
      const x = Math.round(cx + dx)
      const y = Math.round(s.top + s.h * at)
      return `<path d="M${x} ${y}h1v1h1v1h-1v1h1v2h-1v-1h-1v-1h1v-1h-1z" fill="${CRACK}"/>`
    })
    .join('')
}
