# Design

## Context

See proposal.md for why. The band (`src/band.tsx`) asks each block in `src/blocks.ts` for a pill and lays them out; the context block (`src/context/`) is the only block so far and keeps one value with the conversation through a single write helper. This change adds `src/cache/` beside it.

The reference mod (`augiefra/claude-mods`, token-weather-usage) builds its cache pill from per-request token counts alone: it guesses the lifetime from environment variables and the plan, then corrects the guess from the timing of hits and misses. It works out the expiry from the last request's start, detects misses with its own rule, guesses their cause, prices everything from a table of its own, and keeps it all in `$.store`. The build this mod runs on (Claude Code 2.1.335) reports most of that itself. These are the API facts this design leans on, from that build's typings:

- `$.session.usage().promptCache` (also on `session.measure`): the main conversation's prompt cache, absent before its first response:
  - `isWarm`;
  - `expiresAt` in `$.clock.now()`'s milliseconds, absent when nothing is cached; every request moves it, inside a turn and between turns;
  - `ttl`: `5m` or `1h`;
  - `lastMissCauses`: the causes of the latest miss, from a closed set of 18;
  - `recacheTokens`: the tokens the next request caches again if the cache is cold, absent from a rewrite of the conversation (a compaction, cleared tool results) until the next response.
- `lastMissCauses` describes the latest miss, not the latest request: it stays set after later requests that read the cache. The typings say to read `$.session.usage()` after `turn.step`'s `next` for a figure per request.
- `turn.step` resolves each request's `usage` (`input_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `model`), null when no response arrived. Its input carries `turnId` and `agentId`. `turn.complete`'s `usage` is summed over the turn, so it hides a miss among the requests that hit.
- `session.measure` names the units that moved in `changed`; `promptCache` is one of them.
- No plugin event reports a model switch: `PostModelSwitch` is a settings hook only, and `config.set` covers `/config` rows. `$.session.model()` returns the main loop's model as `/model` shows it.
- `$.clock.after(ms, fn)` calls `fn` once and returns a timer that can be cancelled. `$.ui.invalidate("ui.render")` redraws.
- A value kept with `lasts: "transcript"` joins the transcript once per turn, as the hooks left it, however often it is written.

## Goals / Non-Goals

**Goals:**

- Claude Code's figures are read while drawing: what the pill shows of the cache's time and size is Claude Code's current answer whenever it gives one. Only after a restart or a resume, until the next response, does the pill draw from the expiry and lifetime the last main request left, which the block keeps.
- The block keeps only what Claude Code does not keep for it: what the last main request left in the cache, its expiry and lifetime, the model it was sent with, the current turn's miss, and whether a compaction came since that request.
- The pill's state and text are a pure function of the figures, the time, the model and the kept value, tested without the engine.

**Non-Goals:**

- No environment variables read: Claude Code already resolves the lifetime and whether caching is on.
- No `$.store`, no settings, no terminal drawing.

## Decisions

### Layout

```
src/cache/block.ts      the turn.step, session.compact, session.measure, command.run,
                        session.end and state.set hooks; the kept value, its write helper and its check;
                        the redraw timer
src/cache/view.ts       pure: figures + now + model + kept value -> state, pill text, card lines
src/cache/causes.ts     the 18 miss causes in plain words
src/cache/format.ts     minutes left, clock time
src/cache/hourglass.ts  the icon and its colors per state
src/cache/pill.tsx      draws the view as a Pill and arms the redraw timer
src/blocks.ts           one more line, after contextPill
types/index.d.ts        the kept value `cache` beside `reading`
```

Token counts use the context block's `short` (`src/context/format.ts`), imported as it is. Alternative: move `short` to a shared module first. Rejected for this change: it would touch the context block for no change in behavior. It can move when a third block needs it.

### States read from Claude Code's figures while drawing

The pill reads `$.session.usage().promptCache`, `$.clock.now()`, `$.session.model()` and the kept value, and `view.ts` picks the first state that applies:

```
promptCache absent, or no expiresAt:
  the kept value holds expiresAt and ttl        -> the states below, drawn from them
  the kept value holds a miss                   -> `missed` alone     (amber mark, dim icon)
  otherwise                                     -> hidden
kept compacted, or recacheTokens absent         -> compacted          (dim)
expiresAt <= now                                -> expired            (red)
kept model set and != $.session.model()         -> model changed      (amber)
expiresAt - now < 10 min (1h) / 1 min (5m)      -> near expiry        (amber)
otherwise                                       -> time left          (calm)
+ the kept value holds a miss                   -> amber `missed` beside any of them
```

Claude Code reports no figures after a resume, a restart, a rewind or a branch until the next response (task 1.1), and that response is also the one that ends the last turn's mark when it does not miss. So without the figures the kept miss shows alone, as decided with the user after task 1.1.

After the walk-through (task 6.2) the user asked for more after a restart: the block now keeps the expiry and lifetime Claude Code reported after the last main request, and without Claude Code's figures the pill draws from them, with `recacheTokens` standing as the kept `cached`, and the card adds `As the last response left it`. The kept expiry misses only the few seconds Claude Code's own requests after a turn add. The restore hook drops both from a value restored into a rewind or a branch: the expiry at that point is only a lower bound, since later requests of the conversation read that part of the cache and renewed it. There the miss shows alone, as before.

Minutes are rounded down, so the pill never shows more time than is left. "At stake" and "to rewrite" are `recacheTokens`. Expiry is judged on `expiresAt` against the clock, not on `isWarm`: `isWarm` was true at the reading, and the drawing may come later.

Alternative: keep the figures in state at each `session.measure`, as the reference keeps its own. Rejected: the figures are free to read, and a copy could only fall behind them.

### A request is judged at turn.step, main thread only

The block hooks `turn.step` and passes subagents' requests (`agentId` set) straight on. For a main-thread request:

1. Before `next(e)`, it reads `$.session.model()` and `promptCache`. The model goes into the kept value afterwards: it is the model this request writes its cache for. The conversation was rewritten since the last response when the kept value says a compaction came, or when `promptCache` is present without `recacheTokens` (a compaction, or cleared tool results, which raise no `session.compact`).
2. After `next(e)`, when `usage` is null (no response), it changes nothing.
3. `read` is `cache_read_input_tokens`. The basis is the kept `cached`: what the previous main request read and wrote. It is none when the conversation was just rewritten, or nothing is kept: a new conversation, a clear, or a malformed value.
4. With a basis, `read < basis × 3/4` is a miss. The block then keeps the causes Claude Code gave for this request: `$.session.usage().promptCache.lastMissCauses` after the response, when it differs from the one read before the request (step 1), each cause in the known set or else `unknown`. Unchanged causes are not taken: Claude Code keeps an earlier miss's causes through the requests that hit after it, so they may be that miss's (found in the code review after task 7). When the request's model (step 1) is not the kept `model`, `model_changed` joins them: Claude Code does not always give causes, and the block reads the model itself (decided after task 6.2). With none given or known, it keeps no cause, and the card says the cause is unknown.
5. It writes the kept value:
   - `cached`: `read + cache_creation_input_tokens`;
   - `model`: from step 1;
   - `expiresAt` and `ttl`: from `promptCache` after the response, null when absent;
   - `compacted`: false;
   - `miss`: this turn's. A miss joins a miss already kept for the same `turnId`: causes united, `written` summed. With no miss, a miss kept for this `turnId` stays, and one kept for another turn goes.

A request is never judged against a subagent's, since those never touch the kept value. Passing the result on unchanged keeps the band's "observe only" requirement.

Alternatives:
- The reference's rule: under 50% of the request's own prompt read from cache, and over 1,000 tokens written. Rejected: a large tool result in a small conversation reads all of the cache and still writes more than it read.
- Under half of the basis, as first planned. Rejected after the walk-through (task 6.2): the system prompt and tools, about 50,000 tokens, stay cached for every session in the folder, so a model switch in a short conversation read 65% of its basis and was not marked. In the probe, every request that was not a miss read 98% to 100% of its basis; the user chose three quarters.
- Watch `lastMissCauses` change on `session.measure`. Rejected: two misses in a row with the same cause leave it unchanged.
- The engine's `recacheTokens` as the basis. Rejected: it may be absent after a resume, which is when a lapsed cache is most likely to be missed. The kept `cached` comes back with the conversation.

### A compaction is kept as well as read

The block hooks `session.compact`. For a compaction of the main conversation (`manual`, `auto`, or `plugin` when a mod starts one; not skipped) it writes the kept value again with `compacted: true`, and the next main request writes it false. With nothing kept it writes nothing, and the missing `recacheTokens` still shows the state. The view shows `compacted` when either says so.

Task 1.1 showed why `recacheTokens` alone is not enough. It was still there when the hook's `next` resolved and went about ten seconds later with no event, so the pill would have shown `compacted` up to a minute late. And it does not survive a swap, so a rewind or a branch to just after a compaction would judge its first request against the conversation before the compaction. The kept flag redraws the pill at once and comes back with the conversation.

The hook's matcher, `{ trigger: ["manual", "auto", "plugin"] }`, leaves out `precompute` and keeps the hook apart from the context block's: one plugin may not register an event twice under the same matcher, or twice without one.

### The miss mark is per turn

Recording a miss per request, as the reference does, loses it a few seconds later. A turn usually has several requests, and the one after a miss reads the cache it just wrote. Keyed by `turnId`, the miss stays from that request until the first response of the next main-thread turn, as the spec says.

### The model warning compares two readings of the same figure

The kept `model` is `$.session.model()` as it stood when the last main request was sent, and the drawing compares it with `$.session.model()` now. Two readings of the same figure differ only after a real switch. The response's `usage.model`, by contrast, is the API's id, which may carry a date, a provider prefix or a gateway's other model, and would give false warnings. The warning applies only while the cache is warm and the conversation was not rewritten (the order above).

The app does not redraw the band on a switch. The picker runs `/model`, so a `command.run` hook matching `command: "model"` redraws once the command has run, and the warning shows at once (decided after task 6.2). A switch made another way shows at the next redraw: while the cache is warm the timer redraws at least once a minute.

### One kept value, always written with `lasts: "transcript"`

```
cache: null | {
  cached: number,             tokens the last main request read and wrote
  model: string,              $.session.model() when it was sent
  miss: null | {
    turnId: string,           the turn that missed
    causes: MissCause[],      known causes only, possibly none
    written: number           tokens the turn's misses wrote, summed
  },
  compacted: boolean,         a main-thread compaction came after that request
  expiresAt: number | null,   promptCache.expiresAt after that request
  ttl: '5m' | '1h' | null,    promptCache.ttl after that request
  sessionId: string           the session whose conversation it belongs to
}
```

As in the context block: one write helper that always passes `lasts: "transcript"`; a read that takes only a value whose `sessionId` is this session's (a `/clear` in the same process leaves the old one); and the block's own `state.set` hook for a value the engine restores. The hook passes on a well-formed value from this session as kept. A well-formed value from another session (a rewind or a branch, made as a fork) it passes on under this session's id, without its `expiresAt` and `ttl` (only a lower bound at that point): unlike the context block's change, nothing else in it is measured across the swap. A malformed value becomes `null`.

The check: `cached` a non-negative safe integer; `model` a string of at most 200 characters; `miss` null or an object with a non-empty `turnId` of at most 200 characters, `causes` an array of known causes without repeats, and `written` a non-negative safe integer; `compacted` a boolean; `expiresAt` null or a non-negative safe integer, and `ttl` null, `5m` or `1h`, both read as null when absent (values kept before these two were added); `sessionId` as in the context block. Anything else counts as nothing kept. The transcript can be read and edited by the model's tools or by anyone with the file.

Writing at every main request is cheap: the engine joins the value once per turn.

### Redraws: kept value, figures, and a one-shot timer

- The kept value: the pill reads it while drawing, so a write redraws it. A main request writes it after its response, when `$.session.usage()` already holds the figures that response left.
- A model switch: the `command.run` hook on `model` calls `$.ui.invalidate("ui.render")` after the command has run.
- The figures: a `session.measure` hook matching `changed: "promptCache"` calls `$.ui.invalidate("ui.render")`. A measurement raised during a response still carries the figures from before it; the ones the response left come with the next, at the latest right after `turn.complete` (task 1.1).
- Time: a module-level one-shot `$.clock.after` timer set for the next moment the pill's text changes. While warm, that is when the minutes shown drop (`expiresAt - m × 60 s`, with `m` the minutes now shown), or at `expiresAt` under a minute. The warning threshold falls on one of those minutes. With nothing left to count down (hidden, the mark alone, compacted, expired), no timer runs. Each drawing arms it again from the figures it read: the timer firing redraws, and that drawing sets the next one. `session.end` cancels it. The callback calls a top-level function with `$`, as the validator requires.

The drawing arms the timer, not `session.start` as first planned: one plugin may not hook `session.start` twice without a matcher, and the context block holds that hook. The drawing also covers a reload, since the band draws as soon as the module loads (task 1.1), and runs no timer while nothing is drawn. `expiresAt` also moves by itself after a turn (task 1.1), so each timer reads it afresh when it fires.

Alternative: `$.clock.every(60_000)`, or the reference's 10-second interval. Rejected: a fixed tick is up to a period late at each boundary, so a rounded-down minute would show more time than is left. The one-shot timer runs once a minute, and only while there is a countdown.

### Text, card and icon

`view.ts` returns the pill's parts and card lines as the spec words them. Clock times come from `Intl.DateTimeFormat` with hour and minute, 24-hour. The causes in plain words:

| cause | words |
|---|---|
| `system_prompt_changed` | system prompt changed |
| `tools_changed` | tools changed |
| `model_changed` | model changed |
| `fast_mode_changed` | fast mode changed |
| `cache_scope_or_ttl_changed` | cache settings changed |
| `betas_changed` | API betas changed |
| `effort_changed` | effort changed |
| `thinking_mode_changed` | thinking changed |
| `thinking_display_changed` | thinking display changed |
| `auto_mode_changed` | auto mode changed |
| `overage_changed` | extra usage changed |
| `extra_body_changed` | request options changed |
| `defer_loading_changed` | deferred tools changed |
| `messages_rewritten` | messages rewritten |
| `ttl_expired_5m` | expired after 5 minutes |
| `ttl_expired_1h` | expired after 1 hour |
| `likely_server_side` | likely on the server's side |
| `unknown` | unknown cause |

The icon is an hourglass drawn for this mod: the context pill's Storm weather is already a bolt, which is the reference's cache icon. It takes the state's color (calm, amber, red, or dim grey), and so does the pill's tint. The colors are tuned by eye in light and dark themes, as the context pill's were.

## Risks / Trade-offs

- [After a resume, a restart, a rewind or a branch Claude Code reports no figures until the next response (task 1.1)] → The pill is hidden until then, or shows the kept miss alone. Misses are still judged from the kept `cached`.
- [After expiry the figures might drop `expiresAt`] → Task 1.1 showed they keep it, with `isWarm` false, so expiry is judged on it as planned.
- [`recacheTokens` goes only seconds after a compaction, with no event, and not across a swap (task 1.1)] → The kept `compacted` flag.
- [The card's clock times assume the computer's time zone] → Task 1.1 showed that `Intl.DateTimeFormat` uses it.
- [The app does not redraw the band on a model switch (task 1.1)] → The `command.run` hook on `model` redraws it. A switch made another way than `/model` shows within a minute, accepted with the user.
- [The model warning covers the model only; effort, fast mode, thinking and tool changes also break the cache] → Accepted with the user. The miss mark names them after the fact: in task 1.1 a switch from Opus to Sonnet gave `effort_changed` and `auto_mode_changed` as well.
- [A rewind or a branch may rewrite the conversation on its first request: in task 1.1, both to just after a compaction, they did; in the walk-through a rewind to an ordinary point read all of it] → When it does, it shows as a miss, and since Claude Code gives no causes for a new process's first request, the card says the cause is unknown. Accepted with the user: the tokens it wrote are real. A rewind or a branch to just after a compaction is not judged, through the kept `compacted` flag.
- [After a restart the next message may still rewrite part of the cache: in the walk-through one session's first message after a restart read 52,392 of 76,110 tokens] → The kept countdown is about the cache's lifetime, as Claude Code's own is within a session. A rewrite of over a quarter shows as a miss after the fact.
- [Claude Code's requests after a turn renew the cache by a few seconds that the kept expiry does not see] → After a restart the pill may count down a few seconds short, or show `expired` a few seconds early. Accepted.
- [Prompt caching turned off was not checked in task 1.1] → `promptCache` absent, or present without `expiresAt`, hides the pill, and requests that read and write nothing never count as misses.
- [Two misses in a row with the same causes] → The second's are not taken, since they cannot be told from the first's still reported: its card says `model changed` when the model changed, else `unknown cause`. Accepted.
- [A later build may add miss causes] → Unknown ones are kept as `unknown`, so a restored value stays well formed.
- [Cleared tool results show as `compacted`] → Accepted: Claude Code calls that clearing a microcompact, and the next message writes a new, smaller cache, as the card says.

## Migration Plan

None beyond loading the mod as before. The kept value is new, under its own key: transcripts from before this change have none, so their first main request is not judged. To roll back, remove the block's line from `src/blocks.ts` and its hooks from `src/index.ts`. Values already in transcripts stay, unread and harmless.

## Open Questions

- The exact hourglass drawing, colors and tints, tuned by eye in the app.

## Findings

From the task 1.1 probe, run in the desktop app on 5 December 2026 (Claude Code 2.1.335, Windows, time zone Europe/Warsaw). The probe logged, in every session, each `turn.step` (the model and `promptCache` before `next`, `usage` and `promptCache` after), each `session.measure`, `turn.complete` and `session.compact`, `session.start` and `session.end`, every `AbovePrompt` drawing that read a model other than the last drawing's, and every 15 seconds `promptCache` and `$.session.model()` when either had moved. Steps run: a new session with three prompts (the first with tool calls), a minute with nothing sent, a switch to Sonnet in the model picker and back, `/compact` and one prompt, a rewind to just after the compaction and one prompt, the app quit and that conversation resumed with one prompt, a branch from just after the compaction with one prompt, and in a new session a prompt on Sonnet after a switch and one on Opus after switching back. Sessions open before the steps also showed a cache expiring overnight. Not run, by the user's choice: a prompt after expiry in the same process, and a session with caching off.

Time:

- `$.clock.now()` matches `Date.now()` to the millisecond. `Intl.DateTimeFormat` with `hourCycle: "h23"` formats in the computer's time zone (`22:42:33` for 21:42:33 UTC in Europe/Warsaw), so the card's clock times are right.

Figures:

- The cache lives 1 hour on this subscription (`ttl: "1h"`); every write was `ephemeral_1h_input_tokens`.
- `promptCache` is absent before the first response. After it: `isWarm`, `expiresAt`, `ttl` and `recacheTokens`, which equals the context size.
- After expiry `isWarm` is false, and `expiresAt` (now past) and `recacheTokens` stay. Expiry is judged on `expiresAt` as designed.
- `expiresAt` also moves with no main-thread `turn.step` and no `session.measure`: 3 to 12 seconds after a turn ends, a request outside the main loop reads the cache and renews it. A drawing and the timer read it fresh.
- `lastMissCauses` came with the prompt sent on Sonnet after the switch, which read nothing and wrote 76,842 tokens: `["model_changed", "effort_changed", "auto_mode_changed"]`, since the two models differ in their effort and auto mode too. It stayed set after the next request, which read the cache.
- No causes came with the first request after a compaction (read 0), a rewind (read 0), a branch (read 39,348 of 78,959), or a resume whose cache had expired (read 39,348 of 184,090). Claude Code gives none for the first request of a new process, nor for the rewrite a compaction makes.

`session.measure`:

- One raised while a request's response arrives carries the `promptCache` from before that request. The figures the request left come with the next one, at the latest right after `turn.complete` (`changed: ["promptCache"]`).
- None is raised when `expiresAt` moves on its own, at expiry, or when `recacheTokens` goes after a compaction.

Model switch:

- `$.session.model()` changes at once: the next 15-second reading after the switch had `claude-sonnet-5-5`. The picker runs `/model`, which the transcript records.
- The switch does not redraw the band: each first drawing that read the new model came 7 to 30 seconds later, when the prompt box was used again. The warning's lag is bounded by the timer, as accepted.
- Switching back before the expiry finds the earlier model's cache: back on Opus, the next request read 75,292 tokens, all that the Opus request before the switch had left, and so was not a miss against the Sonnet request's 76,842.

Compaction:

- Inside the `session.compact` hook, after `next`, `recacheTokens` was still there (77,796). Eleven seconds later it was gone, and it stayed absent until the next response. No event marks the moment.
- The first request after the compaction read nothing and wrote 78,141, and `promptCache` before it had no `recacheTokens`, so that check works within the process.

Rewind, branch and resume:

- Each started a new process (`session.end` with reason `other`), as the add-context-block probe saw. In all three `promptCache` was absent at `session.start` and until the first response, so the pill is hidden until then (the first risk's fallback).
- At the rewind's `session.start` `context.tokens` was absent too, unlike the add-context-block probe; at the resume's it read 78,719.
- The resume, under the same session id, read 78,717 of 78,719 tokens on its first request: a resume keeps the cache.
- The rewind and the branch, each under a new session id and both to just after the compaction, read 0 and 39,348 tokens on their first request (39,348 is what every session in the folder read first, whatever its conversation) and wrote the rest again. The figures that said the conversation was compacted did not survive the swap.

Walk-through (task 6.2), 5 December 2026, in sessions on Haiku:

- A rewind (or branch) to an ordinary point kept the cache: the forked conversation's first request read 76,107 of the 76,107 tokens the point had cached, so it was rightly not a miss. The probe's swaps, both to just after a compaction, had rewritten it.
- After an app restart one conversation's first request read 76,855 tokens, all of its cache; another read 52,392 of 76,110 and wrote 24,593 again.
- The pill was hidden after a restart, a rewind and a branch until the next response, as designed then. The user asked for the cache to show after a restart from the last response's expiry; see "States read from Claude Code's figures while drawing".
- The model warning came late, at the next minute or when the prompt box was used. The `/model` redraw answers it.
- After a switch, a miss's card said `unknown cause`. That session was not kept, so Claude Code's figures for it are not known; the block now adds `model_changed` itself when the model changed.
- After the fixes, a switch from Haiku to Sonnet in a short conversation was not marked: the Sonnet request read 49,638 of the 76,107 tokens Haiku had cached (65%, the system prompt and tools other sessions keep cached) and wrote 27,803 again, above the half the miss rule then asked for. The rule is now three quarters.
