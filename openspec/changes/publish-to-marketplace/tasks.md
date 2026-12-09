# Tasks

Nothing in either repository is committed or pushed before the walk-through in group 6 passes. The marketplace's files are written in its checkout, `C:\dev\projects\claude-code-plugins` (design.md, Context).

## 1. The icon

- [x] 1.1 The person generates the icon with the prompt in design.md (D6) in Gemini's Nano Banana, using the follow-up edits as needed, and saves it as `.claude-plugin/icon.png`. Verify every format check of D6: a PNG, square, 512 to 2048 pixels a side, under 2 MB, no visible mark. Also verify that `claude plugin validate .` no longer reports `ICON_MISSING`
- [x] 1.2 Change the expected warnings from two to one (`CLAUDE.md` at the plugin root) in CLAUDE.md and in README.md's Development. Verify that `claude plugin validate .` shows exactly that warning and no `✘`

## 2. The listing text

- [x] 2.1 Rewrite `plugin.json`'s description so it names every pill in the band's order: context, 5-hour, 7-day, cache with keep-warm, subagents and skills. Verify `claude plugin validate .` passes, and the description matches what README.md's "What it shows" lists

## 3. The release script

- [x] 3.1 Write `scripts/release.sh` as in D2 and D3:
  - the checks: the tag, the checkout on `main`, clean and level with `origin/main`, the version not yet released;
  - the copy from the tag through the allow-list, replacing `plugins/session-state/` whole;
  - `claude plugin validate` on the checkout;
  - the commit, naming the tag and its commit;
  - no push, and the push command printed at the end.

  Verify in throwaway clones of both repositories in the scratchpad, so neither real repository gets a tag or a commit:
  - each refusal fires: no tag, a dirty checkout, a checkout behind `origin/main`, a version already there;
  - a run commits a folder that holds exactly the allow-list's files, with no test file and no `testkit.ts`;
  - a second run with a file removed from the mod removes it from the folder.
- [x] 3.2 Add `--trial`, which copies from the working tree and commits nothing. Verify in the throwaway clones that a trial leaves the copy uncommitted, and that `git clean -fd plugins/` with `git restore plugins/` in the checkout throws it away
- [x] 3.3 Add a Releasing section to CLAUDE.md:
  - bump the version;
  - when the release changes what people see, a trial and an in-app check first;
  - commit, `claude plugin tag --push`, push `main`;
  - `bash scripts/release.sh`, then push the marketplace;
  - the marketplace's copy is never edited by hand;
  - a bad release is fixed with a higher version.

  Name `scripts/release.sh` in the Project section. Verify the steps match the script's own messages and D7

## 4. README.md

- [x] 4.1 Rewrite Install as in D5: requirements, the released version (desktop app, terminal, shell, getting a new release), running it from a clone, using one or the other, checking it loaded, removing it. Verify:
  - the JSON examples parse;
  - every install line names `session-state` and `xpinjection/claude-code-plugins`;
  - the Contents links still resolve.
- [x] 4.2 Make the links to `openspec/specs/`, `openspec/changes/` and `CLAUDE.md` full GitHub links, and point Development to CLAUDE.md's Releasing section. Verify that every relative link left in README.md points to a file D2 ships (`docs/images/`, `LICENSE`, `NOTICE`) or to an anchor in README.md

## 5. The marketplace

- [x] 5.1 Write `.claude-plugin/marketplace.json` in the checkout as in D4, with the entry's description copied from `plugin.json` (2.1). Verify it with the trial in 6.1, whose `claude plugin validate` reads the marketplace and the copied plugin together
- [x] 5.2 Write the marketplace's `README.md` as in D4. Verify its install, update and remove lines match README.md's, and its links resolve

## 6. The walk-through in the app

- [x] 6.1 Run `bash scripts/release.sh --trial`. Verify `claude plugin validate` passes on the checkout, and `plugins/session-state/` holds exactly the allow-list's files
- [x] 6.2 With the person:
  - take the two `env` entries out of `~/.claude/settings.json`;
  - add the checkout as a folder marketplace (`claude plugin marketplace add C:\dev\projects\claude-code-plugins`) and install `session-state` from it at the user scope;
  - start a new session in the desktop app's Code tab.

  Verify:
  - `claude plugin list` shows `session-state@xpinjection` read from the folder;
  - the band shows every pill after the first reply;
  - the app shows the icon beside the plugin.
- [x] 6.3 Walk through D5's desktop steps with the person, adding the marketplace by its folder path, since nothing is on GitHub yet. Correct README.md and the marketplace's README to the app's own wording. Verify each step in both READMEs matches what the app showed
- [x] 6.4 Put the two `env` entries back while the release is still installed, start a new session, and record what loading the mod twice does. Word README.md's "one or the other" warning from it. Then uninstall `session-state@xpinjection` and remove the folder marketplace. Verify:
  - `claude plugin list` no longer shows `session-state@xpinjection`;
  - `claude plugin marketplace list` no longer lists `xpinjection`;
  - a new session shows the band once, from the clone.

## 7. Publishing 0.2.0

- [x] 7.1 Commit this repository's changes and push `main`. Verify `git status` is clean and `main` is level with `origin/main`
- [x] 7.2 Run `claude plugin tag --push`. Verify `git ls-remote --tags origin` lists `session-state--v0.2.0` at the commit from 7.1
- [x] 7.3 In the checkout, throw away the trial copy (`git clean -fd plugins/`), and commit `.claude-plugin/marketplace.json` and `README.md`. Verify `git status` there is clean
- [x] 7.4 Run `bash scripts/release.sh`. Verify it commits `session-state 0.2.0` naming the tag and its commit, and the folder holds the same files as the trial in 6.1
- [x] 7.5 With the person's go-ahead, since this publishes the release, push the marketplace. Verify its `main` is level with `origin/main`
- [x] 7.6 From a terminal, add the marketplace from GitHub (`xpinjection/claude-code-plugins`), then remove it again. Verify Claude Code lists `session-state` at 0.2.0 in it, and that afterwards the developer's machine loads the mod from the clone only

## 8. Publishing 0.2.1 (D8)

- [x] 8.1 Add `homepage` and `repository` to `plugin.json` and bump its version to 0.2.1, and say in CLAUDE.md's Releasing that the entry's `homepage` and `repository` are copies too. Verify `claude plugin validate .` shows only the CLAUDE.md warning
- [x] 8.2 Commit and push `main`, then run `claude plugin tag --push`. Verify `git ls-remote --tags origin` lists `session-state--v0.2.1` at that commit
- [x] 8.3 Run `bash scripts/release.sh`. Verify it commits `session-state 0.2.1`, and the folder's `plugin.json` holds both fields
- [x] 8.4 Add the same two fields to the marketplace entry and commit them. Verify `claude plugin validate` on the checkout passes with no warning
- [x] 8.5 With the person's go-ahead, push the marketplace. Verify its `main` is level with `origin/main`
- [x] 8.6 In a config folder of its own, install `session-state` from `xpinjection/claude-code-plugins`, then remove it. Verify it installs 0.2.1 with both fields

## Workflow follow-up

- Commit this change's planning files before applying it, as CLAUDE.md asks.
- Archive the change once group 7 is done.
