// Unit tests for the pure modules: monster thresholds, rot stages, shield
// steps, blow timing and death.

import { expect, test } from 'claude-code/testing'

import { BLOW_MS, pct, phaseAt, phaseStart } from '../hooks/blow'
import { parseExplain, parseFindings } from '../hooks/diagnose'
import { fmtTok } from '../hooks/format'
import { MONSTERS, pickMonster, tokenRange } from '../hooks/monsters'
import { MONSTER_IDS, monsterSvg } from '../hooks/pixels'
import { damageOf, healthText, hpOf, isPromptHeld, isWindowReset, learnFrom, lifeAfter, tokensPerPercent } from '../hooks/rate'
import { situationThought } from '../hooks/situation'
import { cracksOf, isArmored, rotStage } from '../hooks/rot'
import { shieldSteps, ttlOfRequest, warmAdvice } from '../hooks/shield'
import { statusLine } from '../hooks/status'
import { scenerySvg, stripSvg } from '../hooks/strip'
import { towerSvg } from '../hooks/tower'
import { TOWER_ART } from '../hooks/tower-art'
import { addTool, blockedTokens, newTrail, realTokens, trailLine } from '../hooks/trail'

test('monster thresholds pick the strongest one reached', async () => {
  expect(pickMonster(0).id).toBe('goblin')
  expect(pickMonster(9_999).id).toBe('goblin')
  expect(pickMonster(10_000).id).toBe('bees')
  expect(pickMonster(20_000).id).toBe('skeleton')
  expect(pickMonster(30_000).id).toBe('centipede')
  expect(pickMonster(40_000).id).toBe('dragon')
  expect(pickMonster(50_000).id).toBe('troll')
  expect(pickMonster(60_000).id).toBe('ice')
  expect(pickMonster(70_000).id).toBe('spider')
  expect(pickMonster(89_999).id).toBe('spider')
  expect(pickMonster(90_000).id).toBe('hydra')
  expect(pickMonster(100_000).id).toBe('lich')
  expect(pickMonster(199_999).id).toBe('lich')
  expect(pickMonster(200_000).id).toBe('demon')
  expect(pickMonster(5_000_000).id).toBe('demon')
})

test('the bestiary lists eleven monsters, weakest first, each with a sprite', async () => {
  expect(MONSTERS.length).toBe(11)
  for (let i = 1; i < MONSTERS.length; i++) expect(MONSTERS[i]!.min).toBeGreaterThan(MONSTERS[i - 1]!.min)
  expect(tokenRange(MONSTERS[0]!)).toBe('<10k')
  expect(tokenRange(MONSTERS[4]!)).toBe('40k–50k')
  expect(tokenRange(MONSTERS[10]!)).toBe('200k+')
  expect(MONSTER_IDS.length).toBe(11)
  for (const id of MONSTER_IDS) {
    const plain = monsterSvg(id, false)
    const armored = monsterSvg(id, true)
    expect(plain.svg).toMatch(/<rect /)
    expect(armored.svg).toMatch(/#aab7c4/)
    expect(armored.w).toBe(plain.w)
  }
})

test('real tokens are uncached input + output + cache writes; reads are blocked', async () => {
  const u = { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 9000, cache_creation_input_tokens: 400 }
  expect(realTokens(u)).toBe(550)
  expect(blockedTokens(u)).toBe(9000)
  expect(fmtTok(950)).toBe('950')
  expect(fmtTok(9_200)).toBe('9k')
  expect(fmtTok(120_400)).toBe('120k')
  expect(fmtTok(1_800_000)).toBe('1.8M')
})

test('rot stages by context percent, held up by compactions', async () => {
  expect(rotStage(undefined, 0)).toBe('fresh')
  expect(rotStage(24, 0)).toBe('fresh')
  expect(rotStage(25, 0)).toBe('hazy')
  expect(rotStage(49, 0)).toBe('hazy')
  expect(rotStage(50, 0)).toBe('rotting')
  expect(rotStage(74, 0)).toBe('rotting')
  expect(rotStage(75, 0)).toBe('rotten')
  expect(rotStage(5, 2)).toBe('hazy')
  expect(rotStage(5, 3)).toBe('hazy')
  expect(rotStage(5, 4)).toBe('rotting')
  expect(rotStage(80, 4)).toBe('rotten')
  expect(isArmored('rotten')).toBe(true)
  expect(isArmored('rotting')).toBe(false)
  expect(cracksOf(0)).toBe(0)
  expect(cracksOf(3)).toBe(3)
  expect(cracksOf(9)).toBe(4)
})

test('the shield drains in 20 still steps and is empty when the cache busts', async () => {
  const at = 1_000_000
  const five = { at, ttl: '5m' as const }
  expect(shieldSteps(null, at)).toBe(0)
  expect(shieldSteps(five, at)).toBe(20)
  expect(shieldSteps(five, at + 1)).toBe(20)
  expect(shieldSteps(five, at + 15_000)).toBe(19)
  expect(shieldSteps(five, at + 150_000)).toBe(10)
  expect(shieldSteps(five, at + 299_999)).toBe(1)
  expect(shieldSteps(five, at + 300_000)).toBe(0)
  const hour = { at, ttl: '1h' as const }
  expect(shieldSteps(hour, at + 1_800_000)).toBe(10)
  expect(shieldSteps(hour, at + 3_600_000)).toBe(0)
  expect(ttlOfRequest({ ephemeral_1h_input_tokens: 10, ephemeral_5m_input_tokens: 0 }, '5m')).toBe('1h')
  expect(ttlOfRequest({ ephemeral_5m_input_tokens: 10 }, '1h')).toBe('5m')
  expect(ttlOfRequest({}, '1h')).toBe('1h')
  expect(ttlOfRequest({}, undefined)).toBe('5m')
  expect(warmAdvice(hour, at + 60_000).verdict).toBe('wait')
  expect(warmAdvice(hour, at + 55 * 60_000).verdict).toBe('now')
  expect(warmAdvice(hour, at + 61 * 60_000).verdict).toBe('skip')
})

test('one blow lasts 1.8 s in six phases', async () => {
  expect(BLOW_MS).toBe(1800)
  expect(phaseStart('spawn')).toBe(0)
  expect(phaseStart('approach')).toBe(200)
  expect(phaseStart('windup')).toBe(700)
  expect(phaseStart('attack')).toBe(900)
  expect(phaseStart('impact')).toBe(1200)
  expect(phaseStart('retreat')).toBe(1400)
  expect(phaseAt(0).phase).toBe('spawn')
  expect(phaseAt(199).phase).toBe('spawn')
  expect(phaseAt(200).phase).toBe('approach')
  expect(phaseAt(1250).phase).toBe('impact')
  expect(phaseAt(1799).phase).toBe('retreat')
  expect(phaseAt(1800).phase).toBe('done')
  expect(pct('attack', true)).toBe(66.7)
})

test('health, damage stages and death', async () => {
  expect(hpOf(null)).toBeNull()
  expect(hpOf({ percent: 54 })).toBe(46)
  expect(hpOf({ percent: 23.45 })).toBe(76.6)
  expect(hpOf({ percent: 104 })).toBe(0)
  // One stage per 20% of the window used.
  expect(damageOf(null)).toBe(1)
  expect(damageOf(100)).toBe(1)
  expect(damageOf(80.1)).toBe(1)
  expect(damageOf(80)).toBe(2)
  expect(damageOf(60.1)).toBe(2)
  expect(damageOf(60)).toBe(3)
  expect(damageOf(40)).toBe(4)
  expect(damageOf(20)).toBe(5)
  expect(damageOf(0.1)).toBe(5)
  expect(damageOf(0)).toBe('down')

  const alive = { mode: 'alive' as const }
  expect(lifeAfter(alive, 10, false)).toEqual(alive)
  const ko = lifeAfter(alive, 0, false)
  expect(ko.mode).toBe('ko')
  expect(lifeAfter({ mode: 'resting' }, 0, false).mode).toBe('resting')
  expect(lifeAfter({ mode: 'potion' }, 0, false).mode).toBe('potion')
  expect(lifeAfter({ mode: 'resting' }, 0, true).mode).toBe('alive')
  expect(lifeAfter({ mode: 'resting' }, 100, false).mode).toBe('alive')
  expect(isPromptHeld({ mode: 'resting' })).toBe(true)
  expect(isPromptHeld({ mode: 'potion' })).toBe(false)
  expect(isWindowReset({ percent: 90 }, { percent: 2 }, 0)).toBe(true)
  expect(isWindowReset({ percent: 10 }, { percent: 12 }, 0)).toBe(false)
})

test('the tower pane sums up the whole situation', async () => {
  const now = Date.parse('2026-11-27T14:00:00Z')
  const calm = situationThought({
    rate: { percent: 10 },
    life: { mode: 'alive' },
    context: { percent: 5, compactions: 0 },
    shield: null,
    totals: { prompts: 0, real: 0, blocked: 0 },
    blows: [],
    now,
  })
  expect(calm).toContain('good shape')
  expect(calm).toContain('The context is fresh.')
  expect(calm.endsWith('My call: keep going.')).toBe(true)

  const dire = situationThought({
    rate: { percent: 94, resetsAt: '2026-11-27T15:00:00Z' },
    life: { mode: 'alive' },
    context: { percent: 82, tokens: 160000, compactions: 2 },
    shield: { at: now - 60_000, ttl: '5m' },
    totals: { prompts: 30, real: 900000, blocked: 4_000_000 },
    blows: [{ id: 'b1', monster: 'dragon', at: now, text: 'x', real: 120000, blocked: 1, isArmored: true, trail: newTrail() }],
    now,
  })
  expect(dire).toContain('about to hit your limit')
  expect(dire).toContain('context is rotten at 82%')
  expect(dire).toContain('compacted 2 times')
  expect(dire).toContain('cache still holds')
  expect(dire).toContain('30 prompts in')
  expect(dire).toContain('Dragon (-120k)')
  expect(dire).toContain('My call: /clear now')

  const down = situationThought({
    rate: { percent: 100 },
    life: { mode: 'resting' },
    context: { percent: 10, compactions: 0 },
    shield: { at: now - 3_600_000, ttl: '5m' },
    totals: { prompts: 3, real: 1000, blocked: 0 },
    blows: [],
    now,
  })
  expect(down).toContain('resting')
})

test('tokens per 1% are learned until 2% of the window has been seen', async () => {
  let learn = { tokens: 0, percent: 0 }
  expect(tokensPerPercent(learn)).toBeNull()
  learn = learnFrom(learn, 700_000, 1)
  expect(tokensPerPercent(learn)).toBeNull()
  expect(healthText({ percent: 54 }, learn)).toBe('46 / 100 HP · learning')
  learn = learnFrom(learn, 700_000, 1)
  expect(tokensPerPercent(learn)).toBe(700_000)
  expect(healthText({ percent: 40 }, learn)).toBe('~42.0M / 70.0M tok')
  expect(learnFrom(learn, 500, 0)).toEqual(learn)
  expect(learnFrom(learn, 500, -3)).toEqual(learn)
})

test('the trail reads like the battle log row', async () => {
  let t = newTrail(142_000)
  t = { ...t, mainRequests: 9, agents: 2, agentRequests: 31 }
  for (let i = 0; i < 14; i++) t = addTool(t, 'Read')
  for (let i = 0; i < 3; i++) t = addTool(t, 'Bash')
  expect(trailLine(t)).toBe('9 requests · 2 subagents (31 requests) · Read 14, Bash 3 · conversation 142k at start')
})

test('Haiku replies are parsed', async () => {
  expect(parseExplain('Why: it read big files.\nTip: read ranges.')).toEqual({ why: 'it read big files.', tip: 'read ranges.' })
  const f = parseFindings('PROBLEM: huge logs => FIX: tail them\nnoise\nPROBLEM: a => FIX: b')
  expect(f.length).toBe(2)
  expect(f[0]).toEqual({ problem: 'huge logs', fix: 'tail them' })
})

test('the strip draws dim before the first reading and carries the blow', async () => {
  const base = {
    stage: 'fresh' as const,
    cracks: 0,
    damage: 1 as const,
    life: { mode: 'alive' as const },
    hp: null,
    shieldSteps: 0,
    isWorking: false,
    blow: null,
  }
  expect(stripSvg(base)).toMatch(/opacity="0.35"/)
  const hit = stripSvg({
    ...base,
    hp: 46,
    shieldSteps: 20,
    blow: { monster: 'dragon', isArmored: true, real: 120_000, blocked: 1_800_000, hpBefore: 50, hpAfter: 46, elapsedMs: 300 },
  })
  expect(hit).toMatch(/-120k/)
  expect(hit).toMatch(/1\.8M/)
  expect(hit).toMatch(/--d:-300ms/)
  expect(hit).toMatch(/class="a share"/)
  expect(hit).toMatch(/prefers-reduced-motion/)
  expect(hit.length).toBeGreaterThan(1000)
  expect(stripSvg({ ...base, life: { mode: 'resting' }, resetsAt: '2026-11-27T19:05:00Z' })).toMatch(/YOU DIED/)
})

test('the tower shows the picture of its stage, drawn once', async () => {
  const alive = { mode: 'alive' as const }
  for (const stage of [1, 2, 3, 4, 5] as const) {
    const svg = towerSvg(stage, alive)
    expect(svg.split(TOWER_ART[stage - 1]!.paths).length - 1).toBe(1)
    expect(svg).toMatch(/class="a hitflash"[^>]*mask="url\(#tower-mask\)"/)
  }
  expect(towerSvg('down', alive)).toContain(TOWER_ART[4]!.paths)
  expect(towerSvg(1, { mode: 'resting' })).toContain(TOWER_ART[4]!.paths)
  expect(towerSvg(3, { mode: 'potion' })).toMatch(/#e74c3c/)
})

test('the strip is pure vector and fits a surface', async () => {
  // Surfaces drop embedded pictures, and an Svg holds at most 131072 characters.
  const raster = /data:|base64|<image|feImage|foreignObject/
  expect(scenerySvg()).not.toMatch(raster)
  expect(scenerySvg().length).toBeLessThan(131072)
  for (const stage of [1, 2, 3, 4, 5] as const) {
    const svg = towerSvg(stage, { mode: 'alive' })
    expect(svg).not.toMatch(raster)
    expect(svg.length).toBeLessThan(131072 / 2)
  }
})

test('the terminal status line', async () => {
  const line = statusLine({
    rate: { percent: 40, resetsAt: '2026-11-27T19:05:00Z' },
    learn: { tokens: 1_400_000, percent: 2 },
    last: {
      id: '1',
      monster: 'dragon',
      at: 0,
      text: '',
      real: 120_000,
      blocked: 0,
      isArmored: false,
      trail: newTrail(),
    },
    shield: null,
    life: { mode: 'alive' },
    now: 0,
  })
  expect(line).toMatch(/^♥ ~42\.0M \/ 70\.0M tok · resets \d\d:\d\d · 👾 Dragon -120k tok · 🛡 down$/)
})
