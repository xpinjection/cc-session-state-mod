# cc-session-state-mod

A Claude Code mod for the Claude desktop app. It draws a small band above the prompt box that shows the session's state at a glance, one pill per block, and will offer actions on the session from there. It draws nothing in the terminal.

The mod is built one block at a time, each planned as an OpenSpec change under `openspec/changes/`; `openspec/specs/` describes how it behaves today.

## The context pill

The band's first block. It shows the main conversation's context as Claude Code reports it:

- a weather icon for the share of the model's context window in use: Clear under 25%, Cloudy under 50%, Showers under 75%, Storm under 90%, and Compact soon from there;
- the context size in tokens, in short form: `950`, `98.3k`, `107k`, `1.2M`;
- the change since the last main-thread turn, such as `+5.3k`, hidden when there is none.

Hover the pill for a card with the weather and the share of the window (`Cloudy · 37% of 266k`) and the change since the last turn.

The pill follows the main conversation only: subagents change nothing. It appears with the first response of a session. After a compaction the size dims until the next response brings the new one, since Claude Code does not report it before. After a rewind or a branch it shows the size at that point at once, with no change, since the size before the swap is not known to the new conversation. After `/clear` it hides until the next response. A reload, an app restart or a resume shows what it showed before.

## What the mod keeps

The mod keeps its latest reading (the size, the window, the share, the change, whether it is out of date, and the session whose conversation it belongs to) with the conversation itself: Claude Code stores it in the session's transcript as a notice with no text, one each time the reading changes, usually once per turn. The model never reads it, so it adds nothing to the context it measures, and you do not see it in the conversation. That is how a rewind, a branch, a reload or a restart brings back the right reading.

The mod keeps nothing else: no files, no store of its own, no settings, and it makes no network requests. The transcript can be read and edited by anyone with the file, so the mod checks a reading that comes back before using it.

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
