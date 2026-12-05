// The bestiary's table: which monster a prompt's real tokens summon.

import type { MonsterId } from '../types'

import { fmtTok } from './format'

export type Attack =
  | 'club'
  | 'darts'
  | 'slash'
  | 'bite'
  | 'fire'
  | 'smash'
  | 'shards'
  | 'fang'
  | 'bites3'
  | 'bolt'
  | 'pillar'

export type Monster = {
  id: MonsterId
  name: string
  emoji: string
  /** Real tokens from which this monster comes (inclusive). */
  min: number
  attack: Attack
  attackName: string
  isRanged: boolean
  /** The kind of prompt that usually costs this much. */
  typical: string
}

export const MONSTERS: readonly Monster[] = [
  {
    id: 'goblin',
    name: 'Goblin',
    emoji: '👺',
    min: 0,
    attack: 'club',
    attackName: 'club swing',
    isRanged: false,
    typical: 'A quick question or a one-line answer, with little or no tool use.',
  },
  {
    id: 'bees',
    name: 'Poison bees',
    emoji: '🐝',
    min: 10_000,
    attack: 'darts',
    attackName: 'stinger darts',
    isRanged: true,
    typical: 'A small edit, or reading a file or two before answering.',
  },
  {
    id: 'skeleton',
    name: 'Skeleton',
    emoji: '💀',
    min: 20_000,
    attack: 'slash',
    attackName: 'sword slash',
    isRanged: false,
    typical: 'A focused fix across a few files, with a test run.',
  },
  {
    id: 'centipede',
    name: 'Centipede',
    emoji: '🐛',
    min: 30_000,
    attack: 'bite',
    attackName: 'bite',
    isRanged: false,
    typical: 'Many small tool calls in a row: searching, grepping, reading.',
  },
  {
    id: 'dragon',
    name: 'Dragon',
    emoji: '🐉',
    min: 40_000,
    attack: 'fire',
    attackName: 'fire breath',
    isRanged: true,
    typical: 'A feature of a few files, or a long answer written out in full.',
  },
  {
    id: 'troll',
    name: 'Troll',
    emoji: '👹',
    min: 50_000,
    attack: 'smash',
    attackName: 'ground smash',
    isRanged: false,
    typical: 'Big files read whole, or a long build or test log pulled in.',
  },
  {
    id: 'ice',
    name: 'Ice elemental',
    emoji: '🧊',
    min: 60_000,
    attack: 'shards',
    attackName: 'ice shards',
    isRanged: true,
    typical: 'A cold cache: the conversation written to the cache again.',
  },
  {
    id: 'spider',
    name: 'Giant spider',
    emoji: '🕷️',
    min: 70_000,
    attack: 'fang',
    attackName: 'fang strike',
    isRanged: false,
    typical: 'A web of subagents, each reading the code on its own.',
  },
  {
    id: 'hydra',
    name: 'Hydra',
    emoji: '🐲',
    min: 90_000,
    attack: 'bites3',
    attackName: 'three bites',
    isRanged: false,
    typical: 'Several parallel agents, or a task retried a few times.',
  },
  {
    id: 'lich',
    name: 'Lich king',
    emoji: '🧙',
    min: 100_000,
    attack: 'bolt',
    attackName: 'dark bolt',
    isRanged: true,
    typical: 'A large refactor or a multi-step plan carried out in one go.',
  },
  {
    id: 'demon',
    name: 'Demon lord',
    emoji: '😈',
    min: 200_000,
    attack: 'pillar',
    attackName: 'pillar of fire',
    isRanged: true,
    typical: 'A long autonomous run: many agents, big reads, a rewritten cache.',
  },
]

/** The monster a prompt of `real` tokens summons: the strongest it reaches. */
export function pickMonster(real: number): Monster {
  let found = MONSTERS[0]!
  for (const m of MONSTERS) {
    if (real >= m.min) found = m
  }
  return found
}

export function monsterById(id: MonsterId): Monster {
  return MONSTERS.find(m => m.id === id) ?? MONSTERS[0]!
}

/** "<10k", "10k–20k", "200k+". */
export function tokenRange(m: Monster): string {
  const i = MONSTERS.indexOf(m)
  const next = MONSTERS[i + 1]
  if (i === 0) return `<${fmtTok(next!.min)}`
  if (!next) return `${fmtTok(m.min)}+`
  return `${fmtTok(m.min)}–${fmtTok(next.min)}`
}
