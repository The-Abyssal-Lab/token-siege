// The abyssal horror, drawn on a layer of its own over the battle strip while a
// blow plays, like the goblin (goblin.ts), on the same clock (blow.ts). It is the
// strongest, and the only one that changes the whole scene: night falls on the
// plain and the tower, it rises from a black pool between writhing tentacles,
// more of them seize the tower, and it breathes a cone of fire onto it (the hit
// lands as the fire gets there, on frame 4 of its attack sheet). Then it turns
// its back and sinks into the pool again.

import { BLOW_MS, phaseStart } from './blow'
import { HORROR_FRAME, HORROR_SCALE, HORROR_SHEETS } from './abyssal-horror-art'
import { FEET, framesCss, pc, showCss } from './goblin'
import { HELPER_SIZE, helpersFor, sheetDefs, sheetRef, withHelpers } from './helpers'
import type { Crew } from './helpers'
import { H, W } from './sky'

/** A frame's size and top, in art pixels: its feet (row 126 of its 128 px frame) go on the plain. */
const FRAME_ART = HORROR_FRAME * HORROR_SCALE
const TOP = FEET - (FRAME_ART * 127) / 128
/** Its frame's top when it is all in the pool. */
const UNDER = TOP + FRAME_ART * 0.95
/** Where the frame's left edge is when it rises and sinks, and when it breathes: clear of the bars, so its horns show. */
export const HORROR_POOL_X = 199
export const HORROR_ATTACK_X = 206
/** The middle of its body, from the frame's left edge. */
const MIDDLE = (FRAME_ART * 50) / 128

/** The fire: from its mouth (in the attack's frames 4 to 6) to the tower's stones. */
const round = (n: number) => Math.round(n * 100) / 100
const FIRE = { X: HORROR_ATTACK_X + FRAME_ART / 2, Y: round(TOP + (FRAME_ART * 43) / 128) }
export const HORROR_HIT_X = 275
const FIRE_LENGTH = HORROR_HIT_X - FIRE.X

/** The pool is open, it starts to rise, it stands on the plain, and the pool has shut. */
const POOL = { OPEN_AT: 350, SHUT_FROM: 1450, SHUT_AT: 1850 }
const RISE_AT = 350
export const HORROR_RISEN_AT = 1250
const ATTACK_AT = phaseStart('windup')
/** The fire leaves its mouth so it gets to the tower as the hit lands. */
const HIT_AT = phaseStart('impact')
const FIRE_AT = HIT_AT - 60
const RETREAT_AT = phaseStart('retreat')
/** The pool opens again, it starts to sink, and it is gone. */
const POOL_AGAIN = { OPEN_FROM: 3550, OPEN_AT: 3900 }
export const HORROR_SINK_AT = 4100
const GONE_AT = 4700

const WALK_MS = 1000
const ATTACK_MS = 800
/** How dark the night gets: the tower still shows through it. */
const NIGHT = 0.62

function style(elapsedMs: number): string {
  const across = (x: number) => `transform:translate(${x}px,0)`
  const down = (y: number) => `transform:translate(0,${round(y)}px)`
  const grown = (y: number) => `transform:scale(1,${y})`
  return (
    `<style>` +
    // --fire and --hit: how much longer a helper's fire is, and how far its burst is from where it would be.
    `svg{--d:-${Math.min(BLOW_MS, Math.max(0, elapsedMs))}ms;--fire:1;--hit:0px}` +
    `.g{animation-delay:var(--d);animation-fill-mode:both;animation-duration:${BLOW_MS}ms;animation-timing-function:linear}` +
    // Across the plain, then up and down through it.
    `.gm{animation-name:gm}` +
    `@keyframes gm{0%,${pc(HORROR_RISEN_AT)}%{${across(HORROR_POOL_X)}}${pc(ATTACK_AT)}%,${pc(RETREAT_AT)}%{${across(HORROR_ATTACK_X)}}${pc(HORROR_SINK_AT)}%,100%{${across(HORROR_POOL_X)}}}` +
    `.gy{animation-name:gy}` +
    `@keyframes gy{0%,${pc(RISE_AT)}%{${down(UNDER)}}${pc(HORROR_RISEN_AT)}%,${pc(HORROR_SINK_AT)}%{${down(TOP)}}${pc(GONE_AT)}%,100%{${down(UNDER)}}}` +
    // The pool opens twice, with tentacles round it each time; they sway all along.
    `.gp{animation-name:gp}` +
    `@keyframes gp{0%{transform:scale(0,.4)}${pc(POOL.OPEN_AT)}%,${pc(POOL.SHUT_FROM)}%{transform:scale(1,1)}${pc(POOL.SHUT_AT)}%,${pc(POOL_AGAIN.OPEN_FROM)}%{transform:scale(0,.4)}` +
    `${pc(POOL_AGAIN.OPEN_AT)}%,${pc(GONE_AT)}%{transform:scale(1,1)}99.5%,100%{transform:scale(0,.4)}}` +
    `.gt{animation-name:gt}` +
    `@keyframes gt{0%,5%{${grown(0)}}14%,24%{${grown(1)}}33%,${pc(POOL_AGAIN.OPEN_FROM + 100)}%{${grown(0)}}${pc(POOL_AGAIN.OPEN_AT + 100)}%,${pc(GONE_AT - 100)}%{${grown(1)}}98%,100%{${grown(0)}}}` +
    `.gw{animation:gw 420ms steps(1) var(--d) infinite}@keyframes gw{0%{transform:scale(1,1)}50%{transform:scale(-1,1)}}` +
    // Night falls, and tentacles seize the tower just before the hit.
    `.gn{animation-name:gn}@keyframes gn{0%{opacity:0}12%,${pc(4300)}%{opacity:${NIGHT}}100%{opacity:0}}` +
    `.gk{animation-name:gk}@keyframes gk{0%,${pc(2300)}%{${grown(0)}}${pc(2750)}%,${pc(3500)}%{${grown(1)}}${pc(3950)}%,100%{${grown(0)}}}` +
    // The fire rolls out, burns, and thins away; the burst opens on the tower as it gets there.
    `.gb{animation-name:gb}` +
    `@keyframes gb{0%,${pc(FIRE_AT) - 0.01}%{opacity:0;transform:scale(.1,.4)}${pc(FIRE_AT)}%{opacity:1}` +
    `${pc(HIT_AT)}%,${pc(HIT_AT + 250)}%{opacity:1;transform:scale(var(--fire),1)}${pc(HIT_AT + 380)}%{opacity:1;transform:scale(var(--fire),.12)}${pc(HIT_AT + 400)}%,100%{opacity:0;transform:scale(var(--fire),.1)}}` +
    `.gz{animation:gz 120ms steps(1) var(--d) infinite}@keyframes gz{0%{transform:scale(1,1)}50%{transform:scale(1,-1)}}` +
    `.gh{animation-name:gh}` +
    `@keyframes gh{0%,${pc(HIT_AT) - 0.01}%{opacity:0;transform:translate(var(--hit),0) scale(.3)}${pc(HIT_AT)}%{opacity:1}` +
    `${pc(HIT_AT + 90)}%{opacity:1;transform:translate(var(--hit),0) scale(1.25)}${pc(HIT_AT + 270)}%{opacity:1;transform:translate(var(--hit),0) scale(1.05)}` +
    `${pc(HIT_AT + 550)}%,100%{opacity:0;transform:translate(var(--hit),0) scale(.5)}}` +
    showCss('walk', 0, ATTACK_AT) +
    showCss('attack', ATTACK_AT, RETREAT_AT) +
    showCss('retreat', RETREAT_AT, BLOW_MS) +
    `.gsw{animation-name:gs-walk}.gsa{animation-name:gs-attack}.gsr{animation-name:gs-retreat}` +
    framesCss('walk', HORROR_FRAME) +
    // It holds its breath's fifth frame through the sixth, which is empty (scripts/build-art.mjs).
    framesCss('attack', HORROR_FRAME, false, 5) +
    framesCss('retreat', HORROR_FRAME) +
    // The walk loops from the start; the attack and the turn of its back play once, and it sinks with its back turned.
    `.gfw{animation:gf-walk ${WALK_MS}ms steps(1) var(--d) infinite both}` +
    `.gfa{animation:gf-attack ${ATTACK_MS}ms steps(1) calc(var(--d) + ${ATTACK_AT}ms) 1 both}` +
    `.gfr{animation:gf-retreat ${HORROR_SINK_AT - RETREAT_AT}ms steps(1) calc(var(--d) + ${RETREAT_AT}ms) 1 both}` +
    // Reduced motion: it stands still, its claws out at the tower, by the light of the usual night.
    `@media (prefers-reduced-motion: reduce){` +
    `.g,.gfw,.gfa,.gfr,.gw,.gz{animation:none!important}` +
    `.gm{${across(HORROR_ATTACK_X)}}.gy{${down(TOP)}}.gsw,.gsr,.gp,.gt,.gn,.gk,.gb,.gh{opacity:0}.gsa{opacity:1}}` +
    `</style>`
  )
}

/** An oval in rows one art pixel high, round 0 0. */
function oval(rx: number, ry: number, fill: string): string {
  let d = ''
  for (let y = -ry; y < ry; y++) {
    const half = Math.round(rx * Math.sqrt(1 - ((y + 0.5) / ry) ** 2) * 2) / 2
    if (half > 0) d += `M${-half} ${y}h${2 * half}v1h${-2 * half}z`
  }
  return `<path fill="${fill}" d="${d}"/>`
}

const POOL_ART = `<g id="pool">` + oval(30, 4, '#8a2cf4') + oval(28.5, 3, '#2a0a52') + oval(25, 2, '#05030d') + `</g>`

/** A tentacle standing on 0 0, `height` art pixels tall and `width` thick at its foot, curling more the higher it goes. */
function tentacle(id: string, height: number, width: number, curl: number, turn: number): string {
  const half = (n: number) => Math.round(n * 2) / 2
  let outline = ''
  let skin = ''
  let light = ''
  for (let y = 0; y < height; y++) {
    const up = y / height
    const x = half(curl * Math.sin(turn + up * 4.2) * up)
    const w = Math.max(1, half(width * (1 - up * 0.8)))
    const left = half(x - w / 2)
    outline += `M${left - 0.5} ${-y - 1}h${w + 1}v1h${-w - 1}z`
    skin += `M${left} ${-y - 1}h${w}v1h${-w}z`
    if (y % 3 !== 2) light += `M${left} ${-y - 1}h.5v1h-.5z`
  }
  return `<g id="${id}"><path fill="#14062e" d="${outline}"/><path fill="#7a2bb4" d="${skin}"/><path fill="#dc7cff" d="${light}"/></g>`
}

/** The same number between 0 and 1 for the same `i`, every time. */
function ragged(i: number): number {
  const v = Math.sin(i * 127.1 + 3) * 43758.5453
  return v - Math.floor(v)
}

/** A cone of fire from 0 0 to the right, in columns two art pixels wide: `from` to `to` high on each side, and up to `edge` more. */
function cone(length: number, from: number, to: number, edge: number, fill: string, seed: number): string {
  let d = ''
  for (let x = 0; x < length; x += 2) {
    const high = from + ((to - from) * x) / length
    const up = Math.round((high + ragged(x + seed) * edge) * 2) / 2
    const low = Math.round((high + ragged(x + seed + 50) * edge) * 2) / 2
    d += `M${x} ${-up}h2v${up + low}h-2z`
  }
  return `<path fill="${fill}" d="${d}"/>`
}

/** Dark violet, violet, pink, and white near its mouth. */
const FIRE_ART =
  `<g id="fire"><g class="gz">` +
  cone(FIRE_LENGTH, 2, 12, 5, '#5a14b8', 1) +
  cone(FIRE_LENGTH, 2, 9, 4, '#8a2cf4', 9) +
  cone(FIRE_LENGTH, 1, 5, 3, '#d06cff', 23) +
  cone(FIRE_LENGTH * 0.8, 1, 1.5, 1.5, '#fff4ff', 31) +
  `</g></g>`

/** An eight-pointed star round 0 0, `size` times 9 art pixels from its middle to its long points. */
function star(size: number, fill: string): string {
  const points = [[0, -9], [6, -6], [9, 0], [6, 6], [0, 9], [-6, 6], [-9, 0], [-6, -6]] as const
  const d = points.map(([x, y]) => {
    const l = Math.hypot(x, y)
    const nx = ((-y / l) * 2.2 * size).toFixed(1)
    const ny = ((x / l) * 2.2 * size).toFixed(1)
    return `M${nx} ${ny}L${round(x * size)} ${round(y * size)}L${-nx} ${-ny}z`
  })
  return `<path fill="${fill}" d="${d.join('')}"/>`
}

const BURST = `<g id="burst">` + star(1.5, '#5a14b8') + star(1.15, '#8a2cf4') + star(0.8, '#f09cff') + star(0.42, '#fff4ff') + `</g>`

const placed = (x: number, y: number, kind: string, art: string) => `<g transform="translate(${round(x)} ${y})"><g class="g ${kind}">${art}</g></g>`

/** Tentacles at [across, which drawing, how tall next to it], each swaying in its own time. */
const tentacles = (kind: string, x: number, y: number, all: readonly (readonly [number, string, number])[]) =>
  all
    .map(([dx, id, tall], i) =>
      placed(x + dx, y, kind, `<g transform="scale(1 ${tall})"><g class="gw" style="animation-delay:calc(var(--d) - ${i * 130}ms)"><use href="#${id}"/></g></g>`),
    )
    .join('')

/** Round the pool, and round the tower's foot, out of a pool of their own. */
const ROUND_POOL = tentacles('gt', HORROR_POOL_X + MIDDLE, FEET + 0.5, [[-24, 'arm', 0.7], [-15, 'arm', 1], [17, 'arm2', 1], [25, 'arm2', 0.65]])
const ROUND_TOWER = placed(282, 59, 'gk', `<use href="#pool" transform="scale(.8 .75)"/>`) + tentacles('gk', 0, 59, [[266, 'arm', 1], [274, 'arm2', 1.4], [288, 'arm', 1.35], [297, 'arm2', 0.9]])

/**
 * Its helpers rise from pools of their own, spread out to the left, and breathe
 * from either side of it. The farther back along the plain, the farther up it, so
 * no fire hides the ones in front. They are sized from the point its fire hits, so
 * theirs end there too; `style` makes up for how far from that their spot is.
 */
const CREW: Crew = {
  x: HORROR_HIT_X,
  y: FEET,
  spots: [[4, 7], [-42, 3], [-18, 5], [-64, 1], [13, -2], [-30, 4], [-53, 2], [-7, 6]],
  label: { x: 233, y: 7 },
  behind: [14, 9],
  closeFrom: HORROR_RISEN_AT,
  style: dx => `--fire:${round(1 - dx / (FIRE_LENGTH * HELPER_SIZE))};--hit:${round(-dx / HELPER_SIZE)}px`,
}

/** The horror's layer for a blow `elapsedMs` in, with a helper per subagent, see-through, the same 300 by 64 art pixels as the strip. */
export function horrorSvg(elapsedMs: number, agents = 0): string {
  const sheet = (k: 'w' | 'a' | 'r', name: keyof typeof HORROR_SHEETS) => `<g class="g gs${k}"><g class="gf${k}">${sheetRef(name)}</g></g>`
  const monster =
    placed(HORROR_POOL_X + MIDDLE, FEET, 'gp', `<use href="#pool"/>`) +
    `<g class="g gm"><g clip-path="url(#horror-ground)"><g class="g gy"><g transform="scale(${HORROR_SCALE})" clip-path="url(#horror-frame)">` +
    sheet('w', 'walk') +
    sheet('a', 'attack') +
    sheet('r', 'retreat') +
    `</g></g></g></g>` +
    placed(FIRE.X, FIRE.Y, 'gb', `<use href="#fire"/>`) +
    placed(HORROR_HIT_X, FIRE.Y, 'gh', `<use href="#burst"/>`)
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 16}" height="${H * 16}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">` +
    style(elapsedMs) +
    `<defs>${POOL_ART}${tentacle('arm', 25, 4, 5, 2)}${tentacle('arm2', 24, 4, 5, 3.6)}${FIRE_ART}${BURST}</defs>` +
    `<clipPath id="horror-frame"><rect width="${HORROR_FRAME}" height="${HORROR_FRAME}"/></clipPath>` +
    // Nothing of it shows below the plain.
    `<clipPath id="horror-ground"><rect y="-${H}" width="${FRAME_ART}" height="${H + FEET + 0.6}"/></clipPath>` +
    `<rect class="g gn" width="${W}" height="${H}" fill="#0a0220"/>` +
    ROUND_TOWER +
    (helpersFor(agents) > 0 ? withHelpers(monster, HORROR_SHEETS, CREW, agents, elapsedMs) : sheetDefs(HORROR_SHEETS) + monster) +
    ROUND_POOL +
    `</svg>`
  )
}

/** What a reader hears for the horror's layer. */
export const HORROR_ALT = 'Night falls, and an abyssal horror rises from a black pool and breathes fire on the tower'
