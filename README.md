# cc-session-state-mod

A Claude Code mod for the Claude desktop app. It draws a small band above the prompt box that shows the session's state at a glance, one pill per block, and will offer actions on the session from there. It draws nothing in the terminal.

The mod is built one block at a time, each planned as an OpenSpec change under `openspec/changes/`; `openspec/specs/` describes how it behaves today.

## Run it in the desktop app

The repository root is the plugin folder. To load the mod from your working copy in every desktop session, add two entries to the `env` block of `~/.claude/settings.json` (your user settings, never a project's):

```json
{
  "env": {
    "CLAUDE_CODE_PLUGIN_DIRS": "C:\\path\\to\\cc-session-state-mod",
    "CLAUDE_CODE_PLUGIN_DIR_WATCH": "1"
  }
}
```

- `CLAUDE_CODE_PLUGIN_DIRS` is the absolute path of this repository (`~` is allowed). Several plugin folders are separated by the platform's path-list separator: `;` on Windows, `:` elsewhere.
- `CLAUDE_CODE_PLUGIN_DIR_WATCH=1` makes the desktop app's sessions watch the folder: saving a file reloads the mod, with no restart.

Then start a new session in the desktop app's Code tab. A hook that fails, or a module that does not load, shows as one dim line in the transcript naming the plugin (`session-state`).

To stop loading the mod, remove those entries. Readings the mod has already kept in transcripts stay there and are harmless.

## Check it

```
claude plugin validate .
claude plugin test .
npx -p typescript tsc -p .
```

`claude` must be the same version as the desktop app's Claude Code (`claude --version`), since older versions do not know every event the mod hooks. The API types `tsc` reads are written by the engine into `.claude-plugin/types/` when it loads the mod.

## License

Apache-2.0. See `LICENSE` and `NOTICE`.
