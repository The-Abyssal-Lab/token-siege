# ⚔️ Token Siege

A Claude Code mod that turns your usage into a pixel-art tower-defense RPG.
Your tower is your 5-hour usage window, and every prompt hits it.

- **HP = 100 − the 5-hour window's %** (subscription plans). The window's reading comes with each API response.
- **One hit per prompt.** It lands once the prompt's work is done, subagents included, for the prompt's **real tokens**: uncached input + output + cache writes.
- **The shield blocks cache reads.** Every cache read is a token the prompt cache took off the hit.
- The mod styles only its own strip and panes. It never changes the app's theme.

> **Monsters are coming back: the goblin, the poison bee, the skeleton warrior, the spider, the stone golem, the skeleton king and the abyssal horror.** Each deals the hits of its own size, the goblin the smallest and the abyssal horror the biggest (see [The hit](#the-hit)). The v1 monsters and the Bestiary were taken out to make room for new ones; the v1 Tower pane is replaced by the Tower sheet, and the v1 Battle log by [a new one](#the-battle-log-side-panel). Their code, with an index of where each piece of logic lives, is kept in [`reference/v1`](reference/v1/REFERENCE.md).
>
> New monster art lives in `assets/<monster>/` as `static/`, `walk/` (or `fly/`), `attack/` and `retreat/` (128 × 128 frames; sheets are 512 × 256, 8 frames, 4 × 2). In the strip, each of the goblin's 128 px frames is drawn at **16 art pixels** (an even ÷8), so it stands about 15 art px tall beside the 54 px tower. The goblin attacks with its frame's left edge at **art x 261**, right at the tower (box at x 270): its fist reaches the tower and the swoosh cuts about 4 px into the base. In the attack sheet the back foot is locked at x 3 of the frame, but in the walk's first frame it is at x 20, so a walk that ends in frame 1 should stop its frame at about x 259 to keep the back foot from jumping. The goblin's retreat sheet faces left, away from the tower.
>
> The poison bee's frames are drawn at **20 art pixels**. Its body is on the same spot of the frame in all three sheets (about x 63, y 66), so it never jumps between them. Its retreat sheet faces right, so it backs away from the tower, and it shrinks over the 8 frames, so it plays once instead of looping.
>
> To add a monster: its pictures in `assets/`, a line in `MONSTERS` in `scripts/build-art.mjs`, its layer in `hooks/`, and a line with the smallest hit it deals in `hooks/monsters.ts`.

## The battle strip (desktop, mobile, VS Code)

Two stacked pixel-art SVGs above the message box, and a third over them while a hit plays, all pure vector (the app draws no embedded pictures):

- **Scenery (behind):** a static picture of a purple night: twin moons, ruined arches, mountains and a cracked stone plain. It's drawn from `assets/scenery.png` (600 × 128) as 300 × 64 art pixels in 24 colours, in `hooks/scenery.ts`. It is built once and never redrawn, and no state changes it: no tint, mist, crack or lightning over it.
- **Battle (in front, see-through):** the tower on the right (one of five pictures, from `assets/tower_stage_1.png` to `tower_stage_5.png`, in `hooks/tower-art.ts`) with its blight, and two bars at the top center. Nothing stands around the tower, so it stays easy to see.
- **Monster (during a hit only):** the goblin, the poison bee, the skeleton warrior, the spider, the stone golem, the skeleton king or the abyssal horror, with its helpers, on a layer of its own (a monster's sheets would not fit the battle layer), over the tower. The reserve and ward bars, the banner, and the hit's flash and numbers go over it, so no monster hides a reading. Between hits there is no such layer.
  - **Goblin:** drawn from `assets/goblin/` (walk, attack, retreat) at half an art pixel per cell, the tower's detail, in 16 colours per sheet (89k characters), in `hooks/goblin-art.ts`, and animated by `hooks/goblin.ts`.
  - **Poison bee:** drawn from `assets/poison-bee/` (fly, attack, retreat) a little larger, in 48 colours shared by its sheets so no part changes colour between them, its venom, stripes and eyes brightened to show against the night (75k characters), in `hooks/poison-bee-art.ts`, and animated by `hooks/poison-bee.ts`.
  - **Skeleton warrior:** drawn from `assets/skeleton-warrior/` (walk, attack, retreat) about 1.35 times the goblin's height, at 40 cells a frame, in 13 colours picked by hand: its cloak, eyes and slash are brighter purples than in the pictures, to show against the night (86k characters). Its retreat picture faces the tower, so the build turns it to run off left. In `hooks/skeleton-warrior-art.ts`, and animated by `hooks/skeleton-warrior.ts`.
  - **Spider:** drawn from `assets/spider/` (walk, attack), a frame 37 art px across at 64 cells, twice the goblin's cells, in 10 colours picked by hand: a brighter violet shell and hotter red marks than in the pictures (96k characters). It has no retreat picture: the game plays the walk backwards, and the room saved goes to the detail. In `hooks/spider-art.ts`, and animated by `hooks/spider.ts`.
  - **Stone golem:** drawn from `assets/stone-golem/` (walk, attack, retreat), a frame 43 art px across at 64 cells, in 10 colours picked by hand: paler stone and brighter blue runes than in the pictures. It has too many small shades for the other monsters' rectangles, so it is drawn as rows of lines instead (`toRuns` in `scripts/png-to-vector.mjs`), the same cells in about a third of the characters (116k). With 8 helpers and their label its layer is 125k, close to the 131,072 an Svg may hold: there is little room left to add to it. In `hooks/stone-golem-art.ts`, and animated by `hooks/stone-golem.ts`.
  - **Skeleton king:** drawn from `assets/skeleton-king/` (walk, attack, retreat), a frame 48 art px across at 64 cells, as rows of lines like the golem (106k characters), in 17 colours picked by hand: his armour and cape are nearly the night's own colours in the pictures, so both are brighter. A frame is too narrow for his beam, so the sheet holds its start and the game draws the rest, with the burst on the tower and the portals. With 8 helpers and their label his layer is 120k. In `hooks/skeleton-king-art.ts`, and animated by `hooks/skeleton-king.ts`.
  - **Abyssal horror:** drawn from `assets/abyssal-horror/` (walk, attack, retreat), a frame 52 art px across at 60 cells, the biggest monster, as rows of lines like the golem (109k characters), in 16 colours picked by hand: it is nearly black in the pictures, so its hide, tentacles and fire are brighter. To fit, stray single cells take the shade beside them, and the breath it holds for two attack frames is in the sheet once. The game draws the night, the pools, the loose tentacles and the fire's way to the tower. With 8 helpers and their label its layer is 127k, the closest of all to the 131,072 an Svg may hold. In `hooks/abyssal-horror-art.ts`, and animated by `hooks/abyssal-horror.ts`.
- **5-hour reserve** (top bar): a pink bar for the share of the window left, the spent share dark purple, with its word: `68% LEFT`, or `NO READING` (and an empty bar) before the first reading. The tower's damage stage follows it too.
- **Cache ward** (thin bar under it): a cyan bar. Each main-loop request that touches the cache fills it for the cache's lifetime, 5 min or 1 h as the request wrote it. While warm it drains in 20 steps and reads `WARD WARM`; when the cache busts it is empty and reads `WARD COLD`.
- **Context blight** (on the tower): a dark blight creeping up the tower's own stones, as high as the context is full, with a crack per compaction. Once the context is rotten it turns toxic: brighter greens with lime tips, so the worst stage reads at a glance (on the Tower sheet's tower too). It is about the context, not the reserve.
- **The button panel** (flush in the top-left corner, on a navy background): four tiles, each a pixel-art icon from `assets/ui/` over its word in pink pixel lettering (drawn as pixels by `hooks/buttons.ts`, since the app's text has no pixel font); the whole tile is the button.
  - **CLOSE** (crossed swords): closes the strip for the session and leaves an **⚔️ Open Token Siege** button.
  - **TOWER** (the purple tower): opens the Tower sheet in the side panel, and closes it when pressed again.
  - **ITEMS** (the chest): opens the Inventory in the side panel, and closes it when pressed again.
  - **LOG** (the scroll): opens the Battle log in the side panel, and closes it when pressed again.

The bars are drawn by `hooks/strip.ts`. The blight is drawn by `hooks/ward-art.ts`, the same way on the strip and in the Tower sheet.

**In the terminal** there is no strip. The status line carries the same information:

`♥ ~42.3M / 70.0M tok · resets 14:05 · ⚔️ -120k tok · 🛡 busts 14:32`

## The Tower sheet (side panel)

Open it with **TOWER** on the strip or `/tower` (the terminal too). Titled **TOWER SHEET**: the tower on the left, big and bare, with nothing around it but the context blight on its stones; the three readings on the right as cards, each with its name, its word, a segmented bar where it has one, its details and what it means. On a narrow pane the cards wrap under the tower, which stays centred.

It is pixel art ("dungeon frames"): the title, the card names, the words, the bars and the buttons are pixel pictures from `hooks/pixel-ui.ts`, in the same 5-pixel font as the strip's CLOSE / TOWER. Each card is a square frame of three bands (ink, violet, deep purple), made of nested Boxes because the app draws a `borderStyle` as a rounded card. Each button is a bevelled picture with an invisible Button laid over it, since a Button holds only system text. The longer sentences (details, meanings, the Battle plan's advice) stay in the system font so they stay readable. In the terminal the whole sheet is text.

| Card | Word | Bar | What it means |
|---|---|---|---|
| **5-HOUR RESERVE** | `68% LEFT` (`NO READING` before the first); the word turns amber under 50%, red under 25% | pink, for the share left, as on the strip | the 5-hour token allowance left; drains with each prompt, refills at the reset |
| **CACHE WARD** | `WARM` or `COLD` | cyan, for the steps left of 20, as on the strip | the prompt cache; while warm, cache reads cost far less |
| **CONTEXT ROT** | `CLEAR`, `FRAYING`, `ROTTING`, `ROTTEN` (the four rot stages) | none, so it never reads as health; it shows as the blight on the tower | how degraded the context is (fullness and compactions), not the reserve |

Every state has its word, so none rests on colour alone. The pane redraws as the ward's steps fade. In the terminal it has no pictures: the bars are text.

Two cards end with buttons, under a thin rule:

- **CACHE WARD: Warm up**, beside the verdict on doing it now:
  - `WORTH IT`: the cache is warm, in its last stretch (the last 2 min of a 5-min cache, the last 10 of a 1-hour one), and the context is 5k tokens or more. A warm-up costs ~100 tokens; letting the cache go cold means rewriting the whole context to it on the next prompt.
  - `NOT YET`: the cache still has longer than that.
  - `NOT WORTH IT`: the cache is already cold, or the context is too small for a rewrite to matter.

  Warm up is the main button only when it is worth it. It sends a tiny prompt (`reply with only ok`), which shows in the conversation and is a small hit on the tower; on a cold cache it sends nothing.
- **CONTEXT ROT: Compact** (Claude's `/compact`) and **Clear** (Claude's `/clear`). The card suggests one once the context rots: `SUGGESTED: COMPACT`, or `SUGGESTED: CLEAR` when it is rotten after two compactions (rotting after four). Clear asks first: it wipes the conversation and can't be undone.

While Claude is working the buttons are drawn dim, and a press waits and says so.

### Prepare for attack

Under the tower, **Prepare for attack** makes a **Battle plan**: short advice before the next prompt, as tiles, made **locally** from what the game already tracks. It uses no AI and spends no tokens, and says so. On a wide pane the tiles go under the whole sheet; on a narrow one, right under the button.

- **Context:** how full it is, with what to do (narrow the files in scope, Compact). A fresh session (`/clear`) is suggested here, and only when it changes what to do: after compactions stopped holding the context back.
- **Cache:** only once the game has seen the cache. Warm: a prompt now *may* reuse it. Cold, over a big context: the next prompt will likely write it again. It never promises a warm cache or a saving.
- **Pattern:** over your last prompts on record (up to 30, kept across sessions), the ones that cost over 3× your usual, and the one habit most of them share (15+ file reads, subagents, big skills, a 100k+ context, short open-ended prompts), with one thing to try. It shows the sample (`6 of 24`) and calls it a hint, not proof; under 5 prompts it says it is too early.
- **Reserve:** only under 25% left.

The history keeps numbers only (tokens, prompt length, files read, subagents, skill size, context at start), never a prompt's text.

**Deeper read with AI** (optional) asks Haiku for one pattern the numbers support. The first press sends nothing: it says it uses AI, about how many tokens it will take from your 5-hour window (~2k, rounded up), and that it sends the numbers and the plan, never your prompts; **Run it** then runs it, and the answer shows the tokens it really used.

## The Inventory (side panel)

Open it with **ITEMS** on the strip or `/inventory` (the terminal too). It lists the skills this project can load, as cards: your own (**MINE**) and this project's (**PROJECT**). Built-in skills and other plugins' are left out. Pressing a card opens a read-only check of that skill, made locally with no AI and no tokens, with tips to improve it. **More tips with AI** is optional and shows what it costs and sends first.

## The Battle log (side panel)

Open it with **LOG** on the strip or `/battle-log` (the terminal too). The last 10 blows on the tower, newest first, in the Tower sheet's style, under the whole session's totals (prompts, real tokens, tokens blocked). `/clear` empties it.

**The ghost** is there only while something runs in the background: a command, a subagent, a monitor or a workflow Claude started and did not wait for. Its card, under the totals, names up to 4 of them (then "and 2 more"), each with its kind and the time it started. It uses no AI and no timer: `hooks/background.ts` reads a task's start from the tool's result and its end from the engine's notice, and at the end of each main turn the engine's own list sets it straight (a task stopped by hand with no notice leaves then). Closed, Token Siege tracks none; opened again, it catches up at the end of the next turn. The picture is drawn from `assets/ghost/idle/` at one pixel per cell in 14 colours plus the eyes' glow; the hood, claws and chest are in it once and only the flames have 8 frames, so it fits one Svg (124k characters).

Each blow is a card: the monster that dealt it (worked out from its real tokens, as on the strip), when, the start of the prompt, how long Claude took to answer (beside the hourglass), the real tokens it took and the tokens the cache blocked. The time is the main turn's, as Claude Code reports it: subagents still at work after the answer don't add to it, and an interrupted prompt shows how long it ran. Blows from before the time was recorded show none. The newest monster attacks once when the log opens or a new blow lands, and another does when its **WHY?** is pressed; then it stands still, so the log costs no CPU while it is open (with reduced motion on, they never move). **WHY?** opens what the prompt did, one blow at a time: number tiles in plain words (steps, meaning its requests to the model, then subagents, commands, file reads, edits, searches, web, browser, questions, any other tool, and chores such as its to-do list), and under **SKILLS** the ones Claude loaded, as the Inventory's cards (**INSPECT** opens that skill's drawer in the Inventory; a grey card is built in or another plugin's, with no drawer), or "None used". That part is tracked locally and uses no tokens.

Two buttons on a blow ask Haiku. Here **the first press asks at once**, so each button says about how many tokens it takes. The answer is kept until `/clear`: showing it again is free, and the button then says no cost.

- **WHY? ASK HAIKU** opens the card and adds an everyday analogy, what made the prompt cost that much, and one tip. It sends the start of the prompt (up to 120 characters), its tokens, tools and skills.
- **RE-PROMPT IT** shows a better version of the prompt to copy, one per task when it mixed unrelated ones, or "Already good". It sends the whole prompt and the tools it used, but not the conversation, so a fact it can't know is left as a blank such as `[which file?]`. A short answer such as "approved" is called good with no AI. The button is missing on commands and on prompts over 2,000 characters: the log keeps a whole prompt up to that length, for this session only. Its rules follow the [`token-siege-reprompt`](#sharpen-a-prompt-before-you-send-it-skill) skill.

## The hit

- **When:** once a prompt is done, subagents included.
- **Who deals it** (`hooks/monsters.ts`) goes by the prompt's real tokens, the number the hit shows: the **goblin** under 20k, the **poison bee** from 20k to 40k, the **skeleton warrior** from 40k to 60k, the **spider** from 60k to 80k, the **stone golem** from 80k to 100k, the **skeleton king** from 100k to 200k, the **abyssal horror** from 200k up.
- **Subagents bring helpers** (`hooks/helpers.ts`): one little monster of the same kind for each subagent the prompt used, up to 8. They follow the big one in, crowd the tower and strike together with it, each a few hundredths of a second after the one before. Past 8, a label gives the rest: 60 subagents show 8 helpers and `+52 MORE`. Helpers add no damage: the hit is still the prompt's real tokens, subagents included.
- **The goblin's 5 s** (`hooks/blow.ts`, sheets at 10 FPS): it fades in on the plain at art x 179 and walks three strides to the tower (2.6 s), stops at x 259 and steps to x 261, plays its whole attack sheet from the wind-up (0.8 s), then runs off left for two strides, 70 px, fading out (1.6 s).
- **The bee's 5 s**, on the same clock: it fades in high over the plain and weaves across the sky to the upper tower (2.6 s, its wings at 20 FPS), holds still for its whole attack sheet (0.8 s), then backs away up and left, still facing the tower, shrinking and fading (1.6 s).
- **The skeleton warrior's 5 s**, on the same clock: it fades in on the plain at art x 181 and walks to x 254 (2.6 s), raises its sword and cuts (its whole attack sheet, 0.8 s), then turns and runs off left, 70 px, fading out (1.6 s).
- **The spider's 5 s**, on the same clock: it drops from the sky on a web thread at art x 206 and bounces once (0.95 s), walks to x 240 (until 2.6 s), strikes (its whole attack sheet, 0.8 s), backs up to x 224, and climbs its thread out of sight (the last second). Its helpers drop and climb on threads of their own.
- **The stone golem's 5 s**, on the same clock: the ground breaks open at art x 198 and it climbs out (1.1 s), walks to x 238 (until 2.6 s), raises its fists and slams them down (its whole attack sheet, 0.8 s), backs away to x 224 with its eyes on the tower (0.75 s), and sinks back into the earth. Its helpers climb out of holes of their own.
- **The skeleton king's 5 s**, on the same clock: a portal opens at the left and he steps out of it (1 s), walks to art x 194, well short of the tower (until 2.6 s), charges his staff and fires a beam across the plain (his whole attack sheet, 0.8 s), then turns his back and leaves through a second portal (gone by 4.6 s). His helpers have portals of their own, and stand between him and the tower; each one's beam is as long as it needs to be to reach it.
- **The abyssal horror's 5 s**, on the same clock: night falls over the plain and the tower (the bars and numbers stay bright), a black pool opens at art x 199 between swaying tentacles, and it rises from it (1.25 s). It steps up to x 206 (until 2.6 s) while more tentacles seize the tower, breathes a cone of fire onto it (its whole attack sheet, 0.8 s), turns its back and sinks into the pool again (gone by 4.7 s), and the night lifts. Its helpers have pools and fire of their own, in a slanted line so no fire hides the ones in front.
- **The hit lands 2.95 s in**, at the end of the attack phase: 350 ms into the attack sheet, on frame 4: the goblin's swoosh, the bee's venom, the skeleton warrior's and the spider's slash, the stone golem's burst, the skeleton king's beam, the abyssal horror's fire.
- **On impact:** `-120k` floats up from the tower, the tower flashes red, and the blocked part rises in blue to its left (`🛡 1.8M`). Then a toast gives the real tokens and the tokens blocked.
- **Reduced motion:** under your system's reduced-motion setting, the numbers show without moving, and the monster stays still at the tower, ready to strike.

## Tower damage and death

- **Damage:**

  | Window used | The tower |
  |---|---|
  | 0–20% (and before the first reading) | stage 1: whole, both windows lit |
  | 20–40% | stage 2: cracked, worn spire |
  | 40–60% | stage 3: one window lit, rubble at the foot |
  | 60–80% | stage 4: the spire torn off |
  | 80–100% | stage 5: a broken stump |

  Each stage is a static picture, the same scale for all five, so the ruined ones stand shorter. When a hit lands, only the tower's own pixels flash red.
- **At 0 HP** a **KNOCKED OUT** banner shows and a pane opens. Knocked out, you can keep prompting; or:
  - **🪦 Rest:** the tower falls to smoking ruins, with **YOU DIED** and the respawn time. Until the reset, every prompt you type is held with a message. Slash commands, notifications and scheduled tasks still run. Resting lasts until the window resets.

## Context rot (the blight)

Context rot shows on the tower only, never on the background.

- **Stages** by context %, each with its word in the Tower sheet:

  | Stage | Context used | Word | The blight |
  |---|---|---|---|
  | fresh | under 25% | `CLEAR` | faint |
  | hazy | under 50% | `FRAYING` | denser |
  | rotting | under 75% | `ROTTING` | mostly opaque |
  | rotten | 75% or more | `ROTTEN` | mostly opaque |

  The blight climbs as high as the context is full, whatever the stage.
- **Compactions** hold the stage up until `/clear`: 2 compactions keep it at least hazy, and 4 keep it at least rotting.
- **Cracks:** each compaction cracks the tower's stones, up to 4 cracks.

## Find your costly prompt habits (skill)

The skill `token-siege-identify-prompt-pattern` reads your latest prompts, finds the habits that cost you tokens, and shows a cheaper way to ask. Ask Claude *"which of my prompts waste tokens?"*, or type:

```
/token-siege:token-siege-identify-prompt-pattern
```

- **What it looks at:** your latest 30 prompts over all sessions of the current project. Ask for another number, one session, or all projects.
- **What you get:** up to three habits, the most expensive first, each with your own prompts as examples and a better version. What Claude itself wasted is listed apart.
- **The cost** weighs each kind of token by its usual price, to compare prompts. It is not money and not a share of your 5-hour window.
- **Unlike the Battle plan's Pattern tile**, which is local and keeps numbers only, this uses Claude: the start of each prompt (up to 280 characters) goes into the conversation, and the run costs tokens like any other prompt.

It needs Node. Its script only reads the transcripts Claude Code keeps on your computer.

## Sharpen a prompt before you send it (skill)

The skill `token-siege-reprompt` turns a rough prompt into one that takes fewer requests and corrections. It only rewrites: you copy the result and send it yourself.

```
/token-siege:token-siege-reprompt the spider looks weird fix it
```

- **What you get:** a better prompt, one prompt per task if you mixed unrelated ones, or *"Already good, send it as it is."* Facts it can't know are left as blanks for you to fill in, such as `[which file?]`.
- **New sessions:** it tells you when a prompt would be cheaper in a new session.
- **Worth it for** big or vague requests, best early in a session. **Not for** short follow-ups: the run costs tokens like any other prompt, and more in a long conversation.
- **It runs only when you type it**, and it opens no files: it works from your draft and the current conversation.

## Re-prompt before a prompt goes

When you send a rough prompt, Claude's own question box asks if you want to re-prompt it first.

- **Asking and refusing cost no tokens.** The check (`roughOf` in `hooks/reprompt.ts`) runs on your computer, with no AI. It looks for a vague word with no file or exact detail, or for several tasks in one prompt, in English and French.
- **Send as is**, or closing the question, sends your prompt unchanged. So does leaving it unanswered for two minutes.
- **Re-prompt it** asks Haiku (the button says about how many tokens). Your prompt is held, and the better one goes into your message box for you to complete and send. If it was several tasks, the first goes there and the others are listed above, with your own words. That next prompt is not asked about.
- **Never asked about:** short answers such as "approved", commands, prompts with images or files, prompts over 2,000 characters, prompts sent while Claude works, and anything you did not send yourself. Closed with **CLOSE**, Token Siege asks nothing.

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
  register.tsx  events: prompts, requests, tool calls, compactions, the strip, /tower, /inventory, /battle-log and the panes
  actions.ts    the panes' buttons: rest, warm up, compact, clear, prepare for attack and the AI read; the Battle log's WHY? and Re-prompt it; the prompt history
  views.tsx     the Tower sheet (framed cards, pixel buttons, Battle plan) and the knocked-out pane
  battle-log.tsx  the Battle log: a card per blow, its details, WHY? and Re-prompt it
  background.ts  the background tasks at work: their starts, their ends, the turn-end check (pure)
  ghost-card.tsx  the Battle log's ghost card, shown while a background task runs
  ghost.ts      the ghost's picture: its idle frames and its float (CSS)
  ghost-art.ts  the ghost's idle sheet as vector paths (generated)
  log-ai.ts     the Battle log's WHY?: its question, estimate and answer (pure)
  reprompt.ts   Re-prompt: the local check for rough prompts, and the question, estimate and answer (pure)
  portrait.ts   a monster's portrait for the Battle log: still (the first frame of its walk sheet), or playing its attack once
  pixel-ui.ts   the pixel font, segmented bars, bevelled buttons and pixel bands (Tower sheet and strip tiles)
  preflight.ts  Prepare for attack: the local Battle plan, the number-only history, the AI read's prompt and estimate (pure)
  towerlog.ts   the Tower sheet's readings as labels: reserve, ward, rot (pure)
  towerlog-art.ts  the Tower sheet's tower picture: the bare tower with its blight
  ward-art.ts   the context blight and cracks (strip and sheet); the old reserve ring and ward oval, now unused
  strip.ts      the two strip layers (plain scenery; battle: tower, blight, reserve and ward bars, the hit) and the hit's keyframes
  scenery.ts    the scenery picture as vector paths (generated)
  tower-art.ts  the tower's five stages as vector paths (generated)
  tower.ts      the tower, its damage stages and ruins
  monsters.ts   which monster deals a hit, by its real tokens
  helpers.ts    the little helpers, one per subagent up to 8, and the "+52 MORE" label
  goblin.ts     the goblin's layer during a blow: walk in, attack, run off (frames stepped by CSS)
  goblin-art.ts the goblin's walk, attack and retreat sheets as vector paths (generated)
  poison-bee.ts the poison bee's layer during a blow: fly in, spray, back away
  poison-bee-art.ts  the poison bee's fly, attack and retreat sheets as vector paths (generated)
  skeleton-warrior.ts      the skeleton warrior's layer during a blow: walk in, cut, run off
  skeleton-warrior-art.ts  its sheets as vector paths (generated)
  spider.ts     the spider's layer during a blow: drop on its thread, strike, climb away
  spider-art.ts the spider's walk and attack sheets as vector paths (generated)
  stone-golem.ts      the stone golem's layer during a blow: climb out of the ground, slam, sink back
  stone-golem-art.ts  its sheets as vector paths (generated)
  skeleton-king.ts      the skeleton king's layer during a blow: out of a portal, beam, into another
  skeleton-king-art.ts  his sheets as vector paths (generated)
  abyssal-horror.ts      the abyssal horror's layer during a blow: nightfall, out of a pool, fire, sink back
  abyssal-horror-art.ts  its sheets as vector paths (generated)
  ui-art.ts     the strip's button icons as vector paths (generated)
  buttons.ts    the top-left button tiles: icon, pixel-font word, colours
  sky.ts        the strip's coordinate space (the old sky overlay is in reference/v1)
  blow.ts       blow timing (pure)
  shield.ts     cache shield steps and warm-up advice (pure)
  rot.ts        context rot stages (pure)
  rate.ts       HP, damage, death, tokens per 1% (pure)
  trail.ts      per-prompt tracking and real/blocked tokens (pure)
  status.ts     the terminal status line (pure)
scripts/
  png-to-vector.mjs  turns a pixel-art PNG into SVG paths (no dependencies)
  build-art.mjs      regenerates hooks/scenery.ts, hooks/tower-art.ts, hooks/goblin-art.ts, hooks/poison-bee-art.ts, hooks/skeleton-warrior-art.ts, hooks/spider-art.ts, hooks/stone-golem-art.ts, hooks/skeleton-king-art.ts, hooks/abyssal-horror-art.ts, hooks/ghost-art.ts and hooks/ui-art.ts from assets/
types/index.d.ts  the state contract
tests/          unit tests for the pure modules, and UI tests through the test kit
reference/v1/   the v1 monsters and panes, not loaded (see REFERENCE.md)
```

```sh
claude plugin validate <folder>
claude plugin test <folder>
node scripts/build-art.mjs   # after changing a picture in assets/
```

**Pictures on the strip:** the app refuses embedded pictures (`data:` URLs, `<image>`), so every picture is drawn as vector paths, and each Svg must stay under 131,072 characters. Every `Svg` also needs a real `alt`: one that is blank (`" "`) counts as missing, and the app silently drops it.

## Notes

- **Readings:** the 5-hour % and the reset time come from the rate-limit headers of the last API response. Off a subscription there is no window: the tower stays whole and the Tower sheet reads `NO READING`.
- **Token totals:** the token figures in the status line are estimates the mod learns from your own prompts. They are not the bill.

MIT licensed.
