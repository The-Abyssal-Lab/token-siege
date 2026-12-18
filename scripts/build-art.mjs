// Regenerates the strip's picture files from assets/ as pure vector (see
// png-to-vector.mjs for why). Run it when a picture changes:
//
//   node scripts/build-art.mjs

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { decodePng, pngToVector, quantize, toPaths, toRuns } from './png-to-vector.mjs'

// The plugin's own folder: its pictures in assets/, its generated art in hooks/.
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin')
/** What one Svg may hold, by the surface's rule. */
const SVG_LIMIT = 131072

function buildScenery() {
  // Full resolution: 2 image pixels per art pixel, averaged, so 600x128
  // becomes the strip's 300x64.
  const v = pngToVector(join(root, 'assets/scenery.png'), 2, 24)
  if (v.markup.length > SVG_LIMIT - 1000) throw new Error(`scenery is ${v.markup.length} chars, too close to ${SVG_LIMIT}`)
  writeFileSync(
    join(root, 'hooks/scenery.ts'),
    `// The battle strip's scenery: a static ${v.gw}x${v.gh} pixel-art picture as\n` +
      `// pure vector paths (surfaces refuse embedded pictures), made from\n` +
      `// assets/scenery.png by scripts/build-art.mjs: ${v.colors} colours, ${v.rects} rectangles.\n` +
      `// Generated: do not edit; rerun the script when the picture changes.\n\n` +
      `export const SCENERY_W = ${v.gw}\n` +
      `export const SCENERY_H = ${v.gh}\n\n` +
      `/** The picture's markup, in art pixels. */\n` +
      `export const SCENERY_PATHS = '${v.markup}'\n`,
  )
  console.log(`hooks/scenery.ts: ${v.gw}x${v.gh}, ${v.colors} colours, ${v.rects} rects, ${v.markup.length} chars`)
}

// ---------------------------------------------------------------- tower pop
// The tower's stone is lifted and its light and shadow pulled apart, so it
// stands out of the night sky. Done on the reduced colours, so it stays crisp.

const toHsl = c => {
  const r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, s, l]
}

const fromHsl = ([h, s, l]) => {
  const hue = t => {
    t = (t + 1) % 1
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p
  }
  const ch = t => Math.round((s === 0 ? l : hue(t)) * 255)
  return (ch(h + 1 / 3) << 16) | (ch(h) << 8) | ch(h - 1 / 3)
}

const clamp01 = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n))

/** Stone a little lighter (`LIFT`), lights and shadows further apart (`SPREAD` around `PIVOT`). */
const STONE = { LIFT: 0.05, SCALE: 1.12, SPREAD: 1.3, PIVOT: 0.3, MAX: 0.9 }

/** One colour of the stone, popped. Near-black outline pixels stay as they are, to keep the silhouette sharp. */
function popColor(c) {
  const [h, s, l] = toHsl(c)
  if (l < 0.05) return c
  const lifted = STONE.LIFT + l * STONE.SCALE
  const spread = STONE.PIVOT + (lifted - STONE.PIVOT) * STONE.SPREAD
  return fromHsl([h, s, clamp01(spread, 0.04, STONE.MAX)])
}

/**
 * Edge highlights: the moonlit side (the moons are on the left) catches the
 * light. A stone cell just inside the silhouette's left or top edge (within
 * `REACH` cells of the sky, past the dark outline) is brightened, on two rows
 * of every three down the left edges, so it reads as a few glints, not a line.
 */
const EDGE = { REACH: 2, LIFT: 0.24, MAX: 0.86, DESAT: 0.85 }

function highlight(c) {
  const [h, s, l] = toHsl(c)
  return fromHsl([h, s * EDGE.DESAT, clamp01(l + EDGE.LIFT, 0, EDGE.MAX)])
}

function edgeHighlights(cells, gw, gh) {
  const out = Int32Array.from(cells)
  const sky = (x, y) => x < 0 || y < 0 || x >= gw || y >= gh || cells[y * gw + x] < 0
  const isOutline = c => toHsl(c)[2] < 0.05
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const c = cells[y * gw + x]
      if (c < 0 || isOutline(c)) continue
      let fromLeft = false, fromTop = false
      for (let k = 1; k <= EDGE.REACH; k++) {
        if (sky(x - k, y)) fromLeft = true
        if (sky(x, y - k)) fromTop = true
      }
      // Only the first stone cell in from the edge: the one between it and the sky is outline or sky.
      const leftIsFirst = fromLeft && (sky(x - 1, y) || isOutline(cells[y * gw + x - 1]))
      const topIsFirst = fromTop && (sky(x, y - 1) || isOutline(cells[(y - 1) * gw + x]))
      if ((leftIsFirst && y % 3 !== 2) || (topIsFirst && x % 2 === 0)) out[y * gw + x] = highlight(c)
    }
  }
  return out
}

/** The grid pass for the tower: every colour popped (each palette colour once), then the edge glints. */
function popTower(cells, gw, gh) {
  const memo = new Map()
  const popped = cells.map(c => {
    if (c < 0) return c
    if (!memo.has(c)) memo.set(c, popColor(c))
    return memo.get(c)
  })
  return edgeHighlights(popped, gw, gh)
}

// ---------------------------------------------------------------- backlight
// A restrained violet glow behind the tower, so its outline separates from
// the sky: hard-edged steps around the silhouette, no blur. Each step is a
// band of cells at a distance from the tower; nothing below its foot.

/** The steps, inside out: up to `reach` cells from the tower. Two cells make one art pixel. */
const GLOW = [
  { reach: 2, color: 0xa45de0, opacity: 0.5 },
  { reach: 5, color: 0x7544a8, opacity: 0.3 },
]
const GLOW_PAD = GLOW[GLOW.length - 1].reach

/** The glow's markup in the tower's cells (it reaches `GLOW_PAD` cells past the picture's sides and top). */
function backlight(cells, gw, gh) {
  const pw = gw + 2 * GLOW_PAD, ph = gh + GLOW_PAD
  // Distance (rounded Euclidean, in cells) from each padded cell to the tower, within the largest reach.
  const near = new Float64Array(pw * ph).fill(Infinity)
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      if (cells[y * gw + x] < 0) continue
      for (let dy = -GLOW_PAD; dy <= GLOW_PAD; dy++) {
        for (let dx = -GLOW_PAD; dx <= GLOW_PAD; dx++) {
          const px = x + GLOW_PAD + dx, py = y + GLOW_PAD + dy
          if (px < 0 || py < 0 || px >= pw || py >= ph) continue
          const d = Math.hypot(dx, dy)
          if (d < near[py * pw + px]) near[py * pw + px] = d
        }
      }
    }
  }
  const bands = GLOW.map(() => new Int32Array(pw * ph).fill(-1))
  for (let py = 0; py < ph; py++) {
    for (let px = 0; px < pw; px++) {
      const x = px - GLOW_PAD, y = py - GLOW_PAD
      const isTower = x >= 0 && y >= 0 && x < gw && y < gh && cells[y * gw + x] >= 0
      const d = near[py * pw + px]
      if (isTower || d === 0) continue
      const step = GLOW.findIndex(g => Math.round(d) <= g.reach)
      if (step >= 0) bands[step][py * pw + px] = GLOW[step].color
    }
  }
  return (
    `<g transform="translate(-${GLOW_PAD} -${GLOW_PAD})">` +
    GLOW.map((g, i) => `<g opacity="${g.opacity}">${toPaths(pw, ph, bands[i]).markup}</g>`).join('') +
    `</g>`
  )
}

/** Source pixels per art pixel for every tower stage, so ruined stages stay shorter. */
const TOWER_SRC_PER_ART = 14.4
/** Source pixels per drawn cell: two cells per art pixel, for finer detail. */
const TOWER_CELL = 7

function buildTower() {
  const round = n => Math.round(n * 1000) / 1000
  const scale = round(TOWER_CELL / TOWER_SRC_PER_ART)
  const entries = []
  let total = 0
  for (let i = 1; i <= 5; i++) {
    const v = pngToVector(join(root, `assets/tower_stage_${i}.png`), TOWER_CELL, 24, { post: popTower })
    const glow = backlight(v.cells, v.gw, v.gh)
    total += v.markup.length + glow.length
    entries.push(
      `  // Stage ${i} (${v.srcW}x${v.srcH} source, ${v.gw}x${v.gh} cells, ${v.colors} colours, ${v.rects} rectangles)\n` +
        `  { w: ${round(v.gw * scale)}, h: ${round(v.gh * scale)}, scale: ${scale}, paths: '${v.markup}', glow: '${glow}' },\n`,
    )
    console.log(`tower stage ${i}: ${v.gw}x${v.gh} cells -> ${round(v.gw * scale)}x${round(v.gh * scale)} art px, ${v.colors} colours, ${v.markup.length} + ${glow.length} glow chars`)
  }
  writeFileSync(
    join(root, 'hooks/tower-art.ts'),
    `// The tower's five stages as pure vector paths (surfaces refuse embedded\n` +
      `// pictures), made from assets/tower_stage_1..5.png by scripts/build-art.mjs.\n` +
      `// All shrunk by the same factor (${TOWER_SRC_PER_ART} source pixels per art pixel, two\n` +
      `// cells per art pixel), so the ruined stages stay shorter.\n` +
      `// Generated: do not edit; rerun the script when the pictures change.\n\n` +
      `export interface TowerArt {\n` +
      `  /** Width in art pixels. */\n  w: number\n` +
      `  /** Height in art pixels. */\n  h: number\n` +
      `  /** Art pixels per cell of \`paths\`. */\n  scale: number\n` +
      `  /** The picture's markup, in cells. */\n  paths: string\n` +
      `  /** The stepped violet backlight behind it, in the same cells (it reaches past the picture's sides and top). */\n  glow: string\n}\n\n` +
      `export const TOWER_ART: readonly TowerArt[] = [\n${entries.join('')}]\n`,
  )
  console.log(`hooks/tower-art.ts: ${total} chars of paths in all`)
}

// ---------------------------------------------------------------- monsters
// A monster's three 512x256 sheets (8 frames of 128x128, 4 across, 2 down):
// 4 source pixels per cell, so a frame is 32x32 cells, drawn at about half an
// art pixel per cell, the tower's level of detail. The strip shows one frame
// at a time through a 32x32 window over the whole sheet.

/** Source pixels per cell, and cells per frame. */
const MONSTER_CELL = 4
const MONSTER_FRAME = 128 / MONSTER_CELL
const MONSTER_COLORS = 16

/**
 * The bee's venom, stripes and eyes (its strongly coloured cells), brightened
 * so it shows against the night sky. Wings and dark outline stay as they are.
 */
const VENOM = { MIN_LIGHT: 60, MIN_SATURATION: 0.55, GAIN: 1.28, BLUE: 0.8 }

function brightenVenom(c) {
  if (c < 0) return c
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  if (max < VENOM.MIN_LIGHT || (max - min) / max < VENOM.MIN_SATURATION) return c
  const up = v => Math.min(255, Math.round(v * VENOM.GAIN))
  return (up(r) << 16) | (up(g) << 8) | Math.round(b * VENOM.BLUE)
}

/**
 * The skeleton warrior's colours, picked by hand: an automatic palette drops
 * its few purple cells (eyes, slash) and its cloak sinks into the purple night.
 * Each cell takes the colour of the nearest `from`, drawn as its brighter `to`.
 */
const SKELETON = {
  FRAME: 40,
  OUTLINE: 0x12111f,
  EYE: 0xea5cff,
  SLASH: 0xe39bff,
  // Outline; cloak (3); bone, light to dark (4); blade and belt (3).
  FROM: [0x12111f, 0x2b2038, 0x463066, 0x614590, 0xefeae2, 0xcfc5bc, 0x9d9094, 0x6c5f6b, 0xd9d6de, 0x857990, 0x5f4f6c],
  TO: [0x12111f, 0x35215a, 0x6240a0, 0x8e62d6, 0xfffaf0, 0xdcd2c8, 0xa99ca2, 0x74667a, 0xebe8f2, 0x978aa6, 0x6d5a7e],
  /** The middle of its body, in source pixels of 128: what the retreat is turned about. */
  MIDDLE: 48,
}

/** Which of `colors` is nearest to an [r, g, b]. */
function nearestOf(colors, [r, g, b]) {
  const far = colors.map(c => 2 * (r - (c >> 16)) ** 2 + 4 * (g - ((c >> 8) & 255)) ** 2 + 3 * (b - (c & 255)) ** 2)
  return far.indexOf(Math.min(...far))
}

/** One sheet as cells, SKELETON.FRAME a frame. Eyes and slash are found in the source pixels, before shrinking can grey them. */
function skeletonCells(file) {
  const { rgba, w, h } = decodePng(readFileSync(file))
  const px = 128 / SKELETON.FRAME
  const gw = Math.round(w / px), gh = Math.round(h / px)
  const cells = new Int32Array(gw * gh).fill(-1)
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const sum = [0, 0, 0]
      let all = 0, solid = 0, eye = 0, slash = 0, dark = 0
      for (let sy = Math.round(y * px); sy < Math.round((y + 1) * px); sy++) {
        for (let sx = Math.round(x * px); sx < Math.round((x + 1) * px); sx++) {
          all++
          const o = (sy * w + sx) * 4
          if (rgba[o + 3] < 128) continue
          const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2]
          solid++
          sum[0] += r; sum[1] += g; sum[2] += b
          if (b > 150 && g < 75 && r > 80) eye++
          else if (b > 185 && b - g > 45) slash++
          if (Math.max(r, g, b) < 55) dark++
        }
      }
      const at = y * gw + x
      if (eye >= 2) cells[at] = SKELETON.EYE
      else if (slash > 0 && slash * 2 >= solid && solid * 3 >= all) cells[at] = SKELETON.SLASH
      else if (solid === 0 || solid * 2 < all) continue
      else if (dark * 10 >= solid * 6) cells[at] = SKELETON.OUTLINE
      else cells[at] = SKELETON.TO[nearestOf(SKELETON.FROM, sum.map(v => v / solid))]
    }
  }
  return { gw, gh, cells }
}

/** Each frame turned to face left, about the middle of the body. */
function turnFrames({ gw, gh, cells }, frame, middle) {
  const out = new Int32Array(cells.length).fill(-1)
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const from = 2 * middle - 1 - (x % frame)
      if (from >= 0 && from < frame) out[y * gw + x] = cells[y * gw + x - (x % frame) + from]
    }
  }
  return { gw, gh, cells: out }
}

/** The skeleton warrior's sheets. Its retreat is drawn facing the tower: it is turned, so it runs off facing left. */
function drawSkeleton(files) {
  return files.map(file => {
    const sheet = skeletonCells(file)
    const v = file.includes('retreat') ? turnFrames(sheet, SKELETON.FRAME, (SKELETON.MIDDLE * SKELETON.FRAME) / 128) : sheet
    return { ...v, ...toPaths(v.gw, v.gh, v.cells) }
  })
}

/**
 * The spider's colours, picked by hand like the skeleton's: its dark shell is
 * drawn a brighter violet and its marks a hotter red, to show against the night.
 */
const SPIDER = {
  FRAME: 64,
  EYE: 0xfff2f2,
  HOT: 0xff3040,
  SLASH: 0xff7a78,
  /** The slash is past this share of the attack sheet's fourth frame: its light cells are not eyes. */
  SLASH_FROM: 0.86,
  // Outline; shell, dark to light (4); red, dark to light (3).
  FROM: [0x0f0b13, 0x2a2135, 0x3d3150, 0x54456c, 0x70608c, 0x6b2238, 0xb02a3e, 0xd8323f],
  TO: [0x0b0812, 0x3c2d5c, 0x5d478c, 0x8468bd, 0xab8fe0, 0x96284c, 0xe0304c, 0xff4a56],
}

/** The spider's sheets. No retreat: the game plays the walk backwards. */
function drawSpider(files) {
  return files.map(file => {
    const { rgba, w, h } = decodePng(readFileSync(file))
    const n = SPIDER.FRAME, px = 128 / n, gw = w / px, gh = h / px
    const cells = new Int32Array(gw * gh).fill(-1)
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const sum = [0, 0, 0]
        let solid = 0, light = 0, hot = 0, dark = 0
        for (let sy = y * px; sy < (y + 1) * px; sy++) {
          for (let sx = x * px; sx < (x + 1) * px; sx++) {
            const o = (sy * w + sx) * 4
            if (rgba[o + 3] < 128) continue
            const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2]
            solid++
            sum[0] += r; sum[1] += g; sum[2] += b
            if (r > 220 && g > 110) light++
            else if (r > 215) hot++
            if (Math.max(r, g, b) < 36) dark++
          }
        }
        if (solid === 0 || solid * 2 < px * px) continue
        const isSlash = file.includes('attack') && y < n && x >= n * (3 + SPIDER.SLASH_FROM)
        const at = y * gw + x
        if (light > 0) cells[at] = isSlash ? SPIDER.SLASH : SPIDER.EYE
        else if (hot * 2 >= solid) cells[at] = SPIDER.HOT
        else if (dark * 10 >= solid * 6) cells[at] = SPIDER.TO[0]
        else cells[at] = SPIDER.TO[nearestOf(SPIDER.FROM, sum.map(v => v / solid))]
      }
    }
    return { gw, gh, cells, ...toPaths(gw, gh, cells) }
  })
}

/**
 * The stone golem's colours, picked by hand: its grey stone is drawn paler and
 * its runes a brighter blue, to show against the night.
 */
const GOLEM = {
  FRAME: 64,
  // Outline, then stone, dark to light.
  STONE_FROM: [0x0e0f17, 0x24243a, 0x404058, 0x5b5b6d, 0x7c7b83, 0x9f9c99],
  STONE_TO: [0x0b0b16, 0x37355c, 0x57557f, 0x7d7ba2, 0xa5a3c0, 0xd0cee0],
  // Runes, eyes and the slam's burst, dark to light.
  RUNE_FROM: [0x184871, 0x147db5, 0x34aeda, 0x8ceaf8],
  RUNE_TO: [0x1a62a8, 0x12a0f0, 0x4fdcff, 0xdcffff],
}

/** The stone golem's sheets. Too detailed for toPaths(): drawn as rows of lines. */
function drawGolem(files) {
  return files.map(file => {
    const { rgba, w, h } = decodePng(readFileSync(file))
    const px = 128 / GOLEM.FRAME, gw = w / px, gh = h / px
    const cells = new Int32Array(gw * gh).fill(-1)
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const sum = [0, 0, 0], blue = [0, 0, 0]
        let solid = 0, runes = 0, dark = 0
        for (let sy = y * px; sy < (y + 1) * px; sy++) {
          for (let sx = x * px; sx < (x + 1) * px; sx++) {
            const o = (sy * w + sx) * 4
            if (rgba[o + 3] < 128) continue
            const c = [rgba[o], rgba[o + 1], rgba[o + 2]]
            solid++
            c.forEach((v, i) => (sum[i] += v))
            if (c[2] - c[0] > 70) {
              runes++
              c.forEach((v, i) => (blue[i] += v))
            }
            if (Math.max(...c) < 40) dark++
          }
        }
        if (solid === 0 || solid * 2 < px * px) continue
        const at = y * gw + x
        // The runes are thin: a cell is rune from two fifths of it, in the runes' own colour.
        if (runes * 5 >= solid * 2) cells[at] = GOLEM.RUNE_TO[nearestOf(GOLEM.RUNE_FROM, blue.map(v => v / runes))]
        else if (dark * 10 >= solid * 6) cells[at] = GOLEM.STONE_TO[0]
        else cells[at] = GOLEM.STONE_TO[nearestOf(GOLEM.STONE_FROM, sum.map(v => v / solid))]
      }
    }
    return { gw, gh, cells, ...toRuns(gw, gh, cells) }
  })
}

/**
 * The skeleton king's colours, picked by hand: his armour and cape are nearly the
 * night's own colours in the pictures, so both are drawn brighter. Each material
 * has its own few colours, dark to light.
 */
const KING = {
  FRAME: 64,
  FROM: {
    armour: [0x0b0918, 0x161328, 0x24223a, 0x35354f, 0x4c4f69, 0x6f7990],
    cloth: [0x1e1537, 0x281d48, 0x36255e, 0x4f337c],
    bone: [0x756975, 0xa3999f, 0xe3d4df],
    magic: [0x6125ae, 0x903be4, 0xce76f7, 0xf4dcff],
  },
  TO: {
    armour: [0x080714, 0x222548, 0x3a4170, 0x5b679a, 0x8798c8, 0xc2d2f2],
    cloth: [0x43196c, 0x64259a, 0x8a35c8, 0xb858ee],
    bone: [0xa4949c, 0xd6cac6, 0xfff6ea],
    magic: [0x8a2cf4, 0xb45cff, 0xe09cff, 0xfff4ff],
  },
}

/** What a source pixel of the skeleton king is made of. */
function kingMaterial(r, g, b) {
  if (b > 150 && b - g > 60) return 'magic'
  if (r > 95 && r >= b - 8) return 'bone'
  return Math.max(r, g, b) >= 38 && b - g > 28 && r > g + 4 ? 'cloth' : 'armour'
}

/** The skeleton king's sheets, as rows of lines like the stone golem's. */
function drawKing(files) {
  return files.map(file => {
    const { rgba, w, h } = decodePng(readFileSync(file))
    const px = 128 / KING.FRAME, gw = w / px, gh = h / px
    const cells = new Int32Array(gw * gh).fill(-1)
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        // Per material: its pixels' summed red, green and blue, and how many.
        const of = { armour: [0, 0, 0, 0], cloth: [0, 0, 0, 0], bone: [0, 0, 0, 0], magic: [0, 0, 0, 0] }
        let solid = 0, dark = 0
        for (let sy = y * px; sy < (y + 1) * px; sy++) {
          for (let sx = x * px; sx < (x + 1) * px; sx++) {
            const o = (sy * w + sx) * 4
            if (rgba[o + 3] < 128) continue
            const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2]
            const sum = of[kingMaterial(r, g, b)]
            sum[0] += r; sum[1] += g; sum[2] += b; sum[3]++
            solid++
            if (Math.max(r, g, b) < 30) dark++
          }
        }
        if (solid === 0 || solid * 2 < px * px) continue
        const at = y * gw + x
        // Magic and bone are small: half a cell of either is enough.
        const small = ['magic', 'bone'].find(m => of[m][3] * 2 >= solid)
        if (!small && dark * 4 >= solid * 3) {
          cells[at] = KING.TO.armour[0]
          continue
        }
        const material = small ?? (of.cloth[3] >= of.armour[3] ? 'cloth' : 'armour')
        const [r, g, b, n] = of[material]
        cells[at] = KING.TO[material][nearestOf(KING.FROM[material], [r / n, g / n, b / n])]
      }
    }
    return { gw, gh, cells, ...toRuns(gw, gh, cells) }
  })
}

/**
 * The abyssal horror: it is nearly black, so its hide, its tentacles and its fire
 * are lifted off the night, and so many thin tentacles would not fit one Svg in
 * every shade, so a cell unlike all its neighbours takes the shade round it.
 * `FRAME` is cells per frame (not a whole number of pixels each); FROM and TO
 * are each material's shades, dark to light, in the pictures and in the game.
 */
const HORROR = {
  FRAME: 60,
  /** The attack's sixth frame is its fifth again (the breath held): it is left empty, and hooks/abyssal-horror.ts shows the fifth for both. */
  HELD: { sheet: 1, frame: 5 },
  MATERIALS: ['hide', 'flesh', 'bone', 'magic'],
  FROM: {
    hide: [0x0b0716, 0x1d162a, 0x37304a, 0x5a5468, 0x85818f],
    flesh: [0x21133a, 0x3c2552, 0x5c3c78, 0x85609c],
    bone: [0x76626e, 0xa5908f, 0xdcc9c8],
    magic: [0x6522b0, 0x9d3ee4, 0xde82f7, 0xfbe4ff],
  },
  TO: {
    hide: [0x070512, 0x252249, 0x454378, 0x7472ad, 0xb3b4dc],
    flesh: [0x3a1364, 0x6a219c, 0xa33bd8, 0xdc7cff],
    bone: [0xa38c98, 0xd8c8c2, 0xfff4e6],
    magic: [0x8a2cf4, 0xc04cff, 0xf09cff, 0xfff4ff],
  },
}

/** What a source pixel of the horror is made of. Tentacles are more violet than hide by `tint`. */
function horrorMaterial(r, g, b, tint) {
  if (b > 150 && b - g > 60) return 'magic'
  if (r > 95 && r >= b - 8) return 'bone'
  return Math.max(r, g, b) >= 32 && b - g > tint && r > g + 5 ? 'flesh' : 'hide'
}

/** The horror's sheets, as rows of lines like the stone golem's. */
function drawHorror(files) {
  const N = HORROR.FRAME
  return files.map((file, sheet) => {
    const { rgba, w, h } = decodePng(readFileSync(file))
    const px = 128 / N, gw = w / px, gh = h / px
    // The attack's picture is more violet all over than the other two.
    const tint = sheet === 1 ? 27 : 20
    // A cell's material and shade in one number, 8 a material: hide's are 0 to 7. -1 is see-through.
    const cells = new Int32Array(gw * gh).fill(-1)
    const frameOf = (x, y) => Math.floor(y / N) * 4 + Math.floor(x / N)
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        if (sheet === HORROR.HELD.sheet && frameOf(x, y) === HORROR.HELD.frame) continue
        // Per material: its pixels' summed red, green and blue, and how many.
        const of = HORROR.MATERIALS.map(() => [0, 0, 0, 0])
        let all = 0, solid = 0, dark = 0
        for (let sy = Math.round(y * px); sy < Math.round((y + 1) * px); sy++) {
          for (let sx = Math.round(x * px); sx < Math.round((x + 1) * px); sx++) {
            const o = (sy * w + sx) * 4
            all++
            if (rgba[o + 3] < 128) continue
            const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2]
            const sum = of[HORROR.MATERIALS.indexOf(horrorMaterial(r, g, b, tint))]
            sum[0] += r; sum[1] += g; sum[2] += b; sum[3]++
            solid++
            if (Math.max(r, g, b) < 28) dark++
          }
        }
        if (solid === 0 || solid * 2 < all) continue
        // Magic and bone are small: half a cell of either is enough.
        const small = [3, 2].find(m => of[m][3] * 2 >= solid)
        const m = small ?? (of[1][3] >= of[0][3] ? 1 : 0)
        const [r, g, b, n] = of[m]
        cells[y * gw + x] = small === undefined && dark * 20 >= solid * 17 ? 0 : m * 8 + nearestOf(HORROR.FROM[HORROR.MATERIALS[m]], [r / n, g / n, b / n])
      }
    }
    // Fire keeps its sparks; any other cell with no neighbour of its shade takes the commonest one beside it.
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const own = cells[y * gw + x]
        if (own < 0 || own >= 24) continue
        const at = (dx, dy) => (x + dx >= 0 && y + dy >= 0 && x + dx < gw && y + dy < gh && frameOf(x + dx, y + dy) === frameOf(x, y) ? cells[(y + dy) * gw + x + dx] : -1)
        const beside = [at(1, 0), at(-1, 0), at(0, 1), at(0, -1)]
        if ([...beside, at(1, 1), at(-1, 1), at(1, -1), at(-1, -1)].includes(own)) continue
        const near = beside.filter(c => c >= 0 && c < 24)
        if (near.length === 0) continue
        const count = c => near.filter(v => v === c).length
        const best = near.reduce((a, c) => (count(c) > count(a) ? c : a))
        if (count(best) > 1 || own < 16) cells[y * gw + x] = best
      }
    }
    const painted = cells.map(c => (c < 0 ? -1 : HORROR.TO[HORROR.MATERIALS[c >> 3]][c & 7]))
    return { gw, gh, cells: painted, ...toRuns(gw, gh, painted) }
  })
}

/**
 * `dir` is its folder in assets/ and its file in hooks/, `file` its pictures'
 * prefix, `id` its constants' prefix, `size` a frame's size in art pixels. With `shared`, its sheets share one
 * palette of that many colours (no part changes colour between sheets), each
 * reworked by `recolor`; otherwise each sheet has MONSTER_COLORS of its own.
 * With `draw`, it has its own way from its pictures to sheets, `frame` cells a frame.
 */
const MONSTERS = [
  { name: 'goblin', dir: 'goblin', file: 'goblin', id: 'GOBLIN', size: 16, sheets: ['walk', 'attack', 'retreat'] },
  { name: 'poison bee', dir: 'poison-bee', file: 'poison_bee', id: 'BEE', size: 20, sheets: ['fly', 'attack', 'retreat'], shared: 48, recolor: brightenVenom },
  { name: 'skeleton warrior', dir: 'skeleton-warrior', file: 'skeleton_warrior', id: 'SKELETON', size: 25, sheets: ['walk', 'attack', 'retreat'], frame: SKELETON.FRAME, draw: drawSkeleton },
  { name: 'spider', dir: 'spider', file: 'spider', id: 'SPIDER', size: 37, sheets: ['walk', 'attack'], frame: SPIDER.FRAME, draw: drawSpider },
  { name: 'stone golem', dir: 'stone-golem', file: 'stone_golem', id: 'GOLEM', size: 43, sheets: ['walk', 'attack', 'retreat'], frame: GOLEM.FRAME, draw: drawGolem },
  { name: 'skeleton king', dir: 'skeleton-king', file: 'skeleton_king', id: 'KING', size: 48, sheets: ['walk', 'attack', 'retreat'], frame: KING.FRAME, draw: drawKing },
  { name: 'abyssal horror', dir: 'abyssal-horror', file: 'abyssal_horror', id: 'HORROR', size: 52, sheets: ['walk', 'attack', 'retreat'], frame: HORROR.FRAME, draw: drawHorror },
]

/** Redraws the sheets in one palette of `colors` colours, each reworked by `recolor`. */
function sharePalette(sheets, colors, recolor) {
  const cells = quantize(Int32Array.from(sheets.flatMap(v => [...v.cells])), colors).map(recolor)
  let from = 0
  return sheets.map(v => ({ ...v, ...toPaths(v.gw, v.gh, cells.slice(from, (from += v.cells.length))) }))
}

function buildMonster({ name, dir, file, id, size, sheets: names, shared, recolor, frame = MONSTER_FRAME, draw }) {
  const files = names.map(sheet => join(root, `assets/${dir}/${sheet}/${file}_${sheet}.png`))
  // For a shared palette the sheets are read in all their colours, then reduced together.
  const read = () => files.map(f => pngToVector(f, MONSTER_CELL, shared ? Infinity : MONSTER_COLORS))
  const drawn = draw ? draw(files) : shared ? sharePalette(read(), shared, recolor) : read()
  const palette = draw ? `${new Set(drawn.flatMap(v => [...v.cells])).size - 1} colours picked by hand` : shared ? `${shared} colours shared by the sheets` : `${MONSTER_COLORS} colours per sheet`
  const sheets = names.map((sheet, i) => {
    const v = drawn[i]
    if (v.gw !== frame * 4 || v.gh !== frame * 2) throw new Error(`${file}_${sheet}.png is not a 4x2 sheet of 128 px frames`)
    console.log(`${name} ${sheet}: ${v.gw}x${v.gh} cells, ${v.colors} colours, ${v.rects} rects, ${v.markup.length} chars`)
    return { sheet, v }
  })
  const total = sheets.reduce((n, s) => n + s.v.markup.length, 0)
  // A monster has a layer of its own: all its sheets must fit one Svg.
  if (total > SVG_LIMIT - 8000) throw new Error(`${name} is ${total} chars, too close to ${SVG_LIMIT}`)
  writeFileSync(
    join(root, `hooks/${dir}-art.ts`),
    `// The ${name}'s ${names.slice(0, -1).join(', ')} and ${names.at(-1)} sheets as pure vector paths (surfaces
` +
      `// refuse embedded pictures), made from assets/${dir}/ by scripts/build-art.mjs:
` +
      `// ${Math.round((128 / frame) * 100) / 100} source pixels per cell, ${palette}. Each sheet is 8 frames of
` +
      `// ${frame}x${frame} cells, 4 across and 2 down, left to right then the second row.
` +
      `// Generated: do not edit; rerun the script when the pictures change.

` +
      `/** Cells across (and down) one frame. */
` +
      `export const ${id}_FRAME = ${frame}

` +
      `/** Art pixels per cell: a frame is ${size} art px across. */
` +
      `export const ${id}_SCALE = ${size / frame}

` +
      `/** Each sheet's markup, in cells. */
` +
      `export const ${id}_SHEETS = {
` +
      sheets.map(({ sheet, v }) => `  ${sheet}: '${v.markup}',
`).join('') +
      `} as const
`,
  )
  console.log(`hooks/${dir}-art.ts: ${total} chars of paths in all`)
}

// The ghost, which the Battle log shows big while a background task runs: one
// cell per source pixel. Eight whole frames would not fit one Svg, so the
// cells that barely change from frame to frame (the hood, the claws, the
// chest) are drawn once, over the moving ones (the flames and the hem).
const GHOST = { COLORS: 14, STILL: 5000, SPECK: 5000, GLOW: 0xf08cff, EYES: { x: 72, y: 22, w: 24, h: 18 } }

function buildGhost() {
  const N = 128
  const { gw, gh, cells } = pngToVector(join(root, 'assets/ghost/idle/ghost_idle.png'), 1, Infinity, { nearest: true })
  if (gw !== N * 4 || gh !== N * 2) throw new Error('ghost_idle.png is not a 4x2 sheet of 128 px frames')
  const rgb = c => [c >> 16, (c >> 8) & 255, c & 255]
  const far = (p, q) => 2 * (p[0] - q[0]) ** 2 + 4 * (p[1] - q[1]) ** 2 + 3 * (p[2] - q[2]) ** 2
  const at = (x, y, f) => (Math.floor(f / 4) * N + y) * gw + (f % 4) * N + x
  const moving = quantize(cells, GHOST.COLORS)
  // The brightest flames are nearer the bones' grey than the flames' violet: they take the closest violet.
  const isViolet = ([, g, b]) => b - g >= 70
  const violets = [...new Set(moving)].filter(c => c >= 0 && isViolet(rgb(c)))
  for (let i = 0; i < cells.length; i++) {
    const c = rgb(cells[i])
    if (cells[i] < 0 || !isViolet(c) || isViolet(rgb(moving[i]))) continue
    if (c[2] >= 120) moving[i] = violets.reduce((a, v) => (far(rgb(v), c) < far(rgb(a), c) ? v : a))
  }
  // The eyes are too small to win a colour of their own in the palette: they get one.
  for (let y = GHOST.EYES.y; y < GHOST.EYES.y + GHOST.EYES.h; y++) {
    for (let x = GHOST.EYES.x; x < GHOST.EYES.x + GHOST.EYES.w; x++) {
      for (let f = 0; f < 8; f++) {
        const [r, g, b] = rgb(cells[at(x, y, f)])
        if (b > 170 && b - g > 90) moving[at(x, y, f)] = r > 150 ? GHOST.GLOW : moving[at(x, y, f)]
      }
    }
  }
  const still = new Int32Array(N * N).fill(-1)
  let left = N, right = 0, top = N, bottom = 0
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const all = Array.from({ length: 8 }, (_, f) => cells[at(x, y, f)])
      if (all.some(c => c >= 0)) {
        left = Math.min(left, x); right = Math.max(right, x + 1)
        top = Math.min(top, y); bottom = Math.max(bottom, y + 1)
      }
      if (all.some(c => c < 0)) continue
      const shades = all.map(rgb)
      const mean = [0, 1, 2].map(i => shades.reduce((n, p) => n + p[i], 0) / 8)
      if (!shades.every(p => far(p, mean) <= GHOST.STILL)) continue
      still[y * N + x] = moving[at(x, y, 0)]
      for (let f = 0; f < 8; f++) moving[at(x, y, f)] = -1
    }
  }
  // A moving cell with no neighbour of its colour takes the closest one beside it, if that is close.
  for (let f = 0; f < 8; f++) {
    for (let y = 1; y < N - 1; y++) {
      for (let x = 1; x < N - 1; x++) {
        const own = moving[at(x, y, f)]
        if (own < 0) continue
        const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => moving[at(x + dx, y + dy, f)]).filter(c => c >= 0)
        if (near.length === 0 || near.includes(own)) continue
        const best = near.reduce((a, c) => (far(rgb(c), rgb(own)) < far(rgb(a), rgb(own)) ? c : a))
        if (far(rgb(best), rgb(own)) <= GHOST.SPECK) moving[at(x, y, f)] = best
      }
    }
  }
  const body = toRuns(N, N, still), idle = toRuns(gw, gh, moving)
  const total = body.markup.length + idle.markup.length
  if (total > SVG_LIMIT - 4000) throw new Error(`ghost is ${total} chars, too close to ${SVG_LIMIT}`)
  writeFileSync(
    join(root, 'hooks/ghost-art.ts'),
    `// The ghost's idle sheet as pure vector paths (surfaces refuse embedded pictures),\n` +
      `// made from assets/ghost/ by scripts/build-art.mjs: one cell per source pixel,\n` +
      `// ${GHOST.COLORS} colours, 8 frames of ${N}x${N} cells, 4 across and 2 down.\n` +
      `// Generated: do not edit; rerun the script when the picture changes.\n\n` +
      `/** Cells across (and down) one frame. */\n` +
      `export const GHOST_FRAME = ${N}\n\n` +
      `/** The part of a frame the ghost fills in any of them, in cells. */\n` +
      `export const GHOST_BOX = { x: ${left}, y: ${top}, w: ${right - left}, h: ${bottom - top} }\n\n` +
      `/** What stays the same in every frame, drawn once, over the moving part. */\n` +
      `export const GHOST_BODY = '${body.markup}'\n\n` +
      `/** The moving part: the 8 frames' sheet. */\n` +
      `export const GHOST_IDLE = '${idle.markup}'\n`,
  )
  console.log(`hooks/ghost-art.ts: ${right - left}x${bottom - top} cells, ${total} chars of paths in all`)
}

// The strip's button icons, 32x32 pixel art: one cell per pixel, no averaging.
const UI_ICON = 32
const UI_ICONS = ['close', 'tower', 'inventory', 'log', 'chronicle']

function buildUi() {
  const icons = UI_ICONS.map(name => {
    const v = pngToVector(join(root, `assets/ui/${name}.png`), 1, 32, { nearest: true })
    if (v.gw !== UI_ICON || v.gh !== UI_ICON) throw new Error(`assets/ui/${name}.png is not ${UI_ICON}x${UI_ICON}`)
    console.log(`icon ${name}: ${v.colors} colours, ${v.rects} rects, ${v.markup.length} chars`)
    return { name, v }
  })
  writeFileSync(
    join(root, 'hooks/ui-art.ts'),
    `// The strip's button icons as pure vector paths (surfaces refuse embedded\n` +
      `// pictures), made from assets/ui/ by scripts/build-art.mjs, one cell per pixel.\n` +
      `// Generated: do not edit; rerun the script when the pictures change.\n\n` +
      `/** Cells across (and down) one icon. */\n` +
      `export const UI_ICON = ${UI_ICON}\n\n` +
      `/** Each icon's markup, in cells: close (crossed swords), tower (the Tower sheet), inventory (the Inventory), log (the Battle log) and chronicle (the Chronicle). */\n` +
      `export const UI_ICONS = {\n` +
      icons.map(({ name, v }) => `  ${name}: '${v.markup}',\n`).join('') +
      `} as const\n`,
  )
}

buildScenery()
buildTower()
MONSTERS.forEach(buildMonster)
buildGhost()
buildUi()
