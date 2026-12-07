# Tasks

## 1. Several buttons on one card line

- [ ] 1.1 Load the `plugin-authoring` skill. `page-subagents-card` already replaced `CardLine.button` with `buttons` and moved the subagents pill, the cache card and `src/testkit.ts`'s `ShownLine` to it. Extend `src/band.test.tsx`'s card line test with a line of three buttons. Verify it covers a line with no button, one, two and three (keys and order kept), and that `claude plugin validate .` passes

## 2. Lengths and the press

- [ ] 2.1 In `src/cache/warm.ts`, replace `WINDOW` with `LENGTHS` (2, 4 and 8 hours) and give `armed` and `pressKeepWarm` a length, as the design's "The lengths" describes. Verify `src/cache/warm.test.ts` covers a press at 14:40 for each length (until 16:40, 18:40 and 22:40), the spec's "The cache outlasts the window" (a `2h` press at 14:40 on a cache expiring at 15:40: pings at 15:30 and 16:20, then the end, the cache warm until 17:20), and a held window of another length checking and ending as written
- [ ] 2.2 Verify with the mock clock, in `src/cache/keepwarm.test.tsx`, that a press while a window is on replaces it, as the design's "One handler, two lines" describes: the spec's "Longer break" (`8h` at 15:30 over a window ending at 16:40: until 23:30) and "Shorter break" (`2h` at 16:00 over 22:40: until 18:00); "Pings counted anew"; a restart while a ping is out sending no second ping, leaving that ping's result out of the new count and arming the timer from the renewed expiry; a restart while a ping is out that comes back busy, after which the new window still pings at its own time; a restart after a busy ping whose retry could not be recorded, the new window pinging again; and "Restart near expiry" (a ping at once). Each restart test advances the clock before the restart

## 3. View, pill and README

- [ ] 3.1 In `src/cache/view.ts`, give `WarmActions.keepWarm` the length; draw the idle line `Keep it warm while you're away` with one button per entry of `LENGTHS` (labels `2h`, `4h`, `8h`; keys `warm-2h`, `warm-4h`, `warm-8h`); and while warming is `on` and `canKeepWarm` holds, draw `Restart from now` with the same buttons after the pings line. Verify `src/cache/view.test.ts` covers the spec's "Keep-warm button" and "Keep-warm button after the first reply" scenarios with the three buttons; "Warming in the pill and card" (the whole card before the first ping, in order; `3 pings read 2.2M` and `1 ping read 741k` on the ping line); "Restart from now" (offered while warming, not once warming ended or stopped, not while `canKeepWarm` fails); and each button pressing `keepWarm` with its own length
- [ ] 3.2 In `src/cache/pill.tsx`, hand in `(length) => pressKeepWarm($, length)`, and move the presses in `src/cache/keepwarm.test.tsx`, `src/observe.test.tsx` and `src/testkit.test.ts` to the new keys. Verify desktop tests show a press on each of `2h`, `4h` and `8h` redrawing the card with its `Warming until` end and `Restart from now`, a press on `Restart from now`'s `2h` moving the end, `stop` bringing the three buttons back, and every earlier band test passing; that `src/observe.test.tsx` covers session-band's "Work that goes on after the press" with a `2h` press (no ping after the window's end); and that `keep warm 8h` appears nowhere in `src/`
- [ ] 3.3 Update the README's keep-warm section: the three lengths, at most 3, 5 and 10 pings, the cache warm 10 to 60 minutes past a window's end, and `Restart from now`; and the privacy section's line on requests, which names the press. Verify the section reads so and the README no longer names `keep warm 8h`

## 4. Check in the app

- [ ] 4.1 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`, and verify all three pass, with only the two expected warnings from `validate`
- [ ] 4.2 In the desktop app, walk through the three buttons in a warm session, a press on each and the end the card shows, `Restart from now` with a longer and a shorter length, a restart while the pill is amber (a ping at once), the card's width with four buttons in light and dark themes, and the subagents pill's `open` still opening its agent. Verify each matches the spec and record any mismatch as a fix task before closing this one

## Workflow follow-up

- `add-cache-keep-warm` (archived in 8ee154c), whose `cache-block` requirements this change restates, and `fix-review-findings` (archived in f9d549d), whose `src/cache/warm.ts` it builds on, are both in. `adapt-cache-pill-to-settings`, still open, edits `src/cache/view.ts` too: apply one after the other.
- Commit this rebase of the planning files before applying the change, as CLAUDE.md asks.
- Commit and push the implementation to `main` only after the walk-through in 4.2 passes.
- Archive with `openspec-archive-change`: the `cache-block` delta renames "Eight-hour window" to "Keep-warm window" and restates the requirements that named `keep warm 8h`, and the `session-band` delta restates "Band buttons act only when pressed".
