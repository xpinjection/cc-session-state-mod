# Proposal

## Why

Claude Code keeps the start of the main conversation in the prompt cache for 5 minutes or 1 hour after each request. Once that lapses, or after a model switch, the next message writes the whole context to the cache again: on a long thread that is hundreds of thousands of tokens, at write price and against the plan's limits. Nothing in the desktop app shows how long the cache has left, so the person finds out only when it has already happened. Claude Code now reports the main conversation's cache to mods (its lifetime, when it expires, what it would write again and why the last miss happened), so a pill can show it without guessing.

## What Changes

- Add the cache block, the band's second pill, right after the context pill. Once the conversation has a cache, it always shows:
  - the time the cache stays warm, in whole minutes (`47 min`, then `< 1 min`);
  - near the end, the tokens at stake in amber (`4 min · 741k at stake`): 10 minutes before on a 1-hour cache, 1 minute before on a 5-minute one;
  - once expired, in red, the tokens the next message writes again (`expired · 741k to rewrite`);
  - after a compaction, dimmed `compacted` until the next message writes a new cache.
- Warn before sending, as soon as the model is switched while the cache is warm: in amber, `model changed · 741k to rewrite`. The hover card says that switching back before the expiry time finds the cache again.
- Mark a turn that missed the cache: an amber `missed` beside the countdown until the next turn, with Claude Code's causes (`tools changed`, `expired after 1 hour`) and the tokens written again in the hover card. When a request missed on another model than the one before it, the causes include `model changed`. After a rewind or a branch, until Claude Code reports the cache with the next response, the mark shows alone.
- After a restart or a resume, until Claude Code reports the cache with the next response, show the cache as the last response left it: its time left, or expired once that has passed.
- A hover card for every state with the expiry time, the lifetime and what lapsing would cost in tokens.
- Keep what the miss mark and the model warning need (the last main request's model, what it left in the cache and when that expires, the turn's miss, whether a compaction came since) with the conversation, as the context block keeps its reading, so a reload, a resume, a rewind or a branch brings back that point's.

Out of scope:

- Dollars: no price table. Claude Code gives mods no prices, and on a subscription the cache costs limits, not money.
- Advice on what to do (`/compact`, a new thread): the pill states the tokens and leaves the choice to the person.
- The share of each message read from the cache.
- Warnings before sending for the other changes that break the cache (effort, fast mode, thinking, tools): mods cannot read them all. The miss mark names them after the fact.
- Subagents' caches, which Claude Code does not report this way.

## Capabilities

### New Capabilities

- `cache-block`: the cache pill: what it shows in each state of the main conversation's prompt cache, the model-switch warning, the miss mark, its hover card, and how what it keeps follows reloads, resumes and conversation swaps.

### Modified Capabilities

None. The band already shows pills in a fixed order and only observes; the cache pill's place in that order is the cache block's own requirement.

## Impact

- New code: `src/cache/` (block hooks, pill, formatting, miss causes) and one line in `src/blocks.ts`; a second kept value in `types/index.d.ts`; tests beside each file.
- Hooks: the block adds `turn.step` (main-thread requests only, read after the response), `session.compact` (main thread, to mark a compaction at once), `session.measure` (to redraw when the cache figures move), `command.run` on `/model` (to redraw the warning at once), `session.end` (to stop the timer) and its own `state.set`. Every hook passes its event on unchanged. The one value it rewrites is its own kept value as Claude Code restores it, to check it.
- Timer: the mod's first. A one-shot timer redraws the pill when its text would change (the next minute, the warning threshold, the expiry), armed again by each drawing.
- Data: reads only Claude Code's prompt cache figures, each main request's token counts and the session's model. Keeps one small value with the conversation, joined once per turn, never read by the model. No network requests, no file reads, no store of the mod's own.
- Risk: the figures' behavior after a resume, a rewind and a branch, after expiry and with caching off is not documented; whether `$.session.model()` follows the app's model picker at once, and whether the card's clock times use the computer's time zone, are not either. The design lists these as live checks to run first.
