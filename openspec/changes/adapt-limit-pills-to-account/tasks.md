# Tasks

## 1. The windows value

- [ ] 1.1 Load the `plugin-authoring` skill. Declare `ReportedWindows` and the session value `windows` in `types/index.d.ts`. In the new `src/five-hour/windows.ts`, add the value's checked reader, its write helper (which never passes `lasts` and says why) and the pure `windowsOf(rateLimits)`. Add to CLAUDE.md's layout notes that `windows` is a session value written without `lasts`, because it describes the running process's account (adapt-limit-pills-to-account). Verify:
  - `claude plugin validate .` accepts the contract;
  - tests show `windowsOf` for both windows, the 5-hour window alone, the 7-day window alone, none, and an unknown kind beside them (ignored);
  - a test shows the helper's writes carry no `lasts`;
  - tests show a malformed value (a missing field, a non-boolean) read as null

## 2. The hook

- [ ] 2.1 Let the `engine` stand-in in `src/testkit.ts` answer `session.usage` with rate limits a test chooses, empty by default as today. Note it in CLAUDE.md's "Tests" list. Verify `src/testkit.test.ts` drives it through the plugin's own calls and every existing caller builds the same answer as before
- [ ] 2.2 Add `registerWindows` with the `turn.complete` hook the design describes, and register it in `src/index.ts`. Verify tests cover:
  - a main-thread reply with both windows holding `{ fiveHour: true, sevenDay: true }`, with none holding both false, and with the 7-day window alone holding `{ fiveHour: false, sevenDay: true }`;
  - a subagent's turn and a turn with no `usage` leaving the value as it was;
  - the same windows again making no second write;
  - a usage call that rejects leaving the value as it was;
  - the hook resolving to what `next(e)` resolved to in every case.

  Also verify `claude plugin validate .` lists the hook under its matcher, apart from the context block's bare one, and add that matcher to CLAUDE.md's validator section, naming `adapt-limit-pills-to-account`

## 3. The pills

- [ ] 3.1 Make `src/five-hour/pill.tsx` read `windows` first, hiding and cancelling its look while `fiveHour` is false. Verify:
  - tests cover the five-hour-block "Hidden when the account has no 5-hour window" scenarios: an API key (hidden, nothing written under `fiveHour`, the stored reading unchanged for others), before the first response (`40%` at once), the weekly limit alone, the window reported again (`12%`), a new process, and a turn with no reply;
  - tests cover "Session without the window";
  - advancing the clock while hidden makes no store read;
  - every existing five-hour test passes unchanged
- [ ] 3.2 Make `src/seven-day/pill.tsx` do the same with `sevenDay`. Verify:
  - tests cover the seven-day-block "Hidden when the account has no 7-day window" scenarios (an API key, before the first response, the weekly limit alone showing `7d 12%`, the window reported again, a new process, a turn with no reply) and "Session without the window";
  - advancing the clock while hidden makes no store read;
  - every existing seven-day test passes unchanged
- [ ] 3.3 Extend the band and observe-only tests. Verify:
  - a desktop band test with the 5-hour window missing draws the 7-day pill right after the context pill, and one with both missing draws the cache pill right after the context pill;
  - the `turn.complete` hook resolves to what `next(e)` resolved to with the usage call answering and rejecting;
  - the whole-session test's store holds what it held before;
  - an earlier band or observe test that expects a limit pill after a main-thread reply only gets a stand-in reporting the windows, with nothing else it checks changed
- [ ] 3.4 In `README.md`, say in the 5-hour and 7-day sections that a session whose replies report no such window hides the pill after its first reply and shows the stored reading before it. Name the cases: an API key, a cloud provider, and a plan without the 5-hour window. Verify those sections read so

## 4. Check in the app

- [ ] 4.1 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`, and verify all three pass, with only the two expected warnings from `validate`
- [ ] 4.2 In the desktop app on the person's subscription, walk through:
  - a new session showing both limit pills before and after its first reply;
  - several turns with neither pill dropping out;
  - a mod reload keeping them;
  - an app restart showing them at once.

  If the person can start a session without a subscription (such as `ANTHROPIC_API_KEY` in the `env` block of `~/.claude/settings.json`, billed per token), also walk through:
  - both pills showing the stored reading before its first reply and hiding after it;
  - a subscription session open beside it keeping its pills.

  Then remove the key. Verify each matches the spec, and record any mismatch as a fix task before closing this one

## Workflow follow-up

- Commit this change's planning files before applying it, as CLAUDE.md asks, leaving the uncommitted work of other changes out of that commit.
- `add-cache-keep-warm` and `adapt-context-to-compaction` also change `types/index.d.ts`, `src/testkit.ts`, `src/index.ts`, `README.md` and CLAUDE.md. Apply this change once those are committed, or keep each commit to its own change's hunks.
- Commit and push the implementation to `main` only after the walk-through in 4.2 passes.
- Archive the change with `openspec-archive-change`, so the `five-hour-block` and `seven-day-block` deltas merge into their specs.
