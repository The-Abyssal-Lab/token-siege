// The panes' trees: Tower, Battle log, Bestiary and the knocked-out choice.
// Night-blue background (set when the pane opens), muted beige text.

import type { ElementTable, RenderSurface } from 'claude-code'

import type { Armed, Blow, Ctx, Diagnosis, Explain, Learn, Life, Rate, Shield, Totals } from '../types'

import { clip, fmtClock, fmtTok } from './format'
import { MONSTERS, monsterById, tokenRange } from './monsters'
import { monsterIcon } from './pixels'
import { healthText, hpOf, resetText, tokensPerPercent } from './rate'
import { situationThought } from './situation'
import { rotAdvice, rotStage } from './rot'
import { bustAt, isHolding, warmAdvice, warmCost } from './shield'
import { skillsLine, trailLine } from './trail'

export const BEIGE = '#e8dcc0'
export const GOLD = '#f5c76b'
const RED = '#ff6b6b'
const BLUE = '#7fc8ff'
const DIM = '#b8ae98'

type Ui = ElementTable

function hasSvg(ui: Ui): ui is ElementTable<'desktop'> | ElementTable<'mobile'> | ElementTable<'vscode'> {
  return 'Svg' in ui
}

function Card(ui: Ui, key: string, border: string, children: JSX.Children) {
  const { Box } = ui
  return (
    <Box key={key} flexDirection="column" borderStyle="round" borderColor={border} paddingX={2} paddingY={1} gap={1} marginBottom={1}>
      {children}
    </Box>
  )
}

function Title(ui: Ui, text: string, color = GOLD) {
  const { Text } = ui
  return (
    <Text bold color={color}>
      {text}
    </Text>
  )
}

/** A pane's own heading: the largest text step, with room under it. */
function PaneTitle(ui: Ui, text: string, marginBottom = 2) {
  const { Box, Text } = ui
  return (
    <Box key="pane-title" marginBottom={marginBottom}>
      <Text bold size="title" color={GOLD}>
        {text}
      </Text>
    </Box>
  )
}

function Line(ui: Ui, text: string, color = BEIGE, isBold = false) {
  const { Text } = ui
  return (
    <Text color={color} bold={isBold}>
      {text}
    </Text>
  )
}

function Sprite(ui: Ui, id: Blow['monster'], isArmored: boolean, px = 3) {
  if (!hasSvg(ui)) {
    const { Text } = ui
    return <Text>{monsterById(id).emoji}</Text>
  }
  const { Svg } = ui
  return <Svg source={monsterIcon(id, isArmored, px)} alt={monsterById(id).name} />
}

export type TowerData = {
  sessionId: string
  totals: Totals
  rate: Rate | null
  learn: Learn
  context: Ctx
  shield: Shield | null
  blows: readonly Blow[]
  armed: Armed
  now: number
  isBusy: boolean
  life: Life
}

export type TowerActions = {
  clear: () => void
  compact: (isChoice?: boolean) => void
  cancelRot: () => void
  warm: (isConfirmed: boolean) => void
  cancelWarm: () => void
}

export function towerPane(ui: Ui, d: TowerData, act: TowerActions) {
  const { Box, Button, Text } = ui
  const hp = hpOf(d.rate)
  const windowShare =
    d.rate && d.totals.percentAtStart !== undefined ? Math.max(0, d.rate.percent - d.totals.percentAtStart) : undefined
  const stage = rotStage(d.context.percent, d.context.compactions)
  const holding = isHolding(d.shield, d.now)
  const advice = warmAdvice(d.shield, d.now)
  const recent = d.blows.slice(0, 10)
  const recentReal = recent.reduce((s, b) => s + b.real, 0)
  const recentBlocked = recent.reduce((s, b) => s + b.blocked, 0)
  const blockedShare = recentReal + recentBlocked > 0 ? Math.round((100 * recentBlocked) / (recentReal + recentBlocked)) : 0
  const isClearArmed = d.armed.clearUntil > d.now
  const cost = warmCost(d.context.tokens)
  const reset = resetText(d.rate)
  const per = tokensPerPercent(d.learn)

  return (
    <Box flexDirection="column" padding={2} gap={1}>
      {PaneTitle(ui, '🏰 TOWER')}
      <Box key="take" flexDirection="column" gap={1} marginBottom={2}>
        {Title(ui, '💭 MY TAKE')}
        <Text color={BEIGE}>{situationThought(d)}</Text>
      </Box>
      {Card(ui, 'session', GOLD, [
        Title(ui, `📊 SESSION · ${d.totals.prompts} prompt${d.totals.prompts === 1 ? '' : 's'}`),
        Line(
          ui,
          `${fmtTok(d.totals.real)} real tokens · 🛡 ${fmtTok(d.totals.blocked)} blocked by the cache` +
            (windowShare !== undefined ? ` · ${Math.round(windowShare)}% of the 5-hour window` : ''),
          BEIGE,
          true,
        ),
        Line(ui, `Session ${d.sessionId.slice(0, 8)}, counted from its start. Clearing starts a new session and the count over.`, DIM),
        <Box key="clear-row" flexDirection="row" gap={2} alignItems="center">
          <Button key="clear" label={isClearArmed ? '🧹 Sure? Press again' : '🧹 Clear session'} onPress={act.clear} />
          <Text color={DIM}>Same as /clear. Press twice: it can't be undone.</Text>
        </Box>,
      ])}
      {Card(ui, 'health', '#f39c12', [
        Title(ui, `❤️ HEALTH · ${hp === null ? '—' : `${Math.round(hp)} HP`}`, '#f39c12'),
        Line(ui, [healthText(d.rate, d.learn), reset].filter(Boolean).join(' · '), BEIGE, true),
        Line(
          ui,
          per === null
            ? `What's left of your 5-hour usage window. Learning how many tokens 1% holds: ${d.learn.percent.toFixed(1)}% of 2% seen.`
            : `What's left of your 5-hour usage window, at ~${fmtTok(per)} tokens per 1%. Each prompt's real tokens take it down; it fills again at the reset.`,
          DIM,
        ),
      ])}
      {Card(ui, 'context', '#ffffff', [
        Title(ui, `⬜ CONTEXT · ${stage}`, '#ffffff'),
        Line(
          ui,
          `${d.context.percent ?? 0}% of the context · ${
            d.context.compactions === 0 ? 'no compactions' : `${d.context.compactions} compaction${d.context.compactions === 1 ? '' : 's'}`
          } this session`,
          BEIGE,
          true,
        ),
        Line(ui, rotAdvice(stage, d.context.compactions), DIM),
        d.armed.rotChoice ? (
          <Box key="rot-choice" flexDirection="row" gap={2} alignItems="center">
            <Text color={RED}>Rotten context. Which?</Text>
            <Button key="rot-compact" label="🗜️ Compact" onPress={() => act.compact(true)} />
            <Button key="rot-clear" label="🧹 Clear" onPress={act.clear} />
            <Button key="rot-cancel" label="Cancel" onPress={act.cancelRot} />
          </Box>
        ) : (
          <Box key="compact-row" flexDirection="row" gap={2} alignItems="center">
            <Button key="compact" label="🗜️ Compact" dimColor={d.isBusy} onPress={() => act.compact(false)} />
            <Text color={DIM}>Sums up the conversation so it takes less room. Not while Claude works.</Text>
          </Box>
        ),
      ])}
      {Card(ui, 'cache', '#5dade2', [
        Title(ui, `🛡️ CACHE · ${holding ? 'holding' : 'down'}${d.shield ? ` · ${d.shield.ttl}` : ''}`, '#5dade2'),
        Line(
          ui,
          (holding && d.shield ? `Busts at ${fmtClock(bustAt(d.shield))} · ` : d.shield ? `Busted at ${fmtClock(bustAt(d.shield))} · ` : '') +
            `🛡 ${fmtTok(recentBlocked)} blocked over the last ${recent.length} blow${recent.length === 1 ? '' : 's'} (${blockedShare}% of their tokens)`,
          BEIGE,
          true,
        ),
        Line(ui, `🔥 ${advice.text}`, GOLD),
        d.armed.warmConfirm ? (
          <Box key="warm-confirm" flexDirection="column" gap={1}>
            <Text color={BEIGE}>
              Costs ~{fmtTok(cost.cost)} real tokens now; saves rewriting ~{fmtTok(cost.saves)} into the cache if it would bust.
            </Text>
            <Box flexDirection="row" gap={2} alignItems="center">
              <Button key="warm-yes" variant="primary" label="🔥 Warm up now" onPress={() => act.warm(true)} />
              <Button key="warm-no" label="Cancel" onPress={act.cancelWarm} />
            </Box>
          </Box>
        ) : (
          <Box key="warm-row" flexDirection="row" gap={2} alignItems="center">
            <Button key="warm" label="🔥 Warm up" dimColor={!holding || d.isBusy} onPress={() => act.warm(false)} />
            <Text color={DIM}>{holding ? 'Renews the cache with a tiny prompt before it busts.' : 'The cache is down: nothing to warm.'}</Text>
          </Box>
        ),
      ])}
    </Box>
  )
}

export type LogData = {
  blows: readonly Blow[]
  totals: Totals
  explain: Readonly<Record<string, Explain>>
  diagnosis: Diagnosis | null
}

export type LogActions = {
  ask: (blow: Blow) => void
  diagnose: () => void
  copy: (text: string) => void
}

function blowRow(ui: Ui, blow: Blow, isNewest: boolean, ex: Explain | undefined, act: LogActions) {
  const { Box, Button, Text } = ui
  const m = monsterById(blow.monster)
  const skills = skillsLine(blow.trail)
  return (
    <Box key={`row-${blow.id}`} flexDirection="column" borderStyle="round" borderColor={isNewest ? GOLD : '#3d6fd1'} paddingX={2} paddingY={1} gap={1}>
      <Box flexDirection="row" gap={3} alignItems="center">
        {Sprite(ui, blow.monster, blow.isArmored, 3)}
        <Box flexDirection="column" flexGrow={1} gap={1}>
          <Text color={GOLD} bold>
            {m.name}
            {blow.isArmored ? ' 🛡' : ''} <Text color={DIM}>· {fmtClock(blow.at)}</Text>
          </Text>
          <Text color={BEIGE}>“{clip(blow.text || '(no text)', 60)}”</Text>
        </Box>
        <Text color={RED} bold>
          -{fmtTok(blow.real)} tok
        </Text>
        <Text color={BLUE} bold>
          🛡 {fmtTok(blow.blocked)}
        </Text>
        <Button key={`ask-${blow.id}`} label="?" onPress={() => act.ask(blow)} />
      </Box>
      {ex?.isPending ? <Text color={DIM}>Asking Haiku…</Text> : null}
      {ex?.error ? <Text color={RED}>{ex.error}</Text> : null}
      {ex?.why ? (
        <Box key={`why-${blow.id}`} flexDirection="row" gap={2} alignItems="center">
          <Text color={BEIGE}>
            <Text bold color={GOLD}>
              Why:
            </Text>{' '}
            {ex.why}
          </Text>
          <Button key={`copy-why-${blow.id}`} label="Copy" dimColor onPress={() => act.copy(`Why: ${ex.why}`)} />
        </Box>
      ) : null}
      {ex?.tip ? (
        <Box key={`tip-${blow.id}`} flexDirection="row" gap={2} alignItems="center">
          <Text color={BEIGE}>
            <Text bold color={GOLD}>
              Tip:
            </Text>{' '}
            {ex.tip}
          </Text>
          <Button key={`copy-tip-${blow.id}`} label="Copy" dimColor onPress={() => act.copy(`Tip: ${ex.tip}`)} />
        </Box>
      ) : null}
      {ex ? <Text color={DIM}>{trailLine(blow.trail)}</Text> : null}
      {ex ? (
        <Text color={skills ? BEIGE : DIM}>
          <Text bold color={GOLD}>
            🧩 Skills:
          </Text>{' '}
          {skills ? `${blow.trail.skills.length} used · ${skills}` : 'none used'}
        </Text>
      ) : null}
    </Box>
  )
}

export function battleLogPane(ui: Ui, d: LogData, act: LogActions) {
  const { Box, Button, Text } = ui
  const last = d.blows.slice(0, 10)
  const diag = d.diagnosis
  const findingsText = diag?.findings.map(f => `⚠ ${f.problem} → ${f.fix}`).join('\n') ?? ''
  return (
    <Box flexDirection="column" padding={2} gap={1}>
      {PaneTitle(ui, '📜 BATTLE LOG')}
      <Box key="intro" marginBottom={2}>
        <Text color={BEIGE}>
          The last {last.length} blow{last.length === 1 ? '' : 's'} on your tower, newest on top.
        </Text>
      </Box>
      <Box key="diag" flexDirection="column" gap={1} marginBottom={2}>
        {diag === null ? (
          <Button key="diagnose" label="🩺 Find what's costing me" onPress={act.diagnose} />
        ) : diag.isPending ? (
          <Text color={GOLD}>🩺 Haiku is reading your last {Math.min(10, d.blows.length)} prompts and the context…</Text>
        ) : (
          <Box flexDirection="column" gap={1}>
            <Text color={GOLD} bold>
              🩺 What's costing you
            </Text>
            {diag.error ? <Text color={RED}>{diag.error}</Text> : null}
            {diag.findings.length === 0 && !diag.error ? <Text color={BEIGE}>Nothing stands out. Keep going.</Text> : null}
            {diag.findings.map((f, i) => (
              <Text key={`f-${i}`} color={BEIGE}>
                ⚠ {f.problem} <Text color={GOLD}>→</Text> {f.fix}
              </Text>
            ))}
            <Box flexDirection="row" gap={2} alignItems="center">
              {diag.findings.length > 0 ? <Button key="copy-findings" label="Copy" onPress={() => act.copy(findingsText)} /> : null}
              <Button key="check-again" label="Check again" onPress={act.diagnose} />
            </Box>
          </Box>
        )}
      </Box>
      <Text color={BLUE}>
        {d.totals.prompts} prompt{d.totals.prompts === 1 ? '' : 's'} · {fmtTok(d.totals.real)} tokens · 🛡 {fmtTok(d.totals.blocked)} blocked
      </Text>
      {last.length === 0 ? <Text color={DIM}>No blows yet. Send a prompt and the first monster comes.</Text> : null}
      {last.map((b, i) => blowRow(ui, b, i === 0, d.explain[b.id], act))}
    </Box>
  )
}

export function bestiaryPane(ui: Ui, isArmored: boolean, setArmored: (v: boolean) => void) {
  const { Box, Button, Text } = ui
  return (
    <Box flexDirection="column" padding={2} gap={1}>
      {PaneTitle(ui, '📖 BESTIARY')}
      <Box key="intro" marginBottom={2}>
        <Text color={BEIGE}>Every monster, weakest first. Each prompt sends one, picked by its real tokens.</Text>
      </Box>
      <Box flexDirection="row" gap={2} alignItems="center" marginBottom={1}>
        <Button key="normal" label="Normal" variant={isArmored ? 'secondary' : 'primary'} onPress={() => setArmored(false)} />
        <Button key="armored" label="🛡 Armored" variant={isArmored ? 'primary' : 'secondary'} onPress={() => setArmored(true)} />
      </Box>
      {isArmored ? (
        <Text color={DIM}>When the context is rotten every monster comes armored: steel helmet and band, same damage.</Text>
      ) : null}
      {MONSTERS.map(m => (
        <Box key={`b-${m.id}`} flexDirection="row" gap={3} alignItems="center" borderStyle="round" borderColor="#3d6fd1" paddingX={2} paddingY={1}>
          {Sprite(ui, m.id, isArmored, 3)}
          <Box flexDirection="column" flexGrow={1} gap={1}>
            <Text color={GOLD} bold>
              {m.name} <Text color={RED}>{tokenRange(m)}</Text>
            </Text>
            <Text color={BEIGE}>
              {m.attackName} · {m.isRanged ? 'ranged' : 'melee'}
            </Text>
            <Text color={DIM}>{m.typical}</Text>
          </Box>
        </Box>
      ))}
    </Box>
  )
}

export function koPane(ui: Ui, life: Life, resetsAt: string | undefined, act: { potion: () => void; rest: () => void }) {
  const { Box, Button, Text } = ui
  return (
    <Box flexDirection="column" padding={2} gap={1}>
      <Box key="pane-title" marginBottom={2}>
        <Text bold size="title" color={RED}>
          💥 KNOCKED OUT
        </Text>
      </Box>
      <Text color={BEIGE}>Your 5-hour window is spent{resetsAt ? `; it resets at ${fmtClock(resetsAt)}` : ''}.</Text>
      <Text color={BEIGE}>
        {life.mode === 'resting' ? 'Your tower rests.' : 'Drink a potion and keep prompting, or rest until the reset?'}
      </Text>
      <Box flexDirection="row" gap={2} alignItems="center" marginTop={1}>
        <Button key="potion" variant="primary" autoFocus label="🧪 Drink a potion" onPress={act.potion} />
        <Button key="rest" label="🪦 Rest" onPress={act.rest} />
      </Box>
      <Text color={DIM}>Resting holds every prompt until the reset. Slash commands still run. /potion changes your mind.</Text>
    </Box>
  )
}

export function isGraphic(surface: RenderSurface): boolean {
  return surface !== 'terminal'
}
