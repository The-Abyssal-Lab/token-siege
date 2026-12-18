// The Battle log's ghost card (variant B, 2026-12-04): one big ghost beside the
// background tasks at work, there only while one runs.

import type { ElementTable } from 'claude-code'

import type { BackgroundTask } from '../types'

import { clip, fmtClock } from './format'
import { ghostPicture } from './ghost'
import { BEIGE, Frame, GOLD, hasSvg, Line, MUTED, Word } from './views'

/** The most tasks named; the rest are counted. */
export const GHOST_TASKS = 4
/** A task's words: about two lines beside the ghost on a narrow pane. */
const WHAT_CHARS = 60
/** The ghost's own violet, a little lighter than the AI's. */
const GHOST_VIOLET = '#b07cf0'

/** Its kind and its start: a clock time, not a running count, so nothing has to redraw. */
function Task(ui: ElementTable, task: BackgroundTask) {
  return (
    <ui.Box key={`task-${task.id}`} flexDirection="column" gap="xs">
      {Line(ui, 'what', clip(task.what, WHAT_CHARS), BEIGE, 'body')}
      <ui.Box key="facts" flexDirection="row" flexWrap="wrap" gap="md">
        {Word(ui, 'kind', task.kind.toUpperCase(), GHOST_VIOLET)}
        {Word(ui, 'since', `SINCE ${fmtClock(task.at)}`, MUTED)}
      </ui.Box>
    </ui.Box>
  )
}

export function GhostCard(ui: ElementTable, tasks: readonly BackgroundTask[]) {
  if (tasks.length === 0) return null
  const { Box } = ui
  const ghost = hasSvg(ui) ? ghostPicture() : null
  const more = tasks.length - GHOST_TASKS
  return Frame(
    ui,
    'ghost',
    <Box key="inner" flexDirection="row" gap="md" alignItems="center">
      {ghost && hasSvg(ui) ? (
        <Box key="face" flexShrink={0}>
          <ui.Svg key="picture" source={ghost.source} alt="Ghost: background tasks are running" width={ghost.w} height={ghost.h} />
        </Box>
      ) : null}
      <Box key="words" flexDirection="column" gap="md" flexGrow={1} flexShrink={1}>
        <Box key="head" flexDirection="column" gap="xs">
          {Word(ui, 'name', 'GHOST', GOLD)}
          {Word(ui, 'count', `${tasks.length} TASK${tasks.length === 1 ? '' : 'S'} RUNNING`, GHOST_VIOLET)}
        </Box>
        {tasks.slice(0, GHOST_TASKS).map(task => Task(ui, task))}
        {more > 0 ? Line(ui, 'more', `and ${more} more`, MUTED) : null}
      </Box>
    </Box>,
    'md',
  )
}
