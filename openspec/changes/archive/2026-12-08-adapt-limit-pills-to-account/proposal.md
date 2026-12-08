# Proposal

## Why

The 5-hour and 7-day pills show the latest reading any of the mod's sessions on the computer has taken, shared through the mod's store. A session whose account has no such window still shows the store's reading, which belongs to another session's account. That happens on an API key, a Console login or a cloud provider (Bedrock, Vertex, Foundry), and on a plan without a 5-hour window. Such a session shows a share it does not use and a reset that does not apply to it. Claude Code already says which windows a session's account has: after each response, its rate limits list the windows that response reported, and none off a subscription. So each session can hide a pill its own account has no window for.

## What Changes

- Once a main-thread response in the running Claude Code process reports no 5-hour window, the 5-hour pill is hidden in that session, whatever reading the store holds. The 7-day pill does the same for the 7-day window. Each pill decides for its own window, so a plan with the weekly limit alone shows the 7-day pill without the 5-hour one.
- A pill hidden this way shows again as soon as a later response in that process reports its window, such as after signing in to a subscription.
- Before the process's first response, both pills show the latest stored reading at once, as today, since Claude Code reports no windows until then. A session without the window shows it until that first response.
- A session that hides a pill this way writes nothing to the store for that window and leaves the store's reading to the other sessions. Their pills do not change.
- What a session learned of its account's windows lasts for the running process only, and starts over in each new process (a restart, a resume, a rewind, a branch).

Out of scope:

- Several subscription accounts on one computer, whose sessions share one store key.
- Extra usage (usage credits) at or past 100%.
- A Claude gateway's spend limit.
- Per-model weekly limits.
- Deciding before the first response from the session's sign-in or environment variables.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `five-hour-block`: the pill is hidden once the running process's responses show that the session's account has no 5-hour window, and the shared reading is shown only while they do not.
- `seven-day-block`: the same for the 7-day window.

## Impact

- Code:
  - A new module in `src/five-hour/`, beside the limit code both pills already share, holds three things: a session value saying which windows the running process's latest main-thread response reported, its write helper, and one `turn.complete` hook that sets it.
  - Both pills read that value while drawing, and while their window is missing they hide and cancel their store look.
  - `types/index.d.ts` declares the value, and `src/index.ts` registers the hook. Tests sit beside each file.
- Hooks: one `turn.complete` hook under a matcher of its own (every end reason), since the context block holds the bare one. It reads `$.session.usage()` after the event has passed on, and resolves to what `next(e)` resolved to.
- Data: one more session value, never kept with the conversation or in the store. The store holds what it held before.
- Compatibility: a test whose usage stand-in reports no windows after a main-thread turn now hides the limit pills. Such a test changes only where it expects a limit pill after a turn, by reporting the windows.
- Risk: whether every subscription response reports both windows has been seen on one plan only, and a session without windows has not been watched in the app. The design's checks and the walk-through cover both, as far as the person can run a session without a subscription.
