// Turns a PNG into pure-vector SVG markup: the strip's surfaces refuse
// embedded pictures (no `data:` URL, no `<image>`), so pixel art has to be
// drawn as shapes. Each output pixel is one cell of the source (`cell` by
// `cell` source pixels, averaged), colours are reduced to at most `colors`,
// and every colour becomes one <path> of rectangles merged across rows.
//
// No dependencies: Node's zlib inflates the PNG, the rest is decoded here.
//
//   node scripts/png-to-vector.mjs <file.png> [cell] [colors] [preview.svg]
//
// prints the grid size, colour count, rectangle count and markup length, and
// writes a stand-alone preview SVG when a path is given.

import { readFileSync, writeFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

/** Decodes a non-interlaced PNG into 8-bit RGBA. */
export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG')
  let w = 0, h = 0, depth = 0, type = 0, interlace = 0
  let palette = null, trns = null
  const idat = []
  for (let p = 8; p < buf.length; ) {
    const len = buf.readUInt32BE(p)
    const kind = buf.toString('latin1', p + 4, p + 8)
    const data = buf.subarray(p + 8, p + 8 + len)
    if (kind === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4)
      depth = data[8]; type = data[9]; interlace = data[12]
    } else if (kind === 'PLTE') palette = data
    else if (kind === 'tRNS') trns = data
    else if (kind === 'IDAT') idat.push(data)
    else if (kind === 'IEND') break
    p += 12 + len
  }
  if (interlace) throw new Error('interlaced PNGs are not supported')
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type]
  if (!channels) throw new Error(`PNG colour type ${type} is not supported`)
  if (depth === 16) throw new Error('16-bit PNGs are not supported')
  const bpp = Math.max(1, (channels * depth) >> 3)
  const stride = Math.ceil((w * channels * depth) / 8)
  const raw = inflateSync(Buffer.concat(idat))
  const rows = Buffer.alloc(stride * h)
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)]
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    const out = rows.subarray(y * stride, (y + 1) * stride)
    const up = y > 0 ? rows.subarray((y - 1) * stride, y * stride) : null
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? out[i - bpp] : 0
      const b = up ? up[i] : 0
      const c = up && i >= bpp ? up[i - bpp] : 0
      let v = src[i]
      if (filter === 1) v += a
      else if (filter === 2) v += b
      else if (filter === 3) v += (a + b) >> 1
      else if (filter === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      out[i] = v & 0xff
    }
  }
  const rgba = new Uint8Array(w * h * 4)
  const sample = (row, i) => {
    if (depth === 8) return rows[row * stride + i]
    const bit = i * depth
    return (rows[row * stride + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1)
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4
      if (type === 3) {
        const k = sample(y, x)
        rgba[o] = palette[k * 3]; rgba[o + 1] = palette[k * 3 + 1]; rgba[o + 2] = palette[k * 3 + 2]
        rgba[o + 3] = trns && k < trns.length ? trns[k] : 255
      } else if (type === 0 || type === 4) {
        const g = depth === 8 ? sample(y, x * channels) : Math.round((sample(y, x) * 255) / ((1 << depth) - 1))
        rgba[o] = rgba[o + 1] = rgba[o + 2] = g
        rgba[o + 3] = type === 4 ? sample(y, x * 2 + 1) : 255
      } else {
        for (let c = 0; c < 3; c++) rgba[o + c] = sample(y, x * channels + c)
        rgba[o + 3] = type === 6 ? sample(y, x * 4 + 3) : 255
      }
    }
  }
  return { w, h, rgba }
}

/**
 * Shrinks the picture to a grid of `cell`-sized blocks. With `nearest`, a
 * block takes the one source pixel at its centre (crisp, no new colours).
 * Otherwise a block is see-through when fewer than half its pixels are
 * opaque, and else takes the average colour of its opaque pixels. Returns
 * packed 0xRRGGBB per cell, or -1.
 */
function toGrid(img, cell, nearest) {
  const gw = Math.ceil(img.w / cell), gh = Math.ceil(img.h / cell)
  const grid = new Int32Array(gw * gh)
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      if (nearest) {
        const x = Math.min(img.w - 1, Math.floor(gx * cell + cell / 2))
        const y = Math.min(img.h - 1, Math.floor(gy * cell + cell / 2))
        const o = (y * img.w + x) * 4
        grid[gy * gw + gx] = img.rgba[o + 3] < 128 ? -1 : (img.rgba[o] << 16) | (img.rgba[o + 1] << 8) | img.rgba[o + 2]
        continue
      }
      let r = 0, g = 0, b = 0, n = 0, all = 0
      for (let y = gy * cell; y < Math.min(img.h, (gy + 1) * cell); y++) {
        for (let x = gx * cell; x < Math.min(img.w, (gx + 1) * cell); x++) {
          const o = (y * img.w + x) * 4
          all++
          if (img.rgba[o + 3] < 128) continue
          r += img.rgba[o]; g += img.rgba[o + 1]; b += img.rgba[o + 2]; n++
        }
      }
      grid[gy * gw + gx] = n * 2 < all ? -1 : (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n)
    }
  }
  return { gw, gh, grid }
}

const dist = (p, q) => {
  const dr = ((p >> 16) & 255) - ((q >> 16) & 255)
  const dg = ((p >> 8) & 255) - ((q >> 8) & 255)
  const db = (p & 255) - (q & 255)
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db
}

/**
 * Reduces the grid to at most `colors` colours: the most common colours after
 * rounding each channel to 5 bits become the palette (refined by a few k-means
 * passes), and every cell takes the nearest palette colour.
 */
export function quantize(grid, colors) {
  const round = c => c & 0xf8f8f8
  const counts = new Map()
  for (const c of grid) if (c >= 0) counts.set(round(c), (counts.get(round(c)) ?? 0) + 1)
  let palette = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, colors).map(e => e[0])
  const nearest = c => {
    let best = 0, bd = Infinity
    for (let i = 0; i < palette.length; i++) {
      const d = dist(c, palette[i])
      if (d < bd) { bd = d; best = i }
    }
    return best
  }
  for (let pass = 0; pass < 4; pass++) {
    const sum = palette.map(() => [0, 0, 0, 0])
    for (const c of grid) {
      if (c < 0) continue
      const s = sum[nearest(c)]
      s[0] += (c >> 16) & 255; s[1] += (c >> 8) & 255; s[2] += c & 255; s[3]++
    }
    palette = sum.map((s, i) => (s[3] ? (Math.round(s[0] / s[3]) << 16) | (Math.round(s[1] / s[3]) << 8) | Math.round(s[2] / s[3]) : palette[i]))
  }
  return grid.map(c => (c < 0 ? -1 : palette[nearest(c)]))
}

/**
 * One <path> per colour, of rectangles: runs in a row, merged down rows. Each
 * rectangle after a colour's first moves relatively (`m`) from the previous
 * one's corner, where `z` left the pen, which keeps the numbers short.
 */
export function toPaths(gw, gh, grid) {
  const used = new Uint8Array(gw * gh)
  const byColor = new Map()
  const last = new Map()
  let rects = 0
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const c = grid[y * gw + x]
      if (c < 0 || used[y * gw + x]) continue
      let w = 1
      while (x + w < gw && grid[y * gw + x + w] === c && !used[y * gw + x + w]) w++
      let h = 1
      grow: while (y + h < gh) {
        for (let i = 0; i < w; i++) {
          const k = (y + h) * gw + x + i
          if (grid[k] !== c || used[k]) break grow
        }
        h++
      }
      for (let j = 0; j < h; j++) used.fill(1, (y + j) * gw + x, (y + j) * gw + x + w)
      const prev = last.get(c)
      const move = prev ? `m${x - prev[0]} ${y - prev[1]}` : `M${x} ${y}`
      last.set(c, [x, y])
      byColor.set(c, (byColor.get(c) ?? '') + `${move}h${w}v${h}h-${w}z`)
      rects++
    }
  }
  const hex = c => '#' + c.toString(16).padStart(6, '0')
  // Biggest areas first, so the markup reads background to detail.
  const markup = [...byColor.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([c, d]) => `<path fill="${hex(c)}" d="${d}"/>`)
    .join('')
  return { markup, colors: byColor.size, rects }
}

/**
 * The same picture as toPaths(), about a third of the size: each row's run of a
 * colour is one line, one cell thick. The commonest colour goes first and the
 * others are painted over it, so a run may pass under cells of later colours.
 */
export function toRuns(gw, gh, grid) {
  const count = new Map()
  for (const c of grid) if (c >= 0) count.set(c, (count.get(c) ?? 0) + 1)
  const order = [...count].sort((a, b) => b[1] - a[1]).map(([c]) => c)
  const rank = new Map(order.map((c, i) => [c, i]))
  let rects = 0
  const paths = order.map((c, k) => {
    let d = '', penX = 0, penY = 0
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        if (grid[y * gw + x] !== c) continue
        let end = x
        for (let t = x; t < gw && grid[y * gw + t] >= 0 && rank.get(grid[y * gw + t]) >= k; t++) if (grid[y * gw + t] === c) end = t
        const w = end - x + 1
        d += (d ? `m${x - penX} ${y - penY}` : `M${x} ${y}`) + `h${w}`
        penX = x + w
        penY = y
        x = end
        rects++
      }
    }
    return `<path stroke="#${c.toString(16).padStart(6, '0')}" d="${d}"/>`
  })
  // A line is drawn half above and half below its y: half a cell down puts it on its row.
  return { markup: `<g fill="none" transform="translate(0 .5)">${paths.join('')}</g>`, colors: order.length, rects }
}

/**
 * The picture as vector markup, in grid units: `gw` by `gh`, one unit per
 * output pixel. Wrap it in a scaling `<g>` to place it.
 *
 * `post`, if given, reworks the reduced grid before it is drawn: it gets the
 * cells (0xRRGGBB, or -1 where see-through) and the grid size, and returns
 * the cells to draw.
 */
export function pngToVector(file, cell = 1, colors = 48, { nearest = false, post } = {}) {
  const img = decodePng(readFileSync(file))
  const { gw, gh, grid } = toGrid(img, cell, nearest)
  const reduced = quantize(grid, colors)
  const cells = post ? post(reduced, gw, gh) : reduced
  const { markup, colors: used, rects } = toPaths(gw, gh, cells)
  return { srcW: img.w, srcH: img.h, gw, gh, cells, markup, colors: used, rects }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const [file, cell = '1', colors = '48', preview] = process.argv.slice(2)
  if (!file) {
    console.error('usage: node scripts/png-to-vector.mjs <file.png> [cell] [colors] [preview.svg]')
    process.exit(1)
  }
  const v = pngToVector(file, Number(cell), Number(colors))
  console.log(`${file}: ${v.srcW}x${v.srcH} -> ${v.gw}x${v.gh} grid, ${v.colors} colours, ${v.rects} rects, ${v.markup.length} chars`)
  if (preview) {
    writeFileSync(
      preview,
      `<svg xmlns="http://www.w3.org/2000/svg" width="${v.gw * 4}" height="${v.gh * 4}" viewBox="0 0 ${v.gw} ${v.gh}" shape-rendering="crispEdges">${v.markup}</svg>`,
    )
  }
}
