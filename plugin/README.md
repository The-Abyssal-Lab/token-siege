# ⚔️ Token Siege

**Your Claude usage, as a pixel-art tower-defense game.**

Your tower is your 5-hour usage window. Every prompt you send summons a monster that marches up and hits it: a goblin for a quick question, an abyssal horror for that "refactor the whole repo" request. Watch your tower crumble, learn what's eating your tokens, and stop hitting your limit by surprise.

<p align="center"><img src="../docs/strip.svg" alt="The Token Siege battle strip: a goblin walks up and strikes the tower for 12k tokens while the cache shield blocks 180k" width="900"></p>

## Why you'll want it

- **See your limit before you hit it.** The tower's health *is* your 5-hour window. It cracks, loses its spire and falls to ruins as you spend it, and a banner warns you when, at your pace, it will fall before the reset. Your weekly limit shows beside it.
- **Feel what each prompt costs.** Every prompt ends with a hit sized to its real tokens, so the expensive ones are impossible to miss.
- **Learn to prompt cheaper.** Find out *why* a prompt cost so much, which of your habits waste tokens, and get a sharper version of a rough prompt before you send it.
- **Keep your cache warm.** A shield shows when the prompt cache is saving you tokens, and tells you when a warm-up is worth it.
- **Watch your habits change.** The Chronicle keeps 8 weeks of daily totals: your week against the last, by project and by model, and whether your costly habits are going down. Earn achievements that add torches and walls to your tower.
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
| ⚡ **A wave** | prompts sent back to back, under 10 min apart: a combo in the Battle log |
| 🏆 **Tower upgrades** | achievements you earned: torches, a ward stone, a wall |
| 👻 **The ghost** | something Claude left running in the background |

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

| | And one that never attacks | |
|:-:|---|---|
| <img src="assets/ghost/static/ghost_static.png" width="64" alt="Ghost"> | **Ghost** | haunts the Battle log while a command, subagent or workflow runs in the background |

## What you get

- **The battle strip:** a pixel-art night scene above your message box, with your tower, its health bar, your weekly limit and its cache shield, and a **TOWER FALLS IN ~40M** banner when your pace will knock it out before the reset. Works in the desktop app, on mobile and in VS Code; in the terminal you get a status line instead: quiet while all is well, loud when the tower will fall.
- **The Tower sheet** (`/tower`): your three readings at a glance (reserve, cache, context rot), one-click **Warm up**, **Compact** and **Clear**, and **Prepare for attack**: a free battle plan for your next prompt, now also weighing your MCP tools, your model choice and your subagents.
- **The Battle log** (`/battle-log`): your last 10 hits. Press **WHY?** to see what a prompt actually did, ask Haiku why it cost so much, or have it re-written. **Find my patterns** shows the habits that repeat across those prompts and a cheaper way to ask.
- **The Chronicle** (`/chronicle`, or **BOOK** on the strip): your week against the last, 14 days of bars, your tokens by project and by model, your habits before and after, and your achievements.
- **Opt-in hit sounds:** an 8-bit blip on each hit, bigger for bigger monsters. Off until you press **Sound off** in the Tower sheet.
- **The Inventory** (`/inventory`): your skills as cards, each with a free check and tips to make it leaner.
- **Re-prompt before it goes:** send a vague or many-tasks-in-one prompt and Token Siege offers to sharpen it first. The check is local and costs nothing.
- **Two skills:** find your costly prompt habits (`/token-siege:token-siege-identify-prompt-pattern`), and sharpen any prompt on demand (`/token-siege:token-siege-reprompt`).

Every button and number is explained in the **[Player's Guide](docs/GUIDE.md)**.

## Your data stays yours

- Tracking happens **on your computer**. The prompt history keeps **numbers only** (tokens, files read, subagents), never your prompts' text.
- The Chronicle keeps **daily totals** for 8 weeks, with the **name of each project's folder** and the **model's name**, so it can split your tokens by them. Never a prompt's text or a file path.
- **No AI runs unless you press a button that says so**, and each one tells you roughly how many tokens it will take and what it sends.
- The mod styles only its own strip and panes. It never changes your app's theme.

## What this mod does in Claude Code

Token Siege is a mod: code that runs inside Claude Code. This is everything it does there.

**What it adds.** The battle strip above your message box, its panes (Tower, Inventory, Battle log, Chronicle, Knocked out), a status line in the terminal, toasts, four slash commands (`/tower`, `/inventory`, `/battle-log`, `/chronicle`) and two skills. It adds no tools and no agents.

**What its hooks change.** Nothing in Claude's requests or replies, and it never adds, changes or blocks a tool call. Hook by hook:

| Hook | What it does |
|---|---|
| `session.start`, `session.measure`, `session.compact`, `session.end` | Reads your usage, your context's fill and its compactions. Changes nothing. |
| `turn.start`, `turn.complete` | Notes when a prompt's work starts and ends, the main turn's and each subagent's. Changes nothing. |
| `turn.step` | After each of Claude's responses, reads the token counts and the model it reports, for the hit and the cache shield. The request and the response go through untouched: it does not change the request, the reply or Claude's tool calls. |
| `tool.call` | Notes which tools and skills a prompt used, and when a background task starts or stops, from the call's result. The call itself goes through untouched. |
| `classic.Stop` | Reads the list of background tasks still running when Claude stops, for the Battle log's ghost. Changes nothing. |
| `prompt.submit` | The only hook that can hold a prompt back, in two cases you see happen: while your tower is knocked out and you chose to rest until the reset, and when you pick "Re-prompt it" on the question about a rough prompt (your prompt is held and the better one put in your message box, for you to send or not). If nobody answers that question for 2 minutes, your prompt goes out as it is. Otherwise every prompt goes through unchanged. |
| `command.run` | Answers its own four commands by opening their pane. |
| `ui.render` | Draws the strip and its panes. It styles only its own drawings, never your app's theme. |

**What it puts in the prompts it sends.** It sends a prompt only when you press a button that says so, and the button shows about how many tokens it will take first.

- **Warm up** (Tower sheet) sends Claude the prompt `reply with only ok`, which renews your prompt cache.
- **Deeper read with AI** (Tower sheet) asks Haiku about your next prompt. It sends the numbers of your last prompts (tokens, length, files read, subagents, skills' tokens, context size: never their text) and the lines of the local Battle plan.
- **WHY?** (Battle log) asks Haiku why a prompt cost what it did. It sends that prompt's first 120 characters, its token counts, and what Claude did for it (tools, files read, subagents, skills loaded).
- **Re-prompt it** (Battle log, or the question before a rough prompt goes) asks Haiku for a sharper prompt. It sends your whole prompt (up to 2,000 characters) and, for one already sent, what Claude did for it.
- **Find my patterns** (Battle log) asks Haiku which habits repeat. It sends your last prompts' first 120 characters each, with their token counts and what Claude did for each.
- **More tips with Haiku** (Inventory) sends one skill's `SKILL.md` (up to 24,000 characters), your project folder's name, and the names of the files and folders at its top level.

**What it runs.** No shell command, script or program of its own. It runs two of Claude Code's own commands, and only when you press their buttons in the Tower sheet: `/compact` (**Compact**) and `/clear` (**Clear**, after you confirm it). Hit sounds are off until you turn them on in the Tower sheet; then each hit plays one of the plugin's own sound files through Claude Code, which on macOS uses the system's `afplay`.

**What it reads and keeps.** It reads, never writes, the instruction files your context carries (`CLAUDE.md` and the like, checking that each file they `@include` exists) for the Battle plan's rules check, and `SKILL.md` files for the Inventory. To find your own skills it uses the folder set in its `claudeConfigDir` option, else the folder of your user `CLAUDE.md`. It reads no environment variable and sends nothing anywhere except the AI requests above. It keeps its numbers in Claude Code's own plugin storage, as "Your data stays yours" says.

## Install

You need Claude Code. The tower's health reads your 5-hour window, so it shows on subscription plans; on other plans the tower stays whole and the rest still works.

At the prompt of a Claude Code terminal session:

```
/plugin install token-siege --marketplace The-Abyssal-Lab/token-siege
```

Answer `y` to add the marketplace, then pick a scope (Enter for your user scope, every session). From a shell, the same is `claude plugin install token-siege --marketplace The-Abyssal-Lab/token-siege`.

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `The-Abyssal-Lab/token-siege`, then **Add plugin**.

Updates come through `/plugin`, and `/plugin uninstall token-siege` takes it out again.

## Learn more

- **[Player's Guide](docs/GUIDE.md):** every reading, button, threshold and skill.
- **[Developing](../DEVELOPING.md):** the code map, the art pipeline, and how to add a monster.

MIT licensed.
