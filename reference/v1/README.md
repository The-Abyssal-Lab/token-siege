# ⚔️ Token Siege

A Claude Code mod that turns your usage into a pixel-art tower-defense RPG.
Your tower is your 5-hour usage window, and every prompt sends one monster at it.

- **HP = 100 − the 5-hour window's %** (subscription plans). The window's reading comes with each API response.
- **One monster per prompt.** It strikes once the prompt's work is done, subagents included, for the prompt's **real tokens**: uncached input + output + cache writes.
- **The shield blocks cache reads.** Every cache read is a token the prompt cache took off the blow.
- The mod styles only its own strip and panes. It never changes the app's theme.

## The battle strip (desktop, mobile, VS Code)

Two stacked pixel-art SVGs above the message box:

- **Scenery (behind):** a static picture (`assets/scenery.png`, 600 × 128, embedded in `hooks/scenery.ts`) of a purple night: twin moons, ruined arches, mountains and a cracked stone plain. It is built once and never redrawn.
- **Battle (in front, see-through):** the tower on the left (one of five pictures, `assets/tower_stage_1.png` to `tower_stage_5.png`, embedded in `hooks/tower-art.ts`), the monster coming in from the right along the stone plain, the bars, and the rot overlay.
- **Life bar** (top middle): it drains from the right and follows the window's % to a tenth, with no text. When a blow lands, its share flashes red as it drains. The bar is dim until the first reading.
- **Shield bar** (blue, under the life bar): each main-loop request that touches the cache refills it for the cache's lifetime, 5 min or 1 h as the request wrote it. It drains in 20 still steps and is empty when the cache busts.
- **Buttons** (top right):

  | Button | What it does |
  |---|---|
  | 🏰 | Toggles the Tower pane |
  | 📜 | Toggles the Battle log |
  | 📖 | Toggles the Bestiary |
  | ✖ | Closes the strip for the session and leaves an **⚔️ Open Token Siege** button |

**In the terminal** there is no strip. The status line carries the same information:

`♥ ~42.3M / 70.0M tok · resets 14:05 · 👾 Dragon -120k tok · 🛡 busts 14:32`

## Monsters

The monster is picked by the prompt's real tokens. Each has its own sprite and attack.

| Monster | Real tokens | Attack |
|---|---|---|
| Goblin | under 10k | club swing |
| Poison bees | 10k | stinger darts (ranged) |
| Skeleton | 20k | sword slash |
| Centipede | 30k | bite |
| Dragon | 40k | fire breath (ranged) |
| Troll | 50k | ground smash |
| Ice elemental | 60k | ice shards (ranged) |
| Giant spider | 70k | fang strike |
| Hydra | 90k | three bites |
| Lich king | 100k | dark bolt (ranged) |
| Demon lord | 200k and up | pillar of fire (ranged) |

- **The blow:** one blow lasts 1.8 s: spawn 200 ms, approach 500, wind-up 200, attack 300, impact 200, retreat and fade 400.
- **Reduced motion:** under your system's reduced-motion setting, the monster just stands at the door.
- **On impact:** `-120k` floats up, the tower flashes red, and the blocked part rises in blue (`🛡 1.8M`). Then a toast says who hit, the real tokens and the tokens blocked.
- **Armored monsters:** when the context is *rotten*, every monster comes armored, with a steel helmet and band on the same sprite. The damage is the same.

## Tower damage and death

- **Damage:**

  | Window used | The tower |
  |---|---|
  | 0–20% (and before the first reading) | stage 1: whole, both windows lit |
  | 20–40% | stage 2: cracked, worn spire |
  | 40–60% | stage 3: one window lit, rubble at the foot |
  | 60–80% | stage 4: the spire torn off |
  | 80–100% | stage 5: a broken stump |

  Each stage is a static picture, the same scale for all five, so the ruined ones stand shorter. When a blow lands, only the tower's own pixels flash red.
- **At 0 HP** a **KNOCKED OUT** banner shows and a dialog asks what to do:
  - **🧪 Drink a potion:** scaffolding goes up and a potion stands by the door. Prompts are still allowed.
  - **🪦 Rest:** the tower falls to smoking ruins, with **YOU DIED** and the respawn time. Until the reset, every prompt you type is held with a message. Slash commands, notifications and scheduled tasks still run. `/potion` changes your mind.

## Context rot (the sky)

- **Stages** by context %:

  | Stage | Context used | Over the scenery |
  |---|---|---|
  | fresh | under 25% | nothing: the picture as it is |
  | hazy | under 50% | a light grey tint over the sky, thin mist |
  | rotting | under 75% | a murky green tint, fog |
  | rotten | 75% or more | a dark red tint, thick fog, faint lightning |

- **Compactions** hold the stage up until `/clear`: 2 compactions keep it at least hazy, and 4 keep it at least rotting.
- **Sky cracks:** each compaction cracks the sky, up to 4 cracks. The rot overlay is redrawn only when the stage or the number of cracks changes.

## Panes

Panes open only on a click or a command, never on their own. They have a night-blue background and muted beige text.

### 🏰 Tower (`/tower`), four cards

Under the title, **💭 My take** is a short first-person read of the whole situation. It weighs the window, the context, the cache, the session's length and the last heavy hit together, then ends on one call. For example: "You're about to hit your limit… The context is rotten at 82%… The cache still holds until 14:05, so act before then… My call: /clear now and restart from a short note of where you are." It is written by rules, so it costs no tokens.

- **📊 Session:** prompts, real tokens, tokens blocked, and the % of the 5-hour window this session used, for this session id. The **🧹 Clear** button runs `/clear`. It needs a second press within 3 s ("Sure? Press again").
- **❤️ Health:** `~42.3M / 70.0M tok · resets 16:26`. The mod learns how many tokens 1% of the window holds from your own prompts, and shows "learning" until it has seen 2% of the window. What it learns is kept across sessions.
- **⬜ Context:** the stage, the %, the compactions, and plain advice. **🗜️ Compact** runs `/compact`. When the context is rotten it asks first: Compact / Clear / Cancel.
- **🛡️ Cache:** holding or down, the bust time, and what it blocked. **🔥 Warm up** sends a tiny "reply with only ok" prompt to renew the cache. It gives now / wait / skip advice and asks you to confirm the cost against the saving first. It is disabled once the cache is down.
- **While a prompt runs:** 🗜️ and 🔥 do nothing and show a toast instead.

### 📜 Battle log (`/battle-log`)

- **Totals:** a line with this session's totals.
- **Blows:** the last 10 blows, newest first, the newest with a gold border. Each row shows:
  - the sprite
  - "Dragon · 14:05" over the start of the prompt
  - `-120k tok` and `🛡 1.8M`
- **"?" on a row:** asks Haiku once for a **Why:** line and a **Tip:** line, each with a Copy button. The answer is kept on the blow. Under them is the prompt's trail, such as `9 requests · 2 subagents (31 requests) · Read 14, Bash 3 · conversation 142k at start`, then a **🧩 Skills** line: "none used", or how many skills the prompt loaded and which, heaviest first (~4 characters per token). The trail and skills show as soon as you press "?", before Haiku answers.
- **🩺 Find what's costing me** (the gold card on top): Haiku reads the last 10 prompts' trails and the current context, and returns up to 4 findings (⚠ problem → fix), with a Copy button. The findings stay until you press **Check again**.

### 📖 Bestiary (`/bestiary`)

Every monster, weakest first, with:

- its sprite
- its token range
- its attack, melee or ranged
- the kind of prompt that usually costs that much

A **Normal | 🛡 Armored** toggle shows the armored sprites.

## Install

Token Siege is a folder that Claude Code loads as a plugin. Put the folder somewhere you keep it, then name it in `CLAUDE_CODE_PLUGIN_DIRS`. Use an absolute path; `~` is allowed. Separate several folders with your platform's path-list separator (`;` on Windows, `:` elsewhere).

**For every session** (terminal, desktop app, IDE), add it to the `env` block of `~/.claude/settings.json`:

```json
{
  "env": {
    "CLAUDE_CODE_PLUGIN_DIRS": "C:\\Users\\you\\mods\\token-siege"
  }
}
```

**For one shell**, PowerShell:

```powershell
$env:CLAUDE_CODE_PLUGIN_DIRS = "C:\Users\you\mods\token-siege"; claude
```

macOS / Linux:

```sh
CLAUDE_CODE_PLUGIN_DIRS=~/mods/token-siege claude
```

**For one session:** `claude --plugin-dir <folder>`.

In an interactive session the folder is watched, so saving a file reloads the mod.

## Develop

```
hooks/
  register.tsx  events: prompts, requests, tool calls, compactions, the strip and panes
  actions.ts    buttons and commands: clear, compact, warm up, potion, rest, Haiku
  views.tsx     the Tower, Battle log, Bestiary and knocked-out panes
  strip.ts      the two strip layers (scenery, battle) and the blow's keyframes
  scenery.ts    the scenery picture, embedded as a PNG data URI (from assets/scenery.png)
  pixels.ts     monster sprites (pixel grids) and the armor overlay
  tower.ts      the tower, its damage stages, scaffolding and ruins
  sky.ts        the rot overlay per stage: tint, mist, cracks, lightning
  blow.ts       blow timing (pure)
  shield.ts     cache shield steps and warm-up advice (pure)
  rot.ts        context rot stages (pure)
  rate.ts       HP, damage, death, tokens per 1% (pure)
  trail.ts      per-prompt tracking and real/blocked tokens (pure)
  monsters.ts   the bestiary table and thresholds (pure)
  diagnose.ts   Haiku prompts and reply parsing (pure)
  status.ts     the terminal status line (pure)
  situation.ts  the Tower pane's "My take" (pure)
types/index.d.ts  the state contract
tests/          unit tests for the pure modules, and UI tests through the test kit
```

```sh
claude plugin validate <folder>
claude plugin test <folder>
```

## Notes

- **Readings:** the 5-hour % and the reset time come from the rate-limit headers of the last API response. Off a subscription there is no window, and the life bar stays dim.
- **Token totals:** the totals in the Health card are estimates the mod learns from your own prompts. They are not the bill.
- **Haiku costs tokens:** each Haiku question (the "?" and "Find what's costing me") is a small model call on your own account.

MIT licensed.
