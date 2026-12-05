// The skeleton warrior, drawn on a layer of its own over the battle strip while
// a blow plays, like the goblin (goblin.ts), on the same clock (blow.ts). It
// fades in on the plain, walks to the tower, raises its sword and cuts (the hit
// lands on the purple slash, frame 4 of its attack sheet), then turns and runs
// off left, fading.

import { BLOW_MS, phaseStart } from './blow'
import { FEET, framesCss, pc, showCss } from './goblin'
import { helpersFor, sheetRef, withHelpers } from './helpers'
import type { Crew } from './helpers'
import { SKELETON_FRAME, SKELETON_SCALE, SKELETON_SHEETS } from './skeleton-warrior-art'
import { H, W } from './sky'

/** A frame's size and top, in art pixels: its feet (row 126 of its 128 px frame) go on the plain. */
const FRAME_ART = SKELETON_FRAME * SKELETON_SCALE
const TOP = FEET - (FRAME_ART * 127) / 128
/** Where the frame's left edge fades in, and where it stops to strike: its slash reaches the tower (x 270). */
export const SKELETON_START_X = 181
export const SKELETON_ATTACK_X = 254
/** How far it runs back left before it has faded out. */
const RETREAT_DX = 70
const SHEET_MS = 800

const ATTACK_AT = phaseStart('windup')
const RETREAT_AT = phaseStart('retreat')

function style(elapsedMs: number): string {
  const at = (x: number) => `transform:translate(${x}px,${TOP}px)`
  return (
    `<style>` +
    `svg{--d:-${Math.min(BLOW_MS, Math.max(0, elapsedMs))}ms}` +
    `.g{animation-delay:var(--d);animation-fill-mode:both;animation-duration:${BLOW_MS}ms;animation-timing-function:linear}` +
    // Fade in at the start, walk to the tower, hold to strike, run back left fading.
    `.gm{animation-name:gm}` +
    `@keyframes gm{0%{${at(SKELETON_START_X)};opacity:0}${pc(phaseStart('approach'))}%{opacity:1}` +
    `${pc(ATTACK_AT)}%{${at(SKELETON_ATTACK_X)}}${pc(RETREAT_AT)}%{${at(SKELETON_ATTACK_X)};opacity:1}` +
    `${pc((RETREAT_AT + BLOW_MS) / 2)}%{opacity:1}100%{${at(SKELETON_ATTACK_X - RETREAT_DX)};opacity:0}}` +
    showCss('walk', 0, ATTACK_AT) +
    showCss('attack', ATTACK_AT, RETREAT_AT) +
    showCss('retreat', RETREAT_AT, BLOW_MS) +
    `.gsw{animation-name:gs-walk}.gsa{animation-name:gs-attack}.gsr{animation-name:gs-retreat}` +
    framesCss('walk', SKELETON_FRAME) +
    framesCss('attack', SKELETON_FRAME) +
    framesCss('retreat', SKELETON_FRAME) +
    // The walk loops from the start; the attack plays once from the wind-up; the retreat loops from its phase.
    `.gfw{animation:gf-walk ${SHEET_MS}ms steps(1) var(--d) infinite both}` +
    `.gfa{animation:gf-attack ${SHEET_MS}ms steps(1) calc(var(--d) + ${ATTACK_AT}ms) 1 both}` +
    `.gfr{animation:gf-retreat ${SHEET_MS}ms steps(1) calc(var(--d) + ${RETREAT_AT}ms) infinite both}` +
    // Reduced motion: it stands still at the tower, ready to strike.
    `@media (prefers-reduced-motion: reduce){` +
    `.g,.gfw,.gfa,.gfr{animation:none!important}` +
    `.gm{${at(SKELETON_ATTACK_X)};opacity:1}.gsw,.gsr{opacity:0}.gsa{opacity:1}}` +
    `</style>`
  )
}

/** Its helpers crowd the tower's foot, two rows deep on the plain. */
const CREW: Crew = {
  x: SKELETON_ATTACK_X + FRAME_ART / 2,
  y: FEET,
  spots: [[5, 4], [3, -2], [9, 6], [-1, 2], [0, 6], [-2, -2], [4, 7], [-5, 4]],
  label: { x: 232, y: 31 },
}

/** The skeleton warrior's layer for a blow `elapsedMs` in, with a helper per subagent, see-through, the same 300 by 64 art pixels as the strip. */
export function skeletonSvg(elapsedMs: number, agents = 0): string {
  const hasHelpers = helpersFor(agents) > 0
  const sheet = (k: 'w' | 'a' | 'r', name: keyof typeof SKELETON_SHEETS) =>
    `<g class="g gs${k}"><g class="gf${k}">${hasHelpers ? sheetRef(name) : SKELETON_SHEETS[name]}</g></g>`
  const monster =
    `<g class="g gm"><g transform="scale(${SKELETON_SCALE})" clip-path="url(#skeleton-frame)">` +
    sheet('w', 'walk') +
    sheet('a', 'attack') +
    sheet('r', 'retreat') +
    `</g></g>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 16}" height="${H * 16}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">` +
    style(elapsedMs) +
    `<clipPath id="skeleton-frame"><rect width="${SKELETON_FRAME}" height="${SKELETON_FRAME}"/></clipPath>` +
    (hasHelpers ? withHelpers(monster, SKELETON_SHEETS, CREW, agents, elapsedMs) : monster) +
    `</svg>`
  )
}

/** What a reader hears for the skeleton warrior's layer. */
export const SKELETON_ALT = 'A skeleton warrior walks up and cuts the tower with its sword'
