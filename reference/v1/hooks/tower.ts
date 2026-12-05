// The tower: one of five static pictures (hooks/tower-art.ts), one per 20% of
// the window used, standing on the stone plain, and its knocked-out forms.

import type { Life } from '../types'

import type { Damage } from './rate'
import { TOWER_ART, type TowerArt } from './tower-art'

/** The tower's box in art pixels. Its foot is on the plain at TOWER_Y + TOWER_H. */
export const TOWER_X = 4
export const TOWER_Y = 2
export const TOWER_W = 26
export const TOWER_H = 54
/** Where a melee monster stops: just right of the tower. */
export const DOOR_X = TOWER_X + TOWER_W + 2

/** The picture for a damage level: stages 1 to 5, and stage 5 when down. */
export function towerArtOf(damage: Damage): TowerArt {
  return TOWER_ART[(damage === 'down' ? 5 : damage) - 1]
}

/** The picture, centered in the box with its foot on the plain. */
function artImage(art: TowerArt, extra = ''): string {
  const x = (TOWER_W - art.w) / 2
  const y = TOWER_H - art.h
  return `<g transform="translate(${x} ${y}) scale(${art.scale})"${extra}>${art.paths}</g>`
}

function scaffold(art: TowerArt): string {
  const l = (TOWER_W - art.w) / 2 - 1
  const r = l + art.w + 2
  const top = TOWER_H - art.h + 4
  const rows = [top + 8, top + (TOWER_H - top) / 2, TOWER_H - 6]
  return (
    `<g stroke="#a0784a" stroke-width="0.8">` +
    `<line x1="${l}" y1="${top}" x2="${l}" y2="${TOWER_H}"/><line x1="${r}" y1="${top}" x2="${r}" y2="${TOWER_H}"/>` +
    rows.map(y => `<line x1="${l}" y1="${y}" x2="${r}" y2="${y}"/>`).join('') +
    `<line x1="${l}" y1="${rows[0]}" x2="${r}" y2="${rows[1]}"/><line x1="${l}" y1="${rows[1]}" x2="${r}" y2="${rows[2]}"/></g>` +
    // The potion: a red flask by the door.
    `<rect x="${r + 1}" y="${TOWER_H - 5}" width="2" height="1" fill="#d5dbdb"/>` +
    `<rect x="${r}" y="${TOWER_H - 4}" width="4" height="4" fill="#e74c3c"/>` +
    `<rect x="${r}" y="${TOWER_H - 4}" width="1" height="2" fill="#f5b7b1"/>`
  )
}

/** Still puffs over the ruins, fading as they rise: no running animation. */
function smoke(art: TowerArt): string {
  const top = TOWER_H - art.h
  return [0, 1, 2]
    .map(i => `<rect x="${8 + i * 4}" y="${top - 4 - i * 6}" width="3" height="3" fill="#9a9a9a" fill-opacity="${0.6 - i * 0.18}"/>`)
    .join('')
}

/** The tower, placed, for a damage level and a life state. */
export function towerSvg(damage: Damage, life: Life): string {
  const place = `transform="translate(${TOWER_X} ${TOWER_Y})"`
  const art = towerArtOf(life.mode === 'resting' ? 'down' : damage)
  if (life.mode === 'resting') return `<g ${place}>${artImage(art)}${smoke(art)}</g>`
  // The picture is embedded once and used twice: drawn, and as the hit flash's
  // mask, so the flash tints only the tower's own pixels.
  const flash =
    `<defs>${artImage(art, ' id="tower-art"')}<mask id="tower-mask" style="mask-type:alpha"><use href="#tower-art"/></mask></defs>` +
    `<use href="#tower-art"/>` +
    (life.mode === 'potion' ? scaffold(art) : '') +
    `<rect class="a hitflash" x="0" y="0" width="${TOWER_W}" height="${TOWER_H}" fill="#ff2a2a" opacity="0" mask="url(#tower-mask)"/>`
  return `<g ${place}>${flash}</g>`
}
