// The Battle plan's rules check: a quick, read-only readiness check of the
// instruction files (CLAUDE.md, rules files, auto-memory) the session reads
// with every prompt. Made locally, with no AI and no tokens. Pure: the caller
// lists the files (the context breakdown's memoryFiles) and reads them.
//
// - Missing: no CLAUDE.md or rules file at all (auto-memory alone is not one).
// - Needs attention: a file that can't be read, an @include whose file is
//   gone, rules that contradict each other, a rule that adds work to every
//   prompt, no setup details for the project, or a large stack to carry.
// - Healthy: none of those found. A heuristic, so it says "found", never "none".

import { fmtTok } from './format'

/** One instruction file the context carries, with what the caller read of it. */
export type MemoryDoc = {
  /** Absolute path. */
  path: string
  /** Where it was loaded from, as the engine labels it: Project, User, Local, Managed, AutoMem. */
  type: string
  /** Its estimated tokens, read with every prompt. */
  tokens: number
  /** Its text, or null when it could not be read. */
  text: string | null
  /** The @includes in it whose file was not found. */
  brokenIncludes: string[]
}

export type RulesStatus = 'healthy' | 'attention' | 'missing'

export type RulesCheck = {
  status: RulesStatus
  /** The verdict in a word or two. */
  word: 'Healthy' | 'Needs attention' | 'Missing'
  /** What was found and what to do, one or two short sentences. */
  text: string
  /** How many instruction files ride on every prompt, and their tokens. */
  files: number
  tokens: number
  /** Every problem found, the most serious first. */
  issues: string[]
  /** The state in one short line: how many files ride on every prompt. */
  fact: string
  /** What to do, 1 to 3 short lines, the most serious first. */
  todo: string[]
}

/** At most this many to-dos on the tile; the rest are counted. */
const TODO_MAX = 2

/** Over this many tokens of instructions per prompt, the stack is worth trimming. */
export const RULES_HEAVY_TOKENS = 5_000

const WORDS: Record<RulesStatus, RulesCheck['word']> = { healthy: 'Healthy', attention: 'Needs attention', missing: 'Missing' }

/** "CLAUDE.md (Project)": the file's name and where it came from. */
const nameOf = (d: MemoryDoc) => `${d.path.split(/[\\/]/).pop()} (${d.type})`

const isMemory = (d: MemoryDoc) => d.type.toLowerCase() === 'automem'
const isProject = (d: MemoryDoc) => ['project', 'local'].includes(d.type.toLowerCase())

/** The text without fenced code blocks or inline code: rules are prose, examples are not. */
function prose(text: string): string {
  return text.replace(/```[\s\S]*?(```|$)/g, '\n').replace(/`[^`\n]*`/g, ' ')
}

/** Short quote of a rule, for the card. */
const quote = (s: string, max = 48) => {
  const one = s.replace(/[*_#>]+/g, '').replace(/\s+/g, ' ').trim()
  return `"${one.length <= max ? one : `${one.slice(0, max - 1).trimEnd()}…`}"`
}

/**
 * The @includes a file names, as the engine reads them: `@path` at a word's
 * start, outside code, with a file extension (so a mention like @someone is
 * not one).
 */
export function includesOf(text: string): string[] {
  const found = new Set<string>()
  for (const m of prose(text).matchAll(/(?:^|\s)@((?:~|\.{1,2})?[\w./\\~-]*\.\w+)\b/g)) found.add(m[1]!)
  return [...found]
}

/** The rule sentences of a file: its prose, one sentence or list item each. */
function sentences(text: string): string[] {
  return prose(text)
    .split(/\n|(?<=[.!?])\s+/)
    .map(s => s.replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').trim())
    .filter(s => s.length > 3)
}

const STOP = new Set(['the', 'a', 'an', 'any', 'to', 'you', 'your', 'it', 'be', 'ever'])

/** The first words a rule is about, for matching "always X" against "never X". */
const subject = (rest: string) =>
  rest
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w && !STOP.has(w))
    .slice(0, 3)
    .join(' ')

const NEG = /\b(?:never|don'?t|do not|must not|should not|avoid)\s+(.+)/i
const POS = /\b(?:always|must)\s+(.+)/i

/** Choices where two different answers can't both hold. */
const EXCLUSIVE: { what: string; re: RegExp }[] = [
  { what: 'indentation', re: /\b(?:indent with|use)\s+(tabs|spaces)\b/i },
  { what: 'package manager', re: /\buse\s+(npm|pnpm|yarn|bun)\b/i },
  { what: 'quotes', re: /\b(single|double)\s+quotes\b/i },
]

type Rule = { s: string; doc: MemoryDoc }

/** Two rules that say opposite things, across all the files: the first pair found. */
export function conflictOf(docs: MemoryDoc[]): string | null {
  const rules: Rule[] = docs.flatMap(doc => (doc.text === null ? [] : sentences(doc.text).map(s => ({ s, doc }))))
  const pos = new Map<string, Rule>()
  const neg = new Map<string, Rule>()
  for (const r of rules) {
    const n = NEG.exec(r.s)
    const p = n ? null : POS.exec(r.s)
    const key = subject((n ?? p)?.[1] ?? '')
    if (key.split(' ').length < 2) continue
    if (n && !neg.has(key)) neg.set(key, r)
    if (p && !pos.has(key)) pos.set(key, r)
  }
  for (const [key, p] of pos) {
    const n = neg.get(key)
    if (n) return `${quote(p.s)} vs ${quote(n.s)}${where(p, n)}.`
  }
  for (const x of EXCLUSIVE) {
    const seen = new Map<string, Rule>()
    for (const r of rules) {
      const m = x.re.exec(r.s)
      if (m) seen.set(m[1]!.toLowerCase(), seen.get(m[1]!.toLowerCase()) ?? r)
    }
    if (seen.size > 1) {
      const [a, b] = [...seen.values()]
      return `${x.what}: ${quote(a!.s)} vs ${quote(b!.s)}${where(a!, b!)}.`
    }
  }
  return null
}

const where = (a: Rule, b: Rule) => (a.doc === b.doc ? ` in ${nameOf(a.doc)}` : ` (${nameOf(a.doc)}, ${nameOf(b.doc)})`)

const EVERY = /\b(?:every|each|all|any)\s+(?:single\s+)?(?:request|prompt|message|task|turn|response|reply|answer|change)s?\b/i
const WORK = /\b(?:skill|plan|approv|confirm|stop|wait|ask|summar|review|test|check|explain)\w*/i

/**
 * A rule that adds work to every prompt (a skill to load, a plan to make, an
 * approval to wait for): the tiny warm-up and the attack's quick prompts too.
 */
export function heavyRuleOf(docs: MemoryDoc[]): string | null {
  for (const doc of docs) {
    if (doc.text === null) continue
    const s = sentences(doc.text).find(x => EVERY.test(x) && WORK.test(x))
    if (s) return `${quote(s)} in ${nameOf(doc)} adds work to every prompt, quick ones included.`
  }
  return null
}

/** A build, test or run command: in code, or named as one. */
const COMMAND =
  /`[^`\n]*\b(?:npm|npx|pnpm|yarn|bun|node|deno|make|cargo|go|python3?|pip|uv|pytest|dotnet|gradle|mvn|claude|tsc|vitest|jest)\b[^`\n]*`|```\s*(?:sh|bash|shell|powershell|ps1|console|cmd)?\s*\n|\b(?:build|test|run|install)\s+(?:with|using|via)\b|\b(?:build|test|run)\s*:/i

/** Missing setup details: no project file, or one with no build, test or run command. */
export function setupGapOf(docs: MemoryDoc[]): string | null {
  const project = docs.filter(isProject)
  if (project.length === 0) return 'no project CLAUDE.md: Claude has no setup details for this folder (try /init).'
  if (project.some(d => d.text !== null && COMMAND.test(d.text))) return null
  return `${nameOf(project[0]!)} has no build, test or run command.`
}

export function rulesCheck(docs: readonly MemoryDoc[]): RulesCheck {
  const all = [...docs]
  const tokens = all.reduce((sum, d) => sum + d.tokens, 0)
  const files = all.length
  const rules = all.filter(d => !isMemory(d))
  const carry = `${files} file${files === 1 ? '' : 's'}, ~${fmtTok(tokens)} tok read with every prompt`

  const fact = files ? `${files} file${files === 1 ? '' : 's'}, ~${fmtTok(tokens)} tok per prompt.` : 'No CLAUDE.md read with your prompts.'

  if (rules.length === 0) {
    const text = files
      ? `${carry}, but no CLAUDE.md. Add one with /init so Claude knows how to build and test.`
      : 'no CLAUDE.md is read with your prompts. Add one with /init so Claude knows how to build and test.'
    const todo = ['Add a CLAUDE.md with /init.', 'Say in it how to build and test.']
    return { status: 'missing', word: WORDS.missing, text, files, tokens, issues: ['no CLAUDE.md'], fact, todo }
  }

  const conflict = conflictOf(rules)
  const heavy = heavyRuleOf(rules)
  const gap = setupGapOf(rules)
  // Each problem found, with what to do about it in a few words.
  const found: { issue: string; todo: string }[] = [
    ...rules.filter(d => d.text === null).map(d => ({ issue: `can't read ${nameOf(d)}.`, todo: `Check that ${nameOf(d)} can be read.` })),
    ...rules.flatMap(d =>
      d.brokenIncludes.map(inc => ({ issue: `${nameOf(d)} includes @${inc}, which is missing.`, todo: `Fix the @${inc} include in ${nameOf(d)}.` })),
    ),
    ...(conflict ? [{ issue: `rules may conflict: ${conflict}`, todo: 'Keep one of two rules that conflict.' }] : []),
    ...(heavy ? [{ issue: heavy, todo: 'Limit "every request" rules to bigger tasks.' }] : []),
    ...(gap ? [{ issue: gap, todo: gap.startsWith('no project') ? 'Add a project CLAUDE.md with /init.' : 'Add build and test commands to CLAUDE.md.' }] : []),
    ...(tokens > RULES_HEAVY_TOKENS ? [{ issue: `that is a lot to carry; trim what Claude doesn't need.`, todo: "Trim what Claude doesn't need." }] : []),
  ]
  const issues = found.map(f => f.issue)

  if (issues.length === 0) {
    return { status: 'healthy', word: WORDS.healthy, text: `${carry}; no conflicts or gaps found.`, files, tokens, issues, fact, todo: ['Nothing to fix.'] }
  }
  const more = issues.length > 1 ? ` (+${issues.length - 1} more)` : ''
  const todo = found.slice(0, TODO_MAX).map(f => f.todo)
  if (found.length > TODO_MAX) todo.push(`+${found.length - TODO_MAX} more to look at.`)
  return { status: 'attention', word: WORDS.attention, text: `${carry}. ${cap(issues[0]!)}${more}`, files, tokens, issues, fact, todo }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
