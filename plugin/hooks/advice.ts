// Sharper advice for "Prepare for attack": what the context carries before a
// word is typed (the loadout: MCP tools, system tools, memory files, skills),
// whether the model fits the asks, and whether subagents cost more than the
// answers they helped. Made locally from the context breakdown and the
// number-only history: no AI, no tokens. Pure.

import type { AdviceLine, Loadout } from '../types'

import { fmtTok } from './format'
import type { PromptStat } from './preflight'

export type { Loadout }

/** The MCP tools' share of the context worth a look, and worth acting on. */
export const MCP_WATCH_SHARE = 0.15
export const MCP_PROBLEM_SHARE = 0.3
/** Below this, the MCP tools are too small to mention. */
export const MCP_MIN_TOKENS = 5_000
/** The fewest past prompts a model or helpers verdict reads, and the most. */
export const ADVICE_MIN_PROMPTS = 5
export const ADVICE_PROMPTS = 10
/** Asks this small (median real tokens) rarely need the biggest model. */
export const SMALL_ASK_TOKENS = 40_000

/** The breakdown's shape, as far as this reads it (the engine's SessionContextBreakdown); any part may be missing. */
export type Breakdown = {
  categories?: readonly { name: string; tokens: number; kind: string }[]
  totalTokens?: number
  model?: string
  mcpTools?: readonly { serverName: string; tokens: number; isLoaded: boolean }[]
}

/** The breakdown as the loadout: its used rows, the MCP tools by server, the model. Null without a total. */
export function loadoutOf(b: Breakdown): Loadout | null {
  if (!(typeof b.totalTokens === 'number' && b.totalTokens > 0)) return null
  const parts = (b.categories ?? []).filter(c => c.kind === 'used' && c.tokens > 0).map(c => [c.name, c.tokens] as [string, number])
  const byServer: Record<string, number> = {}
  for (const t of b.mcpTools ?? []) if (t.isLoaded) byServer[t.serverName] = (byServer[t.serverName] ?? 0) + t.tokens
  const servers = Object.entries(byServer).sort((a, b) => b[1] - a[1])
  const messages = parts.find(([n]) => /^messages$/i.test(n))?.[1] ?? 0
  return {
    total: b.totalTokens,
    carried: Math.max(0, b.totalTokens - messages),
    mcp: servers.reduce((t, [, n]) => t + n, 0),
    servers,
    parts,
    model: b.model ?? '',
  }
}

const line = (label: AdviceLine['label'], state: AdviceLine['state'], word: string, fact: string, ...todo: string[]): AdviceLine => ({
  label,
  state,
  word,
  fact,
  todo,
})

/** Tools: what MCP servers add to every prompt, and which weighs most. */
export function toolsLine(l: Loadout | null): AdviceLine | null {
  if (l === null || l.total <= 0) return null
  const share = l.mcp / l.total
  const n = l.servers.length
  if (l.mcp < MCP_MIN_TOKENS)
    return line('Tools', 'ok', 'Light', `${fmtTok(l.carried)} carried before your words; MCP tools ${fmtTok(l.mcp)}.`, 'Nothing to trim.')
  const [top, topTokens] = l.servers[0]!
  const state = share >= MCP_PROBLEM_SHARE ? 'problem' : share >= MCP_WATCH_SHARE ? 'watch' : 'ok'
  return line(
    'Tools',
    state,
    `${fmtTok(l.mcp)} MCP`,
    `${n} MCP server${n === 1 ? '' : 's'} carry ${fmtTok(l.mcp)} of ${fmtTok(l.total)} context (${Math.round(share * 100)}%), every prompt.`,
    ...(state === 'ok' ? ['Nothing to trim.'] : [`Turn off servers you don't use here (/mcp).`, `Heaviest: ${top}, ${fmtTok(topTokens)}.`]),
  )
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length === 0 ? 0 : s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2
}

/** Model: the biggest model on small asks spends the window faster than it needs to. Never a promise of savings. */
export function modelLine(model: string | undefined, history: readonly PromptStat[]): AdviceLine | null {
  if (!model) return null
  const recent = history.slice(0, ADVICE_PROMPTS)
  const name = /opus|sonnet|haiku|fable/i.exec(model)?.[0]
  const nice = name ? name.charAt(0).toUpperCase() + name.slice(1).toLowerCase() : model
  if (recent.length < ADVICE_MIN_PROMPTS) return line('Model', 'ok', nice, `Too few prompts on record to judge (${recent.length}).`, 'Nothing to change yet.')
  const usual = median(recent.map(s => s.real))
  if (/opus|fable/i.test(model) && usual < SMALL_ASK_TOKENS)
    return line(
      'Model',
      'watch',
      `${nice}, small asks`,
      `Your last ${recent.length} prompts were small (usual ${fmtTok(usual)}). A lighter model uses less of your window per ask.`,
      'Try /model sonnet for quick asks.',
      `Switch back for the hard ones.`,
    )
  return line('Model', 'ok', nice, `Fits your asks (usual ${fmtTok(usual)}).`, 'Nothing to change.')
}

/** Helpers: prompts whose subagents cost more than the main answer. */
export function helpersLine(history: readonly PromptStat[]): AdviceLine | null {
  const recent = history.slice(0, ADVICE_PROMPTS)
  const withAgents = recent.filter(s => s.agents > 0 && s.agentReal !== undefined)
  if (withAgents.length === 0) return null
  const heavy = withAgents.filter(s => s.agentReal! > s.real - s.agentReal!)
  const helped = withAgents.reduce((t, s) => t + s.agentReal!, 0)
  const all = withAgents.reduce((t, s) => t + s.real, 0)
  const share = all > 0 ? Math.round((helped / all) * 100) : 0
  if (heavy.length === 0)
    return line('Helpers', 'ok', `${share}% helpers`, `Subagents took ${fmtTok(helped)} of ${fmtTok(all)} in the prompts that used them.`, 'Nothing to change.')
  const worst = Math.max(...heavy.map(s => s.agentReal!))
  return line(
    'Helpers',
    heavy.length >= 3 ? 'problem' : 'watch',
    `${heavy.length} of ${withAgents.length}`,
    `In ${heavy.length} of your last ${withAgents.length} prompts with subagents, they cost more than the main answer (up to ${fmtTok(worst)}).`,
    'For a small task, ask Claude to work without subagents.',
    'Name the files to read, so agents search less.',
  )
}

/** The three, in the order the plan shows them; each only when it has something to read. */
export function moreLines(d: { loadout: Loadout | null; history: readonly PromptStat[] }): AdviceLine[] {
  return [toolsLine(d.loadout), modelLine(d.loadout?.model, d.history), helpersLine(d.history)].filter((l): l is AdviceLine => l !== null)
}
