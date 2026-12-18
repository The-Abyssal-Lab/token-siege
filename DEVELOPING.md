# Developing Token Siege

Notes for anyone working on the code. For what the game does, see the [README](plugin/README.md); for every button and threshold, see the [Guide](plugin/docs/GUIDE.md).

The plugin itself is the `plugin/` folder: that is what installs and what goes to the plugin directory. Everything else here (`scripts/`, `reference/`, `docs/strip.svg`, the design skill in `.claude/skills/`, this file) is for working on it and never ships.

## Run, test and build

Load your working copy with `claude --plugin-dir plugin`, or, for every session, name the full path of `plugin/` in `CLAUDE_CODE_PLUGIN_DIRS` in the `env` block of your Claude Code settings. In an interactive session the folder is watched, so saving a file reloads the mod.

```sh
claude plugin validate plugin
claude plugin test plugin
node scripts/build-art.mjs   # after changing a picture in plugin/assets/
```

## Files

```
hooks/
  register.tsx  every hook and every call on $: events (prompts, requests, tool calls, compactions), the strip, /tower, /inventory, /battle-log, /chronicle, the panes and their buttons (rest, warm up, compact, clear, prepare for attack and the AI read; the Battle log's WHY?, Re-prompt it and Find my patterns; the prompt history), and the Inventory's file reads. The directory asks that $ only goes to functions in this file, so the other files stay pure
  views.tsx     the Tower sheet (framed cards, pixel buttons, Battle plan) and the knocked-out pane
  battle-log.tsx  the Battle log: Your habits, a card per blow, its details, WHY? and Re-prompt it
  background.ts  the background tasks at work: their starts, their ends, the turn-end check (pure)
  ghost-card.tsx  the Battle log's ghost card, shown while a background task runs
  ghost.ts      the ghost's picture: its idle frames and its float (CSS)
  ghost-art.ts  the ghost's idle sheet as vector paths (generated)
  log-ai.ts     the Battle log's WHY?: its question, estimate and answer (pure)
  log-patterns.ts  the Battle log's Find my patterns: its question, estimate and answer, shares worked out locally (pure)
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
  status.ts     the terminal status line, adaptive: quiet while all is well, loud when the tower will fall (pure)
  forecast.ts   the knockout forecast at the window's pace, and the weekly siege (pure)
  chronicle.ts  the Chronicle's daily totals (8 weeks, in $.store) and its view: weeks, projects, models, habits (pure)
  chronicle-pane.tsx  the Chronicle pane: stat cards, 14-day chart, shares, habits, achievements
  achievements.ts  the four achievements, how they are earned, and the tower upgrades they draw (pure)
  waves.ts      blows less than 10 min apart as waves, for the Battle log's combo rows (pure)
  advice.ts     the Battle plan's Tools, Model and Helpers lines, from the context breakdown and the history (pure)
  sound.ts      the opt-in hit sounds: which clip for which hit, and when it plays (pure)
scripts/
  png-to-vector.mjs  turns a pixel-art PNG into SVG paths (no dependencies)
  build-art.mjs      regenerates hooks/scenery.ts, hooks/tower-art.ts, hooks/goblin-art.ts, hooks/poison-bee-art.ts, hooks/skeleton-warrior-art.ts, hooks/spider-art.ts, hooks/stone-golem-art.ts, hooks/skeleton-king-art.ts, hooks/abyssal-horror-art.ts, hooks/ghost-art.ts and hooks/ui-art.ts from assets/
types/index.d.ts  the state contract
assets/sounds/  the three hit sounds (8-bit WAVs, made by a script, not samples)
tests/          unit tests for the pure modules, and UI tests through the test kit
reference/v1/   the v1 monsters and panes, not loaded (see REFERENCE.md)
```

The paths in this map are inside `plugin/`, except `scripts/` and `reference/`.

## Pictures on the strip

The app refuses embedded pictures (`data:` URLs, `<image>`), so every picture is drawn as vector paths, and each Svg must stay under 131,072 characters. Every `Svg` also needs a real `alt`: one that is blank (`" "`) counts as missing, and the app silently drops it.

The strip is two stacked pixel-art SVGs above the message box, and a third over them while a hit plays:

- **Scenery (behind):** drawn from `assets/scenery.png` (600 × 128) as 300 × 64 art pixels in 24 colours, in `hooks/scenery.ts`. It is built once and never redrawn, and no state changes it: no tint, mist, crack or lightning over it.
- **Battle (in front, see-through):** the tower (one of five pictures, `assets/tower_stage_1.png` to `tower_stage_5.png`, in `hooks/tower-art.ts`) with its blight, and the two bars. The bars are drawn by `hooks/strip.ts`; the blight by `hooks/ward-art.ts`, the same way on the strip and in the Tower sheet.
- **Monster (during a hit only):** on a layer of its own, since a monster's sheets would not fit the battle layer. The bars, the banner, and the hit's flash and numbers go over it, so no monster hides a reading. Between hits there is no such layer.
- **Button tiles:** icons from `assets/ui/` with their words drawn as pixels by `hooks/buttons.ts`, since the app's text has no pixel font.

### Monster art

Monster art lives in `assets/<monster>/` as `static/`, `walk/` (or `fly/`), `attack/` and `retreat/` (128 × 128 frames; sheets are 512 × 256, 8 frames, 4 × 2).

- **Goblin:** each 128 px frame is drawn at **16 art pixels** (an even ÷8), half an art pixel per cell, the tower's detail, so it stands about 15 art px tall beside the 54 px tower. 16 colours per sheet (89k characters), in `hooks/goblin-art.ts`, animated by `hooks/goblin.ts`. It attacks with its frame's left edge at **art x 261**, right at the tower (box at x 270): its fist reaches the tower and the swoosh cuts about 4 px into the base. In the attack sheet the back foot is locked at x 3 of the frame, but in the walk's first frame it is at x 20, so a walk that ends in frame 1 should stop its frame at about x 259 to keep the back foot from jumping. Its retreat sheet faces left, away from the tower.
- **Poison bee:** frames drawn at **20 art pixels**, in 48 colours shared by its sheets so no part changes colour between them, its venom, stripes and eyes brightened to show against the night (75k characters), in `hooks/poison-bee-art.ts`, animated by `hooks/poison-bee.ts`. Its body is on the same spot of the frame in all three sheets (about x 63, y 66), so it never jumps between them. Its retreat sheet faces right, so it backs away from the tower, and it shrinks over the 8 frames, so it plays once instead of looping.
- **Skeleton warrior:** about 1.35 times the goblin's height, at 40 cells a frame, in 13 colours picked by hand: its cloak, eyes and slash are brighter purples than in the pictures (86k characters). Its retreat picture faces the tower, so the build turns it to run off left. In `hooks/skeleton-warrior-art.ts`, animated by `hooks/skeleton-warrior.ts`.
- **Spider:** a frame 37 art px across at 64 cells, twice the goblin's cells, in 10 colours picked by hand: a brighter violet shell and hotter red marks than in the pictures (96k characters). It has no retreat picture: the game plays the walk backwards, and the room saved goes to the detail. In `hooks/spider-art.ts`, animated by `hooks/spider.ts`.
- **Stone golem:** a frame 43 art px across at 64 cells, in 10 colours picked by hand: paler stone and brighter blue runes than in the pictures. It has too many small shades for the other monsters' rectangles, so it is drawn as rows of lines instead (`toRuns` in `scripts/png-to-vector.mjs`), the same cells in about a third of the characters (116k). With 8 helpers and their label its layer is 125k, close to the limit: there is little room left to add to it. In `hooks/stone-golem-art.ts`, animated by `hooks/stone-golem.ts`.
- **Skeleton king:** a frame 48 art px across at 64 cells, as rows of lines like the golem (106k characters), in 17 colours picked by hand: his armour and cape are nearly the night's own colours in the pictures, so both are brighter. A frame is too narrow for his beam, so the sheet holds its start and the game draws the rest, with the burst on the tower and the portals. With 8 helpers and their label his layer is 120k. In `hooks/skeleton-king-art.ts`, animated by `hooks/skeleton-king.ts`.
- **Abyssal horror:** a frame 52 art px across at 60 cells, the biggest monster, as rows of lines like the golem (109k characters), in 16 colours picked by hand: it is nearly black in the pictures, so its hide, tentacles and fire are brighter. To fit, stray single cells take the shade beside them, and the breath it holds for two attack frames is in the sheet once. The game draws the night, the pools, the loose tentacles and the fire's way to the tower. With 8 helpers and their label its layer is 127k, the closest of all to the limit. In `hooks/abyssal-horror-art.ts`, animated by `hooks/abyssal-horror.ts`.
- **Ghost** (Battle log): drawn from `assets/ghost/idle/` at one pixel per cell in 14 colours plus the eyes' glow; the hood, claws and chest are in it once and only the flames have 8 frames, so it fits one Svg (124k characters).

### Add a monster

Its pictures in `assets/`, a line in `MONSTERS` in `scripts/build-art.mjs`, its layer in `hooks/`, and a line with the smallest hit it deals in `hooks/monsters.ts`.

## The hit's choreography

Every blow runs on the same 5 s clock (`hooks/blow.ts`, sheets at 10 FPS). The hit lands **2.95 s in**, at the end of the attack phase: 350 ms into the attack sheet, on frame 4.

- **Goblin:** fades in on the plain at art x 179 and walks three strides to the tower (2.6 s), stops at x 259 and steps to x 261, plays its whole attack sheet from the wind-up (0.8 s), then runs off left for two strides, 70 px, fading out (1.6 s).
- **Poison bee:** fades in high over the plain and weaves across the sky to the upper tower (2.6 s, its wings at 20 FPS), holds still for its whole attack sheet (0.8 s), then backs away up and left, still facing the tower, shrinking and fading (1.6 s).
- **Skeleton warrior:** fades in on the plain at art x 181 and walks to x 254 (2.6 s), raises its sword and cuts (0.8 s), then turns and runs off left, 70 px, fading out (1.6 s).
- **Spider:** drops from the sky on a web thread at art x 206 and bounces once (0.95 s), walks to x 240 (until 2.6 s), strikes (0.8 s), backs up to x 224, and climbs its thread out of sight (the last second). Its helpers drop and climb on threads of their own.
- **Stone golem:** the ground breaks open at art x 198 and it climbs out (1.1 s), walks to x 238 (until 2.6 s), slams its fists down (0.8 s), backs away to x 224 with its eyes on the tower (0.75 s), and sinks back into the earth. Its helpers climb out of holes of their own.
- **Skeleton king:** a portal opens at the left and he steps out (1 s), walks to art x 194, well short of the tower (until 2.6 s), fires a beam across the plain (0.8 s), then leaves through a second portal (gone by 4.6 s). His helpers have portals of their own, and stand between him and the tower; each one's beam is as long as it needs to be to reach it.
- **Abyssal horror:** night falls over the plain and the tower (the bars and numbers stay bright), a black pool opens at art x 199 between swaying tentacles, and it rises from it (1.25 s). It steps up to x 206 (until 2.6 s) while more tentacles seize the tower, breathes fire onto it (0.8 s), and sinks into the pool again (gone by 4.7 s), and the night lifts. Its helpers have pools and fire of their own, in a slanted line so no fire hides the ones in front.

**Helpers** (`hooks/helpers.ts`) follow the big one in, each striking a few hundredths of a second after the one before.

## Panes

- **Tower sheet:** the title, card names, words, bars and buttons are pixel pictures from `hooks/pixel-ui.ts`, in the same 5-pixel font as the strip's tiles. Each card is a square frame of three bands (ink, violet, deep purple), made of nested Boxes because the app draws a `borderStyle` as a rounded card. Each button is a bevelled picture with an invisible Button laid over it, since a Button holds only system text. Longer sentences stay in the system font so they stay readable.
- **Battle log ghost:** it uses no AI and no timer. `hooks/background.ts` reads a task's start from the tool's result and its end from the engine's notice, and at the end of each main turn the engine's own list sets it straight (a task stopped by hand with no notice leaves then). Closed, Token Siege tracks none; opened again, it catches up at the end of the next turn.
- **Re-prompt check:** `roughOf` in `hooks/reprompt.ts`, local, English and French.
- **Chronicle:** `finalize` adds each blow to the day (`addBlow`) and judges the achievements (`earn`); `noteWindowLow` follows the 5-hour window's lowest point and awards HELD THE LINE once its reset has passed. Writes go through `changeChronicle`, which skips the store when nothing changed.
- **Sounds:** `$.audio.play({ asset })` at `HIT_AT_MS`, only when `isSoundOn`; the engine plays assets with `afplay` on macOS, and a Windows or Linux terminal has no player.

## History

The v1 monsters, the Bestiary, the v1 Tower pane and the v1 Battle log were taken out to make room for the current ones. Their code, with an index of where each piece of logic lives, is kept in [`reference/v1`](reference/v1/REFERENCE.md).
