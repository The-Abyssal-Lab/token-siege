// One blow's timing: 5 s from spawn to fade, in six phases, set by the goblin's
// sheets at 10 FPS (hooks/goblin.ts): it fades in, walks three strides (the
// walk sheet, 0.8 s a stride), plays its whole attack sheet from the wind-up
// on, and runs two retreat strides while fading. The hit lands at the end of
// the attack phase, 350 ms into the attack sheet: on frame 4, its swoosh.

export type Phase = 'spawn' | 'approach' | 'windup' | 'attack' | 'impact' | 'retreat'

export const PHASES: readonly (readonly [Phase, number])[] = [
  ['spawn', 200],
  ['approach', 2400],
  ['windup', 200],
  ['attack', 150],
  ['impact', 450],
  ['retreat', 1600],
]

export const BLOW_MS = PHASES.reduce((sum, [, ms]) => sum + ms, 0)

/** When each phase starts, in ms from the spawn. */
export function phaseStart(phase: Phase): number {
  let at = 0
  for (const [name, ms] of PHASES) {
    if (name === phase) return at
    at += ms
  }
  return at
}

/** The phase at `elapsed` ms, and how far into it (0 to 1); `done` past the end. */
export function phaseAt(elapsed: number): { phase: Phase | 'done'; t: number } {
  if (elapsed < 0) return { phase: 'spawn', t: 0 }
  let at = 0
  for (const [name, ms] of PHASES) {
    if (elapsed < at + ms) return { phase: name, t: (elapsed - at) / ms }
    at += ms
  }
  return { phase: 'done', t: 1 }
}

/** A phase boundary as a percentage of the blow, for CSS keyframes. */
export function pct(phase: Phase, end = false): number {
  const start = phaseStart(phase)
  const ms = PHASES.find(([n]) => n === phase)![1]
  return Math.round(((end ? start + ms : start) / BLOW_MS) * 1000) / 10
}

export function isBlowRunning(at: number, now: number): boolean {
  return now - at < BLOW_MS
}

/**
 * How long the blow's layers stay on after its 5 s. The pictures' own clocks
 * start when the app has loaded them, which can lag the blow's start by a
 * second or more while Claude is busy: taken off right at the end, the goblin
 * would vanish mid-retreat. Past its end everything has faded, so the extra
 * time shows nothing.
 */
export const BLOW_GRACE_MS = 1500

/** Whether the blow's layers are still on (its 5 s and the grace after). */
export function isBlowShown(at: number, now: number): boolean {
  return now - at < BLOW_MS + BLOW_GRACE_MS
}
