// The Battle log pane: the last blows on the tower, newest first, each a card
// (variant A, battle cards, 2026-12-03) in the Tower sheet's style, drawn with
// its helpers (views.tsx). WHY? opens what that prompt did, inside its card,
// and asks the AI why it cost that; "Re-prompt it" asks it for a better prompt.
// Both ask at the first press, so both buttons say about how much it takes.
// "Find my patterns" (variant B, 2026-12-11), on top, asks about the habits
// that repeat in the blows listed (log-patterns.ts).
// It follows the v1 log, kept in reference/v1/hooks/views.tsx.

import type { ElementTable } from 'claude-code'

import type { BackgroundTask, Blow, LogAttack, PatternsAi, RepromptAi, Totals, Trail, WhyAi } from '../types'

import { clip, fmtClock, fmtDuration, fmtTok } from './format'
import { GhostCard } from './ghost-card'
import type { InventoryItem, UsedSkill } from './inventory'
import { whyEstimate } from './log-ai'
import { PATTERNS_MIN_BLOWS, patternsEstimate } from './log-patterns'
import { monsterFor } from './monsters'
import { hourglass } from './pixel-ui'
import { portrait } from './portrait'
import { draftOf, isFollowUp, repromptEstimate } from './reprompt'
import { deeds } from './trail'
import { type Wave, wavesOf } from './waves'
import {
  AI_NAME,
  AI_VIOLET,
  BEIGE,
  CYAN,
  DIM,
  Frame,
  GOLD,
  hasSvg,
  INK,
  Line,
  MUTED,
  NORMAL,
  PANE_BG,
  PINK,
  PixelButton,
  PRIMARY,
  RED,
  Rule,
  Slot,
  TITLE_DOT,
  TITLE_SHADOW,
  withoutSvg,
  Word,
} from './views'

/** How many blows the log shows (the session keeps more). */
export const LOG_BLOWS = 10
/** A card's prompt, closed: about two lines of a narrow pane. Open, it shows all that was kept. */
const PROMPT_CHARS = 60

export type BattleLogData = {
  /** Newest first. */
  blows: readonly Blow[]
  totals: Totals
  /** What runs in the background now: the ghost's card, gone when none does. */
  background: readonly BackgroundTask[]
  /** The blow whose details are open, or null. */
  openId: string | null
  /** The skills the open blow used; empty when none is open. */
  skills: readonly UsedSkill[]
  /** Whose monster attacks, once; the others stand still. */
  attack: LogAttack
  /** WHY?'s answers, by blow id. */
  why: Readonly<Record<string, WhyAi>>
  /** "Re-prompt it"'s answers, by blow id. */
  reprompt: Readonly<Record<string, RepromptAi>>
  /** "Find my patterns"'s answer, or null before the first press. */
  patterns: PatternsAi | null
  /** See TowerLogData: false in the terminal, where the sheet is all text. */
  hasPictures: boolean
  act: {
    /** Opens the card, and asks the AI when it has not answered yet. */
    open: (blow: Blow) => void
    close: () => void
    /** Shows a skill's drawer in the Inventory. */
    inspect: (item: InventoryItem) => void
    askWhy: (blow: Blow) => void
    askReprompt: (blow: Blow) => void
    hideReprompt: (blow: Blow) => void
    /** Asks about the habits in the blows listed. */
    askPatterns: () => void
    copy: (text: string) => void
  }
}

/** The monster's name in capitals: a blow keeps its tokens, and they say which monster dealt it. */
export function monsterName(blow: Blow): string {
  return monsterFor(blow.real).id.replace(/-/g, ' ').toUpperCase()
}

/** A button's word with its cost, when a press asks the AI: "Try again (2k tokens)". */
const withCost = (word: string, tokens: number) => `${word} (${fmtTok(tokens)} tokens)`

/** A question that got no answer: why, and a button to ask again. */
function Failed(ui: ElementTable, key: string, why: string, tokens: number, again: () => void) {
  return (
    <ui.Box key={key} flexDirection="column" gap="sm" alignItems="flex-start">
      {Line(ui, 'note', why, RED)}
      {PixelButton(ui, `${key}-again`, withCost('Try again', tokens), NORMAL, false, again)}
    </ui.Box>
  )
}

/** Who answered, and the real tokens it took. */
const Used = (ui: ElementTable, used: number) => Line(ui, 'used', `${AI_NAME} · ${used.toLocaleString('en-US')} tokens used`, AI_VIOLET)

/** An opened blow's AI part (variant C, 2026-12-04): the analogy large, the exact why under it, then the tip. */
function WhyPart(ui: ElementTable, blow: Blow, ai: WhyAi | undefined, act: BattleLogData['act']) {
  const { Box, Text } = ui
  if (ai === undefined) return null
  if (ai.state === 'failed') return Failed(ui, 'why-ai', ai.why, whyEstimate(blow), () => act.askWhy(blow))
  if (ai.state === 'running') return Line(ui, 'why-ai', `Asking ${AI_NAME}…`, AI_VIOLET)
  const said = [ai.like && `Like: ${ai.like}`, ai.why && `Why: ${ai.why}`, ai.tip && `Tip: ${ai.tip}`].filter(Boolean).join('\n')
  return (
    <Box key="why-ai" flexDirection="column" gap="lg">
      {ai.like || ai.why ? (
        <Box key="why" flexDirection="column" gap="md">
          {Word(ui, 'head', 'WHY', GOLD)}
          {ai.like ? (
            <Box key="like" backgroundColor={INK} padding="lg">
              <Text key="text" size="heading" color={PINK}>
                {ai.like}
              </Text>
            </Box>
          ) : null}
          {ai.why ? Line(ui, 'text', ai.why, BEIGE, 'body') : null}
        </Box>
      ) : null}
      {ai.tip ? (
        <Box key="tip" flexDirection="column" gap="md">
          {Word(ui, 'head', 'TIP', GOLD)}
          {Line(ui, 'text', ai.tip, BEIGE, 'body')}
        </Box>
      ) : null}
      <Box key="end" flexDirection="column" gap="md" alignItems="flex-start">
        {Used(ui, ai.used)}
        {PixelButton(ui, 'why-ai-copy', 'Copy', NORMAL, false, () => act.copy(said))}
      </Box>
    </Box>
  )
}

/** Under the numbers (variant A, 2026-12-04): the better prompt in a dark box, one per unrelated task. */
function RepromptPart(ui: ElementTable, blow: Blow, ai: RepromptAi | undefined, act: BattleLogData['act']) {
  const { Box } = ui
  if (ai === undefined || (ai.state === 'answered' && ai.isHidden)) return null
  const key = `reprompt-${blow.id}`
  const isGood = ai.state === 'answered' && ai.prompts.length === 0
  return (
    <Box key={key} flexDirection="column" gap="md">
      {Rule(ui)}
      {ai.state === 'failed' ? (
        Failed(ui, key, ai.why, repromptEstimate(draftOf(blow) ?? '', blow), () => act.askReprompt(blow))
      ) : ai.state === 'running' ? (
        Line(ui, 'running', `Asking ${AI_NAME}…`, AI_VIOLET)
      ) : (
        <Box key="answer" flexDirection="column" gap="md">
          {Word(ui, 'head', isGood ? 'ALREADY GOOD' : ai.prompts.length === 1 ? 'BETTER PROMPT' : `BETTER: ${ai.prompts.length} PROMPTS`, GOLD)}
          {isGood ? Line(ui, 'good', 'Nothing worth changing: this prompt was fine as it was.', BEIGE, 'body') : null}
          {ai.prompts.map((prompt, i) => (
            <Box key={`prompt${i}`} flexDirection="column" gap="sm" alignItems="flex-start">
              <Box key="box" width="100%" backgroundColor={INK} padding="md">
                {Line(ui, 'text', prompt, BEIGE, 'body')}
              </Box>
              {PixelButton(ui, `${key}-copy${i}`, 'Copy', PRIMARY, false, () => act.copy(prompt))}
            </Box>
          ))}
          {ai.why ? Line(ui, 'why', ai.why, DIM) : null}
          {ai.used > 0 ? Used(ui, ai.used) : null}
          <Box key="buttons" flexDirection="row">
            {PixelButton(ui, `${key}-hide`, 'Hide', NORMAL, false, () => act.hideReprompt(blow))}
          </Box>
        </Box>
      )}
    </Box>
  )
}

/**
 * "Your habits" (variant B, 2026-12-11): what repeats in the blows listed, each
 * habit with its share of their real tokens, what the user does and what to try
 * instead. Shown from two blows on, since a habit needs two prompts.
 */
function PatternsCard(ui: ElementTable, listed: readonly Blow[], ai: PatternsAi | null, act: BattleLogData['act']) {
  const { Box } = ui
  if (listed.length < PATTERNS_MIN_BLOWS) return null
  const cost = patternsEstimate(listed)
  const answer = ai?.state === 'answered' ? ai : null
  // Newer blows than the answer looked at: it can be asked again.
  const isStale = answer !== null && answer.newestId !== listed[0]!.id
  const sub =
    answer === null
      ? 'What you do again and again in these prompts that costs tokens, and a cheaper way to ask.'
      : isStale
        ? `What repeated in the ${answer.count} prompts listed then: newer ones came in since.`
        : `What repeats in the ${answer.count} prompts below, the costliest first`
  return Frame(
    ui,
    'patterns',
    <Box key="inner" flexDirection="column" gap="lg">
      <Box key="head" flexDirection="column" gap="md">
        {Word(ui, 'title', 'YOUR HABITS', GOLD)}
        {Line(ui, 'sub', sub, BEIGE, 'body')}
      </Box>
      {ai === null ? (
        <Box key="ask" flexDirection="row">
          {PixelButton(ui, 'patterns-ask', withCost('Find my patterns', cost), PRIMARY, false, act.askPatterns)}
        </Box>
      ) : ai.state === 'running' ? (
        Line(ui, 'running', `Asking ${AI_NAME}…`, AI_VIOLET)
      ) : ai.state === 'failed' ? (
        Failed(ui, 'patterns', ai.why, cost, act.askPatterns)
      ) : null}
      {answer !== null && answer.patterns.length === 0 && answer.none ? Line(ui, 'none', answer.none, BEIGE, 'body') : null}
      {answer?.patterns.map((p, i) => (
        <Box key={`p${i}`} flexDirection="column" gap="md">
          {Rule(ui)}
          <Box key="head" flexDirection="row" gap="md" alignItems="center">
            {Word(ui, 'share', `${p.share}%`, PINK, 4)}
            <Box key="name" flexDirection="column" gap="xs" flexShrink={1}>
              {Word(ui, 'name', p.name, GOLD)}
              {Line(ui, 'count', `${p.count} prompts · ${p.example}`, DIM)}
            </Box>
          </Box>
          {Line(ui, 'did', p.did, BEIGE, 'body')}
          <Box key="try" backgroundColor={INK} padding="md" flexDirection="column" gap="sm">
            {Word(ui, 'head', 'TRY', CYAN)}
            {Line(ui, 'text', p.instead, BEIGE, 'body')}
          </Box>
        </Box>
      ))}
      {answer !== null ? (
        <Box key="end" flexDirection="column" gap="md" alignItems="flex-start">
          {Rule(ui)}
          {answer.start ? Word(ui, 'start', 'START WITH THIS', GOLD) : null}
          {answer.start ? Line(ui, 'start-text', answer.start, PINK, 'body') : null}
          {Used(ui, answer.used)}
          {isStale ? PixelButton(ui, 'patterns-again', withCost('Check again', cost), NORMAL, false, act.askPatterns) : null}
        </Box>
      ) : null}
    </Box>,
    'lg',
  )
}

/** A deed's tile, in cells: its widest word (FILE READS, 76 px) and its padding. */
const DEED_CELLS = 12
const DEED_DOT = 4

/** What the prompt did, as number tiles (variant B, 2026-12-04). */
function WhatItDid(ui: ElementTable, trail: Trail) {
  const { Box } = ui
  const all = deeds(trail)
  return (
    <Box key="did" flexDirection="column" gap="md">
      {Word(ui, 'head', 'WHAT IT DID', GOLD)}
      <Box key="tiles" flexDirection="row" flexWrap="wrap" gap="sm">
        {all.map(({ count, word }) =>
          hasSvg(ui) ? (
            <Box key={word} width={DEED_CELLS} flexShrink={0} flexDirection="column" alignItems="center" gap="xs" paddingY="sm" backgroundColor={INK}>
              {Word(ui, 'count', String(count), PINK, DEED_DOT)}
              {Word(ui, 'word', word, BEIGE)}
            </Box>
          ) : (
            Word(ui, word, `${count} ${word}`, BEIGE)
          ),
        )}
      </Box>
    </Box>
  )
}

/** The skills the prompt used, as the Inventory's cards; INSPECT opens one there. */
function Skills(ui: ElementTable, skills: readonly UsedSkill[], inspect: (item: InventoryItem) => void) {
  const { Box } = ui
  return (
    <Box key="skills" flexDirection="column" gap="md">
      {Word(ui, 'head', skills.length === 0 ? 'SKILLS' : `SKILLS ${skills.length}`, GOLD)}
      {skills.length === 0 ? (
        Line(ui, 'none', 'None used', MUTED, 'body')
      ) : (
        <Box key="slots" flexDirection="row" flexWrap="wrap" gap="md">
          {skills.map(({ name, item }) => (item === null ? Slot(ui, { name, source: 'other' }, null) : Slot(ui, item, () => inspect(item))))}
        </Box>
      )}
      {skills.some(s => s.item === null) ? Line(ui, 'other', 'Grey: built in or from another plugin, so not in your Inventory.', DIM) : null}
    </Box>
  )
}

/** What the prompt did, from what the game tracked (no AI, no tokens), then the AI's part. */
function Details(ui: ElementTable, blow: Blow, d: BattleLogData) {
  return (
    <ui.Box key="details" flexDirection="column" gap="lg">
      {Rule(ui)}
      {WhatItDid(ui, blow.trail)}
      {Skills(ui, d.skills, d.act.inspect)}
      {WhyPart(ui, blow, d.why[blow.id], d.act)}
    </ui.Box>
  )
}

/** How long the main turn took: an hourglass and the time; without pictures, the word TOOK says what it is. */
function Took(ui: ElementTable, ms: number) {
  if (!hasSvg(ui)) return Word(ui, 'took', `TOOK ${fmtDuration(ms)}`, PINK)
  const glass = hourglass(PINK)
  return (
    <ui.Box key="took" flexDirection="row" alignItems="center" gap="xs">
      <ui.Svg key="glass" source={glass.source} alt="Response time" width={glass.w} height={glass.h} />
      {Word(ui, 'time', fmtDuration(ms), PINK)}
    </ui.Box>
  )
}

function BlowCard(ui: ElementTable, blow: Blow, isNewest: boolean, d: BattleLogData) {
  const { Box } = ui
  const isOpen = d.openId === blow.id
  const name = monsterName(blow)
  // A press that asks the AI says so and what it takes; one that shows a kept answer is free.
  const why = d.why[blow.id]
  const whyWord = why === undefined || why.state === 'failed' ? withCost(`Why? Ask ${AI_NAME}`, whyEstimate(blow)) : 'Why?'
  const draft = draftOf(blow)
  const reprompt = d.reprompt[blow.id]
  // While its part shows, that part has the buttons.
  const canReprompt = draft !== null && (reprompt === undefined || (reprompt.state === 'answered' && reprompt.isHidden))
  const repromptWord = reprompt !== undefined || draft === null || isFollowUp(draft) ? 'Re-prompt it' : withCost('Re-prompt it', repromptEstimate(draft, blow))
  // The newest attacks as the log opens, another when its WHY? is pressed.
  const isAttacking = d.attack.id === null ? isNewest : d.attack.id === blow.id
  const face = hasSvg(ui) ? portrait(monsterFor(blow.real).id, isAttacking ? d.attack.play : null) : null
  const text = blow.text.trim() === '' ? '(no text)' : `“${isOpen ? clip(blow.text, blow.text.length) : clip(blow.text, PROMPT_CHARS)}”`
  return Frame(
    ui,
    `blow-${blow.id}`,
    <Box key="inner" flexDirection="column" gap="md">
      <Box key="top" flexDirection="row" gap="md" alignItems="flex-start">
        {face && hasSvg(ui) ? (
          <Box key="face" flexShrink={0}>
            <ui.Svg key="picture" source={face.source} alt={`${name} portrait`} width={face.w} height={face.h} />
          </Box>
        ) : null}
        <Box key="words" flexDirection="column" gap="sm" flexGrow={1} flexShrink={1}>
          <Box key="head" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" gap="sm">
            {Word(ui, 'name', name, GOLD)}
            {Word(ui, 'at', fmtClock(blow.at), isNewest ? BEIGE : MUTED)}
          </Box>
          {Line(ui, 'prompt', text, BEIGE, 'body')}
          {blow.durationMs === undefined ? null : Took(ui, blow.durationMs)}
        </Box>
      </Box>
      <Box key="foot" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" gap="md">
        <Box key="numbers" flexDirection="row" flexWrap="wrap" alignItems="center" gap="md">
          {Word(ui, 'real', `-${fmtTok(blow.real)} TOKENS`, RED)}
          {Word(ui, 'blocked', `${fmtTok(blow.blocked)} BLOCKED`, CYAN)}
        </Box>
        <Box key="buttons" flexDirection="row" flexWrap="wrap" alignItems="center" gap="sm">
          {canReprompt ? PixelButton(ui, `reprompt-${blow.id}-ask`, repromptWord, NORMAL, false, () => d.act.askReprompt(blow)) : null}
          {isOpen
            ? PixelButton(ui, `close-${blow.id}`, 'Close', NORMAL, false, d.act.close)
            : PixelButton(ui, `why-${blow.id}`, whyWord, PRIMARY, false, () => d.act.open(blow))}
        </Box>
      </Box>
      {RepromptPart(ui, blow, reprompt, d.act)}
      {isOpen ? Details(ui, blow, d) : null}
    </Box>,
    'md',
  )
}

/**
 * A wave's header (variant B): COMBO ×N in pink over the blows sent back to
 * back, with how long the wave lasted and what it cost in all.
 */
function ComboBar(ui: ElementTable, wave: Wave, w: number) {
  const min = Math.max(1, Math.round(wave.spanMs / 60000))
  return (
    <ui.Box key={`combo-${w}`} flexDirection="row" flexWrap="wrap" alignItems="center" gap="md" paddingX="md" paddingY="sm" backgroundColor={INK}>
      {Word(ui, 'combo', `COMBO X${wave.blows.length}`, PINK, 3)}
      {Line(ui, 'said', `back-to-back prompts, ${min} min · ${fmtTok(wave.real)} in all`, DIM)}
    </ui.Box>
  )
}

export function battleLogPane(table: ElementTable, d: BattleLogData) {
  // Without pictures, a table with no Svg: every helper then draws text.
  const ui = d.hasPictures ? table : (withoutSvg(table) as ElementTable)
  const { Box, Text } = ui
  const last = d.blows.slice(0, LOG_BLOWS)
  const { prompts, real, blocked } = d.totals
  return (
    <Box flexDirection="column" padding="xl" gap="xl" backgroundColor={PANE_BG} minHeight="100%">
      <Box key="pane-title" flexDirection="column" gap="sm">
        {hasSvg(ui) ? (
          Word(ui, 'title', 'BATTLE LOG', GOLD, TITLE_DOT, TITLE_SHADOW)
        ) : (
          <Text bold size="title" color={GOLD}>
            BATTLE LOG
          </Text>
        )}
        {Line(
          ui,
          'sub',
          last.length === 0
            ? 'No blows yet. Send a prompt and the first monster comes.'
            : last.length === 1
              ? 'The last blow on your tower'
              : `The last ${last.length} blows on your tower, newest first`,
          MUTED,
        )}
      </Box>
      {PatternsCard(ui, last, d.patterns, d.act)}
      {/* The whole session's totals, not only the blows listed. */}
      <Box key="totals" flexDirection="row" flexWrap="wrap" gap="md" alignItems="center" paddingX="sm" paddingY="sm" backgroundColor={INK}>
        {Word(ui, 'prompts', `${prompts} PROMPT${prompts === 1 ? '' : 'S'}`, BEIGE)}
        {Word(ui, 'real', `${real > 0 ? '-' : ''}${fmtTok(real)} TOKENS`, RED)}
        {Word(ui, 'blocked', `${fmtTok(blocked)} BLOCKED`, CYAN)}
      </Box>
      {GhostCard(ui, d.background)}
      {last.length === 0 ? null : (
        <Box key="blows" flexDirection="column" gap="lg">
          {wavesOf(last).flatMap((wave, w) => [
            ...(wave.blows.length > 1 ? [ComboBar(ui, wave, w)] : []),
            ...wave.blows.map(blow => BlowCard(ui, blow, blow === last[0], d)),
          ])}
        </Box>
      )}
    </Box>
  )
}
