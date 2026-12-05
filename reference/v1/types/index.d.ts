// token-siege: the values the mod keeps in $.state, and the shapes they hold.

export type MonsterId =
  | 'goblin'
  | 'bees'
  | 'skeleton'
  | 'centipede'
  | 'dragon'
  | 'troll'
  | 'ice'
  | 'spider'
  | 'hydra'
  | 'lich'
  | 'demon'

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

/** One monster hitting the tower: one prompt's whole cost. */
export type Blow = {
  id: string
  monster: MonsterId
  /** $.clock.now() milliseconds when the blow landed. */
  at: number
  /** The start of the prompt, up to 120 characters. */
  text: string
  /** Uncached input + output + cache writes. */
  real: number
  /** Cache reads: what the shield blocked. */
  blocked: number
  isArmored: boolean
  trail: Trail
  /** HP before and after, when the window had readings. */
  hpBefore?: number
  hpAfter?: number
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
  mode: 'alive' | 'ko' | 'potion' | 'resting'
}

/** A Haiku answer for one blow. */
export type Explain = {
  isPending: boolean
  why?: string
  tip?: string
  error?: string
}

export type Finding = { problem: string; fix: string }

/** "Find what's costing me": Haiku's findings, kept until checked again. */
export type Diagnosis = {
  isPending: boolean
  findings: Finding[]
  at?: number
  error?: string
}

/** Buttons that need a second press, or a choice, and until when. */
export type Armed = {
  clearUntil: number
  warmConfirm: boolean
  rotChoice: boolean
}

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
      explain: Shaped<Record<string, Explain>>
      diagnosis: Shaped<Diagnosis | null>
      isArmoredView: boolean
      armed: Shaped<Armed>
    }
  }
}
