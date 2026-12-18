# ⚔️ Token Siege

**Your Claude usage, as a pixel-art tower-defense game.** Every prompt you send summons a monster that marches up and hits your tower, and your tower's health is your 5-hour usage window.

<p align="center"><img src="docs/strip.svg" alt="The Token Siege battle strip: a goblin walks up and strikes the tower for 12k tokens while the cache shield blocks 180k" width="900"></p>

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install token-siege --marketplace The-Abyssal-Lab/token-siege
```

Answer `y` to add the marketplace, then pick a scope (Enter for your user scope, every session). From a shell, the same is `claude plugin install token-siege --marketplace The-Abyssal-Lab/token-siege`.

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `The-Abyssal-Lab/token-siege`, then **Add plugin**.

See the [read me](plugin/README.md#install) for more, and [what the mod does](plugin/README.md#what-this-mod-does-in-claude-code) in Claude Code.

## Learn more

- **[Read me](plugin/README.md):** what the game shows, the bestiary, and your data.
- **[Player's Guide](plugin/docs/GUIDE.md):** every reading, button, threshold and skill.
- **[Developing](DEVELOPING.md):** the code map, the art pipeline, and how to add a monster.

The plugin is the [`plugin/`](plugin) folder. MIT licensed.
