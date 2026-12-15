# ⚔️ Token Siege

**Your Claude usage, as a pixel-art tower-defense game.**

Your tower is your 5-hour usage window. Every prompt you send summons a monster that marches up and hits it: a goblin for a quick question, an abyssal horror for that "refactor the whole repo" request. Watch your tower crumble, learn what's eating your tokens, and stop hitting your limit by surprise.

<p align="center"><img src="docs/strip.svg" alt="The Token Siege battle strip: a goblin walks up and strikes the tower for 12k tokens while the cache shield blocks 180k" width="900"></p>

## Why you'll want it

- **See your limit before you hit it.** The tower's health *is* your 5-hour window. It cracks, loses its spire and falls to ruins as you spend it.
- **Feel what each prompt costs.** Every prompt ends with a hit sized to its real tokens, so the expensive ones are impossible to miss.
- **Learn to prompt cheaper.** Find out *why* a prompt cost so much, which of your habits waste tokens, and get a sharper version of a rough prompt before you send it.
- **Keep your cache warm.** A shield shows when the prompt cache is saving you tokens, and tells you when a warm-up is worth it.
- **Spot context rot.** A blight creeps up the tower as your context fills, telling you when to compact or clear.
- **Free by default.** Everything is tracked on your computer with no AI. The few AI features are opt-in, and say what they'll cost before they run.

## How it works

| In the game | In Claude Code |
|---|---|
| 🏰 **Tower HP** | what's left of your 5-hour usage window |
| 👹 **A monster's hit** | one prompt's real tokens (input + output + cache writes), subagents included |
| 🛡 **The shield** | tokens the prompt cache saved you |
| 🦇 **Helpers** | one small monster per subagent the prompt used |
| 🟢 **The blight** | how full and degraded your context is |
| 🪦 **Knocked out** | you've used your whole window: rest until it resets |

## The bestiary

The bigger the prompt, the nastier the monster.

| | Monster | Hit size |
|:-:|---|---|
| <img src="assets/goblin/static/goblin_static.png" width="64" alt="Goblin"> | **Goblin** | under 20k tokens |
| <img src="assets/poison-bee/static/poison_bee_static.png" width="64" alt="Poison bee"> | **Poison bee** | 20k – 40k |
| <img src="assets/skeleton-warrior/static/skeleton_warrior_static.png" width="64" alt="Skeleton warrior"> | **Skeleton warrior** | 40k – 60k |
| <img src="assets/spider/static/spider_static.png" width="64" alt="Spider"> | **Spider** | 60k – 80k |
| <img src="assets/stone-golem/static/stone_golem_static.png" width="64" alt="Stone golem"> | **Stone golem** | 80k – 100k |
| <img src="assets/skeleton-king/static/skeleton_king_static.png" width="64" alt="Skeleton king"> | **Skeleton king** | 100k – 200k |
| <img src="assets/abyssal-horror/static/abyssal_horror_static.png" width="64" alt="Abyssal horror"> | **Abyssal horror** | 200k and up |

Each one has its own entrance and attack: the spider drops on a thread, the golem climbs out of the ground, the skeleton king steps through a portal, and the abyssal horror brings the night with it.

## What you get

- **The battle strip:** a pixel-art night scene above your message box, with your tower, its health bar and its cache shield. Works in the desktop app, on mobile and in VS Code; in the terminal you get a status line instead.
- **The Tower sheet** (`/tower`): your three readings at a glance (reserve, cache, context rot), one-click **Warm up**, **Compact** and **Clear**, and **Prepare for attack**: a free battle plan for your next prompt.
- **The Battle log** (`/battle-log`): your last 10 hits. Press **WHY?** to see what a prompt actually did, ask Haiku why it cost so much, or have it re-written. **Find my patterns** shows the habits that repeat across those prompts and a cheaper way to ask.
- **The Inventory** (`/inventory`): your skills as cards, each with a free check and tips to make it leaner.
- **Re-prompt before it goes:** send a vague or many-tasks-in-one prompt and Token Siege offers to sharpen it first. The check is local and costs nothing.
- **Two skills:** find your costly prompt habits (`/token-siege:token-siege-identify-prompt-pattern`), and sharpen any prompt on demand (`/token-siege:token-siege-reprompt`).

Every button and number is explained in the **[Player's Guide](docs/GUIDE.md)**.

## Your data stays yours

- Tracking happens **on your computer**. The prompt history keeps **numbers only** (tokens, files read, subagents), never your prompts' text.
- **No AI runs unless you press a button that says so**, and each one tells you roughly how many tokens it will take and what it sends.
- The mod styles only its own strip and panes. It never changes your app's theme.

## Install

You need Claude Code. The tower's health reads your 5-hour window, so it shows on subscription plans; on other plans the tower stays whole and the rest still works.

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

## Learn more

- **[Player's Guide](docs/GUIDE.md):** every reading, button, threshold and skill.
- **[Developing](DEVELOPING.md):** the code map, the art pipeline, and how to add a monster.

MIT licensed.
