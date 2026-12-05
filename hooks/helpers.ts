// The little helpers: one more monster, at a smaller size, for each subagent
// the prompt used, up to MAX_HELPERS; past that a label says how many more.
// They run up behind the monster that deals the hit (goblin.ts, poison-bee.ts),
// crowd the tower and strike all together, each a moment after the one before.
// They are the same drawing as the big one: the sheets are in the layer once,
// and every monster on it points to them, so the layer still fits one Svg.

import { BLOW_MS, phaseStart } from './blow'
import { clamp } from './format'

/** The most helpers drawn, however many subagents the prompt used. */
export const MAX_HELPERS = 8

/** A helper's size next to the big monster's. */
export const HELPER_SIZE = 0.62
/** One walk stride of a helper: shorter legs, quicker steps. */
const STRIDE_MS = 400
/** How long after the big monster the first helper starts, and each next one after it. */
const FIRST_LAG_MS = 40
const LAG_MS = 35
/**
 * How far behind its way in helper 0 starts, and each next one after it, in
 * art px. The first number also makes up for the way in itself being drawn at
 * HELPER_SIZE (about 31 px shorter), or the helpers would walk hidden by the big one.
 */
const FIRST_BEHIND = 41
const BEHIND = 7

/** How one kind of monster brings its helpers. All in art pixels. */
export type Crew = {
  /** The point of the big monster its helpers are sized and placed from, where it strikes. */
  x: number
  y: number
  /** Where each helper strikes, from that point: across, then down. A negative `down` is behind the big one. */
  spots: readonly (readonly [number, number])[]
  /** The middle of the "+52 MORE" label. */
  label: { x: number; y: number }
  /** How far behind its way in helper 0 starts, and each next one after it: FIRST_BEHIND and BEHIND unless given. */
  behind?: readonly [number, number]
  /** When its helpers start to close up, in ms: at once unless given (the spiders land first). */
  closeFrom?: number
  /** More CSS variables for each helper, for what must not shrink with it; `dx` is how far across its spot is. */
  style?: string | ((dx: number) => string)
}

/** How many helpers a prompt with `agents` subagents brings. */
export function helpersFor(agents: number): number {
  return clamp(Math.floor(agents), 0, MAX_HELPERS)
}

/** How long after the big monster helper `i` starts, in ms. */
export function helperLag(i: number): number {
  return FIRST_LAG_MS + i * LAG_MS
}

/** What stands in for a sheet inside a monster drawn with helpers. */
export function sheetRef(name: string): string {
  return `<use href="#sheet-${name}"/>`
}

/** Each sheet once, for sheetRef() to point to. */
export function sheetDefs(sheets: Record<string, string>): string {
  return `<defs>${Object.entries(sheets).map(([name, art]) => `<g id="sheet-${name}">${art}</g>`).join('')}</defs>`
}

/**
 * The big monster with its helpers round it. `monster` is its animated drawing,
 * with sheetRef() in place of each of its `sheets`.
 */
export function withHelpers(monster: string, sheets: Record<string, string>, crew: Crew, agents: number, elapsedMs: number): string {
  const elapsed = clamp(elapsedMs, 0, BLOW_MS)
  const [first, each] = crew.behind ?? [FIRST_BEHIND, BEHIND]
  const extra = (dx: number) => {
    const css = typeof crew.style === 'function' ? crew.style(dx) : crew.style
    return css ? `;${css}` : ''
  }
  const helpers = crew.spots.slice(0, helpersFor(agents)).map(([dx, dy], i) => ({
    dy,
    // Strung out behind the big one at the start, none above its way in (the bars are there), they close up on the way to the tower.
    svg:
      `<g class="helper" style="--d:${helperLag(i) - elapsed}ms;--sx:${-first - i * each}px;--sy:${Math.max(0, -dy)}px${extra(dx)}"><g class="g gc">` +
      `<g transform="translate(${crew.x + dx} ${crew.y + dy}) scale(${HELPER_SIZE}) translate(${-crew.x} ${-crew.y})">${monster}</g></g></g>`,
  }))
  // The farthest first, so the nearer ones are drawn over them.
  helpers.sort((a, b) => a.dy - b.dy)
  const behind = helpers.filter(h => h.dy < 0)
  const front = helpers.filter(h => h.dy >= 0)
  const closeUp = (phaseStart('windup') / BLOW_MS) * 100
  const start = crew.closeFrom ? `0%,${(crew.closeFrom / BLOW_MS) * 100}%` : '0%'
  const more = Math.floor(agents) - MAX_HELPERS
  return (
    `<style>` +
    `.gc{animation-name:gc}@keyframes gc{${start}{transform:translate(var(--sx),var(--sy))}${closeUp}%,100%{transform:translate(0,0)}}` +
    `.helper .gfw{animation-duration:${STRIDE_MS}ms}` +
    `.gl{animation-name:gl}@keyframes gl{0%{opacity:0}10%,75%{opacity:1}100%{opacity:0}}` +
    `</style>` +
    sheetDefs(sheets) +
    behind.map(h => h.svg).join('') +
    monster +
    front.map(h => h.svg).join('') +
    (more > 0
      ? `<g class="g gl"><text x="${crew.label.x}" y="${crew.label.y}" text-anchor="middle" font-size="6" fill="#f18acb" font-family="monospace" font-weight="bold" stroke="#000" stroke-width="0.6" paint-order="stroke">+${more} MORE</text></g>`
      : '')
  )
}
