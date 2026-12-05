// Pixel-art pieces for the Tower sheet and the strip's button tiles, all
// pictures (the app draws text only in its system font, borders as rounded
// cards and Buttons as native buttons): a 5-pixel-high font, segmented bars,
// bevelled buttons and stretched pixel bands.

/** The font: rows top to bottom, 1 lit. Most glyphs are 3 wide. */
const FONT: Record<string, string[]> = {
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '111', '100', '111'],
  F: ['111', '100', '111', '100', '100'],
  G: ['111', '100', '101', '101', '111'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  J: ['001', '001', '001', '101', '111'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['10001', '11011', '10101', '10001', '10001'],
  N: ['1001', '1101', '1011', '1001', '1001'],
  O: ['111', '101', '101', '101', '111'],
  P: ['111', '101', '111', '100', '100'],
  Q: ['111', '101', '101', '111', '001'],
  R: ['110', '101', '110', '101', '101'],
  S: ['111', '100', '111', '001', '111'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  W: ['10001', '10001', '10101', '10101', '01010'],
  X: ['101', '101', '010', '101', '101'],
  Y: ['101', '101', '010', '010', '010'],
  Z: ['111', '001', '010', '100', '111'],
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '001', '001'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  '%': ['101', '001', '010', '100', '101'],
  '-': ['000', '000', '111', '000', '000'],
  ':': ['0', '1', '0', '1', '0'],
  '.': ['0', '0', '0', '0', '1'],
  ',': ['0', '0', '0', '1', '1'],
  '!': ['1', '1', '1', '0', '1'],
  '?': ['111', '001', '011', '000', '010'],
  '/': ['001', '001', '010', '100', '100'],
  '(': ['01', '10', '10', '10', '01'],
  ')': ['10', '01', '01', '01', '10'],
  '~': ['000', '000', '011', '110', '000'],
  "'": ['1', '1', '0', '0', '0'],
  ' ': ['00', '00', '00', '00', '00'],
}

export type PixelImg = { source: string; w: number; h: number }

function glyph(ch: string): string[] {
  return FONT[ch.toUpperCase()] ?? FONT['?']!
}

/** A text's size in font pixels: 5 high, glyphs plus one blank column between. */
export function textCells(text: string): number {
  return [...text].reduce((w, ch) => w + glyph(ch)[0]!.length, 0) + Math.max(0, text.length - 1)
}

/** The text as `<path>` squares of `dot` px, its top-left at (x, y). */
export function textPath(text: string, x: number, y: number, dot: number, fill: string): string {
  let d = ''
  let left = x
  for (const ch of text) {
    const rows = glyph(ch)
    rows.forEach((row, r) => {
      ;[...row].forEach((bit, c) => {
        if (bit === '1') d += `M${left + c * dot} ${y + r * dot}h${dot}v${dot}h-${dot}z`
      })
    })
    left += (rows[0]!.length + 1) * dot
  }
  return d ? `<path fill="${fill}" d="${d}"/>` : ''
}

const svg = (w: number, h: number, body: string, opacity = 1) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">` +
  (opacity < 1 ? `<g opacity="${opacity}">${body}</g>` : body) +
  `</svg>`

/** A word or line in the pixel font, with an optional drop shadow one dot down-right. */
export function pixelText(text: string, color: string, dot = 2, shadow?: string): PixelImg {
  const w = textCells(text) * dot + (shadow ? dot : 0)
  const h = 5 * dot + (shadow ? dot : 0)
  const body = (shadow ? textPath(text, dot, dot, dot, shadow) : '') + textPath(text, 0, 0, dot, color)
  return { source: svg(w, h, body), w, h }
}

const HOURGLASS = ['1111111', '0100010', '0111110', '0011100', '0001000', '0010100', '0101010', '0111110', '1111111']

/** An hourglass, 7 by 9 font pixels: how long something took. */
export function hourglass(color: string, dot = 2): PixelImg {
  let d = ''
  HOURGLASS.forEach((row, r) => {
    ;[...row].forEach((bit, c) => {
      if (bit === '1') d += `M${c * dot} ${r * dot}h${dot}v${dot}h-${dot}z`
    })
  })
  const w = 7 * dot
  const h = 9 * dot
  return { source: svg(w, h, `<path fill="${color}" d="${d}"/>`), w, h }
}

/**
 * A segmented bar, `segments` blocks with a one-unit gap, drawn to fill the
 * row it is given (an Svg with a height alone): the blocks stretch evenly.
 */
export function segBar(share: number, color: string, empty: string, segments = 20, edge?: string): string {
  const lit = Math.max(0, Math.min(segments, Math.round(share * segments)))
  const W = segments * 5 + 1
  let body = edge ? `<rect width="${W}" height="6" fill="${edge}"/>` : ''
  for (let i = 0; i < segments; i++) body += `<rect x="${1 + i * 5}" y="1" width="4" height="4" fill="${i < lit ? color : empty}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 8}" height="48" viewBox="0 0 ${W} 6" preserveAspectRatio="none" shape-rendering="crispEdges">${body}</svg>`
}

/** Horizontal pixel rows, one colour each, stretched across the row (an Svg with a height alone). */
export function band(rows: string[], dashed = false): string {
  const W = dashed ? 40 : 1
  let body = ''
  rows.forEach((c, r) => {
    if (!dashed) body += `<rect y="${r}" width="1" height="1" fill="${c}"/>`
    else for (let x = 0; x < W; x += 4) body += `<rect x="${x}" y="${r}" width="2" height="1" fill="${c}"/>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 8}" height="${rows.length * 8}" viewBox="0 0 ${W} ${rows.length}" preserveAspectRatio="none" shape-rendering="crispEdges">${body}</svg>`
}

export type ButtonLook = { fill: string; light: string; shade: string; edge: string; text: string }

/** A bevelled pixel button: dark edge, light top-left, shaded bottom-right, the word centred. */
export function pixelButton(word: string, look: ButtonLook, dim = false, dot = 2): PixelImg {
  const tw = textCells(word) * dot
  const padX = 4 * dot
  const padY = 3 * dot
  const w = tw + 2 * padX + 2 * dot
  const h = 5 * dot + 2 * padY + 2 * dot
  const e = dot
  const body =
    `<rect x="${e}" y="0" width="${w - 2 * e}" height="${h}" fill="${look.edge}"/>` +
    `<rect x="0" y="${e}" width="${w}" height="${h - 2 * e}" fill="${look.edge}"/>` +
    `<rect x="${e}" y="${e}" width="${w - 2 * e}" height="${h - 2 * e}" fill="${look.shade}"/>` +
    `<rect x="${e}" y="${e}" width="${w - 3 * e}" height="${h - 3 * e}" fill="${look.light}"/>` +
    `<rect x="${2 * e}" y="${2 * e}" width="${w - 4 * e}" height="${h - 4 * e}" fill="${look.fill}"/>` +
    textPath(word, e + padX, e + padY, dot, look.text)
  return { source: svg(w, h, body, dim ? 0.55 : 1), w, h }
}


/**
 * The blank a pixel button's invisible Button shows: braille blanks, one per
 * 12 px of the picture, rounded down. A blank is about 9.1 px wide in the
 * desktop's font, so the label fits inside the picture with room to spare:
 * wider, the app cuts it off and draws an ellipsis "…" over the button (one
 * per 10 px left WARM UP at ~73 of 80 px, too tight, and it showed "…").
 */
export function blankFor(w: number): string {
  return '⠀'.repeat(Math.max(2, Math.floor(w / 12)))
}
