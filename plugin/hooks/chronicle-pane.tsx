// The Chronicle pane (variant A, the ledger, 2026-12-15): this week's four
// figures as framed stat cards, the last 14 days as bars, where the tokens
// went by project and by model, and the habits the local check counts, this
// week against the one before. Drawn with the Tower sheet's helpers (views.tsx).

import type { ElementTable } from 'claude-code'

import { ACHIEVEMENTS, CLEAN_DAYS, shieldSvg } from './achievements'
import { type ChronicleView, dayKey, type Habit } from './chronicle'
import { fmtClock, fmtTok } from './format'
import { textCells, textPath } from './pixel-ui'
import { AI_VIOLET, Bar, BEIGE, CYAN, DIM, Frame, GOLD, hasSvg, Line, MUTED, PANE_BG, PINK, RED, TITLE_DOT, TITLE_SHADOW, withoutSvg, Word } from './views'

const GREEN = '#9ab84a'
const SPENT = '#44245f'
const LAST_WEEK = '#7544a8'
/** A stat card's narrowest, in cells, so four share a wide row and wrap on a narrow one. */
const STAT_CELLS = 20
/** A share card's narrowest, in cells. */
const SHARE_CELLS = 36

/** The 14 day bars as one picture: 30 px a day, the day's letter under each. */
const COL = 30
const CHART_H = 96
const LETTER_DOT = 2

export function chartSvg(bars: ChronicleView['bars']): string {
  const max = Math.max(1, ...bars.map(b => b.real))
  const plot = CHART_H - 5 * LETTER_DOT - 6
  const W = bars.length * COL
  let body = ''
  bars.forEach((b, i) => {
    const x = i * COL + 3
    const tall = b.real > 0 ? Math.max(2, Math.round((b.real / max) * plot)) : 2
    const fill = b.real === 0 ? SPENT : b.isToday ? GOLD : b.isThisWeek ? PINK : LAST_WEEK
    body += `<rect x="${x}" y="${plot - tall}" width="${COL - 6}" height="${tall}" fill="${fill}"/>`
    if (b.real > 0) body += `<rect x="${x}" y="${plot - 2}" width="${COL - 6}" height="2" fill="#000" opacity=".35"/>`
    const lx = i * COL + Math.round((COL - textCells(b.letter) * LETTER_DOT) / 2)
    body += textPath(b.letter, lx, plot + 6, LETTER_DOT, b.isThisWeek ? BEIGE : MUTED)
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${CHART_H}" viewBox="0 0 ${W} ${CHART_H}" shape-rendering="crispEdges">${body}</svg>`
}

function StatCard(ui: ElementTable, key: string, label: string, value: string, color: string, sub: string) {
  const { Box } = ui
  return (
    <Box key={key} flexDirection="column" flexGrow={1} flexShrink={1} width={STAT_CELLS} minWidth={STAT_CELLS}>
      {Frame(
        ui,
        `${key}-frame`,
        <Box key="inner" flexDirection="column" gap="sm">
          {Word(ui, 'label', label, MUTED)}
          {Word(ui, 'value', value, color, 3)}
          {Line(ui, 'sub', sub, DIM)}
        </Box>,
        'lg',
        true,
      )}
    </Box>
  )
}

function ShareCard(ui: ElementTable, key: string, title: string, rows: [string, number][], color: string) {
  const { Box } = ui
  const total = rows.reduce((t, [, n]) => t + n, 0)
  return (
    <Box key={key} flexDirection="column" flexGrow={1} flexShrink={1} width={SHARE_CELLS} minWidth={SHARE_CELLS}>
      {Frame(
        ui,
        `${key}-frame`,
        <Box key="inner" flexDirection="column" gap="md">
          {Word(ui, 'title', title, GOLD)}
          {rows.length === 0
            ? Line(ui, 'none', 'Nothing recorded this week yet.', MUTED)
            : rows.map(([name, n]) => {
                const pct = total > 0 ? Math.round((n / total) * 100) : 0
                return (
                  <Box key={`row-${name}`} flexDirection="column" gap="xs">
                    <Box key="head" flexDirection="row" justifyContent="space-between" gap="md">
                      {Word(ui, 'name', name.toUpperCase(), BEIGE)}
                      {Line(ui, 'amount', `${fmtTok(n)} · ${pct}%`, DIM)}
                    </Box>
                    {Bar(ui, 'bar', total > 0 ? n / total : 0, color, SPENT, `${name}: ${pct}% of this week's tokens`)}
                  </Box>
                )
              })}
        </Box>,
        'lg',
        true,
      )}
    </Box>
  )
}

function HabitRow(ui: ElementTable, habit: Habit) {
  const { Box } = ui
  const better = habit.after < habit.before
  const worse = habit.after > habit.before
  const color = better ? GREEN : worse ? RED : BEIGE
  const said = better ? '▼ fewer than the week before' : worse ? '▲ more than the week before' : 'the same as the week before'
  return (
    <Box key={`habit-${habit.name}`} flexDirection="row" flexWrap="wrap" alignItems="center" gap="md">
      <Box key="name" width={22}>
        {Word(ui, "name", habit.name, BEIGE)}
      </Box>
      {Word(ui, 'before', String(habit.before), MUTED, 3)}
      {Word(ui, 'arrow', 'TO', MUTED)}
      {Word(ui, 'after', String(habit.after), color, 3)}
      {Line(ui, 'said', said, color)}
    </Box>
  )
}

const dayName = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })
const dateName = (at: number) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** What the game layer adds to the pane: the achievements earned (id to when) and the no-horror streak. */
export type ChronicleGame = { earned: Record<string, number>; streak: number }

/** A badge: its heraldic shield (lit or grey), its name and how it is earned. 22 cells wide, the shield 65 px. */
const BADGE_CELLS = 22

function Achievements(ui: ElementTable, game: ChronicleGame) {
  const { Box } = ui
  const got = ACHIEVEMENTS.filter(a => game.earned[a.id] !== undefined).length
  return Frame(
    ui,
    'achievements',
    <Box key="inner" flexDirection="column" gap="md">
      {Word(ui, 'title', 'ACHIEVEMENTS', GOLD)}
      {Line(ui, 'sub', `${got} of ${ACHIEVEMENTS.length} earned · each one adds a piece to your tower on the strip`, MUTED)}
      <Box key="badges" flexDirection="row" flexWrap="wrap" gap="lg">
        {ACHIEVEMENTS.map(a => {
          const at = game.earned[a.id]
          const isEarned = at !== undefined
          const goal = a.id === 'clean' && !isEarned ? `${a.goal} Streak: ${Math.min(game.streak, CLEAN_DAYS)} of ${CLEAN_DAYS}.` : a.goal
          return (
            <Box key={`badge-${a.id}`} flexDirection="column" alignItems="center" gap="sm" width={BADGE_CELLS}>
              {hasSvg(ui) ? <ui.Svg key="shield" source={shieldSvg(a, isEarned)} alt={`${a.name} ${isEarned ? 'earned' : 'locked'}`} width={65} height={78} /> : null}
              {Word(ui, 'name', a.name, isEarned ? BEIGE : MUTED)}
              {Line(ui, 'goal', isEarned ? `Earned ${dateName(at)} · ${a.upgrade}` : goal, isEarned ? DIM : MUTED)}
            </Box>
          )
        })}
      </Box>
    </Box>,
  )
}

export function chroniclePane(table: ElementTable, v: ChronicleView, hasPictures: boolean, game: ChronicleGame = { earned: {}, streak: 0 }) {
  const ui = hasPictures ? table : (withoutSvg(table) as ElementTable)
  const { Box, Text } = ui
  const title = hasSvg(ui) ? (
    Word(ui, 'title', 'CHRONICLE', GOLD, TITLE_DOT, TITLE_SHADOW)
  ) : (
    <Text bold size="title" color={GOLD}>
      CHRONICLE
    </Text>
  )
  if (!v.hasData)
    return (
      <Box flexDirection="column" padding="xl" gap="xl" backgroundColor={PANE_BG} minHeight="100%">
        {title}
        {Line(ui, 'empty', 'No prompts recorded yet. Each prompt from now on adds its numbers here (never its text), kept for 8 weeks on your computer.', DIM, 'body')}
      </Box>
    )
  const w = v.week
  const change = v.change === undefined ? 'no week before to compare' : `${v.change <= 0 ? '▼' : '▲'} ${Math.abs(v.change)}% vs last week`
  const ko = v.lastKnockoutAt
  return (
    <Box flexDirection="column" padding="xl" gap="xl" backgroundColor={PANE_BG} minHeight="100%">
      <Box key="pane-title" flexDirection="column" gap="sm">
        {title}
        {Line(ui, 'sub', 'Your last 8 weeks, as numbers only, kept on your computer. This week is today and the 6 days before.', MUTED)}
      </Box>
      <Box key="stats" flexDirection="row" flexWrap="wrap" gap="md">
        {StatCard(ui, 'week', 'THIS WEEK', fmtTok(w.real), PINK, `${w.prompts} prompt${w.prompts === 1 ? '' : 's'} · ${change}`)}
        {StatCard(ui, 'shield', 'SHIELD SAVED', fmtTok(w.blocked), CYAN, v.shieldShare === undefined ? 'no reads yet' : `${v.shieldShare}% of reads came from cache`)}
        {StatCard(
          ui,
          'heaviest',
          'HEAVIEST',
          v.heaviest ? fmtTok(v.heaviest.real) : '-',
          RED,
          v.heaviest ? `${dayName(v.heaviest.day)}${v.heaviest.horrors > 0 ? ` · ${v.heaviest.horrors} abyssal horror${v.heaviest.horrors === 1 ? '' : 's'}` : ''}` : 'no prompts this week',
        )}
        {StatCard(
          ui,
          'ko',
          'KNOCKOUTS',
          String(w.knockouts),
          GOLD,
          ko ? `last ${dayName(dayKey(ko))} ${fmtClock(ko)}` : 'none recorded',
        )}
      </Box>
      {Frame(
        ui,
        'days',
        <Box key="inner" flexDirection="column" gap="md">
          {Word(ui, 'title', 'LAST 14 DAYS', GOLD)}
          {hasSvg(ui) ? (
            <ui.Svg key="chart" source={chartSvg(v.bars)} alt={`Real tokens each day for 14 days: ${v.bars.map(b => fmtTok(b.real)).join(', ')}`} width={v.bars.length * COL} height={CHART_H} />
          ) : (
            Line(ui, 'chart', v.bars.map(b => `${b.letter} ${fmtTok(b.real)}`).join(' · '), BEIGE)
          )}
          {Line(ui, 'key', 'Violet: the week before. Pink: this week. Gold: today.', MUTED)}
        </Box>,
      )}
      <Box key="shares" flexDirection="row" flexWrap="wrap" gap="md">
        {ShareCard(ui, 'projects', 'BY PROJECT', v.projects, PINK)}
        {ShareCard(ui, 'models', 'BY MODEL', v.models, AI_VIOLET)}
      </Box>
      {Achievements(ui, game)}
      {Frame(
        ui,
        'habits',
        <Box key="inner" flexDirection="column" gap="md">
          {Word(ui, 'title', 'HABITS: LAST 7 DAYS VS THE 7 BEFORE', GOLD)}
          {v.habits.map(habit => HabitRow(ui, habit))}
          {Line(
            ui,
            'note',
            `Counted on your computer by the re-prompt check, no AI.${v.patternsAt ? ` You last ran Find my patterns on ${dateName(v.patternsAt)}.` : ' Find my patterns in the Battle log names them in your own prompts.'}`,
            MUTED,
          )}
        </Box>,
      )}
    </Box>
  )
}
