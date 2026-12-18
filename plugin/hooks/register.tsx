// token-siege: your Claude usage as a pixel-art tower-defense game.
//
// The tower is your 5-hour window. Each prompt, once its work is done
// (subagents included), hits it for the prompt's real tokens (uncached input
// + output + cache writes); cache reads are what the shield blocked. The
// context's fill rots the sky. See README.md. The v1 monsters and panes are
// kept in reference/v1.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, HookFor, MatchedHook, Register } from 'claude-code'

import type {
  BackgroundTask,
  Blow,
  Chronicle,
  Ctx,
  Learn,
  Life,
  LogAttack,
  PatternsAi,
  Rate,
  RepromptAi,
  Shield,
  SkillAi,
  Totals,
  Trail,
  WhyAi,
} from '../types'

import { endedIn, settled, taskStarted, withoutTasks, withTask } from './background'
import { battleLogPane, LOG_BLOWS } from './battle-log'
import { BLOW_GRACE_MS, BLOW_MS, isBlowShown } from './blow'
import { BLANK, NO_HOVER, PANEL_BG, TILE_H, TILE_W, tileSvg } from './buttons'
import { type Achievement, type AchievementId, cleanStreak, earn, metNow, noteWindow, windowHeld } from './achievements'
import { addBlow, addKnockout, chronicleView, emptyChronicle, isChronicle, markPatterns, projectName, STORE_CHRONICLE } from './chronicle'
import { chroniclePane } from './chronicle-pane'
import { forecastOf, isSameOutlook, type Outlook, outlookOf, weekOf } from './forecast'
import { fmtClock, fmtTok } from './format'
import { monsterAlt, monsterFor } from './monsters'
import { damageOf, hpOf, isPromptHeld, isWindowReset, learnFrom, lifeAfter } from './rate'
import { cracksOf, rotStage, rotSuggestion } from './rot'
import { bustAt, isHolding, SHIELD_STEPS, shieldSteps, stepMs, ttlOfRequest, warmVerdict } from './shield'
import {
  AI_MAX_TOKENS,
  AI_MODEL,
  AI_SYSTEM,
  aiEstimate,
  aiPrompt,
  type AiRead,
  isPromptStat,
  type Plan,
  preparePlan,
  type PromptStat,
  pushHistory,
  statOf,
} from './preflight'
import {
  ASK_WAIT_MS,
  draftOf,
  heldNote,
  isFollowUp,
  keptText,
  parseReprompt,
  REPROMPT_SYSTEM,
  repromptMaxTokens,
  repromptPrompt,
  roughOf,
  sendQuestion,
} from './reprompt'
import { HIT_AT_MS, hitClip, STORE_SOUND } from './sound'
import { statusLine } from './status'
import { barsAlt, barsLayerSvg, hitAlt, hitSvg, scenerySvg, stripAlt, stripSvg } from './strip'
import { reserveOf, rotOf, wardOf } from './towerlog'
import { addSkill, addTool, blockedTokens, newTrail, realTokens } from './trail'
import { inventoryPane, koPane, NARROW_COLUMNS, PANE_BG, towerLogPane } from './views'
import {
  DEV_SKILLS,
  type Inventory,
  type InventoryItem,
  inventoryOf,
  isInside,
  itemKey,
  type ListedSkill,
  shownPath,
  type SkillFile,
  skillFileCandidates,
  type SkillPlaces,
  usedSkills,
} from './inventory'
import { type Exists, type SkillCheck, skillCheck, skillRefs } from './skill-check'
import { loadoutOf, moreLines } from './advice'
import { LOG_AI_MODEL, LOG_AI_SYSTEM, parseWhy, WHY_MAX_TOKENS, whyPrompt } from './log-ai'
import { parsePatterns, PATTERNS_MAX_TOKENS, PATTERNS_MIN_BLOWS, PATTERNS_SYSTEM, patternsPrompt } from './log-patterns'
import { parseSkillTips, SKILL_AI_MAX_TOKENS, SKILL_AI_MODEL, SKILL_AI_SYSTEM, skillAiEstimate, skillAiPrompt } from './skill-ai'
import { includesOf, type MemoryDoc, rulesCheck, type RulesCheck } from './rules'

type $ = EngineInterface

// The session values the strip, the status line and the panes draw from,
// all declared here: the engine's load scan only accepts a read of an atom
// made in the same file. Change a shape tag when its value's fields change:
// it declines what an earlier version stored.
const rateA = atom({ plugin: 'token-siege', key: 'rate' } as const, null as Rate | null, { shape: 'rate-1' })
const contextA = atom({ plugin: 'token-siege', key: 'context' } as const, { compactions: 0 } as Ctx, { shape: 'ctx-1' })
const shieldA = atom({ plugin: 'token-siege', key: 'shield' } as const, null as Shield | null, { shape: 'shield-1' })
const shieldStepA = atom({ plugin: 'token-siege', key: 'shieldStep' } as const, 0)
// Shape 2: a blow no longer carries a monster or armor (v1 did).
const blowA = atom({ plugin: 'token-siege', key: 'blow' } as const, null as Blow | null, { shape: 'blow-2' })
const blowsA = atom({ plugin: 'token-siege', key: 'blows' } as const, [] as Blow[], { shape: 'blows-2' })
const totalsA = atom({ plugin: 'token-siege', key: 'totals' } as const, { prompts: 0, real: 0, blocked: 0 } as Totals, {
  shape: 'totals-1',
})
/** The 7-day window, when the API reports one, and what the strip draws from it and the forecast. */
const weekA = atom({ plugin: 'token-siege', key: 'week' } as const, null as Rate | null, { shape: 'rate-1' })
/** The hit sounds are on (toggleSound writes it, with the store). */
const soundA = atom({ plugin: 'token-siege', key: 'isSoundOn' } as const, false)
/** The Chronicle, in the session (the panes redraw from it); changeChronicle also keeps it in $.store. */
const chronicleA = atom({ plugin: 'token-siege', key: 'chronicle' } as const, emptyChronicle(), { shape: 'chronicle-1' })
const outlookA = atom({ plugin: 'token-siege', key: 'outlook' } as const, {} as Outlook, { shape: 'outlook-1' })
const learnA = atom({ plugin: 'token-siege', key: 'learn' } as const, { tokens: 0, percent: 0 } as Learn, { shape: 'learn-1' })
// Shape 2: the potion mode is gone, so a stored one is declined.
const lifeA = atom({ plugin: 'token-siege', key: 'life' } as const, { mode: 'alive' } as Life, { shape: 'life-2' })
const busyA = atom({ plugin: 'token-siege', key: 'isBusy' } as const, false)
const stripClosedA = atom({ plugin: 'token-siege', key: 'isStripClosed' } as const, false)
// The Tower sheet's own values, written by its buttons.
const clearAskA = atom({ plugin: 'token-siege', key: 'isClearAsked' } as const, false)
const planA = atom({ plugin: 'token-siege', key: 'plan' } as const, null as Plan | null, { shape: 'plan-1' })
const aiReadA = atom({ plugin: 'token-siege', key: 'aiRead' } as const, null as AiRead | null, { shape: 'ai-1' })
/** The Inventory drawer's skill, "source/name"; null when it is closed. */
const openSkillA = atom({ plugin: 'token-siege', key: 'openSkill' } as const, null as string | null)
/** The Battle log's blow whose details are open; null when none is. */
const openBlowA = atom({ plugin: 'token-siege', key: 'openBlow' } as const, null as string | null)
/** Whose monster attacks in the Battle log, once: a blow's, or the newest's when its id is null. */
const logAttackA = atom({ plugin: 'token-siege', key: 'logAttack' } as const, { id: null, play: 0 } as LogAttack, { shape: 'log-attack-1' })
/** The background tasks running now, oldest first (background.ts). */
const backgroundA = atom({ plugin: 'token-siege', key: 'background' } as const, [] as BackgroundTask[], { shape: 'background-1' })
/** The Battle log's AI answers, by blow id: WHY? and "Re-prompt it". */
const whyAiA = atom({ plugin: 'token-siege', key: 'whyAi' } as const, {} as Record<string, WhyAi>, { shape: 'why-ai-2' })
const repromptAiA = atom({ plugin: 'token-siege', key: 'repromptAi' } as const, {} as Record<string, RepromptAi>, { shape: 'reprompt-ai-1' })
/** The Battle log's "Find my patterns" answer. */
const patternsAiA = atom({ plugin: 'token-siege', key: 'patternsAi' } as const, null as PatternsAi | null, { shape: 'patterns-ai-1' })
/** The drawer's "More tips with Haiku", for the skill it names. */
const skillAiA = atom({ plugin: 'token-siege', key: 'skillAi' } as const, null as SkillAi | null, { shape: 'skill-ai-2' })

/** $.store key: tokens per 1% learned, which outlives the session. */
const STORE_LEARN = 'token-siege.learn'

/** The prompt being fought: everything until its main turn and its agents are done. */
type Current = {
  id: string
  text: string
  startedAt: number
  trail: Trail
  real: number
  blocked: number
  agentIds: Set<string>
  hpBefore?: number
  percentBefore?: number
  /** How long the main turn took, as the engine reports it at its end. */
  durationMs?: number
  /** The main loop's model, from its first request. */
  model?: string
  isMainDone: boolean
}

/** In the Battle log, one blow's monster attacks once; the newest's when `id` is null. */
async function logAttack($: $, id: string | null): Promise<void> {
  await update($, logAttackA, a => ({ id, play: a.play + 1 }))
}

function fiveHour(rateLimits: readonly { kind: string; percentUsed: number; resetsAt?: string }[]): Rate | null {
  const w = rateLimits.find(r => r.kind === 'five_hour')
  return w ? { percent: w.percentUsed, resetsAt: w.resetsAt } : null
}

function isLearn(v: unknown): v is Learn {
  return typeof v === 'object' && v !== null && typeof (v as Learn).tokens === 'number' && typeof (v as Learn).percent === 'number'
}

// The fight in progress lives in the module: a reload starts it over, which
// only loses the blow of a prompt that was running at that moment.
let current: Current | null = null
const openAgents = new Set<string>()
let seq = 0
/** The blow now playing's two layers (the hit and its monster), drawn once. */
let frozen: { id: string; hit: string; hitAlt: string; monster: string; monsterAlt: string } | null = null

/** The `claudeConfigDir` option (plugin.json's userConfig), when set: your own Claude folder. */
let configDirOption: string | null = null

// ---------------------------------------------------------------- the panes and their buttons

/** The stored Chronicle, or an empty one. */
async function readChronicle($: $): Promise<Chronicle> {
  const stored = await $.store.get(STORE_CHRONICLE).catch(() => undefined)
  return isChronicle(stored) ? stored : emptyChronicle()
}

/** Changes the Chronicle, in the session and in the store; a change that returns it as it was writes nothing. */
async function changeChronicle($: $, change: (c: Chronicle) => Chronicle): Promise<Chronicle> {
  const had = await readChronicle($)
  const next = change(had)
  if (next === had) return had
  await $.store.set(STORE_CHRONICLE, next)
  await update($, chronicleA, () => next)
  return next
}

async function toggleSound($: $): Promise<void> {
  const next = !(await read($, soundA))
  await update($, soundA, () => next)
  await $.store.set(STORE_SOUND, next)
  $.ui.toast(next ? '🔊 Hit sounds on.' : '🔇 Hit sounds off.')
}

/** $.store key: the last prompts' numbers (never their text), which outlive the session. */
const STORE_HISTORY = 'token-siege.history'

/** The prompt history kept across sessions; anything stored that doesn't fit is dropped. */
async function readHistory($: $): Promise<PromptStat[]> {
  const stored = await $.store.get(STORE_HISTORY).catch(() => undefined)
  return Array.isArray(stored) ? stored.filter(isPromptStat) : []
}

const PANES = {
  tower: { id: 'ts-tower', title: 'Tower' },
  inventory: { id: 'ts-inventory', title: 'Inventory' },
  log: { id: 'ts-battle-log', title: 'Battle log' },
  chronicle: { id: 'ts-chronicle', title: 'Chronicle' },
  ko: { id: 'ts-ko', title: 'Knocked out' },
} as const

/** The tiny prompt a warm-up sends: it reads the cache, which renews it. */
const WARM_PROMPT = 'reply with only ok'

/** Opens a pane in the side panel, or closes it when it is already shown: the strip's TOWER, ITEMS and LOG toggle. `beforeOpen` runs only when it opens. */
async function togglePane($: $, pane: { id: string; title: string }, beforeOpen?: () => Promise<void>): Promise<void> {
  const open = await $.ui.panes()
  if (open.some(p => p.id === pane.id && p.isShown)) {
    await $.ui.close({ id: pane.id })
    return
  }
  await beforeOpen?.()
  await $.ui.open({ id: pane.id, title: pane.title, backgroundColor: PANE_BG })
}

async function openPane($: $, pane: { id: string; title: string }): Promise<void> {
  await $.ui.open({ id: pane.id, title: pane.title, backgroundColor: PANE_BG })
}

async function rest($: $): Promise<void> {
  await update($, lifeA, () => ({ mode: 'resting' }))
  await $.ui.close({ id: PANES.ko.id })
}

/** True, with a toast, while Claude is working: the buttons wait for an idle session. */
async function isBusy($: $, what: string): Promise<boolean> {
  if (!(await read($, busyA))) return false
  $.ui.toast(`${what} waits: Claude is still working on a prompt.`)
  return true
}

/**
 * Warm up: a tiny prompt that reads the cache and so renews it. Refused when
 * the cache is already cold (it would only write it again); otherwise sent,
 * worth it or not, with the verdict's reason in the toast.
 */
async function warmUp($: $): Promise<void> {
  if (await isBusy($, 'Warm up')) return
  const shield = await read($, shieldA)
  const now = await $.clock.now()
  const verdict = warmVerdict(shield, now, (await read($, contextA)).tokens)
  if (!isHolding(shield, now)) {
    $.ui.toast(`Nothing to warm: ${verdict.why}`)
    return
  }
  $.ui.toast(`Warming up (${verdict.label.toLowerCase()}): ${verdict.why}`)
  await $.prompt.submit({ text: WARM_PROMPT })
}

/**
 * Prepare for attack: a Battle plan from what the game already tracks, made
 * here, with no AI and no tokens (preflight.ts). It stays under the tower
 * until the next press.
 */
async function prepare($: $): Promise<void> {
  const history = await readHistory($)
  const plan = preparePlan({
    ctx: await read($, contextA),
    shield: await read($, shieldA),
    rate: await read($, rateA),
    history,
    now: await $.clock.now(),
    rules: await checkRules($),
  })
  // The sharper advice, from the same breakdown (local, no tokens) and the number-only history.
  const breakdown = (await $.session.usage({ breakdown: 'summary' }).catch(() => null))?.context.breakdown
  const loadout = breakdown ? loadoutOf(breakdown) : null
  const more = moreLines({ loadout, history })
  await update($, planA, () => ({ ...plan, ...(more.length > 0 ? { more } : {}), ...(loadout ? { loadout } : {}) }))
  // A new plan: an AI read of the old one no longer applies.
  await update($, aiReadA, () => null)
}

/**
 * The rules check: the instruction files the context carries with every
 * prompt (the context breakdown, counted locally: no tokens), each read, and
 * each @include looked up. Read-only. Null when the breakdown can't be had.
 */
async function checkRules($: $): Promise<RulesCheck | null> {
  const usage = await $.session.usage({ breakdown: 'summary' }).catch(() => null)
  const files = usage?.context.breakdown?.memoryFiles
  if (!files) return null
  const docs = await Promise.all(
    files.map(async (f): Promise<MemoryDoc> => {
      const text = await $.fs.read(f.path).then(t => (typeof t === 'string' ? t : null), () => null)
      const dir = f.path.replace(/[\\/][^\\/]*$/, '')
      // A ~ include is the home folder's, which a plugin can't place: not checked.
      const wanted = text === null ? [] : includesOf(text).filter(inc => !inc.startsWith('~'))
      const found = await Promise.all(
        wanted.map(inc => $.fs.stat(/^([a-z]:)?[\\/]/i.test(inc) ? inc : `${dir}/${inc}`).then(s => s.kind === 'file', () => false)),
      )
      return { path: f.path, type: f.type, tokens: f.tokens, text, brokenIncludes: wanted.filter((_, i) => !found[i]) }
    }),
  )
  return rulesCheck(docs)
}

/**
 * Deeper read with AI, first press: nothing is sent yet. The sheet shows that
 * it uses AI, roughly how many tokens, and what it sends; Run it / Cancel.
 */
async function askAi($: $): Promise<void> {
  const plan = await read($, planA)
  if (plan === null) return
  const history = await readHistory($)
  await update($, aiReadA, (): AiRead => ({ state: 'asked', estimate: aiEstimate(aiPrompt(history, plan)), sample: history.length }))
}

async function cancelAi($: $): Promise<void> {
  await update($, aiReadA, () => null)
}

/** Run it: one Haiku completion over the numbers and the plan; the answer shows what it really used. */
async function runAi($: $): Promise<void> {
  const plan = await read($, planA)
  if (plan === null || (await read($, aiReadA))?.state === 'running') return
  await update($, aiReadA, () => ({ state: 'running' }))
  const r = await $.model.complete({
      model: AI_MODEL,
      system: AI_SYSTEM,
      prompt: aiPrompt(await readHistory($), plan),
      maxTokens: AI_MAX_TOKENS,
      effort: 'low',
      timeoutMs: 30_000,
    })
    .catch((err: unknown) => ({ isAnswered: false as const, reason: String(err) }))
  const at = await $.clock.now()
  await update($, aiReadA, (): AiRead =>
    r.isAnswered
      ? { state: 'answered', text: r.text.trim(), used: realTokens(r.usage), at }
      : { state: 'failed', why: `No answer from the AI (${r.reason}); nothing more was spent.` },
  )
}

// ---------------------------------------------------------------- skill drawer: more tips with Haiku

/** The prompt for a skill: its SKILL.md, the project's name and top-level names. Null when the file can't be read. */
async function skillAiPromptFor($: $, item: InventoryItem): Promise<string | null> {
  const places = await skillPlaces($)
  const file = await readSkillFile($, item, places)
  if (file.path === null) return null
  const root = places.root
  const names =
    root === null ? [] : await $.fs.list(root).then(es => es.filter(e => !e.name.startsWith('.') || e.name === '.claude').map(e => (e.kind === 'dir' ? `${e.name}/` : e.name)), () => [])
  const projectName = root === null ? null : (root.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? null)
  return skillAiPrompt({ name: item.name, text: file.text, projectName, names })
}

/** About how many tokens the button's run uses, for its label. Null when the SKILL.md can't be read. */
async function skillAiEstimateFor($: $, item: InventoryItem): Promise<number | null> {
  const prompt = await skillAiPromptFor($, item)
  return prompt === null ? null : skillAiEstimate(prompt)
}

async function cancelSkillAi($: $): Promise<void> {
  await update($, skillAiA, () => null)
}

/** One press runs it: one Haiku completion over the skill; the answer shows what it really used. */
async function runSkillAi($: $, item: InventoryItem): Promise<void> {
  const key = itemKey(item)
  if ((await read($, skillAiA))?.state === 'running') return
  const prompt = await skillAiPromptFor($, item)
  if (prompt === null) {
    await update($, skillAiA, (): SkillAi => ({ key, state: 'failed', why: 'Its SKILL.md could not be read, so nothing was sent.' }))
    return
  }
  await update($, skillAiA, (): SkillAi => ({ key, state: 'running' }))
  const r = await $.model.complete({ model: SKILL_AI_MODEL, system: SKILL_AI_SYSTEM, prompt, maxTokens: SKILL_AI_MAX_TOKENS, effort: 'low', timeoutMs: 30_000 })
    .catch((err: unknown) => ({ isAnswered: false as const, reason: String(err) }))
  const at = await $.clock.now()
  const tips = r.isAnswered ? parseSkillTips(r.text) : []
  await update($, skillAiA, (): SkillAi =>
    r.isAnswered && tips.length
      ? { key, state: 'answered', tips, used: realTokens(r.usage), at }
      : { key, state: 'failed', why: r.isAnswered ? 'The AI gave no tips for this skill.' : `No answer from the AI (${r.reason}); nothing more was spent.` },
  )
}

// ---------------------------------------------------------------- battle log: the AI questions

/** One question to the AI about a blow. */
function askLogAi($: $, system: string, prompt: string, maxTokens: number) {
  return $.model.complete({ model: LOG_AI_MODEL, system, prompt, maxTokens, effort: 'low', timeoutMs: 45_000 })
    .catch((err: unknown) => ({ isAnswered: false as const, reason: String(err) }))
}

/** WHY?: asks at once, since its button says the cost. An answer, or a question under way, is never asked again. */
async function askWhy($: $, blow: Blow): Promise<void> {
  let isMine = false
  await update($, whyAiA, all => {
    isMine = all[blow.id] === undefined || all[blow.id]!.state === 'failed'
    return isMine ? { ...all, [blow.id]: { state: 'running' } as WhyAi } : all
  })
  if (!isMine) return
  const r = await askLogAi($, LOG_AI_SYSTEM, whyPrompt(blow), WHY_MAX_TOKENS)
  const said = r.isAnswered ? parseWhy(r.text) : {}
  const answer: WhyAi = !r.isAnswered
    ? { state: 'failed', why: `No answer from the AI (${r.reason}).` }
    : said.like || said.why || said.tip
      ? { state: 'answered', ...said, used: realTokens(r.usage) }
      : { state: 'failed', why: 'The AI gave an empty answer.' }
  // Gone while it ran (/clear emptied the log): its answer has no blow to show on.
  await update($, whyAiA, all => (all[blow.id]?.state === 'running' ? { ...all, [blow.id]: answer } : all))
}

/** "Re-prompt it": asks at once, as WHY? does; an answer hidden before is shown again, free. */
async function askReprompt($: $, blow: Blow): Promise<void> {
  const draft = draftOf(blow)
  if (draft === null) return
  let isMine = false
  await update($, repromptAiA, all => {
    const had = all[blow.id]
    isMine = false
    if (had?.state === 'running') return all
    if (had?.state === 'answered') return { ...all, [blow.id]: { ...had, isHidden: false } }
    // "approved" needs no AI to be good as it is.
    if (isFollowUp(draft)) return { ...all, [blow.id]: { state: 'answered', prompts: [], used: 0, isHidden: false } as RepromptAi }
    isMine = true
    return { ...all, [blow.id]: { state: 'running' } as RepromptAi }
  })
  if (!isMine) return
  const r = await askLogAi($, REPROMPT_SYSTEM, repromptPrompt(draft, blow), repromptMaxTokens(draft))
  const said = r.isAnswered ? parseReprompt(r.text) : null
  const answer: RepromptAi = !r.isAnswered
    ? { state: 'failed', why: `No answer from the AI (${r.reason}).` }
    : said === null
      ? { state: 'failed', why: "The AI's answer could not be read." }
      : { state: 'answered', ...said, used: realTokens(r.usage), isHidden: false }
  await update($, repromptAiA, all => (all[blow.id]?.state === 'running' ? { ...all, [blow.id]: answer } : all))
}

/** "Find my patterns": asks at once, as WHY? does; a question under way is never asked twice. */
async function askPatterns($: $, listed: readonly Blow[]): Promise<void> {
  if (listed.length < PATTERNS_MIN_BLOWS) return
  let isMine = false
  await update($, patternsAiA, had => {
    isMine = had?.state !== 'running'
    return isMine ? ({ state: 'running' } as PatternsAi) : had
  })
  if (!isMine) return
  const r = await askLogAi($, PATTERNS_SYSTEM, patternsPrompt(listed), PATTERNS_MAX_TOKENS)
  const said = r.isAnswered ? parsePatterns(r.text, listed) : null
  const answer: PatternsAi = !r.isAnswered
    ? { state: 'failed', why: `No answer from the AI (${r.reason}).` }
    : said === null
      ? { state: 'failed', why: "The AI's answer could not be read." }
      : { state: 'answered', ...said, used: realTokens(r.usage), count: listed.length, newestId: listed[0]!.id }
  // Gone while it ran (/clear emptied the log): nothing to show it on.
  await update($, patternsAiA, had => (had?.state === 'running' ? answer : had))
  const at = await $.clock.now()
  if (answer.state === 'answered') await changeChronicle($, c => markPatterns(c, at))
}

async function hideReprompt($: $, blow: Blow): Promise<void> {
  await update($, repromptAiA, all => {
    const had = all[blow.id]
    return had?.state === 'answered' ? { ...all, [blow.id]: { ...had, isHidden: true } } : all
  })
}

/** The question is open: another prompt sent meanwhile goes straight through. */
let isAskingToSend = false
/** A better prompt is in the message box: the next one sent is not asked about. */
let isBetterInBox = false

/**
 * A prompt the person just sent: null lets it go out unchanged, a text holds
 * it and is shown to them. Looking at it, asking and refusing use no AI and no
 * tokens. Anything that goes wrong lets it go out: a prompt is never lost.
 */
async function askBeforeSend($: $, draft: string): Promise<string | null> {
  if (isBetterInBox) {
    isBetterInBox = false
    return null
  }
  const rough = roughOf(draft)
  if (rough === null || isAskingToSend) return null
  isAskingToSend = true
  try {
    const { question, asIs, better } = sendQuestion(rough, draft)
    // Dismissed, or nobody there to answer (a script): as it is.
    const picked = await new Promise<string>(resolve => {
      const timer = $.clock.after(ASK_WAIT_MS, () => resolve(asIs))
      $.ui.ask(question, { options: [asIs, better], header: 'Re-prompt' })
        .catch(() => asIs)
        .then(answer => {
          timer.cancel()
          resolve(answer)
        })
    })
    if (picked !== better) return null
    $.ui.toast('Asking Haiku for a better prompt…')
    const r = await askLogAi($, REPROMPT_SYSTEM, repromptPrompt(draft), repromptMaxTokens(draft))
    const said = r.isAnswered ? parseReprompt(r.text) : null
    if (said === null) {
      $.ui.toast('No better prompt came back: yours was sent as it is.')
      return null
    }
    if (said.prompts.length === 0) {
      $.ui.toast('Already good: sent as it is.')
      return null
    }
    const box = await $.prompt.fill({ text: said.prompts[0]! })
    if (!box.isFilled) {
      $.ui.toast('The better prompt could not be put in your message box: yours was sent as it is.')
      return null
    }
    isBetterInBox = true
    return heldNote(said, draft)
  } catch {
    return null
  } finally {
    isAskingToSend = false
  }
}

/** Copies an answer, and says whether it did. */
async function copy($: $, text: string, surface: Parameters<$['ui']['copy']>[0]['surface']): Promise<void> {
  const done = await $.ui.copy({ text, surface })
  $.ui.toast(done.isCopied ? 'Copied.' : 'Could not copy here.')
}

/** Compact the conversation: Claude's own /compact. */
async function compact($: $): Promise<void> {
  if (await isBusy($, 'Compact')) return
  await update($, clearAskA, () => false)
  $.ui.toast('Compacting the conversation…')
  await $.command.run({ command: 'compact' })
}

/** Clear, first press: ask, since it wipes the conversation and cannot be undone. */
async function askClear($: $): Promise<void> {
  await update($, clearAskA, () => true)
}

async function cancelClear($: $): Promise<void> {
  await update($, clearAskA, () => false)
}

/** Clear, confirmed: Claude's own /clear. */
async function confirmClear($: $): Promise<void> {
  await update($, clearAskA, () => false)
  if (await isBusy($, 'Clear')) return
  await $.command.run({ command: 'clear' })
}

// ---------------------------------------------------------------- the Inventory's reads

/**
 * The folders to look in, from the session. Your own Claude folder (where
 * your skills are) is the `claudeConfigDir` option when set, else the folder
 * of the user CLAUDE.md the context carries; with neither, your own skills on
 * disk are not looked for. No environment variable is read.
 */
async function skillPlaces($: $): Promise<SkillPlaces> {
  const root = await $.session.root().catch(() => null)
  return {
    configDir: configDirOption ?? (await configDirOfMemory($)),
    root,
    pluginRoot: $.plugin.root,
  }
}

/** The folder of the user's own CLAUDE.md, from the context breakdown (counted locally, no tokens); null when there is none. */
async function configDirOfMemory($: $): Promise<string | null> {
  const usage = await $.session.usage({ breakdown: 'summary' }).catch(() => null)
  const user = usage?.context.breakdown?.memoryFiles?.find(f => f.type === 'User' && /[\\/]CLAUDE\.md$/i.test(f.path))
  return user ? user.path.replace(/[\\/][^\\/]*$/, '') : null
}

/** Finds and reads a skill's SKILL.md. Read-only: nothing is ever written. */
async function readSkillFile($: $, item: InventoryItem, places?: SkillPlaces): Promise<SkillFile> {
  const tried = skillFileCandidates(item, places ?? (await skillPlaces($)))
  for (const path of tried) {
    const text = await $.fs.read(path).then(
      t => (typeof t === 'string' ? t : null),
      () => null,
    )
    if (text !== null) return { path, text }
  }
  return { path: null, tried }
}

/**
 * Reads a skill and runs the check on it: every path it names is looked up
 * next to the skill and in the project. Read-only; no AI, no tokens.
 */
async function checkSkill($: $, item: InventoryItem): Promise<SkillCheck> {
  const places = await skillPlaces($)
  const read = await readSkillFile($, item, places)
  const root = places.root
  const projectName = root === null ? null : (root.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? null)
  const listingTokens = item.tokens
  if (read.path === null) return skillCheck({ name: item.name, origin: item.origin, file: null, tried: read.tried, listingTokens, projectName, exists: {} })
  const dir = read.path.replace(/[\\/][^\\/]*$/, '')
  const refs = skillRefs(read.text)
  const isThere = (p: string) => $.fs.stat(p).then(() => true, () => false)
  const exists: Exists = {}
  for (const r of refs.bundled) {
    const rel = r.path.replace(/^\.\//, '').replace(/\/$/, '')
    exists[r.path] = { skill: await isThere(`${dir}/${rel}`), project: root === null ? false : await isThere(`${root}/${rel}`) }
  }
  return skillCheck({ name: item.name, origin: item.origin, file: read, shownPath: shownPath(read.path, places), listingTokens, projectName, exists })
}

/**
 * The skills found on disk, as the breakdown would list them: every folder of
 * a skills/ folder that holds a SKILL.md. The breakdown leaves out skills only
 * the user can run (`disable-model-invocation: true`, as token-siege-reprompt),
 * since Claude never loads them; the Inventory shows them all the same.
 * Token Siege's own folder is always looked in, wherever the session is.
 */
async function diskSkills($: $, places: SkillPlaces, ownPlugin?: string): Promise<ListedSkill[]> {
  const dirs: [string | null, Omit<ListedSkill, 'name'>][] = [
    [places.configDir, { source: 'userSettings' }],
    [places.root === null ? null : `${places.root.replace(/[\\/]+$/, '')}/.claude`, { source: 'projectSettings' }],
    [ownPlugin === undefined ? null : places.pluginRoot, { source: 'plugin', pluginName: ownPlugin }],
  ]
  const out: ListedSkill[] = []
  for (const [dir, as] of dirs) {
    if (dir === null) continue
    const skills = `${dir.replace(/[\\/]+$/, '')}/skills`
    const entries = await $.fs.list(skills).catch(() => [])
    for (const e of entries) {
      if (e.kind !== 'dir') continue
      const has = await $.fs.stat(`${skills}/${e.name}/SKILL.md`).then(() => true, () => false)
      if (has) out.push({ name: e.name, ...as })
    }
  }
  return out
}

/** The session's inventory; null when the breakdown can't be had. */
async function readInventory($: $): Promise<Inventory | null> {
  const usage = await $.session.usage({ breakdown: 'summary' }).catch(() => null)
  const skills = usage?.context.breakdown?.skills?.skillFrontmatter
  if (!usage?.context.breakdown) return null
  const places = await skillPlaces($)
  // Token Siege's own skills show wherever the session is, not only in its own folder.
  const ownPlugin = $.plugin.name
  // Listed skills first, so a skill in both keeps its listing tokens.
  return inventoryOf([...(skills ?? []), ...(await diskSkills($, places, ownPlugin))], ownPlugin, await isOwnProject($, places))
}

/**
 * Whether the session works on Token Siege itself: the plugin's folder is in
 * the project, or the project is a checkout of it (a worktree: it holds the
 * dev skills' own files).
 */
async function isOwnProject($: $, places: SkillPlaces): Promise<boolean> {
  if (places.root === null) return false
  if (isInside(places.pluginRoot, places.root)) return true
  const root = places.root.replace(/[\\/]+$/, '')
  for (const name of DEV_SKILLS) if (await $.fs.stat(`${root}/skills/${name}/SKILL.md`).then(() => true, () => false)) return true
  return false
}

// ---------------------------------------------------------------- rate

/** The status line last shown, so an unchanged one is not pushed again. */
let lastStatus: string | undefined

async function refreshStatus($: $): Promise<void> {
  const surfaces = await $.session.surfaces()
  if (!surfaces.includes('terminal')) return
  const blows = await read($, blowsA)
  const line = statusLine({
    rate: await read($, rateA),
    learn: await read($, learnA),
    last: blows[0],
    shield: await read($, shieldA),
    life: await read($, lifeA),
    now: await $.clock.now(),
    week: await read($, weekA),
  })
  if (line === lastStatus) return
  lastStatus = line
  $.ui.status(line)
}

async function applyRate($: $, rate: Rate | null): Promise<void> {
  if (rate === null) return
  const before = await read($, rateA)
  const now = await $.clock.now()
  const isReset = isWindowReset(before, rate, now)
  if (before?.percent !== rate.percent || before?.resetsAt !== rate.resetsAt) await update($, rateA, () => rate)
  // A new reset time may come before the tick's next wake.
  if (before?.resetsAt !== rate.resetsAt) await scheduleTick($)
  const totals = await read($, totalsA)
  if (totals.percentAtStart === undefined || isReset) await update($, totalsA, t => ({ ...t, percentAtStart: rate.percent }))
  await applyLife($, hpOf(rate), isReset)
  await refreshOutlook($)
  await noteWindowLow($, rate)
}

/** A toast for each achievement just earned, naming what it adds to the tower. */
function announce($: $, fresh: readonly Achievement[]): void {
  for (const a of fresh) $.ui.toast(`🏆 ${a.name}: ${a.upgrade} joins your tower.`)
}

/**
 * The window's lowest reserve, for HELD THE LINE: once its reset has passed,
 * it is judged (and earned if it held), then the new window starts its count.
 */
async function noteWindowLow($: $, rate: Rate | null): Promise<void> {
  const now = await $.clock.now()
  let fresh: Achievement[] = []
  await changeChronicle($, c => {
    let next = c
    if (c.window && Date.parse(c.window.resetsAt) <= now) {
      if (windowHeld(c, now)) {
        const won = earn(c, ['held'], now)
        fresh = won.fresh
        next = won.chronicle
      }
      next = { ...next, window: undefined }
    }
    return rate ? noteWindow(next, rate.resetsAt, hpOf(rate), false) : next
  })
  announce($, fresh)
}

/** The 7-day window's new reading, kept only when it moved. */
async function applyWeek($: $, week: Rate | null): Promise<void> {
  if (week === null) return
  const before = await read($, weekA)
  if (before?.percent !== week.percent || before?.resetsAt !== week.resetsAt) await update($, weekA, () => week)
  await refreshOutlook($)
}

/** The forecast and the week as the strip draws them; written only when they change. */
async function refreshOutlook($: $): Promise<void> {
  const next = outlookOf(await read($, rateA), await read($, weekA), await $.clock.now())
  if (!isSameOutlook(next, await read($, outlookA))) await update($, outlookA, () => next)
}

async function applyLife($: $, hp: number | null, isReset: boolean): Promise<void> {
  const life = await read($, lifeA)
  const next = lifeAfter(life, hp, isReset)
  if (next.mode === life.mode) return
  await update($, lifeA, () => next)
  if (next.mode === 'ko') {
    const ko = await $.clock.now()
    await changeChronicle($, c => addKnockout(c, ko))
    $.ui.toast('💥 KNOCKED OUT: your 5-hour window is spent.')
    await $.ui.open({ id: PANES.ko.id, title: PANES.ko.title, focus: true, closeOnEscape: true, backgroundColor: PANE_BG })
      .catch(() => undefined)
  } else if (next.mode === 'alive' && life.mode !== 'alive') {
    $.ui.toast('🌅 The window reset: your tower stands again.')
    await $.ui.close({ id: PANES.ko.id }).catch(() => undefined)
  }
}

async function applyContext($: $, ctx: { tokens?: number; percent?: number }): Promise<void> {
  const have = await read($, contextA)
  if (have.percent === ctx.percent && have.tokens === ctx.tokens) return
  await update($, contextA, c => ({ ...c, percent: ctx.percent, tokens: ctx.tokens }))
}

// ---------------------------------------------------------------- blows

async function finalize($: $): Promise<void> {
  const fight = current
  if (fight === null || !fight.isMainDone || openAgents.size > 0) return
  current = null
  if (fight.real === 0 && fight.blocked === 0) return

  const usage = await $.session.usage()
  await applyContext($, usage.context)
  const rate = fiveHour(usage.rateLimits)
  await applyRate($, rate)
  await applyWeek($, weekOf(usage.rateLimits))

  const now = await $.clock.now()
  const trail: Trail = { ...fight.trail, agents: fight.agentIds.size }
  const blow: Blow = {
    id: fight.id,
    at: now,
    ...keptText(fight.text),
    real: fight.real,
    blocked: fight.blocked,
    trail,
    durationMs: fight.durationMs,
    hpBefore: fight.hpBefore,
    hpAfter: hpOf(rate) ?? undefined,
  }
  await update($, blowsA, list => [blow, ...list].slice(0, 50))
  await logAttack($, null)
  await update($, blowA, () => blow)
  // The prompt's numbers (never its text) join the history the preflight
  // reads for patterns, kept across sessions.
  await $.store.set(STORE_HISTORY, pushHistory(await readHistory($), statOf(blow, fight.text.length)))
  await update($, totalsA, t => ({ ...t, prompts: t.prompts + 1, real: t.real + blow.real, blocked: t.blocked + blow.blocked }))
  // The Chronicle: the same numbers by day, with the local rough-prompt verdict and the project and model names.
  const root = await $.session.root().catch(() => null)
  let fresh: Achievement[] = []
  await changeChronicle($, c => {
    const added = addBlow(c, { at: now, real: blow.real, blocked: blow.blocked, rough: roughOf(fight.text), project: projectName(root), model: fight.model })
    const won = earn(noteWindow(added, rate?.resetsAt, hpOf(rate), true), metNow(added, now), now)
    fresh = won.fresh
    return won.chronicle
  })
  announce($, fresh)

  // Learn tokens per 1% from this prompt's move of the window.
  if (rate && fight.percentBefore !== undefined) {
    const moved = rate.percent - fight.percentBefore
    const learned = learnFrom(await read($, learnA), fight.real, moved)
    await update($, learnA, () => learned)
    await $.store.set(STORE_LEARN, learned)
  }

  $.ui.toast(`⚔️ The tower took ${fmtTok(blow.real)} tok · 🛡 ${fmtTok(blow.blocked)} blocked`)
  // The hit's sound, when turned on, as the strike lands; a surface with no player stays silent.
  if (await read($, soundA)) $.clock.after(HIT_AT_MS, () => void $.audio.play({ asset: hitClip(blow.real) }).catch(() => undefined))
  $.clock.after(BLOW_MS + BLOW_GRACE_MS, () => void update($, blowA, b => (b?.id === blow.id ? null : b)))
  await refreshStatus($)
}

// ---------------------------------------------------------------- background tasks

/** Takes ended tasks off the list, writing only when one was on it. */
async function dropTasks($: $, ids: readonly string[]): Promise<void> {
  const list = await read($, backgroundA)
  if (withoutTasks(list, ids) !== list) await update($, backgroundA, l => withoutTasks(l, ids))
}

// ---------------------------------------------------------------- tick

async function tick($: $): Promise<void> {
  const now = await $.clock.now()
  const step = shieldSteps(await read($, shieldA), now)
  if (step !== (await read($, shieldStepA))) await update($, shieldStepA, () => step)
  const rate = await read($, rateA)
  if (rate?.resetsAt && Date.parse(rate.resetsAt) <= now) {
    await noteWindowLow($, null)
    await update($, rateA, () => ({ percent: 0 }))
    await applyLife($, 100, true)
    await update($, totalsA, t => ({ ...t, percentAtStart: 0 }))
  }
  const blow = await read($, blowA)
  if (blow && !isBlowShown(blow.at, now - 500)) await update($, blowA, () => null)
  await refreshOutlook($)
  await refreshStatus($)
}

/** The longest the tick sleeps, as a safety net for anything it did not foresee. */
const MAX_SLEEP_MS = 5 * 60_000
/** Wake a little past a boundary, so the step or reset has surely happened. */
const WAKE_SLACK_MS = 50

/** Milliseconds until the next moment the strip, the panes or the status line change by time alone. */
async function msToNextChange($: $): Promise<number> {
  const now = await $.clock.now()
  let wait = MAX_SLEEP_MS
  // The next ward pip to fade (the last one fades at the bust).
  const shield = await read($, shieldA)
  if (shield && shieldSteps(shield, now) > 0) {
    const step = stepMs(shield)
    const left = bustAt(shield) - now
    const toNext = left - (shieldSteps(shield, now) - 1) * step
    wait = Math.min(wait, toNext)
  }
  // The 5-hour window's reset.
  const rate = await read($, rateA)
  if (rate?.resetsAt) {
    const toReset = Date.parse(rate.resetsAt) - now
    if (toReset > 0) wait = Math.min(wait, toReset)
  }
  // While a fall is forecast, its countdown moves every minute.
  if ((await read($, outlookA)).fallsInMin !== undefined) wait = Math.min(wait, 60_000)
  // The blow's end (finalize also clears it; this is the fallback).
  const blow = await read($, blowA)
  if (blow) wait = Math.min(wait, Math.max(0, blow.at + BLOW_MS + BLOW_GRACE_MS + 500 - now))
  return Math.max(1, wait + WAKE_SLACK_MS)
}

// ---------------------------------------------------------------- open / close

/**
 * The tick, running only while Token Siege is open. It is one timer at a
 * time, set for the next change (a ward pip fading, the window's reset, a
 * blow ending) instead of polling: idle, it wakes every few minutes at most.
 */
/**
 * Each wheel tick over a pane asks its hook to draw again, and the wheel waits
 * for the answer. A redraw that only moved the window (the scroll offset
 * changed) reuses what the last one read from disk and the session, for a few
 * seconds at most; any other redraw reads again.
 */
const SCROLL_REUSE_MS = 3_000
type Kept<T> = { last?: { offset: number; at: number; key: string; value: T } }

async function keptWhileScrolling<T>(slot: Kept<T>, offset: number, now: number, key: string, load: () => Promise<T>): Promise<T> {
  const last = slot.last
  if (last && last.key === key && last.offset !== offset && now - last.at < SCROLL_REUSE_MS) {
    slot.last = { ...last, offset }
    return last.value
  }
  const value = await load()
  slot.last = { offset, at: now, key, value }
  return value
}

const inventoryKept: Kept<Inventory | null> = {}
const openedKept: Kept<{ check: SkillCheck; aiEstimate: number | null }> = {}
const logInventoryKept: Kept<Inventory | null> = {}

let ticker: { cancel(): void } | null = null
let isTicking = false

/** Sets the timer for the next change, replacing the one set before. */
async function scheduleTick($: $): Promise<void> {
  if (!isTicking) return
  const ms = await msToNextChange($)
  if (!isTicking) return
  ticker?.cancel()
  ticker = $.clock.after(ms, () => {
    ticker = null
    // Set the next timer even if this tick failed, or the tick would stop for good.
    void tick($)
      .catch(() => undefined)
      .then(() => scheduleTick($))
  })
}

function startTicker($: $): void {
  if (isTicking) return
  isTicking = true
  void scheduleTick($)
}

function stopTicker(): void {
  isTicking = false
  ticker?.cancel()
  ticker = null
}

/** Closed: nothing runs. No tick, no tracking, no status line, no toasts. */
async function closeSiege($: $): Promise<void> {
  await update($, stripClosedA, () => true)
  stopTicker()
  current = null
  openAgents.clear()
  frozen = null
  await update($, blowA, () => null)
  await update($, busyA, () => false)
  // Their ends would go unseen while closed; open again, the next turn's end lists what still runs.
  await update($, backgroundA, () => [])
  $.ui.status(undefined)
  lastStatus = undefined
  await $.ui.close({ id: PANES.ko.id }).catch(() => undefined)
  await $.ui.close({ id: PANES.tower.id }).catch(() => undefined)
  await $.ui.close({ id: PANES.inventory.id }).catch(() => undefined)
  await $.ui.close({ id: PANES.log.id }).catch(() => undefined)
  await $.ui.close({ id: PANES.chronicle.id }).catch(() => undefined)
}

/** Open again: catch up on usage and start the tick. */
async function openSiege($: $): Promise<void> {
  await update($, stripClosedA, () => false)
  startTicker($)
  const usage = await $.session.usage().catch(() => null)
  if (usage) {
    await applyContext($, usage.context)
    await applyRate($, fiveHour(usage.rateLimits))
    await applyWeek($, weekOf(usage.rateLimits))
  }
  await refreshStatus($)
}

const isClosed = ($: $) => read($, stripClosedA)

// ---------------------------------------------------------------- hooks: session

const onSessionStart: HookFor<'session.start'> = async ($, e, next) => {
  await $.command.register({ name: 'tower', description: 'Token Siege: open the Tower (5-hour reserve, cache ward, context rot)' })
  await $.command.register({ name: 'inventory', description: "Token Siege: open the Inventory (your skills and this project's, with a check of each)" })
  await $.command.register({ name: 'battle-log', description: 'Token Siege: open the Battle log (the last 10 blows on the tower)' })
  await $.command.register({ name: 'chronicle', description: 'Token Siege: open the Chronicle (8 weeks of your usage: days, projects, models, habits)' })
  const stored = await $.store.get(STORE_LEARN)
  if (isLearn(stored) && (await read($, learnA)).percent === 0) await update($, learnA, () => stored)
  if ((await $.store.get(STORE_SOUND).catch(() => undefined)) === true && !(await read($, soundA))) await update($, soundA, () => true)
  const chronicle = await readChronicle($)
  if (chronicle.days.length > 0 && (await read($, chronicleA)).days.length === 0) await update($, chronicleA, () => chronicle)
  if (await isClosed($)) return next(e)
  const usage = await $.session.usage()
  await applyContext($, usage.context)
  await applyRate($, fiveHour(usage.rateLimits))
  await applyWeek($, weekOf(usage.rateLimits))
  startTicker($)
  await refreshStatus($)
  return next(e)
}

const onSessionMeasure: HookFor<'session.measure'> = async ($, e, next) => {
  if (await isClosed($)) return next(e)
  await applyContext($, e.context)
  await applyRate($, fiveHour(e.rateLimits))
  await applyWeek($, weekOf(e.rateLimits))
  if (e.changed.includes('rateLimits')) await refreshStatus($)
  return next(e)
}

const onSessionCompact: HookFor<'session.compact'> = async ($, e, next) => {
  const r = await next(e)
  if (await isClosed($)) return r
  if (r.skip === undefined && e.trigger !== 'precompute' && e.agentId === undefined) {
    await update($, contextA, c => ({ ...c, compactions: c.compactions + 1 }))
  }
  return r
}

const onSessionEnd: HookFor<'session.end'> = async ($, e, next) => {
  if (e.reason === 'clear') {
    // A new conversation: its counts, its cache and its sky start over.
    current = null
    openAgents.clear()
    const rate = await read($, rateA)
    await update($, totalsA, () => ({ prompts: 0, real: 0, blocked: 0, percentAtStart: rate?.percent }))
    await update($, blowsA, () => [])
    await update($, openBlowA, () => null)
    await update($, whyAiA, () => ({}))
    await update($, repromptAiA, () => ({}))
    await update($, patternsAiA, () => null)
    await update($, blowA, () => null)
    await update($, contextA, () => ({ compactions: 0 }))
    await update($, shieldA, () => null)
    await update($, shieldStepA, () => 0)
  }
  return next(e)
}

// ---------------------------------------------------------------- hooks: prompts

const onPromptSubmit: HookFor<'prompt.submit'> = async ($, e, next) => {
  if (await isClosed($)) return next(e)
  if (e.origin.kind === 'task-notification') await dropTasks($, endedIn(e.text))
  const life = await read($, lifeA)
  const isTyped = e.origin.kind === 'composer' || e.origin.kind === 'bridge' || e.origin.kind === 'sdk'
  const isOwn = isTyped && e.command === undefined && e.isMeta === undefined
  if (isPromptHeld(life) && isOwn) {
    const rate = await read($, rateA)
    const until = rate?.resetsAt ? ` until ${fmtClock(rate.resetsAt)}` : ' until the reset'
    return { drop: `🪦 Your tower rests${until}: prompts wait for the reset.` }
  }
  // A rough prompt: offer a better one first. Not for one typed while Claude
  // works, nor one with images or files, which could not go back in the box.
  if (isOwn && e.turnId === undefined && !e.attachments?.length) {
    const held = await askBeforeSend($, e.text)
    if (held !== null) return { drop: held }
  }
  return next(e)
}

const onTurnStart: HookFor<'turn.start'> = async ($, e, next) => {
  if (await isClosed($)) return next(e)
  if (e.agentId !== undefined) {
    openAgents.add(e.agentId)
    current?.agentIds.add(e.agentId)
    return next(e)
  }
  await update($, busyA, () => true)
  if (current === null || current.isMainDone) {
    const rate = await read($, rateA)
    const ctx = await read($, contextA)
    seq += 1
    current = {
      id: `${await $.clock.now()}-${seq}`,
      text: e.text,
      startedAt: await $.clock.now(),
      trail: newTrail(ctx.tokens),
      real: 0,
      blocked: 0,
      agentIds: new Set(),
      hpBefore: hpOf(rate) ?? undefined,
      percentBefore: rate?.percent,
      isMainDone: false,
    }
  }
  return next(e)
}

const onTurnStep: HookFor<'turn.step'> = async function* ($, e, next) {
  if (await isClosed($)) return yield* next(e)
  const sentAt = await $.clock.now()
  const r = yield* next(e)
  const u = r.usage
  if (u === null) return r
  if (current !== null) {
    current.real += realTokens(u)
    current.blocked += blockedTokens(u)
    if (e.agentId === undefined) {
      current.trail = { ...current.trail, mainRequests: current.trail.mainRequests + 1 }
      current.model ??= e.model
    }
    else {
      current.agentIds.add(e.agentId)
      current.trail = { ...current.trail, agentRequests: current.trail.agentRequests + 1, agentReal: (current.trail.agentReal ?? 0) + realTokens(u) }
    }
  }
  // Each main-loop request that touches the cache refills the shield.
  if (e.agentId === undefined && u.cache_read_input_tokens + u.cache_creation_input_tokens > 0) {
    const prev = await read($, shieldA)
    const shield = { at: sentAt, ttl: ttlOfRequest(u, prev?.ttl) }
    await update($, shieldA, () => shield)
    // Already full: writing 20 again would only redraw the strip for nothing.
    if ((await read($, shieldStepA)) !== SHIELD_STEPS) await update($, shieldStepA, () => SHIELD_STEPS)
    // Was cold: the tick sleeps long, but a pip now fades one step from now.
    // (When warm, the tick already wakes at a step and then re-reads the shield.)
    if (shieldSteps(prev, sentAt) === 0) await scheduleTick($)
  }
  return r
}

const onToolCall: HookFor<'tool.call'> = async ($, e, next) => {
  if (await isClosed($)) return next(e)
  const fight = current
  if (fight !== null) fight.trail = addTool(fight.trail, String(e.tool))
  const r = await next(e)
  if (r.deny === undefined && r.isError !== true) {
    const task = taskStarted(String(e.tool), e, r.result, await $.clock.now())
    if (task !== null) await update($, backgroundA, l => withTask(l, task))
    const stopped = String(e.tool) === 'TaskStop' ? (r.result as { task_id?: unknown } | undefined)?.task_id : undefined
    if (typeof stopped === 'string') await dropTasks($, [stopped])
  }
  if (String(e.tool) !== 'Skill') return r
  const name = String((e as { skill?: unknown }).skill ?? 'skill')
  if (fight !== null && r.deny === undefined) fight.trail = addSkill(fight.trail, name, (r.text ?? '').length)
  return r
}

const onTurnComplete: HookFor<'turn.complete'> = async ($, e, next) => {
  if (await isClosed($)) return next(e)
  if (e.agentId !== undefined) {
    openAgents.delete(e.agentId)
    await dropTasks($, [e.agentId])
  } else {
    await update($, busyA, () => false)
    if (current !== null) {
      current.isMainDone = true
      current.durationMs = e.durationMs
    }
  }
  const r = await next(e)
  await finalize($)
  return r
}

// The main turn is over: the engine lists what still runs in the background.
const onStop: HookFor<'classic.Stop'> = async ($, e, next) => {
  if (e.background_tasks !== undefined && e.agent_id === undefined && !(await isClosed($))) {
    const now = await $.clock.now()
    const engine = e.background_tasks
    const list = await read($, backgroundA)
    if (settled(list, engine, now) !== list) await update($, backgroundA, l => settled(l, engine, now))
  }
  return next(e)
}

// ---------------------------------------------------------------- hooks: commands

const onTowerCommand: MatchedHook<'command.run', { command: 'tower' }> = async $ => {
  await openPane($, PANES.tower)
  return { text: 'Tower opened.' }
}

const onInventoryCommand: MatchedHook<'command.run', { command: 'inventory' }> = async $ => {
  await openPane($, PANES.inventory)
  return { text: 'Inventory opened.' }
}

const onChronicleCommand: MatchedHook<'command.run', { command: 'chronicle' }> = async $ => {
  await openPane($, PANES.chronicle)
  return { text: 'Chronicle opened.' }
}

const onBattleLogCommand: MatchedHook<'command.run', { command: 'battle-log' }> = async $ => {
  await logAttack($, null)
  await openPane($, PANES.log)
  return { text: 'Battle log opened.' }
}

// ---------------------------------------------------------------- hooks: strip

const drawStrip: MatchedHook<'ui.render', { component: 'AbovePrompt' }> = async ($, e, next) => {
  if (e.surface === 'terminal' || e.props.hasSurvey) return next(e)
  const ui = $.ui.resolve(e)
  if (!('Svg' in ui)) return next(e)
  const { Box, Button, Svg, Text } = ui
  if (await read($, stripClosedA)) {
    return (
      <Box key="ts-closed" flexDirection="row" width="100%" justifyContent="center">
        <Button key="ts-open" label="⚔️ Open Token Siege" onPress={() => void openSiege($)} />
      </Box>
    )
  }
  const [rate, ctx, steps, blow, life, outlook, chronicle] = [
    await read($, rateA),
    await read($, contextA),
    await read($, shieldStepA),
    await read($, blowA),
    await read($, lifeA),
    await read($, outlookA),
    await read($, chronicleA),
  ]
  const now = await $.clock.now()
  const hp = hpOf(rate)
  const view = {
    stage: rotStage(ctx.percent, ctx.compactions),
    cracks: cracksOf(ctx.compactions),
    damage: damageOf(hp),
    life,
    hp,
    shieldSteps: steps,
    contextPercent: ctx.percent ?? 0,
    isWorking: e.props.isWorking,
    resetsAt: rate?.resetsAt,
    fallsInMin: life.mode === 'alive' ? outlook.fallsInMin : undefined,
    weekLeft: outlook.weekLeft,
    upgrades: Object.keys(chronicle.earned ?? {}) as AchievementId[],
    blow:
      blow && isBlowShown(blow.at, now)
        ? {
            real: blow.real,
            blocked: blow.blocked,
            hpBefore: blow.hpBefore,
            hpAfter: blow.hpAfter,
            elapsedMs: now - blow.at,
          }
        : null,
  }
  // The still layer is drawn as is, blow or not: starting or ending a blow
  // never changes it, so it never blanks while the surface reloads it.
  const picture = { source: stripSvg(view), alt: stripAlt(view) }
  // While a blow plays, its two layers (the hit and its monster) stay exactly
  // as first drawn: a new picture would reload and restart the animation.
  if (blow && view.blow) {
    if (frozen?.id !== blow.id) {
      const monster = monsterFor(blow.real)
      frozen = {
        id: blow.id,
        hit: hitSvg({ ...view, blow: view.blow }),
        hitAlt: hitAlt(view.blow),
        monster: monster.svg(view.blow.elapsedMs, blow.trail.agents),
        monsterAlt: monsterAlt(monster, blow.trail.agents),
      }
    }
  } else frozen = null
  const fight = frozen
  return (
    <Box key="ts-strip" flexDirection="column" width="100%">
      {/* Behind: the static scenery, built once. In front: the animated, see-through strip. */}
      {/* A real alt: a blank one counts as missing, and the app drops the Svg. */}
      <Svg key="ts-scenery" source={scenerySvg()} alt="Battlefield scenery" />
      <Box key="ts-front" position="absolute" top={0} left={0} right={0}>
        <Svg key="ts-battle" source={picture.source} alt={picture.alt} />
      </Box>
      {/* During a blow only: the monster and its helpers, over the tower but under the bars, so none ever hides a reading. */}
      {/* On its own layer (a monster's sheets would not fit another Svg's size limit). */}
      {fight ? (
        <Box key="ts-monster" position="absolute" top={0} left={0} right={0}>
          <Svg key="ts-monster-art" source={fight.monster} alt={fight.monsterAlt} />
        </Box>
      ) : null}
      {/* Over the tower, on a small layer of its own: the bars and banner, so a fading ward pip reloads only this. */}
      <Box key="ts-bars-layer" position="absolute" top={0} left={0} right={0}>
        <Svg key="ts-bars" source={barsLayerSvg(view)} alt={barsAlt(view)} />
      </Box>
      {/* On top, during a blow only: the hit (the tower's flash, the damage rising), so a crowd never hides its numbers. */}
      {fight ? (
        <Box key="ts-hit-layer" position="absolute" top={0} left={0} right={0}>
          <Svg key="ts-hit" source={fight.hit} alt={fight.hitAlt} />
        </Box>
      ) : null}
      {/* Flush in the top-left corner, on a panel of its own so it reads over the scenery: */}
      {/* each tile one picture, icon over its pink pixel-font word (buttons.ts). A Button holds */}
      {/* only system text, so each is a blank plain Button laid over its tile. */}
      {/* No label (the desktop draws a label in place of the text) and no border (it draws a padded card). */}
      <Box key="ts-buttons" position="absolute" top={0} left={0} flexDirection="row" backgroundColor={PANEL_BG}>
        <Box key="ts-close-tile">
          <Svg key="ts-close-icon" source={tileSvg('close')} alt="Close Token Siege" width={TILE_W} height={TILE_H} />
          <Box position="absolute" top={0} left={0} right={0} bottom={0}>
            <Button key="ts-close" plain hover={NO_HOVER} onPress={() => void closeSiege($)}>
              <Text size="body" color="transparent" hover={NO_HOVER}>{BLANK}</Text>
            </Button>
          </Box>
        </Box>
        <Box key="ts-tower-tile">
          <Svg key="ts-tower-icon" source={tileSvg('tower')} alt="Open the Tower" width={TILE_W} height={TILE_H} />
          <Box position="absolute" top={0} left={0} right={0} bottom={0}>
            <Button key="ts-tower" plain hover={NO_HOVER} onPress={() => void togglePane($, PANES.tower)}>
              <Text size="body" color="transparent" hover={NO_HOVER}>{BLANK}</Text>
            </Button>
          </Box>
        </Box>
        <Box key="ts-inventory-tile">
          <Svg key="ts-inventory-icon" source={tileSvg('inventory')} alt="Open the Inventory" width={TILE_W} height={TILE_H} />
          <Box position="absolute" top={0} left={0} right={0} bottom={0}>
            <Button key="ts-items" plain hover={NO_HOVER} onPress={() => void togglePane($, PANES.inventory)}>
              <Text size="body" color="transparent" hover={NO_HOVER}>{BLANK}</Text>
            </Button>
          </Box>
        </Box>
        <Box key="ts-log-tile">
          <Svg key="ts-log-icon" source={tileSvg('log')} alt="Open the Battle log" width={TILE_W} height={TILE_H} />
          <Box position="absolute" top={0} left={0} right={0} bottom={0}>
            <Button key="ts-log" plain hover={NO_HOVER} onPress={() => void togglePane($, PANES.log, () => logAttack($, null))}>
              <Text size="body" color="transparent" hover={NO_HOVER}>{BLANK}</Text>
            </Button>
          </Box>
        </Box>
        <Box key="ts-chronicle-tile">
          <Svg key="ts-chronicle-icon" source={tileSvg('chronicle')} alt="Open the Chronicle" width={TILE_W} height={TILE_H} />
          <Box position="absolute" top={0} left={0} right={0} bottom={0}>
            <Button key="ts-chronicle" plain hover={NO_HOVER} onPress={() => void togglePane($, PANES.chronicle)}>
              <Text size="body" color="transparent" hover={NO_HOVER}>{BLANK}</Text>
            </Button>
          </Box>
        </Box>
      </Box>
    </Box>
  )
}

// ---------------------------------------------------------------- hooks: panes

const drawTowerPane: MatchedHook<'ui.render', { component: 'Pane'; requestId: 'ts-tower' }> = async ($, e) => {
  const ui = $.ui.resolve(e)
  // All at once, not one after another: each wheel tick over the pane redraws
  // it, and the wheel waits on this hook (scroll fix, 2026-12-15).
  const [rate, learn, shield, ctx, life, week, isBusy, isClearAsked, isSoundOn, plan, aiRead, now] = await Promise.all([
    read($, rateA),
    read($, learnA),
    read($, shieldA),
    read($, contextA),
    read($, lifeA),
    read($, weekA),
    read($, busyA),
    read($, clearAskA),
    read($, soundA),
    read($, planA),
    read($, aiReadA),
    $.clock.now(),
    // Read so the pane redraws as the countdown moves.
    read($, outlookA),
    // Read so the pane redraws as each ward pip fades (the tick updates it),
    // which also moves the warm-up verdict along.
    read($, shieldStepA),
  ])
  const rot = rotOf(ctx)
  return towerLogPane(ui, {
    reserve: reserveOf(rate, learn, forecastOf(rate, now), week),
    ward: wardOf(shield, now),
    rot,
    damage: damageOf(hpOf(rate)),
    life,
    warm: warmVerdict(shield, now, ctx.tokens),
    suggestion: rotSuggestion(rot.stage, ctx.compactions),
    isBusy,
    isClearAsked,
    isSoundOn,
    plan,
    aiRead,
    isNarrow: e.props.bodyColumns < NARROW_COLUMNS,
    // The terminal's table has an Svg too, drawn as an empty box: it gets text instead.
    hasPictures: e.surface !== 'terminal',
    act: {
      prepare: () => void prepare($),
      askAi: () => void askAi($),
      runAi: () => void runAi($),
      cancelAi: () => void cancelAi($),
      warmUp: () => void warmUp($),
      compact: () => void compact($),
      askClear: () => void askClear($),
      confirmClear: () => void confirmClear($),
      cancelClear: () => void cancelClear($),
      toggleSound: () => void toggleSound($),
    },
  })
}

// The skills this project can load. Read when the tab draws: the breakdown is
// counted locally (no tokens), so the list follows skills added mid-session.
// A skill's drawer runs its check when it draws: local file reads, no tokens.
const drawInventoryPane: MatchedHook<'ui.render', { component: 'Pane'; requestId: 'ts-inventory' }> = async ($, e) => {
  const ui = $.ui.resolve(e)
  const offset = e.props.scroll.offset
  const [key, stored, now] = await Promise.all([read($, openSkillA), read($, skillAiA), $.clock.now()])
  // A redraw that only moved the window reuses the last disk reads: the wheel waits on this hook.
  const inv = await keptWhileScrolling(inventoryKept, offset, now, '', () => readInventory($))
  const item = key === null || inv === null ? undefined : [...inv.mine, ...inv.project, ...inv.plugin].find(i => itemKey(i) === key)
  // The AI tips belong to one skill: another skill's drawer doesn't show them.
  const ai = item && stored?.key === itemKey(item) ? stored : null
  const wantsEstimate = ai === null || ai.state === 'failed'
  const opened = item
    ? await keptWhileScrolling(openedKept, offset, now, `${itemKey(item)}|${wantsEstimate}`, async () => {
        const [check, aiEstimate] = await Promise.all([
          checkSkill($, item),
          // The button's cost: only while the button shows (no tips yet, or a failed run).
          wantsEstimate ? skillAiEstimateFor($, item) : null,
        ])
        return { check, aiEstimate }
      })
    : null
  return inventoryPane(ui, inv, e.surface !== 'terminal', {
    open: it => void update($, openSkillA, () => itemKey(it)).then(() => cancelSkillAi($)),
    close: () => void update($, openSkillA, () => null).then(() => cancelSkillAi($)),
    opened: item && opened ? { item, check: opened.check, ai, aiEstimate: opened.aiEstimate } : null,
    runAi: () => void (item && runSkillAi($, item)),
    copy: text => void copy($, text, e.surface),
  })
}

const drawChroniclePane: MatchedHook<'ui.render', { component: 'Pane'; requestId: 'ts-chronicle' }> = async ($, e) => {
  const ui = $.ui.resolve(e)
  const chronicle = await read($, chronicleA)
  return chroniclePane(ui, chronicleView(chronicle, await $.clock.now()), e.surface !== 'terminal', {
    earned: chronicle.earned ?? {},
    streak: cleanStreak(chronicle.days),
  })
}

const drawLogPane: MatchedHook<'ui.render', { component: 'Pane'; requestId: 'ts-battle-log' }> = async ($, e) => {
  const ui = $.ui.resolve(e)
  // All at once: each wheel tick over the pane redraws it, and the wheel waits on this hook.
  const [blows, openId, totals, background, attack, why, reprompt, patterns, now] = await Promise.all([
    read($, blowsA),
    read($, openBlowA),
    read($, totalsA),
    read($, backgroundA),
    read($, logAttackA),
    read($, whyAiA),
    read($, repromptAiA),
    read($, patternsAiA),
    $.clock.now(),
  ])
  const used = blows.find(b => b.id === openId)?.trail.skills.map(s => s.name) ?? []
  return battleLogPane(ui, {
    blows,
    totals,
    background,
    openId,
    // The skill list is read only when there is a skill to find in it; a scroll reuses the last read.
    skills: used.length === 0 ? [] : usedSkills(used, await keptWhileScrolling(logInventoryKept, e.props.scroll.offset, now, '', () => readInventory($))),
    attack,
    why,
    reprompt,
    patterns,
    hasPictures: e.surface !== 'terminal',
    act: {
      // One press opens the card and asks the AI, unless it already answered.
      open: blow =>
        void logAttack($, blow.id)
          .then(() => update($, openBlowA, () => blow.id))
          .then(() => askWhy($, blow)),
      close: () => void update($, openBlowA, () => null),
      inspect: item =>
        void update($, openSkillA, () => itemKey(item))
          .then(() => cancelSkillAi($))
          .then(() => openPane($, PANES.inventory)),
      askWhy: blow => void askWhy($, blow),
      askReprompt: blow => void askReprompt($, blow),
      hideReprompt: blow => void hideReprompt($, blow),
      askPatterns: () => void askPatterns($, blows.slice(0, LOG_BLOWS)),
      copy: text => void copy($, text, e.surface),
    },
  })
}

const drawKoPane: MatchedHook<'ui.render', { component: 'Pane'; requestId: 'ts-ko' }> = async ($, e) => {
  const ui = $.ui.resolve(e)
  const life = await read($, lifeA)
  const rate = await read($, rateA)
  return koPane(ui, life, rate?.resetsAt, {
    rest: () => void rest($).then(() => refreshStatus($)),
  })
}

// ---------------------------------------------------------------- register

/**
 * Each hook, registered on a line of its own; the options are this activation's.
 * Each matcher is written out as literal text (the panes' ids too, as in PANES), so
 * the plugin directory's check can see that no ui.render hook draws AskUserQuestion.
 */
export const register: Register = (on, options) => {
  configDirOption = typeof options.claudeConfigDir === 'string' && options.claudeConfigDir.trim() !== '' ? options.claudeConfigDir.trim() : null
  on('session.start', onSessionStart)
  on('session.measure', onSessionMeasure)
  on('session.compact', onSessionCompact)
  on('session.end', onSessionEnd)
  on('prompt.submit', onPromptSubmit)
  on('turn.start', onTurnStart)
  on('turn.step', onTurnStep)
  on('tool.call', onToolCall)
  on('turn.complete', onTurnComplete)
  on('classic.Stop', onStop)
  on('command.run', { command: 'tower' }, onTowerCommand)
  on('command.run', { command: 'inventory' }, onInventoryCommand)
  on('command.run', { command: 'chronicle' }, onChronicleCommand)
  on('command.run', { command: 'battle-log' }, onBattleLogCommand)
  on('ui.render', { component: 'AbovePrompt' }, drawStrip)
  on('ui.render', { component: 'Pane', requestId: 'ts-tower' }, drawTowerPane)
  on('ui.render', { component: 'Pane', requestId: 'ts-inventory' }, drawInventoryPane)
  on('ui.render', { component: 'Pane', requestId: 'ts-chronicle' }, drawChroniclePane)
  on('ui.render', { component: 'Pane', requestId: 'ts-battle-log' }, drawLogPane)
  on('ui.render', { component: 'Pane', requestId: 'ts-ko' }, drawKoPane)
}
