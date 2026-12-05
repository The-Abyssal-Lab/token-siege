// The strip's top-left button panel: each tile is one pixel-art picture, the
// icon (hooks/ui-art.ts) with its word under it in the pixel font
// (pixel-ui.ts). A Button holds only system text, so the word is drawn here, as
// pixels, and each tile has a blank Button laid over it (register.tsx lays them out).

import { textCells, textPath } from './pixel-ui'
import { UI_ICON, UI_ICONS } from './ui-art'

export type IconName = keyof typeof UI_ICONS

/** The panel's navy background, and the words' pink. */
export const PANEL_BG = '#19213B'
export const PANEL_WORD = '#F18ACB'

/** Each tile's word. */
export const TILE_WORD: Record<IconName, string> = { close: 'CLOSE', tower: 'TOWER', inventory: 'ITEMS', log: 'LOG' }

/** Screen pixels per font pixel, and the gaps and margins, in screen pixels. */
const DOT = 2
const GAP_ABOVE = 2
const PAD_BELOW = 3
/** Space on each side of a tile, so neighbouring words don't touch. */
const SIDE = 3 * DOT

/** Width of a word in screen pixels. */
function wordWidth(word: string): number {
  return textCells(word) * DOT
}

/** The tile's size in CSS pixels: the icon at one pixel per source pixel, the word under it. */
export const TILE_W = Math.max(UI_ICON, ...Object.values(TILE_WORD).map(wordWidth)) + 2 * SIDE
export const TILE_H = UI_ICON + GAP_ABOVE + 5 * DOT + PAD_BELOW

/** One tile, icon over word, as a crisp stand-alone SVG. */
export function tileSvg(name: IconName): string {
  const word = TILE_WORD[name]
  const iconX = (TILE_W - UI_ICON) / 2
  const wordX = Math.round((TILE_W - wordWidth(word)) / 2)
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_W}" height="${TILE_H}" viewBox="0 0 ${TILE_W} ${TILE_H}" shape-rendering="crispEdges">` +
    `<g transform="translate(${iconX} 0)">${UI_ICONS[name]}</g>` +
    textPath(word, wordX, UI_ICON + GAP_ABOVE, DOT, PANEL_WORD) +
    `</svg>`
  )
}

/**
 * What each Button shows: blank braille cells, invisible but not trimmed away,
 * so the Button laid over its tile has something to be pressed on.
 */
export const BLANK = '⠀⠀'

/**
 * No hover look on the tiles: the pointer would otherwise invert the blank
 * characters into a highlight block. Every colour the hover sets stays clear.
 */
export const NO_HOVER = { color: 'transparent', backgroundColor: 'transparent', inverse: false } as const
