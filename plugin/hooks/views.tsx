// The panes: the Tower Sheet and the knocked-out choice. Night-blue background
// (set when the pane opens), muted beige text. The Battle log is in
// battle-log.tsx. The v1 panes are kept in reference/v1/hooks/views.tsx.
//
// The Tower Sheet is pixel art ("dungeon frames"). The app draws text only in
// its system font, a borderStyle as a rounded card and every Button as a native
// one, so the pixel parts are pictures (pixel-ui.ts): the titles, names and
// words in a pixel font, square frames of nested coloured Boxes, segmented
// bars, and bevelled buttons with a blank Button laid over each. The long
// sentences stay text, to stay readable. The terminal draws all of it as text.

import type { ElementTable } from 'claude-code'

import type { Life, SkillAi } from '../types'

import { NO_HOVER } from './buttons'
import { fmtClock, fmtTok } from './format'
import type { Inventory, InventoryItem, InventorySource } from './inventory'
import { itemIcon } from './inventory-art'
import { band, blankFor, type ButtonLook, pixelButton, pixelText, segBar, textCells } from './pixel-ui'
import type { Finding, Level, Rating, SkillCheck, Tip } from './skill-check'
import { AI_MODEL, type AdviceLine, type AiRead, type Plan } from './preflight'
import type { Damage } from './rate'
import type { WarmVerdict } from './shield'
import { type Reserve, type Rot, type Ward, WARD_PIPS } from './towerlog'
import { towerLogAlt, towerLogSvg } from './towerlog-art'

/**
 * The panes' night blue. Asked of the surface when a pane opens, but that is a
 * request it may not grant (or another plugin may drop), so each pane also
 * paints it on its own root Box.
 */
export const PANE_BG = '#1b2246'

export const BEIGE = '#e8dcc0'
export const RED = '#ff6b6b'
export const DIM = '#b8ae98'
export const GOLD = '#f5c76b'
export const PINK = '#f18acb'
export const CYAN = '#5fd3dc'
const WARD_DIM = '#4f7d86'
const BLIGHT = '#9ab84a'
export const AMBER = '#f1c40f'
export const MUTED = '#8a8296'
/** The AI's colour: violet, apart from the four readings' colours. */
export const AI_VIOLET = '#a45de0'
/** The bars' empty parts, as on the strip: the reserve's spent share, the ward's faded pips. */
const RESERVE_SPENT = '#44245f'
const WARD_EMPTY = '#2f5960'
/** The darkest ink: frame outlines, bar edges, button edges. */
export const INK = '#0d0f1e'

/** A card's square frame, outside in: ink, violet, deep purple, 4 px each, around the card's fill. */
const FRAME = [INK, '#7544a8', '#291b45']
const CARD = '#19213b'

/** The sheet's title: gold pixels with a purple drop shadow. */
export const TITLE_DOT = 4
export const TITLE_SHADOW = '#44245f'
/** Card names and words: 2 px per font pixel. */
const NAME_DOT = 2

/** The buttons: a plain one, the main one (the suggested action), and Prepare for attack's pink. */
export const NORMAL: ButtonLook = { fill: '#2b2f5a', light: '#4a4f8a', shade: '#16183a', edge: INK, text: BEIGE }
export const PRIMARY: ButtonLook = { fill: '#7544a8', light: '#a45de0', shade: '#44245f', edge: INK, text: '#ffffff' }
export const PREPARE: ButtonLook = { fill: '#d65ca9', light: PINK, shade: '#7544a8', edge: '#101426', text: '#101426' }

/** What the sheet's buttons do (register.tsx). */
export type TowerSheetActions = {
  prepare: () => void
  askAi: () => void
  runAi: () => void
  cancelAi: () => void
  warmUp: () => void
  compact: () => void
  askClear: () => void
  confirmClear: () => void
  cancelClear: () => void
  toggleSound: () => void
}

export type TowerLogData = {
  reserve: Reserve
  ward: Ward
  rot: Rot
  damage: Damage
  life: Life
  /** Is warming the cache up worth it now (shield.ts). */
  warm: WarmVerdict
  /** The button the context card suggests, if any (rot.ts). */
  suggestion: 'compact' | 'clear' | null
  /** Claude is working: the buttons are drawn dim (a press waits and says so). */
  isBusy: boolean
  /** Clear was pressed once: the card asks to confirm. */
  isClearAsked: boolean
  /** The hit sounds are on; the title row's SOUND button turns them on and off. */
  isSoundOn?: boolean
  /** The last Battle plan "Prepare for attack" made, or null before the first press. */
  plan: Plan | null
  /** The optional AI deeper read under the plan, or null before it is asked for. */
  aiRead: AiRead | null
  /** Too narrow for the tower and the cards side by side: the plan goes right under the button. */
  isNarrow: boolean
  /**
   * The surface draws pictures. The terminal's element table has an Svg too,
   * drawn as an empty box, so there the sheet is all text.
   */
  hasPictures: boolean
  act: TowerSheetActions
}

// A Box's plain numbers (width, minWidth, height, gap, padding) are character
// cells on every surface, the desktop included, never pixels. Only an Svg's
// own `width` and `height` props are CSS pixels.

/** The cards' narrowest, in cells: about 220 px of text on the desktop. */
const CARDS_MIN_CELLS = 28
/** A Battle plan tile's narrowest, in cells: about 150 px. */
const TILE_MIN_CELLS = 18
/**
 * A tile starts just under half the row, so two sit side by side on a wide
 * pane (left to its text's width, each tile wraps alone). On a narrow pane
 * (isNarrow) each tile takes the full width, one on top of the other.
 */
const TILE_WIDTH = '46%'

/**
 * Below this many columns across the pane's body, the tower (its 158 px
 * button, about 22 cells with its padding), a gap and the cards' 28 cells no
 * longer fit side by side, inside the pane's padding: the cards wrap under
 * the tower near 61 columns (measured with .claude/preview/pane-preview.mjs,
 * 2026-12-01), so the plan moves under the button from 62 down. The cards
 * start at CARDS_MIN_CELLS wide, so this holds whatever their sentences' length.
 */
export const NARROW_COLUMNS = 62

/** Heights in CSS pixels for the thin pictures: the bars, a footer's rule, a tile's top edge. */
const BAR_PX = 12
const RULE_PX = 2
const EDGE_PX = 4

/** Each advice line's label colour, as its card's: context blight, cache cyan, pattern gold, reserve pink; rules violet. */
const ADVICE_COLOR: Record<AdviceLine['label'], string> = {
  Context: BLIGHT,
  Cache: CYAN,
  Pattern: GOLD,
  Reserve: PINK,
  Rules: AI_VIOLET,
  Tools: '#d65ca9',
  Model: BEIGE,
  Helpers: '#7fc8ff',
}


/** The verdict's colour: gold when worth it, dim when not yet, muted when not worth it. */
const VERDICT_COLOR: Record<WarmVerdict['verdict'], string> = { now: GOLD, wait: DIM, skip: MUTED }

/** The reserve's word: pink while there is plenty, amber then red as it runs low, a second cue besides the number. */
const RESERVE_COLOR: Record<Reserve['level'], string> = { full: PINK, low: AMBER, critical: RED, unknown: DIM }

export function hasSvg(ui: ElementTable): ui is ElementTable<'desktop'> | ElementTable<'mobile'> | ElementTable<'vscode'> {
  return 'Svg' in ui
}

/** The table without its Svg, for a surface that draws no pictures. */
export function withoutSvg(ui: ElementTable): Omit<ElementTable, 'Svg'> {
  const { Svg: _svg, ...rest } = ui as ElementTable & { Svg?: unknown }
  return rest
}

/** What each reading means, in its own card. */
const MEANING = {
  reserve: 'The 5-hour token allowance left. It drains with each prompt and refills at the reset.',
  ward: 'The prompt cache. While WARM, cache reads cost far less; it goes COLD when unused for its lifetime.',
  rot: 'How degraded the context is (fullness and compactions). It is not your token reserve.',
}

/** A word in the pixel font where pictures draw (its alt is the word), bold text elsewhere. */
export function Word(ui: ElementTable, key: string, text: string, color: string, dot = NAME_DOT, shadow?: string) {
  if (!hasSvg(ui))
    return (
      <ui.Text key={key} bold color={color}>
        {text}
      </ui.Text>
    )
  const img = pixelText(text, color, dot, shadow)
  return <ui.Svg key={key} source={img.source} alt={text} width={img.w} height={img.h} />
}

/** A plain line of text: a sentence stays in the system font, to stay readable. */
export function Line(ui: ElementTable, key: string, text: string, color: string, size: 'body' | 'footnote' = 'footnote') {
  return (
    <ui.Text key={key} size={size} color={color}>
      {text}
    </ui.Text>
  )
}

/**
 * A pixel button: the picture with a blank, invisible Button laid over it (a
 * Button holds only system text), as the strip's CLOSE and TOWER tiles. The
 * terminal keeps the plain Button.
 */
export function PixelButton(ui: ElementTable, key: string, word: string, look: ButtonLook, dim: boolean, onPress: () => void) {
  if (!hasSvg(ui)) return <ui.Button key={key} label={word} variant={look === PRIMARY ? 'primary' : undefined} dimColor={dim} onPress={onPress} />
  const img = pixelButton(word.toUpperCase(), look, dim)
  return (
    <ui.Box key={`${key}-tile`} flexShrink={0}>
      <ui.Svg key={`${key}-img`} source={img.source} alt={word} width={img.w} height={img.h} />
      <ui.Box position="absolute" top={0} left={0} right={0} bottom={0}>
        <ui.Button key={key} plain hover={NO_HOVER} onPress={onPress}>
          <ui.Text size="body" color="transparent" hover={NO_HOVER}>
            {blankFor(img.w)}
          </ui.Text>
        </ui.Button>
      </ui.Box>
    </ui.Box>
  )
}

/** A segmented bar like the strip's: a picture where the surface draws one, else 20 text cells. */
export function Bar(ui: ElementTable, key: string, share: number, color: string, empty: string, alt: string) {
  // A fixed thin height: the blocks stretch across the row, never taller.
  if (hasSvg(ui)) return <ui.Svg key={key} source={segBar(share, color, empty, 20, INK)} alt={alt} height={BAR_PX} />
  const n = Math.max(0, Math.min(20, Math.round(share * 20)))
  return (
    <ui.Text key={key} color={color}>
      {'█'.repeat(n)}
      <ui.Text color={empty}>{'█'.repeat(20 - n)}</ui.Text>
    </ui.Text>
  )
}

/** A straight pixel rule over a card's action footer. The terminal has the spacing alone. */
export function Rule(ui: ElementTable) {
  if (!hasSvg(ui)) return null
  return <ui.Svg key="rule" source={band([FRAME[FRAME.length - 1]!])} alt="Divider" height={RULE_PX} />
}

/**
 * A card: a square pixel frame around its fill. Each band is a Box with a
 * fill and a 4 px padding, nested: no borderStyle, which the app draws as a
 * rounded card. The terminal draws the fill alone. With `grow`, every band
 * grows to fill the box it is in, so cards side by side match in size.
 */
export function Frame(ui: ElementTable, key: string, inner: unknown, padding: 'xs' | 'md' | 'lg' = 'lg', grow = false) {
  const { Box } = ui
  const fill = (
    <Box key="fill" flexDirection="column" gap="md" padding={padding} backgroundColor={CARD} flexGrow={1}>
      {inner as never}
    </Box>
  )
  if (!hasSvg(ui))
    return (
      <Box key={key} flexDirection="column" flexGrow={grow ? 1 : undefined}>
        {fill}
      </Box>
    )
  return FRAME.reduceRight<unknown>(
    (child, color, i) => (
      <Box key={i === 0 ? key : `band${i}`} flexDirection="column" padding="xs" backgroundColor={color} flexGrow={grow ? 1 : undefined}>
        {child as never}
      </Box>
    ),
    fill,
  ) as never
}

/**
 * One reading as a card: its name on the left and its word on the right,
 * then its bar if it has one, its plain lines, and what it means.
 */
function StateCard(
  ui: ElementTable,
  key: string,
  name: string,
  word: string,
  color: string,
  bar: unknown,
  lines: string[],
  meaning: string,
  footer: unknown = null,
) {
  const { Box } = ui
  return Frame(
    ui,
    key,
    <Box key="inner" flexDirection="column" gap="md">
      <Box key="head" flexDirection="row" justifyContent="space-between" alignItems="center" gap="md">
        {Word(ui, 'name', name, BEIGE)}
        {Word(ui, 'word', word, color)}
      </Box>
      {bar as never}
      <Box key="lines" flexDirection="column" gap="xs">
        {lines.map((line, i) => Line(ui, `l${i}`, line, i === 0 ? BEIGE : DIM, i === 0 ? 'body' : 'footnote'))}
      </Box>
      {Line(ui, 'meaning', meaning, DIM)}
      {footer as never}
    </Box>,
  )
}

/**
 * The ward's action footer: the verdict on the left (WORTH IT, NOT YET, NOT
 * WORTH IT), Warm up on the right, the main button only when worth it.
 */
function WardFooter(ui: ElementTable, d: TowerLogData) {
  const { Box } = ui
  const isWorth = d.warm.verdict === 'now'
  return (
    <Box key="footer" flexDirection="column" gap="md" marginTop="sm">
      {Rule(ui)}
      <Box key="row" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" gap="md">
        {Word(ui, 'verdict', d.warm.label, VERDICT_COLOR[d.warm.verdict])}
        {PixelButton(ui, 'warm', 'Warm up', isWorth ? PRIMARY : NORMAL, !isWorth || d.isBusy, d.act.warmUp)}
      </Box>
    </Box>
  )
}

/**
 * The context's action footer: what it suggests on the left (nothing while
 * fresh or hazy), Compact and Clear on the right, the suggested one the main
 * button. After a first press on Clear: the warning and Yes, clear / Cancel.
 */
function RotFooter(ui: ElementTable, d: TowerLogData) {
  const { Box } = ui
  if (d.isClearAsked) {
    return (
      <Box key="footer" flexDirection="column" gap="md" marginTop="sm">
        {Rule(ui)}
        {Line(ui, 'ask', "Clear wipes this conversation. It can't be undone.", BEIGE, 'body')}
        <Box key="row" flexDirection="row" gap="md" alignItems="center">
          {PixelButton(ui, 'clear-yes', 'Yes, clear', PRIMARY, false, d.act.confirmClear)}
          {PixelButton(ui, 'clear-no', 'Cancel', NORMAL, false, d.act.cancelClear)}
        </Box>
      </Box>
    )
  }
  return (
    <Box key="footer" flexDirection="column" gap="md" marginTop="sm">
      {Rule(ui)}
      <Box key="row" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" gap="md">
        {d.suggestion === null ? (
          // Nothing to suggest while fresh or hazy: an empty spacer keeps the buttons on the right.
          <Box key="suggestion" />
        ) : (
          Word(ui, 'suggestion', `SUGGESTED: ${d.suggestion.toUpperCase()}`, BLIGHT)
        )}
        <Box key="buttons" flexDirection="row" gap="md" alignItems="center">
          {PixelButton(ui, 'compact', 'Compact', d.suggestion === 'compact' ? PRIMARY : NORMAL, d.isBusy, d.act.compact)}
          {PixelButton(ui, 'clear', 'Clear', d.suggestion === 'clear' ? PRIMARY : NORMAL, d.isBusy, d.act.askClear)}
        </Box>
      </Box>
    </Box>
  )
}

export const AI_NAME = AI_MODEL.charAt(0).toUpperCase() + AI_MODEL.slice(1)

/**
 * The optional AI deeper read, under the tiles. The first press sends nothing:
 * it says the read uses AI, about how many tokens, and what it sends, with
 * Run it / Cancel. The answer then says what it really used.
 */
function AiPart(ui: ElementTable, ai: AiRead | null, act: TowerSheetActions) {
  const { Box } = ui
  if (ai === null || ai.state === 'failed') {
    return (
      <Box key="ai" flexDirection="column" gap="xs" alignItems="flex-start">
        {PixelButton(ui, 'ai-ask', 'Deeper read with AI', NORMAL, false, act.askAi)}
        {Line(ui, 'ai-note', ai?.state === 'failed' ? ai.why : 'Uses AI: asks before it runs.', ai?.state === 'failed' ? RED : MUTED)}
      </Box>
    )
  }
  if (ai.state === 'asked') {
    return Frame(
      ui,
      'ai',
      <Box key="inner" flexDirection="column" gap="md">
        {Line(ui, 'ai-cost', `This asks ${AI_NAME} (AI) and uses about ${fmtTok(ai.estimate)} tokens from your 5-hour window.`, BEIGE, 'body')}
        {Line(ui, 'ai-sends', `Sends the numbers of your last ${ai.sample} prompts (tokens, files read, subagents) and this plan, never their text.`, DIM)}
        <Box key="ai-buttons" flexDirection="row" gap="md" alignItems="center">
          {PixelButton(ui, 'ai-run', `Run it (~${fmtTok(ai.estimate)} tokens)`, PRIMARY, false, act.runAi)}
          {PixelButton(ui, 'ai-cancel', 'Cancel', NORMAL, false, act.cancelAi)}
        </Box>
      </Box>,
      'md',
    )
  }
  if (ai.state === 'running') return Line(ui, 'ai', `Asking ${AI_NAME}…`, AI_VIOLET)
  return Frame(
    ui,
    'ai',
    <Box key="inner" flexDirection="column" gap="md">
      <Box key="ai-head" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" gap="md">
        {Word(ui, 'ai-title', 'AI READ', AI_VIOLET)}
        {Line(ui, 'ai-used', `${AI_NAME} · ${ai.used.toLocaleString('en-US')} tokens used · from the numbers only`, MUTED)}
      </Box>
      {Line(ui, 'ai-text', ai.text, BEIGE, 'body')}
    </Box>,
    'md',
  )
}

/** Each state's word and colour: a second cue besides the colour. */
const STATE_WORD: Record<AdviceLine['state'], string> = { ok: 'OK', watch: 'WATCH', problem: 'PROBLEM' }
const STATE_COLOR: Record<AdviceLine['state'], string> = { ok: BLIGHT, watch: AMBER, problem: RED }

/** The to-dos as short bulleted lines. */
function Todos(ui: ElementTable, line: AdviceLine, mark = '•') {
  return (
    <ui.Box key="todo" flexDirection="column" gap="xs">
      {line.todo.map((t, i) => Line(ui, `t${i}`, `${mark} ${t}`, BEIGE, 'body'))}
    </ui.Box>
  )
}

/** The plan's head: its title, and where it came from and when. */
function PlanHead(ui: ElementTable, plan: Plan) {
  return (
    <ui.Box key="head" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" gap="md">
      {Word(ui, 'title', 'BATTLE PLAN', GOLD)}
      {Line(ui, 'source', `Local check at ${fmtClock(plan.at)} · no AI, no tokens used`, MUTED)}
    </ui.Box>
  )
}

function Edge(ui: ElementTable, color: string, alt: string) {
  return hasSvg(ui) ? <ui.Svg key="edge" source={band([color, color])} alt={alt} height={EDGE_PX} /> : null
}

function PlanTiles(ui: ElementTable, plan: Plan, d: TowerLogData) {
  const { Box } = ui
  return (
    <Box key="plan" flexDirection="column" gap="md" width="100%">
      {PlanHead(ui, plan)}
      <Box key="tiles" flexDirection="row" flexWrap="wrap" gap="md">
        {/* The plan's lines, then the sharper advice (variant A, 2026-12-15): Tools, Model and Helpers as tiles too. */}
        {[...plan.lines, ...(plan.more ?? [])].map(line => (
          <Box key={line.label} flexGrow={1} flexShrink={1} width={d.isNarrow ? '100%' : TILE_WIDTH} minWidth={TILE_MIN_CELLS} flexDirection="column">
            {Frame(ui, 'tile',
              <Box key="inner" flexDirection="column" gap="md">
                {Edge(ui, ADVICE_COLOR[line.label], `${line.label} tile`)}
                <Box key="top" flexDirection="row" justifyContent="space-between" alignItems="center" gap="md">
                  {Word(ui, 'label', line.label.toUpperCase(), ADVICE_COLOR[line.label])}
                  {Word(ui, 'state', STATE_WORD[line.state], STATE_COLOR[line.state])}
                </Box>
                {Line(ui, 'fact', `${line.word} · ${line.fact}`, DIM)}
                {Todos(ui, line)}
              </Box>, 'md')}
          </Box>
        ))}
      </Box>
      {AiPart(ui, d.aiRead, d.act)}
    </Box>
  )
}

/**
 * The Tower Sheet: the tower on the left, big and bare (only the blight on
 * its stones), with Prepare for attack under it, and the three readings on
 * the right as framed cards, each with what it means. The Battle plan's tiles
 * go under everything on a wide pane, and right under the button on a narrow
 * one, where the cards wrap under the tower. The terminal has no picture:
 * the cards alone, as text, their bars as text.
 */
export function towerLogPane(table: ElementTable, d: TowerLogData) {
  // Without pictures, a table with no Svg: every helper then draws text.
  const ui = d.hasPictures ? table : (withoutSvg(table) as ElementTable)
  const { Box, Text } = ui
  const wardColor = d.ward.isWarm ? CYAN : WARD_DIM
  const rotColor = d.rot.stage === 'fresh' ? GOLD : d.rot.stage === 'rotten' ? RED : BLIGHT
  const picture = towerLogSvg({ damage: d.damage, life: d.life, rot: d.rot })
  const plan = d.plan === null ? null : PlanTiles(ui, d.plan, d)
  // The cards start at their narrowest and grow to fill the row. Without that
  // starting width, flexbox sizes them by their longest sentence and they wrap
  // under the tower near 112 columns, long before NARROW_COLUMNS.
  const states = (
    <Box key="states" flexDirection="column" gap="lg" flexGrow={1} flexShrink={1} width={CARDS_MIN_CELLS} minWidth={CARDS_MIN_CELLS}>
      {StateCard(
        ui,
        'reserve',
        '5-HOUR RESERVE',
        d.reserve.label,
        RESERVE_COLOR[d.reserve.level],
        Bar(ui, 'bar', (d.reserve.left ?? 0) / 100, PINK, RESERVE_SPENT, `Reserve bar: ${d.reserve.label}`),
        [d.reserve.detail, ...d.reserve.outlook],
        MEANING.reserve,
      )}
      {StateCard(
        ui,
        'ward',
        'CACHE WARD',
        d.ward.label,
        wardColor,
        Bar(ui, 'bar', d.ward.pips / WARD_PIPS, CYAN, WARD_EMPTY, `Ward bar: ${d.ward.label}, ${d.ward.pips} of ${WARD_PIPS}`),
        [d.ward.detail],
        MEANING.ward,
        WardFooter(ui, d),
      )}
      {StateCard(ui, 'rot', 'CONTEXT ROT', d.rot.label, rotColor, null, [d.rot.used, d.rot.compacted], MEANING.rot, RotFooter(ui, d))}
    </Box>
  )
  return (
    <Box flexDirection="column" padding="xl" gap="xl" backgroundColor={PANE_BG} minHeight="100%">
      <Box key="pane-title" flexDirection="row" justifyContent="space-between" alignItems="center" gap="md">
        {hasSvg(ui) ? (
          Word(ui, 'title', 'TOWER', GOLD, TITLE_DOT, TITLE_SHADOW)
        ) : (
          <Text bold size="title" color={GOLD}>
            TOWER
          </Text>
        )}
        {/* The hit sounds, off unless turned on here. */}
        {PixelButton(ui, 'sound', d.isSoundOn ? 'Sound on' : 'Sound off', d.isSoundOn ? PRIMARY : NORMAL, false, d.act.toggleSound)}
      </Box>
      {/* Centred: on a wide pane the cards grow to fill the row, so nothing moves;
          on a narrow one the tower is alone on its line and stands in the middle. */}
      <Box key="sheet" flexDirection="row" flexWrap="wrap" gap="xl" alignItems="flex-start" justifyContent="center">
        {/* The tower's column: the picture (graphical surfaces only), then Prepare for attack. */}
        <Box key="tower" flexDirection="column" alignItems="center" gap="md" flexShrink={0} paddingX="md">
          {hasSvg(ui) ? <ui.Svg key="picture" source={picture} alt={towerLogAlt(d.reserve.label, d.ward.label, d.rot.label)} /> : null}
          {PixelButton(ui, 'prepare', 'Prepare for attack', PREPARE, false, d.act.prepare)}
        </Box>
        {/* Narrow: the plan right under the button, then the cards. Wide: the cards, then the plan under everything. */}
        {d.isNarrow ? plan : states}
        {d.isNarrow ? states : plan}
      </Box>
    </Box>
  )
}

// ---------------------------------------------------------------- inventory

/** Each section: its label, colour and gem (a shape too, never colour alone). */
const SECTION: Record<InventorySource, { label: string; color: string; gem: string[] }> = {
  mine: { label: 'MINE', color: PINK, gem: ['00100', '01110', '11111', '01110', '00100'] },
  project: { label: 'PROJECT', color: GOLD, gem: ['01110', '11111', '11111', '11111', '01110'] },
  // Token Siege's own skills, wherever the session is (variant C, 2026-12-08).
  plugin: { label: 'PLUGIN', color: CYAN, gem: ['10001', '01010', '00100', '01010', '10001'] },
}
/**
 * A slot's width in cells, added up so its content fits (see the design
 * skill's pane conventions): a 112 px column (the 36 px item, a name line of
 * NAME_LINE body letters, the INSPECT button) + 2 × 4 px fill padding +
 * 2 × 3 × 4 px Frame bands = 144 px = 18 cells. Two across a ~380 px pane,
 * with a gap, so the cards don't feel squeezed (variant B, 2026-12-01).
 */
const SLOT_CELLS = 18
/** Letters per line of a slot's name: about what fits its fill at body size. */
const NAME_LINE = 14

/**
 * The name broken at its hyphens into lines of NAME_LINE letters or fewer
 * (a longer word gets its own line), each drawn centred: Text has no
 * alignment of its own, so a wrapped name would sit flush left.
 */
export function nameLines(name: string, max = NAME_LINE): string[] {
  const parts = name.split(/(?<=-)/)
  const lines: string[] = []
  for (const p of parts) {
    const last = lines.length - 1
    if (last >= 0 && lines[last]!.length + p.length <= max) lines[last] += p
    else lines.push(p)
  }
  return lines
}

/**
 * One skill's slot: a Tower card (Frame) holding its item, its name and an
 * INSPECT button that opens its drawer (variant B, 2026-12-01). A blank
 * Button over the whole card was too wide for its blanks: the app cut its
 * label and drew a "…" on the card. The terminal: a plain Button. Without
 * `onPress`, a skill with no drawer (the Battle log's grey ones): no button.
 */
export function Slot(ui: ElementTable, item: { name: string; source: InventorySource | 'other' }, onPress: (() => void) | null) {
  const { Box } = ui
  const key = `${item.source}-${item.name}`
  if (!hasSvg(ui)) return onPress === null ? Line(ui, key, item.name, MUTED, 'body') : <ui.Button key={key} label={item.name} onPress={onPress} />
  const icon = itemIcon(item.name, item.source)
  const inner = (
    <Box key="slot" flexDirection="column" alignItems="center" gap="sm" paddingY="sm" flexGrow={1}>
      <ui.Svg key="item" source={icon.source} alt={item.name} width={icon.w} height={icon.h} />
      <Box key="name" flexDirection="column" alignItems="center" flexGrow={1}>
        {nameLines(item.name).map((l, i) => (
          <ui.Text key={`l${i}`} size="body" color={BEIGE}>
            {l}
          </ui.Text>
        ))}
      </Box>
      {onPress === null ? null : PixelButton(ui, `open-${key}`, 'Inspect', PRIMARY, false, onPress)}
    </Box>
  )
  return (
    <Box key={key} width={SLOT_CELLS} flexShrink={0} flexDirection="column">
      {Frame(ui, 'card', inner, 'xs')}
    </Box>
  )
}

// ---------------------------------------------------------------- skill drawer

/** The drawer's title: the skill name in orange, as the Tower title is gold. */
const ORANGE = '#f39c4a'
const DRAWER_DOT = 3
/** The title's widest line in px: what's left beside CLOSE in a ~380 px pane. */
const DRAWER_TITLE_PX = 190
/** Labels: a colour each, and always the word (never colour alone). */
const LABEL_COLOR: Record<string, string> = {
  Healthy: BLIGHT,
  'Needs attention': AMBER,
  Risk: RED,
  Unknown: MUTED,
  General: BEIGE,
  'Project-specific': GOLD,
  'Tool-specific': CYAN,
}
const LEVEL_COLOR: Record<Level, string> = { risk: RED, attention: AMBER, ok: BLIGHT, info: MUTED }

/** The name broken at hyphens into lines that fit `px` in the pixel font at `dot`. */
export function titleLines(name: string, px = DRAWER_TITLE_PX, dot = DRAWER_DOT): string[] {
  const lines: string[] = []
  for (const part of name.toUpperCase().split(/(?<=-)/)) {
    const last = lines.length - 1
    if (last >= 0 && textCells(lines[last]! + part) * dot <= px) lines[last] += part
    else lines.push(part)
  }
  return lines
}

/** One finding as a line: a coloured bullet, the text, its line in the file when known. */
function FindingLine(ui: ElementTable, key: string, f: Finding) {
  return (
    <ui.Text key={key} size="footnote" color={BEIGE}>
      <ui.Text color={LEVEL_COLOR[f.level]}>{'● '}</ui.Text>
      {f.text}
    </ui.Text>
  )
}

/** A summary row: the dimension and its label, both in the pixel font on a dark strip. */
function LabelRow(ui: ElementTable, key: string, head: string, label: string) {
  return (
    <ui.Box key={key} flexDirection="row" justifyContent="space-between" alignItems="center" gap="md" paddingX="sm" paddingY="xs" backgroundColor={INK}>
      {Word(ui, 'head', head, DIM)}
      {Word(ui, 'label', label.toUpperCase(), LABEL_COLOR[label] ?? BEIGE)}
    </ui.Box>
  )
}

/** A summary row whose value is plain text, so a long path wraps: FILE. */
function LabelText(ui: ElementTable, key: string, head: string, value: string) {
  return (
    <ui.Box key={key} flexDirection="row" justifyContent="space-between" alignItems="center" gap="md" paddingX="sm" paddingY="xs" backgroundColor={INK}>
      <ui.Box key="head" flexShrink={0}>
        {Word(ui, 'head', head, DIM)}
      </ui.Box>
      <ui.Box key="value" flexShrink={1}>
        {Line(ui, 'value', value, BEIGE)}
      </ui.Box>
    </ui.Box>
  )
}

/** The findings under one dimension's name. */
function Findings(ui: ElementTable, key: string, name: string, r: Rating<string>) {
  return (
    <ui.Box key={key} flexDirection="column" gap="xs">
      {Line(ui, 'name', `${name}: ${r.label}`, LABEL_COLOR[r.label] ?? DIM)}
      {r.findings.map((f, i) => FindingLine(ui, `f${i}`, f))}
    </ui.Box>
  )
}

/** Tip tags: a verified issue, a recommendation from the local check, one from the AI. */
const TIP_TAG = { issue: ['ISSUE', AMBER], recommendation: ['TRY', '#8ab4f8'], ai: ['TRY', AI_VIOLET] } as const
/** The tags' column, in cells: as wide as the widest tag (ISSUE), so every tip's text starts at one edge. */
const TAG_CELLS = Math.ceil(pixelText('ISSUE', AMBER, NAME_DOT).w / 8)

/**
 * One tip (variant D, 2026-12-08): its pixel tag in a fixed column, the
 * sentence alone in a dark block, and Copy, which copies that sentence only.
 */
function TipRow(ui: ElementTable, key: string, tag: keyof typeof TIP_TAG, text: string, copy: (text: string) => void) {
  const [word, color] = TIP_TAG[tag]
  return (
    <ui.Box key={key} flexDirection="row" gap="sm" alignItems="center">
      <ui.Box key="tag" width={TAG_CELLS} flexShrink={0}>
        {Word(ui, 'tag', word, color)}
      </ui.Box>
      <ui.Box key="block" backgroundColor={INK} padding="md" flexGrow={1} flexShrink={1}>
        {Line(ui, 'text', text, BEIGE, 'body')}
      </ui.Box>
      {PixelButton(ui, `${key}-copy`, 'Copy', NORMAL, false, () => copy(text))}
    </ui.Box>
  )
}

/**
 * The drawer's TIPS card (variant C, roomy, approved): the local tips with
 * ISSUE / TRY tags, each copyable, then "More tips with Haiku", its cost on the button: one
 * press runs it. The AI's tips join the card with a violet TRY tag:
 * recommendations, never checked.
 */
function TipsCard(ui: ElementTable, tips: readonly Tip[], ai: SkillAi | null, estimate: number | null, act: InventoryActions) {
  const { Box } = ui
  const local = tips.length
    ? tips.map((t, i) => TipRow(ui, `tip${i}`, t.kind, t.text, act.copy))
    : [Line(ui, 'none', 'The local check has nothing to suggest for this skill.', MUTED)]
  let aiPart
  if (ai === null || ai.state === 'failed') {
    aiPart = (
      <Box key="ai" flexDirection="row" flexWrap="wrap" gap="md" alignItems="center">
        {PixelButton(ui, 'ai-run', `More tips with ${AI_NAME}${estimate === null ? '' : ` (~${fmtTok(estimate)} tokens)`}`, NORMAL, false, act.runAi)}
        {ai?.state === 'failed' && Line(ui, 'ai-note', ai.why, RED)}
      </Box>
    )
  } else if (ai.state === 'running') aiPart = Line(ui, 'ai', `Asking ${AI_NAME}…`, AI_VIOLET)
  else
    aiPart = (
      <Box key="ai" flexDirection="column" gap="md">
        {Line(ui, 'ai-used', `${AI_NAME} · ${ai.used.toLocaleString('en-US')} tokens used · recommendations, not checked`, AI_VIOLET)}
        {ai.tips.map((t, i) => TipRow(ui, `ai${i}`, 'ai', t, act.copy))}
      </Box>
    )
  return Frame(
    ui,
    'tips',
    <Box key="inner" flexDirection="column" gap="md">
      {Word(ui, 't-head', 'TIPS', DIM)}
      {local}
      {Rule(ui)}
      {aiPart}
    </Box>,
  )
}

/**
 * The skill drawer (layout C, approved): the whole pane while open. Its name
 * as an orange pixel title with CLOSE, the label rows (HEALTH, SCOPE and the
 * file's facts: FILE, LOADED, LISTING), the health findings, the tips. Under the title, the skill's description only: the whole SKILL.md
 * is too long to be worth it here. Only Health lists its findings.
 */
function SkillDrawer(ui: ElementTable, item: InventoryItem, c: SkillCheck, ai: SkillAi | null, aiEstimate: number | null, act: InventoryActions) {
  const close = act.close
  const { Box } = ui
  const title = hasSvg(ui) ? (
    <Box key="title" flexDirection="column" gap="xs" flexShrink={1}>
      {titleLines(item.name).map((l, i) => Word(ui, `t${i}`, l, ORANGE, DRAWER_DOT, TITLE_SHADOW))}
    </Box>
  ) : (
    <ui.Text key="title" bold size="title" color={ORANGE}>
      {item.name}
    </ui.Text>
  )
  const inner = (
    <Box key="drawer" flexDirection="column" gap="lg">
      <Box key="head" flexDirection="row" justifyContent="space-between" alignItems="flex-start" gap="md">
        {title}
        {PixelButton(ui, 'close-skill', 'Close', NORMAL, false, close)}
      </Box>
      {Line(
        ui,
        'description',
        c.description ?? (c.health.label === 'Unknown' ? 'The file could not be read.' : 'No description in its frontmatter.'),
        c.description ? BEIGE : MUTED,
        'body',
      )}
      <Box key="labels" flexDirection="column" gap="xs">
        {LabelRow(ui, 'health', 'HEALTH', c.health.label)}
        {LabelRow(ui, 'scope', 'SCOPE', c.scope.label)}
        {c.file && LabelText(ui, 'file', 'FILE', c.file.path)}
        {c.file && LabelRow(ui, 'loaded', 'LOADED', `${c.file.loadedTokens.toLocaleString('en-US')} tokens`)}
        {c.file?.listingTokens && LabelRow(ui, 'listing', 'LISTING', `${c.file.listingTokens.toLocaleString('en-US')} tokens`)}
      </Box>
      {Rule(ui)}
      <Box key="assessment" flexDirection="column" gap="md">
        {Word(ui, 'a-head', 'ASSESSMENT', DIM)}
        {Findings(ui, 'health-f', 'Health', c.health)}
      </Box>
      {TipsCard(ui, c.tips, ai, aiEstimate, act)}
    </Box>
  )
  return Frame(ui, 'skill-drawer', inner)
}

/** What the Inventory's buttons do, and the drawer's skill when one is open. */
export type InventoryActions = {
  open: (item: InventoryItem) => void
  close: () => void
  /** aiEstimate: about how many tokens "More tips with Haiku" uses, for its button; null when unknown. */
  opened: { item: InventoryItem; check: SkillCheck; ai: SkillAi | null; aiEstimate: number | null } | null
  /** "More tips with Haiku" for the open skill: one press runs it. */
  runAi: () => void
  /** Copy a tip's text, as it is. */
  copy: (text: string) => void
}

/** A section's head: gem, label and count in the pixel font, then a rule. */
function SectionHead(ui: ElementTable, source: InventorySource, count: number) {
  const s = SECTION[source]
  if (!hasSvg(ui))
    return (
      <ui.Text key="head" bold color={s.color}>
        {`${s.label} · ${count}`}
      </ui.Text>
    )
  const gem = s.gem.flatMap((row, y) => [...row].map((b, x) => (b === '1' ? `M${x * 2} ${y * 2}h2v2h-2z` : ''))).join('')
  const gemSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10" shape-rendering="crispEdges"><path fill="${s.color}" d="${gem}"/></svg>`
  return (
    <ui.Box key="head" flexDirection="column" gap="sm">
      <ui.Box key="words" flexDirection="row" alignItems="center" gap="sm">
        <ui.Svg key="gem" source={gemSvg} alt={`${s.label} gem`} width={10} height={10} />
        {Word(ui, 'label', `${s.label} ${count}`, s.color)}
      </ui.Box>
      {/* Alone in its row, as the Tower card's Rule: a height-only Svg in a row did not draw. */}
      <ui.Svg key="rule" source={band([TITLE_SHADOW])} alt="Divider" height={RULE_PX} />
    </ui.Box>
  )
}

/**
 * The Inventory pane: the skills this project can load, the user's own,
 * the project's and Token Siege's (PLUGIN), each a Tower card with its item; pressing one opens its
 * drawer, which takes the whole pane until CLOSE. `inv` null: the breakdown
 * couldn't be had.
 */
export function inventoryPane(table: ElementTable, inv: Inventory | null, hasPictures: boolean, act: InventoryActions) {
  const ui = hasPictures ? table : (withoutSvg(table) as ElementTable)
  const { Box, Text } = ui
  if (act.opened)
    return (
      <Box flexDirection="column" padding="xl" gap="xl" backgroundColor={PANE_BG} minHeight="100%">
        {SkillDrawer(ui, act.opened.item, act.opened.check, act.opened.ai, act.opened.aiEstimate, act)}
      </Box>
    )
  const total = inv === null ? 0 : inv.mine.length + inv.project.length + inv.plugin.length
  const sections = (['mine', 'project', 'plugin'] as const).filter(k => inv !== null && inv[k].length > 0)
  return (
    <Box flexDirection="column" padding="xl" gap="xl" backgroundColor={PANE_BG} minHeight="100%">
      <Box key="pane-title" flexDirection="column" gap="sm">
        {hasSvg(ui) ? (
          Word(ui, 'title', 'INVENTORY', GOLD, TITLE_DOT, TITLE_SHADOW)
        ) : (
          <Text bold size="title" color={GOLD}>
            INVENTORY
          </Text>
        )}
        {Line(
          ui,
          'sub',
          inv === null ? 'The skill list could not be read.' : total === 0 ? 'No skills of your own or of this project yet.' : `${total} skill${total === 1 ? '' : 's'} this project can load`,
          MUTED,
        )}
      </Box>
      {sections.map(k => (
        <Box key={k} flexDirection="column" gap="md">
          {SectionHead(ui, k, inv![k].length)}
          <Box key="slots" flexDirection="row" flexWrap="wrap" gap="md">
            {inv![k].map(item => Slot(ui, item, () => act.open(item)))}
          </Box>
        </Box>
      ))}
    </Box>
  )
}

export function koPane(ui: ElementTable, life: Life, resetsAt: string | undefined, act: { rest: () => void }) {
  const { Box, Button, Text } = ui
  return (
    <Box flexDirection="column" padding={2} gap={1} backgroundColor={PANE_BG} minHeight="100%">
      <Box key="pane-title" marginBottom={2}>
        <Text bold size="title" color={RED}>
          💥 KNOCKED OUT
        </Text>
      </Box>
      <Text color={BEIGE}>Your 5-hour window is spent{resetsAt ? `; it resets at ${fmtClock(resetsAt)}` : ''}.</Text>
      <Text color={BEIGE}>
        {life.mode === 'resting'
          ? 'Your tower rests until the reset.'
          : 'You can keep prompting while knocked out, or rest until the reset.'}
      </Text>
      {life.mode === 'resting' ? null : (
        <Box flexDirection="row" gap={2} alignItems="center" marginTop={1}>
          <Button key="rest" variant="primary" autoFocus label="🪦 Rest" onPress={act.rest} />
        </Box>
      )}
      <Text color={DIM}>Resting holds every prompt you type until the reset. Slash commands still run.</Text>
    </Box>
  )
}
