// The Tower Sheet's tower picture, pure crisp vector pixels, still (no
// animation), ids prefixed "tl-" so they never meet the strip's: the tower,
// big and bare, no scene and nothing around it, only context rot as a blight
// on its stones with a crack per compaction (see ward-art.ts). Its damage
// stage follows the reserve, as on the strip. The sheet's bars, words and
// buttons are in pixel-ui.ts.

import type { Life } from '../types'

import type { Damage } from './rate'
import { towerArtOf } from './tower'
import { blightSvg, cracksSvg, type RotLook } from './ward-art'

export type TowerLogArt = {
  damage: Damage
  life: Life
  rot: RotLook
}

/** Art pixels around the tower, so its edge never touches the picture's. */
const PAD = 2
/** How many screen pixels one art pixel is drawn at. */
const ZOOM = 6

/** The tower alone, big: its picture, then the blight and cracks on its own stones only. */
export function towerLogSvg(view: TowerLogArt): string {
  const art = towerArtOf(view.life.mode === 'resting' ? 'down' : view.damage)
  // Each stage is cropped to its own height: a ruin leaves no empty sky above it.
  // The widest stage sets the width, so the picture keeps one scale.
  const w = Math.ceil(Math.max(towerArtOf(1).w, art.w)) + PAD * 2
  const h = Math.ceil(art.h) + PAD * 2
  const foot = h - PAD
  const x = (w - art.w) / 2
  const top = foot - art.h
  const image = `<g id="tl-art" transform="translate(${x} ${top}) scale(${art.scale})">${art.paths}</g>`
  const stones = { x0: 0, width: w, top, h: art.h, foot }
  const onStones = blightSvg(view.rot, stones) + cracksSvg(view.rot.cracks, w / 2, stones)
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w * ZOOM}" height="${h * ZOOM}" viewBox="0 0 ${w} ${h}" ` +
    `shape-rendering="crispEdges">` +
    // The tower's pixels, embedded once: drawn, and as the mask that keeps
    // the blight on its stones.
    `<defs>${image}<mask id="tl-mask" style="mask-type:alpha"><use href="#tl-art"/></mask></defs>` +
    `<use href="#tl-art"/>` +
    (onStones ? `<g mask="url(#tl-mask)">${onStones}</g>` : '') +
    `</svg>`
  )
}

/** What a reader hears for the picture. */
export function towerLogAlt(reserve: string, ward: string, rot: string): string {
  return `Tower: 5-hour reserve ${reserve}, cache ward ${ward}, context ${rot}.`
}
