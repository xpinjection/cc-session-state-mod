# Design

## Context

See proposal.md, Why. What shapes the approach:

- The repository root is the plugin folder. Its tracked files are 243, of which the mod needs 50: the manifest, `hooks/hooks.json`, `src/` without its 45 test and fixture files, `types/index.d.ts`, `LICENSE`, `NOTICE` and `README.md`, whose screenshots are under `docs/images/` (80 KB).
- How Claude Code stores what it installs, as the plugins on the developer's machine show: a marketplace from GitHub is kept whole as a shallow clone (`~/.claude/plugins/marketplaces/<marketplace>/`), and each installed plugin is a copy of its plugin folder alone, with no `.git`, per version (`~/.claude/plugins/cache/<marketplace>/<plugin>/<version>/`). Earlier versions stay there. Anthropic's own marketplace keeps every plugin as a folder of the marketplace repository (`./plugins/<name>`), third-party ones copied in (`./external_plugins/context7`).
- The version in `plugin.json` decides whether an installed copy updates. With a relative source, what an install or an update copies is the marketplace's default branch as it then stands. Auto-update is off by default for third-party marketplaces.
- The developer's machine already loads the mod from this repository through `CLAUDE_CODE_PLUGIN_DIRS` and `CLAUDE_CODE_PLUGIN_DIR_WATCH=1` in `~/.claude/settings.json`.
- `claude plugin tag` makes a `<name>--v<version>` tag, refuses a dirty working tree, and checks that `plugin.json` and any enclosing marketplace entry agree on the version.
- `claude plugin validate .` passes today with two warnings: `CLAUDE.md` at the plugin root, and no icon. It finds an icon at `.claude-plugin/icon.png` without any manifest field: a square PNG or JPEG of 512 to 2048 pixels a side, under 2 MB; SVG and WebP are refused.
- OpenSpec scopes this change's edits to this repository. The marketplace's own files are written in its checkout, `C:\dev\projects\claude-code-plugins`, as a separate group of tasks.

## Goals / Non-Goals

**Goals:**

- A person who installs the mod gets its 50 files and nothing else, and only versions released on purpose.
- A release is a short, repeatable sequence that cannot ship uncommitted work or overwrite a released version.
- The README gives both ways to run the mod, and works as the marketplace copy's README too.

**Non-Goals:**

- Automating releases in CI.
- Supporting several mods in the release script. A second mod would get its own script, or a parameter, then.

## Decisions

### D1. Releases are copied into a dedicated marketplace

The marketplace repository holds each released version as a plain folder, `plugins/session-state/`, listed with a relative source.

Alternatives considered:

- **This repository as its own marketplace, with `"source": "./"`.** One repository fewer, but every install and update copies `main` as it stands, work in progress included, along with all 243 files.
- **This repository's tag, as a `github` source with a `ref`.** Ships only releases, but still all 243 files, and every release needs a commit that moves the `ref`.
- **Zip archives (`"source": "archive"`).** Either GitHub's own tag zip, trimmed with `export-ignore` in `.gitattributes`, or a zip built at release time and attached to a GitHub Release. Ships only the mod, but untested: GitHub's tag zip wraps the files in a folder of its own, its bytes are not promised stable for a `sha256`, and a release download redirects to another host.
- **The plugin moved into a subfolder, fetched with `git-subdir`.** Ships only the mod, but moves every path that CLAUDE.md, the specs, the archived changes and the settings name.

Copying is the only choice that ships the mod's files alone with no unknowns and no restructure, and it is how Anthropic's own marketplace is laid out. Since the marketplace only ever holds copied releases, its default branch is the release channel, and work in progress cannot reach it. The cost is the code twice on GitHub: the marketplace's history is one commit per release, and its README sends issues to this repository.

### D2. A release is copied from its tag, through a fixed list

`scripts/release.sh` reads the files from the release tag with `git archive`, never from the working tree, so nothing uncommitted can ship. It takes an allow-list, not a deny-list, so a file added to the repository later never ships by accident:

- `.claude-plugin/plugin.json`, `.claude-plugin/icon.png`
- `hooks/hooks.json`
- `src/`, less `*.test.ts`, `*.test.tsx` and `src/testkit.ts`
- `types/index.d.ts`
- `LICENSE`, `NOTICE`, `README.md`, `docs/images/`

The script replaces `plugins/session-state/` whole, removing the old folder first, so a file the mod no longer has leaves the marketplace too. `hooks/hooks.json` names `../src/index.ts`, which still resolves inside the folder.

### D3. What the release script checks and does

Run as `bash scripts/release.sh [marketplace checkout]` from this repository, in Git Bash on Windows. The checkout defaults to the sibling folder `../claude-code-plugins`. In order:

1. It reads the version from `.claude-plugin/plugin.json` and requires the tag `session-state--v<version>` here.
2. It requires the checkout to be on `main`, clean, and level with `origin/main`.
3. It refuses when the checkout's `plugins/session-state/.claude-plugin/plugin.json` already holds that version: re-copying under one version gives new installs other files than existing ones, which never update.
4. It replaces the folder from the tag (D2), runs `claude plugin validate` on the checkout and stops on an error.
5. It commits in the checkout, `session-state <version>`, with a body naming the tag and its commit here. It does not push. Pushing publishes the release, and stays with the person.

`--trial` copies from the working tree instead and commits nothing. It is how a release is checked in the app before anything is committed (D7). A trial copy is thrown away with `git restore` and `git clean` in the checkout.

Bash over Node: the script runs only on the maintainer's machine, and git and tar are already in Git Bash.

### D4. The marketplace

`.claude-plugin/marketplace.json`:

```json
{
  "name": "xpinjection",
  "owner": { "name": "Mikalai Alimenkou" },
  "plugins": [
    {
      "name": "session-state",
      "source": "./plugins/session-state",
      "description": "<plugin.json's description>"
    }
  ]
}
```

- The marketplace's name, `xpinjection`, makes the plugin's id `session-state@xpinjection`.
- The entry has no `version`, so `plugin.json` is the only place the version lives. `claude plugin tag` then has no entry to compare against.
- The entry's description is copied from `plugin.json` when it changes. It is what the marketplace's list shows before install.

The README is short:

- the marketplace's purpose;
- that each plugin is developed in its own repository: `session-state` in [xpinjection/cc-session-state-mod](https://github.com/xpinjection/cc-session-state-mod), with a one-line pitch;
- adding the marketplace and installing, in the desktop app and in a terminal;
- updating: auto-update is off for this marketplace until it is turned on under `/plugin` > Marketplaces; otherwise `claude plugin update session-state@xpinjection`;
- removing: `claude plugin uninstall session-state@xpinjection`;
- that issues go to the plugin's repository;
- that each plugin folder carries its own `LICENSE` and `NOTICE`.

### D5. README.md's Install

The sections become:

- **Requirements:** today's.
- **Install the released version:**
  - in the desktop app: + next to the prompt box, Plugins, Add marketplace with `xpinjection/claude-code-plugins`, then Add plugin;
  - in a terminal session: `/plugin install session-state --marketplace xpinjection/claude-code-plugins`, then `y` to add the marketplace and the user scope;
  - from a shell: `claude plugin install session-state --marketplace xpinjection/claude-code-plugins`;
  - getting a new release, as in D4.
- **Run it from a clone (development):** today's steps. A saved change reloads the mod in every desktop session, with no restart.
- **One or the other:** the released version and a clone at once load the mod twice. Before switching, uninstall the release or take out the two settings entries.
- **Check that it loaded:** for both.
- **Remove it:** one way each.

The released way comes first, since the README is written for people who use the mod. The desktop steps come from the bundled plugin-authoring skill, not the public docs, so the walk-through (D7) confirms them, along with what loading both at once does. The README is written from what the app shows.

The README also ships in the marketplace's copy, where `openspec/` and `CLAUDE.md` do not exist. Links to them become full GitHub links. The screenshots ship, so their relative links stay.

### D6. The icon

**The idea: the band itself.** Three status pills sit in a row above a chat prompt box, which is what the mod adds to the app. Each pill carries a glyph and a color the mod already uses:

- a cloud on the Showers blue (`#2F68C0`), for the context pill's weather;
- a part-filled bar on the limit pills' green (`#3A9A62`), for the 5-hour bar;
- an hourglass on the cache pill's amber (`#D08A00`), for the cache.

They sit on a solid charcoal ground (`#1F2328`), with the prompt box in off-white (`#F2EFE8`). The icon has no text and no logos, so it borrows no one's branding.

**The prompt**, for Nano Banana in Gemini, at 1:1:

> Create a square 1:1 app icon, 1024×1024 pixels, in a flat vector style.
>
> The background is one solid deep charcoal color (#1F2328) filling the whole square edge to edge: no rounded corners, no border, no vignette, no gradient, no texture.
>
> All artwork sits inside the central 70% of the square, centered, with generous empty margin around it.
>
> In the lower half, draw a chat prompt box: a wide, softly rounded rectangle drawn as a thick off-white outline (#F2EFE8), empty inside, with a short vertical text cursor in off-white near its left end.
>
> Just above the prompt box, with a small gap, draw a horizontal row of three solid capsule-shaped pills of equal height and even spacing; together the row is as wide as the prompt box. Left pill: blue (#2F68C0) with a small, simple white cloud inside. Middle pill: green (#3A9A62) with a short white horizontal progress bar inside, filled about two thirds. Right pill: amber (#D08A00) with a small, simple white hourglass inside.
>
> Use bold, geometric shapes with one consistent stroke weight and crisp edges, so the icon stays readable when shown at 32 pixels. No text, letters or numbers, no logos, no people, no shadows, no 3D, no gradients, no watermark.

**Follow-up edits**, in the same chat, when needed:

- "Make the three glyphs larger and simpler; keep everything else the same."
- "Remove the text cursor."
- For a light variant: "Same icon on a solid warm off-white background (#F6F4EF), with the prompt box outline in charcoal (#1F2328)."

**Why a solid ground filling the square:**

- The image models paint "transparent" as a checkerboard.
- Rounded corners drawn into the picture would show a second color at the corners on any surface that masks its own.
- A solid ground makes any corner mark easy to paint over in the same color.

**The format**, checked before the file is committed:

- A PNG: convert it if the download is JPEG or WebP.
- Square, 512 to 2048 pixels a side: take the 1K or 2K output, never 4K.
- Under 2 MB.
- No visible mark: where the Gemini app stamps one in a corner, paint it over with the background color.
- Saved as `.claude-plugin/icon.png`.
- `claude plugin validate .` no longer reports `ICON_MISSING`.

Per the validator, the first submission to Anthropic's plugin directory fixes that listing's icon for good; marketplaces read the file from each release. So the icon is settled here, before any such submission.

### D7. Checked in the app before anything is committed or pushed

The person's rule is no commit or push before the in-app walk-through passes. So:

1. `release.sh --trial` copies the working tree into the marketplace checkout.
2. The two settings entries come out, so the mod does not load twice.
3. The checkout is added as a folder marketplace (`claude plugin marketplace add C:\dev\projects\claude-code-plugins`) and the mod is installed from it. That exercises the marketplace file, the relative source, the copied files and the icon, all but the GitHub download.
4. The person walks through the desktop steps of D5 and the band.
5. Afterwards the mod is uninstalled, the folder marketplace removed, and the settings entries restored. The same session also tries both loaded at once, to word D5's warning.
6. Then this repository is committed, tagged (`claude plugin tag --push`) and pushed, `release.sh` runs for real, and the marketplace is pushed.
7. A last check from a terminal, `claude plugin marketplace add xpinjection/claude-code-plugins` then `claude plugin details session-state@xpinjection`, shows that GitHub serves it. That marketplace is then removed again from the developer's machine.

### D8. 0.2.1 names the mod's homepage and repository

`plugin.json` gains `homepage` (`https://github.com/xpinjection/cc-session-state-mod#readme`) and `repository` (`https://github.com/xpinjection/cc-session-state-mod`), both fields of the manifest schema. The marketplace's copy of `plugin.json` is the 0.2.0 release, which is never edited by hand and never copied again under the same version, so the fields reach it as release 0.2.1. The marketplace entry gets the same two fields, which validate there too, so the links show before install; CLAUDE.md's Releasing says they are copies, like the description.

- The entry's fields are committed after `release.sh` has made its commit, so the script finds the checkout clean and level with `origin/main`, and both commits go out in one push.
- No trial or in-app check: the release changes no behaviour, and `claude plugin validate` reads the fields.

## Risks / Trade-offs

- [The desktop app's Add marketplace steps differ from the skill's account] → The walk-through (D7) checks them, and the README follows what the app shows.
- [The mod loaded twice, from a clone and a release] → The README says to use one or the other. The walk-through records what happens, so the warning names it.
- [People never update, since auto-update is off] → Both READMEs say how to update, and how to turn auto-update on.
- [The marketplace's copy edited by hand, drifting from the tag] → CLAUDE.md's Releasing section forbids it, and each release replaces the folder whole.
- [A bad release reaches people] → It cannot be withdrawn from those who installed it. The fix is a higher version. Reverting the marketplace commit only stops new installs.
- [The icon unreadable at small sizes] → The prompt asks for bold shapes legible at 32 pixels, and the first follow-up edit simplifies the glyphs.
- [Copied code drifts from the README's links] → Links to files the release does not ship are full GitHub links (D5).

## Migration Plan

The first release, 0.2.0, follows D7 from start to end. No one has the mod from a marketplace yet, so nothing needs migrating. Someone already running a clone can keep it, or switch with D5's "One or the other". Rolling back the marketplace is a revert commit there, with the limit in Risks.

## Findings

Seen while applying the change, with Claude Code 2.1.337 from a shell, in a config folder of its own (`CLAUDE_CONFIG_DIR` in the scratchpad), against a throwaway copy of the marketplace served over local smart HTTP:

- `claude plugin update session-state@xpinjection` reads the marketplace as last fetched: after a newer release was pushed it answered `session-state is already at the latest version (0.2.1)`. After `claude plugin marketplace update xpinjection` it updated to 0.2.2 (`Restart to apply changes`), keeping both versions in the cache. Both READMEs give the two lines, so D4's single line is not enough.
- `claude plugin marketplace add` refuses a `file://` URL (`Invalid marketplace source format`), and a repository served over git's dumb HTTP fails its shallow clone.
- `claude plugin validate` on the marketplace checkout reads `marketplace.json` and the copied plugin's hooks module, and warns when the marketplace has no `description`; a top-level `description`, as Anthropic's own marketplace has, clears it. Validating the copied folder alone adds its manifest, contract and plugin directory checks, so `release.sh` runs both.
- `git archive` and a Windows checkout write files with CRLF under `core.autocrlf=true`; the marketplace commit stores them as LF, and a second release's commit showed only what changed. Git Bash ran `release.sh` from a CRLF checkout.
- In the desktop app (Windows), **+** next to the prompt box opens Add files or photos, Add folder, Slash commands and Plugins. Plugins lists the connectors and installed plugins under Search plugins, with **Manage plugins** at the bottom; there, **Add marketplace** offers Browse Anthropic sources and **Add from a repository**, whose **URL** field takes "A GitHub `owner/repo` or a Git repository URL" and is confirmed with **Sync**. It takes no folder, so the walk-through added the checkout as a marketplace from a shell (`claude plugin marketplace add`), which the app then listed with the mod's icon. `claude plugin list` gave the install as `Read from:` the checkout's `plugins/session-state`.
- With the release installed and the clone named in `CLAUDE_CODE_PLUGIN_DIRS`, a new desktop session showed one band. A CLI run's debug log said `Plugin "session-state" from --plugin-dir overrides installed version` and loaded `session-state@inline` alone, so the mod never loads twice: the clone wins, while `claude plugin list` still lists the release as enabled. Each copy keeps its own `$.store` file (`session-state_inline-…`, `session-state_xpinjection-…`). README.md's "One or the other" says so.
- `/plugin`'s Marketplaces screen offers `Turn on auto-update` and `Turn off auto-update` for a marketplace (strings in the 2.1.337 binary).

## Open Questions

- The desktop app's exact menu wording, and what loading the mod twice looks like. Both are settled in the walk-through and change only the README's words.
