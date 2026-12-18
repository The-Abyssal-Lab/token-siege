// The Inventory pane's list: the skills this project can load, read from the
// context breakdown (`summary`: estimated locally, no tokens sent), plus the
// skills found on disk that the breakdown leaves out (those only typed by hand).
//
// Three kinds show: the user's own (~/.claude/skills, source `userSettings`),
// this project's (its .claude/skills, `projectSettings`) and Token Siege's own
// (its skills/ folder, wherever the session is: the PLUGIN section, variant C,
// 2026-12-08). Built-in, MCP and other plugins' skills are left out.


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
