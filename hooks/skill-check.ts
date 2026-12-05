// The Inventory drawer's skill check: a local, read-only look at one skill's
// SKILL.md, with no AI and no tokens. Pure: the caller reads the file and says
// which of the paths it names exist (inventory.ts, checkSkill).
//
// Three separate answers, each backed by findings that quote the file:
// - Health: is the file usable as instructions? Frontmatter and a description
//   that says when to use it, a body of some substance, no rules that
//   contradict, linked files that exist, tools named when it asks to run things.
//   Healthy / Needs attention / Risk.
// - Scope: General, Project-specific or Tool-specific, from where it lives
//   and what it names.
// - Project fit: for a project-specific skill only, whether the paths it
//   names are in this project. General and tool-specific skills: Not applicable.
// Unknown whenever there isn't enough to go on (no file, nothing to compare).
// A heuristic: it reports what it found, never that a skill is good or bad.

import { conflictOf, type MemoryDoc } from './rules'

export type Level = 'risk' | 'attention' | 'ok' | 'info'
/** One thing found, with the file's line when there is one, and what to do. */
export type Finding = { level: Level; text: string; line?: number; todo?: string }

export type HealthLabel = 'Healthy' | 'Needs attention' | 'Risk' | 'Unknown'
export type ScopeLabel = 'General' | 'Project-specific' | 'Tool-specific' | 'Unknown'
export type FitLabel = 'Healthy' | 'Needs attention' | 'Risk' | 'Unknown' | 'Not applicable'

export type Rating<L> = { label: L; findings: Finding[] }

/**
 * One way to get more out of the skill. An issue is something the check found
 * in the file; a recommendation is advice drawn from its text, not a problem.
 */
export type Tip = { kind: 'issue' | 'recommendation'; text: string }
/** At most this many tips; fewer when there aren't that many useful ones. */
export const MAX_TIPS = 3

export type SkillCheck = {
  health: Rating<HealthLabel>
  scope: Rating<ScopeLabel>
  fit: Rating<FitLabel>
  /** 0–3 tips: verified issues to fix first, then recommendations. Never facts about the file. */
  tips: Tip[]
  /** The frontmatter's description, shown under the drawer's title. Null when unread or missing. */
  description: string | null
  /** Facts about the file, shown under the description: where it lives, its size, what its listing costs. Null when unread. */
  details: string | null
  /** Said under every assessment. */
  note: string
}

/** A path the skill names, and its line (1-based). */
export type Ref = { path: string; line: number }

export type SkillRefs = {
  /** Files it links to or names with ./ : files that ship with it. */
  bundled: Ref[]
  /** Other paths in code spans (hooks/views.tsx): what it expects to find in a project. */
  mentioned: Ref[]
}

/** Where a named path was found: next to the skill, in the project. */
export type Exists = Record<string, { skill: boolean; project: boolean }>

export type SkillCheckInput = {
  name: string
  /** Where the file lives: the user's skills, the project's, or the plugin in the project's folder. */
  origin: 'user' | 'project' | 'plugin'
  /** The file read, or null when it couldn't be found or read. */
  file: { path: string; text: string } | null
  /** The places looked in, when the file wasn't found. */
  tried?: string[]
  /** The file's path made short to show (./skills/…, ~/.claude/…); else its full path. */
  shownPath?: string
  /** The tokens its listing costs every session (the context breakdown), when known. */
  listingTokens?: number
  /** The project folder's name ("token-siege"), when known. */
  projectName?: string | null
  /** For each path in skillRefs(): where it was found. */
  exists: Exists
}

export const NOTE = 'A local check of the file’s text, not of how well the skill works. Nothing was changed.'

/** Under this many words, a body gives Claude little to go on. */
export const SHORT_WORDS = 50
/** Over this many tokens (chars / 4), the body is heavy to load. */
export const LONG_TOKENS = 5_000
/** A project-specific fit needs at least this share of its paths found. */
const FIT_SHARE = 0.75

// ---------------------------------------------------------------- reading the file

type Front = { fields: Record<string, string>; bodyStart: number } | null

/** The frontmatter's fields (name, description, allowed-tools…) and the line the body starts on. */
export function frontmatter(text: string): Front {
  const lines = text.split(/\r?\n/)
  if (lines[0]?.trim() !== '---') return null
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---')
  if (end < 0) return null
  const fields: Record<string, string> = {}
  let key: string | null = null
  for (const l of lines.slice(1, end)) {
    const m = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(l)
    if (m) {
      key = m[1]!.toLowerCase()
      fields[key] = m[2]!.replace(/^[>|][-+]?\s*$/, '').trim()
    } else if (key && /^\s+\S/.test(l)) fields[key] = `${fields[key]} ${l.trim()}`.trim()
  }
  for (const k of Object.keys(fields)) fields[k] = fields[k]!.replace(/^(['"])(.*)\1$/, '$2')
  return { fields, bodyStart: end + 1 }
}

/** A path in a code span or link that names a file or folder, not a URL, command or placeholder. */
const PATHY = /^(?:\.{1,2}\/)?[\w.@-]+(?:\/[\w.@-]+)*\/?$/
const isPathy = (s: string) => PATHY.test(s) && (s.includes('/') || /^\.{1,2}\//.test(s)) && !/^\w+:/.test(s) && !/^\d/.test(s)

/** The paths a skill names, outside fenced code (commands and examples live there). */
export function skillRefs(text: string): SkillRefs {
  const bundled: Ref[] = []
  const mentioned: Ref[] = []
  const seen = new Set<string>()
  let fenced = false
  text.split(/\r?\n/).forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) {
      fenced = !fenced
      return
    }
    if (fenced) return
    const line = i + 1
    for (const m of l.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const p = m[1]!.split('#')[0]!
      if (p && !/^(?:[a-z]+:|\/|~|#)/i.test(p) && !seen.has(p)) {
        seen.add(p)
        bundled.push({ path: p, line })
      }
    }
    for (const m of l.matchAll(/`([^`\n]+)`/g)) {
      const p = m[1]!.trim()
      if (!isPathy(p) || seen.has(p)) continue
      seen.add(p)
      ;(/^\.{1,2}\//.test(p) ? bundled : mentioned).push({ path: p, line })
    }
  })
  return { bundled, mentioned }
}

/** Short quote of a line, for a finding. */
const quote = (s: string, max = 60) => {
  const one = s.replace(/[*_#>`]+/g, '').replace(/\s+/g, ' ').trim()
  return `"${one.length <= max ? one : `${one.slice(0, max - 1).trimEnd()}…`}"`
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const examples = (refs: Ref[], n = 2) => refs.slice(0, n).map(r => `${r.path} (line ${r.line})`).join(', ')

// ---------------------------------------------------------------- health

/** Says when to use it: "Use when…", "Use this for…", "whenever", "trigger". */
const WHEN = /\b(?:use (?:this|it)?\s*(?:skill\s*)?(?:when|for|whenever|before|after|to)|when(?:ever)?\b|trigger)/i
/**
 * Claude Code's tools, as a skill would name them. A name that is also an
 * English word (Read, Write, Edit…) counts only in a code span or followed by
 * "tool": "Write the file" names no tool. Distinct names count anywhere.
 */
const PLAIN_TOOL = 'Bash|PowerShell|Read|Write|Edit|Grep|Glob|Agent|Task|Skill'
const TOOLS = new RegExp(
  `\`(${PLAIN_TOOL})\`|\\b(${PLAIN_TOOL})\\s+tool\\b|\\b(MultiEdit|WebFetch|WebSearch|AskUserQuestion|NotebookEdit|TodoWrite)\\b|\\b(mcp__[\\w-]+)`,
  'g',
)
const toolName = (m: RegExpMatchArray) => m[1] ?? m[2] ?? m[3] ?? m[4]!
/** Asks to run things: commands, scripts, executables. */
const RUNS = /\b(?:run|execute|invoke|launch)\s+(?:the\s+|a\s+|this\s+|that\s+)?(?:command|script|cli|server|tests?|build)\b|\bcommand line\b/i
/** A command written out: in a code span or a fenced block. */
const COMMAND_SHOWN = /```\s*(?:sh|bash|shell|powershell|ps1|console|cmd)?\s*\n|`(?:node|npm|npx|pnpm|yarn|bun|python3?|pip|uv|git|gh|claude|make|cargo|go|dotnet|docker)\b[^`\n]*`/

function healthOf(input: SkillCheckInput, text: string, front: Front, body: string, refs: SkillRefs): Finding[] {
  const f: Finding[] = []
  const lines = text.split(/\r?\n/)
  const lineOf = (re: RegExp) => {
    const i = lines.findIndex(l => re.test(l))
    return i < 0 ? undefined : i + 1
  }

  // Frontmatter: how Claude decides to load it.
  if (!front) f.push({ level: 'attention', text: 'No frontmatter: no name or description for Claude to decide when to load it.', todo: 'Add frontmatter with a name and a description.' })
  else {
    const desc = front.fields.description ?? ''
    const name = front.fields.name
    if (!desc) f.push({ level: 'risk', text: 'No description in the frontmatter: Claude has nothing to match a request against.', line: 1, todo: 'Add a description that says what it does and when to use it.' })
    else {
      const at = lineOf(/^description:/i)
      if (desc.length < 40) f.push({ level: 'attention', text: `Description is short (${desc.length} characters): ${quote(desc)}.`, line: at, todo: 'Say in the description what it does and when to use it.' })
      if (!WHEN.test(desc)) f.push({ level: 'attention', text: `Description doesn't say when to use it: ${quote(desc)}.`, line: at, todo: 'Add a "Use when…" line to the description.' })
      else {
        // Quote the part that says when, not the description's start.
        const from = Math.max(0, (WHEN.exec(desc)?.index ?? 0) - 10)
        f.push({ level: 'ok', text: `Description says when to use it: ${quote(`${from ? '…' : ''}${desc.slice(from)}`)}.`, line: at })
      }
    }
    if (name && name !== input.name) f.push({ level: 'attention', text: `Frontmatter name "${name}" differs from its folder "${input.name}".`, line: lineOf(/^name:/i), todo: `Match the name to the folder: "${input.name}".` })
  }

  // Substance and weight.
  const words = body.split(/\s+/).filter(Boolean).length
  const tokens = Math.round(body.length / 4)
  if (words < SHORT_WORDS) f.push({ level: 'attention', text: `The instructions are very short (${plural(words, 'word')}).`, todo: 'Add the steps or rules Claude should follow.' })
  else if (tokens > LONG_TOKENS) f.push({ level: 'attention', text: `Long: ~${Math.round(tokens / 100) / 10}k tokens load each time it's used.`, todo: 'Move details into linked files it reads only when needed.' })
  else f.push({ level: 'ok', text: `${plural(words, 'word')}, ~${tokens.toLocaleString('en-US')} tokens when loaded.` })

  // Consistency.
  const doc: MemoryDoc = { path: input.file?.path ?? 'SKILL.md', type: 'Skill', tokens, text: body, brokenIncludes: [] }
  const conflict = conflictOf([doc])
  if (conflict) f.push({ level: 'attention', text: `Rules may conflict: ${conflict}`, todo: 'Keep one of the two rules that conflict.' })

  // Files it ships with.
  const missing = refs.bundled.filter(r => !input.exists[r.path]?.skill && !input.exists[r.path]?.project)
  if (missing.length) f.push({ level: 'risk', text: `${plural(missing.length, 'linked file')} not found: ${examples(missing)}.`, line: missing[0]!.line, todo: `Restore or fix the link to ${missing[0]!.path}.` })
  else if (refs.bundled.length) f.push({ level: 'ok', text: `All ${plural(refs.bundled.length, 'linked file')} found (${examples(refs.bundled)}).` })

  // Tools: explicit when it asks to run things.
  const allowed = front?.fields['allowed-tools']
  const named = [...new Set([...body.matchAll(TOOLS)].map(toolName))]
  if (allowed) f.push({ level: 'ok', text: `Lists its allowed tools: ${quote(allowed, 50)}.`, line: lineOf(/^allowed-tools:/i) })
  else if (named.length) f.push({ level: 'ok', text: `Names the tools it uses: ${named.slice(0, 4).join(', ')}${named.length > 4 ? '…' : ''}.` })
  else if (RUNS.test(body) && !COMMAND_SHOWN.test(body)) {
    f.push({ level: 'attention', text: `Asks to run things (${quote(RUNS.exec(body)![0], 30)}, line ${lineOf(RUNS)}) but names no tool or command.`, line: lineOf(RUNS), todo: 'Name the tool or the exact command it should run.' })
  } else f.push({ level: 'info', text: 'Names no tools: it reads as guidance, which needs none.' })
  return f
}

// ---------------------------------------------------------------- scope and fit

/** A tool, service or file format a skill can be about. */
const TOOL_WORDS =
  /\b(git|github|gitlab|docker|kubernetes|terraform|aws|azure|gcp|figma|jira|linear|slack|notion|confluence|excel|xlsx|csv|pptx|powerpoint|docx|pdf|chrome|playwright|postgres(?:ql)?|sql|mcp|stripe|vercel)\b/i

function scopeOf(input: SkillCheckInput, text: string, front: Front, refs: SkillRefs): Rating<ScopeLabel> {
  const lives = input.origin !== 'user'
  const project = input.projectName && input.projectName.length >= 4 ? input.projectName : null
  // The body only: the frontmatter's name line would count the skill's own name.
  // As a whole word: a folder named "repo" is not named by "report".
  const lines = text.split(/\r?\n/)
  const word = project ? new RegExp(`(?<![\\w-])${project.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'i') : null
  const namesProject = word ? lines.map((l, i) => ({ l, i })).filter(x => x.i >= (front?.bodyStart ?? 0) && word.test(x.l)) : []
  const notBundled = refs.mentioned
  if (lives || namesProject.length >= 2 || notBundled.length >= 3) {
    const findings: Finding[] = []
    if (lives) findings.push({ level: 'info', text: input.origin === 'project' ? "Lives in this project's .claude/skills folder." : "Ships with the plugin in this project's folder." })
    if (namesProject.length) findings.push({ level: 'info', text: `Names "${project}" ${plural(namesProject.length, 'time')}, e.g. line ${namesProject[0]!.i + 1}: ${quote(namesProject[0]!.l)}.`, line: namesProject[0]!.i + 1 })
    if (notBundled.length) findings.push({ level: 'info', text: `Names ${plural(notBundled.length, 'project path')}, e.g. ${examples(notBundled)}.`, line: notBundled[0]!.line })
    return { label: 'Project-specific', findings }
  }
  const about = `${input.name} ${front?.fields.description ?? ''}`
  const tool = TOOL_WORDS.exec(about)
  if (tool) return { label: 'Tool-specific', findings: [{ level: 'info', text: `Its name or description is about ${tool[1]}: ${quote(front?.fields.description || input.name)}.`, line: 1 }] }
  return {
    label: 'General',
    findings: [{ level: 'info', text: `In your own skills, naming no project${project ? ` (not "${project}")` : ''}, project paths or single tool.` }],
  }
}

function fitOf(input: SkillCheckInput, scope: ScopeLabel, refs: SkillRefs): Rating<FitLabel> {
  if (scope === 'Unknown') return { label: 'Unknown', findings: [{ level: 'info', text: 'Not checked: the file could not be read.' }] }
  if (scope !== 'Project-specific') return { label: 'Not applicable', findings: [{ level: 'info', text: `A ${scope.toLowerCase()} skill isn't meant to match one project.` }] }
  const paths = refs.mentioned.filter(r => !input.exists[r.path]?.skill)
  if (paths.length === 0) return { label: 'Unknown', findings: [{ level: 'info', text: 'It names no project paths to compare with this project.' }] }
  const found = paths.filter(r => input.exists[r.path]?.project)
  const missing = paths.filter(r => !input.exists[r.path]?.project)
  const findings: Finding[] = []
  if (found.length) findings.push({ level: 'ok', text: `${found.length} of ${paths.length} paths found here: ${examples(found)}.`, line: found[0]!.line })
  if (missing.length)
    findings.push({ level: found.length ? 'attention' : 'risk', text: `${missing.length} of ${paths.length} not found here: ${examples(missing)}.`, line: missing[0]!.line, todo: `Check whether ${missing[0]!.path} moved, or the skill is for another project.` })
  const share = found.length / paths.length
  const label: FitLabel = share >= FIT_SHARE ? 'Healthy' : found.length ? 'Needs attention' : 'Risk'
  return { label, findings }
}

// ---------------------------------------------------------------- the check

export function skillCheck(input: SkillCheckInput): SkillCheck {
  if (input.file === null) {
    const where = input.tried?.length ? `Looked in ${input.tried.join(', ')}.` : 'There was no folder to look in.'
    const unknown = { level: 'info' as const, text: `SKILL.md could not be found or read. ${where}` }
    return {
      health: { label: 'Unknown', findings: [unknown] },
      scope: { label: 'Unknown', findings: [unknown] },
      fit: { label: 'Unknown', findings: [{ level: 'info', text: 'Not checked: the file could not be read.' }] },
      tips: [],
      description: null,
      details: null,
      note: NOTE,
    }
  }
  const text = input.file.text
  const front = frontmatter(text)
  const body = front ? text.split(/\r?\n/).slice(front.bodyStart).join('\n').trim() : text.trim()
  const refs = skillRefs(text)
  const healthFindings = healthOf(input, text, front, body, refs)
  const health: HealthLabel = healthFindings.some(f => f.level === 'risk') ? 'Risk' : healthFindings.some(f => f.level === 'attention') ? 'Needs attention' : 'Healthy'
  const scope = scopeOf(input, text, front, refs)
  const fit = fitOf(input, scope.label, refs)

  const tips = tipsOf(front, body, scope, [...healthFindings, ...fit.findings])
  const details = [
    input.shownPath ?? input.file.path,
    `~${Math.round(body.length / 4).toLocaleString('en-US')} tokens when loaded`,
    ...(input.listingTokens ? [`listing ~${input.listingTokens.toLocaleString('en-US')} tokens every session`] : []),
  ].join(' · ')
  return { health: { label: health, findings: healthFindings }, scope, fit, tips, description: front?.fields.description || null, details, note: NOTE }
}

// ---------------------------------------------------------------- tips

/** A description that asks to be loaded for nearly everything. */
const BROAD = /\b(?:every|any|all)\s+(?:request|task|time|prompt|change)s?\b|\balways\s+use\b/i
/** It stops and waits for the person. */
const PAUSES = /\bAskUserQuestion\b|\bwait (?:for|until) (?:the user|their|your)\b|\bstop (?:for|and ask)\b/i
/** The first command it writes out in a code span, to try once before relying on it. */
const COMMAND = /`((?:node|npm|npx|pnpm|yarn|bun|python3?|pip|uv|git|gh|make|cargo|go|dotnet|docker)\b[^`\n]*)`/

/** A command longer than this is cut in a tip, with "…". */
const CMD_CHARS = 40

/**
 * Tips on getting more out of the skill: when to use it, what to check before
 * relying on it, what to adapt. Verified issues (a finding's fix) come first;
 * recommendations only when the text gives a reason for them. Fewer than three
 * when there aren't three useful ones; never facts about the file (its path,
 * size, cost), which the drawer shows elsewhere.
 */
function tipsOf(front: Front, body: string, scope: Rating<ScopeLabel>, findings: Finding[]): Tip[] {
  const issues: Tip[] = findings
    .filter(f => f.todo && (f.level === 'risk' || f.level === 'attention'))
    .sort((a, b) => (a.level === 'risk' ? 0 : 1) - (b.level === 'risk' ? 0 : 1))
    .map((f): Tip => ({ kind: 'issue', text: f.todo! }))
    // A short description and one that doesn't say when are one fix: keep the first.
    .filter((t, i, all) => !/description/i.test(t.text) || all.findIndex(x => /description/i.test(x.text)) === i)
  const advice: string[] = []
  const desc = front?.fields.description ?? ''
  // When to use it.
  if (BROAD.test(desc)) advice.push('Its description asks to load it for nearly every request. If quick questions don’t need it, narrow the description so its body loads only when it helps.')
  if (PAUSES.test(body)) advice.push('It stops to ask you before going on. Use it when you want to review each step; for a quick change, say so up front so it doesn’t slow you down.')
  // What to check before relying on it.
  const cmd = COMMAND.exec(body)?.[1]?.trim()
  if (cmd) {
    const shown = cmd.length <= CMD_CHARS ? cmd : `${cmd.slice(0, CMD_CHARS - 1).trimEnd()}…`
    advice.push(`Before relying on it here, run \`${shown}\` once yourself to check it works in this project.`)
  }
  if (scope.label === 'Tool-specific') {
    const tool = TOOL_WORDS.exec(`${front?.fields.name ?? ''} ${desc}`)?.[1]
    if (tool) advice.push(`It depends on ${tool}: check that it’s installed or connected here before counting on it.`)
  }
  const recs: Tip[] = advice.map(text => ({ kind: 'recommendation', text }))
  // At most two fixes, so a recommendation still has room.
  const seen = new Set<string>()
  return [...issues.slice(0, 2), ...recs].filter(t => !seen.has(t.text) && seen.add(t.text)).slice(0, MAX_TIPS)
}
