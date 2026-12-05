// The strip, the Tower sheet and the knocked-out pane, through the engine's test kit. The v1
// pane tests are kept in reference/v1/tests.

import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

/** What the engine answers beneath the mod in these tests. */
function engine(on: On) {
  const clock = mock.clock(on, { now: 1_000_000 })
  on('session.id', () => ({ value: 'abcdef1234567890' }))
  // Opening the strip refreshes the status line, which asks for the surfaces.
  on('session.surfaces', () => ({ value: ['desktop'] as const }))
  return clock
}

type Mounted = Awaited<ReturnType<Parameters<Parameters<typeof test>[1]>[0]['ui']['mount']>>

/**
 * Whether the sheet shows a word: as text (the terminal, the sentences) or as
 * a pixel-font picture whose alt is the word (graphical surfaces).
 */
async function shows(ui: Mounted, text: RegExp): Promise<boolean> {
  if (await ui.find({ type: 'Text', text })) return true
  return (await ui.findAll({ type: 'Svg' })).some(svg => text.test(String(svg.props.alt ?? '')))
}

const BAND = {
  plugin: 'token-siege',
  component: 'AbovePrompt',
  requestId: 'band',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 20,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

function pane(requestId: string) {
  return {
    plugin: 'token-siege',
    component: 'Pane',
    requestId,
    props: {
      title: requestId,
      isFocused: false,
      bodyColumns: 80,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 40 },
      view: {},
    },
  } as const
}

test('the strip draws on graphical surfaces with its close and Tower sheet buttons', async ($, on) => {
  engine(on)
  for (const surface of ['desktop', 'mobile', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    // The scenery, the tower layer, the bars layer and the four button icons; four buttons: close, the Tower sheet, the Inventory and the Battle log.
    expect(await ui.findAll({ type: 'Svg' })).toHaveLength(7)
    expect(await ui.findAll({ type: 'Button' })).toHaveLength(4)
    // The words are pixels in the tiles' pictures, not system text.
    expect(await ui.find({ type: 'Text', text: /CLOSE|TOWER|ITEMS|LOG/ })).toBeUndefined()
    expect(await ui.find({ key: 'ts-tower' })).toBeDefined()
    expect(await ui.find({ key: 'ts-items' })).toBeDefined()
    expect(await ui.find({ key: 'ts-log' })).toBeDefined()
    await ui.press({ key: 'ts-close' })
    expect(await ui.find({ key: 'ts-open' })).toBeDefined()
    await ui.press({ key: 'ts-open' })
    expect(await ui.findAll({ type: 'Svg' })).toHaveLength(7)
    await ui.unmount()
  }
})

test('during a hit the strip adds the hit and the monster its tokens call for', async ($, on) => {
  engine(on)
  let real = 0
  let agents = 0
  // Answer the strip's read of the blow now playing; the rest as stored.
  on('state.get', ((_$: unknown, e: { key: string }, next: (...a: unknown[]) => unknown) =>
    e.key === 'blow'
      ? { value: { value: { shape: 'blow-2', value: { id: `hit-${real}-${agents}`, at: 1_000_000, text: '', real, blocked: 5_000, trail: { agents }, hpBefore: 90, hpAfter: 89 } }, version: 1 } }
      : next(_$, e)) as never)
  for (const [tokens, subagents, monster, other] of [
    [19_999, 0, /goblin/, /bee|helpers/],
    [20_000, 0, /poison bee/, /goblin|helpers/],
    [19_999, 3, /goblin.*helpers for 3 subagents/, /bee/],
    [20_000, 60, /poison bee.*helpers for 60 subagents/, /goblin/],
    [39_999, 0, /poison bee/, /goblin|skeleton/],
    [40_000, 2, /skeleton warrior.*helpers for 2 subagents/, /goblin|bee/],
    [59_999, 0, /skeleton warrior/, /spider/],
    [60_000, 5, /spider.*helpers for 5 subagents/, /goblin|bee|skeleton/],
    [79_999, 0, /spider/, /golem/],
    [80_000, 4, /stone golem.*helpers for 4 subagents/, /goblin|bee|skeleton|spider/],
    [99_999, 0, /stone golem/, /king/],
    [100_000, 6, /skeleton king.*helpers for 6 subagents/, /goblin|bee|warrior|spider|golem/],
    [199_999, 0, /skeleton king/, /horror/],
    [200_000, 7, /abyssal horror.*helpers for 7 subagents/, /goblin|bee|skeleton|spider|golem|king/],
  ] as const) {
    real = tokens
    agents = subagents
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    // The seven pictures of a quiet strip, the hit and one monster.
    const alts = (await ui.findAll({ type: 'Svg' })).map(svg => String(svg.props.alt))
    expect(alts).toHaveLength(9)
    expect(alts.filter(alt => monster.test(alt))).toHaveLength(1)
    expect(alts.filter(alt => other.test(alt))).toHaveLength(0)
    // The bars are drawn over the monsters, so a spider dropping past never hides a reading.
    expect(alts.findIndex(alt => /5-hour reserve/.test(alt))).toBeGreaterThan(alts.findIndex(alt => monster.test(alt)))
    // The hit is drawn over the monsters, so a crowd never hides its numbers.
    expect(alts.findIndex(alt => /tower is hit/.test(alt))).toBeGreaterThan(alts.findIndex(alt => monster.test(alt)))
    await ui.unmount()
  }
})

test('the knocked-out pane offers rest, and no potion, on every surface', async ($, on) => {
  engine(on)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ko = await $.ui.mount({ ...pane('ts-ko'), surface })
    expect((await ko.find({ type: 'Text', text: /KNOCKED OUT/ }))?.text).toMatch(/KNOCKED OUT/)
    expect(await ko.find({ key: 'potion' })).toBeUndefined()
    expect(await ko.find({ key: 'rest' })).toBeDefined()
    await ko.unmount()
  }
})

test('the Tower sheet shows the reserve, the ward and the rot as words on every surface', async ($, on) => {
  engine(on)
  for (const surface of ['terminal', 'desktop'] as const) {
    const log = await $.ui.mount({ ...pane('ts-tower'), surface })
    expect(await shows(log, /^TOWER$/)).toBe(true)
    // No symbols before the titles, and no legend any more.
    expect(await log.find({ type: 'Text', text: /[♥◈✣🏰]/ })).toBeUndefined()
    expect(await log.find({ type: 'Text', text: /READ THE TOWER/ })).toBeUndefined()
    // Before any reading: no reserve yet, a cold ward, a clear context.
    expect(await shows(log, /5-HOUR RESERVE/)).toBe(true)
    expect(await shows(log, /^NO READING$/)).toBe(true)
    expect(await shows(log, /^COLD$/)).toBe(true)
    expect(await shows(log, /^CLEAR$/)).toBe(true)
    // Pictures on graphical surfaces only: the tower, and the pixel words, bars, rules and buttons.
    const svgs = await log.findAll({ type: 'Svg' })
    if (surface === 'terminal') expect(svgs).toHaveLength(0)
    else {
      expect(svgs.some(svg => String(svg.props.alt).startsWith('Tower:'))).toBe(true)
      // Every pixel picture names what it shows, for screen readers and these tests.
      expect(svgs.every(svg => String(svg.props.alt ?? '').length > 0)).toBe(true)
      // Square frames: the app draws a borderStyle as a rounded card, so the sheet uses none.
      expect((await log.findAll({ type: 'Box' })).some(box => box.props.borderStyle !== undefined)).toBe(false)
    }
    await log.unmount()
  }
})

test('the Tower sheet offers Warm up with its verdict, and Compact and Clear, Clear asking first', async ($, on) => {
  engine(on)
  for (const surface of ['terminal', 'desktop'] as const) {
    const log = await $.ui.mount({ ...pane('ts-tower'), surface })
    // A cold ward: warming up is not worth it; a clear context suggests nothing.
    expect(await shows(log, /^NOT WORTH IT$/)).toBe(true)
    expect(await log.find({ key: 'warm' })).toBeDefined()
    expect(await log.find({ key: 'compact' })).toBeDefined()
    expect(await log.find({ key: 'clear' })).toBeDefined()
    expect(await shows(log, /SUGGESTED/)).toBe(false)
    // Clear asks first, and Cancel takes the question back.
    await log.press({ key: 'clear' })
    expect(await log.find({ type: 'Text', text: /can't be undone/ })).toBeDefined()
    expect(await log.find({ key: 'clear-yes' })).toBeDefined()
    await log.press({ key: 'clear-no' })
    expect(await log.find({ key: 'clear-yes' })).toBeUndefined()
    expect(await log.find({ key: 'clear' })).toBeDefined()
    await log.unmount()
  }
})

test('Prepare for attack shows a local Battle plan, and the AI read asks first with its cost', async ($, on) => {
  engine(on)
  for (const surface of ['terminal', 'desktop'] as const) {
    const log = await $.ui.mount({ ...pane('ts-tower'), surface })
    expect(await log.find({ key: 'prepare' })).toBeDefined()
    // No plan before the first press. The plan stays in the session until the
    // next press, so the second surface still shows the one the first made.
    if (surface === 'terminal') expect(await shows(log, /BATTLE PLAN/)).toBe(false)
    await log.press({ key: 'prepare' })
    // The plan: local, said so, with a context tile and a pattern that is too early with no history.
    expect(await shows(log, /BATTLE PLAN/)).toBe(true)
    expect(await log.find({ type: 'Text', text: /no AI, no tokens used/ })).toBeDefined()
    expect(await shows(log, /^CONTEXT$/)).toBe(true)
    expect(await log.find({ type: 'Text', text: /^Too early · 0 prompts on record.$/ })).toBeDefined()
    // Each tile says its state and what to do, as bullets.
    expect(await shows(log, /^OK$/)).toBe(true)
    expect(await log.find({ type: 'Text', text: /^• Keep going: a pattern needs 5.$/ })).toBeDefined()
    // The AI read: the first press sends nothing and says it uses AI and what it costs.
    await log.press({ key: 'ai-ask' })
    expect(await log.find({ type: 'Text', text: /asks Haiku \(AI\) and uses about .* tokens/ })).toBeDefined()
    expect(await log.find({ type: 'Text', text: /never their text/ })).toBeDefined()
    expect(await log.find({ key: 'ai-run' })).toBeDefined()
    await log.press({ key: 'ai-cancel' })
    expect(await log.find({ key: 'ai-run' })).toBeUndefined()
    expect(await log.find({ key: 'ai-ask' })).toBeDefined()
    await log.unmount()
  }
})

test('Prepare for attack checks the instruction files read with every prompt, read-only', async ($, on) => {
  engine(on)
  const files: Record<string, string> = {
    'C:/repo/CLAUDE.md': '# Repo\n\nRun the tests with `npm test`. See @docs/setup.md.\n',
    'C:/home/.claude/CLAUDE.md': 'Prefer short answers.\n',
  }
  const read: string[] = []
  on('session.usage', ((_$: unknown, e: { breakdown?: string }, next: (...a: unknown[]) => unknown) =>
    e.breakdown === 'summary'
      ? {
          value: {
            context: {
              breakdown: {
                memoryFiles: [
                  { path: 'C:/repo/CLAUDE.md', type: 'Project', tokens: 900 },
                  { path: 'C:/home/.claude/CLAUDE.md', type: 'User', tokens: 300 },
                ],
              },
            },
          },
        }
      : next(_$, e)) as never)
  on('fs.read', ((_$: unknown, e: { path: string }) => {
    // The engine hands the path on in the platform's form.
    const path = e.path.replace(/\\/g, '/')
    read.push(path)
    return { value: files[path] }
  }) as never)
  // The include is gone: the check says so.
  on('fs.stat', (() => {
    throw new Error('ENOENT')
  }) as never)
  on('fs.write', (() => {
    throw new Error('the rules check must not write')
  }) as never)
  const log = await $.ui.mount({ ...pane('ts-tower'), surface: 'desktop' })
  await log.press({ key: 'prepare' })
  expect(await shows(log, /^RULES$/)).toBe(true)
  // The state is a pixel word in its colour, the verdict and reading one line, then what to do.
  expect(await shows(log, /^WATCH$/)).toBe(true)
  expect(await log.find({ type: 'Text', text: /^Needs attention · 2 files, ~1k tok per prompt\.$/ })).toBeDefined()
  expect(await log.find({ type: 'Text', text: /^• Fix the @docs\/setup\.md include in CLAUDE\.md \(Project\)\.$/ })).toBeDefined()
  expect(read.sort()).toEqual(['C:/home/.claude/CLAUDE.md', 'C:/repo/CLAUDE.md'])
  await log.unmount()
})

test('the Inventory lists your own and the project skills, and a slot opens its read-only check', async ($, on) => {
  engine(on)
  const files: Record<string, string> = {
    // Yours: a general skill that says when to use it.
    'C:/home/.claude/skills/tidy/SKILL.md':
      '---\nname: tidy\ndescription: Tidies a change. Use when a change is ready to commit.\n---\n' +
      'Read the diff, then use the `Bash` tool to run `npm test` and report what changed in one short line for the reviewer.\n'.repeat(5),
    // The project's: names two paths, one of them gone.
    'C:/repo/.claude/skills/siege-art/SKILL.md':
      '---\nname: siege-art\ndescription: Draws siege art. Use when adding a sprite.\n---\n' +
      'Edit `hooks/tower-art.ts` and `assets/old/tower.png` with care, keeping the palette and pixel scale consistent everywhere.\n'.repeat(5),
  }
  on('session.root', () => ({ value: 'C:/repo' }))
  on('env.get', ((_$: unknown, e: { name: string }) => ({ value: e.name === 'HOME' ? 'C:/home' : undefined })) as never)
  on('session.usage', ((_$: unknown, e: { breakdown?: string }, next: (...a: unknown[]) => unknown) =>
    e.breakdown === 'summary'
      ? {
          value: {
            context: {
              breakdown: {
                memoryFiles: [],
                skills: {
                  totalSkills: 3,
                  includedSkills: 3,
                  tokens: 300,
                  skillFrontmatter: [
                    { name: 'tidy', source: 'userSettings', tokens: 120 },
                    { name: 'siege-art', source: 'projectSettings', tokens: 90 },
                    { name: 'dataviz', source: 'built-in', tokens: 90 },
                  ],
                },
              },
            },
          },
        }
      : next(_$, e)) as never)
  on('fs.read', ((_$: unknown, e: { path: string }) => {
    const text = files[e.path.replace(/\\/g, '/')]
    if (text === undefined) throw new Error('ENOENT')
    return { value: text }
  }) as never)
  on('fs.stat', ((_$: unknown, e: { path: string }) => {
    if (e.path.replace(/\\/g, '/') === 'C:/repo/hooks/tower-art.ts') return { value: { kind: 'file' } }
    throw new Error('ENOENT')
  }) as never)
  on('fs.write', (() => {
    throw new Error('the skill check must not write')
  }) as never)

  for (const surface of ['desktop', 'terminal'] as const) {
    const inv = await $.ui.mount({ ...pane('ts-inventory'), surface })
    const slot = (key: string) => (surface === 'desktop' ? `open-${key}` : key)
    expect(await shows(inv, /INVENTORY/)).toBe(true)
    expect(await shows(inv, /MINE/)).toBe(true)
    expect(await shows(inv, /PROJECT/)).toBe(true)
    expect(await inv.find({ key: slot('mine-tidy') })).toBeDefined()
    // Each card opens with its own INSPECT button where pictures draw (no blank Button over the card).
    if (surface === 'desktop') expect(await shows(inv, /^inspect$/i)).toBe(true)
    // Built-in skills are not the project's: no slot.
    expect(await inv.find({ key: slot('mine-dataviz') })).toBeUndefined()

    // A general skill: healthy with its evidence, and project fit Not applicable.
    await inv.press({ key: slot('mine-tidy') })
    // The title: the pixel font (capitals) where pictures draw, the name as text in the terminal.
    expect(await shows(inv, surface === 'desktop' ? /^TIDY$/ : /^tidy$/)).toBe(true)
    expect(await shows(inv, /^HEALTHY$/)).toBe(true)
    expect(await shows(inv, /^GENERAL$/)).toBe(true)
    expect(await shows(inv, /^NOT APPLICABLE$/)).toBe(true)
    expect(await inv.find({ type: 'Text', text: /Description says when to use it/ })).toBeDefined()
    expect(await inv.find({ type: 'Text', text: /Names the tools it uses: Bash/ })).toBeDefined()
    expect(await inv.find({ type: 'Text', text: /~\/\.claude\/skills\/tidy\/SKILL\.md/ })).toBeDefined()
    expect(await inv.find({ type: 'Text', text: /Nothing was changed/ })).toBeDefined()
    // Its description under the title, not the whole SKILL.md.
    expect(await inv.find({ type: 'Text', text: /^Tidies a change\. Use when a change is ready to commit\.$/ })).toBeDefined()
    expect(await inv.find({ type: 'Markdown' })).toBeUndefined()
    expect(await inv.find({ type: 'Text', text: /Read the diff/ })).toBeUndefined()
    await inv.press({ key: 'close-skill' })
    expect(await inv.find({ key: slot('mine-tidy') })).toBeDefined()

    // A project skill: one of its two paths is gone, so the fit needs attention, saying which.
    await inv.press({ key: slot('project-siege-art') })
    expect(await shows(inv, /^PROJECT-SPECIFIC$/)).toBe(true)
    expect(await shows(inv, /^NEEDS ATTENTION$/)).toBe(true)
    expect(await inv.find({ type: 'Text', text: /1 of 2 not found here: assets\/old\/tower\.png/ })).toBeDefined()
    await inv.press({ key: 'close-skill' })
    await inv.unmount()
  }
})

test('the Battle log says so before any blow', async ($, on) => {
  engine(on)
  const empty = await $.ui.mount({ ...pane('ts-battle-log'), surface: 'desktop' })
  expect(await shows(empty, /^BATTLE LOG$/)).toBe(true)
  expect(await empty.find({ type: 'Text', text: /^No blows yet/ })).toBeDefined()
  expect(await shows(empty, /^0 PROMPTS$/)).toBe(true)
  await empty.unmount()
})

test('the Battle log lists the last ten blows with their monsters, and WHY? opens what a prompt did', async ($, on) => {
  engine(on)
  const blow = (id: number, real: number) => ({
    id: `b${id}`,
    at: 1_000_000 - id * 60_000,
    text: id === 0 ? 'Refactor the strip so each layer reloads on its own, and check every monster still lands its hit' : `prompt ${id}`,
    real,
    blocked: 61_000,
    // Only the newest has its time: the others are from before it was recorded.
    durationMs: id === 0 ? 134_000 : undefined,
    trail: { mainRequests: 3, agents: 0, agentRequests: 0, tools: { Read: 2 }, skills: id === 0 ? [{ name: 'tidy', tokens: 2000 }] : [] },
  })
  const blows = [118_000, 9_000, 26_000, 47_000, 64_000, 91_000, 236_000, 1_000, 1_000, 1_000, 1_000, 1_000].map((real, i) => blow(i, real))
  const seeded: Record<string, unknown> = {
    blows: { shape: 'blows-2', value: blows },
    totals: { shape: 'totals-1', value: { prompts: 12, real: 596_000, blocked: 732_000 } },
  }
  on('state.get', ((_$: unknown, e: { key: string }, next: (...a: unknown[]) => unknown) =>
    e.key in seeded ? { value: { value: seeded[e.key], version: 1 } } : next(_$, e)) as never)

  for (const surface of ['desktop', 'terminal'] as const) {
    const log = await $.ui.mount({ ...pane('ts-battle-log'), surface })
    expect(await log.find({ type: 'Text', text: /^The last 10 blows on your tower, newest first$/ })).toBeDefined()
    expect(await shows(log, /^12 PROMPTS$/)).toBe(true)
    expect(await shows(log, /^-596k TOKENS$/)).toBe(true)
    // Ten cards, not twelve.
    expect(await log.find({ key: 'why-b9' })).toBeDefined()
    expect(await log.find({ key: 'why-b10' })).toBeUndefined()
    // Each blow's tokens say which monster dealt it.
    for (const name of [/^SKELETON KING$/, /^GOBLIN$/, /^POISON BEE$/, /^SKELETON WARRIOR$/, /^SPIDER$/, /^STONE GOLEM$/, /^ABYSSAL HORROR$/])
      expect(await shows(log, name)).toBe(true)
    expect(await shows(log, /^-118k TOKENS$/)).toBe(true)
    expect(await shows(log, /^61k BLOCKED$/)).toBe(true)
    // The response time, only on the blow that has one; the terminal has no hourglass, so a word says it.
    expect(await shows(log, surface === 'terminal' ? /^TOOK 2 MIN 14 SEC$/ : /^2 MIN 14 SEC$/)).toBe(true)
    const svgs = await log.findAll({ type: 'Svg' })
    if (surface === 'terminal') expect(svgs).toHaveLength(0)
    else {
      expect(svgs.filter(svg => /portrait$/.test(String(svg.props.alt)))).toHaveLength(10)
      expect(svgs.filter(svg => svg.props.alt === 'Response time')).toHaveLength(1)
      expect(svgs.every(svg => String(svg.props.alt ?? '').length > 0)).toBe(true)
      expect((await log.findAll({ type: 'Box' })).some(box => box.props.borderStyle !== undefined)).toBe(false)
    }
    // One monster attacks at a time: the newest first, then the one whose WHY? is pressed. Closing replays nothing.
    const attackers = async () =>
      (await log.findAll({ type: 'Svg' }))
        .filter(svg => /portrait$/.test(String(svg.props.alt)))
        .flatMap((svg, i) => (String(svg.props.source).includes('animation') ? [{ i, source: String(svg.props.source) }] : []))
    const isDrawn = surface === 'desktop'
    const first = await attackers()
    expect(first.map(a => a.i)).toEqual(isDrawn ? [0] : [])
    // Closed, the prompt is cut short; WHY? opens the rest and what it did, one blow at a time.
    expect(await log.find({ type: 'Text', text: /lands its hit/ })).toBeUndefined()
    await log.press({ key: 'why-b0' })
    expect(await log.find({ type: 'Text', text: /lands its hit/ })).toBeDefined()
    expect(await shows(log, /^WHAT IT DID$/)).toBe(true)
    for (const word of isDrawn ? [/^3$/, /^STEPS$/, /^2$/, /^FILE READS$/] : [/^3 STEPS$/, /^2 FILE READS$/]) expect(await shows(log, word)).toBe(true)
    expect(await log.find({ type: 'Text', text: /Uses AI/ })).toBeUndefined()
    expect(await shows(log, /^SKILLS 1$/)).toBe(true)
    expect(await shows(log, /^tidy$/)).toBe(true)
    const again = await attackers()
    expect(again.map(a => a.i)).toEqual(isDrawn ? [0] : [])
    if (isDrawn) expect(again[0]!.source).not.toBe(first[0]!.source)
    await log.press({ key: 'why-b1' })
    const second = await attackers()
    expect(second.map(a => a.i)).toEqual(isDrawn ? [1] : [])
    expect(await log.find({ key: 'close-b0' })).toBeUndefined()
    expect(await log.find({ type: 'Text', text: /^None used$/ })).toBeDefined()
    await log.press({ key: 'close-b1' })
    expect(await log.find({ key: 'close-b1' })).toBeUndefined()
    expect(await attackers()).toEqual(second)
    await log.unmount()
  }
})

/** A log with these blows, an AI that answers what `ai.answer` holds, and what was asked and copied. */
function logWithAi(on: On, blows: readonly unknown[]) {
  engine(on)
  on('state.get', ((_$: unknown, e: { key: string }, next: (...a: unknown[]) => unknown) =>
    e.key === 'blows' ? { value: { value: { shape: 'blows-2', value: blows }, version: 1 } } : next(_$, e)) as never)
  const ai = { answer: undefined as unknown, asked: [] as string[], copied: [] as string[] }
  on('model.complete', ((_$: unknown, e: { prompt: string }) => {
    ai.asked.push(e.prompt)
    return { value: ai.answer }
  }) as never)
  on('ui.copy', ((_$: unknown, e: { text: string }) => {
    ai.copied.push(e.text)
    return { value: { isCopied: true } }
  }) as never)
  on('ui.toast', (() => ({ value: undefined })) as never)
  return ai
}
const AI_USAGE = { input_tokens: 900, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const AI_TRAIL = { mainRequests: 3, agents: 0, agentRequests: 0, tools: { Read: 14, TodoWrite: 2 }, skills: [], contextAtStart: 71_000 }

test('WHY? says its cost, asks the AI at the first press, and keeps the answer', async ($, on) => {
  const ai = logWithAi(on, [{ id: 'b0', at: 1_000_000, text: 'Review the project', real: 118_000, blocked: 61_000, trail: AI_TRAIL }])
  const log = await $.ui.mount({ ...pane('ts-battle-log'), surface: 'desktop' })
  expect(await shows(log, /^Why\? Ask Haiku \(2k tokens\)$/)).toBe(true)
  expect(await shows(log, /costing me/i)).toBe(false)
  expect(ai.asked).toHaveLength(0)
  // No answer is said, and it can be asked again.
  ai.answer = { isAnswered: false, reason: 'timeout' }
  await log.press({ key: 'why-b0' })
  expect(ai.asked).toHaveLength(1)
  expect(await log.find({ type: 'Text', text: /^No answer from the AI \(timeout\)\.$/ })).toBeDefined()
  ai.answer = { isAnswered: true, text: 'Like: re-reading a whole book.\nWhy: it read 14 files.\nTip: name the files.', usage: AI_USAGE }
  await log.press({ key: 'why-ai-again' })
  expect(ai.asked).toHaveLength(2)
  expect(ai.asked[1]).toContain('Review the project')
  expect(await log.find({ type: 'Text', text: /^re-reading a whole book\.$/ })).toBeDefined()
  expect(await log.find({ type: 'Text', text: /^it read 14 files\.$/ })).toBeDefined()
  expect(await log.find({ type: 'Text', text: /^name the files\.$/ })).toBeDefined()
  expect(await log.find({ type: 'Text', text: /^Haiku · 1,000 tokens used$/ })).toBeDefined()
  // The tiles say what it did: no grey lines under them.
  expect(await log.find({ type: 'Text', text: /Chores:|already 71k tokens long/ })).toBeUndefined()
  await log.press({ key: 'why-ai-copy' })
  expect(ai.copied).toEqual(['Like: re-reading a whole book.\nWhy: it read 14 files.\nTip: name the files.'])
  // Closed and opened again, it shows the kept answer, free.
  await log.press({ key: 'close-b0' })
  expect(await shows(log, /^Why\?$/)).toBe(true)
  await log.press({ key: 'why-b0' })
  expect(await log.find({ type: 'Text', text: /^re-reading a whole book\.$/ })).toBeDefined()
  expect(ai.asked).toHaveLength(2)
  await log.unmount()
})

test('"Re-prompt it" asks for a better prompt at the first press, and only where the whole prompt is kept', async ($, on) => {
  const full = `Make it better. ${'x'.repeat(200)}`
  const ai = logWithAi(on, [
    { id: 'b0', at: 1_000_000, text: full.slice(0, 120), full, real: 64_000, blocked: 61_000, trail: AI_TRAIL },
    { id: 'b1', at: 900_000, text: 'approved', real: 1_000, blocked: 61_000, trail: AI_TRAIL },
    { id: 'b2', at: 800_000, text: 'y'.repeat(120), real: 1_000, blocked: 61_000, trail: AI_TRAIL },
  ])
  const log = await $.ui.mount({ ...pane('ts-battle-log'), surface: 'desktop' })
  expect(await shows(log, /^Re-prompt it \(2k tokens\)$/)).toBe(true)
  expect(await log.find({ key: 'reprompt-b2-ask' })).toBeUndefined()
  ai.answer = { isAnswered: true, text: 'I will make it better.', usage: AI_USAGE }
  await log.press({ key: 'reprompt-b0-ask' })
  expect(await log.find({ type: 'Text', text: /could not be read/ })).toBeDefined()
  ai.answer = { isAnswered: true, text: 'PROMPT:\nFix [what?].\nPROMPT:\nAdd a changelog.\nWHY: Two tasks, two prompts.', usage: AI_USAGE }
  await log.press({ key: 'reprompt-b0-again' })
  expect(ai.asked).toHaveLength(2)
  expect(ai.asked[1]).toContain(full)
  expect(await shows(log, /^BETTER: 2 PROMPTS$/)).toBe(true)
  expect(await log.find({ type: 'Text', text: /^Two tasks, two prompts\.$/ })).toBeDefined()
  await log.press({ key: 'reprompt-b0-copy1' })
  expect(ai.copied).toEqual(['Add a changelog.'])
  // Hidden, then shown again without asking.
  await log.press({ key: 'reprompt-b0-hide' })
  expect(await shows(log, /^BETTER: 2 PROMPTS$/)).toBe(false)
  await log.press({ key: 'reprompt-b0-ask' })
  expect(await shows(log, /^BETTER: 2 PROMPTS$/)).toBe(true)
  expect(ai.asked).toHaveLength(2)
  // A short answer is good as it is: said here, with no AI.
  await log.press({ key: 'reprompt-b1-ask' })
  expect(await shows(log, /^ALREADY GOOD$/)).toBe(true)
  expect(ai.asked).toHaveLength(2)
  await log.unmount()
})

test('a rough prompt is asked about before it goes; refusing sends it unchanged and asks no AI', async ($, on) => {
  const ai = logWithAi(on, [])
  const sent: string[] = []
  on('prompt.submit', ((_$: unknown, e: { text: string }) => {
    sent.push(e.text)
    return { text: e.text }
  }) as never)
  const asked: string[] = []
  let pick: (options: string[]) => string = o => o[0]!
  // $.ui.ask is a call of the AskUserQuestion tool.
  on('tool.call', ((_$: unknown, e: { questions: { question: string; options: { label: string }[] }[] }) => {
    const q = e.questions[0]!
    asked.push(q.question)
    return { result: { questions: e.questions, answers: { [q.question]: pick(q.options.map(o => o.label)) } } }
  }) as never)
  const filled: string[] = []
  let isFilled = true
  on('prompt.fill', ((_$: unknown, e: { text: string }) => {
    if (isFilled) filled.push(e.text)
    return { isFilled, text: e.text, cursor: 0 }
  }) as never)
  const send = (text: string, more: object = {}) => $.prompt.submit({ text, wait: true, origin: { kind: 'sdk' }, ...more } as never)
  const rough = 'the spider looks weird, fix it'

  // Clear ones, short answers, and what the person did not just type: no question.
  await send('In README.md, rename the Install heading to Installation')
  await send('approved')
  await send(rough, { origin: { kind: 'scheduled-trigger' } })
  await send(rough, { turnId: 't1' })
  await send(rough, { attachments: [{ type: 'image' }] })
  expect(asked).toHaveLength(0)
  expect(sent).toHaveLength(5)

  // Refused, or dismissed: it goes out as it was, and the AI is never asked.
  await send(rough)
  expect(asked).toEqual(['This prompt is a bit vague. Re-prompt it first?'])
  pick = () => {
    throw new Error('dismissed')
  }
  await send(rough)
  expect(sent.slice(5)).toEqual([rough, rough])
  expect(ai.asked).toHaveLength(0)

  // Accepted, but nothing better came of it: it still goes out.
  pick = o => o[1]!
  ai.answer = { isAnswered: false, reason: 'timeout' }
  await send(rough)
  ai.answer = { isAnswered: true, text: 'GOOD', usage: AI_USAGE }
  await send(rough)
  ai.answer = { isAnswered: true, text: 'PROMPT:\nFix the spider [how?].\nPROMPT:\nAdd a changelog.\nWHY: Says what is wrong.', usage: AI_USAGE }
  isFilled = false
  await send(rough)
  expect(sent.slice(7)).toEqual([rough, rough, rough])
  expect(ai.asked).toHaveLength(3)

  // A better one: yours is held, the first goes to the message box, and the note keeps the rest.
  isFilled = true
  const r = (await send(rough)) as { drop?: string }
  expect(sent).toHaveLength(10)
  expect(filled).toEqual(['Fix the spider [how?].'])
  expect(r.drop).toContain('2. Add a changelog.')
  expect(r.drop).toContain(`Your own words were: ${rough}`)
  // Sent from there, it is not asked about again; the one after it is.
  const questions = asked.length
  await send('Fix the spider, it looks weird.')
  expect(asked).toHaveLength(questions)
  expect(sent).toHaveLength(11)
  pick = o => o[0]!
  await send(rough)
  expect(asked).toHaveLength(questions + 1)
})

test('a rough prompt nobody answers for goes out as it is after two minutes', async ($, on) => {
  const clock = engine(on)
  const sent: string[] = []
  on('prompt.submit', ((_$: unknown, e: { text: string }) => {
    sent.push(e.text)
    return { text: e.text }
  }) as never)
  on('tool.call', (() => new Promise(() => {})) as never)
  const going = $.prompt.submit({ text: 'the spider looks weird, fix it', wait: true, origin: { kind: 'sdk' } } as never)
  await clock.advance(119_000)
  expect(sent).toHaveLength(0)
  await clock.advance(2_000)
  await going
  expect(sent).toHaveLength(1)
})

test('TOWER and ITEMS on the strip each open and close only their own pane', async ($, on) => {
  engine(on)
  const open = new Set<string>()
  on('ui.panes', (() => ({ value: [...open].map(id => ({ id, isShown: true })) })) as never)
  on('ui.open', ((_$: unknown, e: { id: string }) => {
    open.add(e.id)
    return { value: undefined }
  }) as never)
  on('ui.close', ((_$: unknown, e: { id: string }) => {
    open.delete(e.id)
    return { value: undefined }
  }) as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'ts-tower' })
  expect([...open]).toEqual(['ts-tower'])
  await ui.press({ key: 'ts-items' })
  expect([...open]).toEqual(['ts-tower', 'ts-inventory'])
  await ui.press({ key: 'ts-tower' })
  expect([...open]).toEqual(['ts-inventory'])
  await ui.press({ key: 'ts-items' })
  expect([...open]).toEqual([])
  await ui.unmount()
})

test('/tower and /inventory each open only their own pane', async ($, on) => {
  engine(on)
  const opened: string[] = []
  on('ui.open', ((_$: unknown, e: { id: string }) => {
    opened.push(e.id)
    return { value: undefined }
  }) as never)
  await $.command.run({ command: 'tower' })
  expect(opened).toEqual(['ts-tower'])
  await $.command.run({ command: 'inventory' })
  expect(opened).toEqual(['ts-tower', 'ts-inventory'])
})

test('LOG on the strip opens the Battle log, and closes it when it is shown', async ($, on) => {
  engine(on)
  const open = new Set<string>()
  on('ui.panes', (() => ({ value: [...open].map(id => ({ id, isShown: true })) })) as never)
  on('ui.open', ((_$: unknown, e: { id: string }) => {
    open.add(e.id)
    return { value: undefined }
  }) as never)
  on('ui.close', ((_$: unknown, e: { id: string }) => {
    open.delete(e.id)
    return { value: undefined }
  }) as never)
  const trail = { mainRequests: 1, agents: 0, agentRequests: 0, tools: {}, skills: [] }
  const blows = [{ id: 'b0', at: 1_000_000, text: 'hi', real: 1_000, blocked: 0, trail }]
  on('state.get', ((_$: unknown, e: { key: string }, next: (...a: unknown[]) => unknown) =>
    e.key === 'blows' ? { value: { value: { shape: 'blows-2', value: blows }, version: 1 } } : next(_$, e)) as never)
  const picture = async () => {
    const log = await $.ui.mount({ ...pane('ts-battle-log'), surface: 'desktop' })
    const svg = (await log.findAll({ type: 'Svg' })).find(s => /portrait$/.test(String(s.props.alt)))
    await log.unmount()
    return String(svg?.props.source)
  }
  const before = await picture()
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'ts-log' })
  expect([...open]).toEqual(['ts-battle-log'])
  // Opening makes the newest monster attack again; closing doesn't.
  const opened = await picture()
  expect(opened).toContain('animation')
  expect(opened).not.toBe(before)
  await ui.press({ key: 'ts-log' })
  expect([...open]).toEqual([])
  expect(await picture()).toBe(opened)
  await ui.unmount()
})

test('a blow keeps how long the main turn took, not a subagent that ends after it', async ($, on) => {
  engine(on)
  const stored = new Map<string, unknown>()
  on('store.get', ((_$: unknown, e: { key: string }) => ({ value: stored.get(e.key) })) as never)
  on('store.set', ((_$: unknown, e: { key: string; value: unknown }) => {
    stored.set(e.key, e.value)
    return { value: undefined }
  }) as never)
  on('session.usage', (() => ({ value: { startedAt: 0, context: {}, rateLimits: [], cost: {} } })) as never)
  on('ui.toast', (() => ({ value: undefined })) as never)
  on('turn.start', ((_$: unknown, e: { turnId: string }) => ({ turnId: e.turnId })) as never)
  on('turn.complete', ((_$: unknown, e: { answer: string }) => ({ text: e.answer })) as never)
  on('turn.step', async function* (_$: unknown, e: { turnId: string; index: number }) {
    const usage = { input_tokens: 2_000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
    return { turnId: e.turnId, index: e.index, answer: 'done', toolUses: [], usage }
  } as never)
  let kept: { text: string; durationMs?: number }[] = []
  on('state.set', ((_$: unknown, e: { key: string; value: unknown }, next: (e: unknown) => unknown) => {
    if (e.key === 'blows') kept = (e.value as { value: typeof kept }).value
    return next(e)
  }) as never)

  const end = { answer: 'done', isAborted: false, reason: 'answer' }
  await $.turn.start({ text: 'fix the bug', turnId: 't1' })
  await $.turn.start({ text: 'look around', turnId: 't2', agentId: 'a1' })
  // A step is a stream: it runs only as it is read.
  for await (const _ of $.turn.step({ turnId: 't1', index: 0, model: 'm', messageCount: 1 } as never)) void _
  await $.turn.complete({ ...end, turnId: 't1', durationMs: 134_000 } as never)
  // The agent is still at work: the blow waits for it.
  expect(kept).toHaveLength(0)
  await $.turn.complete({ ...end, turnId: 't2', agentId: 'a1', durationMs: 300_000 } as never)
  expect(kept).toHaveLength(1)
  expect(kept[0]!.text).toBe('fix the bug')
  expect(kept[0]!.durationMs).toBe(134_000)
})

test('background tasks are kept while they run: from their call, until their notice, and checked at each turn end', async ($, on) => {
  engine(on)
  let kept: { id: string; what: string }[] = []
  on('state.set', ((_$: unknown, e: { key: string; value: unknown }, next: (e: unknown) => unknown) => {
    if (e.key === 'background') kept = (e.value as { value: typeof kept }).value
    return next(e)
  }) as never)
  let id = 0
  on('tool.call', (() => ({ result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: `b${++id}` } })) as never)
  on('prompt.submit', ((_$: unknown, e: { text: string }) => ({ text: e.text })) as never)
  on('classic.Stop', (() => ({})) as never)
  const run = (description: string) => $.tool.call({ tool: 'Bash', command: 'npm test', description, run_in_background: true } as never)

  await run('Run the tests')
  await run('Build the art')
  await run('Serve the page')
  expect(kept.map(t => t.what)).toEqual(['Run the tests', 'Build the art', 'Serve the page'])

  const text = '<task-notification>\n<task-id>b1</task-id>\n<status>completed</status>\n<summary>done</summary>\n</task-notification>'
  // The same words typed by the person end nothing.
  await $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } } as never)
  expect(kept).toHaveLength(3)
  await $.prompt.submit({ text, wait: false, origin: { kind: 'task-notification' } } as never)
  expect(kept.map(t => t.id)).toEqual(['b2', 'b3'])

  // One was stopped by hand, with no notice: the turn's end finds it gone.
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [{ id: 'b3', type: 'shell', status: 'running', description: 'Serve the page' }] } as never)
  expect(kept.map(t => t.id)).toEqual(['b3'])
})

test('the ghost haunts the Battle log only while a background task runs, and names each one', async ($, on) => {
  engine(on)
  on('tool.call', ((_$: unknown, e: { description: string }) => ({ result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: e.description } })) as never)
  on('classic.Stop', (() => ({})) as never)
  const run = (description: string) => $.tool.call({ tool: 'Bash', command: 'x', description, run_in_background: true } as never)
  for (const surface of ['desktop', 'terminal'] as const) {
    const log = await $.ui.mount({ ...pane('ts-battle-log'), surface })
    expect(await shows(log, /^GHOST$/)).toBe(false)
    await run('Run the tests')
    expect(await shows(log, /^GHOST$/)).toBe(true)
    expect(await shows(log, /^1 TASK RUNNING$/)).toBe(true)
    expect(await shows(log, /^Run the tests$/)).toBe(true)
    expect(await shows(log, /^COMMAND$/)).toBe(true)
    expect(await shows(log, /^SINCE [0-9][0-9]:[0-9][0-9]$/)).toBe(true)
    // The terminal draws no picture.
    expect(await shows(log, /^Ghost: background tasks are running$/)).toBe(surface === 'desktop')
    for (const i of [2, 3, 4, 5, 6]) await run(`task ${i}`)
    expect(await shows(log, /^6 TASKS RUNNING$/)).toBe(true)
    expect(await shows(log, /^task 4$/)).toBe(true)
    expect(await shows(log, /^task 5$/)).toBe(false)
    expect(await shows(log, /^and 2 more$/)).toBe(true)
    await $.classic.Stop({ stop_hook_active: false, background_tasks: [] } as never)
    expect(await shows(log, /^GHOST$/)).toBe(false)
    await log.unmount()
  }
})

test('a blow shows the skills it used as Inventory cards, and INSPECT opens one in the Inventory', async ($, on) => {
  engine(on)
  const blow = (id: string, skills: string[]) => ({
    id,
    at: 1_000_000,
    text: id,
    real: 9_000,
    blocked: 1_000,
    trail: { mainRequests: 1, agents: 0, agentRequests: 0, tools: {}, skills: skills.map(name => ({ name, tokens: 500 })) },
  })
  const blows = [blow('b0', ['tidy', 'dataviz', 'tidy']), blow('b1', [])]
  on('state.get', ((_$: unknown, e: { key: string }, next: (...a: unknown[]) => unknown) =>
    e.key === 'blows' ? { value: { value: { shape: 'blows-2', value: blows }, version: 1 } } : next(_$, e)) as never)
  on('session.root', () => ({ value: 'C:/repo' }))
  on('session.usage', (() => ({
    value: { context: { breakdown: { skills: { skillFrontmatter: [{ name: 'tidy', source: 'userSettings', tokens: 120 }, { name: 'dataviz', source: 'built-in', tokens: 90 }] } } } },
  })) as never)
  let opened: string[] = []
  on('ui.open', ((_$: unknown, e: { id: string }) => {
    opened.push(e.id)
    return { value: undefined }
  }) as never)
  let skill: unknown = null
  on('state.set', ((_$: unknown, e: { key: string; value: unknown }, next: (e: unknown) => unknown) => {
    if (e.key === 'openSkill') skill = e.value
    return next(e)
  }) as never)

  for (const surface of ['desktop', 'terminal'] as const) {
    opened = []
    skill = null
    const log = await $.ui.mount({ ...pane('ts-battle-log'), surface })
    await log.press({ key: 'why-b0' })
    // Used twice, shown once.
    expect(await shows(log, /^SKILLS 2$/)).toBe(true)
    expect(await shows(log, /^dataviz$/)).toBe(true)
    const tidy = surface === 'desktop' ? 'open-mine-tidy' : 'mine-tidy'
    expect(await log.find({ key: surface === 'desktop' ? 'open-other-dataviz' : 'other-dataviz', type: 'Button' })).toBeUndefined()
    expect(await log.find({ type: 'Text', text: /^Grey: built in/ })).toBeDefined()
    await log.press({ key: tidy })
    expect(skill).toBe('mine/tidy')
    expect(opened).toEqual(['ts-inventory'])
    await log.press({ key: 'why-b1' })
    expect(await shows(log, /^SKILLS$/)).toBe(true)
    expect(await log.find({ type: 'Text', text: /^None used$/ })).toBeDefined()
    await log.press({ key: 'close-b1' })
    await log.unmount()
  }
})
