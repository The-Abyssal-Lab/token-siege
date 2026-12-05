// token-siege: your Claude usage as a pixel-art tower-defense game.
//
// The tower is your 5-hour window. Each prompt, once its work is done
// (subagents included), sends one monster that hits for the prompt's real
// tokens (uncached input + output + cache writes); cache reads are what the
// shield blocked. The context's fill rots the sky. See README.md.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Armed, Blow, Ctx, Diagnosis, Explain, Learn, Life, Rate, Shield, Totals, Trail } from '../types'

import {
  cancelRotChoice,
  cancelWarm,
  copy,
  diagnose,
  drinkPotion,
  explainBlow,
  openPane,
  PANE_BG,
  PANES,
  pressClear,
  pressCompact,
  pressWarm,
  rest,
  togglePane,
} from './actions'
import { BLOW_MS, isBlowRunning } from './blow'
import { fmtClock, fmtTok } from './format'
import { pickMonster } from './monsters'
import { damageOf, hpOf, isPromptHeld, isWindowReset, learnFrom, lifeAfter } from './rate'
import { cracksOf, isArmored, rotStage } from './rot'
import { shieldSteps, ttlOfRequest } from './shield'
import { statusLine } from './status'
import { scenerySvg, stripAlt, stripSvg } from './strip'
import { addSkill, addTool, blockedTokens, newTrail, realTokens } from './trail'
import { battleLogPane, bestiaryPane, koPane, towerPane } from './views'

type $ = EngineInterface

// The session values the strip, the status line and the panes draw from.
// actions.ts declares the ones it touches the same way: the same reference
// and shape tag name the same value. Change a shape tag when its value's
// fields change: it declines what an earlier version stored.
const rateA = atom({ plugin: 'token-siege', key: 'rate' } as const, null as Rate | null, { shape: 'rate-1' })
const contextA = atom({ plugin: 'token-siege', key: 'context' } as const, { compactions: 0 } as Ctx, { shape: 'ctx-1' })
const shieldA = atom({ plugin: 'token-siege', key: 'shield' } as const, null as Shield | null, { shape: 'shield-1' })
const shieldStepA = atom({ plugin: 'token-siege', key: 'shieldStep' } as const, 0)
const blowA = atom({ plugin: 'token-siege', key: 'blow' } as const, null as Blow | null, { shape: 'blow-1' })
const blowsA = atom({ plugin: 'token-siege', key: 'blows' } as const, [] as Blow[], { shape: 'blows-1' })
const totalsA = atom({ plugin: 'token-siege', key: 'totals' } as const, { prompts: 0, real: 0, blocked: 0 } as Totals, {
  shape: 'totals-1',
})
const learnA = atom({ plugin: 'token-siege', key: 'learn' } as const, { tokens: 0, percent: 0 } as Learn, { shape: 'learn-1' })
const lifeA = atom({ plugin: 'token-siege', key: 'life' } as const, { mode: 'alive' } as Life, { shape: 'life-1' })
const busyA = atom({ plugin: 'token-siege', key: 'isBusy' } as const, false)
const stripClosedA = atom({ plugin: 'token-siege', key: 'isStripClosed' } as const, false)
const explainA = atom({ plugin: 'token-siege', key: 'explain' } as const, {} as Record<string, Explain>, { shape: 'explain-1' })
const diagnosisA = atom({ plugin: 'token-siege', key: 'diagnosis' } as const, null as Diagnosis | null, { shape: 'diag-1' })
const armoredViewA = atom({ plugin: 'token-siege', key: 'isArmoredView' } as const, false)
const armedA = atom(
  { plugin: 'token-siege', key: 'armed' } as const,
  { clearUntil: 0, warmConfirm: false, rotChoice: false } as Armed,
  { shape: 'armed-1' },
)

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
  isMainDone: boolean
}

const COMMANDS = [
  { name: 'tower', description: 'Token Siege: open the Tower pane (session, health, context, cache)' },
  { name: 'battle-log', description: 'Token Siege: open the Battle log (the last 10 blows)' },
  { name: 'bestiary', description: 'Token Siege: open the Bestiary (every monster)' },
  { name: 'potion', description: 'Token Siege: drink a potion and keep prompting after a knock-out' },
] as const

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
/** The strip picture of the blow now playing, drawn once. */
let frozen: { id: string; source: string; alt: string } | null = null

// ---------------------------------------------------------------- rate

async function refreshStatus($: $): Promise<void> {
  const surfaces = await $.session.surfaces()
  if (!surfaces.includes('terminal')) return
  const blows = await read($, blowsA)
  $.ui.status(
    statusLine({
      rate: await read($, rateA),
      learn: await read($, learnA),
      last: blows[0],
      shield: await read($, shieldA),
      life: await read($, lifeA),
      now: await $.clock.now(),
    }),
  )
}

async function applyRate($: $, rate: Rate | null): Promise<void> {
  if (rate === null) return
  const before = await read($, rateA)
  const now = await $.clock.now()
  const isReset = isWindowReset(before, rate, now)
  if (before?.percent !== rate.percent || before?.resetsAt !== rate.resetsAt) await update($, rateA, () => rate)
  const totals = await read($, totalsA)
  if (totals.percentAtStart === undefined || isReset) await update($, totalsA, t => ({ ...t, percentAtStart: rate.percent }))
  await applyLife($, hpOf(rate), isReset)
}

async function applyLife($: $, hp: number | null, isReset: boolean): Promise<void> {
  const life = await read($, lifeA)
  const next = lifeAfter(life, hp, isReset)
  if (next.mode === life.mode) return
  await update($, lifeA, () => next)
  if (next.mode === 'ko') {
    $.ui.toast('💥 KNOCKED OUT: your 5-hour window is spent.')
    await $.ui
      .open({ id: PANES.ko.id, title: PANES.ko.title, focus: true, closeOnEscape: true, backgroundColor: PANE_BG })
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

  const ctx = await read($, contextA)
  const m = pickMonster(fight.real)
  const now = await $.clock.now()
  const trail: Trail = { ...fight.trail, agents: fight.agentIds.size }
  const blow = {
    id: fight.id,
    monster: m.id,
    at: now,
    text: fight.text.slice(0, 120),
    real: fight.real,
    blocked: fight.blocked,
    isArmored: isArmored(rotStage(ctx.percent, ctx.compactions)),
    trail,
    hpBefore: fight.hpBefore,
    hpAfter: hpOf(rate) ?? undefined,
  }
  await update($, blowsA, list => [blow, ...list].slice(0, 50))
  await update($, blowA, () => blow)
  await update($, totalsA, t => ({ ...t, prompts: t.prompts + 1, real: t.real + blow.real, blocked: t.blocked + blow.blocked }))

  // Learn tokens per 1% from this prompt's move of the window.
  if (rate && fight.percentBefore !== undefined) {
    const moved = rate.percent - fight.percentBefore
    const learned = learnFrom(await read($, learnA), fight.real, moved)
    await update($, learnA, () => learned)
    await $.store.set(STORE_LEARN, learned)
  }

  $.ui.toast(
    `${m.emoji} ${m.name}${blow.isArmored ? ' (armored)' : ''} hit for ${fmtTok(blow.real)} tok · 🛡 ${fmtTok(blow.blocked)} blocked`,
  )
  $.clock.after(BLOW_MS + 150, () => void update($, blowA, b => (b?.id === blow.id ? null : b)))
  await refreshStatus($)
}

// ---------------------------------------------------------------- tick

async function tick($: $): Promise<void> {
  const now = await $.clock.now()
  const step = shieldSteps(await read($, shieldA), now)
  if (step !== (await read($, shieldStepA))) await update($, shieldStepA, () => step)
  const rate = await read($, rateA)
  if (rate?.resetsAt && Date.parse(rate.resetsAt) <= now) {
    await update($, rateA, () => ({ percent: 0 }))
    await applyLife($, 100, true)
    await update($, totalsA, t => ({ ...t, percentAtStart: 0 }))
  }
  const blow = await read($, blowA)
  if (blow && !isBlowRunning(blow.at, now - 500)) await update($, blowA, () => null)
  await refreshStatus($)
}

export const register: Register = on => {
  // ---------------------------------------------------------------- session

  on('session.start', async ($, e, next) => {
    for (const c of COMMANDS) await $.command.register(c)
    const stored = await $.store.get(STORE_LEARN)
    if (isLearn(stored) && (await read($, learnA)).percent === 0) await update($, learnA, () => stored)
    const usage = await $.session.usage()
    await applyContext($, usage.context)
    await applyRate($, fiveHour(usage.rateLimits))
    $.clock.every(5000, () => void tick($))
    await refreshStatus($)
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await applyContext($, e.context)
    await applyRate($, fiveHour(e.rateLimits))
    if (e.changed.includes('rateLimits')) await refreshStatus($)
    return next(e)
  })

  on('session.compact', async ($, e, next) => {
    const r = await next(e)
    if (r.skip === undefined && e.trigger !== 'precompute' && e.agentId === undefined) {
      await update($, contextA, c => ({ ...c, compactions: c.compactions + 1 }))
    }
    return r
  })

  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
      // A new conversation: its counts, its cache and its sky start over.
      current = null
      openAgents.clear()
      const rate = await read($, rateA)
      await update($, totalsA, () => ({ prompts: 0, real: 0, blocked: 0, percentAtStart: rate?.percent }))
      await update($, blowsA, () => [])
      await update($, blowA, () => null)
      await update($, contextA, () => ({ compactions: 0 }))
      await update($, shieldA, () => null)
      await update($, shieldStepA, () => 0)
      await update($, explainA, () => ({}))
      await update($, diagnosisA, () => null)
      await update($, armedA, () => ({ clearUntil: 0, warmConfirm: false, rotChoice: false }))
    }
    return next(e)
  })

  // ---------------------------------------------------------------- prompts

  on('prompt.submit', async ($, e, next) => {
    const life = await read($, lifeA)
    const isTyped = e.origin.kind === 'composer' || e.origin.kind === 'bridge' || e.origin.kind === 'sdk'
    if (isPromptHeld(life) && isTyped && e.command === undefined && e.isMeta === undefined) {
      const rate = await read($, rateA)
      const until = rate?.resetsAt ? ` until ${fmtClock(rate.resetsAt)}` : ' until the reset'
      return { drop: `🪦 Your tower rests${until}: prompts wait for the reset. /potion to fight on.` }
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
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
  })

  on('turn.step', async function* ($, e, next) {
    const sentAt = await $.clock.now()
    const r = yield* next(e)
    const u = r.usage
    if (u === null) return r
    if (current !== null) {
      current.real += realTokens(u)
      current.blocked += blockedTokens(u)
      if (e.agentId === undefined) current.trail = { ...current.trail, mainRequests: current.trail.mainRequests + 1 }
      else {
        current.agentIds.add(e.agentId)
        current.trail = { ...current.trail, agentRequests: current.trail.agentRequests + 1 }
      }
    }
    // Each main-loop request that touches the cache refills the shield.
    if (e.agentId === undefined && u.cache_read_input_tokens + u.cache_creation_input_tokens > 0) {
      const prev = await read($, shieldA)
      const shield = { at: sentAt, ttl: ttlOfRequest(u, prev?.ttl) }
      await update($, shieldA, () => shield)
      await update($, shieldStepA, () => 20)
    }
    return r
  })

  on('tool.call', async ($, e, next) => {
    const fight = current
    if (fight !== null) fight.trail = addTool(fight.trail, String(e.tool))
    if (String(e.tool) !== 'Skill') return next(e)
    const r = await next(e)
    const name = String((e as { skill?: unknown }).skill ?? 'skill')
    if (fight !== null && r.deny === undefined) fight.trail = addSkill(fight.trail, name, (r.text ?? '').length)
    return r
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) {
      openAgents.delete(e.agentId)
    } else {
      await update($, busyA, () => false)
      if (current !== null) current.isMainDone = true
    }
    const r = await next(e)
    await finalize($)
    return r
  })

  // ---------------------------------------------------------------- commands

  on('command.run', { command: 'tower' }, async $ => {
    await openPane($, PANES.tower)
    return { text: '🏰 Tower pane opened.' }
  })
  on('command.run', { command: 'battle-log' }, async $ => {
    await openPane($, PANES.log)
    return { text: '📜 Battle log opened.' }
  })
  on('command.run', { command: 'bestiary' }, async $ => {
    await openPane($, PANES.bestiary)
    return { text: '📖 Bestiary opened.' }
  })
  on('command.run', { command: 'potion' }, async $ => {
    const text = await drinkPotion($)
    await refreshStatus($)
    return { text }
  })

  // ---------------------------------------------------------------- strip

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface === 'terminal' || e.props.hasSurvey) return next(e)
    const ui = $.ui.resolve(e)
    if (!('Svg' in ui)) return next(e)
    const { Box, Button, Svg, Text } = ui
    if (await read($, stripClosedA)) {
      return (
        <Box key="ts-closed" flexDirection="row">
          <Button key="ts-open" label="⚔️ Open Token Siege" onPress={() => update($, stripClosedA, () => false)} />
        </Box>
      )
    }
    const [rate, ctx, steps, blow, life] = [
      await read($, rateA),
      await read($, contextA),
      await read($, shieldStepA),
      await read($, blowA),
      await read($, lifeA),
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
      isWorking: e.props.isWorking,
      resetsAt: rate?.resetsAt,
      blow:
        blow && isBlowRunning(blow.at, now)
          ? {
              monster: blow.monster,
              isArmored: blow.isArmored,
              real: blow.real,
              blocked: blow.blocked,
              hpBefore: blow.hpBefore,
              hpAfter: blow.hpAfter,
              elapsedMs: now - blow.at,
            }
          : null,
    }
    // While a blow plays, keep the picture exactly as first drawn: any other
    // change (the bars, the turn ending) would reload the image and restart
    // or jump the animation. The new values show once the blow is over.
    let picture: { source: string; alt: string }
    if (blow && view.blow) {
      if (frozen?.id !== blow.id) frozen = { id: blow.id, source: stripSvg(view), alt: stripAlt(view) }
      picture = frozen
    } else {
      frozen = null
      picture = { source: stripSvg(view), alt: stripAlt(view) }
    }
    return (
      <Box key="ts-strip" flexDirection="column" width="100%">
        {/* Behind: the static scenery, built once. In front: the animated, see-through strip. */}
        {/* A real alt: a blank one counts as missing, and the app drops the Svg. */}
        <Svg key="ts-scenery" source={scenerySvg()} alt="Battlefield scenery" />
        <Box key="ts-front" position="absolute" top={0} left={0} right={0}>
          <Svg key="ts-battle" source={picture.source} alt={picture.alt} />
        </Box>
        <Box position="absolute" top={0} right={2} flexDirection="row" gap={1} padding={1}>
          <Button key="ts-tower" onPress={() => togglePane($, PANES.tower)}>
            <Text size="title">🏰</Text>
          </Button>
          <Button key="ts-log" onPress={() => togglePane($, PANES.log)}>
            <Text size="title">📜</Text>
          </Button>
          <Button key="ts-bestiary" onPress={() => togglePane($, PANES.bestiary)}>
            <Text size="title">📖</Text>
          </Button>
          <Button key="ts-close" onPress={() => update($, stripClosedA, () => true)}>
            <Text size="title">✖</Text>
          </Button>
        </Box>
      </Box>
    )
  })

  // ---------------------------------------------------------------- panes

  on('ui.render', { component: 'Pane', requestId: PANES.tower.id }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const data = {
      sessionId: await $.session.id(),
      totals: await read($, totalsA),
      rate: await read($, rateA),
      learn: await read($, learnA),
      context: await read($, contextA),
      shield: await read($, shieldA),
      blows: await read($, blowsA),
      armed: await read($, armedA),
      now: await $.clock.now(),
      isBusy: await read($, busyA),
      life: await read($, lifeA),
    }
    await read($, shieldStepA) // redraw as the shield drains
    return towerPane(ui, data, {
      clear: () => void pressClear($),
      compact: isChoice => void pressCompact($, isChoice),
      cancelRot: () => void cancelRotChoice($),
      warm: isConfirmed => void pressWarm($, isConfirmed),
      cancelWarm: () => void cancelWarm($),
    })
  })

  on('ui.render', { component: 'Pane', requestId: PANES.log.id }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const data = {
      blows: await read($, blowsA),
      totals: await read($, totalsA),
      explain: await read($, explainA),
      diagnosis: await read($, diagnosisA),
    }
    return battleLogPane(ui, data, {
      ask: blow => void explainBlow($, blow),
      diagnose: () => void diagnose($),
      copy: text => void copy($, text, e.surface),
    })
  })

  on('ui.render', { component: 'Pane', requestId: PANES.bestiary.id }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const isArmoredView = await read($, armoredViewA)
    return bestiaryPane(ui, isArmoredView, v => void update($, armoredViewA, () => v))
  })

  on('ui.render', { component: 'Pane', requestId: PANES.ko.id }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const life = await read($, lifeA)
    const rate = await read($, rateA)
    return koPane(ui, life, rate?.resetsAt, {
      potion: () =>
        void drinkPotion($).then(text => {
          $.ui.toast(text)
          return refreshStatus($)
        }),
      rest: () => void rest($).then(() => refreshStatus($)),
    })
  })
}
