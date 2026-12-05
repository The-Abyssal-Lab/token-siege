// A monster's portrait for the battle log, see-through around it, at a whole
// number of pixels per cell. Still, it is the first frame of its walk sheet,
// cut out of the sheet's paths (a whole sheet per row would be heavy).
// Attacking, it plays its attack sheet once, then stands still again: the
// animation is CSS inside the picture and ends, so it costs nothing after.

import { HORROR_FRAME, HORROR_SHEETS } from './abyssal-horror-art'
import { GOBLIN_FRAME, GOBLIN_SHEETS } from './goblin-art'
import type { Monster } from './monsters'
import type { PixelImg } from './pixel-ui'
import { BEE_FRAME, BEE_SHEETS } from './poison-bee-art'
import { KING_FRAME, KING_SHEETS } from './skeleton-king-art'
import { SKELETON_FRAME, SKELETON_SHEETS } from './skeleton-warrior-art'
import { SPIDER_FRAME, SPIDER_SHEETS } from './spider-art'
import { GOLEM_FRAME, GOLEM_SHEETS } from './stone-golem-art'

/** Each monster's sheets. `empty` is an attack frame (from 0) with no picture: the one before it stays. */
const ART: Record<Monster['id'], { sheet: string; attack: string; frame: number; empty?: number }> = {
  goblin: { sheet: Object.values(GOBLIN_SHEETS)[0]!, attack: GOBLIN_SHEETS.attack, frame: GOBLIN_FRAME },
  'poison-bee': { sheet: Object.values(BEE_SHEETS)[0]!, attack: BEE_SHEETS.attack, frame: BEE_FRAME },
  'skeleton-warrior': { sheet: Object.values(SKELETON_SHEETS)[0]!, attack: SKELETON_SHEETS.attack, frame: SKELETON_FRAME },
  spider: { sheet: Object.values(SPIDER_SHEETS)[0]!, attack: SPIDER_SHEETS.attack, frame: SPIDER_FRAME },
  'stone-golem': { sheet: Object.values(GOLEM_SHEETS)[0]!, attack: GOLEM_SHEETS.attack, frame: GOLEM_FRAME },
  'skeleton-king': { sheet: Object.values(KING_SHEETS)[0]!, attack: KING_SHEETS.attack, frame: KING_FRAME },
  'abyssal-horror': { sheet: Object.values(HORROR_SHEETS)[0]!, attack: HORROR_SHEETS.attack, frame: HORROR_FRAME, empty: 5 },
}

type Rect = { x: number; y: number; w: number; h: number; fill: string }

/**
 * A sheet's rectangles. Its paths are either filled squares ("m h v h z": the
 * next move starts from the square's corner) or one-row strokes ("m h": the
 * next move starts from the stroke's end).
 */
function rectsOf(sheet: string): Rect[] {
  const out: Rect[] = []
  for (const [, fill, d] of sheet.matchAll(/<path (?:fill|stroke)="([^"]+)" d="([^"]+)"/g)) {
    let x = 0
    let y = 0
    for (const m of d!.matchAll(/([Mm])(-?\d+)[ ,]?(-?\d+)h(\d+)(?:v(\d+)h-\d+z)?/g)) {
      x = m[1] === 'M' ? Number(m[2]) : x + Number(m[2])
      y = m[1] === 'M' ? Number(m[3]) : y + Number(m[3])
      const w = Number(m[4])
      const h = Number(m[5] ?? 1)
      out.push({ x, y, w, h, fill: fill! })
      if (m[5] === undefined) x += w
    }
  }
  return out
}

/** The sheet's first frame as rectangles. */
export function firstFrame(sheet: string, frame: number): Rect[] {
  return rectsOf(sheet)
    .filter(r => r.x < frame && r.y < frame)
    .map(r => ({ ...r, w: Math.min(r.w, frame - r.x), h: Math.min(r.h, frame - r.y) }))
}

/** The first row with anything in it, in each of a sheet's 8 frames (the frame's height when it is empty). */
function tops(sheet: string, frame: number): number[] {
  const out = Array.from({ length: 8 }, () => frame)
  for (const { x, y, w } of rectsOf(sheet)) {
    const row = Math.floor(y / frame) * 4
    for (let col = Math.floor(x / frame); col <= Math.floor((x + w - 1) / frame); col++) out[row + col] = Math.min(out[row + col]!, y % frame)
  }
  return out
}

/** The picture's width, in CSS pixels: the biggest frames (64 cells) are doubled in it. Its height is the standing monster's own. */
export const PORTRAIT_PX = 128
/** The most pixels per cell: the goblin and the bee (32 cells) would stand as big as the king at 4. */
const MAX_DOT = 3
/** It stands a moment, then plays its 8 attack frames at 10 FPS, as on the strip. */
const STAND_MS = 300
const FRAME_MS = 100
const ATTACK_END_MS = STAND_MS + 8 * FRAME_MS
const TOTAL_MS = ATTACK_END_MS + 100

const pc = (ms: number) => Math.round((ms / TOTAL_MS) * 10000) / 100

/**
 * Shows the standing monster, then each attack frame through a window on the
 * sheet, then the standing monster, once. The picture starts at the standing
 * monster's `top` row: a frame that reaches higher (a raised sword) is squashed
 * down to it, its feet in place, so nothing is cut.
 */
function attackCss(reach: readonly number[], frame: number, top: number, empty: number | undefined, play: number): string {
  const from = pc(STAND_MS)
  const to = pc(ATTACK_END_MS)
  const frames = Array.from({ length: 8 }, (_, i) => {
    const f = i === empty ? i - 1 : i
    const x = -(f % 4) * frame
    const row = Math.floor(f / 4)
    const squash = Math.min(1, (frame - top) / (frame - reach[f]!))
    const place =
      squash === 1
        ? `translate(${x}px,${-row * frame}px)`
        : `translate(${x}px,${frame}px) scale(1,${Math.round(squash * 1000) / 1000}) translate(0,${-(row + 1) * frame}px)`
    return `${pc(STAND_MS + i * FRAME_MS)}%{transform:${place}}`
  })
  return (
    `<style>svg{--play:${play}}.s,.a,.f{animation:s ${TOTAL_MS}ms steps(1) 1 both}.a{visibility:hidden;animation-name:a}.f{animation-name:f}` +
    `@keyframes s{0%{visibility:visible}${from}%{visibility:hidden}${to}%,100%{visibility:visible}}` +
    `@keyframes a{0%{visibility:hidden}${from}%{visibility:visible}${to}%,100%{visibility:hidden}}` +
    `@keyframes f{0%{transform:translate(0,0)}${frames.join('')}100%{transform:translate(0,0)}}` +
    `@media (prefers-reduced-motion: reduce){.s,.a,.f{animation:none}}</style>`
  )
}

/** The standing monster's paths, its top row, each attack frame's top row, where its frame goes in the picture, and the picture's height. */
type Stand = { paths: string; top: number; reach: readonly number[]; place: string; h: number }
const stands = new Map<Monster['id'], Stand>()

function stand(id: Monster['id']): Stand {
  const have = stands.get(id)
  if (have) return have
  const { sheet, attack, frame } = ART[id]
  const rects = firstFrame(sheet, frame)
  const left = Math.min(...rects.map(r => r.x))
  const right = Math.max(...rects.map(r => r.x + r.w))
  const top = Math.min(...rects.map(r => r.y))
  const dot = Math.min(MAX_DOT, Math.floor(PORTRAIT_PX / frame))
  const room = PORTRAIT_PX - frame * dot
  // Centred on the monster, but with its whole frame inside, so no swing is cut.
  const x = Math.max(0, Math.min(room, Math.round((PORTRAIT_PX - (left + right) * dot) / 2)))
  const byFill = new Map<string, string>()
  for (const r of rects) byFill.set(r.fill, (byFill.get(r.fill) ?? '') + `M${r.x} ${r.y}h${r.w}v${r.h}h-${r.w}z`)
  const made = {
    paths: [...byFill].map(([f, d]) => `<path fill="${f}" d="${d}"/>`).join(''),
    top,
    reach: tops(attack, frame),
    place: `translate(${x} ${-top * dot}) scale(${dot})`,
    h: (frame - top) * dot,
  }
  stands.set(id, made)
  return made
}

/**
 * The monster's picture. With `play` it attacks once as the picture loads.
 * Each play needs its own number: surfaces share one clock between identical
 * pictures, so the same one again would already be over.
 */
export function portrait(id: Monster['id'], play: number | null = null): PixelImg {
  const { attack, frame, empty } = ART[id]
  const { paths, top, reach, place, h } = stand(id)
  const inside =
    play === null
      ? `<g transform="${place}">${paths}</g>`
      : attackCss(reach, frame, top, empty, play) +
        `<clipPath id="frame"><rect width="${frame}" height="${frame}"/></clipPath>` +
        `<g transform="${place}"><g class="s">${paths}</g><g class="a" clip-path="url(#frame)"><g class="f">${attack}</g></g></g>`
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PORTRAIT_PX}" height="${h}" viewBox="0 0 ${PORTRAIT_PX} ${h}" shape-rendering="crispEdges">` +
    `${inside}</svg>`
  return { source, w: PORTRAIT_PX, h }
}
