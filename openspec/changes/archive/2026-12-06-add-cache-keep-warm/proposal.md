# Proposal

## Why

A 1-hour prompt cache lapses while the person is away from a session: between turns, during a turn that stopped to wait for an answer or a permission, or while background subagents work on caches of their own. The next message then writes the whole conversation to the cache again, which the cache pill can only warn about (`expired · 741k to rewrite`). Claude Code offers mods `$.model.fork`, a tool-less request over the main thread's last request whose prefix the API serves from the cache, so one small request renews the cache without adding anything to the conversation. The cache-tax mod (`karanb192/cache-tax`) warms the cache this way from a `/keepwarm` command; this change puts the same idea behind one button on the cache pill's hover card, for the person who starts a turn and walks away for a couple of hours.

## What Changes

- Add a `keep warm 8h` button to the cache pill's hover card, for a 1-hour cache while the pill shows the time left or the warning near expiry, during a turn as well as between turns. It is not offered for a 5-minute cache, after a compaction, once the cache expired, after a model switch, before Claude Code reports the cache in the running process, or before a turn of the conversation has ended with a reply.
- A press arms a fixed 8-hour window from the press. While it lasts, whenever 10 minutes are left on the cache (the moment the pill turns amber), the block sends one ping: `$.model.fork` with a fixed prompt asking for one word, no effort and no tools. It reads the conversation from the cache and renews it; nothing reaches the conversation or the transcript. A message the person sends renews the cache itself, so the next ping follows the new expiry; the window's end does not move. A ping that falls due reads the expiry again first, and goes out only if nothing renewed the cache meanwhile.
- A ping refused by a busy or failing API is tried again after 1, 2 and 4 minutes, while it can still land before the expiry.
- Warming ends at the window's end or as soon as the next ping would fall after it, when the person presses `stop`, and with the running process (a restart, a resume, a rewind, a branch, a clear, an app quit). It stops with a reason in the card when a ping finds the cache already gone (it read nothing, or wrote a tenth or more of what it read), when a ping fails after its retries, when the cache's lifetime is no longer 1 hour, after a compaction or a model switch, when the cache expired before a ping could go out (a computer asleep), or when Claude Code has nothing to fork.
- While warming, the pill adds a `warming` mark beside whatever it shows, and the card adds the window's end and the next ping with a `stop` button, and how many pings went out and what they read.
- A ping is not one of the conversation's requests: it never counts as a miss and does not change what the next main-thread request is compared with.
- Widen the band's "Observe only" requirement: the keep-warm pings, sent through Claude Code's own client after a press, are the mod's only requests. Widen "Band buttons act only when pressed": a press may start work that goes on after it, as its label says, until it ends or the person stops it.

Out of scope:

- A `/keepwarm` command, other window lengths, and a window kept across a restart or a resume.
- 5-minute caches: warming one for 8 hours would take more than 100 pings.
- A spending cap, prices in dollars, and a guard that asks before a cold send.
- Detecting or deferring to cache-tax when both mods are installed.
- Terminal drawing, languages and settings.

## Capabilities

### New Capabilities

None. Warming is part of the cache pill and lives in its block.

### Modified Capabilities

- `cache-block`: the hover card's `keep warm 8h` and `stop` buttons, the 8-hour window and its pings, when warming stops, the `warming` mark and card lines, and pings kept apart from miss detection.
- `session-band`: "Observe only" allows the keep-warm pings as the mod's only requests; "Band buttons act only when pressed" allows a press to start work that goes on until it ends or is stopped.

## Impact

- Code: `src/cache/` gains the window, its timer, the ping and the readback judgement (`warm.ts`, pure parts tested alone); `view.ts` and `pill.tsx` gain the button line, the armed lines and the mark; `block.ts` stops warming on a compaction or a model switch, and marks in the kept `cache` value once a turn ends with a reply. `types/index.d.ts` declares a session value for the window, written without `lasts` through a helper of its own, and the kept value's `replied` flag. `src/testkit.ts` gains a stand-in for `$.model.fork`. The README says what the button does and costs.
- API: `$.model.fork`, a second `$.clock.after` timer. No new hook event beyond what the cache block already hears, unless the probe shows one is needed.
- Cost: each ping is a model request billed as a read of the cached conversation plus a few tokens of its own, and counts toward the plan's limits; an 8-hour window sends at most 10.
- Risk: the first task's probe (design, Findings) found that a fork answers while a turn waits for the person, raises no `turn.step`, and moves Claude Code's cache expiry at once. Whether a ping renews the 1-hour cache past the hour is run (b) of that probe; should one not, the next ping's readback stops warming.
- Overlap: `add-seven-day-block` also changed "Observe only" and was archived first, as this change's text assumes.
