# Design

## Context

See proposal.md for why, and the five-hour-block and seven-day-block deltas for what the pills do.

How the limit blocks work today:

- The five-hour block (`src/five-hour/`) and the seven-day block (`src/seven-day/`) each hear every `session.measure`. From it they take this session's own reading of their window (`ownReading`, null when the rate limits hold no such window), merge it into the store under `fiveHour` or `sevenDay`, and hold the merge as a session value without `lasts`.
- Each pill draws its held value. One timer per block, armed by each drawing, reads the store again (`look`), so an idle session catches up within a minute and a new process shows the stored reading at once.
- Nothing in either block knows whether the session's own account has the window: a session that never reads one still holds, and shows, whatever the store has.

The API facts this design leans on:

- `$.session.usage().rateLimits`, and `session.measure`'s `rateLimits`, list the windows the last API response reported: "empty off a subscription or before the first reading" (typings, Claude Code 2.1.335).
- `rateLimits` is empty in every new process until its first response, and a hot reload keeps it (CLAUDE.md, add-five-hour-block).
- A `session.measure` raised as a response arrives carries that response's `rateLimits`, and each main-thread turn raises one more at `turn.complete` (CLAUDE.md, add-five-hour-block). In the add-five-hour-block probe, every reading on the person's subscription held both `five_hour` and `seven_day`.
- `turn.complete` carries `reason` (`answer`, `aborted`, `refusal`, `error`), `agentId` for a subagent's turn, and `usage` only when a reply came. A turn interrupted or failed before any reply has no `usage` (CLAUDE.md, add-context-block).
- `$.session.usage().context.tokens` is not a reliable sign of a response after a restore, and `promptCache` is absent with prompt caching off (CLAUDE.md; Claude Code docs, prompt caching). Neither can tell "before the first response" from "a response with no windows".

Validator rules that shape this (CLAUDE.md):

- The context block holds the bare `turn.complete` hook, so another needs a matcher of its own.
- A `$.state` reference constant may be used only as the reference of `$.state` calls, and `$` passed only to functions declared at a file's top or imported. So the value is read through one exported reader that both pills import.

## Goals / Non-Goals

**Goals:**

- One signal decides whether a session's account has a window: the windows its running process's latest main-thread reply reported. Before such a reply, the pills behave exactly as today.
- Each pill decides for its own window from one shared value, so the 5-hour and 7-day pills never disagree about what the response said.
- A pill hidden for lack of its window makes no store read and no store write for it, and draws nothing.

**Non-Goals:**

- No change to the store, its keys, the merge rule or the store look.
- No reading of the session's sign-in (`$.session.identity()`) or of environment variables.
- Nothing kept with the conversation: the account belongs to the process, not to the conversation.

## Decisions

### The signal: the main thread's `turn.complete` with a reply

After `next(e)`, a `turn.complete` without `agentId` and with `usage` means a reply came back in this process. At that moment `$.session.usage().rateLimits` lists what the last response reported. Each window kind present is reported and each kind missing is not.

Alternatives considered:

- `session.measure` alone, with empty `rateLimits` read as "no windows". Rejected: it is also empty before the first response, which must keep showing the stored reading.
- `session.measure` with `context.tokens` or `promptCache` present taken as "a response came". Rejected: `context.tokens` can read the restored size before any response in a new process, and `promptCache` never comes with caching off.
- `$.session.identity().kind` (`api-key`, `bedrock`, ...) at `session.start`. Rejected: the typings say privacy and sec-default refuse a user-tier caller. It would also not tell a plan without the 5-hour window apart from one with it.
- Environment variables (`ANTHROPIC_API_KEY`, `CLAUDE_CODE_USE_BEDROCK`, ...). Rejected: they name only some causes, miss `apiKeyHelper` and approved keys, and would bring a key's value into the module.
- A subagent's `turn.complete` too. Rejected: the band follows the main conversation everywhere else, and a main-thread reply always comes first in a conversation the person drives.

### The value: `windows`, a session value without `lasts`

```
windows: { fiveHour: boolean, sevenDay: boolean } | null
  null (or malformed): no main-thread reply yet in this process; both pills behave as today
```

It is a session value, never written with `lasts`, through one write helper that says why. It describes the account of the running process, which a rewind, a branch, a resume or a restart starts afresh: a new process has `rateLimits` empty until its first response, and must not inherit an earlier process's verdict. A hot reload keeps it, as it keeps `rateLimits`. A pill reads it while drawing, so its write redraws the band.

The hook writes only when the value changes, so a session whose windows stay the same does not redraw at every turn.

Alternatives considered:

- A module variable. Rejected: lost on a hot reload until the next turn, and its change would not redraw the pills.
- A field on each block's held reading. Rejected: the held reading is the store's merge, written by the measurement hook and the timer. A flag there would have to survive both, and the two blocks would each need the same check written twice.
- The store. Rejected: other sessions may run on another account.

### Layout

```
src/five-hour/windows.ts   the windows value: its reference, reader (checked), write helper,
                           the pure windowsOf(rateLimits), and registerWindows(on) with the
                           turn.complete hook
src/five-hour/pill.tsx     reads windows first; hidden and its look cancelled while fiveHour is false
src/seven-day/pill.tsx     the same with sevenDay
src/index.ts               registers registerWindows
types/index.d.ts           ReportedWindows, the session value windows
src/testkit.ts             the engine stand-in's usage answers rate limits a test chooses
```

The module sits in `src/five-hour/` beside `shared.ts`, the limit code both pills already share, as the seven-day block's design placed it.

### The hook

```
on('turn.complete', { reason: ['answer', 'aborted', 'refusal', 'error'] }, async ($, e, next) => {
  const result = await next(e)
  main thread with usage only; guarded:
    windows = windowsOf((await $.session.usage()).rateLimits)
    hold it when it differs from the held one
  return result
})
```

The matcher names every end reason, so it hears every `turn.complete` while standing apart from the context block's bare hook, as the seven-day block's `session.measure` matcher does. A rejected call or write leaves the value as it was, and the event resolves to what `next(e)` resolved to.

### The pills

Each pill reads `windows` before anything else. When its own field is `false`, it cancels its look (`armLook($, null)`) and returns null. Otherwise it draws exactly as today. The measurement hooks need no change: `ownReading` is already null for a window the rate limits lack, so nothing is written to the store or held for it. A look armed before the value turned false may still fire once, merging the store into the held value, which the pill then does not draw.

When a later reply reports the window again, the measurement as the response arrives holds the new reading, the `turn.complete` write sets the field true, and the redraw shows the pill and arms its look again.

## Risks / Trade-offs

- [A subscription response might now and then leave out a window, which would hide its pill until the next turn] → In the add-five-hour-block probe every reading held both windows. The walk-through watches the pills across turns. Should a gap show, the hook would hide a window only after two replies in a row lack it, a change to this design, not to the spec's outcome.
- [Before its first reply, a session without the window shows another session's reading] → Accepted and stated in the spec. Deciding earlier needs the sign-in or the environment, which the proposal leaves out.
- [A session left before its first reply never learns] → It shows the store's reading, as today.
- [Tests whose usage stand-in reports no windows and that end a main-thread turn with a reply now hide the limit pills] → Only tests that expect a limit pill after such a turn change, by making their stand-in report the windows. The rest pass unchanged.
- [A session without a subscription cannot be watched in the app without one] → The walk-through runs it only if the person can start such a session, for example with `ANTHROPIC_API_KEY` in the `env` block of `~/.claude/settings.json`, billed per token. Otherwise the tests cover it, and the walk-through checks the subscription case does not regress.

## Migration Plan

None beyond loading the mod: the value starts null in every process. To roll back, revert the change. A held `windows` value then goes unread.
