// token-siege: the values the mod keeps in $.state, and the shapes they hold.
// Self-contained: the engine refuses a contract that imports anything.

/** The 5-hour window as the last API response reported it. */
export type Rate = {
  /** 0 to 100, one decimal. */
  percent: number
  /** ISO 8601 instant the window resets. */
  resetsAt?: string
}

/** The live context window and how often this session compacted. */
export type Ctx = {
  /** 0 to 100, absent before the first response of the live window. */
  percent?: number
  /** Input tokens the last response was answered over. */
  tokens?: number
  compactions: number
}

/** The prompt cache: when a main-loop request last touched it, and for how long. */
export type Shield = {
  /** $.clock.now() milliseconds when that request was sent. */
  at: number
  ttl: '5m' | '1h'
}

/** One skill a prompt loaded, with its rough size. */
export type SkillUse = { name: string; tokens: number }

/** Everything one prompt did, subagents included. */
export type Trail = {
  mainRequests: number
  agents: number
  agentRequests: number
  /** Tool name to call count. */
  tools: Record<string, number>
  /** Context tokens when the prompt started. */
  contextAtStart?: number
  skills: SkillUse[]
}

/** One hit on the tower: one prompt's whole cost. */
/**
 * The Battle log's one attacking monster: a blow's, or the newest's when `id` is
 * null. `play` goes up with each attack, so the same monster can attack again.
 */
export type LogAttack = { id: string | null; play: number }

export type Blow = {
  id: string
  /** $.clock.now() milliseconds when the blow landed. */
  at: number
  /** The start of the prompt, up to 120 characters. */
  text: string
  /** The whole prompt when it is longer than `text`, for Re-prompt: up to 2,000 characters, this session only. Absent on a longer one. */
  full?: string
  /** Uncached input + output + cache writes. */
  real: number
  /** Cache reads: what the shield blocked. */
  blocked: number
  trail: Trail
  /** How long the main turn took to answer, in milliseconds; absent on blows from before it was recorded. */
  durationMs?: number
  /** HP before and after, when the window had readings. */
  hpBefore?: number
  hpAfter?: number
}

/** Something Claude started and did not wait for, still running. */
export type BackgroundTask = {
  /** The engine's id for it: its end is told by this. */
  id: string
  /** `task` is any other kind the engine names. */
  kind: 'command' | 'subagent' | 'monitor' | 'workflow' | 'task'
  /** What it does, in the words of the call that started it. */
  what: string
  /** $.clock.now() milliseconds when it started (or was first seen). */
  at: number
}

/** Running totals of this session. */
export type Totals = {
  prompts: number
  real: number
  blocked: number
  /** The window's percent at the session's first reading. */
  percentAtStart?: number
}

/** What the mod has learned about tokens per 1% of the window. */
export type Learn = {
  tokens: number
  percent: number
}

/** The tower's state of life. */
export type Life = {
  mode: 'alive' | 'ko' | 'resting'
}

/** One tile of the Battle plan. */
export type AdviceLine = {
  label: 'Context' | 'Cache' | 'Pattern' | 'Reserve' | 'Rules'
  /** Is anything wrong: fine, worth watching, or a problem to act on. */
  state: 'ok' | 'watch' | 'problem'
  /** The verdict in a word or two: "High", "Warm", "6 of 24", "18% left". */
  word: string
  /** The reading in one short line: "72% used.", "Refills at 05:30.". */
  fact: string
  /** What to do: 1 to 3 short lines, the most useful first. */
  todo: string[]
}

/** The Battle plan "Prepare for attack" makes, locally. */
export type Plan = {
  lines: AdviceLine[]
  /** How many past prompts the pattern read. */
  sample: number
  /** Always local: the check uses no AI and spends no tokens. */
  source: 'local'
  at: number
}

/** The AI read the sheet shows: asked for, running, answered (with what it really used) or failed. */
export type AiRead =
  | { state: 'asked'; estimate: number; sample: number }
  | { state: 'running' }
  | { state: 'answered'; text: string; used: number; at: number }
  | { state: 'failed'; why: string }

/** "More tips with Haiku" in the skill drawer, for the skill `key` ("source/name"): running, answered or failed. */
export type SkillAi = { key: string } & (
  | { state: 'running' }
  | { state: 'answered'; tips: string[]; used: number; at: number }
  | { state: 'failed'; why: string }
)

/** The Battle log's WHY? for one blow: the AI's analogy, why and tip. Pressing WHY? asks for it. */
export type WhyAi =
  | { state: 'running' }
  | { state: 'answered'; like?: string; why?: string; tip?: string; used: number }
  | { state: 'failed'; why: string }

/** The Battle log's "Re-prompt it" for one blow. No prompts: the prompt was already good. `used` is 0 when no AI was needed to say so. */
export type RepromptAi =
  | { state: 'running' }
  | { state: 'answered'; prompts: string[]; why?: string; used: number; isHidden: boolean }
  | { state: 'failed'; why: string }

/** One habit the Battle log's "Find my patterns" found: `share` is its prompts' part of the listed blows' real tokens, in %. */
export type LogPattern = { name: string; count: number; share: number; did: string; example: string; instead: string }

/** "Find my patterns" in the Battle log. `count` and `newestId` say which blows it looked at, so a newer blow offers to check again. */
export type PatternsAi =
  | { state: 'running' }
  | { state: 'answered'; patterns: LogPattern[]; start?: string; none?: string; used: number; count: number; newestId: string }
  | { state: 'failed'; why: string }

declare module 'claude-code' {
  interface PluginState {
    'token-siege': {
      rate: Shaped<Rate | null>
      context: Shaped<Ctx>
      shield: Shaped<Shield | null>
      shieldStep: number
      blow: Shaped<Blow | null>
      blows: Shaped<Blow[]>
      totals: Shaped<Totals>
      learn: Shaped<Learn>
      life: Shaped<Life>
      isBusy: boolean
      isStripClosed: boolean
      /** True while the Tower sheet asks "Clear wipes this conversation…?". */
      isClearAsked: boolean
      /** The last Battle plan "Prepare for attack" made. */
      plan: Shaped<Plan | null>
      /** The optional AI deeper read under the plan. */
      aiRead: Shaped<AiRead | null>
      /** The skill whose drawer the Inventory shows, as "source/name" (mine/tidy); null when closed. */
      openSkill: string | null
      /** The Battle log's blow whose details are open, by its id; null when none is. */
      openBlow: string | null
      /** Whose monster attacks in the Battle log, once. */
      logAttack: Shaped<LogAttack>
      /** The background tasks running now, oldest first. */
      background: Shaped<BackgroundTask[]>
      /** The Battle log's WHY? answers, by blow id. */
      whyAi: Shaped<Record<string, WhyAi>>
      /** The Battle log's "Re-prompt it" answers, by blow id. */
      repromptAi: Shaped<Record<string, RepromptAi>>
      /** The Battle log's "Find my patterns" answer, for the blows it lists. */
      patternsAi: Shaped<PatternsAi | null>
      /** The skill drawer's AI tips, for the skill it names; cleared when the drawer closes. */
      skillAi: Shaped<SkillAi | null>
    }
  }
}
