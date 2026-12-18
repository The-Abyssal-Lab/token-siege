// Unit tests for the pure modules: tokens, rot stages, shield steps, blow
// timing, death and the strip. The v1 monster, pane and Haiku tests are kept
// in reference/v1/tests.

import { expect, test } from 'claude-code/testing'

import { HORROR_ATTACK_X, HORROR_HIT_X, HORROR_POOL_X, horrorSvg } from '../hooks/abyssal-horror'
import { HORROR_FRAME, HORROR_SCALE, HORROR_SHEETS } from '../hooks/abyssal-horror-art'
import { endedIn, settled, taskStarted, withoutTasks, withTask } from '../hooks/background'
import { BLOW_GRACE_MS, BLOW_MS, pct, phaseAt, phaseStart } from '../hooks/blow'
import { PANEL_WORD, TILE_H, TILE_W, tileSvg } from '../hooks/buttons'
import { pixelButton, pixelText, segBar } from '../hooks/pixel-ui'
import { firstFrame, portrait } from '../hooks/portrait'
import { fmtTok, fmtDuration } from '../hooks/format'
import { GOBLIN_ATTACK_X, GOBLIN_START_X, goblinSvg } from '../hooks/goblin'
import { GOBLIN_SHEETS } from '../hooks/goblin-art'
import { HELPER_SIZE, helperLag, helpersFor, MAX_HELPERS } from '../hooks/helpers'
import { usedSkills } from '../hooks/inventory'
import { parseWhy, whyEstimate, whyPrompt } from '../hooks/log-ai'
import { MONSTERS, monsterAlt, monsterFor } from '../hooks/monsters'
import { BEE_ATTACK, BEE_EXIT, BEE_START, beeAt, beeSvg } from '../hooks/poison-bee'
import { KING_ATTACK_X, KING_HIT_X, KING_LEAVE_X, KING_START_X, kingSvg } from '../hooks/skeleton-king'
import { KING_FRAME, KING_SCALE, KING_SHEETS } from '../hooks/skeleton-king-art'
import { SKELETON_ATTACK_X, SKELETON_START_X, skeletonSvg } from '../hooks/skeleton-warrior'
import { SKELETON_FRAME, SKELETON_SCALE, SKELETON_SHEETS } from '../hooks/skeleton-warrior-art'
import { SPIDER_ATTACK_X, SPIDER_CLIMB_X, SPIDER_LAND_X, spiderSvg } from '../hooks/spider'
import { SPIDER_FRAME, SPIDER_SCALE, SPIDER_SHEETS } from '../hooks/spider-art'
import { GOLEM_ATTACK_X, GOLEM_RISE_X, GOLEM_SINK_X, golemSvg } from '../hooks/stone-golem'
import { GOLEM_FRAME, GOLEM_SCALE, GOLEM_SHEETS } from '../hooks/stone-golem-art'
import { BEE_FRAME, BEE_SCALE, BEE_SHEETS } from '../hooks/poison-bee-art'
import {
  AI_MAX_TOKENS,
  AI_SYSTEM,
  aiEstimate,
  aiPrompt,
  cacheLine,
  contextLine,
  patternLine,
  preparePlan,
  type PromptStat,
  pushHistory,
  reserveLine,
} from '../hooks/preflight'
import { damageOf, healthText, hpOf, isPromptHeld, isWindowReset, learnFrom, lifeAfter, tokensPerPercent } from '../hooks/rate'
import {
  draftOf,
  isFollowUp,
  keptText,
  parseReprompt,
  REPROMPT_MAX_CHARS,
  repromptEstimate,
  repromptMaxTokens,
  repromptPrompt,
  roughOf,
} from '../hooks/reprompt'
import { cracksOf, isArmored, rotStage, rotSuggestion } from '../hooks/rot'
import { conflictOf, heavyRuleOf, includesOf, type MemoryDoc, rulesCheck, RULES_HEAVY_TOKENS, setupGapOf } from '../hooks/rules'
import { shieldSteps, ttlOfRequest, warmAdvice, warmVerdict } from '../hooks/shield'
import { statusLine } from '../hooks/status'
import { barsLayerSvg, hitSvg, scenerySvg, stripAlt, stripSvg } from '../hooks/strip'
import { towerHitSvg, towerSvg } from '../hooks/tower'
import { TOWER_ART } from '../hooks/tower-art'
import { reserveOf, rotOf, wardOf } from '../hooks/towerlog'
import { addTool, blockedTokens, deeds, newTrail, realTokens, trailLine } from '../hooks/trail'
import { reserveRingSvg, wardSvg } from '../hooks/ward-art'
import { frontmatter, type SkillCheckInput, skillCheck, skillRefs } from '../hooks/skill-check'
import { parseSkillTips, SKILL_AI_MAX_CHARS, SKILL_AI_MAX_TOKENS, skillAiEstimate, skillAiPrompt } from '../hooks/skill-ai'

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

test('warming up is worth it only in the last stretch of a warm cache over a big context', async () => {
  const at = 1_000_000
  const five = { at, ttl: '5m' as const }
  // Cold: never.
  expect(warmVerdict(null, at, 80_000).label).toBe('NOT WORTH IT')
  expect(warmVerdict(five, at + 300_000, 80_000).label).toBe('NOT WORTH IT')
  // Warm, plenty of time left: not yet.
  expect(warmVerdict(five, at + 60_000, 80_000).label).toBe('NOT YET')
  // Last 2 minutes over a big context: worth it, with the numbers.
  const now = warmVerdict(five, at + 240_000, 84_000)
  expect(now.label).toBe('WORTH IT')
  expect(now.why).toMatch(/1 min/)
  expect(now.why).toMatch(/84k/)
  // Last 2 minutes over a tiny context: rewriting costs little.
  expect(warmVerdict(five, at + 240_000, 1_200).label).toBe('NOT WORTH IT')
  expect(warmVerdict(five, at + 240_000, undefined).label).toBe('NOT WORTH IT')
})

test('the sheet suggests Compact once the context rots, Clear when compacting no longer holds it', async () => {
  expect(rotSuggestion('fresh', 0)).toBe(null)
  expect(rotSuggestion('hazy', 3)).toBe(null)
  expect(rotSuggestion('rotting', 0)).toBe('compact')
  expect(rotSuggestion('rotting', 4)).toBe('clear')
  expect(rotSuggestion('rotten', 1)).toBe('compact')
  expect(rotSuggestion('rotten', 2)).toBe('clear')
})

test('one blow lasts 5 s in six phases, set by the goblin', async () => {
  expect(BLOW_MS).toBe(5000)
  expect(phaseStart('spawn')).toBe(0)
  expect(phaseStart('approach')).toBe(200)
  expect(phaseStart('windup')).toBe(2600)
  expect(phaseStart('attack')).toBe(2800)
  expect(phaseStart('impact')).toBe(2950)
  expect(phaseStart('retreat')).toBe(3400)
  expect(phaseAt(0).phase).toBe('spawn')
  expect(phaseAt(199).phase).toBe('spawn')
  expect(phaseAt(200).phase).toBe('approach')
  expect(phaseAt(3000).phase).toBe('impact')
  expect(phaseAt(4999).phase).toBe('retreat')
  expect(phaseAt(5000).phase).toBe('done')
  expect(pct('attack', true)).toBe(59)
  // The hit lands on the attack sheet's swoosh, frame 4 (300 to 400 ms in at 10 FPS).
  const intoAttack = phaseStart('impact') - phaseStart('windup')
  expect(Math.floor(intoAttack / 100)).toBe(3)
})

test('the goblin walks in, strikes at the tower and runs off', async () => {
  const svg = goblinSvg(0)
  // Pure vector, on a layer of its own that fits one Svg.
  expect(svg).not.toMatch(/data:|base64|<image|feImage|foreignObject/)
  expect(svg.length).toBeLessThan(131072)
  expect(svg).toMatch(/viewBox="0 0 300 64"/)
  // All three sheets, each shown one 32-cell frame at a time, at 10 FPS.
  for (const sheet of Object.values(GOBLIN_SHEETS)) expect(svg.split(sheet).length - 1).toBe(1)
  expect(svg).toMatch(/<clipPath id="goblin-frame"><rect width="32" height="32"\/>/)
  expect(svg).toMatch(/gf-walk 800ms steps\(1\)/)
  expect(svg).toMatch(/gf-attack 800ms steps\(1\) calc\(var\(--d\) \+ 2600ms\) 1 both/)
  expect(svg).toMatch(/gf-retreat 800ms steps\(1\) calc\(var\(--d\) \+ 3400ms\) infinite/)
  // Fades in at x 179, strikes at x 261 (next to the tower at x 270), runs 70 px back.
  expect(GOBLIN_START_X).toBe(179)
  expect(GOBLIN_ATTACK_X).toBe(261)
  expect(svg).toMatch(/0%\{transform:translate\(179px,40\.125px\);opacity:0\}/)
  expect(svg).toMatch(/transform:translate\(261px,40\.125px\)/)
  expect(svg).toMatch(/100%\{transform:translate\(191px,40\.125px\);opacity:0\}/)
  // A redraw mid-blow picks up where the blow is, and reduced motion stands it still at the tower.
  expect(goblinSvg(1200)).toMatch(/--d:-1200ms/)
  expect(goblinSvg(99_999)).toMatch(/--d:-5000ms/)
  expect(svg).toMatch(/prefers-reduced-motion[^}]*\{[^}]*animation:none!important\}\.gm\{transform:translate\(261px/)
  // The battle layer itself still draws no monster.
  const view = { stage: 'fresh' as const, cracks: 0, damage: 1 as const, life: { mode: 'alive' as const }, hp: 80, shieldSteps: 0, contextPercent: 0, isWorking: false }
  expect(stripSvg({ ...view, blow: { real: 10, blocked: 0, elapsedMs: 0 } })).not.toMatch(/goblin/)
})

test('the poison bee flies in, sprays the tower and backs away', async () => {
  const svg = beeSvg(0)
  // Pure vector, on a layer of its own that fits one Svg.
  expect(svg).not.toMatch(/data:|base64|<image|feImage|foreignObject/)
  expect(svg.length).toBeLessThan(131072)
  expect(svg).toMatch(/viewBox="0 0 300 64"/)
  // All three sheets, each shown one 32-cell frame at a time.
  for (const sheet of Object.values(BEE_SHEETS)) expect(svg.split(sheet).length - 1).toBe(1)
  expect(svg).toMatch(/<clipPath id="bee-frame"><rect width="32" height="32"\/>/)
  // The wings beat at 20 FPS; the attack runs on the goblin's clock, so the hit lands on its spray (frame 4).
  expect(svg).toMatch(/gf-fly 400ms steps\(1\) var\(--d\) infinite/)
  expect(svg).toMatch(/gf-attack 800ms steps\(1\) calc\(var\(--d\) \+ 2600ms\) 1 both/)
  // The retreat plays once: the bee shrinks in it, so a loop would pop it back to full size.
  expect(svg).toMatch(/gf-retreat 1600ms steps\(1\) calc\(var\(--d\) \+ 3400ms\) 1 both/)
  // A redraw mid-blow picks up where the blow is, and reduced motion hangs it still at the tower.
  expect(beeSvg(1200)).toMatch(/--d:-1200ms/)
  expect(beeSvg(99_999)).toMatch(/--d:-5000ms/)
  expect(svg).toMatch(/prefers-reduced-motion[^}]*\{[^}]*animation:none!important\}\.gm\{transform:translate\(255px,16px\)/)
})

test('the bee holds still to strike, and its whole path stays on the strip', async () => {
  const half = (BEE_FRAME * BEE_SCALE) / 2
  expect(half).toBe(10)
  expect(beeAt(0)).toEqual(BEE_START)
  for (let ms = phaseStart('windup'); ms <= phaseStart('retreat'); ms += 50) expect(beeAt(ms)).toEqual(BEE_ATTACK)
  expect(beeAt(BLOW_MS).x).toBe(BEE_EXIT.x)
  for (let ms = 0; ms <= BLOW_MS; ms += 50) {
    const { x, y } = beeAt(ms)
    expect(x - half >= 0 && x + half <= 300).toBe(true)
    expect(y - half >= 0 && y + half <= 64).toBe(true)
  }
})

test('the skeleton warrior walks in, cuts the tower and runs off', async () => {
  const svg = skeletonSvg(0)
  // Pure vector, on a layer of its own that fits one Svg.
  expect(svg).not.toMatch(/data:|base64|<image|feImage|foreignObject/)
  expect(svg.length).toBeLessThan(131072)
  expect(svg).toMatch(/viewBox="0 0 300 64"/)
  // All three sheets, each shown one 40-cell frame at a time.
  for (const sheet of Object.values(SKELETON_SHEETS)) expect(svg.split(sheet).length - 1).toBe(1)
  expect(svg).toMatch(/<clipPath id="skeleton-frame"><rect width="40" height="40"/)
  expect(svg).toMatch(/12[.]5%[{]transform:translate[(]-40px,0px[)]/)
  // It keeps its purples: glowing eyes in every sheet, the slash in the attack only.
  for (const sheet of Object.values(SKELETON_SHEETS)) expect(sheet).toMatch(/#ea5cff/)
  expect(SKELETON_SHEETS.attack).toMatch(/#e39bff/)
  expect(SKELETON_SHEETS.walk + SKELETON_SHEETS.retreat).not.toMatch(/#e39bff/)
  // The attack runs on the goblin's clock, so the hit lands on its slash (frame 4).
  expect(svg).toMatch(/gf-attack 800ms steps[(]1[)] calc[(]var[(]--d[)] [+] 2600ms[)] 1 both/)
  // It comes from the left, and its frame at the tower overlaps the stones (x 270) without leaving the strip.
  expect(SKELETON_START_X).toBeLessThan(SKELETON_ATTACK_X)
  const right = SKELETON_ATTACK_X + SKELETON_FRAME * SKELETON_SCALE
  expect(right > 270 && right <= 300).toBe(true)
  // A redraw mid-blow picks up where the blow is, and reduced motion stands it still at the tower.
  expect(skeletonSvg(1200)).toMatch(/--d:-1200ms/)
  expect(skeletonSvg(99_999)).toMatch(/--d:-5000ms/)
  expect(svg).toMatch(/prefers-reduced-motion[^}]*[{][^}]*animation:none!important[}][.]gm[{]transform:translate[(]254px/)
})

test('the spider drops on its thread, strikes the tower and climbs away', async () => {
  const svg = spiderSvg(0)
  // Pure vector, on a layer of its own that fits one Svg.
  expect(svg).not.toMatch(/data:|base64|<image|feImage|foreignObject/)
  expect(svg.length).toBeLessThan(131072)
  expect(svg).toMatch(/viewBox="0 0 300 64"/)
  // Two sheets, each in it once: the retreat is the walk, played backwards.
  expect(Object.keys(SPIDER_SHEETS)).toEqual(['walk', 'attack'])
  for (const sheet of Object.values(SPIDER_SHEETS)) expect(svg.split(sheet).length - 1).toBe(1)
  expect(svg.split('href="#sheet-walk"').length - 1).toBe(2)
  expect(svg).toMatch(/@keyframes gf-walk[{]0%[{]transform:translate[(]0px,0px[)]/)
  expect(svg).toMatch(/@keyframes gf-back[{]0%[{]transform:translate[(]-192px,-64px[)]/)
  // The slash is in the attack only: the walk's own was erased.
  expect(SPIDER_SHEETS.attack).toMatch(/#ff7a78/)
  expect(SPIDER_SHEETS.walk).not.toMatch(/#ff7a78/)
  // The attack runs on the goblin's clock, so the hit lands on its slash (frame 4).
  expect(svg).toMatch(/gf-attack 800ms steps[(]1[)] calc[(]var[(]--d[)] [+] 2600ms[)] 1 both/)
  // Out of sight above the strip at both ends: its feet (the frame's bottom) are over the top edge.
  const size = SPIDER_FRAME * SPIDER_SCALE
  const up = Number(svg.match(/--up:(-?[0-9.]+)px/)?.[1])
  expect(up + size).toBeLessThanOrEqual(0)
  expect(svg).toMatch(/100%[{]transform:translate[(]224px,var[(]--up[)][)][}]/)
  // It lands left of the tower, reaches its stones (x 270) without leaving the strip, and steps back to climb.
  expect(SPIDER_LAND_X < SPIDER_CLIMB_X && SPIDER_CLIMB_X < SPIDER_ATTACK_X).toBe(true)
  expect(SPIDER_ATTACK_X + size > 270 && SPIDER_ATTACK_X + size <= 300).toBe(true)
  // A helper's way up is drawn smaller, so it has further to go.
  expect(Number(spiderSvg(0, 1).match(/class="helper" style="[^"]*--up:(-?[0-9.]+)px/)?.[1])).toBeLessThan(up)
  // A redraw mid-blow picks up where the blow is, and reduced motion stands it still at the tower, off its thread.
  expect(spiderSvg(1200)).toMatch(/--d:-1200ms/)
  expect(spiderSvg(99_999)).toMatch(/--d:-5000ms/)
  expect(svg).toMatch(/prefers-reduced-motion[^}]*[{][^}]*animation:none!important[}][.]gm[{]transform:translate[(]240px[^}]*[}][.]gsw,[.]gsr,[.]gt[{]opacity:0/)
})

test('the stone golem climbs out of the ground, slams the tower and sinks back', async () => {
  const svg = golemSvg(0)
  // Pure vector, on a layer of its own that fits one Svg.
  expect(svg).not.toMatch(/data:|base64|<image|feImage|foreignObject/)
  expect(svg.length).toBeLessThan(131072)
  expect(svg).toMatch(/viewBox="0 0 300 64"/)
  // Its three sheets, each in it once.
  expect(Object.keys(GOLEM_SHEETS)).toEqual(['walk', 'attack', 'retreat'])
  for (const sheet of Object.values(GOLEM_SHEETS)) expect(svg.split(sheet).length - 1).toBe(1)
  // The attack runs on the goblin's clock, so the hit lands on its burst (frame 4).
  expect(svg).toMatch(/gf-attack 800ms steps[(]1[)] calc[(]var[(]--d[)] [+] 2600ms[)] 1 both/)
  // It stands still until it is out of the ground, and the retreat is over when it starts to sink (4150 ms).
  expect(svg).toMatch(/gf-walk 800ms steps[(]1[)] calc[(]var[(]--d[)] [+] 1100ms[)] infinite both/)
  expect(svg).toMatch(/gf-retreat 750ms steps[(]1[)] calc[(]var[(]--d[)] [+] 3400ms[)] 1 both/)
  // Underground at both ends: the top of its head in those poses (row 24 of 128) is below where it is cut off, at the plain.
  const size = GOLEM_FRAME * GOLEM_SCALE
  const [, under, top, end] = svg.match(/@keyframes gy[{]0%,[0-9.]+%[{]transform:translate[(]0,([0-9.]+)px[)][}][^{]*[{]transform:translate[(]0,([0-9.]+)px[)][}][^{]*,100%[{]transform:translate[(]0,([0-9.]+)px[)][}]/)!.map(Number) as [number, number, number, number]
  const ground = svg.match(/id="golem-ground"><rect y="(-[0-9.]+)" width="[0-9.]+" height="([0-9.]+)"/)!.slice(1).map(Number) as [number, number]
  expect(under + (size * 24) / 128).toBeGreaterThan(ground[0] + ground[1])
  expect(end).toBe(under)
  // Standing, its raised fists (row 3) stay on the strip and its feet are on the plain.
  expect(top).toBeGreaterThan(0)
  expect(Math.abs(top + (size * 127) / 128 - 56)).toBeLessThan(0.01)
  // It climbs out left of the tower, reaches its stones (x 270) without leaving the strip, and backs away to sink.
  expect(GOLEM_RISE_X < GOLEM_SINK_X && GOLEM_SINK_X < GOLEM_ATTACK_X).toBe(true)
  expect(GOLEM_ATTACK_X + size > 270 && GOLEM_ATTACK_X + size <= 300).toBe(true)
  // A redraw mid-blow picks up where the blow is, and reduced motion stands it still at the tower, the ground whole.
  expect(golemSvg(1200)).toMatch(/--d:-1200ms/)
  expect(golemSvg(99_999)).toMatch(/--d:-5000ms/)
  expect(svg).toMatch(/prefers-reduced-motion[^}]*[{][^}]*animation:none!important[}][.]gm[{]transform:translate[(]238px[^}]*[}][.]gy[{][^}]*[}][.]gsw,[.]gsr,[.]gk[{]opacity:0/)
})

test('the skeleton king steps out of a portal, fires a beam at the tower and leaves by another', async () => {
  const svg = kingSvg(0)
  // Pure vector, on a layer of its own that fits one Svg.
  expect(svg).not.toMatch(/data:|base64|<image|feImage|foreignObject/)
  expect(svg.length).toBeLessThan(131072)
  expect(svg).toMatch(/viewBox="0 0 300 64"/)
  // His three sheets, each in it once; one portal drawn, used twice.
  expect(Object.keys(KING_SHEETS)).toEqual(['walk', 'attack', 'retreat'])
  for (const sheet of Object.values(KING_SHEETS)) expect(svg.split(sheet).length - 1).toBe(1)
  expect(svg.split('id="portal"').length - 1).toBe(1)
  expect(svg.split('href="#portal"').length - 1).toBe(2)
  // The attack runs on the goblin's clock, and the beam is at full length as the hit lands (2950 ms, 59%).
  expect(svg).toMatch(/gf-attack 800ms steps[(]1[)] calc[(]var[(]--d[)] [+] 2600ms[)] 1 both/)
  expect(svg).toMatch(/@keyframes gb[{].*?58%[{]opacity:1[}]59%,[0-9.]+%[{]opacity:1;transform:scale[(]var[(]--beam[)],1[)][}]/)
  expect(svg).toMatch(/@keyframes gh[{].*?59%[{]opacity:1[}]/)
  // He strikes from afar: his whole frame is left of the tower's stones, and the beam makes up the rest.
  const size = KING_FRAME * KING_SCALE
  expect(KING_START_X < KING_LEAVE_X && KING_LEAVE_X < KING_ATTACK_X).toBe(true)
  expect(KING_ATTACK_X + size).toBeLessThan(270)
  expect(KING_HIT_X).toBeGreaterThan(270)
  // His feet are on the plain, and his raised staff stays on the strip.
  const top = Number(svg.match(/@keyframes gm[{][^}]*translate[(]168px,([0-9.]+)px[)]/)?.[1])
  expect(top).toBeGreaterThan(0)
  expect(Math.abs(top + (size * 127) / 128 - 56)).toBeLessThan(0.01)
  // Gone at both ends, the portals shut.
  expect(svg).toMatch(/@keyframes gm[{]0%,[0-9.]+%[{][^}]*opacity:0[}]/)
  expect(svg).toMatch(/100%[{]transform:translate[(]190px,[0-9.]+px[)];opacity:0[}]/)
  for (const portal of ['gp', 'gq']) expect(svg).toMatch(new RegExp(`@keyframes ${portal}[{]0%[^}]*scale[(]0,.*?100%[{]transform:scale[(]0,`))
  // A redraw mid-blow picks up where the blow is, and reduced motion stands him still, with no portal and no beam.
  expect(kingSvg(1200)).toMatch(/--d:-1200ms/)
  expect(kingSvg(99_999)).toMatch(/--d:-5000ms/)
  expect(svg).toMatch(/prefers-reduced-motion[^}]*[{][^}]*animation:none!important[}][.]gm[{]transform:translate[(]194px[^}]*[}][.]gsw,[.]gsr,[.]gp,[.]gq,[.]gb,[.]gh[{]opacity:0/)
})

test('every little king\'s beam ends on the tower, wherever it stands', async () => {
  const svg = kingSvg(0, 8)
  const beamX = Number(svg.match(/<g transform="translate[(]([0-9.]+) [0-9.]+[)]"><g class="g gb">/)?.[1])
  const length = KING_HIT_X - beamX
  const helpers = [...svg.matchAll(/class="helper" style="[^"]*--beam:([0-9.]+);--hit:(-?[0-9.]+)px"><g class="g gc"><g transform="translate[(]([0-9.]+) /g)].map(m => m.slice(1).map(Number) as [number, number, number])
  expect(helpers).toHaveLength(8)
  for (const [beam, hit, at] of helpers) {
    // Drawn from KING_HIT_X, moved to its spot and shrunk: where its beam ends, and its burst.
    expect(Math.abs(at + (beamX + length * beam - KING_HIT_X) * HELPER_SIZE - KING_HIT_X)).toBeLessThan(0.5)
    expect(Math.abs(at + hit * HELPER_SIZE - KING_HIT_X)).toBeLessThan(0.5)
  }
})

test('the abyssal horror brings the night, rises from a pool, breathes fire on the tower and sinks back', async () => {
  const svg = horrorSvg(0)
  // Pure vector, on a layer of its own that fits one Svg.
  expect(svg).not.toMatch(/data:|base64|<image|feImage|foreignObject/)
  expect(svg.length).toBeLessThan(131072)
  expect(svg).toMatch(/viewBox="0 0 300 64"/)
  // Its three sheets, each in it once.
  expect(Object.keys(HORROR_SHEETS)).toEqual(['walk', 'attack', 'retreat'])
  for (const sheet of Object.values(HORROR_SHEETS)) expect(svg.split(sheet).length - 1).toBe(1)
  // The attack runs on the goblin's clock, and the fire is at full length as the hit lands (2950 ms, 59%).
  expect(svg).toMatch(/gf-attack 800ms steps[(]1[)] calc[(]var[(]--d[)] [+] 2600ms[)] 1 both/)
  expect(svg).toMatch(/@keyframes gb[{].*?[{]opacity:1[}]59%,[0-9.]+%[{]opacity:1;transform:scale[(]var[(]--fire[)],1[)][}]/)
  expect(svg).toMatch(/@keyframes gh[{].*?59%[{]opacity:1[}]/)
  // The breath is held: the sixth frame has no picture of its own, and shows the fifth.
  const attack = svg.match(/@keyframes gf-attack[{](.*?[}])[}]/)?.[1] ?? ''
  const shown = [...attack.matchAll(/translate[(]([^)]*)[)]/g)].map(m => m[1])
  expect(shown).toHaveLength(8)
  expect(shown[5]).toBe(shown[4])
  expect(new Set(shown).size).toBe(7)
  // It breathes from afar, clear of the bars' labels (x 207) once its horns are counted, and its fire makes up the rest.
  const size = HORROR_FRAME * HORROR_SCALE
  expect(HORROR_POOL_X).toBeLessThan(HORROR_ATTACK_X)
  expect(HORROR_ATTACK_X + (size * 18) / 128).toBeGreaterThan(207)
  expect(HORROR_ATTACK_X + size).toBeLessThan(270)
  expect(HORROR_HIT_X).toBeGreaterThan(270)
  // Its feet are on the plain and its head on the strip, and it is all in the pool at both ends.
  const [under, top, gone] = [...(svg.match(/@keyframes gy[{](.*?[}])[}]/)?.[1] ?? '').matchAll(/translate[(]0,([0-9.]+)px[)]/g)].map(m => Number(m[1])) as [number, number, number]
  expect(top).toBeGreaterThan(0)
  expect(Math.abs(top + (size * 127) / 128 - 56)).toBeLessThan(0.01)
  expect(under).toBeGreaterThan(50)
  expect(gone).toBe(under)
  // The night lifts, and the pool and every tentacle are gone, by the end.
  expect(svg).toMatch(/@keyframes gn[{]0%[{]opacity:0[}].*?100%[{]opacity:0[}][}]/)
  expect(svg).toMatch(/@keyframes gp[{]0%[{]transform:scale[(]0,.*?100%[{]transform:scale[(]0,/)
  for (const arms of ['gt', 'gk']) expect(svg).toMatch(new RegExp(`@keyframes ${arms}[{]0%[^}]*scale[(]1,0[)].*?100%[{]transform:scale[(]1,0[)]`))
  // A redraw mid-blow picks up where the blow is, and reduced motion stands it still, with no night, fire or tentacles.
  expect(horrorSvg(1200)).toMatch(/--d:-1200ms/)
  expect(horrorSvg(99_999)).toMatch(/--d:-5000ms/)
  expect(svg).toMatch(/prefers-reduced-motion[^}]*[{][^}]*animation:none!important[}][.]gm[{]transform:translate[(]206px[^}]*[}][.]gy[{][^}]*[}][.]gsw,[.]gsr,[.]gp,[.]gt,[.]gn,[.]gk,[.]gb,[.]gh[{]opacity:0/)
})

test('every little horror\'s fire ends on the tower, wherever it stands, and night falls only once', async () => {
  const svg = horrorSvg(0, 8)
  expect(svg.split('class="g gn"').length - 1).toBe(1)
  const fireX = Number(svg.match(/<g transform="translate[(]([0-9.]+) [0-9.]+[)]"><g class="g gb">/)?.[1])
  const length = HORROR_HIT_X - fireX
  const helpers = [...svg.matchAll(/class="helper" style="[^"]*--fire:([0-9.]+);--hit:(-?[0-9.]+)px"><g class="g gc"><g transform="translate[(]([0-9.]+) /g)].map(m => m.slice(1).map(Number) as [number, number, number])
  expect(helpers).toHaveLength(8)
  for (const [fire, hit, at] of helpers) {
    // Drawn from HORROR_HIT_X, moved to its spot and shrunk: where its fire ends, and its burst.
    expect(Math.abs(at + (fireX + length * fire - HORROR_HIT_X) * HELPER_SIZE - HORROR_HIT_X)).toBeLessThan(0.5)
    expect(Math.abs(at + hit * HELPER_SIZE - HORROR_HIT_X)).toBeLessThan(0.5)
  }
})

test('the monster goes by the hit: the goblin, the bee from 20k real tokens, the skeleton warrior from 40k, the spider from 60k, the stone golem from 80k, the skeleton king from 100k, the abyssal horror from 200k', async () => {
  expect(monsterFor(0).id).toBe('goblin')
  expect(monsterFor(19_999).id).toBe('goblin')
  expect(monsterFor(20_000).id).toBe('poison-bee')
  expect(monsterFor(39_999).id).toBe('poison-bee')
  expect(monsterFor(40_000).id).toBe('skeleton-warrior')
  expect(monsterFor(59_999).id).toBe('skeleton-warrior')
  expect(monsterFor(60_000).id).toBe('spider')
  expect(monsterFor(79_999).id).toBe('spider')
  expect(monsterFor(80_000).id).toBe('stone-golem')
  expect(monsterFor(99_999).id).toBe('stone-golem')
  expect(monsterFor(100_000).id).toBe('skeleton-king')
  expect(monsterFor(199_999).id).toBe('skeleton-king')
  expect(monsterFor(200_000).id).toBe('abyssal-horror')
  expect(monsterFor(2_000_000).id).toBe('abyssal-horror')
  // Weakest first, from 0, each with a real alt (the app drops an Svg without one).
  expect(MONSTERS.map(m => m.from)).toEqual([0, 20_000, 40_000, 60_000, 80_000, 100_000, 200_000])
  for (const m of MONSTERS) expect(m.alt.trim().length).toBeGreaterThan(0)
})

test('each subagent brings one little helper, up to 8, then a label says how many more', async () => {
  expect(MAX_HELPERS).toBe(8)
  expect([0, 1, 3, 8, 9, 60].map(helpersFor)).toEqual([0, 1, 3, 8, 8, 8])
  for (const m of MONSTERS) {
    const helpers = (agents: number) => m.svg(0, agents).split('class="helper"').length - 1
    expect([0, 1, 3, 8, 9, 60].map(helpers)).toEqual([0, 1, 3, 8, 8, 8])
    // No subagents: the monster alone, exactly as without the count.
    expect(m.svg(0, 0)).toBe(m.svg(0))
    // The label only past the cap.
    expect(m.svg(0, 8)).not.toMatch(/MORE/)
    expect(m.svg(0, 9)).toMatch(/>[+]1 MORE</)
    expect(m.svg(0, 60)).toMatch(/>[+]52 MORE</)
    // A redraw mid-blow picks each helper up where it is, a moment behind the big one.
    expect(m.svg(1200, 1)).toMatch(/class="helper" style="--d:-1160ms/)
    expect(monsterAlt(m, 0)).toBe(m.alt)
    expect(monsterAlt(m, 1)).toMatch(/helpers for 1 subagent$/)
    expect(monsterAlt(m, 60)).toMatch(/helpers for 60 subagents$/)
  }
  // The last helper is done before the blow's layers are taken away.
  expect(helperLag(MAX_HELPERS - 1)).toBeLessThan(BLOW_GRACE_MS)
})

test('a full band of helpers still fits one Svg: its sheets are in it once', async () => {
  for (const [svg, sheets] of [
    [goblinSvg(0, 60), GOBLIN_SHEETS],
    [beeSvg(0, 60), BEE_SHEETS],
    [skeletonSvg(0, 60), SKELETON_SHEETS],
    [spiderSvg(0, 60), SPIDER_SHEETS],
    [golemSvg(0, 60), GOLEM_SHEETS],
    [kingSvg(0, 60), KING_SHEETS],
    [horrorSvg(0, 60), HORROR_SHEETS],
  ] as const) {
    expect(svg.length).toBeLessThan(131072)
    for (const sheet of Object.values(sheets)) expect(svg.split(sheet).length - 1).toBe(1)
    // The big one and 8 helpers, three uses of a sheet each (walk, attack, retreat), every reference to a sheet that is there.
    const refs = [...svg.matchAll(/<use href="#(sheet-[a-z-]+)"/g)].map(m => m[1])
    expect(refs).toHaveLength(27)
    for (const id of new Set(refs)) expect(svg).toMatch(new RegExp(`<g id="${id}">`))
  }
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
  expect(lifeAfter({ mode: 'ko' }, 0, false).mode).toBe('ko')
  expect(lifeAfter({ mode: 'ko' }, 40, false).mode).toBe('alive')
  expect(lifeAfter({ mode: 'resting' }, 0, true).mode).toBe('alive')
  expect(lifeAfter({ mode: 'resting' }, 100, false).mode).toBe('alive')
  expect(isPromptHeld({ mode: 'resting' })).toBe(true)
  // Knocked out but not resting: prompts still go through.
  expect(isPromptHeld({ mode: 'ko' })).toBe(false)
  expect(isWindowReset({ percent: 90 }, { percent: 2 }, 0)).toBe(true)
  expect(isWindowReset({ percent: 10 }, { percent: 12 }, 0)).toBe(false)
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

test('the strip shows the reserve and ward as bars on top, nothing around the tower, and it carries the blow', async () => {
  const base = {
    stage: 'fresh' as const,
    cracks: 0,
    damage: 1 as const,
    life: { mode: 'alive' as const },
    hp: null,
    shieldSteps: 0,
    contextPercent: 0,
    isWorking: false,
    blow: null,
  }
  const cold = barsLayerSvg(base)
  // Not v1's bars: their frame was this grey-white outline.
  expect(cold).not.toMatch(/stroke="#c8c8e8"/)
  // The bars, top center, each with a word: no reading yet, and a cold ward
  // (its bar empty, dim teal).
  expect(cold).toMatch(/NO READING/)
  expect(cold).toMatch(/WARD COLD/)
  expect(cold).toMatch(/#2f5960/)
  expect(cold).not.toMatch(/#5fd3dc/)
  // The tower layer: no rings around the tower (they were drawn as single pink
  // or cyan pixels), no blight on an empty context, and none of the bars.
  const tower = stripSvg(base)
  expect(tower).not.toMatch(/width="1" height="1" fill="#(f18acb|d65ca9|44245f|5fd3dc|b4f2f5|2f5960)"/)
  expect(tower).not.toMatch(/mask="url\(#tower-mask\)"><g opacity/)
  expect(tower).not.toMatch(/NO READING|WARD (COLD|WARM)|% LEFT|YOU DIED|KNOCKED OUT/)
  const blow = { real: 120_000, blocked: 1_800_000, hpBefore: 50, hpAfter: 46, elapsedMs: 300 }
  const still = { ...base, hp: 46, shieldSteps: 20 }
  // A ward pip fading or the reserve moving changes only the bars layer: the tower's is not reloaded.
  expect(stripSvg({ ...still, shieldSteps: 19 })).toBe(stripSvg(still))
  expect(stripSvg({ ...still, hp: 40 })).toBe(stripSvg(still))
  expect(barsLayerSvg({ ...still, shieldSteps: 19 })).not.toBe(barsLayerSvg(still))
  // A blow leaves both still layers exactly as they were: nothing for the surface to reload.
  expect(stripSvg({ ...still, blow })).toBe(stripSvg(still))
  expect(barsLayerSvg({ ...still, blow })).toBe(barsLayerSvg(still))
  expect(stripSvg({ ...still, blow })).not.toMatch(/hitflash|-120k|<style/)
  expect(barsLayerSvg(still)).toMatch(/#5fd3dc/)
  expect(barsLayerSvg(still).length).toBeLessThan(10_000)
  // The hit is its own layer: the masked flash and the damage rising, picked up mid-blow.
  const hit = hitSvg({ ...still, blow })
  expect(hit).not.toMatch(/class="mon|class="a proj|class="a swing|class="a pillar/)
  expect(hit).toMatch(/class="a hitflash"[^>]*mask="url\(#tower-mask\)"/)
  expect(hit).toMatch(/-120k/)
  expect(hit).toMatch(/1\.8M/)
  expect(hit).toMatch(/--d:-300ms/)
  expect(hit).not.toMatch(/class="a share"/)
  expect(hit).toMatch(/prefers-reduced-motion/)
  expect(hit.length).toBeLessThan(131072)
  // A resting tower takes no flash, but the numbers still rise. The style
  // block always defines .hitflash, so look for the flash itself.
  const resting = hitSvg({ ...still, life: { mode: 'resting' }, blow })
  expect(resting).not.toMatch(/class="a hitflash"/)
  expect(resting).toMatch(/-120k/)
  // Rotten context: the blight climbs the tower, on its stones only, and the
  // background stays plain: no tint, mist, crack or lightning over the scenery.
  // Once rotten it turns toxic (brighter greens, lime tips, 0.9); rotting keeps the dark blight at 0.85.
  const rotten = stripSvg({ ...base, stage: 'rotten', cracks: 4, contextPercent: 90 })
  expect(rotten).toMatch(/mask="url\(#tower-mask\)"><g opacity="0.9"/)
  expect(rotten).toMatch(/fill="#4f7f2a"/)
  expect(rotten).toMatch(/fill="#c8f060"/)
  expect(rotten).not.toMatch(/fill="#1f3a2a"/)
  expect(rotten).not.toMatch(/bolt-sky|<polyline|fill-opacity="0\.35"/)
  const rotting = stripSvg({ ...base, stage: 'rotting', cracks: 2, contextPercent: 60 })
  expect(rotting).toMatch(/mask="url\(#tower-mask\)"><g opacity="0.85"/)
  expect(rotting).toMatch(/fill="#1f3a2a"/)
  expect(rotting).not.toMatch(/fill="#c8f060"/)
  // The reserve bar: dim before the first reading, pink and labelled once
  // there is one; the warm ward bar is cyan and says so.
  const warm = barsLayerSvg(still)
  expect(cold).not.toMatch(/#f18acb/)
  expect(warm).toMatch(/#f18acb/)
  expect(warm).toMatch(/46% LEFT/)
  expect(warm).toMatch(/WARD WARM/)
  expect(warm).not.toMatch(/width="1" height="1" fill="#(f18acb|d65ca9|5fd3dc|b4f2f5)"/)
  expect(barsLayerSvg({ ...base, life: { mode: 'resting' }, resetsAt: '2026-11-27T19:05:00Z' })).toMatch(/YOU DIED/)
})

test('the ward oval lights from the foot as pips fade, and breaks when cold', async () => {
  const box = { cx: 28, cy: 32, rx: 19, ry: 32, foot: 60 }
  const count = (svg: string, color: string) => svg.split(`fill="${color}"`).length - 1
  const full = wardSvg({ isWarm: true, pips: 20 }, box)
  const half = wardSvg({ isWarm: true, pips: 10 }, box)
  const cold = wardSvg({ isWarm: false, pips: 0 }, box)
  expect(count(full, '#2f5960')).toBe(0)
  expect(count(half, '#2f5960')).toBeGreaterThan(0)
  expect(count(cold, '#5fd3dc') + count(cold, '#b4f2f5')).toBe(0)
  // Cold is broken, so it has fewer pixels than warm.
  expect(count(cold, '#2f5960')).toBeLessThan(count(full, '#5fd3dc') + count(full, '#b4f2f5'))
})

test('the reserve ring is lit for the share left, and all dim before a reading', async () => {
  const box = { cx: 28, cy: 32, rx: 15, ry: 29, foot: 60 }
  const lit = (svg: string) => svg.split('fill="#f18acb"').length - 1 + svg.split('fill="#d65ca9"').length - 1
  const spent = (svg: string) => svg.split('fill="#44245f"').length - 1
  const full = reserveRingSvg(100, box)
  const half = reserveRingSvg(50, box)
  const none = reserveRingSvg(null, box)
  expect(spent(full)).toBe(0)
  expect(Math.abs(lit(half) - spent(half))).toBeLessThanOrEqual(1)
  expect(lit(none)).toBe(0)
  expect(spent(none)).toBe(lit(full))
})

test('the tower shows the picture of its stage, drawn once', async () => {
  const alive = { mode: 'alive' as const }
  for (const stage of [1, 2, 3, 4, 5] as const) {
    const svg = towerSvg(stage, alive)
    expect(svg.split(TOWER_ART[stage - 1]!.paths).length - 1).toBe(1)
    // Still: the flash is on the hit's own layer.
    expect(svg).not.toMatch(/hitflash/)
    expect(towerHitSvg(stage, alive)).toMatch(/class="a hitflash"[^>]*mask="url\(#tower-mask\)"/)
  }
  expect(towerSvg('down', alive)).toContain(TOWER_ART[4]!.paths)
  expect(towerSvg(1, { mode: 'resting' })).toContain(TOWER_ART[4]!.paths)
  // No potion any more: no scaffold wood, no red flask.
  expect(towerSvg('down', { mode: 'ko' })).not.toMatch(/#a0784a|#e74c3c/)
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
      at: 0,
      text: '',
      real: 120_000,
      blocked: 0,
      trail: newTrail(),
    },
    shield: null,
    life: { mode: 'alive' },
    now: 0,
  })
  // Adaptive (variant D): quiet while the window holds.
  expect(line).toBe('♥ 60% · 🛡 cold')
})

test('tower sheet: the reserve reads as % left, with tokens once learned', async () => {
  const none = reserveOf(null, { tokens: 0, percent: 0 })
  expect(none.label).toBe('NO READING')
  expect(none.level).toBe('unknown')
  const learning = reserveOf({ percent: 32 }, { tokens: 0, percent: 0 })
  expect(learning.label).toBe('68% LEFT')
  expect(learning.level).toBe('full')
  expect(learning.detail).toContain('learning')
  const learned = reserveOf({ percent: 32 }, { tokens: 1_400_000, percent: 2 })
  expect(learned.detail).toContain('~47.6M of 70.0M tok')
  expect(reserveOf({ percent: 60 }, { tokens: 0, percent: 0 }).level).toBe('low')
  expect(reserveOf({ percent: 80 }, { tokens: 0, percent: 0 }).level).toBe('critical')
})

test('tower sheet: the ward is WARM while the cache holds, COLD otherwise', async () => {
  expect(wardOf(null, 0).label).toBe('COLD')
  const shield = { at: 0, ttl: '5m' as const }
  const warm = wardOf(shield, 60_000)
  expect(warm.isWarm).toBe(true)
  expect(warm.label).toBe('WARM')
  expect(warm.pips).toBe(16)
  expect(warm.detail).toContain('5-min ward')
  const cold = wardOf(shield, 300_000)
  expect(cold.label).toBe('COLD')
  expect(cold.pips).toBe(0)
})

test('tower sheet: context rot has its own four labels, about the context', async () => {
  expect(rotOf({ compactions: 0 }).label).toBe('CLEAR')
  expect(rotOf({ percent: 30, compactions: 0 }).label).toBe('FRAYING')
  expect(rotOf({ percent: 60, compactions: 0 }).label).toBe('ROTTING')
  expect(rotOf({ percent: 80, compactions: 1 }).label).toBe('ROTTEN')
  const r = rotOf({ percent: 41, compactions: 1 })
  expect(r.height).toBe(41)
  expect(r.cracks).toBe(1)
  expect(r.detail).toBe('41% of context used · 1 compaction')
  expect(r.used).toBe('41% of context used')
  expect(r.compacted).toBe('1 compaction')
})

/** What an advice tile says: its reading and its to-dos, as one string. */
const said = (l: { fact: string; todo: string[] }) => [l.fact, ...l.todo].join(' ')

test('prepare for attack: the context line folds in a fresh session only when it changes what to do', async () => {
  expect(contextLine({ compactions: 0 }).word).toBe('No reading')
  const low = contextLine({ percent: 12, compactions: 0 })
  expect(low.word).toBe('Low')
  expect(said(low)).not.toMatch(/clear|fresh session/i)
  expect(low.state).toBe('ok')
  expect(said(contextLine({ percent: 30, compactions: 0 }))).not.toMatch(/\/clear/)
  expect(said(contextLine({ percent: 30, compactions: 2 }))).toMatch(/\/clear/)
  expect(said(contextLine({ percent: 58, compactions: 1 }))).toMatch(/only the files you need/)
  expect(contextLine({ percent: 58, compactions: 1 }).state).toBe('problem')
  expect(said(contextLine({ percent: 82, compactions: 2 }))).toMatch(/start fresh with \/clear/i)
})

test('prepare for attack: cache advice only with a reading, never as a promise', async () => {
  const at = 1_000_000
  const five = { at, ttl: '5m' as const }
  expect(cacheLine(null, at, 90_000)).toBe(null)
  const warm = cacheLine(five, at + 60_000, 90_000)!
  expect(warm.word).toBe('Warm')
  expect(said(warm)).toMatch(/may reuse/)
  expect(warm.state).toBe('ok')
  expect(said(warm)).not.toMatch(/will save|guarantee|warm it up/i)
  expect(cacheLine(five, at + 400_000, 90_000)!.word).toBe('Cold')
  expect(cacheLine(five, at + 400_000, 2_000)).toBe(null)
})

test('prepare for attack: a pattern states its sample size and one takeaway', async () => {
  const stat = (real: number, extra: Partial<PromptStat> = {}): PromptStat => ({ at: 0, real, chars: 200, reads: 2, agents: 0, skillTokens: 0, ...extra })
  expect(patternLine([stat(10_000), stat(10_000)]).word).toBe('Too early')
  const calm = Array.from({ length: 12 }, () => stat(10_000))
  expect(patternLine(calm).word).toBe('0 of 12')
  // 4 heavy prompts that all read many files, among 20.
  const history = [...Array.from({ length: 16 }, () => stat(10_000)), ...Array.from({ length: 4 }, () => stat(60_000, { reads: 22 }))]
  const p = patternLine(history)
  expect(p.word).toBe('4 of 20')
  expect(said(p)).toMatch(/read 15\+ files/)
  expect(p.state).toBe('problem')
  expect(p.todo.length).toBeLessThanOrEqual(3)
  expect(said(p)).toMatch(/name the files/i)
  expect(said(p)).toMatch(/not proof/)
  // Heavy prompts with nothing in common: no takeaway is made up.
  const mixed = [...Array.from({ length: 16 }, () => stat(10_000)), stat(60_000, { reads: 22 }), stat(60_000, { agents: 2 }), stat(60_000)]
  expect(said(patternLine(mixed))).toMatch(/no one habit stands out/i)
  // History keeps the newest 30.
  let h: PromptStat[] = []
  for (let i = 0; i < 40; i++) h = pushHistory(h, stat(i))
  expect(h).toHaveLength(30)
  expect(h[0]!.real).toBe(39)
})

test('prepare for attack: the reserve line only when it runs low, and the plan is local', async () => {
  expect(reserveLine(null)).toBe(null)
  expect(reserveLine({ percent: 40 })).toBe(null)
  expect(reserveLine({ percent: 82, resetsAt: '2026-11-30T19:05:00Z' })!.word).toBe('18% left')
  const plan = preparePlan({ ctx: { percent: 12, compactions: 0 }, shield: null, rate: { percent: 10 }, history: [], now: 0 })
  expect(plan.source).toBe('local')
  expect(plan.lines.map(l => l.label)).toEqual(['Context', 'Pattern'])
})

test('prepare for attack: the AI read sends numbers only, and its cost is known before it runs', async () => {
  const stat = (real: number): PromptStat => ({ at: 0, real, chars: 240, reads: 6, agents: 1, skillTokens: 0, contextAtStart: 80_000 })
  const history = Array.from({ length: 12 }, (_, i) => stat(10_000 + i * 1_000))
  const plan = preparePlan({ ctx: { percent: 58, tokens: 84_000, compactions: 1 }, shield: null, rate: null, history, now: 0 })
  const prompt = aiPrompt(history, plan)
  // Numbers per prompt, never a prompt's text (a stat has none to send).
  expect(prompt).toMatch(/^The last 12 prompts/)
  expect(prompt).toMatch(/240 chars, 6 reads, 1 subagents/)
  expect(prompt).toMatch(/Context: High/)
  // A round, high-side estimate: at least the answer's cap plus the prompt.
  const estimate = aiEstimate(prompt)
  expect(estimate % 500).toBe(0)
  expect(estimate).toBeGreaterThan(AI_MAX_TOKENS + prompt.length / 4)
  expect(AI_SYSTEM).toMatch(/never promise/)
})

test('the button tiles draw each icon over its pink pixel-font word', () => {
  for (const name of ['close', 'tower'] as const) {
    const svg = tileSvg(name)
    expect(svg).toContain(`width="${TILE_W}" height="${TILE_H}"`)
    expect(svg).toContain(`fill="${PANEL_WORD}"`)
    expect(svg).not.toContain('<text')
  }
})

test('the pixel kit draws words, bars and buttons as crisp pictures with no text', () => {
  const word = pixelText('32% LEFT', '#f18acb', 2)
  // 5 font pixels high at 2 px each; glyphs 3 wide plus a gap, the space 2.
  expect(word.h).toBe(10)
  expect(word.source).toContain('shape-rendering="crispEdges"')
  expect(word.source).not.toContain('<text')
  // A bar of 20 blocks, 32% lit: 6 in the colour, 14 empty.
  const bar = segBar(0.32, '#aaa', '#222', 20)
  expect(bar.match(/fill="#aaa"/g)).toHaveLength(6)
  expect(bar.match(/fill="#222"/g)).toHaveLength(14)
  // A dim button is the same picture at half strength.
  const look = { fill: '#111', light: '#222', shade: '#333', edge: '#000', text: '#fff' }
  expect(pixelButton('CLEAR', look).w).toBe(pixelButton('CLEAR', look, true).w)
  expect(pixelButton('CLEAR', look, true).source).toContain('opacity="0.55"')
})

const doc = (type: string, text: string | null, over: Partial<MemoryDoc> = {}): MemoryDoc => ({
  path: `C:/repo/${type === 'User' ? '.claude/' : ''}CLAUDE.md`,
  type,
  tokens: 400,
  text,
  brokenIncludes: [],
  ...over,
})
const SETUP = '# Repo\n\nRun the tests with `npm test`.\n'

test('the rules check: missing with no CLAUDE.md, auto-memory alone included', async () => {
  expect(rulesCheck([]).word).toBe('Missing')
  const onlyMemory = rulesCheck([doc('AutoMem', '- [Note](note.md)')])
  expect(onlyMemory.status).toBe('missing')
  expect(onlyMemory.text).toMatch(/1 file, ~400 tok/)
  expect(onlyMemory.text).toMatch(/\/init/)
})

test('the rules check: healthy when nothing is found, with the count and tokens', async () => {
  const r = rulesCheck([doc('Project', SETUP), doc('User', 'Prefer short answers.')])
  expect(r.word).toBe('Healthy')
  expect(r.files).toBe(2)
  expect(r.tokens).toBe(800)
  expect(r.text).toBe('2 files, ~800 tok read with every prompt; no conflicts or gaps found.')
})

test('the rules check flags conflicts, opposite rules and exclusive choices', async () => {
  const both = conflictOf([doc('Project', 'Always use semicolons at line ends.'), doc('User', 'Never use semicolons at line ends.')])
  expect(both).toMatch(/"Always use semicolons.*" vs "Never use semicolons/)
  expect(both).toMatch(/CLAUDE\.md \(Project\), CLAUDE\.md \(User\)/)
  expect(conflictOf([doc('Project', '- Indent with tabs.\n- Use spaces for alignment, 2 wide.')])).toMatch(/indentation/)
  expect(conflictOf([doc('Project', 'Use pnpm.'), doc('User', 'Use npm for everything.')])).toMatch(/package manager/)
  // Rules about different things, and examples in code, are not conflicts.
  expect(conflictOf([doc('Project', 'Always run the tests.\nNever push to main.\n```\nnever run the tests\n```')])).toBeNull()
  const r = rulesCheck([doc('Project', SETUP + 'Always commit small changes.\nDo not commit small changes.')])
  expect(r.word).toBe('Needs attention')
  expect(r.text).toMatch(/Rules may conflict/)
})

test('the rules check flags rules that add work to every prompt', async () => {
  const heavy = heavyRuleOf([doc('User', '- For every request, use the plan skill and stop for my approval.')])
  expect(heavy).toMatch(/adds work to every prompt/)
  expect(heavy).toMatch(/CLAUDE\.md \(User\)/)
  expect(heavyRuleOf([doc('User', 'Every file uses UTF-8.')])).toBeNull()
})

test('the rules check flags missing setup details and broken includes', async () => {
  expect(setupGapOf([doc('User', 'Be brief.')])).toMatch(/no project CLAUDE\.md/)
  expect(setupGapOf([doc('Project', 'This repo is a game.')])).toMatch(/no build, test or run command/)
  expect(setupGapOf([doc('Project', SETUP)])).toBeNull()
  expect(includesOf('See @docs/setup.md and @./rules/a.md, ask @someone, not `@x/y.md`.')).toEqual(['docs/setup.md', './rules/a.md'])
  const r = rulesCheck([doc('Project', SETUP, { brokenIncludes: ['docs/setup.md'] }), doc('User', null)])
  expect(r.issues[0]).toMatch(/can't read CLAUDE\.md \(User\)/)
  expect(r.issues[1]).toMatch(/includes @docs\/setup\.md, which is missing/)
  expect(r.text).toMatch(/\(\+1 more\)$/)
})

test('the rules check flags a large stack of instructions', async () => {
  const r = rulesCheck([doc('Project', SETUP, { tokens: RULES_HEAVY_TOKENS + 1 })])
  expect(r.status).toBe('attention')
  expect(r.text).toMatch(/a lot to carry/)
})

// ---------------------------------------------------------------- skill check

const BODY = Array.from({ length: 12 }, (_, i) => `Step ${i + 1}: follow the plan and report what changed in a short line.`).join('\n')
const skill = (text: string, more: Partial<SkillCheckInput> = {}): SkillCheckInput => ({
  name: 'tidy',
  origin: 'user',
  file: { path: 'C:/home/.claude/skills/tidy/SKILL.md', text },
  projectName: 'token-siege',
  exists: {},
  ...more,
})
const FRONT = '---\nname: tidy\ndescription: Tidies a change before review. Use when a change is ready to commit.\n---\n'

test('the skill check reads the frontmatter and the paths a skill names', async () => {
  const f = frontmatter('---\nname: a\ndescription: >\n  Folded text\n  on two lines\n---\nBody')
  expect(f?.fields.description).toBe('Folded text on two lines')
  expect(f?.bodyStart).toBe(6)
  const refs = skillRefs('See [the guide](references/guide.md) and `./scripts/run.sh`.\nEdit `hooks/views.tsx`, not `npm test`.\n```\n`src/in-fence.ts`\n```')
  expect(refs.bundled.map(r => r.path)).toEqual(['references/guide.md', './scripts/run.sh'])
  expect(refs.mentioned).toEqual([{ path: 'hooks/views.tsx', line: 2 }])
})

test('the skill check: healthy only with evidence, and a general skill is General', async () => {
  const c = skillCheck(skill(FRONT + BODY))
  expect(c.health.label).toBe('Healthy')
  expect(c.health.findings.some(f => /says when to use it/.test(f.text))).toBe(true)
  expect(c.scope.label).toBe('General')
  expect(Object.keys(c)).not.toContain('fit')
  expect(c.description).toBe('Tidies a change before review. Use when a change is ready to commit.')
  // A clean general skill: no filler tips, and no facts among them.
  expect(c.tips).toEqual([])
  expect(c.file).toEqual({ path: 'C:/home/.claude/skills/tidy/SKILL.md', loadedTokens: Math.round(BODY.length / 4), listingTokens: null })
  expect(Object.keys(c)).not.toContain('note')
})

test('the skill check flags a missing description, a vague one, a short body and conflicts', async () => {
  expect(skillCheck(skill('---\nname: tidy\n---\n' + BODY)).health.label).toBe('Risk')
  const vague = skillCheck(skill('---\nname: tidy\ndescription: Tidies things.\n---\nShort body.'))
  expect(vague.health.label).toBe('Needs attention')
  const texts = vague.health.findings.map(f => f.text).join('\n')
  expect(texts).toMatch(/short \(14 characters\)/)
  expect(texts).toMatch(/doesn't say when/)
  expect(texts).toMatch(/very short \(2 words\)/)
  // The short description and the missing "Use when" are one fix: one tip.
  expect(vague.tips[0]).toEqual({ kind: 'issue', text: 'Say in the description what it does and when to use it.' })
  expect(vague.tips.some(t => /Use when/.test(t.text))).toBe(false)
  const both = skillCheck(skill(FRONT + BODY + '\nAlways commit small changes.\nNever commit small changes.'))
  expect(both.health.findings.some(f => /Rules may conflict/.test(f.text))).toBe(true)
})

test('the skill check: a missing linked file is a risk, with its line', async () => {
  const text = FRONT + BODY + '\nRead [the guide](references/guide.md) first.'
  const missing = skillCheck(skill(text, { exists: { 'references/guide.md': { skill: false, project: false } } }))
  expect(missing.health.label).toBe('Risk')
  const f = missing.health.findings.find(x => x.level === 'risk')!
  expect(f.text).toMatch(/references\/guide\.md \(line 17\)/)
  const found = skillCheck(skill(text, { exists: { 'references/guide.md': { skill: true, project: false } } }))
  expect(found.health.label).toBe('Healthy')
})

test('the skill check counts tools only when named as tools', async () => {
  const plain = skillCheck(skill(FRONT + BODY + '\nWrite the summary. Read the diff.'))
  expect(plain.health.findings.some(f => /Names the tools/.test(f.text))).toBe(false)
  const named = skillCheck(skill(FRONT + BODY + '\nUse the `Bash` tool, then AskUserQuestion.'))
  expect(named.health.findings.find(f => /Names the tools/.test(f.text))?.text).toMatch(/Bash, AskUserQuestion/)
  const runs = skillCheck(skill(FRONT + BODY + '\nRun the tests before you finish.'))
  expect(runs.health.findings.some(f => /names no tool or command/.test(f.text))).toBe(true)
  const shown = skillCheck(skill(FRONT + BODY + '\nRun the tests with `npm test`.'))
  expect(shown.health.findings.some(f => /names no tool or command/.test(f.text))).toBe(false)
})

test('the skill check: scope from where it lives and the paths it names', async () => {
  const paths = '\nEdit `hooks/views.tsx`, `hooks/strip.ts` and `assets/scenery.png`.'
  const here = { 'hooks/views.tsx': { skill: false, project: true }, 'hooks/strip.ts': { skill: false, project: true }, 'assets/scenery.png': { skill: false, project: true } }
  const fits = skillCheck(skill(FRONT + BODY + paths, { origin: 'project', exists: here }))
  expect(fits.scope.label).toBe('Project-specific')
  expect(fits.scope.findings.some(f => /Names 3 project paths, e\.g\. hooks\/views\.tsx/.test(f.text))).toBe(true)
  // A user skill naming another project's paths: still project-specific.
  const none = Object.fromEntries(Object.keys(here).map(k => [k, { skill: false, project: false }]))
  const elsewhere = skillCheck(skill(FRONT + BODY + paths, { exists: none }))
  expect(elsewhere.scope.label).toBe('Project-specific')
  // In the project's folder, naming no paths: project-specific by where it lives.
  expect(skillCheck(skill(FRONT + BODY, { origin: 'plugin' })).scope.label).toBe('Project-specific')
  // About one tool, by its description.
  const pdf = skillCheck(skill('---\nname: tidy\ndescription: Fills PDF forms. Use when a PDF form needs filling.\n---\n' + BODY))
  expect(pdf.scope.label).toBe('Tool-specific')
})

test('the skill check says Unknown, and where it looked, when the file is not found', async () => {
  const c = skillCheck(skill('', { file: null, tried: ['C:/home/.claude/skills/tidy/SKILL.md'] }))
  expect([c.health.label, c.scope.label]).toEqual(['Unknown', 'Unknown'])
  expect(c.health.findings[0]!.text).toMatch(/Looked in C:\/home\/\.claude\/skills\/tidy\/SKILL\.md/)
  expect(c.description).toBeNull()
  expect(c.file).toBeNull()
  expect(c.tips).toEqual([])
})

test('the skill tips are recommendations drawn from its text, never facts, at most three', async () => {
  const broad = '---\nname: tidy\ndescription: Plans work. Use this for EVERY request that edits files.\n---\n' + BODY + '\nAsk with AskUserQuestion and wait for the user.'
  const c = skillCheck(skill(broad, { shownPath: '~/.claude/skills/tidy/SKILL.md', listingTokens: 120 }))
  expect(c.tips.map(t => t.kind)).toEqual(['recommendation', 'recommendation'])
  expect(c.tips[0]!.text).toMatch(/nearly every request/)
  expect(c.tips[1]!.text).toMatch(/stops to ask you/)
  // The facts live in the file's label rows, not in the tips.
  expect(c.file).toEqual({ path: '~/.claude/skills/tidy/SKILL.md', loadedTokens: expect.any(Number), listingTokens: 120 })
  expect(c.tips.some(t => /SKILL\.md|tokens|lives at|Load it with/.test(t.text))).toBe(false)
  // A command to try once, cut when long.
  const long = skillCheck(skill(FRONT + BODY + '\nRun `node --import ./x.mjs --experimental-strip-types --no-warnings y.mts`.'))
  expect(long.tips[0]!.text).toMatch(/run `node --import \.\/x\.mjs --experimental-st…` once yourself/)
  // Issues first, then recommendations, never more than three.
  const many = skillCheck(skill('---\nname: other\ndescription: Tidies.\n---\nRun `npm test`. Use AskUserQuestion for every request.', {}))
  expect(many.tips.length).toBeLessThanOrEqual(3)
  expect(many.tips[0]!.kind).toBe('issue')
  expect(many.tips.at(-1)!.kind).toBe('recommendation')
  // A tool-specific skill: check the tool is there.
  const pdf = skillCheck(skill('---\nname: tidy\ndescription: Fills PDF forms. Use when a PDF form needs filling.\n---\n' + BODY))
  expect(pdf.tips).toEqual([{ kind: 'recommendation', text: 'It depends on PDF: check that it’s installed or connected here before counting on it.' }])
})

test('more tips with Haiku: the prompt says what it sends, the answer may run to ~2k tokens and gives at most five tips', async () => {
  const p = skillAiPrompt({ name: 'tidy', text: 'Do the thing.', projectName: 'token-siege', names: ['hooks/', 'README.md'] })
  expect(p).toMatch(/<skill>\nDo the thing\.\n<\/skill>/)
  expect(p).toMatch(/"token-siege", whose top level holds: hooks\/, README\.md\./)
  expect(skillAiPrompt({ name: 'tidy', text: 'x', projectName: null, names: [] })).toMatch(/No project is open/)
  expect(skillAiPrompt({ name: 'tidy', text: 'a'.repeat(SKILL_AI_MAX_CHARS + 10), projectName: null, names: [] })).toMatch(/cut to its first 24,000 characters/)
  const est = skillAiEstimate(p)
  expect(est % 500).toBe(0)
  expect(SKILL_AI_MAX_TOKENS).toBe(2_000)
  expect(est).toBeGreaterThan(1_000 + SKILL_AI_MAX_TOKENS)
  expect(parseSkillTips('Here you go:\n- **Use it** for reviews.\n- Check `npm test` runs.\n- Adapt the paths.\n- A fourth.\n- A fifth.\n- A sixth.')).toEqual([
    'Use it for reviews.',
    'Check `npm test` runs.',
    'Adapt the paths.',
    'A fourth.',
    'A fifth.',
  ])
  expect(parseSkillTips('1. One.\n2) Two.')).toEqual(['One.', 'Two.'])
  expect(parseSkillTips('Just one sentence.')).toEqual(['Just one sentence.'])
  expect(parseSkillTips('')).toEqual([])
})

test('the skill check counts the project as named only as a whole word', async () => {
  // Counted per line: two lines name it.
  const text = FRONT + BODY + '\nReport the result.\nSee the repo notes.\nThen the repo board.'
  expect(skillCheck(skill(FRONT + BODY + '\nReport each result to the reporter.', { projectName: 'repo' })).scope.label).toBe('General')
  const named = skillCheck(skill(text, { projectName: 'repo' }))
  expect(named.scope.label).toBe('Project-specific')
  expect(named.scope.findings[0]!.text).toMatch(/Names "repo" 2 times/)
})

test('a portrait is the first frame of the walk sheet, from squares or one-row strokes', () => {
  // Squares: the next move starts from the square's corner. The second frame's square is left out.
  expect(firstFrame('<path fill="#111111" d="M2 1h3v2h-3zm1 4h1v1h-1zm30 0h1v1h-1z"/>', 32)).toEqual([
    { x: 2, y: 1, w: 3, h: 2, fill: '#111111' },
    { x: 3, y: 5, w: 1, h: 1, fill: '#111111' },
  ])
  // Strokes: the next move starts from the stroke's end.
  expect(firstFrame('<path stroke="#222222" d="M2 1h3m-3 1h4"/>', 32)).toEqual([
    { x: 2, y: 1, w: 3, h: 1, fill: '#222222' },
    { x: 2, y: 2, w: 4, h: 1, fill: '#222222' },
  ])
  // Every monster has one, with real art in it, much lighter than its whole sheet.
  for (const m of MONSTERS) {
    const { source, w, h } = portrait(m.id)
    // Trimmed to the standing monster's top: its first row of cells starts the picture.
    expect(w).toBe(128)
    expect(h).toBeGreaterThanOrEqual(72)
    expect(h).toBeLessThanOrEqual(106)
    const [, down, dot] = /translate[(][0-9]+ (-?[0-9]+)[)] scale[(]([0-9])[)]/.exec(source)!
    const rows = [...source.matchAll(/M[0-9]+ ([0-9]+)h/g)].map(p => Number(p[1]))
    expect(Math.min(...rows) * Number(dot) + Number(down)).toBe(0)
    expect(source).toContain('<path')
    expect(source).not.toMatch(/NaN|Infinity/)
    expect(source.length).toBeLessThan(15_000)
    // See-through: nothing is painted behind the monster, and a still one has no animation.
    expect(source).not.toMatch(/<rect|animation/)
  }
})

test('an attacking portrait plays its attack once, and each play is a picture of its own', () => {
  for (const m of MONSTERS) {
    const { source } = portrait(m.id, 1)
    expect(source).toContain('steps(1) 1 both')
    // Never a loop: once over, it costs nothing.
    expect(source).not.toContain('infinite')
    expect(source).toContain('prefers-reduced-motion')
    expect(source).not.toMatch(/NaN|Infinity|undefined/)
    // The engine refuses an Svg over 131072 characters.
    expect(source.length).toBeLessThan(131_072)
    expect(portrait(m.id, 2).source).not.toBe(source)
  }
  // An attack that reaches above the standing monster is squashed to fit; the goblin's never does.
  expect(portrait('stone-golem', 1).source).toContain('scale(1,0.')
  expect(portrait('goblin', 1).source).not.toContain('scale(1,0.')
})

test("the Battle log's WHY?: what it asks, and how its answer is read", () => {
  const blow = { id: 'a', at: 0, text: 'Fix it', real: 47_000, blocked: 310_000, trail: { mainRequests: 2, agents: 0, agentRequests: 0, tools: { Read: 5 }, skills: [] } }
  expect(whyPrompt(blow)).toContain('47k real tokens (a skeleton warrior)')
  // Cache reads are told as the saving they are: "blocked" was once read as a problem.
  expect(whyPrompt(blow)).toContain('310k were read cheaply from the prompt cache')
  expect(whyPrompt(blow)).not.toContain('blocked')
  expect(whyPrompt(blow)).not.toContain('Skills loaded')
  expect(whyEstimate(blow) % 500).toBe(0)
  expect(parseWhy('Like: a book.\n**Why:** big files.\nTip: read ranges.')).toEqual({ like: 'a book.', why: 'big files.', tip: 'read ranges.' })
  expect(parseWhy('Why: big files.\nTip:')).toEqual({ why: 'big files.' })
  expect(parseWhy('It read big files.')).toEqual({ why: 'It read big files.' })
  expect(parseWhy('  ')).toEqual({})
})

test('a response time reads in seconds, minutes or hours, rounded to the second', async () => {
  expect(fmtDuration(200)).toBe('1 SEC')
  expect(fmtDuration(8_400)).toBe('8 SEC')
  expect(fmtDuration(59_600)).toBe('1 MIN 00 SEC')
  expect(fmtDuration(134_000)).toBe('2 MIN 14 SEC')
  expect(fmtDuration(3_599_600)).toBe('1 H 00 MIN')
  expect(fmtDuration(3_900_000)).toBe('1 H 05 MIN')
})

// ---------------------------------------------------------------- background tasks

const notice = (id: string, status?: string, summary = 'done') =>
  `<task-notification>\n<task-id>${id}</task-id>\n${status ? `<status>${status}</status>\n` : ''}<summary>${summary}</summary>\n</task-notification>`

test('a tool call that leaves something running starts a background task', () => {
  expect(taskStarted('Bash', { command: 'npm test', description: 'Run the tests' }, { stdout: '', backgroundTaskId: 'b1' }, 5)).toEqual({ id: 'b1', kind: 'command', what: 'Run the tests', at: 5 })
  expect(taskStarted('PowerShell', { command: 'npm  run\n dev' }, { backgroundTaskId: 'b2' }, 5)?.what).toBe('npm run dev')
  expect(taskStarted('Agent', { description: 'Look around' }, { status: 'async_launched', agentId: 'a1' }, 5)).toEqual({ id: 'a1', kind: 'subagent', what: 'Look around', at: 5 })
  expect(taskStarted('Monitor', { description: 'Watch the log' }, { taskId: 'm1', timeoutMs: 0 }, 5)?.kind).toBe('monitor')
  expect(taskStarted('Workflow', {}, { status: 'async_launched', taskId: 'w1', workflowName: 'tidy' }, 5)).toEqual({ id: 'w1', kind: 'workflow', what: 'tidy', at: 5 })
})

test('a tool call that was waited for starts none', () => {
  expect(taskStarted('Bash', { command: 'ls' }, { stdout: 'a' }, 5)).toBe(null)
  expect(taskStarted('Bash', { command: 'x' }, { backgroundTaskId: 'b1', backgroundEndsWithFinalResponse: true }, 5)).toBe(null)
  expect(taskStarted('Agent', { description: 'd' }, { status: 'completed', agentId: 'a1' }, 5)).toBe(null)
  expect(taskStarted('Read', {}, undefined, 5)).toBe(null)
})

test('a notice ends its task, a monitor event does not, and a summary cannot end another', () => {
  expect(endedIn(notice('b1', 'completed') + '\n' + notice('b2', 'killed'))).toEqual(['b1', 'b2'])
  expect(endedIn(notice('m1'))).toEqual([])
  expect(endedIn(notice('m1', undefined, '<task-id>b9</task-id><status>completed</status>'))).toEqual([])
  expect(endedIn('the tests <status>completed</status>')).toEqual([])
})

test("the engine's list at a turn's end drops what is gone and adds what was missed", () => {
  const a = { id: 'a', kind: 'command' as const, what: 'A', at: 1 }
  const b = { id: 'b', kind: 'monitor' as const, what: 'B', at: 2 }
  const list = [a, b]
  expect(withTask(list, { ...a, at: 9 })).toEqual(list)
  expect(withoutTasks(list, ['x'])).toBe(list)
  expect(withoutTasks(list, ['a'])).toEqual([b])
  expect(settled(list, [{ id: 'b', type: 'monitor' }, { id: 'a', type: 'shell' }], 9)).toBe(list)
  expect(settled(list, [{ id: 'b', type: 'monitor' }, { id: 'c', type: 'MCP task', description: 'Build it' }], 9)).toEqual([b, { id: 'c', kind: 'task', what: 'Build it', at: 9 }])
  expect(settled(list, [], 9)).toEqual([])
})

test('what a prompt did, in plain words: steps first, the most next, chores last', () => {
  const tools = { Bash: 19, mcp__Claude_Browser__browser_batch: 5, mcp__ccd_turn__update_plan: 3, mcp__Claude_Browser__preview_start: 2, mcp__ccd_view__show_pane: 2, AskUserQuestion: 1, Agent: 2, Skill: 1, mcp__linear__search: 4 }
  const said = (t: Partial<ReturnType<typeof newTrail>>) => deeds({ ...newTrail(), ...t }).map(d => d.count + ' ' + d.word)
  expect(said({ mainRequests: 20, agents: 2, tools })).toEqual(['20 STEPS', '2 SUBAGENTS', '19 COMMANDS', '7 BROWSER', '1 QUESTION', '4 OTHER', '5 CHORES'])
  expect(said({ mainRequests: 1, tools: { Read: 1, Grep: 2, Glob: 1, 'mcp__claude-in-chrome__navigate': 1 } })).toEqual(['1 STEP', '3 SEARCHES', '1 FILE READ', '1 BROWSER'])
  expect(said({ mainRequests: 2 })).toEqual(['2 STEPS'])
})

test('a used skill is found in the Inventory by its name, a plugin one only as a plugin skill', () => {
  const tidy = { name: 'tidy', source: 'mine' as const, origin: 'user' as const }
  const art = { name: 'art', source: 'plugin' as const, origin: 'plugin' as const }
  const inv = { mine: [tidy], project: [], plugin: [art] }
  expect(usedSkills(['tidy', 'siege:art', 'tidy', 'pdf'], inv)).toEqual([{ name: 'tidy', item: tidy }, { name: 'art', item: art }, { name: 'pdf', item: null }])
  expect(usedSkills(['other:tidy'], inv)).toEqual([{ name: 'tidy', item: null }])
  expect(usedSkills(['tidy'], null)).toEqual([{ name: 'tidy', item: null }])
})

test('re-prompt: the local check asks about vague and mixed prompts only', async () => {
  for (const vague of ['the spider looks weird, fix it', 'can you make the menu look better', 'okay, please improve this thing a bit', 'okay now i would like to change the tower a bit, i want it to pop more', 'peux-tu corriger ce truc bizarre'])
    expect([vague, roughOf(vague)]).toEqual([vague, 'vague'])
  for (const mixed of [
    'make the bee bigger, add a changelog and fix the login page',
    'make the bee bigger. also add a changelog',
    'i want a button under the tower and i would like the log to open, then rename the pane',
    '- add a button\n- rename the pane\n- update the README',
    'ajoute un bouton, corrige le menu et supprime la page',
  ])
    expect([mixed, roughOf(mixed)]).toEqual([mixed, 'mixed'])
  for (const clear of [
    '',
    'approved',
    'fix it',
    'Yes, plan it',
    'ok do it',
    '/compact make it better',
    'In README.md, rename the Install heading to Installation',
    'Make it faster: hooks/strip.ts redraws too often',
    'Make the poison bee a bit bigger',
    'can you also put the time it took to respond to the prompt in the log?',
    'Why is my window always full?',
    'Would it be useful to have this in the game?',
    `fix this ${'x'.repeat(REPROMPT_MAX_CHARS)}`,
  ])
    expect([clear, roughOf(clear)]).toEqual([clear, null])
  expect(isFollowUp('Yes, approved')).toBe(true)
  expect(isFollowUp('Yes, and now rewrite the whole inventory pane as a table')).toBe(false)
})

test('re-prompt: a blow keeps its whole prompt, unless it is too long to rewrite', async () => {
  expect(keptText('short')).toEqual({ text: 'short' })
  const long = 'a'.repeat(500)
  expect(keptText(long)).toEqual({ text: 'a'.repeat(120), full: long })
  const tooLong = 'a'.repeat(REPROMPT_MAX_CHARS + 1)
  expect(keptText(tooLong)).toEqual({ text: 'a'.repeat(120) })
  for (const text of ['short', 'b'.repeat(119), 'b'.repeat(120), 'b'.repeat(121), long]) expect(draftOf(keptText(text))).toBe(text)
  // Only the start is left of one too long, or of a long one from before the whole was kept.
  expect(draftOf(keptText(tooLong))).toBe(null)
  expect(draftOf({ text: '  ' })).toBe(null)
  expect(draftOf({ text: '/compact' })).toBe(null)
})

test('re-prompt: the question, its estimate and its answer', async () => {
  const trail = { mainRequests: 9, agents: 0, agentRequests: 0, tools: { Read: 14 }, skills: [] }
  expect(repromptPrompt('fix it')).toContain('<draft>\nfix it\n</draft>')
  expect(repromptPrompt('fix it')).not.toContain('already sent')
  expect(repromptPrompt('fix it', { trail })).toContain('9 requests · Read 14')
  expect(repromptEstimate('fix it') % 500).toBe(0)
  expect(repromptEstimate('fix it')).toBeGreaterThan(1_000 + repromptMaxTokens('fix it'))

  expect(parseReprompt('GOOD')).toEqual({ prompts: [] })
  expect(parseReprompt('**Good.**')).toEqual({ prompts: [] })
  expect(parseReprompt('PROMPT:\nFix the spider.\n\nIt should [what?].\nWHY: Names the problem.')).toEqual({
    prompts: ['Fix the spider.\n\nIt should [what?].'],
    why: 'Names the problem.',
  })
  expect(parseReprompt('PROMPT:\r\n```\r\nOne.\r\n```\r\n\r\n**PROMPT:** Two.\r\n**WHY:** Split.')).toEqual({ prompts: ['One.', 'Two.'], why: 'Split.' })
  // Cut short, or not in the form asked for.
  expect(parseReprompt('PROMPT:\nFix the spi')).toBe(null)
  expect(parseReprompt('Sure, I will fix the spider.')).toBe(null)
  expect(parseReprompt('')).toBe(null)
})

// ---------------------------------------------------------------- look ahead

import { FORECAST_MIN_MS, forecastOf, forecastText, fmtLeft, outlookOf, weekOf, WINDOW_MS } from '../hooks/forecast'
import { barsLayerSvg as barsForTest } from '../hooks/strip'

const HOUR = 60 * 60 * 1000
/** A window that resets at `reset`, read `elapsed` after it opened. */
const at = (reset: number, elapsed: number) => reset - WINDOW_MS + elapsed

test('forecast: unknown without a reading, a reset time, or enough of the window', async () => {
  const reset = Date.parse('2026-12-15T20:00:00Z')
  expect(forecastOf(null, 0).kind).toBe('unknown')
  expect(forecastOf({ percent: 40 }, 0).kind).toBe('unknown')
  expect(forecastOf({ percent: 40, resetsAt: new Date(reset).toISOString() }, at(reset, FORECAST_MIN_MS - 1)).kind).toBe('unknown')
  expect(forecastOf({ percent: 1, resetsAt: new Date(reset).toISOString() }, at(reset, 2 * HOUR)).kind).toBe('unknown')
  expect(forecastOf({ percent: 100, resetsAt: new Date(reset).toISOString() }, at(reset, 2 * HOUR)).kind).toBe('down')
})

test('forecast: falls before the reset at a fast pace, holds at a slow one', async () => {
  const reset = Date.parse('2026-12-15T20:00:00Z')
  const iso = new Date(reset).toISOString()
  // 60% in 1 hour: 40% more takes 40 minutes, long before the reset 4 hours away.
  const fast = forecastOf({ percent: 60, resetsAt: iso }, at(reset, HOUR))
  expect(fast.kind).toBe('falls')
  if (fast.kind === 'falls') {
    expect(Math.round(fast.inMs / 60000)).toBe(40)
    expect(fast.isNear).toBe(false)
  }
  // 20% in 2 hours: 3 more hours at that pace spends 30% more, 50% to spare.
  const slow = forecastOf({ percent: 20, resetsAt: iso }, at(reset, 2 * HOUR))
  expect(slow.kind).toBe('holds')
  if (slow.kind === 'holds') expect(Math.round(slow.leftAtReset)).toBe(50)
  expect(forecastText(slow)).toBe('holds until the reset at this pace')
  expect(forecastText(fast)).toBe('falls in ~40m at this pace')
})

test('forecast: the strip outlook is coarse, and the week reads as % left', async () => {
  const reset = Date.parse('2026-12-15T20:00:00Z')
  const iso = new Date(reset).toISOString()
  // 50% in 2 hours: the rest takes 2 hours, rounded to 5 minutes past the hour.
  expect(outlookOf({ percent: 50, resetsAt: iso }, { percent: 38.4 }, at(reset, 2 * HOUR))).toEqual({ fallsInMin: 120, weekLeft: 62 })
  expect(outlookOf({ percent: 20, resetsAt: iso }, null, at(reset, 2 * HOUR))).toEqual({})
  expect(weekOf([{ kind: 'five_hour', percentUsed: 5 }, { kind: 'seven_day', percentUsed: 30, resetsAt: iso }])).toEqual({ percent: 30, resetsAt: iso })
  expect(weekOf([{ kind: 'five_hour', percentUsed: 5 }])).toBe(null)
  expect(fmtLeft(100 * 60000)).toBe('1H 40M')
  expect(fmtLeft(18 * 60000)).toBe('18M')
})

test('forecast: the strip warns only while it will fall, red when close; the week is a gold word', async () => {
  const view = { stage: 'fresh', cracks: 0, damage: 1, life: { mode: 'alive' }, hp: 60, shieldSteps: 0, contextPercent: 0, isWorking: false, blow: null } as const
  const quiet = barsForTest({ ...view })
  expect(quiet).not.toContain('TOWER FALLS')
  expect(quiet).not.toContain('WEEK')
  const far = barsForTest({ ...view, fallsInMin: 100, weekLeft: 41 })
  expect(far).toContain('TOWER FALLS IN ~1H 40M')
  expect(far).toContain('#f18acb')
  // The week's share is not drawn on the strip (removed 2026-12-16).
  expect(far).not.toContain('WEEK')
  const near = barsForTest({ ...view, fallsInMin: 18 })
  expect(near).toContain('TOWER FALLS IN ~18M')
  expect(near).toContain('#ff5c5c')
})

test('status line: the forecast and the week join it', async () => {
  const reset = Date.parse('2026-12-15T20:00:00Z')
  const line = statusLine({
    rate: { percent: 60, resetsAt: new Date(reset).toISOString() },
    learn: { tokens: 0, percent: 0 },
    last: undefined,
    shield: null,
    life: { mode: 'alive' },
    now: at(reset, HOUR),
    week: { percent: 59 },
  })
  // Loud when the tower will fall before the reset.
  expect(line).toMatch(/^⚠ TOWER FALLS IN ~40M · 40% left · reset \d\d:\d\d · week 41%$/)
  const ko = statusLine({ rate: { percent: 100, resetsAt: new Date(reset).toISOString() }, learn: { tokens: 0, percent: 0 }, last: undefined, shield: null, life: { mode: 'ko' }, now: 0 })
  expect(ko).toMatch(/^💥 KNOCKED OUT · refills \d\d:\d\d$/)
})

test('tower sheet: the reserve card carries the outlook', async () => {
  const reset = Date.parse('2026-12-15T20:00:00Z')
  const iso = new Date(reset).toISOString()
  const r = reserveOf({ percent: 20, resetsAt: iso }, { tokens: 0, percent: 0 }, forecastOf({ percent: 20, resetsAt: iso }, at(reset, 2 * HOUR)), { percent: 70 })
  expect(r.outlook[0]).toBe('At this pace: holds until the reset, ~50% to spare.')
  expect(r.outlook[1]).toMatch(/^Weekly siege: 30% left\.$/)
})

// ---------------------------------------------------------------- the chronicle

import { addBlow, addKnockout, CHRONICLE_DAYS, chronicleView, dayKey, emptyChronicle, markPatterns, modelName, projectName } from '../hooks/chronicle'
import { chartSvg } from '../hooks/chronicle-pane'

const DAY = 24 * HOUR
const NOON = new Date('2026-12-15T12:00:00').getTime()

test('chronicle: a prompt adds its numbers to its day, with its monster, verdict, project and model', async () => {
  let c = addBlow(emptyChronicle(), { at: NOON, real: 250_000, blocked: 900_000, rough: 'mixed', project: 'token-siege', model: 'claude-opus-5-5' })
  c = addBlow(c, { at: NOON + HOUR, real: 12_000, blocked: 40_000, rough: null, project: 'notes', model: 'claude-haiku-5-5' })
  expect(c.days).toHaveLength(1)
  const d = c.days[0]!
  expect(d.day).toBe(dayKey(NOON))
  expect(d).toMatchObject({ prompts: 2, real: 262_000, blocked: 940_000, heavy: 1, horrors: 1, mixed: 1, vague: 0 })
  expect(d.monsters).toEqual({ 'abyssal-horror': 1, goblin: 1 })
  expect(d.projects).toEqual({ 'token-siege': 250_000, notes: 12_000 })
  expect(d.models).toEqual({ Opus: 250_000, Haiku: 12_000 })
  expect(JSON.stringify(c)).not.toContain('refactor')
})

test('chronicle: keeps 8 weeks, the oldest dropped', async () => {
  let c = emptyChronicle()
  for (let i = 0; i < CHRONICLE_DAYS + 5; i++) c = addBlow(c, { at: NOON + i * DAY, real: 1_000, blocked: 0, rough: null })
  expect(c.days).toHaveLength(CHRONICLE_DAYS)
  expect(c.days[0]!.day).toBe(dayKey(NOON + 5 * DAY))
})

test('chronicle: names', async () => {
  expect(modelName('claude-sonnet-5-5')).toBe('Sonnet')
  expect(modelName('claude-fable-5-2')).toBe('Fable')
  expect(modelName('gpt-x')).toBe('gpt-x')
  expect(projectName('C:\\Users\\me\\Projects\\token-siege')).toBe('token-siege')
  expect(projectName('/home/me/web-shop/')).toBe('web-shop')
  expect(projectName(null)).toBe(undefined)
})

test('chronicle: the pane reads this week against the one before', async () => {
  let c = emptyChronicle()
  // Last week: 2 prompts, 300k, one mixed. This week: 1 prompt, 150k, none rough; one knockout.
  c = addBlow(c, { at: NOON - 9 * DAY, real: 200_000, blocked: 0, rough: 'mixed', project: 'a', model: 'claude-opus-5-5' })
  c = addBlow(c, { at: NOON - 8 * DAY, real: 100_000, blocked: 0, rough: null, project: 'a', model: 'claude-opus-5-5' })
  c = addBlow(c, { at: NOON - DAY, real: 150_000, blocked: 450_000, rough: null, project: 'b', model: 'claude-sonnet-5-5' })
  c = addKnockout(c, NOON - DAY)
  c = markPatterns(c, NOON - 2 * DAY)
  const v = chronicleView(c, NOON)
  expect(v.hasData).toBe(true)
  expect(v.week).toMatchObject({ prompts: 1, real: 150_000, knockouts: 1 })
  expect(v.lastWeek).toMatchObject({ prompts: 2, real: 300_000, mixed: 1 })
  expect(v.change).toBe(-50)
  expect(v.shieldShare).toBe(75)
  expect(v.heaviest).toEqual({ day: dayKey(NOON - DAY), real: 150_000, horrors: 0 })
  expect(v.projects).toEqual([['b', 150_000]])
  expect(v.models).toEqual([['Sonnet', 150_000]])
  expect(v.habits[0]).toEqual({ name: 'MANY TASKS IN ONE', before: 1, after: 0 })
  expect(v.bars).toHaveLength(14)
  expect(v.bars[13]!.isToday).toBe(true)
  expect(v.bars.filter(b => b.isThisWeek)).toHaveLength(7)
  expect(v.patternsAt).toBe(NOON - 2 * DAY)
  expect(v.lastKnockoutAt).toBe(NOON - DAY)
  expect(chronicleView(emptyChronicle(), NOON).hasData).toBe(false)
})

test('chronicle: past three names, the rest fold into others', async () => {
  let c = emptyChronicle()
  for (const [p, n] of [['a', 40], ['b', 30], ['c', 20], ['d', 6], ['e', 4]] as const) c = addBlow(c, { at: NOON, real: n * 1000, blocked: 0, rough: null, project: p })
  expect(chronicleView(c, NOON).projects).toEqual([['a', 40_000], ['b', 30_000], ['c', 20_000], ['others', 10_000]])
})

test('chronicle: the 14-day chart is a crisp vector picture, today in gold', async () => {
  const v = chronicleView(addBlow(emptyChronicle(), { at: NOON, real: 5_000, blocked: 0, rough: null }), NOON)
  const svg = chartSvg(v.bars)
  expect(svg).toContain('shape-rendering="crispEdges"')
  expect(svg).toContain('#f5c76b')
  expect(svg).not.toMatch(/<image|base64/)
})

// ---------------------------------------------------------------- the game layer

import { cleanStreak, earn, metNow, noteWindow, shieldSvg, upgradesSvg, windowHeld, ACHIEVEMENTS } from '../hooks/achievements'
import { wavesOf, WAVE_GAP_MS } from '../hooks/waves'

test('achievements: CACHE MASTER, LEAN WEEK and NO HORRORS from the days', async () => {
  let c = emptyChronicle()
  // Last week, 3 heavy days; this week, 5 cache-heavy prompts on one day.
  for (const n of [10, 9, 8]) c = addBlow(c, { at: NOON - n * DAY, real: 300_000, blocked: 0, rough: null })
  for (let i = 0; i < 5; i++) c = addBlow(c, { at: NOON - DAY + i, real: 10_000, blocked: 90_000, rough: null })
  expect(metNow(c, NOON).sort()).toEqual(['cache', 'lean'])
  // A horror 10 days ago: the streak counts the days with prompts since.
  for (const n of [2, 1, 0]) c = addBlow(c, { at: NOON - n * DAY, real: 5_000, blocked: 0, rough: null })
  expect(cleanStreak(c.days)).toBe(3)
  expect(metNow(c, NOON)).toContain('clean')
  // Kept once earned, and new only once.
  const first = earn(c, ['cache', 'clean'], NOON)
  expect(first.fresh.map(a => a.id)).toEqual(['cache', 'clean'])
  expect(earn(first.chronicle, ['cache'], NOON + 1).fresh).toEqual([])
  expect(earn(first.chronicle, ['cache'], NOON + 1).chronicle).toBe(first.chronicle)
})

test('achievements: HELD THE LINE judges a whole window once it reset', async () => {
  const reset = new Date(NOON + HOUR).toISOString()
  let c = noteWindow(emptyChronicle(), reset, 80, false)
  c = noteWindow(c, reset, 45, true)
  c = noteWindow(c, reset, 31, false)
  expect(c.window).toEqual({ resetsAt: reset, low: 31, prompts: 1 })
  expect(windowHeld(c, NOON)).toBe(false)
  expect(windowHeld(c, NOON + 2 * HOUR)).toBe(true)
  expect(noteWindow(c, reset, 31, false)).toBe(c)
  expect(windowHeld(noteWindow(c, reset, 29, false), NOON + 2 * HOUR)).toBe(false)
  // No prompts in the window: nothing held.
  expect(windowHeld(noteWindow(emptyChronicle(), reset, 90, false), NOON + 2 * HOUR)).toBe(false)
})

test('achievements: each earned one adds its piece by the tower; shields are crisp vectors', async () => {
  expect(upgradesSvg([], 270)).toBe('')
  const all = upgradesSvg(['held', 'cache', 'lean', 'clean'], 270)
  expect(all).toContain('#f1a33c')
  expect(all).toContain('#5fd3dc')
  expect(upgradesSvg(['lean'], 270)).not.toContain('#f1a33c')
  const lit = shieldSvg(ACHIEVEMENTS[0]!, true)
  expect(lit).toContain('#f5c76b')
  expect(shieldSvg(ACHIEVEMENTS[0]!, false)).not.toContain('#f5c76b')
  expect(lit).not.toMatch(/<image|base64/)
})

test('waves: blows within 10 minutes of each other are one wave', async () => {
  const trail = newTrail()
  const blow = (id: string, at: number, real: number) => ({ id, at, text: '', real, blocked: 0, trail })
  const t = NOON
  const waves = wavesOf([blow('d', t, 50_000), blow('c', t - 4 * 60000, 20_000), blow('b', t - 9 * 60000, 10_000), blow('a', t - 9 * 60000 - WAVE_GAP_MS - 1, 5_000)])
  expect(waves.map(w => w.blows.map(b => b.id))).toEqual([['d', 'c', 'b'], ['a']])
  expect(waves[0]!.real).toBe(80_000)
  expect(waves[0]!.spanMs).toBe(9 * 60000)
  expect(wavesOf([])).toEqual([])
})

test('the strip draws the earned upgrades by a standing tower, none by ruins', async () => {
  const view = { stage: 'fresh', cracks: 0, damage: 1, life: { mode: 'alive' }, hp: 60, shieldSteps: 0, contextPercent: 0, isWorking: false, blow: null } as const
  expect(stripSvg({ ...view, upgrades: ['held'] })).toContain('#f1a33c')
  expect(stripSvg({ ...view, upgrades: ['held'] })).not.toBe(stripSvg({ ...view }))
  expect(stripSvg({ ...view, damage: 'down', life: { mode: 'resting' }, upgrades: ['held'] })).not.toContain('#f1a33c')
  expect(stripAlt({ ...view, upgrades: ['held', 'lean'] })).toContain('Upgrades: the left torch, the stone wall.')
})

// ---------------------------------------------------------------- sharper advice

import { helpersLine, loadoutOf, modelLine, moreLines, toolsLine } from '../hooks/advice'
import { statOf } from '../hooks/preflight'

const breakdown = {
  totalTokens: 64_000,
  model: 'Opus 5.5',
  categories: [
    { name: 'System prompt', tokens: 3_000, kind: 'used' },
    { name: 'MCP tools', tokens: 21_000, kind: 'used' },
    { name: 'Messages', tokens: 24_000, kind: 'used' },
    { name: 'Free space', tokens: 136_000, kind: 'free' },
  ],
  mcpTools: [
    { serverName: 'github', tokens: 9_800, isLoaded: true },
    { serverName: 'linear', tokens: 4_400, isLoaded: true },
    { serverName: 'github', tokens: 7_200, isLoaded: true },
    { serverName: 'unused', tokens: 50_000, isLoaded: false },
  ],
}
const stat = (real: number, agents = 0, agentReal?: number) => ({ at: 0, real, chars: 100, reads: 0, agents, skillTokens: 0, ...(agentReal === undefined ? {} : { agentReal }) })

test('advice: the loadout sums loaded MCP tools by server, and what is carried besides messages', async () => {
  const l = loadoutOf(breakdown)!
  expect(l.mcp).toBe(21_400)
  expect(l.servers).toEqual([['github', 17_000], ['linear', 4_400]])
  expect(l.carried).toBe(40_000)
  expect(l.parts.map(([n]) => n)).toEqual(['System prompt', 'MCP tools', 'Messages'])
  expect(loadoutOf({})).toBe(null)
})

test('advice: Tools watches MCP weight and names the heaviest server', async () => {
  const t = toolsLine(loadoutOf(breakdown))!
  expect(t.state).toBe('problem')
  expect(t.fact).toContain('2 MCP servers carry 21k of 64k context (33%)')
  expect(t.todo.join(' ')).toContain('Heaviest: github, 17k.')
  const light = toolsLine(loadoutOf({ ...breakdown, mcpTools: [{ serverName: 'x', tokens: 1_000, isLoaded: true }] }))!
  expect(light.state).toBe('ok')
  expect(toolsLine(null)).toBe(null)
})

test('advice: Model hints at a lighter model only for Opus on small asks, after enough prompts', async () => {
  const small = Array.from({ length: 8 }, () => stat(12_000))
  expect(modelLine('Opus 5.5', small)!.state).toBe('watch')
  expect(modelLine('Opus 5.5', small)!.todo[0]).toContain('/model sonnet')
  expect(modelLine('Sonnet 5.5', small)!.state).toBe('ok')
  expect(modelLine('Opus 5.5', Array.from({ length: 8 }, () => stat(90_000)))!.state).toBe('ok')
  expect(modelLine('Opus 5.5', small.slice(0, 3))!.fact).toContain('Too few')
  expect(modelLine(undefined, small)).toBe(null)
})

test('advice: Helpers flags prompts whose subagents cost more than the main answer', async () => {
  expect(helpersLine([stat(10_000)])).toBe(null)
  const ok = helpersLine([stat(100_000, 1, 20_000)])!
  expect(ok.state).toBe('ok')
  const heavy = helpersLine([stat(100_000, 2, 70_000), stat(50_000, 1, 10_000), stat(60_000, 3, 52_000)])!
  expect(heavy.state).toBe('watch')
  expect(heavy.word).toBe('2 of 3')
  expect(heavy.fact).toContain('up to 70k')
  expect(moreLines({ loadout: loadoutOf(breakdown), history: [stat(100_000, 2, 70_000)] }).map(l => l.label)).toEqual(['Tools', 'Model', 'Helpers'])
})

test('a prompt keeps what its subagents spent, in its number-only history', async () => {
  const s = statOf({ at: 1, real: 90_000, text: 'x', trail: { ...newTrail(), agents: 2, agentReal: 60_000 } })
  expect(s.agentReal).toBe(60_000)
})

// ---------------------------------------------------------------- polish

import { HIT_AT_MS, hitClip, hitTier } from '../hooks/sound'

test('sound: one clip per tier, played as the strike lands', async () => {
  expect(hitTier(12_000)).toBe('small')
  expect(hitTier(79_999)).toBe('small')
  expect(hitTier(80_000)).toBe('big')
  expect(hitTier(199_999)).toBe('big')
  expect(hitTier(200_000)).toBe('horror')
  expect(hitClip(250_000)).toBe('assets/sounds/hit-horror.wav')
  expect(HIT_AT_MS).toBeGreaterThan(0)
  expect(HIT_AT_MS).toBeLessThan(BLOW_MS)
})
