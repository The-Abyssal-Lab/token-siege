// Pixel sprites: each monster as rows of palette letters, drawn as SVG rects
// (one rect per horizontal run, crispEdges), plus the steel armor overlay.

import type { MonsterId } from '../types'

type Sprite = { rows: readonly string[]; palette: Readonly<Record<string, string>> }

const SPRITES: Record<MonsterId, Sprite> = {
  goblin: {
    palette: { G: '#5cb85c', g: '#3e8e3e', k: '#1a1a1a', r: '#c0392b', T: '#8b5a2b', d: '#4a3020', b: '#7a5530' },
    rows: [
      '....gg.....',
      '...gGGg..bb',
      '..GkGGGg.bb',
      '..GGGGGg.b.',
      '...GrrG..b.',
      '..TTTTTTTb.',
      '.GTTTTTT...',
      '..TTTTTT...',
      '...T..T....',
      '..dd..dd...',
    ],
  },
  bees: {
    palette: { Y: '#f1c40f', K: '#222222', W: '#dff3ff', s: '#9a9a9a' },
    rows: [
      '..WW...............',
      '.WWWW....WW........',
      'KYKYK...WWWW.......',
      'YKYKYs.KYKYK.......',
      '.KYK...YKYKYs..WW..',
      '........KYK...WWWW.',
      '..............KYKYK',
      '..............YKYKY',
      '...............KYK.',
    ],
  },
  skeleton: {
    palette: { W: '#e8e8e0', k: '#222222', S: '#c0c6cc', h: '#8a6d3b' },
    rows: [
      '....WWW...',
      '...WWWWW..',
      '...WkWkW..',
      '...WWWWW..',
      '....WkW...',
      'S....W....',
      'S..WWWWW..',
      'S..W.W.W..',
      'hWWW.W.WW.',
      '.....W....',
      '....WWW...',
      '....W.W...',
      '....W.W...',
      '...WW.WW..',
    ],
  },
  centipede: {
    palette: { R: '#8e3b2e', r: '#b5523f', k: '#111111', l: '#5a2018' },
    rows: [
      '.k..................',
      'kRR.rr.rr.rr.rr.rr..',
      'RkRrrrrrrrrrrrrrrrr.',
      'RRRrrrrrrrrrrrrrrrrr',
      '.l.l.l.l.l.l.l.l.l..',
      'l.l.l.l.l.l.l.l.l.l.',
    ],
  },
  dragon: {
    palette: { R: '#c0392b', r: '#922b21', Y: '#f5b041', k: '#111111' },
    rows: [
      '........rr.....rr.',
      '.......rRRr...rRr.',
      '..RRR..rRRRr.rRRr.',
      '.RkRRR.rRRRRrRRr..',
      'RRRRRRR.rRRRRRr...',
      'YYRRRRRRRRRRRR....',
      '..RRRYYYYRRRRRR...',
      '....RYYYYYRRRRRRR.',
      '....RRYYYRRR..RRRR',
      '.....RRRRRR.....RR',
      '.....R..R.R.......',
      '....rr..rr.r......',
    ],
  },
  troll: {
    palette: { G: '#7f8c6d', g: '#5d6b4f', k: '#111111', T: '#6e4b2a', w: '#eeeeee', c: '#5a4632' },
    rows: [
      '...GGGGG....',
      '..GGGGGGG...',
      '..GkGGkGG...',
      '..GGGGGGG...',
      '..GwGGGwG...',
      '...GGGGG....',
      '.GGGGGGGGG..',
      'GGGGGGGGGGG.',
      'GG.GGGGG.GG.',
      'Gc.GGGGG..G.',
      'cc.TTTTT....',
      'c..TTTTT....',
      '...GG..GG...',
      '...GG..GG...',
      '..ggg..ggg..',
    ],
  },
  ice: {
    palette: { C: '#aee9ff', c: '#5dade2', W: '#ffffff', k: '#1b4f72' },
    rows: [
      '....W.....',
      '...CWC....',
      '..CCCCC...',
      '.CkCCkCC..',
      '..CCCCC...',
      'C..cCc..C.',
      'CC.CCC.CC.',
      '.CCCCCCC..',
      '..CCcCC...',
      '...CcC....',
      '..CC.CC...',
      '..C...C...',
      '.cC...Cc..',
    ],
  },
  spider: {
    palette: { K: '#3a3a46', k: '#1c1c24', R: '#e74c3c', P: '#8e44ad' },
    rows: [
      '.....KKKKK........',
      'k...KKKKKKK...k...',
      '.k.KKKPPKKKK.k....',
      '..kKRKKPKKKKk.....',
      'kkKKKKKKKKKKKkkk..',
      '..kKKKKKKKKKk.....',
      '.k..KKKKKKK..k....',
      'k..k.......k..k...',
      '..k.........k.....',
    ],
  },
  hydra: {
    palette: { G: '#27ae60', g: '#1e8449', k: '#111111', Y: '#f4d03f' },
    rows: [
      'GG......GG........',
      'kGG....GkG........',
      'GGG.GG.GGG........',
      '.gG.kGG.gG........',
      '..gGGGG..g........',
      '...g.Gg..gG.......',
      '....g.g...gG......',
      '.....ggg...gGGG...',
      '......GGGGGGGGGG..',
      '.....GYYYYGGGGGGG.',
      '.....GYYYYYGGGGGGG',
      '......GGGGGGGG..GG',
      '......GG..GG......',
      '.....gg..gg.......',
    ],
  },
  lich: {
    palette: { Y: '#f1c40f', W: '#e8e8e0', k: '#111111', G: '#48c9b0', P: '#5b2c6f', p: '#7d3c98', s: '#8e7d5a', O: '#c39bd3' },
    rows: [
      '..Y.Y.Y...',
      '..YYYYY..O',
      '..WWWWW..s',
      '..WGWGW..s',
      '..WWWWW..s',
      '...WkW...s',
      '.PPPPPPP.s',
      'PPpPPPpPPs',
      'P.PPPPP.Ps',
      '..PPpPP..s',
      '..PPPPP...',
      '.PPPpPPP..',
      '.PPPPPPP..',
      'PPPPPPPPP.',
    ],
  },
  demon: {
    palette: { R: '#a93226', r: '#7b241c', H: '#e5d8b0', Y: '#f4d03f', k: '#111111', w: '#4a1c17' },
    rows: [
      'H..........H..',
      'HH........HH..',
      '.HH.RRRR.HH...',
      '..HRRRRRRH....',
      '...RYRRYR.....',
      '...RRRRRR.....',
      'w...RkkR....w.',
      'ww.RRRRRR..ww.',
      'wwRRRRRRRRRww.',
      'wwRRrRRrRRRww.',
      'w.RR.RRR.RR.w.',
      '..RR.RRR.RR...',
      '....RRRRR.....',
      '....RR.RR.....',
      '....RR.RR.....',
      '...rrr.rrr....',
    ],
  },
}

const STEEL = '#aab7c4'
const STEEL_DARK = '#6c7a89'

export type Drawn = { svg: string; w: number; h: number }

/** The sprite's grid, armor applied: a helmet on each column's top and a band. */
function grid(id: MonsterId, isArmored: boolean): (string | null)[][] {
  const sprite = SPRITES[id]
  const w = Math.max(...sprite.rows.map(r => r.length))
  const cells = sprite.rows.map(row =>
    Array.from({ length: w }, (_, x) => {
      const ch = row[x] ?? '.'
      return ch === '.' ? null : (sprite.palette[ch] ?? null)
    }),
  )
  if (!isArmored) return cells
  const h = cells.length
  // Helmet: the top two opaque pixels of each column in the upper third.
  for (let x = 0; x < w; x++) {
    let top = -1
    for (let y = 0; y < h; y++) {
      if (cells[y]![x]) {
        top = y
        break
      }
    }
    if (top < 0 || top > Math.floor(h / 3)) continue
    cells[top]![x] = STEEL
    if (top + 1 < h && cells[top + 1]![x]) cells[top + 1]![x] = STEEL_DARK
  }
  // Band: the opaque pixels of one row a little below the middle.
  const band = Math.min(h - 1, Math.round(h * 0.55))
  for (let x = 0; x < w; x++) if (cells[band]![x]) cells[band]![x] = STEEL
  return cells
}

/** Rects for a grid, one per horizontal run of one color. */
export function gridToSvg(cells: (string | null)[][]): string {
  const out: string[] = []
  cells.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const color = row[x]
      if (!color) {
        x++
        continue
      }
      let end = x + 1
      while (end < row.length && row[end] === color) end++
      out.push(`<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${color}"/>`)
      x = end
    }
  })
  return out.join('')
}

/** A monster at the origin, facing left, `w` by `h` pixels. */
export function monsterSvg(id: MonsterId, isArmored: boolean): Drawn {
  const cells = grid(id, isArmored)
  return { svg: gridToSvg(cells), w: cells[0]!.length, h: cells.length }
}

/** A standalone SVG of one monster, for the battle log and the bestiary. */
export function monsterIcon(id: MonsterId, isArmored: boolean, px = 3): string {
  const m = monsterSvg(id, isArmored)
  const size = Math.max(m.w, m.h) + 2
  const ox = (size - m.w) / 2
  const oy = (size - m.h) / 2
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size * px}" height="${size * px}" ` +
    `viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
    `<g transform="translate(${ox} ${oy})">${m.svg}</g></svg>`
  )
}

export function spriteSize(id: MonsterId): { w: number; h: number } {
  const rows = SPRITES[id].rows
  return { w: Math.max(...rows.map(r => r.length)), h: rows.length }
}

export const MONSTER_IDS = Object.keys(SPRITES) as MonsterId[]
