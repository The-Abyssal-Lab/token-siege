// The skeleton king, drawn on a layer of its own over the battle strip while a
// blow plays, like the goblin (goblin.ts), on the same clock (blow.ts). He is the
// one that strikes from afar: he steps out of a glowing portal, walks a little
// way, charges his staff and fires a beam across the plain into the tower (the
// hit lands as it gets there, on frame 4 of his attack sheet), then turns his
// back and leaves through another portal.

import { BLOW_MS, phaseStart } from './blow'
import { FEET, framesCss, pc, showCss } from './goblin'
import { HELPER_SIZE, helpersFor, sheetDefs, sheetRef, withHelpers } from './helpers'
import type { Crew } from './helpers'
import { KING_FRAME, KING_SCALE, KING_SHEETS } from './skeleton-king-art'
import { H, W } from './sky'

/** A frame's size and top, in art pixels: his feet (row 126 of his 128 px frame) go on the plain. */
const FRAME_ART = KING_FRAME * KING_SCALE
const TOP = FEET - (FRAME_ART * 127) / 128
/** Where the frame's left edge is when he steps out, when he fires, and when he leaves. */
export const KING_START_X = 168
export const KING_ATTACK_X = 194
export const KING_LEAVE_X = 190
/** The middle of his body, from the frame's left edge: where his portals open. */
const MIDDLE = (FRAME_ART * 55) / 128

/** The beam: from his staff's head (in the attack's frame 4) to the tower's stones. */
const BEAM = { X: KING_ATTACK_X + (FRAME_ART * 116) / 128, Y: Math.round((TOP + (FRAME_ART * 66) / 128) * 100) / 100 }
export const KING_HIT_X = 274
const BEAM_LENGTH = KING_HIT_X - BEAM.X

/** The first portal is open, he starts to show, he is out, and it has shut behind him. */
const OPEN_AT = 350
const SHOW_AT = 450
const OUT_AT = 1000
const SHUT_AT = 1500
const ATTACK_AT = phaseStart('windup')
/** The beam leaves the staff so it gets to the tower as the hit lands. */
const HIT_AT = phaseStart('impact')
const BEAM_AT = HIT_AT - 50
const RETREAT_AT = phaseStart('retreat')
/** The second portal opens, he walks into it, he is gone, and it has shut. */
const LEAVE = { OPEN_FROM: 3500, OPEN_AT: 3850, IN_AT: 4200, GONE_AT: 4600, SHUT_AT: 4950 }

const WALK_MS = 1000
const ATTACK_MS = 800
const RETREAT_MS = 1000

function style(elapsedMs: number): string {
  const at = (x: number) => `transform:translate(${x}px,${TOP}px)`
  return (
    `<style>` +
    // --beam and --hit: how much longer a helper's beam is, and how far its burst is from where it would be.
    `svg{--d:-${Math.min(BLOW_MS, Math.max(0, elapsedMs))}ms;--beam:1;--hit:0px}` +
    `.g{animation-delay:var(--d);animation-fill-mode:both;animation-duration:${BLOW_MS}ms;animation-timing-function:linear}` +
    `.gm{animation-name:gm}` +
    `@keyframes gm{0%,${pc(SHOW_AT)}%{${at(KING_START_X)};opacity:0}${pc(SHOW_AT + 300)}%{opacity:1}${pc(OUT_AT)}%{${at(KING_START_X + 6)}}` +
    `${pc(ATTACK_AT)}%,${pc(RETREAT_AT)}%{${at(KING_ATTACK_X)}}${pc(LEAVE.IN_AT)}%{opacity:1}${pc(LEAVE.GONE_AT)}%,100%{${at(KING_LEAVE_X)};opacity:0}}` +
    // The two portals, each opening from a slit and shutting to one.
    `.gp{animation-name:gp}@keyframes gp{0%{transform:scale(0,.3)}${pc(OPEN_AT)}%,${pc(OUT_AT + 150)}%{transform:scale(1,1)}${pc(SHUT_AT)}%,100%{transform:scale(0,.3)}}` +
    `.gq{animation-name:gq}@keyframes gq{0%,${pc(LEAVE.OPEN_FROM)}%{transform:scale(0,.3)}${pc(LEAVE.OPEN_AT)}%,${pc(LEAVE.GONE_AT)}%{transform:scale(1,1)}${pc(LEAVE.SHUT_AT)}%,100%{transform:scale(0,.3)}}` +
    `.gw{animation:gw 500ms steps(2) var(--d) infinite}@keyframes gw{0%{transform:scale(1,1)}100%{transform:scale(-1,-1)}}` +
    // The beam shoots out, holds, and thins away; the burst opens on the tower as it gets there.
    `.gb{animation-name:gb}` +
    `@keyframes gb{0%,${pc(BEAM_AT) - 0.01}%{opacity:0;transform:scale(.05,1)}${pc(BEAM_AT)}%{opacity:1}` +
    `${pc(HIT_AT)}%,${pc(HIT_AT + 180)}%{opacity:1;transform:scale(var(--beam),1)}${pc(HIT_AT + 330)}%{opacity:1;transform:scale(var(--beam),.15)}${pc(HIT_AT + 350)}%,100%{opacity:0;transform:scale(var(--beam),.1)}}` +
    `.gh{animation-name:gh}` +
    `@keyframes gh{0%,${pc(HIT_AT) - 0.01}%{opacity:0;transform:translate(var(--hit),0) scale(.3)}${pc(HIT_AT)}%{opacity:1}` +
    `${pc(HIT_AT + 90)}%{opacity:1;transform:translate(var(--hit),0) scale(1)}${pc(HIT_AT + 250)}%{opacity:1;transform:translate(var(--hit),0) scale(.85)}` +
    `${pc(HIT_AT + 500)}%,100%{opacity:0;transform:translate(var(--hit),0) scale(.5)}}` +
    showCss('walk', 0, ATTACK_AT) +
    showCss('attack', ATTACK_AT, RETREAT_AT) +
    showCss('retreat', RETREAT_AT, BLOW_MS) +
    `.gsw{animation-name:gs-walk}.gsa{animation-name:gs-attack}.gsr{animation-name:gs-retreat}` +
    framesCss('walk', KING_FRAME) +
    framesCss('attack', KING_FRAME) +
    framesCss('retreat', KING_FRAME) +
    // The walk loops from the start; the attack and the turn of his back play once.
    `.gfw{animation:gf-walk ${WALK_MS}ms steps(1) var(--d) infinite both}` +
    `.gfa{animation:gf-attack ${ATTACK_MS}ms steps(1) calc(var(--d) + ${ATTACK_AT}ms) 1 both}` +
    `.gfr{animation:gf-retreat ${RETREAT_MS}ms steps(1) calc(var(--d) + ${RETREAT_AT}ms) 1 both}` +
    // Reduced motion: he stands still, his staff raised at the tower, with no portal and no beam.
    `@media (prefers-reduced-motion: reduce){` +
    `.g,.gfw,.gfa,.gfr,.gw{animation:none!important}` +
    `.gm{${at(KING_ATTACK_X)};opacity:1}.gsw,.gsr,.gp,.gq,.gb,.gh{opacity:0}.gsa{opacity:1}}` +
    `</style>`
  )
}

const num = (n: number) => Math.round(n * 100) / 100
const rect = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${fill}"/>`

/** An oval in rows one art pixel high, round 0 0. */
function oval(rx: number, ry: number, fill: string): string {
  let d = ''
  for (let y = -ry; y < ry; y++) {
    const half = Math.round(rx * Math.sqrt(1 - ((y + 0.5) / ry) ** 2) * 2) / 2
    if (half > 0) d += `M${-half} ${y}h${2 * half}v1h${-2 * half}z`
  }
  return `<path fill="${fill}" d="${d}"/>`
}

/** A portal round 0 0: a glowing ring on the dark, with streaks turning in it. */
const PORTAL =
  `<g id="portal">` +
  oval(11, 19, '#4a148c') + oval(10, 18, '#b45cff') + oval(8.5, 16, '#8a2cf4') + oval(7, 14, '#2a0a52') +
  `<g class="gw">` +
  rect(-5, -8, 3, 1, '#b45cff') + rect(-2, -10, 4, 1, '#e09cff') + rect(2, 5, 4, 1, '#b45cff') +
  rect(-3, 8, 4, 1, '#8a2cf4') + rect(3, -3, 2, 1, '#e09cff') + rect(-5, 2, 3, 1, '#8a2cf4') +
  `</g></g>`

/** The beam from 0 0 to the right: violet with a ragged edge, paler inside, white at its heart. */
const BEAM_ART =
  `<g id="beam">` +
  rect(-1, -2.5, BEAM_LENGTH + 1, 5, '#8a2cf4') +
  [0.1, 0.28, 0.45, 0.66, 0.84].map((part, i) => rect(BEAM_LENGTH * part, i % 2 ? 2.5 : -3.5, 5, 1, '#8a2cf4')).join('') +
  rect(-1, -1.5, BEAM_LENGTH + 1, 3, '#e09cff') + rect(-1, -0.5, BEAM_LENGTH + 1, 1, '#fff4ff') +
  `</g>`

/** An eight-pointed star round 0 0, `size` times 9 art pixels from its middle to its long points. */
function star(size: number, fill: string): string {
  const points = [[0, -9], [6, -6], [9, 0], [6, 6], [0, 9], [-6, 6], [-9, 0], [-6, -6]] as const
  const d = points.map(([x, y]) => {
    const l = Math.hypot(x, y)
    const nx = ((-y / l) * 2.2 * size).toFixed(1)
    const ny = ((x / l) * 2.2 * size).toFixed(1)
    return `M${nx} ${ny}L${num(x * size)} ${num(y * size)}L${-nx} ${-ny}z`
  })
  return `<path fill="${fill}" d="${d.join('')}"/>`
}

const BURST = `<g id="burst">` + star(1.15, '#8a2cf4') + star(0.8, '#e09cff') + star(0.42, '#fff4ff') + `</g>`

/**
 * His helpers step out of portals of their own, spread out to the left, and fire
 * from between him and the tower. They are sized from the point his beam hits, so
 * theirs end there too; `style` makes up for how far from that their spot is.
 */
const CREW: Crew = {
  x: KING_HIT_X,
  y: FEET,
  spots: [[6, 4], [-10, 6], [12, 7], [-2, -2], [-20, 7], [2, 7], [-14, 2], [10, -1]],
  label: { x: 249, y: 25 },
  behind: [14, 9],
  closeFrom: SHUT_AT,
  style: dx => `--beam:${num(1 - dx / (BEAM_LENGTH * HELPER_SIZE))};--hit:${num(-dx / HELPER_SIZE)}px`,
}

/** The skeleton king's layer for a blow `elapsedMs` in, with a helper per subagent, see-through, the same 300 by 64 art pixels as the strip. */
export function kingSvg(elapsedMs: number, agents = 0): string {
  const sheet = (k: 'w' | 'a' | 'r', name: keyof typeof KING_SHEETS) => `<g class="g gs${k}"><g class="gf${k}">${sheetRef(name)}</g></g>`
  const placed = (x: number, y: number, kind: string, id: string) => `<g transform="translate(${num(x)} ${y})"><g class="g ${kind}"><use href="#${id}"/></g></g>`
  const monster =
    placed(KING_START_X + MIDDLE, 38, 'gp', 'portal') +
    placed(KING_LEAVE_X + MIDDLE, 38, 'gq', 'portal') +
    `<g class="g gm"><g transform="scale(${KING_SCALE})" clip-path="url(#king-frame)">` +
    sheet('w', 'walk') +
    sheet('a', 'attack') +
    sheet('r', 'retreat') +
    `</g></g>` +
    placed(BEAM.X, BEAM.Y, 'gb', 'beam') +
    placed(KING_HIT_X, BEAM.Y, 'gh', 'burst')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 16}" height="${H * 16}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">` +
    style(elapsedMs) +
    `<defs>${PORTAL}${BEAM_ART}${BURST}</defs>` +
    `<clipPath id="king-frame"><rect width="${KING_FRAME}" height="${KING_FRAME}"/></clipPath>` +
    (helpersFor(agents) > 0 ? withHelpers(monster, KING_SHEETS, CREW, agents, elapsedMs) : sheetDefs(KING_SHEETS) + monster) +
    `</svg>`
  )
}

/** What a reader hears for the skeleton king's layer. */
export const KING_ALT = 'A skeleton king steps out of a portal and blasts the tower with a beam from his staff'
