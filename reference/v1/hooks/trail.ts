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

/** `9 requests · 2 subagents (31 requests) · Read 14, Bash 3 · conversation 142k at start` */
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
