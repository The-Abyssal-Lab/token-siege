# Token Siege: Player's Guide

Everything the game shows and every button it has. For the short version, see the [README](../README.md).

- [The battle strip](#the-battle-strip)
- [The Tower sheet](#the-tower-sheet)
- [The Inventory](#the-inventory)
- [The Battle log](#the-battle-log)
- [The Chronicle](#the-chronicle)
- [Achievements and tower upgrades](#achievements-and-tower-upgrades)
- [The hit](#the-hit)
- [Tower damage and death](#tower-damage-and-death)
- [Context rot](#context-rot)
- [Skills](#skills)
- [Re-prompt before a prompt goes](#re-prompt-before-a-prompt-goes)
- [Where the numbers come from](#where-the-numbers-come-from)

## The battle strip

A pixel-art scene above the message box (desktop app, mobile, VS Code): a purple night with twin moons, ruined arches and a cracked stone plain, and your tower on the right. The mod styles only its own strip and panes; it never changes the app's theme.

- **5-hour reserve** (top bar): a pink bar for the share of your 5-hour window left, with its word: `68% LEFT`, or `NO READING` (and an empty bar) before the first reading. The tower's damage stage follows it too.
- **Weekly siege** (gold, left of the reserve bar): `WEEK 41%`, the share of your 7-day limit left, once Claude Code reports it.
- **Forecast banner:** `TOWER FALLS IN ~40M`, *at this window's pace*, when your pace so far would empty the window before it resets. Pink, red under 30 min. It needs 15 min and 2% of the window spent before it judges, and it goes away once your pace would hold.
- **Tower upgrades:** the achievements you earned stand by the tower: two torches, a ward stone and a stone wall (see [Achievements](#achievements-and-tower-upgrades)).
- **Cache ward** (thin bar under it): a cyan bar. Each request that touches the prompt cache fills it for the cache's lifetime, 5 min or 1 h. While warm it drains in 20 steps and reads `WARD WARM`; when the cache busts it is empty and reads `WARD COLD`.
- **Context blight** (on the tower): a dark blight creeping up the tower's stones, as high as the context is full, with a crack per compaction. Once the context is rotten it turns toxic green, so the worst stage reads at a glance.
- **Monsters** appear only while a hit plays. The bars and numbers always stay on top, so no monster hides a reading.
- **Buttons** (top-left corner):
  - **CLOSE** (crossed swords): closes the strip for the session and leaves an **⚔️ Open Token Siege** button.
  - **TOWER**: opens or closes the [Tower sheet](#the-tower-sheet).
  - **ITEMS**: opens or closes the [Inventory](#the-inventory).
  - **LOG**: opens or closes the [Battle log](#the-battle-log).
  - **BOOK**: opens or closes the [Chronicle](#the-chronicle).

**In the terminal** there is no strip. The status line carries it, quiet while all is well and loud when the tower will fall:

- `♥ 62% · 🛡 warm · week 72%`: the window left, the cache, the week left.
- `⚠ TOWER FALLS IN ~40M · 38% left · reset 16:30 · week 41%`: at this window's pace it falls before the reset.
- `💥 KNOCKED OUT · refills 16:30` (and `🪦 RESTING` while you rest).

## The Tower sheet

Open it with **TOWER** or `/tower` (the terminal too). The tower stands on the left, with the context blight on its stones; the three readings are on the right as cards. On a narrow pane the cards wrap under the tower. In the terminal the whole sheet is text.

| Card | Word | Bar | What it means |
|---|---|---|---|
| **5-HOUR RESERVE** | `68% LEFT` (`NO READING` before the first); amber under 50%, red under 25% | pink, for the share left | the 5-hour token allowance left; drains with each prompt, refills at the reset |
| **CACHE WARD** | `WARM` or `COLD` | cyan, for the steps left of 20 | the prompt cache; while warm, cache reads cost far less |
| **CONTEXT ROT** | `CLEAR`, `FRAYING`, `ROTTING`, `ROTTEN` | none, so it never reads as health; it shows as the blight | how degraded the context is (fullness and compactions) |

Every state has its word, so none rests on colour alone.

The reserve card also looks ahead: *At this pace: falls in ~40m (15:50), before the reset* or *holds until the reset, ~12% to spare*, and *Weekly siege: 41% left, refills Fri 10:00*.

**Sound off / Sound on** (by the title) turns the hit sounds on and off; see [The hit](#the-hit). They start off, and the choice is kept across sessions.

### Buttons

- **CACHE WARD: Warm up**, beside the verdict on doing it now:
  - `WORTH IT`: the cache is warm, in its last stretch (the last 2 min of a 5-min cache, the last 10 of a 1-hour one), and the context is 5k tokens or more. A warm-up costs ~100 tokens; letting the cache go cold means rewriting the whole context to it on the next prompt.
  - `NOT YET`: the cache still has longer than that.
  - `NOT WORTH IT`: the cache is already cold, or the context is too small for a rewrite to matter.

  Warm up sends a tiny prompt (`reply with only ok`), which shows in the conversation and is a small hit on the tower. On a cold cache it sends nothing.
- **CONTEXT ROT: Compact** (Claude's `/compact`) and **Clear** (Claude's `/clear`). The card suggests one once the context rots: `SUGGESTED: COMPACT`, or `SUGGESTED: CLEAR` when it is rotten after two compactions (rotting after four). Clear asks first: it wipes the conversation and can't be undone.

While Claude is working the buttons are dim, and a press waits and says so.

### Prepare for attack

**Prepare for attack** makes a **Battle plan**: short advice before your next prompt, made **locally** from what the game already tracks. It uses no AI and spends no tokens.

- **Context:** how full it is, with what to do (narrow the files in scope, Compact). A fresh session (`/clear`) is suggested only when compactions stopped helping.
- **Cache:** once the game has seen the cache. Warm: a prompt now *may* reuse it. Cold, over a big context: the next prompt will likely write it again. It never promises a saving.
- **Pattern:** over your last prompts (up to 30, kept across sessions), the ones that cost over 3× your usual, and the one habit most of them share (15+ file reads, subagents, big skills, a 100k+ context, short open-ended prompts), with one thing to try. It shows the sample (`6 of 24`) and calls it a hint, not proof; under 5 prompts it says it is too early.
- **Reserve:** only under 25% left.
- **Tools:** how much of your context the MCP tools carry before you type a word, read from Claude Code's context breakdown. Watch at 15%, problem at 30% (and at least 5k tokens), with the heaviest server and a pointer to `/mcp`.
- **Model:** on Opus or Fable, when your last 10 prompts were small (usual under 40k, 5 prompts at least), it suggests `/model sonnet` for quick asks. It never says a model is wrong for you.
- **Helpers:** among your last prompts with subagents, the ones where the subagents cost more than the main answer. Watch from 1, problem from 3.

The history keeps numbers only (tokens, prompt length, files read, subagents and what they cost, skill size, context at start), never a prompt's text.

**Deeper read with AI** (optional) asks Haiku for one pattern the numbers support. The first press sends nothing: it tells you it uses AI, about how many tokens it will take (~2k), and that it sends the numbers and the plan, never your prompts. **Run it** then runs it, and the answer shows the tokens it really used.

## The Inventory

Open it with **ITEMS** or `/inventory` (the terminal too). It lists the skills this project can load, as cards: your own (**MINE**) and this project's (**PROJECT**). Built-in skills and other plugins' are left out. Press a card for a read-only check of that skill, made locally with no AI and no tokens, with tips to improve it. **More tips with Haiku** is optional: its button shows about what it costs, and one press asks Haiku for up to five more tips (an answer of up to about 2k tokens). It sends the SKILL.md, the project's name and its top-level file list, nothing else. Every tip has a **Copy** button that copies its sentence as plain text.

## The Battle log

Open it with **LOG** or `/battle-log` (the terminal too). The last 10 blows on your tower, newest first, under the session's totals (prompts, real tokens, tokens blocked). `/clear` empties it.

**Your habits** (on top, from 2 blows on): **FIND MY PATTERNS** asks Haiku which habits repeat in the prompts listed and cost you tokens, the costliest first. Each one shows its share of those prompts' real tokens, how many prompts it covers with the costliest as an example, what you do, and what to **TRY** instead; then the one change to **START WITH**. It sends the start of each listed prompt (up to 120 characters), its tokens and what it did, not the conversation. A habit needs two prompts, so one costly prompt alone is not reported. The answer is kept until `/clear`; when newer blows come in, **CHECK AGAIN** asks about the new list. The `token-siege-identify-prompt-pattern` skill does the same over your whole project's sessions, with more detail.

**Waves:** blows sent less than 10 min apart are one wave. Above a wave of 2 or more, a **COMBO X3** row gives its size, how long it lasted and its tokens in all, so a burst of small prompts reads as the one big cost it was.

Each blow is a card: the monster that dealt it, when, the start of the prompt, how long Claude took to answer, the real tokens it took and the tokens the cache blocked. The newest monster attacks once when the log opens or a new blow lands; then it stands still, so the log costs no CPU while open.

- **WHY?** opens what the prompt did, in plain words: steps (requests to the model), subagents, commands, file reads, edits, searches, web, browser, questions and chores; and under **SKILLS**, the ones Claude loaded (**INSPECT** opens that skill in the Inventory). Tracked locally, no tokens.
- **WHY? ASK HAIKU** adds an everyday analogy, what made the prompt cost that much, and one tip. It sends the start of the prompt (up to 120 characters), its tokens, tools and skills.
- **RE-PROMPT IT** shows a better version of the prompt to copy, one per task when it mixed unrelated ones, or "Already good". It sends the whole prompt and the tools it used, but not the conversation, so a fact it can't know is left as a blank such as `[which file?]`. Not shown on commands or prompts over 2,000 characters.

The Haiku buttons ask at once and say about how many tokens they take. The answer is kept until `/clear`: showing it again is free.

**The ghost** appears only while something runs in the background: a command, a subagent, a monitor or a workflow Claude started and did not wait for. Its card names up to 4 of them, each with its kind and start time.

## The Chronicle

Open it with **BOOK** on the strip or `/chronicle`. Your play over the last 8 weeks, from daily totals kept on your computer:

- **THIS WEEK:** your last 7 days' real tokens and prompts, against the 7 before (`-18% vs last week`).
- **SHIELD SAVED:** the tokens the cache blocked this week, and the share of reads that came from it.
- **HEAVIEST** day and **KNOCKOUTS** this week.
- **LAST 14 DAYS:** one bar per day.
- **BY PROJECT** and **BY MODEL:** where the week's tokens went, the top 3 of each, the rest as *others*. A project is its folder's name.
- **HABITS: LAST 7 DAYS VS THE 7 BEFORE:** how often you sent many tasks in one, vague asks, and prompts over 100k (`6 TO 2`), counted by the same local check as Re-prompt.

It stores one line per day (tokens, blocked tokens, prompts, the habit counts, the monsters, and the project and model names), never a prompt's text. Days older than 8 weeks drop off.

## Achievements and tower upgrades

The Chronicle's **ACHIEVEMENTS** card shows four shields. Each one you earn adds its upgrade to the tower on the strip, for good:

| Achievement | How to earn it | Upgrade |
|---|---|---|
| **HELD THE LINE** | a whole 5-hour window that never fell under 30% | the left torch |
| **CACHE MASTER** | a day of 5+ prompts with 80% of reads from cache | the ward stone |
| **LEAN WEEK** | 7 days of 5+ prompts with 20% fewer tokens than the 7 before | the stone wall |
| **NO HORRORS** | 3 days of prompts in a row without an abyssal horror | the right torch |

A toast says when you earn one. The **NO HORRORS** streak shows how far along you are.

## The hit

- **When:** once a prompt is done, subagents included.
- **How big:** the prompt's **real tokens**: uncached input + output + cache writes. Cache reads are **blocked by the shield** and don't count.
- **Who deals it:**

  | Monster | Real tokens |
  |---|---|
  | Goblin | under 20k |
  | Poison bee | 20k – 40k |
  | Skeleton warrior | 40k – 60k |
  | Spider | 60k – 80k |
  | Stone golem | 80k – 100k |
  | Skeleton king | 100k – 200k |
  | Abyssal horror | 200k and up |

- **Subagents bring helpers:** one little monster of the same kind per subagent, up to 8, striking together with the big one. Past 8, a label gives the rest (`+52 MORE`). Helpers add no damage.
- **On impact:** `-120k` floats up from the tower, the tower flashes red, and the blocked part rises in blue (`🛡 1.8M`). Then a toast gives the real and blocked tokens.
- **Sound** (off unless turned on in the Tower sheet): an 8-bit blip as the strike lands, one for goblin to spider, a heavier one for the golem and the king, and a crunch for the abyssal horror. A terminal on Windows or Linux has no player and stays silent.
- **Reduced motion:** with your system's reduced-motion setting on, the numbers show without moving and the monster stays still.

## Tower damage and death

| Window used | The tower |
|---|---|
| 0–20% (and before the first reading) | stage 1: whole, both windows lit |
| 20–40% | stage 2: cracked, worn spire |
| 40–60% | stage 3: one window lit, rubble at the foot |
| 60–80% | stage 4: the spire torn off |
| 80–100% | stage 5: a broken stump |

**At 0 HP** a **KNOCKED OUT** banner shows and a pane opens. You can keep prompting, or:

- **🪦 Rest:** the tower falls to smoking ruins, with **YOU DIED** and the respawn time. Until the window resets, every prompt you type is held with a message. Slash commands, notifications and scheduled tasks still run.

## Context rot

Context rot shows on the tower only.

| Stage | Context used | Word | The blight |
|---|---|---|---|
| fresh | under 25% | `CLEAR` | faint |
| hazy | under 50% | `FRAYING` | denser |
| rotting | under 75% | `ROTTING` | mostly opaque |
| rotten | 75% or more | `ROTTEN` | mostly opaque, toxic green |

- The blight climbs as high as the context is full, whatever the stage.
- **Compactions** hold the stage up until `/clear`: 2 compactions keep it at least hazy, 4 keep it at least rotting.
- **Cracks:** each compaction cracks the tower's stones, up to 4.

## Skills

### Find your costly prompt habits

`token-siege-identify-prompt-pattern` reads your latest prompts, finds the habits that cost you tokens, and shows a cheaper way to ask. Ask Claude *"which of my prompts waste tokens?"*, or type:

```
/token-siege:token-siege-identify-prompt-pattern
```

- **What it looks at:** your latest 30 prompts over all sessions of the current project. Ask for another number, one session, or all projects.
- **What you get:** up to three habits, the most expensive first, each with your own prompts as examples and a better version. What Claude itself wasted is listed apart.
- **The cost** weighs each kind of token by its usual price, to compare prompts. It is not money and not a share of your 5-hour window.
- **Unlike the Battle plan's Pattern tile**, this uses Claude: the start of each prompt (up to 280 characters) goes into the conversation, and the run costs tokens like any other prompt.

It needs Node. Its script only reads the transcripts Claude Code keeps on your computer.

### Sharpen a prompt before you send it

`token-siege-reprompt` turns a rough prompt into one that takes fewer requests and corrections. It only rewrites: you copy the result and send it yourself.

```
/token-siege:token-siege-reprompt the spider looks weird fix it
```

- **What you get:** a better prompt, one per task if you mixed unrelated ones, or *"Already good, send it as it is."* Facts it can't know are left as blanks, such as `[which file?]`.
- **New sessions:** it tells you when a prompt would be cheaper in a new session.
- **Worth it for** big or vague requests, best early in a session. **Not for** short follow-ups: the run costs tokens like any other prompt.
- **It runs only when you type it**, and it opens no files.

## Re-prompt before a prompt goes

When you send a rough prompt, Claude's own question box asks if you want to re-prompt it first.

- **Asking and refusing cost no tokens.** The check runs on your computer, with no AI. It looks for a vague word with no file or exact detail, or several tasks in one prompt, in English and French.
- **Send as is**, closing the question, or leaving it for two minutes sends your prompt unchanged.
- **Re-prompt it** asks Haiku (the button says about how many tokens). The better prompt goes into your message box for you to complete and send. If it was several tasks, the first goes there and the others are listed above.
- **Never asked about:** short answers such as "approved", commands, prompts with images or files, prompts over 2,000 characters, prompts sent while Claude works, and anything you did not send yourself. With the strip closed, Token Siege asks nothing.

## Where the numbers come from

- **HP = 100 − the 5-hour window's %** (subscription plans). The % and the reset time come from the rate-limit headers of the last API response. Off a subscription there is no window: the tower stays whole and the sheet reads `NO READING`.
- **Token totals** in the status line are estimates the mod learns from your own prompts. They are not the bill.
- **The forecast** is the window's average pace so far: the % used divided by the time since the window opened (its reset minus 5 h). A burst early on can make it look worse than it will be, so it waits for 15 min and 2% first and always says *at this pace*.
- **The week** is the 7-day limit's % from the same headers, when your plan has one.
