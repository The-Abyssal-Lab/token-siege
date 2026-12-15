// Opening the panes, and what their buttons do: rest until the reset (the
// knocked-out pane), and warm up the cache, compact or clear the context (the
// Tower sheet). The v1 pane actions (and the Haiku questions) are kept in
// reference/v1/hooks/actions.ts.

import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Blow, Chronicle, Ctx, Life, PatternsAi, Rate, RepromptAi, Shield, SkillAi, WhyAi } from '../types'
import { loadoutOf, moreLines } from './advice'
import { STORE_SOUND } from './sound'
import { emptyChronicle, isChronicle, markPatterns, STORE_CHRONICLE } from './chronicle'
import { type InventoryItem, itemKey, readSkillFile, skillPlaces } from './inventory'
import { LOG_AI_MODEL, LOG_AI_SYSTEM, parseWhy, WHY_MAX_TOKENS, whyPrompt } from './log-ai'
import { parsePatterns, PATTERNS_MAX_TOKENS, PATTERNS_MIN_BLOWS, PATTERNS_SYSTEM, patternsPrompt } from './log-patterns'
import {
  ASK_WAIT_MS,
  draftOf,
  heldNote,
  isFollowUp,
  parseReprompt,
  REPROMPT_SYSTEM,
  repromptMaxTokens,
  repromptPrompt,
  roughOf,
  sendQuestion,
} from './reprompt'
import { parseSkillTips, SKILL_AI_MAX_TOKENS, SKILL_AI_MODEL, SKILL_AI_SYSTEM, skillAiEstimate, skillAiPrompt } from './skill-ai'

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
} from './preflight'
import { includesOf, type MemoryDoc, rulesCheck, type RulesCheck } from './rules'
import { realTokens } from './trail'
import { isHolding, warmVerdict } from './shield'
import { PANE_BG } from './views'

type $ = EngineInterface

// The values these actions touch, declared as register.tsx declares them: the
// same reference and shape tag name the same value.
// Shape 2: the potion mode is gone, so a stored one is declined.
const lifeA = atom({ plugin: 'token-siege', key: 'life' } as const, { mode: 'alive' } as Life, { shape: 'life-2' })
const contextA = atom({ plugin: 'token-siege', key: 'context' } as const, { compactions: 0 } as Ctx, { shape: 'ctx-1' })
const shieldA = atom({ plugin: 'token-siege', key: 'shield' } as const, null as Shield | null, { shape: 'shield-1' })
const busyA = atom({ plugin: 'token-siege', key: 'isBusy' } as const, false)
const rateA = atom({ plugin: 'token-siege', key: 'rate' } as const, null as Rate | null, { shape: 'rate-1' })
/** True while the Tower sheet asks "Clear wipes this conversation…?". */
export const clearAskA = atom({ plugin: 'token-siege', key: 'isClearAsked' } as const, false)
/** The last Battle plan "Prepare for attack" made, shown under the tower until the next press. */
export const planA = atom({ plugin: 'token-siege', key: 'plan' } as const, null as Plan | null, { shape: 'plan-1' })
/** The optional AI deeper read under the plan: asked (cost shown), running, answered or failed. */
export const aiReadA = atom({ plugin: 'token-siege', key: 'aiRead' } as const, null as AiRead | null, { shape: 'ai-1' })

/** The Chronicle, in the session (the panes redraw from it) and in $.store (it outlives the session). */
const chronicleA = atom({ plugin: 'token-siege', key: 'chronicle' } as const, emptyChronicle(), { shape: 'chronicle-1' })

/** The stored Chronicle, or an empty one. */
export async function readChronicle($: $): Promise<Chronicle> {
  const stored = await $.store.get(STORE_CHRONICLE).catch(() => undefined)
  return isChronicle(stored) ? stored : emptyChronicle()
}

/** Changes the Chronicle, in the session and in the store; a change that returns it as it was writes nothing. */
export async function changeChronicle($: $, change: (c: Chronicle) => Chronicle): Promise<Chronicle> {
  const had = await readChronicle($)
  const next = change(had)
  if (next === had) return had
  await $.store.set(STORE_CHRONICLE, next)
  await update($, chronicleA, () => next)
  return next
}

/** The hit sounds, in the session and in the store: off until turned on. */
const soundA = atom({ plugin: 'token-siege', key: 'isSoundOn' } as const, false)

export async function toggleSound($: $): Promise<void> {
  const next = !(await read($, soundA))
  await update($, soundA, () => next)
  await $.store.set(STORE_SOUND, next)
  $.ui.toast(next ? '🔊 Hit sounds on.' : '🔇 Hit sounds off.')
}

/** $.store key: the last prompts' numbers (never their text), which outlive the session. */
export const STORE_HISTORY = 'token-siege.history'

/** The prompt history kept across sessions; anything stored that doesn't fit is dropped. */
export async function readHistory($: $): Promise<PromptStat[]> {
  const stored = await $.store.get(STORE_HISTORY).catch(() => undefined)
  return Array.isArray(stored) ? stored.filter(isPromptStat) : []
}

export const PANES = {
  tower: { id: 'ts-tower', title: 'Tower' },
  inventory: { id: 'ts-inventory', title: 'Inventory' },
  log: { id: 'ts-battle-log', title: 'Battle log' },
  chronicle: { id: 'ts-chronicle', title: 'Chronicle' },
  ko: { id: 'ts-ko', title: 'Knocked out' },
} as const

/** The panes' night blue, asked of the surface when a pane opens; the panes also paint it themselves. */
export { PANE_BG }

/** The tiny prompt a warm-up sends: it reads the cache, which renews it. */
export const WARM_PROMPT = 'reply with only ok'

/** Opens a pane in the side panel, or closes it when it is already shown: the strip's TOWER, ITEMS and LOG toggle. `beforeOpen` runs only when it opens. */
export async function togglePane($: $, pane: { id: string; title: string }, beforeOpen?: () => Promise<void>): Promise<void> {
  const open = await $.ui.panes()
  if (open.some(p => p.id === pane.id && p.isShown)) {
    await $.ui.close({ id: pane.id })
    return
  }
  await beforeOpen?.()
  await $.ui.open({ id: pane.id, title: pane.title, backgroundColor: PANE_BG })
}

export async function openPane($: $, pane: { id: string; title: string }): Promise<void> {
  await $.ui.open({ id: pane.id, title: pane.title, backgroundColor: PANE_BG })
}

export async function rest($: $): Promise<void> {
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
export async function warmUp($: $): Promise<void> {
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
export async function prepare($: $): Promise<void> {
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
export async function askAi($: $): Promise<void> {
  const plan = await read($, planA)
  if (plan === null) return
  const history = await readHistory($)
  await update($, aiReadA, (): AiRead => ({ state: 'asked', estimate: aiEstimate(aiPrompt(history, plan)), sample: history.length }))
}

export async function cancelAi($: $): Promise<void> {
  await update($, aiReadA, () => null)
}

/** Run it: one Haiku completion over the numbers and the plan; the answer shows what it really used. */
export async function runAi($: $): Promise<void> {
  const plan = await read($, planA)
  if (plan === null || (await read($, aiReadA))?.state === 'running') return
  await update($, aiReadA, () => ({ state: 'running' }))
  const r = await $.model
    .complete({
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

/** The drawer's AI tips; register.tsx declares it too. */
export const skillAiA = atom({ plugin: 'token-siege', key: 'skillAi' } as const, null as SkillAi | null, { shape: 'skill-ai-2' })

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
export async function skillAiEstimateFor($: $, item: InventoryItem): Promise<number | null> {
  const prompt = await skillAiPromptFor($, item)
  return prompt === null ? null : skillAiEstimate(prompt)
}

export async function cancelSkillAi($: $): Promise<void> {
  await update($, skillAiA, () => null)
}

/** One press runs it: one Haiku completion over the skill; the answer shows what it really used. */
export async function runSkillAi($: $, item: InventoryItem): Promise<void> {
  const key = itemKey(item)
  if ((await read($, skillAiA))?.state === 'running') return
  const prompt = await skillAiPromptFor($, item)
  if (prompt === null) {
    await update($, skillAiA, (): SkillAi => ({ key, state: 'failed', why: 'Its SKILL.md could not be read, so nothing was sent.' }))
    return
  }
  await update($, skillAiA, (): SkillAi => ({ key, state: 'running' }))
  const r = await $.model
    .complete({ model: SKILL_AI_MODEL, system: SKILL_AI_SYSTEM, prompt, maxTokens: SKILL_AI_MAX_TOKENS, effort: 'low', timeoutMs: 30_000 })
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

/** WHY? and "Re-prompt it", by blow id; register.tsx declares them too. */
const whyAiA = atom({ plugin: 'token-siege', key: 'whyAi' } as const, {} as Record<string, WhyAi>, { shape: 'why-ai-2' })
const repromptAiA = atom({ plugin: 'token-siege', key: 'repromptAi' } as const, {} as Record<string, RepromptAi>, { shape: 'reprompt-ai-1' })

/** One question to the AI about a blow. */
function askLogAi($: $, system: string, prompt: string, maxTokens: number) {
  return $.model
    .complete({ model: LOG_AI_MODEL, system, prompt, maxTokens, effort: 'low', timeoutMs: 45_000 })
    .catch((err: unknown) => ({ isAnswered: false as const, reason: String(err) }))
}

/** WHY?: asks at once, since its button says the cost. An answer, or a question under way, is never asked again. */
export async function askWhy($: $, blow: Blow): Promise<void> {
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
export async function askReprompt($: $, blow: Blow): Promise<void> {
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

/** "Find my patterns", for the blows the log lists (newest first); register.tsx declares it too. */
const patternsAiA = atom({ plugin: 'token-siege', key: 'patternsAi' } as const, null as PatternsAi | null, { shape: 'patterns-ai-1' })

/** "Find my patterns": asks at once, as WHY? does; a question under way is never asked twice. */
export async function askPatterns($: $, listed: readonly Blow[]): Promise<void> {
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

export async function hideReprompt($: $, blow: Blow): Promise<void> {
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
export async function askBeforeSend($: $, draft: string): Promise<string | null> {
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
      $.ui
        .ask(question, { options: [asIs, better], header: 'Re-prompt' })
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
export async function copy($: $, text: string, surface: Parameters<$['ui']['copy']>[0]['surface']): Promise<void> {
  const done = await $.ui.copy({ text, surface })
  $.ui.toast(done.isCopied ? 'Copied.' : 'Could not copy here.')
}

/** Compact the conversation: Claude's own /compact. */
export async function compact($: $): Promise<void> {
  if (await isBusy($, 'Compact')) return
  await update($, clearAskA, () => false)
  $.ui.toast('Compacting the conversation…')
  await $.command.run({ command: 'compact' })
}

/** Clear, first press: ask, since it wipes the conversation and cannot be undone. */
export async function askClear($: $): Promise<void> {
  await update($, clearAskA, () => true)
}

export async function cancelClear($: $): Promise<void> {
  await update($, clearAskA, () => false)
}

/** Clear, confirmed: Claude's own /clear. */
export async function confirmClear($: $): Promise<void> {
  await update($, clearAskA, () => false)
  if (await isBusy($, 'Clear')) return
  await $.command.run({ command: 'clear' })
}
