# Design

## Context

See proposal.md for why, and the cache-block, session-band and subagents-block deltas for what changes.

How the cache block works today (`src/cache/`, with keep-warm from `add-cache-keep-warm`):

- After each main-thread request, its `turn.step` hook writes the kept `cache` value through `afterRequest`. Among other things, `cached` is what that request read and wrote (`cache_read_input_tokens + cache_creation_input_tokens`), and `model` is the model it was sent with.
- `isMiss` counts a request as a miss when it read less than three quarters of the kept `cached`.
- The pill is a pure view of four inputs: Claude Code's figures (`promptCache`), the time, the session's model and the kept value. `cacheState` picks the first state that applies: `missed-only`, `compacted`, `expired`, `model-changed`, `near-expiry`, `warm`. `describe` gives each state's tone (`calm`, `amber`, `red`, `dim`), text and card. The model-switch card prints the two model ids as given.
- The subagents card names a model through `modelName` in `src/subagents/format.ts`, which reads `claude-<family>-<major>-<minor>` and prints any other id as given.

What is known of caching off and of 5-minute caches:

- Claude Code docs, prompt caching and env-vars (read through the docs on 6 December 2026):
  - `DISABLE_PROMPT_CACHING=1` turns caching off for every model, and `DISABLE_PROMPT_CACHING_OPUS`, `_SONNET`, `_HAIKU` and `_FABLE` for the model each alias resolves to (`_HAIKU` covers the main conversation too).
  - The main conversation gets a 1-hour cache within a subscription's plan. It gets 5 minutes on an API key, a cloud provider or usage credits, or with `FORCE_PROMPT_CACHING_5M=1` or `promptCacheTtl: 5m`.
- With caching on, every request reads at least the system prompt and tools that every session in the folder keeps cached, about 50k tokens (CLAUDE.md, add-cache-block). A request that reads nothing and writes nothing therefore sent no cache marks at all.
- Not seen:
  - what a request reads and writes with caching off;
  - what `promptCache` holds then;
  - what it holds after a request on a model with caching off that followed one with a warm cache.

## Goals / Non-Goals

**Goals:**

- Caching off is told from the effect, the last main-thread request having cached nothing, not from the variables. Whatever turned it off is caught, with no new `$` call.
- The view stays a pure function of the same four inputs. The new state, tone and names are tested without the engine.
- One model-name rule for the whole band, in one file.

**Non-Goals:**

- No new kept field, hook or `$` call.
- No reading of `DISABLE_PROMPT_CACHING*`, `FORCE_PROMPT_CACHING_5M` or other variables.
- No warning before a message is sent to a model whose caching is off.

## Decisions

### Caching off: the kept `cached` is 0

The kept value already holds what the last main-thread request read and wrote. When `cached` is 0, that request sent no cache marks, so caching was off for its model. `cacheState` checks this first, ahead of `missed-only`, and returns `caching-off`. `isShown` shows the pill for it.

```
caching-off   kept !== null && kept.cached === 0
              tone dim; text 'cache off'
              card: 'Prompt caching is off for <modelName(kept.model)>'
                    'Each message sends the whole conversation uncached'   (dim)
```

For a request that cached nothing, `afterRequest` keeps as `model` the model that answered it (`turn.step`'s `usage.model`), not `$.session.model()`, so a fallback's caching off is not put on the session's model. Every other request keeps the session's model, which the switch warning compares. The `caching-off` state comes first, so that model shows nowhere else, and the next request that caches puts the session's back (from the code review).

The state needs neither Claude Code's figures nor the time, so it shows the same before the figures, after a restart or a resume, and after a rewind or a branch to a point where it held. The next request that caches anything writes a `cached` above 0 and ends it. It comes ahead of `compacted`: after a compaction while caching is off, the next message writes no new cache either.

Alternatives considered:

- `promptCache` absent after a response. Rejected: it is also absent before the first response and after every restart, and after a switch it may still describe the earlier model's warm cache (not seen).
- The variables, matched to the session's model through its alias. Rejected: they are one cause among several, a model id does not name its alias on every provider, and the mod would copy Claude Code's alias rules.
- Hiding the pill, as the spec said before. Rejected by the person in favour of the dim pill.

### Not a miss

`isMiss` returns false when the request read 0 and wrote 0. A miss means the cache was there and was not read. A request with caching off never asked for it, and its `written` of 0 made the card say `It wrote 0 again`. The rule sits beside the existing first-request and rewrite exemptions. With no miss, `afterRequest` already drops another turn's kept miss and keeps this turn's, so a switch to a model with caching off clears an earlier turn's mark at its first response.

### Cleared tool results: spec only

Claude Code's figures lose `recacheTokens` "from a rewrite of the conversation (a compaction, cleared tool results) to the next response", as its type docs say. The cache block already treats both rewrites alike:
- `isRewritten` (`src/cache/block.ts:132`) spares the next request from being judged a miss;
- `cacheState` (`src/cache/view.ts:105`) reads `compacted` while the figure is absent.

The spec now names cleared tool results in "Miss detection" and "Compacted", keeping the `compacted` label. The label still says what the person needs: the next message writes a new, smaller cache. "Compacted" is written on top of `close-coverage-gaps`'s text, which adds the case where nothing is kept, so that change archives first.

### A 5-minute cache's expiry is dim

`describe('expired')` gives the tone `dim` when `figures.ttl` is `5m`, else `red`. The text and the card are the same for both lifetimes. The amber warning in the last minute is unchanged, so a 5-minute cache still warns while sending can save it.

Alternative: a softer text (`lapsed`). Rejected: the tokens to rewrite are as true, and only the alarm is out of place.

### Model names: `src/model-name.ts`

`modelName(id)` moves out of `src/subagents/format.ts` into a file of its own at `src/`, since the cache block and the subagents block both use it, as the cache block uses the context block's `short`.

```
1. Look in the id's last '/' segment for a Claude model, anywhere in it:
     new form  claude-<family>-<major>[-<minor>]   family [a-z]+, major and minor 1-2 digits,
                                                   a minor never followed by another digit;
                                                   a gateway's '.<minor>' read as the minor
     old form  claude-<major>[-<minor>]-<family>
   so that a prefix (us.anthropic., global.anthropic., anthropic.), a date (-20250929),
   a version (-v1:0, @20250929) or a suffix ([1m]) around it is ignored.
2. Found: '<Family> <major>[.<minor>]'.
3. Else the id as given; longer than 32 characters: first 15 + '…' + last 16.
```

A minor of one or two digits that no digit follows is what stops `claude-opus-4-20250514` reading as `Opus 4.20250514`, which today's pattern allows. The shortening keeps the start and the end because an ARN's end tells profiles apart.

Callers:

- `src/subagents/view.ts`, for the agent line, as today.
- `src/cache/view.ts`, for the model-switch card's two lines and the `cache off` card. When both models of a switch read as the same name (`claude-opus-5-5` and `claude-opus-5-5[1m]`, or two providers' prefixes), the card gives the ids through `shortId`, the same shortening, so that it still says what changed without an ARN stretching it (from the code review).

The keep-warm lines name no model.

Alternative: map known provider ids to names with a table. Rejected: provider id lists change with every model release, and the pattern covers them without one.

### Layout

```
src/model-name.ts         modelName (moved, extended)
src/model-name.test.ts    the session-band "Model names" scenarios
src/subagents/format.ts   modelName removed; its tests move
src/subagents/view.ts     imports modelName from ../model-name
src/cache/block.ts        isMiss: read 0 and wrote 0 is no miss
src/cache/view.ts         the caching-off state first; isShown; the dim tone for an expired
                          5-minute cache; model names in the cards
src/cache/pill.tsx        nothing new: it draws the view's tone, text and card
```

## Risks / Trade-offs

- [A request with caching off may not read and write 0: Claude Code might still mark a prefix, or the API cache a part on its own] → Probe task 1.1 watches the counts with `DISABLE_PROMPT_CACHING=1` and with a per-model variable after a switch. Should they not be 0, stop and revisit the spec with the person: the rule would then need what Claude Code reports, not the counts.
- [A request with caching on might read and write 0, if a prompt fell under the API's minimum cacheable length] → Not possible with Claude Code's system prompt and tools, about 50k tokens read in every session. Should it happen, the pill shows `cache off` until the next request that caches.
- [`promptCache` may keep the earlier model's warm cache after a request on a model with caching off] → The `caching-off` state comes first from the kept value, so the figures do not matter while it holds. Whether the earlier cache can still be found by switching back is out of scope, and the card does not say.
- [A deployment name that happens to hold a Claude id, such as `team-claude-sonnet-4-5-prod`, reads as `Sonnet 4.5`] → Accepted: that is most likely the model it serves.
- [`add-keep-warm-lengths` changes the same view file] → Apply one change after the other. This change's view edits (a state ahead of the others, a tone, two card lines) do not touch the keep-warm lines that change edits.

## Migration Plan

None beyond loading the mod. A kept value from before this change whose `cached` is 0 shows `cache off`, which is right for it. To roll back, revert the change.

## Findings

From the task 1.1 probe, run on 8 December 2026 on Windows. Each step ran in its own CLI process (Claude Code 2.1.337), not in the desktop app: `claude -p` over stream-json, one message per turn, no tools, started in a scratch folder outside the repo with the step's variable set for that process alone, as adapt-context-to-compaction's probe did. A variable in `~/.claude/settings.json` would have reached every open desktop session, and restarting the app would have ended the probing session. The mod loaded through `CLAUDE_CODE_PLUGIN_DIRS`. No desktop session took a turn while the probe was in, so the desktop app is left to the walk-through (task 4.2).

Caching off:

- (a) `DISABLE_PROMPT_CACHING=1`, two turns on Haiku 5.5. Each request read 0 and wrote 0, and its split by lifetime was 0 and 0. It sent 87,764, then 117,389 input tokens uncached. Before the first response there were no figures. After each, Claude Code's figures were `{ isWarm: false, ttl: '1h', recacheTokens: <the tokens sent> }`, with no `expiresAt` and no `lastMissCauses`.
- (b) `DISABLE_PROMPT_CACHING_HAIKU=1`. Two turns on Opus 5.5 wrote 117,475 (1-hour), then read 113,782 and wrote 4,130. After `/model claude-haiku-5-5` the Haiku request read 0 and wrote 0, and `turn.step`'s `usage` had no split by lifetime. The figures before it described Opus's warm cache. After it they were `{ isWarm: false, ttl: '1h', recacheTokens: 118157 }`: the Opus cache's expiry was dropped, not kept. After `/model claude-opus-5-5` the next request read 117,488 and wrote 883. The Opus cache still served, and the figures had an expiry again.
- So a request with caching off reads and writes 0, as the design assumed, and a kept `cached` of 0 tells it. With no expiry in the figures, the pill as it stands hides through (a), and after (b)'s switch shows the `missed` mark alone, its card saying `It wrote 0 again`. This settles the risk that the figures might keep the earlier model's warm cache: they do not. The `caching-off` state comes first either way.

5-minute cache:

- (c) `FORCE_PROMPT_CACHING_5M=1`, Haiku 5.5. `ttl` read `5m` from the first response on. Every write was a 5-minute one (`ephemeral_5m_input_tokens` the whole write, `ephemeral_1h_input_tokens` 0), and the expiry was the response's time plus 5 minutes.
- After 5½ minutes idle, the figures before the next request read `isWarm: false` with the past expiry. That request read 0 and wrote 118,719, and the figures after it carried no `lastMissCauses`, so the pill's miss line reads `unknown cause` there. No `session.measure` was raised at the expiry.

Models:

- `$.session.model()`, `turn.step`'s `e.model` and the usage's `model` all gave the ids passed to `--model` and `/model`: `claude-opus-5-5` and `claude-haiku-5-5`.

Other:

- Each run's first request, in a folder with no earlier session, read 0 and wrote the whole context.
- `CLAUDE_CODE_PLUGIN_DIR_WATCH=1` reaches a CLI process through the person's settings. A source edit during (c)'s idle minutes reloaded the mod in it, and the probe's log for (c) came in two files.

None of this contradicts a decision above. The design is unchanged.

From the task 4.2 walk-through in the desktop app (Claude Code 2.1.335), 8 December 2026. Each variable was set in `~/.claude/settings.json`, then the app was restarted. The person reported every step matching the spec:

- `DISABLE_PROMPT_CACHING=1`: no pill before the first reply, `cache off` and its card after it, and `cache off` at once after a restart.
- `DISABLE_PROMPT_CACHING_HAIKU=1`: the model warning on a switch to Haiku, `cache off` with no `missed` mark after a message there, and the time left again after switching back to Opus and sending.
- `FORCE_PROMPT_CACHING_5M=1`: the amber last minute, then a dimmed `expired`, readable in light and dark themes.
- With no variable: the switch card named `Opus 5.5 → Sonnet 5.5`, from a session on the default `opus[1m]`.
