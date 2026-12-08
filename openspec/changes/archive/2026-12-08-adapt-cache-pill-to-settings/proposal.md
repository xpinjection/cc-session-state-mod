# Proposal

## Why

The cache pill was built around a 1-hour cache on a model whose id reads `claude-<family>-<major>-<minor>`. Claude Code's caching settings and the model ids it can run on break each of those assumptions:

- With prompt caching off for a model (`DISABLE_PROMPT_CACHING`, or `DISABLE_PROMPT_CACHING_HAIKU` and its siblings), a switch to that model gives an amber `missed` mark whose card says the turn wrote `0` again. A session with caching off throughout shows no pill at all, so nothing says why there is no countdown.
- With a 5-minute cache (an API key, a cloud provider, `FORCE_PROMPT_CACHING_5M`, `promptCacheTtl: 5m`), the cache lapses within 5 minutes of every reply, so between turns the pill is red `expired` most of the time, an alarm for the usual state.
- On Bedrock, Vertex or Foundry, and for older model ids, the cache card's `Model changed` line and the subagents card print raw ids: an inference-profile ARN blows the card out of shape. An id with a date and no minor version, such as `claude-opus-4-20250514`, reads as `Opus 4.20250514`.

## What Changes

- **Caching off.** When the conversation's last main-thread request read nothing from the cache and wrote nothing to it, the pill shows `cache off`, dimmed. Its card says `Prompt caching is off for <model>`, then, dimmed, `Each message sends the whole conversation uncached`. It comes first among the pill's states, it is kept through a reload, a restart or a resume, and the next request that caches something ends it.
- **Not a miss.** A request that read and wrote nothing no longer counts as a miss, so a switch to a model with caching off gives no `missed` mark.
- **Cleared tool results in the spec.** Claude Code clearing old tool results rewrites the conversation as a compaction does. The pill already treats it so: the next request is not judged a miss, and the pill reads `compacted` until the next response. The spec named only compactions. Now it names both. There is no code change.
- **5-minute cache.** Once a 5-minute cache has expired, the pill shows `expired · 52k to rewrite` dimmed instead of red. A 1-hour cache's expiry stays red, and the amber warning near expiry stays for both.
- **Model names.** One rule names a model wherever the band names one: its family and version (`Sonnet 4.5`) when its id holds a Claude model, whatever provider prefix, date or version suffix surrounds it. Any other id is shown as given, cut to 32 characters with an ellipsis in the middle. The cache card's model lines and the subagents card both use it, and a date is never read as a minor version.

Out of scope:

- Gateways that drop the 1-hour cache.
- Effort and fast mode changes.
- A change of the cache's lifetime mid-session.
- Pings billed in dollars on an account outside a subscription.
- Telling before a message is sent that the model switched to has caching off.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `cache-block`:
  - the `cache off` state and its card, and its place first in the states;
  - the pill showing while caching is off instead of hiding;
  - a request that caches nothing not counting as a miss;
  - cleared tool results treated like a compaction, in "Miss detection" and "Compacted";
  - a 5-minute cache's expiry shown dimmed;
  - the model-switch card naming models by the band's rule.
- `subagents-block`: the agent line's model named by the band's rule.
- `session-band`: one rule for how the band names a model, which every block that names one follows.

## Impact

- Code:
  - `src/cache/view.ts` gains the `caching-off` state, the dim tone for an expired 5-minute cache, and model names in the card; `src/cache/block.ts` changes `isMiss`.
  - A new shared `src/model-name.ts` takes `modelName` out of `src/subagents/format.ts`, with the provider forms added, and `src/subagents/view.ts` imports it from there.
  - Tests sit beside each file.
- No new hook, `$` call or kept field: the `cache off` state reads the kept value's `cached`, which is already what the last main-thread request read and wrote.
- Data: nothing new kept, nothing new in the store.
- Dependencies: written against the cache block as `add-cache-keep-warm` left it (archived in 8ee154c). `add-keep-warm-lengths`, still open, edits the same view; apply one after the other. Its "Compacted" delta is written on top of `close-coverage-gaps`'s text for that requirement, so apply and archive `close-coverage-gaps` first. Its subagents-block "Agent line" delta is written on top of `page-subagents-card` (archived in 1070472), keeping that change's time signs (`●`, `✓`).
- Risk: what Claude Code reports with caching off has not been watched. That covers whether a request then reads and writes 0, what `promptCache` holds, and the per-model variables after a switch. The first task's probe settles it, and the design gives a fallback.
