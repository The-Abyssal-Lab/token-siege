// The Inventory pane's item icons: eight dark-fantasy items drawn once, and a
// pick per skill. The skill's words choose a fitting item (step → scroll,
// design → amulet…), else a hash of its name does, so a skill always gets the
// same item and drawing it costs nothing. The tint shows the source: pink for
// the user's own skills, gold for the project's.

import type { PixelImg } from './pixel-ui'
import type { InventorySource } from './inventory'

/**
 * 12×12 items. `.` empty · `o` ink · `1` light · `2` mid · `3` dark (the
 * tint) · `m` iron · `n` dark iron · `g` gold · `w` highlight.
 */
export const ITEMS = {
  potion: [
    '....oooo....', '....ongo....', '....oooo....', '.....o1o....', '....o1w2o...', '...o12222o..',
    '..o1w22223o.', '..o1222223o.', '..o2222233o.', '...o22333o..', '....ooooo...', '............',
  ],
  scroll: [
    '............', '.oooooooooo.', 'o1w11111112o', 'o1oooooooo2o', '.o11111112o.', '.o1nnnn112o.',
    '.o1111111o..', '.o1nnn112o..', '.o11111112o.', 'o1oooooooo2o', 'o1111111122o', '.oooooooooo.',
  ],
  tome: [
    '..ooooooooo.', '.o222222223o', '.o2gggggg23o', '.o2g1ww1g23o', '.o2g1221g23o', '.o2g1221g23o',
    '.o2gggggg23o', '.o222222223o', '.o222222223o', '.ommmmmmmmmo', '.onnnnnnnnno', '..ooooooooo.',
  ],
  sword: [
    '.........ooo', '........owmo', '.......owmo.', '......owmo..', '.....owmo...', '..o.owmo....',
    '..ogomo.....', '...ogo......', '..o3ogo.....', '.o3o.ogo....', 'o2o...o.....', 'oo..........',
  ],
  ring: [
    '............', '....oooo....', '...o1ww1o...', '...o1221o...', '..ooo33ooo..', '.oggggggggo.',
    'ogo......ogo', 'ogo......ogo', 'ogo......ogo', '.oggggggggo.', '..oooooooo..', '............',
  ],
  amulet: [
    '..o......o..', '..og....go..', '...og..go...', '....oggo....', '....ogo.....', '...ooooo....',
    '..o1ww12o...', '.o1w2222o...', '.o122223o...', '..o2233o....', '...ooooo....', '............',
  ],
  skull: [
    '............', '...oooooo...', '..o111111o..', '.o11111111o.', '.o1oo11oo1o.', '.o1o3oo3o1o.',
    '.o111oo111o.', '..o112211o..', '...o1o1o1o..', '...o2o2o2o..', '....ooooo...', '............',
  ],
  key: [
    '............', '..oooo......', '.o1ww1o.....', 'o1o..o1o....', 'o1o..o1oooo.', 'o1o..o111111',
    '.o1ww1ooo1o.', '..oooo..o1o.', '........o2o.', '.......o22o.', '........oo..', '............',
  ],
} as const satisfies Record<string, readonly string[]>

export type ItemKind = keyof typeof ITEMS

const KINDS = Object.keys(ITEMS) as ItemKind[]

/** The skill's words that pick an item, first match wins. */
const WORDS: [RegExp, ItemKind][] = [
  [/step|plan|todo|list/, 'scroll'],
  [/design|visual|art|style|frontend/, 'amulet'],
  [/review|audit|security/, 'skull'],
  [/doc|guide|read|research/, 'tome'],
  [/test|fix|debug/, 'potion'],
  [/config|setup|key|auth/, 'key'],
  [/attack|fight|siege/, 'sword'],
]

const INK = '#0d0f1e'
const FIXED: Record<string, string> = { o: INK, m: '#8a8296', n: '#4a4f6a', g: '#f5c76b', w: '#ffffff' }

/** Tint per source: light, mid, dark. Grey: a skill the Inventory doesn't list. */
const TINTS: Record<InventorySource | 'other', readonly [string, string, string]> = {
  mine: ['#f9b8de', '#f18acb', '#d65ca9'],
  project: ['#f9dd9a', '#f5c76b', '#c9963a'],
  plugin: ['#a8eef2', '#5fd3dc', '#2f9aa3'],
  other: ['#c9c4d6', '#a09ab0', '#6f6985'],
}

/** FNV-1a: a small, stable hash of the name. */
function hash(s: string): number {
  let h = 2166136261
  for (const ch of s) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** The item a skill gets: its words' fitting item, else one from its name's hash. */
export function itemFor(name: string): ItemKind {
  const n = name.toLowerCase()
  return WORDS.find(([re]) => re.test(n))?.[1] ?? KINDS[hash(n) % KINDS.length]!
}

/** The skill's item as a crisp pixel SVG, each item pixel `dot` px square (36 px at 3). */
export function itemIcon(name: string, source: InventorySource | 'other', dot = 3): PixelImg {
  const rows = ITEMS[itemFor(name)]
  const [light, mid, dark] = TINTS[source]
  const colors: Record<string, string> = { ...FIXED, '1': light, '2': mid, '3': dark }
  const paths: Record<string, string> = {}
  rows.forEach((row, y) => {
    ;[...row].forEach((c, x) => {
      if (c === '.') return
      const fill = colors[c]!
      paths[fill] = (paths[fill] ?? '') + `M${x * dot} ${y * dot}h${dot}v${dot}h-${dot}z`
    })
  })
  const size = 12 * dot
  const body = Object.entries(paths)
    .map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`)
    .join('')
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">${body}</svg>`,
    w: size,
    h: size,
  }
}
