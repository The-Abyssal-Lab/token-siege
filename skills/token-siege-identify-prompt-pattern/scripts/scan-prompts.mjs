#!/usr/bin/env node
// Summarises the user's latest prompts and what each one cost, from the session
// transcripts Claude Code keeps on disk. Read-only: writes no file, sends nothing.
//
//   node scan-prompts.mjs [--limit 30] [--session <id>] [--all] [--dir <transcript folder>]
//
// Default: the latest 30 prompts over every session of the current project.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'

// Runs of these skills are not prompting habits: a reprompt's draft is rough on purpose.
const SKIPPED_SKILLS = ['token-siege-identify-prompt-pattern', 'token-siege-reprompt']
const TEXT_MAX = 280 // characters of each prompt shown
const BIG_RESULT = 20_000 // characters in one tool result, about 5k tokens
const IMAGE = /.(png|jpe?g|gif|webp)$/i // previews are redrawn by scripts, so reading one again is normal
const REBUILD_MIN = 20_000 // cache tokens written again before it counts as a rebuild

// Price of each kind of token next to one plain input token. Prices differ by
// model but these ratios are the usual ones, so "cost" compares prompts; it is not money.
const WEIGHT = { input: 1, write5m: 1.25, write1h: 2, read: 0.1, output: 5 }

// ---------- arguments ----------

function fail(message) {
  console.error(message)
  process.exit(1)
}

const opts = { limit: 30, session: null, all: false, dir: null }
const argv = process.argv.slice(2)
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i]
  if (arg === '--all') opts.all = true
  else if (arg === '--limit' || arg === '--session' || arg === '--dir') {
    const value = argv[++i]
    if (!value) fail(`${arg} needs a value`)
    opts[arg.slice(2)] = value
  } else fail(`Unknown option: ${arg}`)
}
opts.limit = Number(opts.limit)
if (!Number.isInteger(opts.limit) || opts.limit < 1) fail('--limit must be a whole number above 0')

// ---------- which transcripts ----------

const root = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects')

function folders() {
  if (opts.dir) return [opts.dir]
  if (opts.all) {
    if (!existsSync(root)) return []
    return readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => join(root, d.name))
  }
  return [join(root, process.cwd().replace(/[^a-zA-Z0-9]/g, '-'))]
}

const dirs = folders()
if (!opts.all && !existsSync(dirs[0])) {
  fail(`No transcripts at ${dirs[0]}\nRun this from the project's folder, or pass --dir or --all.`)
}

const files = dirs
  .flatMap(dir => readdirSync(dir).filter(f => f.endsWith('.jsonl')).map(f => join(dir, f)))
  .filter(f => !opts.session || basename(f).startsWith(opts.session))
  .map(path => ({ path, mtime: statSync(path).mtimeMs }))
  .sort((a, b) => b.mtime - a.mtime)

// ---------- reading one transcript ----------

function* lines(path) {
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line) continue
    try {
      yield JSON.parse(line)
    } catch {
      // a half-written last line of a live session
    }
  }
}

const blocks = content =>
  typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : []

/** What the user typed, or null when the line is not a prompt of theirs. */
function promptOf(entry) {
  let content
  if (entry.type === 'user') {
    if (entry.isMeta || entry.isCompactSummary || entry.isSidechain) return null
    if (entry.origin && entry.origin.kind !== 'human') return null
    content = blocks(entry.message?.content)
    if (content.some(b => b.type === 'tool_result')) return null
  } else if (entry.type === 'attachment' && entry.attachment?.type === 'queued_command') {
    // typed while Claude was still working
    const { attachment } = entry
    if (attachment.isMeta || (attachment.origin && attachment.origin.kind !== 'human')) return null
    if (attachment.commandMode && attachment.commandMode !== 'prompt') return null
    content = blocks(attachment.prompt)
  } else return null

  let text = content.filter(b => b.type === 'text').map(b => b.text).join('\n')
  const command = /<command-name>(.*?)<\/command-name>/s.exec(text)
  if (command) {
    const args = /<command-args>(.*?)<\/command-args>/s.exec(text)
    text = `${command[1].trim()} ${args ? args[1].trim() : ''}`.trim()
  }
  text = text.replace(/<system-reminder>.*?<\/system-reminder>/gs, '').trim()
  if (/^<(local-command|bash-|task-notification)/.test(text)) return null
  if (text.startsWith('[Request interrupted')) return { interrupted: true }
  const images = content.filter(b => b.type === 'image').length
  if (!text && !images) return null
  return { text, images }
}

function usageOf(u) {
  const write = u.cache_creation_input_tokens ?? 0
  const write1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0
  return {
    input: u.input_tokens ?? 0,
    write5m: write - write1h,
    write1h,
    read: u.cache_read_input_tokens ?? 0,
    output: u.output_tokens ?? 0,
  }
}

const costOf = u => Object.entries(WEIGHT).reduce((sum, [kind, w]) => sum + u[kind] * w, 0)
const contextOf = u => u.input + u.write5m + u.write1h + u.read

const resultSize = block =>
  blocks(block.content).reduce((n, b) => n + (b.type === 'text' ? (b.text ?? '').length : 0), 0)

const seenRequests = new Set() // a forked session repeats its parent's requests

function readSession(path) {
  const prompts = []
  const requests = new Map()
  const tools = new Map() // tool_use id -> { name, target }
  const reads = new Set() // reads whose file has not changed since
  let current = null
  let lastTime = null
  let compacted = false

  for (const entry of lines(path)) {
    if (entry.type === 'system' && entry.subtype === 'compact_boundary') {
      compacted = true
      reads.clear()
    }
    const time = entry.timestamp ? Date.parse(entry.timestamp) : null

    const prompt = promptOf(entry)
    if (prompt?.interrupted) {
      if (current) current.interrupted = true
    } else if (prompt) {
      current = {
        ...prompt,
        session: basename(path, '.jsonl'),
        time,
        idleMin: lastTime && time ? Math.round((time - lastTime) / 60_000) : null,
        nth: prompts.length + 1,
        requests: [],
        toolCalls: 0,
        errors: 0,
        rereads: new Map(),
        big: [],
        subagentCost: 0,
        interrupted: false,
      }
      prompts.push(current)
    }

    if (entry.type === 'assistant' && entry.message?.usage && entry.message.model !== '<synthetic>') {
      const id = entry.requestId ?? entry.message.id
      let request = requests.get(id)
      // One request is written as one line per block, all with the same usage.
      if (!request && !seenRequests.has(id)) {
        seenRequests.add(id)
        request = { afterCompact: compacted, time }
        compacted = false
        requests.set(id, request)
        current?.requests.push(request)
      }
      if (request) request.usage = usageOf(entry.message.usage)
      for (const block of blocks(entry.message.content)) {
        if (block.type !== 'tool_use') continue
        const input = block.input ?? {}
        const target = input.file_path ?? input.command ?? input.pattern ?? input.url ?? input.skill ?? ''
        tools.set(block.id, { name: block.name, target: String(target) })
        if (current) current.toolCalls++
        if (block.name === 'Read' && !IMAGE.test(input.file_path)) {
          const key = JSON.stringify([input.file_path, input.offset, input.limit, input.pages])
          if (reads.has(key) && current) {
            current.rereads.set(input.file_path, (current.rereads.get(input.file_path) ?? 0) + 1)
          }
          reads.add(key)
        } else if (input.file_path) {
          for (const key of reads) if (JSON.parse(key)[0] === input.file_path) reads.delete(key)
        }
      }
    }

    if (entry.type === 'user' && current) {
      for (const block of blocks(entry.message?.content)) {
        if (block.type !== 'tool_result') continue
        if (block.is_error) current.errors++
        const size = resultSize(block)
        if (size >= BIG_RESULT) current.big.push({ ...(tools.get(block.tool_use_id) ?? { name: '?', target: '' }), size })
      }
    }
    if (time && (entry.type === 'user' || entry.type === 'assistant')) lastTime = time
  }

  addSubagents(path, prompts)
  addRebuilds(prompts)
  // Leave out prompts that never reached the model, and runs of the prompt skills.
  return prompts.filter(p => p.requests.length > 0 && !(p.text.startsWith('/') && SKIPPED_SKILLS.some(s => p.text.includes(s))))
}

/** Subagents keep their own transcripts: charge each request to the prompt running at that time. */
function addSubagents(path, prompts) {
  const dir = join(path.replace(/\.jsonl$/, ''), 'subagents')
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir, { recursive: true })) {
    if (!String(name).endsWith('.jsonl')) continue
    const usage = new Map()
    for (const entry of lines(join(dir, String(name)))) {
      if (entry.type !== 'assistant' || !entry.message?.usage || entry.message.model === '<synthetic>') continue
      usage.set(entry.requestId ?? entry.message.id, { time: Date.parse(entry.timestamp), usage: usageOf(entry.message.usage) })
    }
    for (const [id, { time, usage: u }] of usage) {
      if (seenRequests.has(id)) continue
      seenRequests.add(id)
      const owner = prompts.findLast(p => p.time <= time)
      if (owner) owner.subagentCost += costOf(u)
    }
  }
}

/** A rebuild: context that was already cached had to be written to the cache again. */
function addRebuilds(prompts) {
  let before = 0
  let lastTime = null
  for (const prompt of prompts) {
    prompt.rebuilds = []
    for (const { usage, afterCompact, time } of prompt.requests) {
      const lost = Math.min(before - usage.read, usage.write5m + usage.write1h)
      if (!afterCompact && lost >= REBUILD_MIN) {
        prompt.rebuilds.push({ lost, pause: Math.round((time - lastTime) / 60_000) })
      }
      before = contextOf(usage)
      lastTime = time
    }
  }
}

// ---------- collect the latest prompts ----------

let found = []
for (const { path, mtime } of files) {
  // Files are newest first: stop once nothing older can still make the list.
  if (found.length >= opts.limit && found[opts.limit - 1].time > mtime) break
  found = [...found, ...readSession(path)].sort((a, b) => b.time - a.time)
}
const prompts = found.slice(0, opts.limit).reverse()
if (prompts.length === 0) fail('No prompts found.')

// ---------- print ----------

const k = n => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)))
const clip = (text, max) => {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max)}…` : flat
}

for (const p of prompts) {
  p.total = { input: 0, write5m: 0, write1h: 0, read: 0, output: 0 }
  for (const { usage } of p.requests) for (const kind in p.total) p.total[kind] += usage[kind]
  p.cost = costOf(p.total) + p.subagentCost
}
const all = prompts.reduce((sum, p) => sum + p.cost, 0)
const sum = kind => prompts.reduce((n, p) => n + p.total[kind] * WEIGHT[kind], 0)
const share = n => (n > 0 && n / all < 0.01 ? '<1%' : `${Math.round((n / all) * 100)}%`)

console.log(`${prompts.length} prompts, ${new Set(prompts.map(p => p.session)).size} sessions, ` +
  `${new Date(prompts[0].time).toISOString().slice(0, 10)} to ${new Date(prompts.at(-1).time).toISOString().slice(0, 10)}`)
console.log(`cost ${k(all)} (in plain-input-token equivalents: cache read x0.1, cache write x1.25 or x2, output x5)`)
console.log(`  re-reading the conversation ${share(sum('read'))}, cache writes ${share(sum('write5m') + sum('write1h'))}, ` +
  `output ${share(sum('output'))}, new input ${share(sum('input'))}, subagents ${share(prompts.reduce((n, p) => n + p.subagentCost, 0))}`)

prompts.forEach((p, i) => {
  const first = contextOf(p.requests[0].usage)
  const last = contextOf(p.requests.at(-1).usage)
  console.log(`\n#${i + 1} session ${p.session.slice(0, 8)} prompt ${p.nth}, ${new Date(p.time).toISOString().slice(0, 16).replace('T', ' ')}` +
    `${p.idleMin === null ? '' : `, ${p.idleMin} min after the last activity`}`)
  console.log(`  "${clip(p.text, TEXT_MAX)}" (${p.text.length} chars${p.images ? `, ${p.images} images` : ''})`)
  console.log(`  cost ${k(p.cost)} (${share(p.cost)}), ${p.requests.length} requests, ${p.toolCalls} tool calls, ` +
    `context ${k(first)} -> ${k(last)}, output ${k(p.total.output)}`)
  const signs = []
  if (p.requests.some(r => r.afterCompact)) signs.push('the conversation was compacted (shortened to a summary) here')
  for (const r of p.rebuilds) signs.push(`cache rebuilt: ${k(r.lost)} tokens, ${r.pause} min after the previous request`)
  if (p.subagentCost) signs.push(`subagents: cost ${k(p.subagentCost)}`)
  if (p.interrupted) signs.push('interrupted by the user')
  if (p.errors) signs.push(`${p.errors} failed tool calls`)
  if (p.rereads.size) {
    signs.push(`read again with no edit seen in between: ${[...p.rereads].map(([f, n]) => `${basename(f)} x${n}`).slice(0, 5).join(', ')}`)
  }
  if (p.big.length) {
    const top = p.big.sort((a, b) => b.size - a.size).slice(0, 3)
    signs.push(`${p.big.length} big tool results: ${top.map(b => `${b.name} ${clip(b.target, 60)} (~${k(b.size / 4)} tokens)`).join('; ')}`)
  }
  for (const sign of signs) console.log(`  ! ${sign}`)
})
