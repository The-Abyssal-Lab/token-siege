# Token Siege v1: reference copy

A snapshot of the plugin on 2026-11-30, taken before the monsters and the
Tower, Battle log and Bestiary panes were removed from the live code. It is
**not loaded and not typechecked**: only `hooks/register.tsx` at the plugin
root loads, and the typecheck covers `hooks/`, `types/` and `tests/` at the
root alone. `hooks/hooks.json` is renamed `hooks.json.ref` here for the same
reason, and the tests are renamed `*.tests-ref.ts(x)` so `claude plugin test`
does not run them.

Left out: `hooks/scenery.ts` and `hooks/tower-art.ts`, the generated art. They
are the same as the live ones and `scripts/build-art.mjs` rebuilds them.

## Where the logic is

| What | File | Key exports |
|---|---|---|
| Monster roster: names, emoji, token thresholds, attack kinds, ranged or melee | `hooks/monsters.ts` | `MONSTERS`, `pickMonster(real)`, `monsterById`, `tokenRange` |
| Monster pixel sprites (grids to SVG rects), armored variants, pane icons | `hooks/pixels.ts` | `monsterSvg(id, isArmored)`, `monsterIcon`, `gridToSvg`, `spriteSize` |
| A blow's timing: six phases (spawn, approach, wind-up, attack, impact, retreat) | `hooks/blow.ts` | `PHASES`, `BLOW_MS`, `phaseAt`, `pct`, `isBlowRunning` |
| The blow on the strip: monster walk, attack per kind (darts, fire, shards, bolt, pillar, smash, bites, swing), keyframes, reduced motion | `hooks/strip.ts` | `blowSvg`, `attackSvg`, `style` (not exported) |
| Picking the monster when a prompt ends, the toast, the blow record | `hooks/register.tsx` | `finalize` |
| Battle log pane: last blows, trail per blow, Haiku "why" and diagnosis | `hooks/views.tsx` | `battleLogPane`, `LogData`, `LogActions` |
| Tower pane: session, health, context, cache, Clear, Compact, Warm | `hooks/views.tsx` | `towerPane`, `TowerData`, `TowerActions` |
| Bestiary pane: every monster, normal or armored | `hooks/views.tsx` | `bestiaryPane` |
| The tower pane's one-line read of the situation | `hooks/situation.ts` | `situationThought` |
| Pane actions: open and toggle, Clear (press twice), Compact, Warm, explain, diagnose, copy | `hooks/actions.ts` | `PANES`, `togglePane`, `openPane`, `pressClear`, `pressCompact`, `pressWarm`, `explainBlow`, `diagnose`, `copy` |
| Haiku prompts and reply parsing | `hooks/diagnose.ts` | `explainPrompt`, `diagnosePrompt`, `parseExplain`, `parseFindings` |
| Pane and command wiring | `hooks/register.tsx` | `COMMANDS`, the `ui.render` Pane hooks, the strip's 🏰 📜 📖 buttons |
| Tests for all of the above | `tests/logic.tests-ref.ts`, `tests/ui.tests-ref.tsx` | |
