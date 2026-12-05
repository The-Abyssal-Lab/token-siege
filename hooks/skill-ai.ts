// "More tips with AI" in the skill drawer: only when the person asks, after
// the card showed that it uses AI, roughly what it costs and what it sends.
// Pure: the caller reads the file and the project's file list (actions.ts).
// It sends the SKILL.md, the project's name and its top-level file names,
// never a file's contents beyond the skill itself.

import { AI_MODEL } from './preflight'

export { AI_MODEL as SKILL_AI_MODEL }
/** The longest answer it may write: three short tips. */
export const SKILL_AI_MAX_TOKENS = 400
/** Input the engine adds around the request, a guess on the high side (as preflight's). */
const OVERHEAD_TOKENS = 1_000
/** At most this much of a SKILL.md is sent: a very long one is cut, and the prompt says so. */
export const SKILL_AI_MAX_CHARS = 24_000
/** At most this many top-level names of the project are sent. */
const MAX_NAMES = 60
/** At most this many tips are kept from the answer. */
export const SKILL_AI_TIPS = 3

export const SKILL_AI_SYSTEM =
  'You help a Claude Code user get more out of one of their skills (a SKILL.md that Claude loads as instructions). ' +
  'Give at most three tips, each one sentence or two: when the skill is the right one to reach for, what to check before ' +
  'relying on it, or what to adapt in it for the project named. Only tips the skill text supports; fewer is better than ' +
  'generic advice. Never restate its path, size, word or token counts, or summarize it. A general skill is not worse for ' +
  'not matching this project. If there is no project, judge the skill on its own. One tip per line, each starting with "- ", ' +
  'no other text, no markdown beyond that.'

export type SkillAiInput = {
  name: string
  text: string
  /** The project folder's name, when there is one. */
  projectName: string | null
  /** The project's top-level files and folders (folders end in /). */
  names: readonly string[]
}

export function skillAiPrompt(i: SkillAiInput): string {
  const cut = i.text.length > SKILL_AI_MAX_CHARS
  const names = i.names.slice(0, MAX_NAMES)
  return [
    `The skill "${i.name}"${cut ? ` (cut to its first ${SKILL_AI_MAX_CHARS.toLocaleString('en-US')} characters)` : ''}:`,
    '<skill>',
    cut ? i.text.slice(0, SKILL_AI_MAX_CHARS) : i.text,
    '</skill>',
    '',
    i.projectName
      ? `The project: "${i.projectName}", whose top level holds: ${names.join(', ')}${i.names.length > names.length ? ', …' : ''}.`
      : 'No project is open: judge the skill on its own.',
    '',
    'What are the most useful tips for getting more out of this skill here?',
  ].join('\n')
}

/** Roughly how many tokens the call uses, rounded up to the next 500: said before it runs. */
export function skillAiEstimate(prompt: string): number {
  const input = Math.ceil((SKILL_AI_SYSTEM.length + prompt.length) / 4) + OVERHEAD_TOKENS
  return Math.ceil((input + SKILL_AI_MAX_TOKENS) / 500) * 500
}

/** The tips out of an answer: its "- " lines (or its lines, when it wrote none), at most three. */
export function parseSkillTips(text: string): string[] {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  const bullets = lines.filter(l => /^(?:[-*•]|\d+[.)])\s+/.test(l)).map(l => l.replace(/^(?:[-*•]|\d+[.)])\s+/, ''))
  return (bullets.length ? bullets : lines).map(l => l.replace(/\*\*/g, '').trim()).filter(Boolean).slice(0, SKILL_AI_TIPS)
}
