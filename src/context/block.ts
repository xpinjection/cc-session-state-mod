// The context block: its kept reading of the main conversation's context, the
// size of each main-thread response during a turn, and the hooks that keep
// both right through turns, compactions and restores.
import type { EngineInterface, ModelUsage, On } from 'claude-code'

import type { LiveSize, Reading } from '../../types'

const READING = { plugin: 'session-state', key: 'reading' } as const
const LIVE_SIZE = { plugin: 'session-state', key: 'liveSize' } as const

/** Longer than any session or turn id Claude Code gives; a longer value is refused. */
const MAX_ID = 200

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_ID

/** A share of the window as a whole percentage, 0 to 100, as Claude Code rounds its `percent`. */
const wholeShare = (share: number) => Math.min(100, Math.max(0, Math.round(share)))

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
    isId(sessionId)
  return isWellFormed ? { tokens, window, percent, change, stale, sessionId } : null
}

/**
 * A live size as held, or null when the value is not one. A kept reading is
 * not one: it has no `turnId`.
 */
export function asLiveSize(value: unknown): LiveSize | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { tokens, window, percent, turnId, sessionId } = value as Record<string, unknown>
  const isWellFormed =
    isCount(tokens) &&
    isCount(window) &&
    window > 0 &&
    isCount(percent) &&
    percent <= 100 &&
    isId(turnId) &&
    isId(sessionId)
  return isWellFormed ? { tokens, window, percent, turnId, sessionId } : null
}

/**
 * The size of a main-thread response, from its own counts: the input it was
 * answered over, uncached, cache-written and cache-read together, as Claude
 * Code's `context.tokens` adds them, and its share of `window`. Null with no
 * window to measure against, or with counts that do not make a size.
 */
export function liveSizeOf(usage: ModelUsage, window: number, turnId: string, sessionId: string): LiveSize | null {
  if (!(window > 0)) return null
  const tokens = Math.round(usage.input_tokens + usage.cache_creation_input_tokens + usage.cache_read_input_tokens)
  const whole = Math.round(window)
  return asLiveSize({ tokens, window: whole, percent: wholeShare((tokens / whole) * 100), turnId, sessionId })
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
 * The size of this session's latest main-thread response in the running turn,
 * or null when none is held, it is malformed, or it belongs to another
 * conversation.
 */
export async function currentLiveSize($: EngineInterface): Promise<LiveSize | null> {
  const { value } = await $.state.get(LIVE_SIZE)
  const live = asLiveSize(value)
  return live !== null && live.sessionId === (await $.session.id()) ? live : null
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
 * The one write of the live size. It never passes `lasts`, unlike the kept
 * reading: the size during a turn is work of the running process, so a
 * rewind, a branch, a resume or a restart must never bring a size from the
 * middle of a turn back.
 */
async function holdLiveSize($: EngineInterface, live: LiveSize | null) {
  await $.state.set(LIVE_SIZE, live)
}

/**
 * Drops the live size, whichever session it belongs to, once the kept reading
 * has caught up with it. A failed write leaves it over a reading of the same
 * size, until the next response or turn writes again.
 */
async function dropLiveSize($: EngineInterface) {
  try {
    const { value } = await $.state.get(LIVE_SIZE)
    if (value !== null && value !== undefined) await holdLiveSize($, null)
  } catch {
    // See above.
  }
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
  const percent = wholeShare(context.percent ?? (tokens / window) * 100)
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

  // Each main-thread response during a turn: its size, held for the running
  // process alone. A subagent's response, or a request with no response,
  // changes nothing. The cache block holds the bare hook; every step names a
  // model. The response passes on as it came, whatever the write does.
  on('turn.step', { model: /./ }, async function* ($, e, next) {
    const result = yield* next(e)
    if (e.agentId !== undefined || result.usage === null) return result
    try {
      const { context } = await $.session.usage()
      const live = liveSizeOf(result.usage, context.window, e.turnId, await $.session.id())
      if (live !== null) await holdLiveSize($, live)
    } catch {
      // The pill keeps what it showed until the next response or the turn's end.
    }
    return result
  })

  // One reading per main-thread turn that got a reply; a subagent's turn, or
  // one interrupted or failed before any reply (no `usage`), keeps nothing:
  // Claude Code's figures then still describe the turn before. The reading
  // goes first, so the pill moves from the last response's size to the
  // reading of the same size, never back to the turn before's.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined) return result
    if (e.usage !== undefined) {
      const reading = await measure($, await currentReading($))
      if (reading !== null) await keepReading($, reading)
    }
    await dropLiveSize($)
    return result
  })

  // Claude Code reports the size after a compaction only with the next
  // response, so the last size shown dims until then: the turn's latest
  // response's when one is held, else the kept reading's.
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined || e.trigger === 'precompute' || result.skip !== undefined) {
      return result
    }
    const live = await currentLiveSize($)
    if (live !== null) {
      const { tokens, window, percent, sessionId } = live
      await keepReading($, { tokens, window, percent, change: null, stale: true, sessionId })
    } else {
      const last = await currentReading($)
      if (last !== null && !last.stale) await keepReading($, { ...last, change: null, stale: true })
    }
    await dropLiveSize($)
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
