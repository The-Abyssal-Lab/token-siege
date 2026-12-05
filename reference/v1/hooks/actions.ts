// What the buttons and commands do: clear, compact, warm up, potion, rest,
// and the two Haiku questions. Each reads state fresh and writes with update.

import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Armed, Blow, Ctx, Diagnosis, Explain, Life, Shield } from '../types'

import { diagnosePrompt, explainPrompt, HAIKU, HAIKU_SYSTEM, parseExplain, parseFindings } from './diagnose'
import { fmtTok } from './format'
import { rotStage } from './rot'
import { isHolding } from './shield'

type $ = EngineInterface

// The values these actions touch, declared as register.tsx declares them.
const contextA = atom({ plugin: 'token-siege', key: 'context' } as const, { compactions: 0 } as Ctx, { shape: 'ctx-1' })
const shieldA = atom({ plugin: 'token-siege', key: 'shield' } as const, null as Shield | null, { shape: 'shield-1' })
const blowsA = atom({ plugin: 'token-siege', key: 'blows' } as const, [] as Blow[], { shape: 'blows-1' })
const lifeA = atom({ plugin: 'token-siege', key: 'life' } as const, { mode: 'alive' } as Life, { shape: 'life-1' })
const busyA = atom({ plugin: 'token-siege', key: 'isBusy' } as const, false)
const explainA = atom({ plugin: 'token-siege', key: 'explain' } as const, {} as Record<string, Explain>, { shape: 'explain-1' })
const diagnosisA = atom({ plugin: 'token-siege', key: 'diagnosis' } as const, null as Diagnosis | null, { shape: 'diag-1' })
const armedA = atom(
  { plugin: 'token-siege', key: 'armed' } as const,
  { clearUntil: 0, warmConfirm: false, rotChoice: false } as Armed,
  { shape: 'armed-1' },
)

export const PANES = {
  tower: { id: 'ts-tower', title: 'Tower' },
  log: { id: 'ts-battle-log', title: 'Battle log' },
  bestiary: { id: 'ts-bestiary', title: 'Bestiary' },
  ko: { id: 'ts-ko', title: 'Knocked out' },
} as const

export const PANE_BG = '#1b2246'

/** Opens a pane, or closes it when it is already the one shown: the strip's buttons toggle. */
export async function togglePane($: $, pane: { id: string; title: string }): Promise<void> {
  const open = await $.ui.panes()
  if (open.some(p => p.id === pane.id && p.isShown)) {
    await $.ui.close({ id: pane.id })
    return
  }
  await $.ui.open({ id: pane.id, title: pane.title, backgroundColor: PANE_BG })
}

export async function openPane($: $, pane: { id: string; title: string }): Promise<void> {
  await $.ui.open({ id: pane.id, title: pane.title, backgroundColor: PANE_BG })
}

async function isBusy($: $, what: string): Promise<boolean> {
  if (await read($, busyA)) {
    $.ui.toast(`${what} waits: Claude is still working on a prompt.`)
    return true
  }
  return false
}

/** Clear needs a second press within 3 s. */
export async function pressClear($: $): Promise<void> {
  const now = await $.clock.now()
  const armed = await read($, armedA)
  if (armed.clearUntil < now) {
    await update($, armedA, a => ({ ...a, clearUntil: now + 3000 }))
    $.clock.after(3100, () => void update($, armedA, a => (a.clearUntil <= now + 3000 ? { ...a, clearUntil: 0 } : a)))
    return
  }
  await update($, armedA, a => ({ ...a, clearUntil: 0, rotChoice: false }))
  if (await isBusy($, 'Clear')) return
  await $.command.run({ command: 'clear' })
}

/** Compact; when the context is rotten, ask first: Compact / Clear / Cancel. */
export async function pressCompact($: $, isChoice = false): Promise<void> {
  if (await isBusy($, 'Compact')) return
  const ctx = await read($, contextA)
  if (!isChoice && rotStage(ctx.percent, ctx.compactions) === 'rotten') {
    await update($, armedA, a => ({ ...a, rotChoice: true }))
    return
  }
  await update($, armedA, a => ({ ...a, rotChoice: false }))
  $.ui.toast('Compacting the conversation…')
  await $.command.run({ command: 'compact' })
}

export async function cancelRotChoice($: $): Promise<void> {
  await update($, armedA, a => ({ ...a, rotChoice: false }))
}

/** Warm up: a confirm with the cost and the saving first, then a tiny prompt. */
export async function pressWarm($: $, isConfirmed: boolean): Promise<void> {
  if (await isBusy($, 'Warm up')) return
  const shield = await read($, shieldA)
  if (!isHolding(shield, await $.clock.now())) {
    $.ui.toast('The cache is down: a warm-up would only write it again.')
    return
  }
  if (!isConfirmed) {
    await update($, armedA, a => ({ ...a, warmConfirm: true }))
    return
  }
  await update($, armedA, a => ({ ...a, warmConfirm: false }))
  await $.prompt.submit({ text: 'reply with only ok' })
}

export async function cancelWarm($: $): Promise<void> {
  await update($, armedA, a => ({ ...a, warmConfirm: false }))
}

export async function drinkPotion($: $): Promise<string> {
  const life = await read($, lifeA)
  if (life.mode === 'alive') return 'Your tower stands: no potion needed.'
  await update($, lifeA, () => ({ mode: 'potion' }))
  await $.ui.close({ id: PANES.ko.id })
  return '🧪 You drink a potion. Scaffolding holds the tower up: prompts are allowed again.'
}

export async function rest($: $): Promise<void> {
  await update($, lifeA, () => ({ mode: 'resting' }))
  await $.ui.close({ id: PANES.ko.id })
}

/** "?" on a battle-log row: asks Haiku once, kept on the blow. */
export async function explainBlow($: $, blow: Blow): Promise<void> {
  const have = (await read($, explainA))[blow.id]
  if (have && (have.isPending || have.why)) return
  await update($, explainA, all => ({ ...all, [blow.id]: { isPending: true } }))
  const r = await $.model.complete({
    model: HAIKU,
    system: HAIKU_SYSTEM,
    prompt: explainPrompt(blow),
    maxTokens: 300,
    effort: 'low',
    timeoutMs: 30_000,
  })
  const answer: Explain = r.isAnswered
    ? { isPending: false, ...parseExplain(r.text) }
    : { isPending: false, error: `Haiku gave no answer (${r.reason}).` }
  if (r.isAnswered && !answer.why && !answer.tip) answer.why = r.text.trim().slice(0, 300)
  await update($, explainA, all => ({ ...all, [blow.id]: answer }))
}

/** "Find what's costing me": Haiku reads the last ten trails and the context. */
export async function diagnose($: $): Promise<void> {
  const prior = await read($, diagnosisA)
  if (prior?.isPending) return
  await update($, diagnosisA, d => ({ findings: d?.findings ?? [], isPending: true }))
  const blows = await read($, blowsA)
  const usage = await $.session.usage({ breakdown: 'summary' }).catch(() => $.session.usage())
  const breakdown = usage.context.breakdown
  const context = breakdown
    ? `${breakdown.percentage}% used (${fmtTok(breakdown.totalTokens)} of ${fmtTok(breakdown.maxTokens)}); ` +
      breakdown.categories
        .filter(c => c.kind === 'used' && c.tokens > 0)
        .sort((a, b) => b.tokens - a.tokens)
        .slice(0, 6)
        .map(c => `${c.name} ${fmtTok(c.tokens)}`)
        .join(', ')
    : `${usage.context.percent ?? 0}% used`
  const r = await $.model.complete({
    model: HAIKU,
    system: HAIKU_SYSTEM,
    prompt: diagnosePrompt(blows, context),
    maxTokens: 600,
    effort: 'low',
    timeoutMs: 45_000,
  })
  const at = await $.clock.now()
  await update($, diagnosisA, () =>
    r.isAnswered
      ? { isPending: false, findings: parseFindings(r.text), at }
      : { isPending: false, findings: [], at, error: `Haiku gave no answer (${r.reason}).` },
  )
}

export async function copy($: $, text: string, surface: Parameters<$['ui']['copy']>[0]['surface']): Promise<void> {
  const done = await $.ui.copy({ text, surface })
  $.ui.toast(done.isCopied ? 'Copied.' : 'Could not copy here.')
}
