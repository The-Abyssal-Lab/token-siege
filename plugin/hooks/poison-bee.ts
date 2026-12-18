// The poison bee, drawn on a layer of its own over the battle strip while a
// blow plays, like the goblin (goblin.ts), on the same clock (blow.ts). It
// fades in high on the left, weaves across the sky to the upper tower, holds
// still to spray its venom (the hit lands on the spray, frame 4 of its attack
// sheet), then backs away up and left, still facing the tower, fading.

import { BLOW_MS, phaseStart } from './blow'
import { framesCss, pc, showCss } from './goblin'
import { BEE_FRAME, BEE_SCALE, BEE_SHEETS } from './poison-bee-art'
import { helpersFor, sheetRef, withHelpers } from './helpers'
import type { Crew } from './helpers'
import { H, W } from './sky'

/** A frame's size, in art pixels. */
const FRAME_ART = BEE_FRAME * BEE_SCALE

/** Where the middle of its frame is, in art pixels: fading in, spraying (the venom reaches the tower), gone. */
export const BEE_START = { x: 180, y: 28 } as const
export const BEE_ATTACK = { x: 265, y: 26 } as const
export const BEE_EXIT = { x: 205, y: 13 } as const

/** How far it bobs up and down flying in and backing away, and how long one bob takes. */
const BOB_IN = 5
const BOB_OUT = 3
const BOB_MS = 1300

/** One beat of the fly sheet: twice the goblin's pace, or the wings look slow. */
const FLY_MS = 400
const ATTACK_MS = 800
/** The path is drawn as a keyframe every so often, straight in between. */
const STEP_MS = 100

const ATTACK_AT = phaseStart('windup')
const RETREAT_AT = phaseStart('retreat')
const RETREAT_MS = BLOW_MS - RETREAT_AT

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const bob = (ms: number) => Math.sin((ms / BOB_MS) * 2 * Math.PI)

/** The middle of its frame `ms` into the blow, in art pixels. */
export function beeAt(ms: number): { x: number; y: number } {
  if (ms < ATTACK_AT) {
    const t = Math.max(0, ms) / ATTACK_AT
    // The bob dies down over the last fifth, so it arrives steady.
    const steady = Math.min(1, (1 - t) * 5)
    return { x: mix(BEE_START.x, BEE_ATTACK.x, t), y: mix(BEE_START.y, BEE_ATTACK.y, t) + BOB_IN * bob(ms) * steady }
  }
  if (ms <= RETREAT_AT) return BEE_ATTACK
  const t = Math.min(1, (ms - RETREAT_AT) / RETREAT_MS)
  return {
    x: mix(BEE_ATTACK.x, BEE_EXIT.x, t * (0.6 + 0.4 * t)),
    y: mix(BEE_ATTACK.y, BEE_EXIT.y, t * t * (3 - 2 * t)) + BOB_OUT * bob(ms - RETREAT_AT) * t,
  }
}

/** The transform that puts its frame's middle at a point. */
function place({ x, y }: { x: number; y: number }): string {
  const px = (n: number) => Math.round((n - FRAME_ART / 2) * 100) / 100
  return `transform:translate(${px(x)}px,${px(y)}px)`
}

function style(elapsedMs: number): string {
  const path = Array.from({ length: BLOW_MS / STEP_MS + 1 }, (_, i) => `${pc(i * STEP_MS)}%{${place(beeAt(i * STEP_MS))}}`).join('')
  return (
    `<style>` +
    `svg{--d:-${Math.min(BLOW_MS, Math.max(0, elapsedMs))}ms}` +
    `.g{animation-delay:var(--d);animation-fill-mode:both;animation-duration:${BLOW_MS}ms;animation-timing-function:linear}` +
    `.go{animation-name:go}.gm{animation-name:gm}` +
    `@keyframes go{0%{opacity:0}${pc(phaseStart('approach'))}%{opacity:1}${pc(RETREAT_AT + RETREAT_MS / 2)}%{opacity:1}100%{opacity:0}}` +
    `@keyframes gm{${path}}` +
    showCss('fly', 0, ATTACK_AT) +
    showCss('attack', ATTACK_AT, RETREAT_AT) +
    showCss('retreat', RETREAT_AT, BLOW_MS) +
    `.gsf{animation-name:gs-fly}.gsa{animation-name:gs-attack}.gsr{animation-name:gs-retreat}` +
    framesCss('fly') +
    framesCss('attack') +
    framesCss('retreat') +
    // The wings beat from the start; the attack plays once from the wind-up. The retreat plays
    // once, stretched over its phase: the bee shrinks in it, so a loop would pop it back to full size.
    `.gff{animation:gf-fly ${FLY_MS}ms steps(1) var(--d) infinite both}` +
    `.gfa{animation:gf-attack ${ATTACK_MS}ms steps(1) calc(var(--d) + ${ATTACK_AT}ms) 1 both}` +
    `.gfr{animation:gf-retreat ${RETREAT_MS}ms steps(1) calc(var(--d) + ${RETREAT_AT}ms) 1 both}` +
    // Reduced motion: the bee hangs still at the tower, ready to strike.
    `@media (prefers-reduced-motion: reduce){` +
    `.g,.gff,.gfa,.gfr{animation:none!important}` +
    `.gm{${place(BEE_ATTACK)}}.gsf,.gsr{opacity:0}.gsa{opacity:1}}` +
    `</style>`
  )
}

/** Its helpers swarm up and down the tower's side. */
const CREW: Crew = {
  ...BEE_ATTACK,
  spots: [[4, 12], [7, -11], [4, 19], [4, 26], [-3, 15], [0, -8], [-3, 22], [-9, 12]],
  label: { x: 225, y: 56 },
}

/** The bee's layer for a blow `elapsedMs` in, with a helper per subagent, see-through, the same 300 by 64 art pixels as the strip. */
export function beeSvg(elapsedMs: number, agents = 0): string {
  const hasHelpers = helpersFor(agents) > 0
  const sheet = (k: 'f' | 'a' | 'r', name: keyof typeof BEE_SHEETS) =>
    `<g class="g gs${k}"><g class="gf${k}">${hasHelpers ? sheetRef(name) : BEE_SHEETS[name]}</g></g>`
  const monster =
    `<g class="g go"><g class="g gm"><g transform="scale(${BEE_SCALE})" clip-path="url(#bee-frame)">` +
    sheet('f', 'fly') +
    sheet('a', 'attack') +
    sheet('r', 'retreat') +
    `</g></g></g>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 16}" height="${H * 16}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">` +
    style(elapsedMs) +
    `<clipPath id="bee-frame"><rect width="${BEE_FRAME}" height="${BEE_FRAME}"/></clipPath>` +
    (hasHelpers ? withHelpers(monster, BEE_SHEETS, CREW, agents, elapsedMs) : monster) +
    `</svg>`
  )
}

/** What a reader hears for the bee's layer. */
export const BEE_ALT = 'A poison bee flies up and sprays the tower with venom'
