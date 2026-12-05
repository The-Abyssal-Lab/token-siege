// What context rot lays over the scenery picture: a tint over the sky, mist
// along the horizon, a crack per compaction and, at the end, lightning. The
// picture itself is drawn once, in its own layer (see scenery.ts). This
// overlay is drawn once per stage and crack count.

import type { RotStage } from './rot'

/** The strip's coordinate space, in art pixels. */
export const W = 300
export const H = 64
export const HORIZON = 44

type Look = {
  /** A see-through colour over the sky, so the stage reads at a glance. */
  tint: string
  tintOpacity: number
  mist: number
  mistColor: string
  hasLightning: boolean
}

export const LOOKS: Record<RotStage, Look> = {
  fresh: { tint: '#000000', tintOpacity: 0, mist: 0, mistColor: '#ffffff', hasLightning: false },
  hazy: { tint: '#8a8aa0', tintOpacity: 0.18, mist: 0.12, mistColor: '#d8dae8', hasLightning: false },
  rotting: { tint: '#3a6a28', tintOpacity: 0.28, mist: 0.22, mistColor: '#8fae7a', hasLightning: false },
  rotten: { tint: '#8a1010', tintOpacity: 0.35, mist: 0.38, mistColor: '#7a3a3a', hasLightning: true },
}

/** One jagged crack per compaction, at fixed places in the sky. */
const CRACKS = [
  '196,2 199,8 196,12 200,18 198,24',
  '52,0 49,6 53,10 50,16',
  '250,18 246,22 249,27 245,33',
  '140,18 144,23 141,28 146,34',
]

function cracksSvg(n: number): string {
  return CRACKS.slice(0, n)
    .map(
      pts =>
        `<polyline points="${pts}" fill="none" stroke="#000" stroke-opacity="0.55" stroke-width="0.8"/>` +
        `<polyline points="${pts}" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="0.3" transform="translate(0.6 0)"/>`,
    )
    .join('')
}

const cache = new Map<string, string>()

/** The rot overlay for a stage and a crack count; cached, so it is drawn once each. */
export function skySvg(stage: RotStage, cracks: number): string {
  const key = `${stage}:${cracks}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const look = LOOKS[stage]
  const tint =
    look.tintOpacity > 0
      ? `<rect x="0" y="0" width="${W}" height="${HORIZON + 2}" fill="${look.tint}" fill-opacity="${look.tintOpacity}"/>`
      : ''
  const mist =
    look.mist > 0
      ? `<rect x="0" y="${HORIZON - 16}" width="${W}" height="10" fill="${look.mistColor}" fill-opacity="${look.mist * 0.6}"/>` +
        `<rect x="0" y="${HORIZON - 7}" width="${W}" height="9" fill="${look.mistColor}" fill-opacity="${look.mist}"/>`
      : ''
  const lightning = look.hasLightning
    ? `<polyline class="a bolt-sky" points="232,0 226,10 231,11 222,24" fill="none" stroke="#ffe0e0" stroke-width="0.8"/>`
    : ''
  const svg = tint + cracksSvg(cracks) + lightning + mist
  cache.set(key, svg)
  return svg
}
