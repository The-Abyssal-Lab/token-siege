// The battle strip as two stacked SVGs: the static scenery picture behind,
// and in front, see-through, the rot overlay, the tower and its dome, the
// life and shield bars, and the blow being struck, if any.

import type { Life, MonsterId } from '../types'

import { BLOW_MS, pct } from './blow'
import { clamp, fmtClock, fmtTok } from './format'
import { monsterById } from './monsters'
import { monsterSvg } from './pixels'
import type { Damage } from './rate'
import type { RotStage } from './rot'
import { SHIELD_STEPS } from './shield'
import { SCENERY_H, SCENERY_PATHS, SCENERY_W } from './scenery'
import { H, skySvg, W } from './sky'
import { DOOR_X, TOWER_W, TOWER_X, TOWER_Y, towerSvg } from './tower'

export type StripBlow = {
  monster: MonsterId
  isArmored: boolean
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
  isWorking: boolean
  blow: StripBlow | null
  resetsAt?: string
}

const FEET = 57
const MONSTER_SCALE = 2
const RANGED_X = 118
const BAR_X = 115
const BAR_W = 70

function bars(hp: number | null, steps: number, blow: StripBlow | null): string {
  const frame = (y: number, h: number) =>
    `<rect x="${BAR_X - 1}" y="${y - 1}" width="${BAR_W + 2}" height="${h + 2}" fill="#1b1b2e" stroke="#c8c8e8" stroke-width="0.5"/>`
  let life: string
  if (hp === null) {
    life = `<g opacity="0.35">${frame(3, 4)}<rect x="${BAR_X}" y="3" width="${BAR_W}" height="4" fill="#666"/></g>`
  } else {
    const now = (clamp(hp, 0, 100) / 100) * BAR_W
    let share = ''
    if (blow && blow.hpBefore !== undefined && blow.hpAfter !== undefined && blow.hpBefore > blow.hpAfter) {
      const from = (clamp(blow.hpAfter, 0, 100) / 100) * BAR_W
      const to = (clamp(blow.hpBefore, 0, 100) / 100) * BAR_W
      share = `<rect class="a share" x="${BAR_X + from}" y="3" width="${Math.max(0.5, to - from)}" height="4" fill="#ff3b3b"/>`
    }
    const color = hp < 25 ? '#e74c3c' : hp < 50 ? '#f39c12' : '#f5c76b'
    life = frame(3, 4) + `<rect x="${BAR_X}" y="3" width="${now.toFixed(2)}" height="4" fill="${color}"/>` + share
  }
  const sw = (steps / SHIELD_STEPS) * BAR_W
  const shield = frame(10, 2) + `<rect x="${BAR_X}" y="10" width="${sw.toFixed(2)}" height="2" fill="#5dade2"/>`
  return life + shield
}

/** The attack that leaves the monster: a projectile, a swing or a pillar. */
function attackSvg(monster: MonsterId, stopX: number, h: number): string {
  const m = monsterById(monster)
  const towerMid = TOWER_X + TOWER_W
  const y = FEET - Math.round(h * 0.6)
  switch (m.attack) {
    case 'darts':
      return [0, 3, 6]
        .map(d => `<rect class="a proj" style="--dx:${towerMid - stopX}px" x="${stopX}" y="${y - 6 + d}" width="3" height="0.6" fill="#ddd"/>`)
        .join('')
    case 'fire':
      return (
        `<g class="a proj" style="--dx:${towerMid - stopX}px">` +
        `<rect x="${stopX}" y="${y - 3}" width="6" height="4" fill="#e67e22"/><rect x="${stopX + 1}" y="${y - 2}" width="3" height="2" fill="#f9e79f"/>` +
        `<rect x="${stopX + 6}" y="${y - 2}" width="5" height="2" fill="#e67e22" fill-opacity="0.6"/></g>`
      )
    case 'shards':
      return [0, 4]
        .map(d => `<polygon class="a proj" style="--dx:${towerMid - stopX}px" points="${stopX},${y - 4 + d} ${stopX + 3},${y - 5 + d} ${stopX + 6},${y - 4 + d} ${stopX + 3},${y - 3 + d}" fill="#aee9ff"/>`)
        .join('')
    case 'bolt':
      return `<polyline class="a proj" style="--dx:${towerMid - stopX}px" points="${stopX},${y - 4} ${stopX + 3},${y - 7} ${stopX + 5},${y - 3} ${stopX + 8},${y - 6}" fill="none" stroke="#c39bd3" stroke-width="1.2"/>`
    case 'pillar':
      return (
        `<g class="a pillar"><rect x="${TOWER_X + 6}" y="0" width="14" height="${TOWER_Y + 30}" fill="#e67e22" fill-opacity="0.85"/>` +
        `<rect x="${TOWER_X + 10}" y="0" width="6" height="${TOWER_Y + 30}" fill="#f9e79f"/></g>`
      )
    case 'smash':
      return `<g class="a swing"><rect x="${DOOR_X - 4}" y="${FEET}" width="14" height="1" fill="#c8b88a"/><rect x="${DOOR_X - 2}" y="${FEET - 2}" width="2" height="2" fill="#c8b88a"/><rect x="${DOOR_X + 6}" y="${FEET - 3}" width="2" height="2" fill="#c8b88a"/></g>`
    case 'bites3':
      return [0, 1, 2]
        .map(i => `<rect class="a swing" style="animation-delay:calc(var(--d) + ${i * 60}ms)" x="${DOOR_X - 3}" y="${FEET - 14 + i * 4}" width="4" height="2" fill="#fff"/>`)
        .join('')
    default:
      // club, slash, bite, fang: a white swoosh at the door.
      return `<path class="a swing" d="M ${DOOR_X} ${FEET - 16} q -5 6 0 12" fill="none" stroke="#fff" stroke-width="1.2" shape-rendering="geometricPrecision"/>`
  }
}

function blowSvg(blow: StripBlow): string {
  const m = monsterById(blow.monster)
  const sprite = monsterSvg(blow.monster, blow.isArmored)
  const stopX = m.isRanged ? RANGED_X : DOOR_X
  // Monsters are drawn at twice their pixel grid, so they read at strip size.
  const w = sprite.w * MONSTER_SCALE
  const h = sprite.h * MONSTER_SCALE
  const top = FEET - h
  const towerTop = TOWER_Y + 2
  const dmg = `-${fmtTok(blow.real)}`
  const blocked = `🛡 ${fmtTok(blow.blocked)}`
  return (
    `<g class="mon a" style="--stop:${stopX}px;--top:${top}px;--w:${w}px"><g transform="scale(${MONSTER_SCALE})">${sprite.svg}</g></g>` +
    attackSvg(blow.monster, stopX, h) +
    `<text class="a float" x="${TOWER_X + TOWER_W / 2}" y="${towerTop}" text-anchor="middle" font-size="6" fill="#ff5c5c" font-family="monospace" font-weight="bold">${dmg}</text>` +
    (blow.blocked > 0
      ? `<text class="a float2" x="${TOWER_X + TOWER_W / 2 + 22}" y="${towerTop + 10}" text-anchor="middle" font-size="5" fill="#7fc8ff" font-family="monospace" font-weight="bold">${blocked}</text>`
      : '')
  )
}

/** CSS for the blow, its phases as keyframes, and reduced motion. */
function style(blow: StripBlow | null): string {
  const delay = blow ? `-${Math.min(BLOW_MS, Math.max(0, blow.elapsedMs))}ms` : '0ms'
  const spawn = pct('spawn', true)
  const approach = pct('approach', true)
  const windup = pct('windup', true)
  const attack = pct('attack', true)
  const impact = pct('impact', true)
  return (
    `<style>` +
    `svg{--d:${delay}}` +
    `.a{animation-delay:var(--d);animation-fill-mode:both;animation-duration:${BLOW_MS}ms;animation-timing-function:linear}` +
    `.mon{animation-name:walk;opacity:0}` +
    // spawn: fade in at the right edge · approach: walk to its stop ·
    // wind-up: lean back · attack: lunge · impact: hold at the stop ·
    // retreat: turn around (scaleX -1) and walk off right while fading.
    `@keyframes walk{0%{transform:translate(${W - 10}px,var(--top)) scaleX(1);opacity:0}` +
    `${spawn}%{transform:translate(${W - 20}px,var(--top)) scaleX(1);opacity:1}` +
    `${approach}%{transform:translate(var(--stop),var(--top)) scaleX(1)}` +
    `${windup}%{transform:translate(calc(var(--stop) + 5px),var(--top)) scaleX(1)}` +
    `${attack}%{transform:translate(calc(var(--stop) - 4px),var(--top)) scaleX(1)}` +
    `${impact}%{transform:translate(var(--stop),var(--top)) scaleX(1);opacity:1}` +
    `${impact + 0.1}%{transform:translate(calc(var(--stop) + var(--w)),var(--top)) scaleX(-1);opacity:1}` +
    `100%{transform:translate(calc(var(--stop) + var(--w) + 40px),var(--top)) scaleX(-1);opacity:0}}` +
    `.proj{animation-name:fly;opacity:0}` +
    `@keyframes fly{0%,${windup}%{transform:translateX(0);opacity:0}${windup + 1}%{opacity:1}${attack}%{transform:translateX(var(--dx));opacity:1}${attack + 1}%,100%{transform:translateX(var(--dx));opacity:0}}` +
    `.pillar{animation-name:pillar;opacity:0}` +
    `@keyframes pillar{0%,${windup}%{opacity:0;transform:translateY(-30px)}${attack}%{opacity:1;transform:translateY(0)}${impact}%{opacity:.8}100%{opacity:0}}` +
    `.swing{animation-name:swing;opacity:0}` +
    `@keyframes swing{0%,${windup}%{opacity:0}${(windup + attack) / 2}%,${attack}%{opacity:1}${impact}%,100%{opacity:0}}` +
    `.hitflash{animation-name:hit}` +
    `@keyframes hit{0%,${attack - 0.1}%{opacity:0}${attack}%{opacity:.6}${impact}%{opacity:0}100%{opacity:0}}` +
    `.float{animation-name:rise;opacity:0}.float2{animation-name:rise2;opacity:0}` +
    `@keyframes rise{0%,${attack - 0.1}%{opacity:0;transform:translateY(0)}${attack}%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}` +
    `@keyframes rise2{0%,${attack - 0.1}%{opacity:0;transform:translateY(4px)}${attack + 2}%{opacity:1}100%{opacity:0;transform:translateY(-8px)}}` +
    `.share{animation-name:share}` +
    `@keyframes share{0%,${attack}%{opacity:1}${(attack + impact) / 2}%{opacity:.2}${impact}%{opacity:1}100%{opacity:0}}` +
    // The tower's damage (cracks, fire, ruins) is drawn still: no looping
    // animation runs on it between blows, to spare the CPU.
    `.bolt-sky{animation:flicker 6s steps(1) infinite}` +
    `@keyframes flicker{0%,92%{opacity:.12}93%{opacity:.5}95%{opacity:.15}96%{opacity:.4}97%,100%{opacity:.12}}` +
    `@media (prefers-reduced-motion: reduce){` +
    `.a,.bolt-sky{animation:none!important}` +
    `.mon{opacity:1;transform:translate(${DOOR_X}px,var(--top))}` +
    `.proj,.pillar,.swing,.hitflash{opacity:0}` +
    `.float,.float2{opacity:1}}` +
    `</style>`
  )
}

function banner(life: Life, damage: Damage, resetsAt: string | undefined): string {
  const text = (y: number, size: number, color: string, words: string) =>
    `<text x="${W / 2}" y="${y}" text-anchor="middle" font-size="${size}" fill="${color}" font-family="monospace" font-weight="bold" stroke="#000" stroke-width="0.6" paint-order="stroke">${words}</text>`
  if (life.mode === 'resting') {
    return text(32, 10, '#e74c3c', 'YOU DIED') + (resetsAt ? text(41, 5, '#f0e6d2', `respawn ${fmtClock(resetsAt)}`) : '')
  }
  if (life.mode === 'ko' || (damage === 'down' && life.mode === 'alive')) return text(32, 10, '#e74c3c', 'KNOCKED OUT')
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

/** The front layer of the strip, see-through over the scenery. 300 by 64 art pixels, drawn crisp at any width. */
export function stripSvg(view: StripView): string {
  const body =
    skySvg(view.stage, view.cracks) +
    towerSvg(view.damage, view.life) +
    (view.blow ? blowSvg(view.blow) : '') +
    bars(view.hp, view.shieldSteps, view.blow) +
    banner(view.life, view.damage, view.resetsAt)
  return (
    // Wider than any band: the surface shrinks it to the band's full width.
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 16}" height="${H * 16}" viewBox="0 0 ${W} ${H}" ` +
    `shape-rendering="crispEdges">` +
    style(view.blow) +
    body +
    `</svg>`
  )
}

/** What a reader hears for the strip. */
export function stripAlt(view: StripView): string {
  const hp = view.hp === null ? 'no reading yet' : `${Math.round(view.hp)} HP`
  const shield = view.shieldSteps > 0 ? `shield ${view.shieldSteps} of 20` : 'shield down'
  const blow = view.blow ? `, a ${monsterById(view.blow.monster).name} strikes for ${fmtTok(view.blow.real)} tokens` : ''
  return `Token Siege: tower at ${hp}, ${shield}, sky ${view.stage}${blow}.`
}
