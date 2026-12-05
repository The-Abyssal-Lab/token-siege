// Per-prompt tracking: what one prompt did, main loop and subagents together.

import type { SkillUse, Trail } from '../types'

import { fmtTok } from './format'

export type Usage = {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
}

/** What the tower takes: uncached input + output + cache writes. */
export function realTokens(u: Usage): number {
  return u.input_tokens + u.output_tokens + u.cache_creation_input_tokens
}

/** What the shield blocked: cache reads. */
export function blockedTokens(u: Usage): number {
  return u.cache_read_input_tokens
}

export function newTrail(contextAtStart?: number): Trail {
  return { mainRequests: 0, agents: 0, agentRequests: 0, tools: {}, contextAtStart, skills: [] }
}

export function addTool(trail: Trail, tool: string): Trail {
  return { ...trail, tools: { ...trail.tools, [tool]: (trail.tools[tool] ?? 0) + 1 } }
}

/** ~4 characters per token. */
export function addSkill(trail: Trail, name: string, chars: number): Trail {
  const skill: SkillUse = { name, tokens: Math.round(chars / 4) }
  return { ...trail, skills: [...trail.skills, skill] }
}

/** For the AI's questions, as exact as it gets: `9 requests · 2 subagents (31 requests) · Read 14, Bash 3 · conversation 142k at start` */
export function trailLine(trail: Trail): string {
  const parts: string[] = [`${trail.mainRequests} request${trail.mainRequests === 1 ? '' : 's'}`]
  if (trail.agents > 0) {
    parts.push(
      `${trail.agents} subagent${trail.agents === 1 ? '' : 's'} (${trail.agentRequests} request${trail.agentRequests === 1 ? '' : 's'})`,
    )
  }
  const tools = Object.entries(trail.tools)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, n]) => `${name} ${n}`)
  if (tools.length > 0) parts.push(tools.join(', '))
  if (trail.contextAtStart !== undefined) parts.push(`conversation ${fmtTok(trail.contextAtStart)} at start`)
  return parts.join(' · ')
}

/** The skills loaded, heaviest first: "plugin-authoring ~6k, pdf ~2k". */
export function skillsLine(trail: Trail): string | undefined {
  if (trail.skills.length === 0) return undefined
  return [...trail.skills]
    .sort((a, b) => b.tokens - a.tokens)
    .map(s => `${s.name} ~${fmtTok(s.tokens)}`)
    .join(', ')
}

/** One number of "What it did": 19 COMMANDS. */
export type Deed = { count: number; word: string }

/** The words a tool counts under, for one and for more; a Skill call is told by the skills, an Agent's by its subagent. */
const DEEDS: Record<string, readonly [one: string, more: string]> = {
  commands: ['COMMAND', 'COMMANDS'],
  reads: ['FILE READ', 'FILE READS'],
  edits: ['EDIT', 'EDITS'],
  searches: ['SEARCH', 'SEARCHES'],
  web: ['WEB', 'WEB'],
  browser: ['BROWSER', 'BROWSER'],
  questions: ['QUESTION', 'QUESTIONS'],
  other: ['OTHER', 'OTHER'],
  chores: ['CHORE', 'CHORES'],
}
const TOOL_DEED: Record<string, string | null> = {
  Bash: 'commands',
  PowerShell: 'commands',
  Monitor: 'commands',
  Read: 'reads',
  Edit: 'edits',
  Write: 'edits',
  NotebookEdit: 'edits',
  Grep: 'searches',
  Glob: 'searches',
  WebSearch: 'web',
  WebFetch: 'web',
  AskUserQuestion: 'questions',
  Agent: null,
  Task: null,
  Skill: null,
  ToolSearch: 'chores',
  TodoWrite: 'chores',
  TaskCreate: 'chores',
  TaskUpdate: 'chores',
  TaskList: 'chores',
  TaskGet: 'chores',
  TaskStop: 'chores',
  EnterPlanMode: 'chores',
  ExitPlanMode: 'chores',
}

function deedOf(tool: string): string | null {
  if (tool in TOOL_DEED) return TOOL_DEED[tool]!
  if (/^mcp__claude[_-](in[_-]chrome|browser)__/i.test(tool)) return 'browser'
  // The app's own tools: its to-do list, opening a pane, naming a chapter.
  if (tool.startsWith('mcp__ccd_')) return 'chores'
  return 'other'
}

/** What a prompt did, in plain words: its steps and subagents, then each kind of work, the most first; chores last. */
export function deeds(trail: Trail): Deed[] {
  const count = new Map<string, number>()
  for (const [tool, n] of Object.entries(trail.tools)) {
    const deed = deedOf(tool)
    if (deed !== null) count.set(deed, (count.get(deed) ?? 0) + n)
  }
  const last = (deed: string) => (deed === 'chores' ? 2 : deed === 'other' ? 1 : 0)
  const work = [...count].sort(([a, n], [b, m]) => last(a) - last(b) || m - n).map(([deed, n]) => ({ count: n, word: DEEDS[deed]![n === 1 ? 0 : 1] }))
  const head = [{ count: trail.mainRequests, word: trail.mainRequests === 1 ? 'STEP' : 'STEPS' }]
  if (trail.agents > 0) head.push({ count: trail.agents, word: trail.agents === 1 ? 'SUBAGENT' : 'SUBAGENTS' })
  return [...head, ...work]
}
