// The tower: one of five static pictures (hooks/tower-art.ts), one per 20% of
// the window used, standing on the stone plain, and its knocked-out forms.

import type { Life } from '../types'

import type { Damage } from './rate'
import { W } from './sky'
import { TOWER_ART, type TowerArt } from './tower-art'
import { blightSvg, cracksSvg, type RotLook } from './ward-art'

/** The tower's box in art pixels, at the strip's right edge. Its foot is on the plain at TOWER_Y + TOWER_H. */
export const TOWER_W = 26
export const TOWER_H = 54
export const TOWER_X = W - TOWER_W - 4
export const TOWER_Y = 2

/** The picture for a damage level: stages 1 to 5, and stage 5 when down. */
export function towerArtOf(damage: Damage): TowerArt {
  const stage = damage === 'down' ? 5 : damage
  const art = TOWER_ART[stage - 1]
  // tower-art.ts is generated with all five stages; a missing one means a broken build.
  if (art === undefined) throw new Error(`tower-art.ts has no stage ${stage}: run node scripts/build-art.mjs`)
  return art
}

/** The picture, centered in the box with its foot on the plain. */
function artImage(art: TowerArt, extra = ''): string {
  const x = (TOWER_W - art.w) / 2
  const y = TOWER_H - art.h
  return `<g transform="translate(${x} ${y}) scale(${art.scale})"${extra}>${art.paths}</g>`
}

/** The stepped violet backlight, placed like the picture, drawn behind it so the outline stands off the sky. */
function backlight(art: TowerArt): string {
  const x = (TOWER_W - art.w) / 2
  const y = TOWER_H - art.h
  return `<g transform="translate(${x} ${y}) scale(${art.scale})">${art.glow}</g>`
}

/** Still puffs over the ruins, fading as they rise: no running animation. */
function smoke(art: TowerArt): string {
  const top = TOWER_H - art.h
  return [0, 1, 2]
    .map(i => `<rect x="${8 + i * 4}" y="${top - 4 - i * 6}" width="3" height="3" fill="#9a9a9a" fill-opacity="${0.6 - i * 0.18}"/>`)
    .join('')
}

/**
 * Context rot to draw on the tower (see ward-art.ts). The reserve and the
 * cache ward are the bars at the strip's top center (strip.ts), so nothing
 * stands around the tower to hide it.
 */
export type TowerMarks = { rot: RotLook }

const place = `transform="translate(${TOWER_X} ${TOWER_Y})"`

/** The picture embedded once, and the mask that keeps what is drawn through it on the tower's own pixels. */
const maskDefs = (art: TowerArt) =>
  `<defs>${artImage(art, ' id="tower-art"')}<mask id="tower-mask" style="mask-type:alpha"><use href="#tower-art"/></mask></defs>`

/**
 * The tower, placed, for a damage level and a life state, with the blight on
 * it if given. Always still: the hit flash is on a layer of its own
 * (towerHitSvg), so a blow never changes this picture.
 */
export function towerSvg(damage: Damage, life: Life, marks?: TowerMarks): string {
  const art = towerArtOf(life.mode === 'resting' ? 'down' : damage)
  if (life.mode === 'resting') return `<g ${place}>${backlight(art)}${artImage(art)}${smoke(art)}</g>`
  const stones = { x0: 0, width: TOWER_W, top: TOWER_H - art.h, h: art.h, foot: TOWER_H }
  const onStones = marks ? blightSvg(marks.rot, stones) + cracksSvg(marks.rot.cracks, TOWER_W / 2, stones) : ''
  // The picture is embedded once and used twice: drawn, and as the blight's mask.
  return (
    `<g ${place}>` +
    maskDefs(art) +
    backlight(art) +
    `<use href="#tower-art"/>` +
    (onStones ? `<g mask="url(#tower-mask)">${onStones}</g>` : '') +
    `</g>`
  )
}

/**
 * The hit's red flash, on the tower's own pixels, for the blow's layer: the
 * picture is there only as the mask, never drawn. A resting tower takes no hit.
 */
export function towerHitSvg(damage: Damage, life: Life): string {
  if (life.mode === 'resting') return ''
  const art = towerArtOf(damage)
  return (
    `<g ${place}>` +
    maskDefs(art) +
    `<rect class="a hitflash" x="0" y="0" width="${TOWER_W}" height="${TOWER_H}" fill="#ff2a2a" opacity="0" mask="url(#tower-mask)"/>` +
    `</g>`
  )
}
