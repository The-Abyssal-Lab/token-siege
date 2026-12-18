---
name: token-siege-visual-design
description: Visual design rules for the Token Siege pixel-art tower-defense game. Use whenever designing, restyling or adding visuals in Token Siege — UI, tower status displays (five-hour reserve, cache ward, context integrity), scenery, or monster sprites and animation sheets — so new work keeps the established dark-fantasy pixel-art direction and matches what the code actually tracks. Every UI or design change is shown first as a browser preview of four variants (A–D) for the user to pick from and approve.
---

# Token Siege Visual Design

Help improve the existing Token Siege game while preserving its established art direction, behavior, and architecture. Treat every file under `reference/` as read-only reference material.

## Preview every UI change: four variants, then approval

The user approves every visual change by looking at it, never from a description. For each UI or design change (strip, tower, bars, labels, panes, scenery, art):

1. **Offer four variants, A–D.** Make them genuinely different answers to the request (e.g. subtle / bold / a different colour / a different placement), all within the established visual direction below. Do not edit the game's real code for a variant yet: draw each one in a variants file in your scratchpad.
2. **Build the preview from the real code** with the kit in `.claude/preview/`:
   - `strip-preview.mts` renders the battle strip for four states (healthy, 60% used and rotting, knocked out, resting) as **Now** (the current look) and A–D, each at actual size (800 px), the tower zoomed ×3, and all at a narrow 420 px. A variant is `{ name, note, strip(view, real) }`: `real` is the current `stripSvg`, so a variant can post-process it or draw its own SVG. See the file's header for the format.
   - Run it from the project root:
     `node --import ./.claude/preview/node-hooks.mjs --experimental-strip-types --no-warnings .claude/preview/strip-preview.mts <your-variants.mts>`
   - For art built by `scripts/build-art.mjs` (tower, scenery), copy the current generated file to the scratchpad first, render each variant's settings, and show them side by side the same way.
   - For the Tower sheet, never hand-draw a mockup: run `node .claude/preview/pane-preview.mjs [variant-dir ...]`. It mounts the REAL pane code through the engine's test kit (`pane-dump.test.tsx`, seeded with the reference screenshot's readings) and renders the drawn tree with the desktop's measured sizes, beside `ref-tower-sheet.png`, into `.claude/preview/pane.html`. A variant is a folder holding `NOTE.txt` (one line) and `hooks/` with the files it replaces (e.g. `hooks/views.tsx`). Check "Now" still matches the screenshot before showing variants; when the app changes, ask for a new screenshot and re-measure the constants at the top of `pane-preview.mjs`.
   - What the desktop really draws (seen in the app): text only in the system font, `borderStyle` as a 1 px rounded card, every Button as a native rounded button, and a Button's `label` in place of its children. Pixel-art looks (pixel words, square frames, pixel buttons) have to be pictures (`Svg`); a pressable pixel button is an `Svg` with a blank `plain` Button laid over it, as the strip's CLOSE / TOWER tiles do (plugin/hooks/buttons.ts).
   - For the knocked-out pane, write a small HTML mockup into `.claude/preview/preview.html` with the four variants, and say plainly that it is a mockup, not the app's own rendering. Size it the way the app does (see "Pane sizes are cells" below), with `.claude/preview/pane-units.mjs`.
3. **Open it in the browser pane**: start the `design-preview` server from `.claude/launch.json` (it serves `.claude/preview/` on port 4931), reload, and take a screenshot. Check it yourself first: readable at actual size, nothing overlapping, and the rules under "Review before delivery".
4. **Ask the user to pick** with one question: options A, B, C and D (each with its one-line note), plus "none of these" through Other. Wait for the answer.
5. **Only then change the real code** to the chosen variant, rebuild generated art if needed, render the preview again with the result as **Now**, and ask for approval.
6. **If the user refuses** or asks for changes, redo the step: new or adjusted variants, a new preview, and ask again. Never move on to the next step without approval.

When the change has only one sensible form (e.g. removing something the user named), skip the variants but still show a before/after preview and wait for approval.

### Pane sizes are cells, not pixels

In the app, every plain number on a pane's `Box` (`width`, `minWidth`, `height`, `gap`, `padding`, `margin`) counts **character cells**, on every surface, the desktop included. Only an `Svg`'s own `width` and `height` props are CSS pixels. Getting this wrong once made an approved Tower sheet render completely differently: `minWidth={220}` meant 220 cells (about 1,700 px), so the cards never fit beside the tower; `height={1}` drew a full text row as a "1 px" rule; bars without an `Svg` height grew tall on a wide pane.

- Size pane boxes in cells (about 8 px across, 20 px down on the desktop) or with the step names (`xs`…`xl`). Never write pixel values on a `Box`.
- Draw thin lines (rules, edges) and bars as an `Svg` with an explicit pixel `height`, not as a `Box` with a `height`.
- In a pane mockup, convert every `Box` number with `across()` / `down()` from `.claude/preview/pane-units.mjs`, never as pixels.
- A pane mockup is still an approximation. After building a pane change, ask the user for a screenshot of the real pane before calling it done, and update `pane-units.mjs` with what the screenshot measures.

### Pane conventions (the Tower sheet is the model)

Every pane (Tower, Inventory, and any drawer or new tab) looks like the Tower sheet. Reuse its helpers in `plugin/hooks/views.tsx`; do not invent a second style.

- **Pane:** `PANE_BG` on the root Box, `padding="xl"`, `gap="xl"` between blocks.
- **Pane title:** `Word(ui, 'title', 'NAME', GOLD, TITLE_DOT, TITLE_SHADOW)`: the pixel font, gold, 4 px dots, violet shadow. Text in the terminal.
- **Cards:** always `Frame()`: square nested bands `INK` → `#7544a8` → `#291b45` around a `CARD` (`#19213b`) fill. No other frame style (no stone, no `borderStyle`, which the app draws rounded).
- **Words in the pixel font:** names, labels and section heads use `Word()`; long sentences stay system-font text (`Line()`), to stay readable.
- **Buttons:** `PixelButton()` (a picture with a blank `plain` Button over it). A pressable card or slot uses the same overlay.
- **Spacing:** leave visible space between neighbouring cards or slots (`gap="md"` or more), and between sections (`gap="xl"`).
- **Content must fit its box:** a fixed-width Box must be at least as wide as what it holds (pictures plus every padding and frame band). Content wider than its Box spills into the gap, and neighbours look glued together. Add it up in px, then convert to cells (8 px across).
- **Rules (thin lines):** a stretched `band()` Svg drawn alone in its own row, as the Tower card's `Rule()`.
- **Every `Svg` gets a non-empty `alt`** (e.g. "Divider", "MINE gem"). An Inventory rule and gem with `alt=""` (the rule also height-only inside a `flexGrow` Box of a row) did not draw in the app.
- **Status words:** a clear label (Healthy, Needs attention, Risk, Unknown…) always comes with the findings that support it, never alone.

## Before designing or editing

1. Inspect the existing implementation and relevant assets. Identify the game engine, UI layout, asset-loading approach, and any existing visual conventions before proposing changes.
2. Check how each displayed value is calculated and updated in code. Do not invent metrics, timers, reset behavior, or cache guarantees.
3. Keep changes incremental. Do not remove or replace existing features without explicit direction.
4. If asked to implement, connect the design to the game's existing systems. Do not rebuild the game or introduce a new framework for a visual change.

## Established visual direction

Token Siege is a dark-fantasy pixel-art tower defense game.

- Use deep navy, dark blue, midnight purple, violet, and pink for the environment. Key colors include `#101426`, `#19213B`, `#291B45`, `#44245F`, `#7544A8`, `#A45DE0`, `#D65CA9`, and `#F18ACB`.
- Keep shapes crisp, silhouettes readable, and shading controlled. Avoid blur, anti-aliased pixel edges, noisy textures, excessive gradients, photorealism, and generic fantasy UI decoration.
- The tower belongs on the right. Enemies normally approach left to right. Preserve the existing perspective and scale.
- Use labels and shapes as well as color to communicate status. Keep text legible at the game's actual display size.
- Make new visuals feel like part of the existing game rather than a separate theme.

## Tower status meanings

Keep these three concepts visually and semantically separate:

- **Five-hour reserve:** The remaining token allowance in the five-hour window. State that it is remaining, for example "88% left." Do not present token usage as damage taken or imply that the percentage is tower health in the game logic.
- **Cache ward:** Whether a relevant prompt prefix is warm or cold, according to the game's actual cache state. Use a shield or ward motif and an explicit `WARM` or `COLD` label. Do not promise a cache lifetime or benefit that the implementation does not guarantee.
- **Context integrity:** Context fullness, compaction, or degradation, according to the actual data available. Keep it separate from the five-hour reserve. Use clear labels such as `CLEAR`, `FRAYING`, or `ROTTING` only if they match the game's states; pair them with the underlying value when available.

Use restrained visual cues: reserve can drain, a warm ward can glow, and context corruption can creep across the tower. Avoid making all three appear to be the same kind of damage.

## Pixel-art asset rules

Follow the project's existing naming and asset conventions. When creating a standard monster asset, use the project's specified dimensions and workflow:

- **Static sprite:** 128 × 128 PNG, transparent background, one complete character.
- **Animation sheet:** 512 × 256 PNG, transparent background, exactly 8 frames in a 4-column by 2-row grid. Each frame is 128 × 128 with no spacing.
- Preserve the approved static design across animations. Face approaching monsters toward the tower.
- For a new monster, create the static sprite first and wait for approval before creating walk, attack, and retreat sheets, in that order. Do not create unrequested animation types.
- Use nearest-neighbor scaling. Check dimensions, transparency, frame order, clipping, and orientation before delivery.

## Review before delivery

For visual work, inspect the rendered result at its intended size. Check that:

- The tower and incoming enemies remain readable in the scene.
- Each status has one clear meaning and is distinguishable without color alone.
- Labels match the underlying implementation and are easy to scan.
- Pixel edges, scale, palette, and silhouettes fit the established style.
- Changes preserve existing functionality and architecture.

Summarize what changed, where it appears, and any assumptions about status meanings. If code was changed, describe how it was checked. Do not claim to have tested or verified something you did not actually inspect.
