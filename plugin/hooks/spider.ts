// The spider, drawn on a layer of its own over the battle strip while a blow
// plays, like the goblin (goblin.ts), on the same clock (blow.ts). It drops from
// the sky on a web thread, walks to the tower and strikes (the hit lands on the
// red slash, frame 4 of its attack sheet), steps back and climbs its thread out
// of sight. Backing away and climbing play the walk sheet backwards.

import { BLOW_MS, phaseStart } from './blow'
import { FEET, framesCss, pc, showCss } from './goblin'
import { helpersFor, sheetDefs, sheetRef, withHelpers } from './helpers'
import type { Crew } from './helpers'
import { H, W } from './sky'
import { SPIDER_FRAME, SPIDER_SCALE, SPIDER_SHEETS } from './spider-art'

/** A frame's size and top, in art pixels: its feet (row 126 of its 128 px frame) go on the plain. */
const FRAME_ART = SPIDER_FRAME * SPIDER_SCALE
const TOP = FEET - (FRAME_ART * 127) / 128
/** Where the frame's left edge lands, where it strikes (its slash reaches the tower, x 270), and where it climbs from. */
export const SPIDER_LAND_X = 206
export const SPIDER_ATTACK_X = 240
export const SPIDER_CLIMB_X = 224
/** How far up its thread it is out of sight. A helper's way up is drawn smaller, so it goes further. */
const UP = 60
const HELPER_UP = 105

/** Its thread, from its back up past the top of the strip. */
const THREAD = { X: FRAME_ART * 0.36, TOP: -130, BOTTOM: FRAME_ART * 0.47, WIDTH: 0.6, HELPER_WIDTH: 1, COLOR: '#d9cdf0' }

/** It touches the ground, has bounced on its thread, and lets go of it. */
const LAND_AT = 650
const BOUNCE_AT = 800
const LANDED_AT = 950
const ATTACK_AT = phaseStart('windup')
const RETREAT_AT = phaseStart('retreat')
/** It has stepped back, and starts to climb. */
const BACK_AT = 3850
const CLIMB_AT = 4000

const WALK_MS = 640
const ATTACK_MS = 800
const BACK_MS = 560

function style(elapsedMs: number): string {
  const at = (x: number, y = `${TOP}px`) => `transform:translate(${x}px,${y})`
  return (
    `<style>` +
    `svg{--d:-${Math.min(BLOW_MS, Math.max(0, elapsedMs))}ms;--up:${TOP - UP}px;--thread:${THREAD.WIDTH}px}` +
    `.g{animation-delay:var(--d);animation-fill-mode:both;animation-duration:${BLOW_MS}ms;animation-timing-function:linear}` +
    `.gm{animation-name:gm}` +
    `@keyframes gm{0%{${at(SPIDER_LAND_X, 'var(--up)')}}${pc(LAND_AT)}%{${at(SPIDER_LAND_X)}}` +
    `${pc(BOUNCE_AT)}%{${at(SPIDER_LAND_X, `${TOP - 3}px`)}}${pc(LANDED_AT)}%{${at(SPIDER_LAND_X)}}` +
    `${pc(ATTACK_AT)}%,${pc(RETREAT_AT)}%{${at(SPIDER_ATTACK_X)}}` +
    `${pc(BACK_AT)}%,${pc(CLIMB_AT)}%{${at(SPIDER_CLIMB_X)}}100%{${at(SPIDER_CLIMB_X, 'var(--up)')}}}` +
    // The thread shows only while it hangs on it.
    `.gt{width:var(--thread);animation-name:gt}` +
    `@keyframes gt{0%,${pc(LANDED_AT)}%{opacity:1}${pc(LANDED_AT + 150)}%,${pc(BACK_AT)}%{opacity:0}${pc(BACK_AT + 100)}%,100%{opacity:1}}` +
    showCss('walk', 0, ATTACK_AT) +
    showCss('attack', ATTACK_AT, RETREAT_AT) +
    showCss('retreat', RETREAT_AT, BLOW_MS) +
    `.gsw{animation-name:gs-walk}.gsa{animation-name:gs-attack}.gsr{animation-name:gs-retreat}` +
    framesCss('walk', SPIDER_FRAME) +
    framesCss('attack', SPIDER_FRAME) +
    framesCss('back', SPIDER_FRAME, true) +
    // The walk loops from the start; the attack plays once from the wind-up; the walk loops backwards from the retreat.
    `.gfw{animation:gf-walk ${WALK_MS}ms steps(1) var(--d) infinite both}` +
    `.gfa{animation:gf-attack ${ATTACK_MS}ms steps(1) calc(var(--d) + ${ATTACK_AT}ms) 1 both}` +
    `.gfr{animation:gf-back ${BACK_MS}ms steps(1) calc(var(--d) + ${RETREAT_AT}ms) infinite both}` +
    // Reduced motion: it stands still at the tower, off its thread, ready to strike.
    `@media (prefers-reduced-motion: reduce){` +
    `.g,.gfw,.gfa,.gfr{animation:none!important}` +
    `.gm{${at(SPIDER_ATTACK_X)}}.gsw,.gsr,.gt{opacity:0}.gsa{opacity:1}}` +
    `</style>`
  )
}

/** Its helpers drop on threads of their own, spread out to the left, then crowd the tower's foot. */
const CREW: Crew = {
  x: SPIDER_ATTACK_X + FRAME_ART / 2,
  y: FEET,
  spots: [[6, 4], [4, -2], [10, 6], [1, 2], [2, 6], [-1, -2], [7, 7], [-4, 4]],
  label: { x: 225, y: 30 },
  behind: [20, 8],
  closeFrom: LANDED_AT,
  style: `--up:${TOP - HELPER_UP}px;--thread:${THREAD.HELPER_WIDTH}px`,
}

/** The spider's layer for a blow `elapsedMs` in, with a helper per subagent, see-through, the same 300 by 64 art pixels as the strip. */
export function spiderSvg(elapsedMs: number, agents = 0): string {
  const sheet = (k: 'w' | 'a' | 'r', name: keyof typeof SPIDER_SHEETS) => `<g class="g gs${k}"><g class="gf${k}">${sheetRef(name)}</g></g>`
  const monster =
    `<g class="g gm">` +
    `<rect class="g gt" x="${THREAD.X}" y="${THREAD.TOP}" width="${THREAD.WIDTH}" height="${THREAD.BOTTOM - THREAD.TOP}" fill="${THREAD.COLOR}"/>` +
    `<g transform="scale(${SPIDER_SCALE})" clip-path="url(#spider-frame)">` +
    sheet('w', 'walk') +
    sheet('a', 'attack') +
    sheet('r', 'walk') +
    `</g></g>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 16}" height="${H * 16}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">` +
    style(elapsedMs) +
    `<clipPath id="spider-frame"><rect width="${SPIDER_FRAME}" height="${SPIDER_FRAME}"/></clipPath>` +
    (helpersFor(agents) > 0 ? withHelpers(monster, SPIDER_SHEETS, CREW, agents, elapsedMs) : sheetDefs(SPIDER_SHEETS) + monster) +
    `</svg>`
  )
}

/** What a reader hears for the spider's layer. */
export const SPIDER_ALT = 'A giant spider drops on its thread and strikes the tower'
