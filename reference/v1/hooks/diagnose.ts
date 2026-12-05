// Asking Haiku: "Why" and "Tip" for one blow, and "Find what's costing me"
// over the last ten prompts and the current context.

import type { Blow, Finding } from '../types'

import { fmtTok } from './format'
import { monsterById } from './monsters'
import { skillsLine, trailLine } from './trail'

const SYSTEM =
  'You help a Claude Code user understand their token usage. "Real tokens" are uncached input + output + cache writes; ' +
  'cache reads were blocked by the prompt cache and cost far less. Be concrete and brief. Plain words, no markdown.'

export function explainPrompt(blow: Blow): string {
  const m = monsterById(blow.monster)
  return [
    `One prompt cost ${fmtTok(blow.real)} real tokens (a ${m.name}); the cache blocked ${fmtTok(blow.blocked)}.`,
    `Prompt start: "${blow.text}"`,
    `What it did: ${trailLine(blow.trail)}.`,
    skillsLine(blow.trail) ? `Skills loaded: ${skillsLine(blow.trail)}.` : '',
    '',
    'Answer in exactly two lines:',
    'Why: <one sentence on what made it cost this much>',
    'Tip: <one sentence the user can act on next time>',
  ]
    .filter(Boolean)
    .join('\n')
}

/** Reads "Why: …" and "Tip: …" out of a reply, or nothing if it has neither. */
export function parseExplain(text: string): { why?: string; tip?: string } {
  const why = /^\s*why:\s*(.+)$/im.exec(text)?.[1]?.trim()
  const tip = /^\s*tip:\s*(.+)$/im.exec(text)?.[1]?.trim()
  return { why, tip }
}

export function diagnosePrompt(blows: readonly Blow[], context: string): string {
  const rows = blows.slice(0, 10).map((b, i) => {
    const skills = skillsLine(b.trail)
    return `${i + 1}. ${monsterById(b.monster).name}, ${fmtTok(b.real)} real, ${fmtTok(b.blocked)} blocked. "${b.text}". ${trailLine(b.trail)}${skills ? `. Skills: ${skills}` : ''}`
  })
  return [
    'The last prompts of this session, newest first:',
    ...rows,
    '',
    `The current context: ${context}`,
    '',
    'Find up to 4 things that cost the most and how to fix each. Answer one per line, exactly:',
    'PROBLEM: <what> => FIX: <what to do>',
  ].join('\n')
}

/** Reads up to four "PROBLEM: … => FIX: …" lines. */
export function parseFindings(text: string): Finding[] {
  const out: Finding[] = []
  for (const line of text.split('\n')) {
    const hit = /problem:\s*(.+?)\s*=>\s*fix:\s*(.+)$/i.exec(line)
    if (hit) out.push({ problem: hit[1]!.trim(), fix: hit[2]!.trim() })
    if (out.length === 4) break
  }
  return out
}

export const HAIKU = 'haiku'
export const HAIKU_SYSTEM = SYSTEM
