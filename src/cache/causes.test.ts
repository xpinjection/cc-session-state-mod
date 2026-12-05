import { expect, test } from 'claude-code/testing'

import type { PromptCacheMissCause } from 'claude-code'

import { CAUSE_WORDS, causeWords, isCause, keptCauses, unitedCauses } from './causes'

test('every one of the 18 causes has its plain words', () => {
  const expected: Record<PromptCacheMissCause, string> = {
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
  expect(Object.keys(CAUSE_WORDS)).toHaveLength(18)
  expect(CAUSE_WORDS).toEqual(expected)
  for (const [cause, words] of Object.entries(expected)) {
    expect(isCause(cause)).toBe(true)
    expect(causeWords([cause as PromptCacheMissCause])).toBe(words)
  }
})

test('a cause Claude Code does not give is kept as unknown', () => {
  expect(isCause('cosmic_rays')).toBe(false)
  expect(isCause(7)).toBe(false)
  expect(isCause('toString')).toBe(false)
  expect(keptCauses(['tools_changed', 'cosmic_rays', 42])).toEqual(['tools_changed', 'unknown'])
})

test('repeats are kept once, in first-seen order', () => {
  expect(keptCauses(['ttl_expired_1h', 'tools_changed', 'ttl_expired_1h'])).toEqual([
    'ttl_expired_1h',
    'tools_changed',
  ])
  expect(keptCauses(['nope', 'unknown', 'other'])).toEqual(['unknown'])
  expect(unitedCauses(['model_changed', 'effort_changed'], ['effort_changed', 'tools_changed'])).toEqual([
    'model_changed',
    'effort_changed',
    'tools_changed',
  ])
})

test('several causes read as one line, and none reads as unknown', () => {
  expect(causeWords(['model_changed', 'effort_changed', 'auto_mode_changed'])).toBe(
    'model changed, effort changed, auto mode changed',
  )
  expect(causeWords([])).toBe('unknown cause')
})
