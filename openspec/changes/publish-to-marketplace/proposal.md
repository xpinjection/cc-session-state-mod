# Proposal

## Why

The repository is now public, and people want to install the mod without cloning it and editing their settings. Claude Code installs plugins from a marketplace, a repository that holds `.claude-plugin/marketplace.json`. This repository would make a poor one: a plugin installed from it brings the whole repository (specs, tests, agent skills and CLAUDE.md, 243 files and 1.9 MB against the mod's own 50 files and 256 KB), and, unless pinned to a tag, whatever is on `main` when it is installed or updated, work in progress included. A dedicated public marketplace, [xpinjection/claude-code-plugins](https://github.com/xpinjection/claude-code-plugins), now exists to hold the mod's releases.

## What Changes

- A release is a version of the mod tagged in this repository (`session-state--v<version>`, made by `claude plugin tag`) and copied into the marketplace under `plugins/session-state/`. A new script, `scripts/release.sh`, copies the release from its tag, never from the working tree, and keeps the mod's own files only: `.claude-plugin/plugin.json` and `icon.png`, `hooks/hooks.json`, `src/` without its tests and test fixtures, `types/index.d.ts`, `LICENSE`, `NOTICE`, `README.md` and `docs/images/`. It refuses a version the marketplace already holds, validates the marketplace and commits there. Pushing that commit, which publishes the release, stays with the person.
- The marketplace repository gets `.claude-plugin/marketplace.json`, a marketplace named `xpinjection` that lists `session-state` from `./plugins/session-state`, and a README that says the mod is developed in [xpinjection/cc-session-state-mod](https://github.com/xpinjection/cc-session-state-mod), links to it, and gives the lines to install, update and remove it. Issues go to the mod's repository.
- README.md's Install describes two ways, in this order:
  - the released version, installed from the marketplace in the desktop app or a terminal, with how to get a new release;
  - local development, from a clone loaded through `CLAUDE_CODE_PLUGIN_DIRS` with `CLAUDE_CODE_PLUGIN_DIR_WATCH=1`, which reloads the mod on every saved change.

  It says to use one or the other, since both at once load the mod twice. "Check that it loaded" and "Remove it" cover both.
- An icon, `.claude-plugin/icon.png`: a square PNG of 512 to 2048 pixels and under 2 MB, generated with Gemini's Nano Banana model from the prompt in design.md. Marketplaces show it beside the mod, and it clears the validator's missing-icon warning.
- `plugin.json`'s description names the skills pill, which it leaves out today. Marketplaces show the description as the mod's listing.
- README links to files the release does not ship (`openspec/`, `CLAUDE.md`) become full GitHub links, so they work in the marketplace's copy too.
- CLAUDE.md gains a Releasing section: the steps, and that the marketplace's copy is never edited by hand.
- The first release is 0.2.0, the version `plugin.json` holds today. A second, 0.2.1, adds `homepage` and `repository` to `plugin.json` and to the marketplace entry, and changes nothing the mod does.

Out of scope, each a later change if wanted: a GitHub Action that releases on a tag push, submitting the mod to Anthropic's plugin directory, and any change to the mod's behaviour.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The change adds release tooling, documentation, an icon and listing text, and changes no behaviour the specs set, so it opts out of specs with `skip_specs: true` in its `.openspec.yaml`.

## Impact

- `scripts/release.sh`: new.
- `README.md`: Install rewritten for two ways; Development points to the Releasing steps and links to unshipped files in full.
- `CLAUDE.md`: a Releasing section; `claude plugin validate .` expects one warning, not two.
- `.claude-plugin/plugin.json`: the description, then `homepage`, `repository` and version 0.2.1. `.claude-plugin/icon.png`: new.
- [xpinjection/claude-code-plugins](https://github.com/xpinjection/claude-code-plugins), outside this repository: `.claude-plugin/marketplace.json`, `README.md`, and `plugins/session-state/` from each release.
- No code, test, spec or `$.state` contract change.
