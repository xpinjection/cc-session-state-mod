// Claude Code's causes of a prompt cache miss, in the card's plain words.
import type { PromptCacheMissCause } from 'claude-code'

import type { MissCause } from '../../types'

/**
 * The contract's causes and Claude Code's are the same set: a build that
 * adds or drops one fails to type-check here.
 */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never
const causesMatch: Same<MissCause, PromptCacheMissCause> = true
void causesMatch

/** Every cause Claude Code gives, in plain words. */
export const CAUSE_WORDS: Readonly<Record<PromptCacheMissCause, string>> = {
  system_prompt_changed: 'system prompt changed',
  tools_changed: 'tools changed',
  model_changed: 'model changed',
  fast_mode_changed: 'fast mode changed',
  cache_scope_or_ttl_changed: 'cache settings changed',
  betas_changed: 'API betas changed',
  effort_changed: 'effort changed',
  thinking_mode_changed: 'thinking changed',
  thinking_display_changed: 'thinking display changed',
  auto_mode_changed: 'auto mode changed',
  overage_changed: 'extra usage changed',
  extra_body_changed: 'request options changed',
  defer_loading_changed: 'deferred tools changed',
  messages_rewritten: 'messages rewritten',
  ttl_expired_5m: 'expired after 5 minutes',
  ttl_expired_1h: 'expired after 1 hour',
  likely_server_side: "likely on the server's side",
  unknown: 'unknown cause',
}

/** Whether `value` is one of the causes Claude Code gives. */
export function isCause(value: unknown): value is PromptCacheMissCause {
  return typeof value === 'string' && Object.hasOwn(CAUSE_WORDS, value)
}

/**
 * Causes as the block keeps them: each known one as given, anything else as
 * `unknown` (a later build may add causes), repeats removed, in first-seen
 * order.
 */
export function keptCauses(values: readonly unknown[]): PromptCacheMissCause[] {
  const causes: PromptCacheMissCause[] = []
  for (const value of values) {
    const cause = isCause(value) ? value : 'unknown'
    if (!causes.includes(cause)) causes.push(cause)
  }
  return causes
}

/** Two lists of kept causes as one, each cause once, the first list's first. */
export function unitedCauses(
  first: readonly PromptCacheMissCause[],
  second: readonly PromptCacheMissCause[],
): PromptCacheMissCause[] {
  return keptCauses([...first, ...second])
}

/** The causes in plain words, comma-separated; with none, `unknown cause`. */
export function causeWords(causes: readonly PromptCacheMissCause[]): string {
  return causes.length === 0 ? CAUSE_WORDS.unknown : causes.map(cause => CAUSE_WORDS[cause]).join(', ')
}
