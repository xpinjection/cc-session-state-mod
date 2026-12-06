# Design

## Context

See proposal.md for why, and specs/cache-block/spec.md for what the button, the pings and the card do. The cache block (`src/cache/`) draws the pill from Claude Code's figures read while drawing (`$.session.usage().promptCache`), the time, the model and the value it keeps with the conversation (`cache`). Its hooks are `turn.step` (main thread), `session.compact` under a matcher, `command.run` on `model`, `session.measure` on `promptCache`, `session.end` and the restore's `state.set`. One timer, armed by each drawing, redraws the pill when its text would next change. The band's hover card already draws a button at the end of a line (`CardLine.button`), added for the subagents block.

The cache-tax mod (`karanb192/cache-tax`, MIT, read on 5 December 2026) warms the cache from `/keepwarm`. Its timer fires 50 minutes after the main thread's last request and sends `$.model.fork({ prompt: 'Reply with the single word: warm' })`. It stops when the readback shows a read of nothing, or writes of a tenth or more of the read. It retries a 429, 529 or 5xx after 1, 2 and 4 minutes while a ping can still land a minute before the expiry. On `nothing-to-fork` it waits for the next turn. It caps a break's ping spend at half a rewrite, and it warms 1-hour caches only. One recorded run, on a build before this one: the fork read 157k tokens, and Claude Code's own countdown went back to 58 minutes. This design takes the ping, the readback rule and the retries, and leaves the command, the spending cap and the price table.

These are the API facts this design leans on, from the typings of the build this mod runs on (Claude Code 2.1.335):

- `$.model.fork({ prompt, effort? })`: "one tool-less completion over the session's OWN transcript as the main thread last sent it, so the API serves that prefix from its cache". It resends the main thread's last request (model, system prompt, tools, messages) with `prompt` after it. Every tool is denied, its own tail is never cached, and the prefix is billed afresh once the entry lapsed, after `/model`, or in a cloud session that continues a chat. It resolves, never null:
  - the reply: `isAnswered: true`, `text`, `usage` (`input_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `output_tokens`), `effort`;
  - `isAnswered: false` with `reason`: `api-error` (with `status`, null when no HTTP status came, and `error`), `empty-reply`, `aborted` (the turn whose hook forked was interrupted), or `nothing-to-fork`. `usage` rides every arm but the last.
  - `nothing-to-fork`: no snapshot of the main thread to share. "Until a turn has run to its end, that is while none of its requests is out", on a host that keeps none, after `/clear`, after a resume that starts afresh, and once the process is exiting. The probe saw a fork answered while a turn waited on the person and while a request was out: only a new process before its first response had nothing (Findings).
  - `effort`: a level other than the session's costs a cache write of the whole conversation on a model without per-message effort. The typings' advice: name no effort, and ask for haste in the prompt instead, which moves nothing ahead of the prompt.
  - An answered fork counts toward the session's cost and token metrics. Nothing caps it per call.
- `promptCache.expiresAt`: "Each request moves it, inside a turn and between turns". A fork that reads the conversation moves it too, at once, with no measurement of the moved figure (Findings).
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

- Nothing in the store, and nothing new kept with the conversation but one flag in the kept `cache` value (`replied`): the warming value is a session value written without `lasts`.
- No new hook: the cache block's existing hooks gain the few checks warming needs.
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
                        clears a stop reason on a main-thread response; marks `replied`
types/index.d.ts        + the session value `warming`; `replied` in `Cache`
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

The timer only says when to look. When it fires, `warm.ts` reads Claude Code's figures, the kept value, the model and the time again, so a request that renewed the cache meanwhile moves the ping instead of sending it. Before each ping it checks, in this order, and ends or stops instead of pinging:

1. The window has ended: end (the value goes to null).
2. The lifetime is not `1h`: stop, `lifetime`.
3. The kept value says `compacted`, or the figures have no `recacheTokens`: stop, `compacted`.
4. The session's model is not the kept value's: stop, `model`.
5. The expiry has passed (a timer that fired late, a computer asleep): stop, `expired`.
6. The next ping would fall at or after the window's end: end. So warming ends right after the last ping, not at the window's end.
7. More than 10 minutes are left and no retry is due: arm the timer for the next ping and return.

Claude Code moves its expiry as soon as a ping is answered (Findings). Should it ever not, no second ping goes out for the same expiry (the module remembers the expiry the last answered ping was sent for, with its window, so a window held from before a reload is not held back), and rule 5 stops warming once that expiry passes: no loop of pings onto an expiry that never moves.

Only one ping is out at a time: a module flag, checked and set before anything is awaited, so two checks that overlap (the ping timer and a drawing at the threshold) send one ping. The result is applied only when the warming value is still the one the ping was sent for (same `armedAt`): a stop, a new press or a new session meanwhile drops it.

### The readback

| Result | Warming |
|---|---|
| answered, or `empty-reply`/`aborted` with `usage`: read > 0 and write < read / 10 | goes on: `pings + 1`, `read + cache_read_input_tokens` |
| any result with `usage` showing read 0, or write >= read / 10 | stops, `gone` |
| `api-error` with status null, 429 or 5xx | retried after 1, then 2, then 4 minutes, each only if it goes out at least a minute before the expiry; else stops, `failed` with the status and retries |
| any other `api-error`, or no `usage` | stops, `failed` with the status |
| `aborted` or `empty-reply` that read and wrote nothing: cut off before any response | stops, `failed` with no status |
| `nothing-to-fork` | stops, `nothing-to-fork` |

After a ping, Claude Code's figures already hold the moved expiry (Findings), so the next check, rule 7 included, reads them as any other.

### The warming value

A session value, `warming`, never written with `lasts`, through one write helper that says why: warming is work of the running process, and a rewind, a branch, a resume or a restart must never bring an old window back. Declared in `types/index.d.ts`:

```
Warming =
  | { state: 'on', armedAt, until, pings, read, retries, retryAt | null, sessionId }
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
- `session.measure` on `promptCache`: once the event has passed on, warming `on` becomes `stopped: lifetime` when Claude Code's live figures say `5m` (the event's may be from before the request). It also arms the ping timer again, since the expiry moved.
- `turn.step`, main thread: after a response, a stop reason goes (the value becomes null), and so does a pending retry: the response renewed the cache, so the next ping is a new one with its own retries. The kept value's `replied` is set when the response ended its turn with a reply (The first turn). A fork raises no `turn.step` (Findings), so nothing keeps a ping out of the judgement.
- `session.end`: cancels the ping timer too, and no window of that session sets one or pings again, not even a ping in flight that would set the timer again (the security review after the commit).

Each hook still resolves to what `next(e)` resolved to. A failure in the warming work is caught and leaves the value as it was: the check before the next ping applies the same rules, and the next drawing or measurement sets the timer again. The pill's drawing and the presses catch the same way.

### The ping timer

One `$.clock.after` timer for pings, apart from the redraw timer. `armPing($)` reads the warming value, the figures and the time, cancels the timer, and sets it for the next ping's delay (zero when due), or none while warming is not `on`. It is called by the `keep warm 8h` press, at the end of each ping, by the `session.measure` hook, and by each drawing. Calling it from the drawing alone would not do: the band may not draw while the app is hidden. Calling it from the drawing too re-arms the timer after a hot reload, since the band draws as soon as the mod loads.

Alternative: one timer for both redraws and pings, since the warning threshold falls on a redraw. Rejected: the redraw timer is armed only by drawing, and a ping must not depend on drawing.

### Pings kept out of the cache value

A ping writes nothing to the kept `cache` value: its `cached`, `model`, `miss` and `expiresAt` stay as the last main-thread request left them. So the next main-thread request is compared with that request, and the miss mark stays until the next turn's first response. The ping's read is near the kept `cached` anyway: it reads exactly the main thread's last request.

### The first turn

A fork renews the conversation's cache by reading up to the last assistant message of the main thread's last request (Findings). In a new session's first turn, before any response has ended it, that request may hold no assistant message, and a ping then reads only the system prompt and tools every session shares: it renews nothing of the conversation, and the readback cannot tell. So the button waits until a turn of the conversation has ended with a reply (the person's decision).

The kept `cache` value carries that as `replied: boolean`: the main-thread `turn.step` hook sets it once a response stops with `end_turn`, `stop_sequence`, `max_tokens` or `refusal` (not `tool_use`, `pause_turn`, `compaction`, `model_context_window_exceeded` or none), and `afterRequest` carries it forward. Kept with the conversation, it comes back on a resume, a rewind or a branch, and a rewind to before the first reply puts back what stood then. A value kept before this change has no `replied` and reads as true: its conversation had requests, and a reply in all but a first turn's first steps.

Alternatives considered:

- Judging the readback against all the ping sent (read, written and uncached), so a ping that reads only the shared prefix stops warming. Rejected by the person: the button should not be offered before the first turn ends.
- A main-thread `turn.complete` hook. Rejected: a turn interrupted while its first tool call waits ends with no reply to fork from.

### The expiry the pill draws after a ping

Claude Code moves `promptCache.expiresAt` as soon as a fork that read the conversation comes back, to its send time plus the lifetime, and no measurement carries the moved figure (Findings). So the pill draws Claude Code's figure, as today, and `drawnFigures` and the `cacheState` order are unchanged. Since no measurement redraws the pill with it, the write of the warming value after each ping does: the pill reads that value while drawing. A measurement that arrives with the ping's response carries the expiry from before it; the hooks and the timer read Claude Code's live figures, not the event's.

### Drawing

- The button line: `Keep it warm while you're away` with `keep warm 8h` (key `warm`). Shown when the state is `warm` or `near-expiry`, the drawn figures are Claude Code's (not kept), `ttl` is `1h`, the kept value says `replied`, and warming is not `on`.
- While `on`: in its place, `Warming until 22:40 · next ping at 15:20` with `stop` (key `warm-stop`), then dimmed `No ping yet`, `1 ping read 741k` or `3 pings read 2.2M`. The next ping is the retry's time when one is pending, else `expiresAt - 10 min`.
- While `stopped`: dimmed `Warming stopped: <reason>`, where the reasons read `the cache was already gone`, `the ping failed (529) after 3 retries` (`the ping failed (403)`, `the ping failed` with no status), `the cache lasts 5 minutes now`, `compacted`, `model changed`, `the cache expired before the next ping`, and `nothing to fork until the turn ends`. With the reason line, the button line shows when its own conditions hold.
- Order in the card: the state lines, the warming lines, `As the last response left it`, then the miss lines.
- The pill's mark: `warming`, medium weight, dimmed, after the text and before `missed`.
- Presses are guarded: a rejected write or call changes nothing, and the card shows what the value says. A stop is the exception: one whose write fails still stops that window's pings, while the card shows the window and `stop` can be pressed again. Right before each fork the ping reads the window again, so a stop, a compaction or a model switch that landed after its check sends nothing.
- The band's hover card gives a line with a button the surface's smallest spacing above and below (`marginY: 'xs'`) and holds the button at the line's right edge: the desktop draws its native button taller than a line of text, and in the walk-through it overlapped the line above. The subagents card's `open` buttons share the fix.

## Risks / Trade-offs

- [A fork may not renew the 1-hour cache in this build: forks may go out with another cache lifetime] → Probe task 1.1, run (b) (Findings). Claude Code moves its expiry an hour past each fork that read the conversation. Should a ping not renew the cache, the next ping's readback finds it gone and stops warming, so at most one ping is wasted.
- [Claude Code may not move `expiresAt`, or raise `session.measure`, after a fork] → It moves `expiresAt` at once, and no measurement carries the moved figure (Findings). The write of the warming value after each ping redraws the pill.
- [A fork may raise `turn.step`, which the block would judge as a main-thread request] → It raises none (Findings).
- [A fork may answer `nothing-to-fork` while a turn waits for the person, the case the person named] → It answered during a turn, while the turn waited on the person and while a request was out (Findings). `nothing-to-fork` came only in a new process before its first response, when the button is not offered.
- [A ping during a turn leaves the last tool result uncached (Findings)] → Accepted: it renews all the rest, and the request after the person's answer writes that result again.
- [In a new session whose first turn was one request, nothing reads what that request cached, a fork or the next turn (Findings)] → Accepted: the first ping there writes that span and its readback stops warming with `gone`, as the next message would write the span again anyway.
- [Pings count toward the plan's limits, by a weight nobody documents] → At most 10 per window, and the card counts what they read. The five-hour and seven-day pills show the effect.
- [An 8-hour window may run while nobody comes back, such as a session left open overnight] → Accepted: at most 10 reads of the context. The `warming` mark shows it is on, and `stop` ends it.
- [A computer asleep fires the timer late] → Rule 5 checks the expiry before a ping, so no ping goes out onto a cold cache.
- [A ping in flight across a hot reload] → The old copy's result is applied only if `armedAt` still matches. A second ping from the new copy is blocked only by the new copy's own flag, so at worst two pings go out at once, once.
- [cache-tax installed beside this mod would ping too] → Out of scope. Pressing the button there adds at most one more ping per lapse.
- [`add-seven-day-block` also changes "Observe only"] → It was archived first (9741014), so this change's text, which includes the 7-day reading, stands.

## Migration Plan

None beyond loading the mod as before. The kept `cache` value gains `replied`; a value kept before reads as true. Nothing goes into the store. To roll back, remove the button line from the view; the warming value then stays null and no ping goes out.

## Open Questions

- The `warming` mark's look and the card lines' wording, tuned in the app.

## Findings

From the task 1.1 probe and its prototype `ping now` button, run in the desktop app on 6 December 2026 from 20:06 to 20:30 UTC (Claude Code 2.1.335, Windows; new sessions on Opus 5.5 at `xhigh` and Sonnet 5.5 at `medium`, each with a 1-hour cache). The probe logged, in every session, each `turn.step` (model, effort, `usage`, and `promptCache` before and after `next`), each `turn.complete`, `session.measure`, `session.compact`, `command.run`, `session.start` and `session.end`, `promptCache` and the model every 15 seconds when either moved, and each press: the figures before, the fork's result and how long it took, the figures right after and 5 seconds later. The button sent the design's fork, with no `effort`. Steps run:

- in three new sessions, a press within a minute of the first reply;
- a press while a turn waited on the person, twice: both times the model had asked with AskUserQuestion, since the person asked it to ask first and the permission mode in use asked nothing itself;
- a press while a main-thread request was out;
- two presses right after a turn ended;
- in another new session, a press after a switch to Haiku in the model picker, and one right after `/compact` (back on Sonnet);
- after an app restart, a press in a reopened session and one in the developing session, each before its first message.

Not run: a press while a tool ran for minutes (the model ran `sleep 60` in the background), and a press during one of Claude Code's own permission dialogs. The AskUserQuestion wait stands for it: in both, the turn waits for the person with no request out. Run (b), a ping at about 50 minutes and a message past the hour: see the end of this section.

When a fork answers:

- `nothing-to-fork` came only in a new process before its first response: both presses after the restart, with `promptCache` absent. Every other press was answered, the two during a wait on the person and the one while a main-thread request was out included. That one forked the last request that had come back. So the fourth risk does not hold: a fork answers during a turn.
- With no `effort`, a fork ran at the session's level: `xhigh` on Opus (83 output tokens, 3.2 s), `medium` on Sonnet (4 tokens, 0.8 to 1.5 s). Every answer was `warm`.

What a fork reads:

- A fork sends the main thread's last request that came back, then that request's reply, then the prompt, with its cache mark on the last assistant message.
- Between turns, it read exactly what that request had cached (77,575 tokens; Claude Code's `recacheTokens` read 77,577) and wrote the reply (117). The next fork, a second later, read 77,692 and wrote nothing.
- While a turn waited, it read up to the assistant message before the last request (76,338 and 76,348 of the 77,187 and 77,457 cached), wrote that message (210) when no earlier fork had, and sent the last tool result and the prompt uncached (878 and 930 tokens). So a ping during a turn renews all but the last tool result.
- In a new session whose first request was still waiting on the person, with no assistant message yet, a fork read only the system prompt and tools that every session in the folder shares (48,835), sent the conversation uncached (27,544) and wrote nothing.
- In the two new sessions whose first turn was a single request, the fork read 54,739 and 54,813 and wrote 21.6k. The conversation's own next request did the same (read 54,739 and 54,813, wrote 22.4k), though by then a fork had written that span. Nothing read what such a session's first request had cached. In the session whose first turn made four requests, each read the one before, and the next turn read everything (78,098).
- After the switch to Haiku the fork ran on Haiku: it read nothing and wrote 76,338.
- Right after `/compact` it read 48,835, sent 28,981 uncached and wrote nothing: it forked the compaction's request, not the compacted conversation.

What a fork changes:

- Claude Code moves `promptCache.expiresAt` as soon as a fork that read the conversation comes back: read right after the fork, it stood at the fork's send time plus one hour. `recacheTokens` did not change. After the fork on Haiku the expiry stayed where it was.
- No measurement carries the moved expiry. Most forks raised no `session.measure` at all, at once or in the next 5 seconds. In run (b) one came as the fork's response arrived, its rate limits and cost having moved, with the expiry from before the fork, as a measurement raised while a response arrives does (add-cache-block); none followed. A fork raises no `turn.step` or `turn.complete`, adds no row to the transcript and leaves the kept `cache` value alone. So the third risk does not hold, and nothing triggers a drawing of the moved expiry.
- `turn.step`'s `usage` splits a response's cache writes by lifetime (`ephemeral_5m_input_tokens`, `ephemeral_1h_input_tokens`). Every main-thread request wrote with the 1-hour lifetime. A fork's result carries only the four counts.

Elsewhere:

- A `command.run` hook with the matcher `{ command: /./ }` heard `/compact` but not the model picker's two switches, though the transcript recorded each as a `/model` command. The add-cache-block walk-through had seen the picker reach the cache block's hook on `{ command: 'model' }`. The check before each ping (rule 4) does not depend on that hook.

Run (b), in the session whose first turn made four requests: its last response came at 20:29:48 UTC, so its cache would have expired at 21:29:48. A press at 21:19:30, 50 minutes later, was answered in 1.1 s: it read 78,524 tokens (`recacheTokens` 78,480), wrote nothing, and Claude Code moved the expiry to 22:19:30. The message after the hour went out at 21:29:50, 1.6 seconds after the expiry the ping had replaced: it read 78,524 tokens and wrote 11, all with the 1-hour lifetime. That is too close to the old expiry to rule out slack in the API's own expiry, so the walk-through (task 5.2) settles it: a second ping, sent 40 minutes past the expiry the first ping replaced, reads the cache only if the first renewed it.

The walk-through (task 5.2) ran in the desktop app on 6 December 2026, and the person reported it passed. It found one mismatch, fixed then: the card's `keep warm 8h` button overlapped the line above (see Drawing).
