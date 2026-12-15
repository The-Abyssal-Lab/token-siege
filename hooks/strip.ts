// The battle strip as stacked SVGs: the static scenery picture behind, never
// changed by any state; in front, see-through and still, the tower with the
// context blight on its stones (stripSvg); over it, the reserve and ward bars
// and the banner (barsLayerSvg), apart so a fading ward pip reloads only that
// small picture. Only during a blow, two more layers join: the monster
// that deals the hit, with its helpers (hooks/monsters.ts), over the tower but
// under the bars, and on top the hit (the tower's flash and the damage floating
// up, hitSvg). The still layers never change when a blow starts
// or ends, so they never blank while the surface reloads them.

import type { Life } from '../types'

import { BLOW_MS, pct } from './blow'
import { type AchievementId, upgradesAlt, upgradesSvg } from './achievements'
import { fmtMin } from './forecast'
import { clamp, fmtClock, fmtTok } from './format'
import type { Damage } from './rate'
import type { RotStage } from './rot'
import { SHIELD_STEPS } from './shield'
import { SCENERY_H, SCENERY_PATHS, SCENERY_W } from './scenery'
import { H, W } from './sky'
import { TOWER_W, TOWER_X, TOWER_Y, towerHitSvg, towerSvg } from './tower'

/** One prompt's hit on the tower, as the strip draws it. */
export type StripBlow = {
  real: number
  blocked: number
  hpBefore?: number
  hpAfter?: number
  /** How far into the blow this drawing is, so a redraw does not restart it. */
  elapsedMs: number
}

export type StripView = {
  stage: RotStage
  cracks: number
  damage: Damage
  life: Life
  /** Null before the first reading: the bar is drawn dim. */
  hp: number | null
  shieldSteps: number
  /** 0 to 100: how full the context is, so the blight climbs the tower as high. */
  contextPercent: number
  isWorking: boolean
  blow: StripBlow | null
  resetsAt?: string
  /** At this window's pace, minutes until the tower falls, when that comes before the reset. */
  fallsInMin?: number
  /** 0 to 100: the share of the 7-day window left, when the API reports one. */
  weekLeft?: number
  /** The achievements earned: each adds its piece beside the tower (torches, a wall, a ward stone). */
  upgrades?: readonly AchievementId[]
}

/** The damage floating up from the tower, and what the shield blocked. */
function blowSvg(blow: StripBlow): string {
  const towerTop = TOWER_Y + 2
  const dmg = `-${fmtTok(blow.real)}`
  const blocked = `🛡 ${fmtTok(blow.blocked)}`
  return (
    `<text class="a float" x="${TOWER_X + TOWER_W / 2}" y="${towerTop}" text-anchor="middle" font-size="6" fill="#ff5c5c" font-family="monospace" font-weight="bold">${dmg}</text>` +
    (blow.blocked > 0
      ? `<text class="a float2" x="${TOWER_X + TOWER_W / 2 - 22}" y="${towerTop + 10}" text-anchor="middle" font-size="5" fill="#7fc8ff" font-family="monospace" font-weight="bold">${blocked}</text>`
      : '')
  )
}

/**
 * CSS for the hit, and reduced motion. The flash and the numbers land at the
 * end of the blow's attack phase (blow.ts), when the monster's strike does.
 */
function style(blow: StripBlow): string {
  const delay = `-${Math.min(BLOW_MS, Math.max(0, blow.elapsedMs))}ms`
  const attack = pct('attack', true)
  const impact = pct('impact', true)
  return (
    `<style>` +
    `svg{--d:${delay}}` +
    `.a{animation-delay:var(--d);animation-fill-mode:both;animation-duration:${BLOW_MS}ms;animation-timing-function:linear}` +
    `.hitflash{animation-name:hit}` +
    `@keyframes hit{0%,${attack - 0.1}%{opacity:0}${attack}%{opacity:.6}${impact}%{opacity:0}100%{opacity:0}}` +
    `.float{animation-name:rise;opacity:0}.float2{animation-name:rise2;opacity:0}` +
    `@keyframes rise{0%,${attack - 0.1}%{opacity:0;transform:translateY(0)}${attack}%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}` +
    `@keyframes rise2{0%,${attack - 0.1}%{opacity:0;transform:translateY(4px)}${attack + 2}%{opacity:1}100%{opacity:0;transform:translateY(-8px)}}` +
    // The tower's damage (cracks, fire, ruins) is drawn still: no looping
    // animation runs on it between blows, to spare the CPU.
    `@media (prefers-reduced-motion: reduce){` +
    `.a{animation:none!important}` +
    `.hitflash{opacity:0}` +
    `.float,.float2{opacity:1}}` +
    `</style>`
  )
}

/** The two bars' box, top center. */
const BAR_W = 70
const BAR_X = (W - BAR_W) / 2
const RESERVE_Y = 3
const RESERVE_H = 4
const WARD_Y = 10
const WARD_H = 2
const BAR_FRAME = '#101426'
const BAR_EDGE = '#44245f'
const RESERVE_LIT = '#f18acb'
const RESERVE_SPENT = '#44245f'
const WARD_LIT = '#5fd3dc'
const WARD_EMPTY = '#2f5960'
const LABEL_DIM = '#a45de0'
const WARD_COLD_LABEL = '#8fb3b8'
const WEEK_GOLD = '#e8c860'
/** The warning turns red once the fall is this close. */
const FALL_RED_MIN = 30
const FALL_PINK = '#f18acb'
const FALL_RED = '#ff5c5c'

/**
 * The 5-hour reserve (pink: the share of the window left, never damage taken)
 * and the cache ward (cyan: the pips left of 20 while warm), top center, each
 * with a word so they read without colour.
 */
function barsSvg(hp: number | null, steps: number, weekLeft: number | undefined): string {
  const frame = (y: number, h: number) =>
    `<rect x="${BAR_X - 1}" y="${y - 1}" width="${BAR_W + 2}" height="${h + 2}" fill="${BAR_FRAME}" stroke="${BAR_EDGE}" stroke-width="0.5"/>`
  const label = (y: number, size: number, color: string, words: string) =>
    `<text x="${BAR_X + BAR_W + 3}" y="${y}" font-size="${size}" fill="${color}" font-family="monospace" font-weight="bold" stroke="#000" stroke-width="0.4" paint-order="stroke">${words}</text>`
  const left = hp === null ? 0 : (clamp(hp, 0, 100) / 100) * BAR_W
  const reserve =
    frame(RESERVE_Y, RESERVE_H) +
    `<rect x="${BAR_X}" y="${RESERVE_Y}" width="${BAR_W}" height="${RESERVE_H}" fill="${RESERVE_SPENT}"/>` +
    (left > 0 ? `<rect x="${BAR_X}" y="${RESERVE_Y}" width="${left.toFixed(2)}" height="${RESERVE_H}" fill="${RESERVE_LIT}"/>` : '') +
    (hp === null
      ? label(RESERVE_Y + 3.6, 4, LABEL_DIM, 'NO READING')
      : label(RESERVE_Y + 3.6, 4, RESERVE_LIT, `${Math.round(clamp(hp, 0, 100))}% LEFT`))
  const isWarm = steps > 0
  const lit = (clamp(steps, 0, SHIELD_STEPS) / SHIELD_STEPS) * BAR_W
  const ward =
    frame(WARD_Y, WARD_H) +
    `<rect x="${BAR_X}" y="${WARD_Y}" width="${BAR_W}" height="${WARD_H}" fill="${WARD_EMPTY}"/>` +
    (isWarm ? `<rect x="${BAR_X}" y="${WARD_Y}" width="${lit.toFixed(2)}" height="${WARD_H}" fill="${WARD_LIT}"/>` : '') +
    label(WARD_Y + 2.4, 3.2, isWarm ? WARD_LIT : WARD_COLD_LABEL, isWarm ? 'WARD WARM' : 'WARD COLD')
  // The 7-day window, a gold word left of the reserve: a slower siege, not this tower's health.
  const week =
    weekLeft === undefined
      ? ''
      : `<text x="${BAR_X - 3}" y="${RESERVE_Y + 3.6}" text-anchor="end" font-size="3.4" fill="${WEEK_GOLD}" font-family="monospace" font-weight="bold" stroke="#000" stroke-width="0.4" paint-order="stroke">WEEK ${weekLeft}%</text>`
  return reserve + ward + week
}

function banner(life: Life, damage: Damage, resetsAt: string | undefined, fallsInMin: number | undefined): string {
  const text = (y: number, size: number, color: string, words: string) =>
    `<text x="${W / 2}" y="${y}" text-anchor="middle" font-size="${size}" fill="${color}" font-family="monospace" font-weight="bold" stroke="#000" stroke-width="0.6" paint-order="stroke">${words}</text>`
  if (life.mode === 'resting') {
    return text(32, 10, '#e74c3c', 'YOU DIED') + (resetsAt ? text(41, 5, '#f0e6d2', `respawn ${fmtClock(resetsAt)}`) : '')
  }
  if (life.mode === 'ko' || (damage === 'down' && life.mode === 'alive')) return text(32, 10, '#e74c3c', 'KNOCKED OUT')
  // Silent while the window holds; a warning only when this pace spends it before the reset.
  if (fallsInMin !== undefined) {
    const color = fallsInMin < FALL_RED_MIN ? FALL_RED : FALL_PINK
    return text(30, 6, color, `TOWER FALLS IN ~${fmtMin(fallsInMin)}`) + text(36, 3.4, '#f0e6d2', 'at this window’s pace')
  }
  return ''
}

/**
 * The scenery layer: the static picture alone, behind the strip. Built once:
 * it never changes, so the surface never has to reload it.
 */
let sceneryCache: string | null = null
export function scenerySvg(): string {
  sceneryCache ??=
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 16}" height="${H * 16}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges">` +
    `<g transform="scale(${W / SCENERY_W} ${H / SCENERY_H})">${SCENERY_PATHS}</g>` +
    `</svg>`
  return sceneryCache
}

/** The last tower layer and bars layer drawn, each with what it was drawn from. */
let towerCache: { key: string; svg: string } | null = null
let barsCache: { key: string; svg: string } | null = null

/** Everything the tower layer is drawn from: the ward and the reserve are not in it. */
function towerKey(v: StripView): string {
  return [v.stage, v.cracks, v.damage, v.life.mode, v.contextPercent, [...(v.upgrades ?? [])].sort().join(',')].join('|')
}

/** Everything the bars layer is drawn from. */
function barsKey(v: StripView): string {
  return [v.hp, v.shieldSteps, v.damage, v.life.mode, v.resetsAt ?? '', v.fallsInMin ?? '', v.weekLeft ?? ''].join('|')
}

/** An Svg the size of the strip: wider than any band, the surface shrinks it to the band's full width. */
const layer = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 16}" height="${H * 16}" viewBox="0 0 ${W} ${H}" ` +
  `shape-rendering="crispEdges">${body}</svg>`

/**
 * The tower layer of the strip, see-through over the scenery: the tower and
 * the blight on it. 300 by 64 art pixels, drawn crisp at any width. Always
 * still, whether or not a blow plays (the hit is its own layer, hitSvg), and
 * rebuilt only when the tower changes: a new picture makes the surface reload
 * it, which can blank it, and this one is the heaviest that changes.
 */
export function stripSvg(view: StripView): string {
  const key = towerKey(view)
  if (towerCache?.key !== key) {
    const body = towerSvg(view.damage, view.life, {
      rot: { stage: view.stage, height: clamp(view.contextPercent, 0, 100), cracks: view.cracks },
    })
    // The earned pieces stand beside a standing tower; the ruins of a resting one have none.
    const pieces = view.life.mode === 'resting' ? '' : upgradesSvg(view.upgrades ?? [], TOWER_X)
    towerCache = { key, svg: layer(body + pieces) }
  }
  return towerCache.svg
}

/**
 * The bars layer, over the tower's: the reserve and ward bars, and the YOU
 * DIED / KNOCKED OUT banner. Small and on its own, so a ward pip fading
 * reloads only this, never the tower.
 */
export function barsLayerSvg(view: StripView): string {
  const key = barsKey(view)
  if (barsCache?.key !== key) {
    barsCache = { key, svg: layer(barsSvg(view.hp, view.shieldSteps, view.weekLeft) + banner(view.life, view.damage, view.resetsAt, view.fallsInMin)) }
  }
  return barsCache.svg
}

/**
 * The hit, on a see-through layer of its own over the strip while a blow
 * plays: the tower's red flash and the damage floating up. Added and taken
 * away whole, it never makes the tower's layer reload.
 */
export function hitSvg(view: StripView & { blow: StripBlow }): string {
  return layer(style(view.blow) + towerHitSvg(view.damage, view.life) + blowSvg(view.blow))
}

/** What a reader hears for the tower layer: only what it shows, so a ward pip fading leaves it alone. */
export function stripAlt(view: StripView): string {
  return `Token Siege: the tower, context ${view.stage}.${view.life.mode === 'resting' ? '' : upgradesAlt(view.upgrades ?? [])}`
}

/** What a reader hears for the bars layer. */
export function barsAlt(view: StripView): string {
  const reserve = view.hp === null ? 'no reading yet' : `${Math.round(view.hp)}% left`
  const ward = view.shieldSteps > 0 ? `cache ward warm, ${view.shieldSteps} of ${SHIELD_STEPS}` : 'cache ward cold'
  const week = view.weekLeft === undefined ? '' : ` Week ${view.weekLeft}% left.`
  const falls = view.fallsInMin === undefined ? '' : ` At this pace the tower falls in about ${fmtMin(view.fallsInMin).toLowerCase()}.`
  return `5-hour reserve ${reserve}, ${ward}.${week}${falls}`
}

/** What a reader hears for the hit's layer. */
export function hitAlt(blow: StripBlow): string {
  return `The tower is hit for ${fmtTok(blow.real)} tokens`
}
