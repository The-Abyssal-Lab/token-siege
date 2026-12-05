// The goblin, drawn on a layer of its own over the battle strip while a blow
// plays (its three sheets are too big to share the battle layer's Svg). It
// deals the smallest hits (monsters.ts). It fades in on the plain, walks to the
// tower, plays its attack sheet so the hit lands on its swoosh frame, then runs
// off left, fading. Timing comes from blow.ts; frames run at 10 FPS, one frame
// at a time through a window clipped out of the whole sheet.

import { BLOW_MS, phaseStart } from './blow'
import { GOBLIN_FRAME, GOBLIN_SCALE, GOBLIN_SHEETS } from './goblin-art'
import { helpersFor, sheetRef, withHelpers } from './helpers'
import type { Crew } from './helpers'
import { H, W } from './sky'

/** The plain, where the tower's foot stands: the goblin's feet (row 126 of its 128 px frame) go on it. */
export const FEET = 56
/** A frame's size and top, in art pixels. */
const FRAME_ART = GOBLIN_FRAME * GOBLIN_SCALE
const TOP = FEET - (FRAME_ART * 127) / 128
/** Where the frame's left edge fades in, where the walk stops, where it attacks (at the tower, x 270). */
export const GOBLIN_START_X = 179
/** The walk sheet's back foot sits 17 px further in than the attack sheet's, so the walk stops 2 art px short. */
const WALK_STOP_X = 259
export const GOBLIN_ATTACK_X = 261
/** How far it runs back left before it has faded out. */
const RETREAT_DX = 70
const FRAME_MS = 100
const SHEET_MS = 8 * FRAME_MS

/** A keyframe's place in the blow, in percent. */
export const pc = (ms: number) => Math.round((ms / BLOW_MS) * 10000) / 100

/** Steps a sheet through its 8 frames, `frame` cells each: 4 across, then the second row; from the last to the first if `isBackwards`. Frame `empty` (from 0) has no picture: the one before it stays. */
export function framesCss(name: string, frame: number = GOBLIN_FRAME, isBackwards = false, empty = -1): string {
  const steps = Array.from({ length: 8 }, (_, i) => {
    const f = isBackwards ? 7 - i : i === empty ? i - 1 : i
    const x = -(f % 4) * frame
    const y = -Math.floor(f / 4) * frame
    return `${i * 12.5}%{transform:translate(${x}px,${y}px)}`
  })
  return `@keyframes gf-${name}{${steps.join('')}}`
}

/** A sheet shows only between `from` and `to` ms of the blow. */
export function showCss(name: string, from: number, to: number): string {
  const on = from > 0 ? `${pc(from) - 0.01}%{opacity:0}${pc(from)}%{opacity:1}` : `0%{opacity:1}`
  const off = to < BLOW_MS ? `${pc(to) - 0.01}%{opacity:1}${pc(to)}%,100%{opacity:0}` : `100%{opacity:1}`
  return `@keyframes gs-${name}{0%{opacity:0}${on}${off}}`
}

function style(elapsedMs: number): string {
  const walkEnd = phaseStart('windup')
  const attackStart = phaseStart('windup')
  const retreatStart = phaseStart('retreat')
  const at = (x: number) => `transform:translate(${x}px,${TOP}px)`
  return (
    `<style>` +
    `svg{--d:-${Math.min(BLOW_MS, Math.max(0, elapsedMs))}ms}` +
    `.g{animation-delay:var(--d);animation-fill-mode:both;animation-duration:${BLOW_MS}ms;animation-timing-function:linear}` +
    // Fade in at the start, walk to the tower, step onto the attack spot, hold, run back left fading.
    `.gm{animation-name:gm}` +
    `@keyframes gm{0%{${at(GOBLIN_START_X)};opacity:0}${pc(phaseStart('approach'))}%{opacity:1}` +
    `${pc(walkEnd) - 0.01}%{${at(WALK_STOP_X)}}${pc(walkEnd)}%{${at(GOBLIN_ATTACK_X)}}` +
    `${pc(retreatStart)}%{${at(GOBLIN_ATTACK_X)};opacity:1}${pc((retreatStart + BLOW_MS) / 2)}%{opacity:1}` +
    `100%{${at(GOBLIN_ATTACK_X - RETREAT_DX)};opacity:0}}` +
    showCss('walk', 0, walkEnd) +
    showCss('attack', attackStart, retreatStart) +
    showCss('retreat', retreatStart, BLOW_MS) +
    `.gsw{animation-name:gs-walk}.gsa{animation-name:gs-attack}.gsr{animation-name:gs-retreat}` +
    framesCss('walk') +
    framesCss('attack') +
    framesCss('retreat') +
    // The walk loops from the start; the attack plays once from the wind-up; the retreat loops from its phase.
    `.gfw{animation:gf-walk ${SHEET_MS}ms steps(1) var(--d) infinite both}` +
    `.gfa{animation:gf-attack ${SHEET_MS}ms steps(1) calc(var(--d) + ${attackStart}ms) 1 both}` +
    `.gfr{animation:gf-retreat ${SHEET_MS}ms steps(1) calc(var(--d) + ${retreatStart}ms) infinite both}` +
    // Reduced motion: the goblin stands still at the tower, ready to strike.
    `@media (prefers-reduced-motion: reduce){` +
    `.g,.gfw,.gfa,.gfr{animation:none!important}` +
    `.gm{${at(GOBLIN_ATTACK_X)};opacity:1}.gsw,.gsr{opacity:0}.gsa{opacity:1}}` +
    `</style>`
  )
}

/** Its helpers crowd the tower's foot, two rows deep on the plain. */
const CREW: Crew = {
  x: GOBLIN_ATTACK_X + FRAME_ART / 2,
  y: FEET,
  spots: [[2, 4], [0, -2], [6, 6], [-4, 2], [-3, 6], [-5, -2], [1, 7], [-8, 4]],
  label: { x: 232, y: 36 },
}

/** The goblin's layer for a blow `elapsedMs` in, with a helper per subagent, see-through, the same 300 by 64 art pixels as the strip. */
export function goblinSvg(elapsedMs: number, agents = 0): string {
  const hasHelpers = helpersFor(agents) > 0
  const sheet = (k: 'w' | 'a' | 'r', name: keyof typeof GOBLIN_SHEETS) =>
    `<g class="g gs${k}"><g class="gf${k}">${hasHelpers ? sheetRef(name) : GOBLIN_SHEETS[name]}</g></g>`
  const monster =
    `<g class="g gm"><g transform="scale(${GOBLIN_SCALE})" clip-path="url(#goblin-frame)">` +
    sheet('w', 'walk') +
    sheet('a', 'attack') +
    sheet('r', 'retreat') +
    `</g></g>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 16}" height="${H * 16}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">` +
    style(elapsedMs) +
    `<clipPath id="goblin-frame"><rect width="${GOBLIN_FRAME}" height="${GOBLIN_FRAME}"/></clipPath>` +
    (hasHelpers ? withHelpers(monster, GOBLIN_SHEETS, CREW, agents, elapsedMs) : monster) +
    `</svg>`
  )
}

/** What a reader hears for the goblin's layer. */
export const GOBLIN_ALT = 'A goblin walks up and strikes the tower'
