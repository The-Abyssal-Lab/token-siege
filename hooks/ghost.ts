// The ghost that haunts the Battle log while a background task runs: its 8 idle
// frames, looping, with a slow float up and down. The animation is CSS inside
// the picture, so it runs without redrawing the pane, and only while it is shown.

import { GHOST_BODY, GHOST_BOX, GHOST_FRAME, GHOST_IDLE } from './ghost-art'
import type { PixelImg } from './pixel-ui'

/** Each idle frame's time: 8 of them make one loop. */
const FRAME_MS = 150
const LOOP_MS = 8 * FRAME_MS
/** How far it floats, in pixels. */
const FLOAT_PX = 3

let made: PixelImg | null = null

/** The floating ghost, at one CSS pixel per cell. Still, when the person asks for less motion. */
export function ghostPicture(): PixelImg {
  if (made) return made
  const { x, y, w, h } = GHOST_BOX
  const tall = h + FLOAT_PX
  const frames = Array.from(
    { length: 8 },
    (_, i) => `${i * 12.5}%{transform:translate(${-(i % 4) * GHOST_FRAME}px,${-Math.floor(i / 4) * GHOST_FRAME}px)}`,
  ).join('')
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${tall}" viewBox="0 0 ${w} ${tall}" shape-rendering="crispEdges">` +
    `<style>.i{animation:i ${LOOP_MS}ms steps(1) infinite}.f{animation:f ${LOOP_MS * 2}ms steps(${FLOAT_PX}) infinite alternate}` +
    `@keyframes i{${frames}}@keyframes f{0%{transform:translate(0,${FLOAT_PX}px)}100%{transform:translate(0,0)}}` +
    `@media (prefers-reduced-motion:reduce){.i,.f{animation:none}}</style>` +
    `<clipPath id="c"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>` +
    `<g class="f"><g transform="translate(${-x} ${-y})"><g clip-path="url(#c)"><g class="i">${GHOST_IDLE}</g></g>${GHOST_BODY}</g></g></svg>`
  made = { source, w, h: tall }
  return made
}
