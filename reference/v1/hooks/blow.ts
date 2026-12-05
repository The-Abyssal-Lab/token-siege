// One blow's timing: 1.8 s from spawn to fade, in six phases.

export type Phase = 'spawn' | 'approach' | 'windup' | 'attack' | 'impact' | 'retreat'

export const PHASES: readonly (readonly [Phase, number])[] = [
  ['spawn', 200],
  ['approach', 500],
  ['windup', 200],
  ['attack', 300],
  ['impact', 200],
  ['retreat', 400],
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
