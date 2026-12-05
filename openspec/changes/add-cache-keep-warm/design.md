# Design

## Context

See proposal.md for why, and specs/cache-block/spec.md for what the button, the pings and the card do. The cache block (`src/cache/`) draws the pill from Claude Code's figures read while drawing (`$.session.usage().promptCache`), the time, the model and the value it keeps with the conversation (`cache`). Its hooks are `turn.step` (main thread), `session.compact` under a matcher, `command.run` on `model`, `session.measure` on `promptCache`, `session.end` and the restore's `state.set`. One timer, armed by each drawing, redraws the pill when its text would next change. The band's hover card already draws a button at the end of a line (`CardLine.button`), added for the subagents block.

The cache-tax mod (`karanb192/cache-tax`, MIT, read on 5 December 2026) warms the cache from `/keepwarm`. Its timer fires 50 minutes after the main thread's last request and sends `$.model.fork({ prompt: 'Reply with the single word: warm' })`. It stops when the readback shows a read of nothing, or writes of a tenth or more of the read. It retries a 429, 529 or 5xx after 1, 2 and 4 minutes while a ping can still land a minute before the expiry. On `nothing-to-fork` it waits for the next turn. It caps a break's ping spend at half a rewrite, and it warms 1-hour caches only. One recorded run, on a build before this one: the fork read 157k tokens, and Claude Code's own countdown went back to 58 minutes. This design takes the ping, the readback rule and the retries, and leaves the command, the spending cap and the price table.

These are the API facts this design leans on, from the typings of the build this mod runs on (Claude Code 2.1.335):

- `$.model.fork({ prompt, effort? })`: "one tool-less completion over the session's OWN transcript as the main thread last sent it, so the API serves that prefix from its cache". It resends the main thread's last request (model, system prompt, tools, messages) with `prompt` after it. Every tool is denied, its own tail is never cached, and the prefix is billed afresh once the entry lapsed, after `/model`, or in a cloud session that continues a chat. It resolves, never null:
  - the reply: `isAnswered: true`, `text`, `usage` (`input_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `output_tokens`), `effort`;
  - `isAnswered: false` with `reason`: `api-error` (with `status`, null when no HTTP status came, and `error`), `empty-reply`, `aborted` (the turn whose hook forked was interrupted), or `nothing-to-fork`. `usage` rides every arm but the last.
  - `nothing-to-fork`: no snapshot of the main thread to share. "Until a turn has run to its end, that is while none of its requests is out", on a host that keeps none, after `/clear`, after a resume that starts afresh, and once the process is exiting. Whether a turn waiting for a permission or an answer counts as run to its end is not clear from that text (Risks).
  - `effort`: a level other than the session's costs a cache write of the whole conversation on a model without per-message effort. The typings' advice: name no effort, and ask for haste in the prompt instead, which moves nothing ahead of the prompt.
  - An answered fork counts toward the session's cost and token metrics. Nothing caps it per call.
- `promptCache.expiresAt`: "Each request moves it, inside a turn and between turns". Whether a fork is such a request is not said (Risks).
- `$.state` without `lasts`: the session's value, held by the host. It survives a hot reload of the mod, not a new process. A `get` made while drawing subscribes the drawing, and a later `set` redraws it.
- `$.clock.after(ms, fn)`: a one-shot timer that can be cancelled. The old copy's timers end on a hot reload.
- A Button in a hover card can be pressed: the pointer reaches it without the card closing (add-subagents-block, Findings).

## Goals / Non-Goals

**Goals:**

- One ping per lapse avoided: a ping goes out only when 10 minutes or less are left, so an 8-hour window sends at most 10.
- The view stays a pure function: the figures, the time, the model, the kept value and the warming value give the pill's state, text, mark and card lines, tested without the engine.
- Every ping is checked before it goes out against what would make it a full rewrite (expired, compacted, another model, another lifetime), and its readback is checked after.
- Warming survives a hot reload of the mod and nothing else.

**Non-Goals:**

- Nothing kept with the conversation and nothing in the store: the warming value is a session value written without `lasts`.
- No new hook event: the cache block's existing hooks gain the few checks warming needs.
- No dollar figures and no estimate of what a ping costs before it goes out.

## Decisions

### Layout

```
src/cache/warm.ts       the warming value, its write helper and its check; the press and stop
                        handlers; the ping timer; the ping and the readback judgement
                        (pure parts: next ping time, ends, readback, retry delay)
src/cache/view.ts       + the button line, the warming lines, the stop reason line, the mark
src/cache/pill.tsx      + reads the warming value, draws the mark and the buttons, arms the ping timer
src/cache/block.ts      + stops warming on a compaction, a model switch or another lifetime;
                        clears a stop reason on a main-thread response; keeps a ping out of turn.step
types/index.d.ts        + the session value `warming`
src/testkit.ts          + a stand-in for $.model.fork
```

### The ping: `$.model.fork`, no effort, a prompt asking for haste

```
$.model.fork({ prompt: 'You have no tools here. Reply with the single word warm, ' +
                       'straight away, without thinking it over.' })
```

It reads the main thread's last request from the cache and so renews it, adds nothing to the conversation, and runs no tool. No `effort`: a level other than the session's could write the whole conversation again (Context). The prompt keeps the answer short whatever the session's effort.

Alternatives considered:

- `$.prompt.submit`: a real user turn. Rejected: it shows in the transcript, the model answers and may use tools, and every later request carries the ping.
- `$.agent.spawn({ subagentType: 'fork' })`: rejected. It runs with tools in the background, caches its own tail, shows in the subagents pill, and its end reaches the main conversation as a `<task-notification>` row that starts a turn (add-subagents-block, Findings).
- `$.model.complete`: rejected. It sends no history, so it reads none of the conversation's cache.
- A `/keepwarm` command, as cache-tax has: out of scope (proposal). It would run the same fork and fail where the button fails.

### When a ping goes out

```
press            ping when 10 min are left           ping           window ends
  |--------------------------|-------------------------|----------------|
  t                       expiry-10m              (new expiry)-10m     t+8h
                             |                         |
                             +-- renews: expiry = sent + 1h
  a main-thread response moves the expiry: the next ping moves with it
  the next ping would fall after t+8h: warming ends
```

The next ping is due at `expiresAt - 10 min`, or at the pending retry's time, or at once if that has passed. The threshold is the pill's own warning threshold, so the amber state lasts only as long as a ping takes. 10 minutes leaves room for the three retries (1 + 2 + 4 minutes) and the last minute kept free. Pinging later would not save a ping in 8 hours; pinging earlier would add some.

Before each ping, `warm.ts` checks, in this order, and ends or stops instead of pinging:

1. The window has ended: end (the value goes to null).
2. The lifetime is not `1h`: stop, `lifetime`.
3. The kept value says `compacted`, or the figures have no `recacheTokens`: stop, `compacted`.
4. The session's model is not the kept value's: stop, `model`.
5. The expiry has passed (a timer that fired late, a computer asleep): stop, `expired`.
6. More than 10 minutes are left and no retry is due: arm the timer again and return.
7. The ping would fall after the window's end: end.

Only one ping is out at a time (a module flag). The result is applied only when the warming value is still the one the ping was sent for (same `armedAt`): a stop, a new press or a new session meanwhile drops it.

### The readback

| Result | Warming |
|---|---|
| answered, or `empty-reply`/`aborted` with `usage`: read > 0 and write < read / 10 | goes on: `pings + 1`, `read + cache_read_input_tokens`, `warmedAt` = when it was sent |
| any result with `usage` showing read 0, or write >= read / 10 | stops, `gone` |
| `api-error` with status null, 429 or 5xx | retried after 1, then 2, then 4 minutes, each only if it goes out at least a minute before the expiry; else stops, `failed` with the status and retries |
| any other `api-error`, or no `usage` | stops, `failed` with the status |
| `nothing-to-fork` | stops, `nothing-to-fork` |

After a ping that goes on, the new expiry is taken as `warmedAt + 1 h` for the end check (rule 7), since Claude Code's figures may arrive with the next measurement or not at all (Risks).

### The warming value

A session value, `warming`, never written with `lasts`, through one write helper that says why: warming is work of the running process, and a rewind, a branch, a resume or a restart must never bring an old window back. Declared in `types/index.d.ts`:

```
Warming =
  | { state: 'on', armedAt, until, pings, read, retries, retryAt | null, warmedAt | null, sessionId }
  | { state: 'stopped', reason: 'gone' | 'failed' | 'lifetime' | 'compacted' | 'model'
      | 'expired' | 'nothing-to-fork', status | null, retries, sessionId }
  | null
```

A value of another session (one a `/clear` left behind in the same process) reads as null, as the kept `cache` value does. The value is checked when read, as every value is: a malformed one reads as null.

Who writes it:

- the `keep warm 8h` press: `on`, `armedAt` = now, `until` = now + 8 h;
- the `stop` press, the window's end, and the end after the last ping: null;
- `warm.ts` after each ping: the counts, the retry, or `stopped`;
- the hooks below: `stopped`, or null in place of a stop reason.

### Hooks: the cache block's existing ones

- `session.compact` (existing matcher): after a main-thread compaction, warming `on` becomes `stopped: compacted`.
- `command.run` on `model`: once the command has run, warming `on` becomes `stopped: model` when `$.session.model()` is no longer the kept value's model. Rule 4 still checks at each ping, for a switch that did not come through `/model`.
- `session.measure` on `promptCache`: warming `on` becomes `stopped: lifetime` when the figures' `ttl` is `5m`. It also arms the ping timer again, since the expiry moved.
- `turn.step`, main thread: after a response, a stop reason goes (the value becomes null). If the probe shows that a fork raises `turn.step` with no `agentId`, the hook passes a step through unjudged while a ping is out (decided by task 1.2).
- `session.end`: cancels the ping timer too.

Each hook still resolves to what `next(e)` resolved to.

### The ping timer

One `$.clock.after` timer for pings, apart from the redraw timer. `armPing($)` reads the warming value, the figures and the time, cancels the timer, and sets it for the next ping's delay (zero when due), or none while warming is not `on`. It is called by the `keep warm 8h` press, at the end of each ping, by the `session.measure` hook, and by each drawing. Calling it from the drawing alone would not do: the band may not draw while the app is hidden. Calling it from the drawing too re-arms the timer after a hot reload, since the band draws as soon as the mod loads.

Alternative: one timer for both redraws and pings, since the warning threshold falls on a redraw. Rejected: the redraw timer is armed only by drawing, and a ping must not depend on drawing.

### Pings kept out of the cache value

A ping writes nothing to the kept `cache` value: its `cached`, `model`, `miss` and `expiresAt` stay as the last main-thread request left them. So the next main-thread request is compared with that request, and the miss mark stays until the next turn's first response. The ping's read is near the kept `cached` anyway: it reads exactly the main thread's last request.

### The expiry the pill draws after a ping (decided by the probe)

If Claude Code moves `promptCache.expiresAt` after a fork and raises `session.measure` for it, the pill draws Claude Code's figure, as today. If it does not, `drawnFigures` takes the later of Claude Code's expiry and `warmedAt + 1 h`, so the pill never shows `expired` over a cache a ping renewed. The `cacheState` order is unchanged either way.

### Drawing

- The button line: `Keep it warm while you're away` with `keep warm 8h` (key `warm`). Shown when the state is `warm` or `near-expiry`, the drawn figures are Claude Code's (not kept), `ttl` is `1h`, and warming is not `on`.
- While `on`: in its place, `Warming until 22:40 · next ping at 15:20` with `stop` (key `warm-stop`), then dimmed `No ping yet`, `1 ping read 741k` or `3 pings read 2.2M`. The next ping is the retry's time when one is pending, else `expiresAt - 10 min`.
- While `stopped`: dimmed `Warming stopped: <reason>`, where the reasons read `the cache was already gone`, `the ping failed (529) after 3 retries` (`the ping failed (403)`, `the ping failed` with no status), `the cache lasts 5 minutes now`, `compacted`, `model changed`, `the cache expired before the next ping`, and `nothing to fork until the turn ends`. With the reason line, the button line shows when its own conditions hold.
- Order in the card: the state lines, the warming lines, `As the last response left it`, then the miss lines.
- The pill's mark: `warming`, medium weight, dimmed, after the text and before `missed`.
- Presses are guarded: a rejected write or call changes nothing, and the card shows what the value says.

## Risks / Trade-offs

- [A fork may not renew the 1-hour cache in this build: forks may go out with another cache lifetime] → Probe task 1.1, question 1. If a fork does not renew it, stop and revisit the change with the person: no button is better than a button that bills reads for nothing.
- [Claude Code may not move `expiresAt`, or raise `session.measure`, after a fork] → The pill falls back to `warmedAt + 1 h` (see the expiry decision). Probe, question 2.
- [A fork may raise `turn.step` with no `agentId`, which the block would judge as a main-thread request and which would drop the miss mark] → The `turn.step` hook passes steps through unjudged while a ping is out. Probe, question 3.
- [A fork may answer `nothing-to-fork` while a turn waits for a permission or an answer, the case the person named] → Probe, question 4. If it does, the stop says so, and the card should say before the press that warming waits for the turn to end. That would change the spec, so revisit it with the person.
- [Pings count toward the plan's limits, by a weight nobody documents] → At most 10 per window, and the card counts what they read. The five-hour and seven-day pills show the effect.
- [An 8-hour window may run while nobody comes back, such as a session left open overnight] → Accepted: at most 10 reads of the context. The `warming` mark shows it is on, and `stop` ends it.
- [A computer asleep fires the timer late] → Rule 5 checks the expiry before a ping, so no ping goes out onto a cold cache.
- [A ping in flight across a hot reload] → The old copy's result is applied only if `armedAt` still matches. A second ping from the new copy is blocked only by the new copy's own flag, so at worst two pings go out at once, once.
- [cache-tax installed beside this mod would ping too] → Out of scope. Pressing the button there adds at most one more ping per lapse.
- [`add-seven-day-block` also changes "Observe only"] → This change's text includes the 7-day reading and assumes that change is archived first. If this one goes first, drop the 7-day words from it before archiving.

## Migration Plan

None beyond loading the mod as before. Nothing is kept with the conversation and nothing goes into the store. To roll back, remove the button line from the view; the warming value then stays null and no ping goes out.

## Open Questions

- The `warming` mark's look and the card lines' wording, tuned in the app.

## Findings

To be filled in by task 1.1.
