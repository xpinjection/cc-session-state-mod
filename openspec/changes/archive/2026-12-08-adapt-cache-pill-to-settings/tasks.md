# Tasks

## 1. Probe of caching off and 5-minute caches in the app

- [x] 1.1 Load the `plugin-authoring` skill, then add a temporary probe, registered first in `src/index.ts` and logging one JSONL file per process to the session's scratchpad as CLAUDE.md describes. With the session id, it logs:
  - every main-thread `turn.step`: the model, the response's `usage` with its cache counts and their split by lifetime, and `promptCache` before and after `next`;
  - every `session.measure`'s `promptCache`;
  - `$.session.model()` at each `turn.complete`.

  In the desktop app run, each from a new session, setting the variable in the `env` block of `~/.claude/settings.json` and restarting the app:
  - (a) `DISABLE_PROMPT_CACHING=1`, two turns;
  - (b) `DISABLE_PROMPT_CACHING_HAIKU=1`, a turn on Opus, a switch to Haiku and a turn, a switch back and a turn;
  - (c) `FORCE_PROMPT_CACHING_5M=1`, a turn, then more than 5 minutes idle, then a turn.

  Record what arrived under "Findings" in `design.md`, then remove the probe and the variables. Verify the findings say:
  - what a request with caching off read and wrote;
  - what `promptCache` held with caching off, and after the Haiku request that followed a warm Opus cache;
  - that the 5-minute run's `ttl` read `5m`;
  - the model ids `$.session.model()` gave.

  Also verify `git diff src/index.ts` shows no probe. If a request with caching off read or wrote anything, stop and revisit the spec with the person before going on
- [x] 1.2 Add to CLAUDE.md's "Desktop app behaviour" the findings that hold for any block, each naming `adapt-cache-pill-to-settings`. With `openspec-update-change`, adjust the design only where a finding contradicts it. Verify `openspec validate adapt-cache-pill-to-settings --strict` passes

## 2. Model names

- [x] 2.1 Move `modelName` from `src/subagents/format.ts` into the new `src/model-name.ts`, extended as the design describes, and import it from there in `src/subagents/view.ts`. Move its tests to `src/model-name.test.ts`. Verify:
  - those tests cover every session-band "Model names" scenario (`Haiku 5.5`; `Opus 5.5` from `[1m]`; the Bedrock inference profile and model ARN; the Vertex id; `Opus 4` from a dated id with no minor version; `Haiku 3.5` from the older form; `my-deployment` as given; the long ARN as `arn:aws:bedrock…ile/a1b2c3d4e5f6`);
  - `src/subagents/view.test.ts` covers the subagents-block "Model on a cloud provider" and "Model not readable" scenarios;
  - every other subagents test passes unchanged

## 3. The cache pill

- [x] 3.1 Make `isMiss` in `src/cache/block.ts` return false for a request that read and wrote nothing. Verify:
  - a test covers the spec's "Request with caching off" scenario;
  - a switch to a model with caching off keeps no miss and drops another turn's kept miss at its first response;
  - every existing miss test passes unchanged, and "the first request of a conversation, and the first after a rewrite, are not misses" (`src/cache/block.test.ts`) still covers "First request after cleared tool results"
- [x] 3.2 Add the `caching-off` state to `src/cache/view.ts`, first in `cacheState`, shown by `isShown`, with its dim tone, text and card as the design gives them. Verify view tests cover:
  - the spec's "Caching off" scenarios (caching off for the session; a switch to a model with caching off, with no `missed` mark; back to a model that caches; a restart showing it at once from the kept value);
  - "Hidden until there is a cache" ("Caching turned off");
  - "One state at a time" ("Compaction while caching is off");
  - no keep-warm button in the state;
  - "after a compaction the pill shows compacted, dimmed, until the next response" (`src/cache/view.test.ts`) still covers "Compacted" ("Cleared tool results")
- [x] 3.3 Give an expired 5-minute cache the dim tone, and name the models in the model-switch card through `modelName`. Verify:
  - view tests cover the spec's "Expired" scenarios (a 1-hour cache red, a 5-minute one dimmed with the same text and card);
  - they cover the "Hover card after a model switch" scenarios (`Opus 5.5 → Sonnet 5.5`; `Sonnet 4.5 → Haiku 4.5` from Bedrock ids);
  - the near-expiry warning is still amber for both lifetimes
- [x] 3.4 Extend the cache pill's desktop tests. Verify:
  - `cache off` draws with the dim hourglass and tint, dim text, and its card hidden until hovered;
  - an expired 5-minute cache draws dim;
  - every earlier cache, band and observe-only test passes, changed only where a model id it checks in the switch card now reads as a name
- [x] 3.5 Update `README.md`:
  - the cache pill section names `cache off` and when it shows, the dim expiry of a 5-minute cache, and model names in the switch card;
  - the subagents section says provider model ids read as names.

  Verify those sections read so

## 4. Check in the app

- [x] 4.1 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`, and verify all three pass, with only the two expected warnings from `validate`
- [x] 4.2 In the desktop app, walk through, setting each variable in the `env` block of `~/.claude/settings.json` and restarting the app:
  - `DISABLE_PROMPT_CACHING=1`: no pill before the first reply, `cache off` and its card after it, and `cache off` again after a restart;
  - `DISABLE_PROMPT_CACHING_HAIKU=1`: the model warning on a switch to Haiku, `cache off` with no `missed` mark after a message there, the time left again after switching back and sending;
  - `FORCE_PROMPT_CACHING_5M=1`: the amber last minute, then a dim `expired`;
  - with no variable, the switch card naming `Opus 5.5` and `Sonnet 5.5`;
  - the dim pill in light and dark themes.

  Remove the variables afterwards. Verify each matches the spec, and record any mismatch as a fix task before closing this one

## Workflow follow-up

- Commit this change's planning files before applying it, as CLAUDE.md asks.
- `add-keep-warm-lengths` edits the same cache view, and `adapt-context-to-compaction` and `adapt-limit-pills-to-account` touch `src/index.ts`, `src/testkit.ts`, `README.md` and CLAUDE.md. Apply the changes one after another.
- Commit and push the implementation to `main` only after the walk-through in 4.2 passes.
- Archive the change with `openspec-archive-change`, so the `cache-block`, `session-band` and `subagents-block` deltas merge into their specs.
