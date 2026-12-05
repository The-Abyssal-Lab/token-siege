// The strip, the panes and the hold on prompts, through the engine's test kit.

import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

/** What the engine answers beneath the mod in these tests. */
function engine(on: On) {
  const clock = mock.clock(on, { now: 1_000_000 })
  on('session.id', () => ({ value: 'abcdef1234567890' }))
  return clock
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

test('the strip draws on graphical surfaces with its four buttons', async ($, on) => {
  engine(on)
  for (const surface of ['desktop', 'mobile', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ key: 'ts-tower' })).toBeDefined()
    expect(await ui.find({ key: 'ts-log' })).toBeDefined()
    expect(await ui.find({ key: 'ts-bestiary' })).toBeDefined()
    await ui.press({ key: 'ts-close' })
    expect(await ui.find({ key: 'ts-open' })).toBeDefined()
    await ui.press({ key: 'ts-open' })
    expect(await ui.find({ key: 'ts-tower' })).toBeDefined()
    await ui.unmount()
  }
})

test('the panes draw on every surface', async ($, on) => {
  engine(on)
  for (const surface of ['terminal', 'desktop'] as const) {
    const tower = await $.ui.mount({ ...pane('ts-tower'), surface })
    expect((await tower.find({ type: 'Text', text: /TOWER/ }))?.text).toMatch(/TOWER/)
    expect(await tower.find({ key: 'clear' })).toBeDefined()
    await tower.unmount()

    const log = await $.ui.mount({ ...pane('ts-battle-log'), surface })
    expect((await log.find({ type: 'Text', text: /No blows yet/ }))?.text).toMatch(/No blows yet/)
    await log.unmount()

    const book = await $.ui.mount({ ...pane('ts-bestiary'), surface })
    expect((await book.find({ type: 'Text', text: /Demon lord/ }))?.text).toMatch(/Demon lord/)
    await book.press({ key: 'armored' })
    expect((await book.find({ type: 'Text', text: /steel helmet/ }))?.text).toMatch(/steel helmet/)
    await book.unmount()
  }
})

test('Clear needs a second press', async ($, on) => {
  engine(on)
  let cleared = 0
  on('command.run', { command: 'clear' }, () => {
    cleared += 1
    return { text: '' }
  })
  const ui = await $.ui.mount({ ...pane('ts-tower'), surface: 'desktop' })
  await ui.press({ key: 'clear' })
  expect(cleared).toBe(0)
  expect((await ui.find({ key: 'clear' }))?.text).toMatch(/Sure\? Press again/)
  await ui.press({ key: 'clear' })
  expect(cleared).toBe(1)
  await ui.unmount()
})
