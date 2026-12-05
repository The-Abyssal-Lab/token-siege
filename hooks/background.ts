// The background tasks at work: commands, subagents, monitors and workflows
// Claude started and did not wait for. The engine tells of a start in the tool's
// own result, and of an end in a notice; the list it gives at the end of each
// turn sets straight whatever was missed (a task stopped by hand, say).

import type { BackgroundTask } from '../types'

import { clip } from './format'

/** The most of a task's words kept. */
const WHAT_CHARS = 120

type Fields = Record<string, unknown>

const fieldsOf = (v: unknown): Fields => (typeof v === 'object' && v !== null ? (v as Fields) : {})

/** The first of these that has words, on one line. */
function words(...from: unknown[]): string {
  const found = from.find(v => typeof v === 'string' && v.trim() !== '')
  return clip((found as string | undefined) ?? 'Unnamed task', WHAT_CHARS)
}

/** The task a tool call left running in the background, or null when it left none. */
export function taskStarted(tool: string, input: unknown, result: unknown, at: number): BackgroundTask | null {
  const i = fieldsOf(input)
  const r = fieldsOf(result)
  const task = (id: unknown, kind: BackgroundTask['kind'], what: string): BackgroundTask | null =>
    typeof id === 'string' && id !== '' ? { id, kind, what, at } : null
  switch (tool) {
    case 'Bash':
    case 'PowerShell':
      // One that ends with its caller's answer gives no notice of its end: not shown.
      return r.backgroundEndsWithFinalResponse === true ? null : task(r.backgroundTaskId, 'command', words(i.description, i.command))
    case 'Agent':
    case 'Task':
      if (r.status === 'async_launched') return task(r.agentId, 'subagent', words(r.description, i.description))
      return r.status === 'remote_launched' ? task(r.taskId, 'subagent', words(r.description, i.description)) : null
    case 'Monitor':
      return task(r.taskId, 'monitor', words(i.description, i.command))
    case 'Workflow':
      return task(r.taskId, 'workflow', words(r.workflowName, r.summary))
    default:
      return null
  }
}

/** The tasks a notice says are over. A monitor's news has no status: that one still runs. */
export function endedIn(notice: string): string[] {
  const ids: string[] = []
  for (const [block] of notice.matchAll(/<task-notification>[\s\S]*?<\/task-notification>/g)) {
    // The tags the engine writes come before the summary, which may quote anything.
    const head = block.split('<summary>')[0]!
    const id = /<task-id>([^<]+)<\/task-id>/.exec(head)?.[1]
    const status = /<status>([^<]+)<\/status>/.exec(head)?.[1]
    if (id !== undefined && status !== undefined && status !== 'running' && status !== 'pending') ids.push(id.trim())
  }
  return ids
}

const KINDS: Record<string, BackgroundTask['kind']> = { shell: 'command', subagent: 'subagent', monitor: 'monitor', workflow: 'workflow' }

/** The list after a task started; one already there keeps its start. */
export function withTask(list: readonly BackgroundTask[], task: BackgroundTask): BackgroundTask[] {
  return list.some(t => t.id === task.id) ? [...list] : [...list, task]
}

/** The list without these tasks; the same one when none was in it, so nothing redraws. */
export function withoutTasks(list: BackgroundTask[], ids: readonly string[]): BackgroundTask[] {
  return list.some(t => ids.includes(t.id)) ? list.filter(t => !ids.includes(t.id)) : list
}

/** The engine's own list, at the end of a turn: what is gone from it goes, what was missed joins. */
export function settled(list: BackgroundTask[], engine: readonly unknown[], now: number): BackgroundTask[] {
  const next = engine.map(fieldsOf).flatMap((t): BackgroundTask[] => {
    if (typeof t.id !== 'string') return []
    const known = list.find(k => k.id === t.id)
    return [known ?? { id: t.id, kind: KINDS[String(t.type)] ?? 'task', what: words(t.description, t.name, t.command, t.tool), at: now }]
  })
  const isSame = next.length === list.length && next.every(t => list.includes(t))
  return isSame ? list : next.sort((a, b) => a.at - b.at)
}
