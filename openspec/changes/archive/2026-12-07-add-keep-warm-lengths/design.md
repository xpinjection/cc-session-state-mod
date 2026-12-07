# Design

## Context

See proposal.md for why, and specs/cache-block/spec.md for what the buttons and the restart do. This change builds on `add-cache-keep-warm` (archived in 8ee154c), whose design describes the window, the ping timer, the checks before a ping and the readback. It also builds on `fix-review-findings` (archived in f9d549d), which made a ping result that cannot be recorded stop its window and a warm ping move the kept expiry. None of that changes here.

What the length touches today:

- `src/cache/warm.ts`: `WINDOW` (8 hours), `armed(now, sessionId)` setting `until = now + WINDOW`, and `pressKeepWarm($)`, which writes a new window whatever is held and resets `pingedFor` and `stoppedWindow`. `ping()` applies a result only to the window it was sent for. A result other than warm that it cannot record marks that window stopped in memory (`stoppedWindow`, by `armedAt`), as a stop that could not be written does.
- `src/cache/view.ts`: the button line (`keep warm 8h`, key `warm`), drawn only while warming is not `on` and `canKeepWarm` holds; while `on`, the `Warming until ...` line with `stop` (key `warm-stop`) and the dim pings line. `WarmActions.keepWarm` takes no argument.
- `src/band.tsx`: since `page-subagents-card` (archived in 1070472), a `CardLine` holds a list of `buttons`, drawn together at the line's end a cell apart, in order; a `null` keeps a button's room empty. The cache card's `keep warm 8h` and `stop` and the subagents pill's `open` are lists of one, and `src/testkit.ts`'s `ShownLine` reads every Button of a drawn line as `buttons`.
- The `Warming` value holds `armedAt` and `until` as absolute times, so a window of any length is already well formed (`asWarming` checks `until > armedAt`), and every check before a ping reads `until`, never a length.

## Goals / Non-Goals

**Goals:**

- One press handler for every length and for both lines: arm a window of that length from now.
- No change to the `$.state` contract, the hooks, the ping or its checks.
- The view stays a pure function: the lengths and the presses come in as data and closures.

**Non-Goals:**

- Keeping the length a window was armed with: it is `until - armedAt` whenever it is needed, and nothing needs it.
- Checking that a held window's length is one of the three: a window armed before this change, or by a copy with other lengths, runs to its end as written.

## Decisions

### The lengths

```
LENGTHS = [2 h, 4 h, 8 h]          in warm.ts, in place of WINDOW
armed(now, sessionId, length)      until = now + length
pressKeepWarm($, length)           writes armed(...), resets pingedFor and stoppedWindow, arms the ping timer
```

A window of length W on a 1-hour cache with the 10-minute threshold sends at most ceil(W / 50 min) pings (the first at once when pressed near expiry): 3, 5 and 10. The last ping falls within 50 minutes of the window's end and renews the cache for an hour, so the cache stays warm 10 to 60 minutes past the end (the spec's "The cache outlasts the window").

- Why not 1 hour: with no press the card already shows the cache warm for up to an hour. A `1h` button beside `Cache warm until 14:52` reads as doing nothing, though it would add one ping and about 50 minutes.
- Why stop at 8 hours: a lapse costs one rewrite at the 1-hour write price (2x base input), a ping one read (0.05x on Opus 5.5 and Sonnet 5.5, 0.1x on earlier models, 0.025x on Fable 5.2). So one rewrite pays for about 40 pings on the current Opus and Sonnet and 20 on earlier models, and 10 pings stay at or under half a rewrite on any of them, the cap cache-tax keeps. How plan limits weigh cache reads is not documented; the 5-hour and 7-day pills show it.

Alternatives considered:

- Keeping the length in the `Warming` value (`length: '2h' | '4h' | '8h'`). Rejected: nothing reads it, and the contract and its check would change for no behaviour.
- A default length kept in settings (`userConfig`) or the store, with one button: rejected by the person, whose breaks vary (proposal, Out of scope).

### One handler, two lines

The idle line and the restart line do the same thing: arm a window of that length from the press, replacing whatever is held. `pressKeepWarm` already writes a fresh window without reading the held one, so the restart needs no handler of its own. The two lines never show together, so the buttons keep the same keys on both: `warm-2h`, `warm-4h`, `warm-8h`; `stop` keeps `warm-stop`.

A restart's new window has a new `armedAt`, which the block already uses to tell windows apart:

- a ping out at the restart still renews the cache, and a warm one moves the kept expiry too, but `ping` applies its result only to the window it was sent for, so the new window's count starts at `No ping yet` (the spec's "Pings counted anew");
- a result other than warm from that ping cannot be recorded, since its window is no longer held, so `ping` marks the old window stopped in memory; the new window's `armedAt` differs, so it pings on;
- the module's one-ping-at-a-time flag stays set until that ping comes back, so the new window's timer sends nothing meanwhile, and the ping's own `armPing` afterwards sets the timer from the renewed expiry;
- `pressKeepWarm` resets `pingedFor` and `stoppedWindow`, so the new window's checks start clean. A window stopped in memory only, by a stop or a ping result that could not be written, still shows as on, with `stop` and `Restart from now`; a restart there arms a window that pings.

`WarmActions.keepWarm` takes the length; the view builds one button per entry of `LENGTHS`, labelled `2h`, `4h`, `8h`, each pressing `keepWarm(length)`. The pill hands in `(length) => pressKeepWarm($, length)`.

### Several buttons on one card line

Card lines already hold a list of `buttons`: `page-subagents-card` made that change for its page line's `newer` and `older`, as this design first planned it. The idle line and the restart line put their three length buttons in that list, in order. What is left here is a band test with three buttons on one line.

Alternatives considered:

- Keeping `button` and adding `buttons` beside it. Rejected: two fields for one thing, and the band would have to order them.
- Each length on a line of its own (`Keep it warm 2h` ...). Rejected: three lines where one reads plainly.

### The card while warming

```
Cache warm until 15:30 · 1-hour lifetime
If it lapses, the next message writes 741k again
Warming until 22:40 · next ping at 15:20               [stop]
  No ping yet
Restart from now                             [2h] [4h] [8h]
```

The dim pings line stays under the line it details, as every dim line in the band does, so `Restart from now` comes after it rather than between them. It shows while warming is `on` and `canKeepWarm` holds, the same condition as the idle line: in a state where a fresh window would stop at its first check (expired, compacted, another model, a 5-minute cache), it is not offered. The stop reason line is unchanged: it shows only while warming is `stopped`, when the idle line shows instead of the restart line.

## Risks / Trade-offs

- [A person who leaves several times a day starts a new window each time] → Accepted: pings go out only while nobody sends, at most one per 50 minutes whatever the windows, and each window's count is on the card.
- [The ping out at a restart goes uncounted] → Accepted: the card counts the new window's pings; the cache was renewed all the same.
- [Two windows armed in the same millisecond share an `armedAt`, so a ping's result would apply to the second] → Only a test with a frozen clock reaches it; restart tests advance the clock first.
- [Four buttons on the card while warming widen it] → The labels are two characters each; checked in the app (tasks).
- [Changing `CardLine` touches the subagents pill and its tests] → Done by `page-subagents-card`. Code that reads a line's buttons handles a `null` entry, the empty room that change added.

## Migration Plan

None beyond loading the mod as before. A window armed before this change, of 8 hours, runs to its end; after the reload the card shows its warming lines and the restart line. To roll back, keep one entry in `LENGTHS`.

## Open Questions

- The buttons' labels (`2h` or `2 h`) and the restart line's words, tuned in the app. Settled in the walk-through: `2h`, `4h`, `8h` and `Restart from now` stay. A press there moves only the window's end; the next ping follows the cache's expiry, which only a response or an answered ping moves.
