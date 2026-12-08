// The Inventory pane's list: the skills this project can load, read from the
// context breakdown (`summary`: estimated locally, no tokens sent), plus the
// skills found on disk that the breakdown leaves out (those only typed by hand).
//
// Three kinds show: the user's own (~/.claude/skills, source `userSettings`),
// this project's (its .claude/skills, `projectSettings`) and Token Siege's own
// (its skills/ folder, wherever the session is: the PLUGIN section, variant C,
// 2026-12-08). Built-in, MCP and other plugins' skills are left out.

import type { EngineInterface } from 'claude-code'

import { type Exists, type SkillCheck, skillCheck, skillRefs } from './skill-check'

type $ = EngineInterface

export type InventorySource = 'mine' | 'project' | 'plugin'

export type InventoryItem = {
  /** The skill's name without a plugin prefix: "token-siege-visual-design". */
  name: string
  source: InventorySource
  /** Where its file lives: the user's skills, the project's, or Token Siege's own folder. */
  origin: 'user' | 'project' | 'plugin'
  /** The tokens its listing costs every session, from the breakdown. */
  tokens?: number
}

/** An item's key in the open-skill state: "mine/tidy". */
export const itemKey = (item: InventoryItem) => `${item.source}/${item.name}`

export type Inventory = { mine: InventoryItem[]; project: InventoryItem[]; plugin: InventoryItem[] }

/** One skill as the breakdown lists it: the fields the inventory needs. */
export type ListedSkill = { name: string; source: string; pluginName?: string; tokens?: number }

/** A path compared without case or slash style: Windows paths vary in both. */
const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()

/** Whether `path` is `root` or inside it. */
export function isInside(path: string, root: string): boolean {
  const p = norm(path)
  const r = norm(root)
  return p === r || p.startsWith(`${r}/`)
}

/**
 * Token Siege's skills for working on Token Siege itself: shown only in its
 * own folder (or a checkout of it), never in another project.
 */
export const DEV_SKILLS: readonly string[] = ['token-siege-visual-design']

/**
 * Sorts the listed skills into mine, project and plugin, by name, each once.
 * `ownPlugin` is Token Siege's name: its skills are the plugin section's;
 * other plugins' are left out. `isOwnProject`: the session works on Token
 * Siege itself, so its DEV_SKILLS show too.
 */
export function inventoryOf(skills: readonly ListedSkill[], ownPlugin?: string, isOwnProject = false): Inventory {
  const seen = new Set<string>()
  const out: Inventory = { mine: [], project: [], plugin: [] }
  for (const s of skills) {
    const source: InventorySource | null =
      s.source === 'userSettings'
        ? 'mine'
        : s.source === 'projectSettings'
          ? 'project'
          : s.source === 'plugin' && ownPlugin !== undefined && s.pluginName === ownPlugin
            ? 'plugin'
            : null
    if (source === null) continue
    const name = s.name.replace(/^[^:]+:/, '')
    if (source === 'plugin' && !isOwnProject && DEV_SKILLS.includes(name)) continue
    if (seen.has(`${source}/${name}`)) continue
    seen.add(`${source}/${name}`)
    const origin = s.source === 'userSettings' ? 'user' : s.source === 'projectSettings' ? 'project' : 'plugin'
    out[source].push({ name, source, origin, ...(s.tokens === undefined ? {} : { tokens: s.tokens }) })
  }
  out.mine.sort((a, b) => a.name.localeCompare(b.name))
  out.project.sort((a, b) => a.name.localeCompare(b.name))
  out.plugin.sort((a, b) => a.name.localeCompare(b.name))
  return out
}

/** The folders a skill's file may be in, read from the session (all absolute). */
export type SkillPlaces = {
  /** The user's Claude folder: CLAUDE_CONFIG_DIR, else ~/.claude. Null when no home is set. */
  configDir: string | null
  /** The session's project root. Null when it can't be had. */
  root: string | null
  /** This plugin's folder. */
  pluginRoot: string
}

/** Where a skill's SKILL.md can be, most likely first. Pure. */
export function skillFileCandidates(item: InventoryItem, places: SkillPlaces): string[] {
  const at = (dir: string | null) => (dir === null ? [] : [`${dir.replace(/[\\/]+$/, '')}/skills/${item.name}/SKILL.md`])
  if (item.origin === 'user') return at(places.configDir)
  if (item.origin === 'project') return at(places.root === null ? null : `${places.root.replace(/[\\/]+$/, '')}/.claude`)
  return at(places.pluginRoot)
}

/** A skill's file as read: its path and text, or every place looked in. */
export type SkillFile = { path: string; text: string } | { path: null; tried: string[] }

/** The folders to look in, from the session and its environment. */
export async function skillPlaces($: $): Promise<SkillPlaces> {
  const config = await $.env.get('CLAUDE_CONFIG_DIR').catch(() => undefined)
  const home = (await $.env.get('HOME').catch(() => undefined)) ?? (await $.env.get('USERPROFILE').catch(() => undefined))
  const root = await $.session.root().catch(() => null)
  return {
    configDir: config ?? (home === undefined ? null : `${home.replace(/[\\/]+$/, '')}/.claude`),
    root,
    pluginRoot: $.plugin.root,
  }
}

/** A path made short to show: inside the project as ./…, in the user's folder as ~/.claude/…. */
export function shownPath(path: string, places: SkillPlaces): string {
  const p = path.replace(/\\/g, '/')
  for (const [dir, as] of [
    [places.root, '.'],
    [places.configDir, '~/.claude'],
  ] as const) {
    if (dir !== null && isInside(p, dir)) return `${as}${p.slice(dir.replace(/\\/g, '/').replace(/\/+$/, '').length)}`
  }
  return p
}

/** Finds and reads a skill's SKILL.md. Read-only: nothing is ever written. */
export async function readSkillFile($: $, item: InventoryItem, places?: SkillPlaces): Promise<SkillFile> {
  const tried = skillFileCandidates(item, places ?? (await skillPlaces($)))
  for (const path of tried) {
    const text = await $.fs.read(path).then(
      t => (typeof t === 'string' ? t : null),
      () => null,
    )
    if (text !== null) return { path, text }
  }
  return { path: null, tried }
}

/**
 * Reads a skill and runs the check on it: every path it names is looked up
 * next to the skill and in the project. Read-only; no AI, no tokens.
 */
export async function checkSkill($: $, item: InventoryItem): Promise<SkillCheck> {
  const places = await skillPlaces($)
  const read = await readSkillFile($, item, places)
  const root = places.root
  const projectName = root === null ? null : (root.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? null)
  const listingTokens = item.tokens
  if (read.path === null) return skillCheck({ name: item.name, origin: item.origin, file: null, tried: read.tried, listingTokens, projectName, exists: {} })
  const dir = read.path.replace(/[\\/][^\\/]*$/, '')
  const refs = skillRefs(read.text)
  const isThere = (p: string) => $.fs.stat(p).then(() => true, () => false)
  const exists: Exists = {}
  for (const r of refs.bundled) {
    const rel = r.path.replace(/^\.\//, '').replace(/\/$/, '')
    exists[r.path] = { skill: await isThere(`${dir}/${rel}`), project: root === null ? false : await isThere(`${root}/${rel}`) }
  }
  return skillCheck({ name: item.name, origin: item.origin, file: read, shownPath: shownPath(read.path, places), listingTokens, projectName, exists })
}

/**
 * The skills found on disk, as the breakdown would list them: every folder of
 * a skills/ folder that holds a SKILL.md. The breakdown leaves out skills only
 * the user can run (`disable-model-invocation: true`, as token-siege-reprompt),
 * since Claude never loads them; the Inventory shows them all the same.
 * Token Siege's own folder is always looked in, wherever the session is.
 */
export async function diskSkills($: $, places: SkillPlaces, ownPlugin?: string): Promise<ListedSkill[]> {
  const dirs: [string | null, Omit<ListedSkill, 'name'>][] = [
    [places.configDir, { source: 'userSettings' }],
    [places.root === null ? null : `${places.root.replace(/[\\/]+$/, '')}/.claude`, { source: 'projectSettings' }],
    [ownPlugin === undefined ? null : places.pluginRoot, { source: 'plugin', pluginName: ownPlugin }],
  ]
  const out: ListedSkill[] = []
  for (const [dir, as] of dirs) {
    if (dir === null) continue
    const skills = `${dir.replace(/[\\/]+$/, '')}/skills`
    const entries = await $.fs.list(skills).catch(() => [])
    for (const e of entries) {
      if (e.kind !== 'dir') continue
      const has = await $.fs.stat(`${skills}/${e.name}/SKILL.md`).then(() => true, () => false)
      if (has) out.push({ name: e.name, ...as })
    }
  }
  return out
}

/** The session's inventory; null when the breakdown can't be had. */
export async function readInventory($: $): Promise<Inventory | null> {
  const usage = await $.session.usage({ breakdown: 'summary' }).catch(() => null)
  const skills = usage?.context.breakdown?.skills?.skillFrontmatter
  if (!usage?.context.breakdown) return null
  const places = await skillPlaces($)
  // Token Siege's own skills show wherever the session is, not only in its own folder.
  const ownPlugin = $.plugin.name
  // Listed skills first, so a skill in both keeps its listing tokens.
  return inventoryOf([...(skills ?? []), ...(await diskSkills($, places, ownPlugin))], ownPlugin, await isOwnProject($, places))
}

/**
 * Whether the session works on Token Siege itself: the plugin's folder is in
 * the project, or the project is a checkout of it (a worktree: it holds the
 * dev skills' own files).
 */
async function isOwnProject($: $, places: SkillPlaces): Promise<boolean> {
  if (places.root === null) return false
  if (isInside(places.pluginRoot, places.root)) return true
  const root = places.root.replace(/[\\/]+$/, '')
  for (const name of DEV_SKILLS) if (await $.fs.stat(`${root}/skills/${name}/SKILL.md`).then(() => true, () => false)) return true
  return false
}

/** A skill a prompt used, with its Inventory item, or null when the Inventory doesn't list it (built-in, another plugin's). */
export type UsedSkill = { name: string; item: InventoryItem | null }

/** The skills used, each once, in the order they were loaded. A name with a plugin's prefix is a plugin's skill, never your own of the same name. */
export function usedSkills(names: readonly string[], inv: Inventory | null): UsedSkill[] {
  const items = inv === null ? [] : [...inv.mine, ...inv.project, ...inv.plugin]
  return [...new Set(names)].map(full => {
    const name = full.replace(/^[^:]+:/, '')
    const same = items.filter(i => i.name === name)
    const item = name === full ? same[0] : same.find(i => i.origin === 'plugin')
    return { name, item: item ?? null }
  })
}
