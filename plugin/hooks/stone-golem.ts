// The stone golem, drawn on a layer of its own over the battle strip while a
// blow plays, like the goblin (goblin.ts), on the same clock (blow.ts). It climbs
// out of broken, glowing ground, walks to the tower, raises its fists and slams
// them down (the hit lands on the blue burst, frame 4 of its attack sheet), backs
// away with its eyes on the tower, and sinks back into the earth.

import { BLOW_MS, phaseStart } from './blow'
import { FEET, framesCss, pc, showCss } from './goblin'
import { helpersFor, sheetDefs, sheetRef, withHelpers } from './helpers'
import type { Crew } from './helpers'
import { H, W } from './sky'
import { GOLEM_FRAME, GOLEM_SCALE, GOLEM_SHEETS } from './stone-golem-art'

/** A frame's size and top, in art pixels: its feet (row 126 of its 128 px frame) go on the plain. */
const FRAME_ART = GOLEM_FRAME * GOLEM_SCALE
const TOP = FEET - (FRAME_ART * 127) / 128
/** Its frame's top when it is all underground. */
const UNDER = TOP + FRAME_ART * 0.86
/** Where the frame's left edge climbs out, where it slams (the burst reaches the tower, x 270), and where it sinks. */
export const GOLEM_RISE_X = 198
export const GOLEM_ATTACK_X = 238
export const GOLEM_SINK_X = 224

/** The ground starts to break, it starts to climb, and it stands on the plain. */
const CLIMB_AT = 150
export const GOLEM_RISEN_AT = 1100
const ATTACK_AT = phaseStart('windup')
const RETREAT_AT = phaseStart('retreat')
/** It has backed away and starts to sink, and it is gone. */
export const GOLEM_SINK_AT = 4150
const GONE_AT = 4900

const WALK_MS = 800
const ATTACK_MS = 800

function style(elapsedMs: number): string {
  const across = (x: number) => `transform:translate(${x}px,0)`
  const down = (y: number) => `transform:translate(0,${Math.round(y * 100) / 100}px)`
  return (
    `<style>` +
    `svg{--d:-${Math.min(BLOW_MS, Math.max(0, elapsedMs))}ms}` +
    `.g{animation-delay:var(--d);animation-fill-mode:both;animation-duration:${BLOW_MS}ms;animation-timing-function:linear}` +
    // Across the plain, then up and down through it.
    `.gm{animation-name:gm}` +
    `@keyframes gm{0%,${pc(GOLEM_RISEN_AT)}%{${across(GOLEM_RISE_X)}}${pc(ATTACK_AT)}%,${pc(RETREAT_AT)}%{${across(GOLEM_ATTACK_X)}}` +
    `${pc(GOLEM_SINK_AT)}%,100%{${across(GOLEM_SINK_X)}}}` +
    `.gy{animation-name:gy}` +
    `@keyframes gy{0%,${pc(CLIMB_AT)}%{${down(UNDER)}}${pc(GOLEM_RISEN_AT)}%,${pc(GOLEM_SINK_AT)}%{${down(TOP)}}${pc(GONE_AT)}%,100%{${down(UNDER)}}}` +
    // The ground is broken only while it climbs out or sinks; loose rocks jump over it.
    `.gk{animation-name:gk}` +
    `@keyframes gk{0%{opacity:0}1%,${pc(GOLEM_RISEN_AT)}%{opacity:1}${pc(GOLEM_RISEN_AT + 250)}%,${pc(GOLEM_SINK_AT - 50)}%{opacity:0}` +
    `${pc(GOLEM_SINK_AT)}%,${pc(GONE_AT - 50)}%{opacity:1}100%{opacity:0}}` +
    `.gj{animation:gj 260ms linear var(--d) infinite alternate}.gj2{animation-delay:calc(var(--d) - 130ms)}` +
    `@keyframes gj{0%{transform:translate(0,0)}100%{transform:translate(0,-4px)}}` +
    showCss('walk', 0, ATTACK_AT) +
    showCss('attack', ATTACK_AT, RETREAT_AT) +
    showCss('retreat', RETREAT_AT, BLOW_MS) +
    `.gsw{animation-name:gs-walk}.gsa{animation-name:gs-attack}.gsr{animation-name:gs-retreat}` +
    framesCss('walk', GOLEM_FRAME) +
    framesCss('attack', GOLEM_FRAME) +
    framesCss('retreat', GOLEM_FRAME) +
    // It stands still while it climbs, then the walk loops; the attack and the retreat play once, and it sinks in the retreat's last pose.
    `.gfw{animation:gf-walk ${WALK_MS}ms steps(1) calc(var(--d) + ${GOLEM_RISEN_AT}ms) infinite both}` +
    `.gfa{animation:gf-attack ${ATTACK_MS}ms steps(1) calc(var(--d) + ${ATTACK_AT}ms) 1 both}` +
    `.gfr{animation:gf-retreat ${GOLEM_SINK_AT - RETREAT_AT}ms steps(1) calc(var(--d) + ${RETREAT_AT}ms) 1 both}` +
    // Reduced motion: it stands still at the tower, the ground whole, ready to strike.
    `@media (prefers-reduced-motion: reduce){` +
    `.g,.gfw,.gfa,.gfr,.gj{animation:none!important}` +
    `.gm{${across(GOLEM_ATTACK_X)}}.gy{${down(TOP)}}.gsw,.gsr,.gk{opacity:0}.gsa{opacity:1}}` +
    `</style>`
  )
}

const rect = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`

/** A rock `w` art px across: outline, stone, and a lit top left. */
const rock = (x: number, y: number, w: number) =>
  `<path fill="#0b0b16" d="M${x} ${y}h${w}v${w * 0.8}h-${w}z"/>` +
  `<path fill="#7d7ba2" d="M${x + 0.5} ${y + 0.4}h${w - 1}v${Math.round((w * 0.8 - 1) * 10) / 10}h-${w - 1}z"/>` +
  `<path fill="#d0cee0" d="M${x + 0.5} ${y + 0.4}h${w * 0.4}v.6h-${w * 0.4}z"/>`

/** The broken ground, round the middle of its frame: a glowing crack, rocks along it, and loose rocks and sparks in the air. */
const RUBBLE =
  `<g id="rubble" transform="translate(${FRAME_ART / 2} 0)">` +
  rect(-15, 55.4, 30, 1.6, '#12a0f0') + rect(-10, 55.6, 20, 0.8, '#dcffff') +
  rock(-18, 54, 4) + rock(13, 53.5, 4.5) + rock(-9, 55, 3) + rock(5, 55, 3.5) +
  `<g class="gj">` + rock(-20, 49, 2.5) + rock(17, 47, 3) + rect(-4, 52, 1, 2, '#4fdcff') + `</g>` +
  `<g class="gj gj2">` + rock(-14, 46, 2) + rock(21, 51, 2) + rect(9, 51, 1, 2.4, '#4fdcff') + rect(-12, 52, 1, 2, '#4fdcff') + `</g>` +
  `</g>`

/** Its helpers climb out of holes of their own, spread out to the left, then crowd the tower's foot. */
const CREW: Crew = {
  x: GOLEM_ATTACK_X + FRAME_ART / 2,
  y: FEET,
  spots: [[6, 5], [-13, 5], [12, 7], [-4, 7], [5, -2], [-19, 3], [2, 7], [-11, 7]],
  label: { x: 224, y: 19 },
  behind: [34, 9],
  closeFrom: GOLEM_RISEN_AT,
}

/** The stone golem's layer for a blow `elapsedMs` in, with a helper per subagent, see-through, the same 300 by 64 art pixels as the strip. */
export function golemSvg(elapsedMs: number, agents = 0): string {
  const sheet = (k: 'w' | 'a' | 'r', name: keyof typeof GOLEM_SHEETS) => `<g class="g gs${k}"><g class="gf${k}">${sheetRef(name)}</g></g>`
  const monster =
    `<g class="g gm"><g clip-path="url(#golem-ground)"><g class="g gy"><g transform="scale(${GOLEM_SCALE})" clip-path="url(#golem-frame)">` +
    sheet('w', 'walk') +
    sheet('a', 'attack') +
    sheet('r', 'retreat') +
    `</g></g></g><g class="g gk"><use href="#rubble"/></g></g>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 16}" height="${H * 16}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">` +
    style(elapsedMs) +
    `<defs>${RUBBLE}</defs>` +
    `<clipPath id="golem-frame"><rect width="${GOLEM_FRAME}" height="${GOLEM_FRAME}"/></clipPath>` +
    // Nothing of it shows below the plain.
    `<clipPath id="golem-ground"><rect y="-${H}" width="${FRAME_ART}" height="${H + FEET + 0.6}"/></clipPath>` +
    (helpersFor(agents) > 0 ? withHelpers(monster, GOLEM_SHEETS, CREW, agents, elapsedMs) : sheetDefs(GOLEM_SHEETS) + monster) +
    `</svg>`
  )
}

/** What a reader hears for the stone golem's layer. */
export const GOLEM_ALT = 'A stone golem climbs out of the ground and slams the tower with its fists'
