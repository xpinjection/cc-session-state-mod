// The context block: its kept reading of the main conversation's context, and
// the hooks that keep it right through turns, compactions and restores.
import type { EngineInterface, On } from 'claude-code'

import type { Reading } from '../../types'

const READING = { plugin: 'session-state', key: 'reading' } as const

/** Longer than any session id Claude Code gives; a longer value is refused. */
const MAX_SESSION_ID = 200

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

/**
 * A reading as kept, or null when the value is not one: the transcript can be
 * read and edited by the model's tools or anyone with the file, so a restored
 * value is input, checked before use.
 */
export function asReading(value: unknown): Reading | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { tokens, window, percent, change, stale, sessionId } = value as Record<string, unknown>
  const isWellFormed =
    isCount(tokens) &&
    isCount(window) &&
    window > 0 &&
    isCount(percent) &&
    percent <= 100 &&
    (change === null || (typeof change === 'number' && Number.isSafeInteger(change))) &&
    typeof stale === 'boolean' &&
    typeof sessionId === 'string' &&
    sessionId.length > 0 &&
    sessionId.length <= MAX_SESSION_ID
  return isWellFormed ? { tokens, window, percent, change, stale, sessionId } : null
}

/**
 * What a reading the engine restores becomes, in the session `sessionId`:
 * nothing when it is malformed; as kept when it belongs to this session (the
 * same conversation reopened); when it belongs to another (a rewind or a
 * branch, made as a fork), this session's from now on, without its change,
 * since the size before the swap is not known here.
 */
export function restoredReading(value: unknown, sessionId: string): Reading | null {
  const restored = asReading(value)
  if (restored === null) return null
  return restored.sessionId === sessionId ? restored : { ...restored, change: null, sessionId }
}

/**
 * The kept reading of this session's conversation, or null when none is kept,
 * it is malformed, or it belongs to another conversation (one a `/clear` left
 * behind in the same process).
 */
export async function currentReading($: EngineInterface): Promise<Reading | null> {
  const { value } = await $.state.get(READING)
  const reading = asReading(value)
  return reading !== null && reading.sessionId === (await $.session.id()) ? reading : null
}

/**
 * The one write of the kept reading. It always passes `lasts: "transcript"`: a
 * single write without it would stop the value coming back with the
 * conversation.
 */
async function keepReading($: EngineInterface, reading: Reading | null) {
  await $.state.set(READING, reading, { lasts: 'transcript' })
}

/**
 * A fresh reading of the context as Claude Code reports it, with its change
 * from the reading it replaces; null while Claude Code reports no size.
 */
async function measure($: EngineInterface, previous: Reading | null): Promise<Reading | null> {
  const { context } = await $.session.usage()
  if (context.tokens === undefined || !(context.window > 0)) return null
  const tokens = Math.round(context.tokens)
  const window = Math.round(context.window)
  const percent = Math.min(100, Math.max(0, Math.round(context.percent ?? (tokens / window) * 100)))
  const change = previous === null || previous.stale ? null : tokens - previous.tokens
  return { tokens, window, percent, change, stale: false, sessionId: await $.session.id() }
}

export function registerContextBlock(on: On) {
  // A first reading when nothing is kept: a conversation from before the mod,
  // a rewind to a point with no reading, a reload with nothing kept yet. With
  // no size reported (a new session, a clear), nothing is shown yet.
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    if ((await currentReading($)) === null) {
      const first = await measure($, null)
      if (first !== null) await keepReading($, first)
    }
    return result
  })

  // One reading per main-thread turn that got a reply; a subagent's turn, or
  // one interrupted or failed before any reply (no `usage`), changes nothing:
  // Claude Code's figures then still describe the turn before.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined || e.usage === undefined) return result
    const reading = await measure($, await currentReading($))
    if (reading !== null) await keepReading($, reading)
    return result
  })

  // Claude Code reports the size after a compaction only with the next
  // response, so the last size dims until then.
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined || e.trigger === 'precompute' || result.skip !== undefined) {
      return result
    }
    const last = await currentReading($)
    if (last !== null && !last.stale) await keepReading($, { ...last, change: null, stale: true })
    return result
  })

  // A reading the engine restores at a process start (restoredReading). Should
  // the check fail, the restored value counts as nothing kept, and the next
  // session.start or turn reads the size afresh.
  on('state.set', { plugin: 'session-state', key: 'reading' }, async ($, e, next) => {
    if (next.origin.plugin !== 'engine') return next(e)
    return next({ ...e, value: restoredReading(e.value, await $.session.id()) })
  }).catch(($, e, next) => {
    if (next.called || next.origin.plugin !== 'engine') return next(e)
    return next({ ...e, value: null })
  })
}
