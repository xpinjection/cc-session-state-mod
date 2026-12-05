// The cache block: what it keeps of the main conversation's prompt cache, the
// hooks that keep it right through requests, compactions and restores, and
// the one timer that redraws the pill as time passes. Claude Code's own
// figures are read while drawing (pill.tsx), never kept.
import type { EngineInterface, ModelUsage, On, SessionPromptCache, Timer } from 'claude-code'

import type { Cache, CacheMiss } from '../../types'
import { isCause, keptCauses, unitedCauses } from './causes'

const CACHE = { plugin: 'session-state', key: 'cache' } as const

/** The share of what was cached a request must read not to count as a miss. */
const MISS_BELOW = 0.75

/** Longer than any session id, turn id or model name Claude Code gives; a longer value is refused. */
const MAX_TEXT = 200

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

const isText = (value: unknown, minLength: number): value is string =>
  typeof value === 'string' && value.length >= minLength && value.length <= MAX_TEXT

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isTtl = (value: unknown): value is '5m' | '1h' => value === '5m' || value === '1h'

/** A kept miss, null for none, or undefined when the value is not one. */
function asMiss(value: unknown): CacheMiss | null | undefined {
  if (value === null) return null
  if (!isRecord(value)) return undefined
  const { turnId, causes, written } = value
  const isWellFormed =
    isText(turnId, 1) &&
    Array.isArray(causes) &&
    causes.every(isCause) &&
    new Set(causes).size === causes.length &&
    isCount(written)
  return isWellFormed ? { turnId, causes: [...causes], written } : undefined
}

/**
 * A kept value as the block keeps one, or null when the value is not one:
 * the transcript can be read and edited by the model's tools or anyone with
 * the file, so a restored value is input, checked before use.
 */
export function asCache(value: unknown): Cache | null {
  if (!isRecord(value)) return null
  const { cached, model, compacted, sessionId } = value
  const miss = asMiss(value.miss)
  // Values kept before these two were added have neither: read as none.
  const expiresAt = value.expiresAt === undefined ? null : value.expiresAt
  const ttl = value.ttl === undefined ? null : value.ttl
  const isWellFormed =
    isCount(cached) &&
    isText(model, 0) &&
    miss !== undefined &&
    typeof compacted === 'boolean' &&
    (expiresAt === null || isCount(expiresAt)) &&
    (ttl === null || isTtl(ttl)) &&
    isText(sessionId, 1)
  return isWellFormed ? { cached, model, miss, compacted, expiresAt, ttl, sessionId } : null
}

/**
 * What a value the engine restores becomes, in the session `sessionId`:
 * nothing when it is malformed; as kept when it belongs to this session (the
 * same conversation reopened); when it belongs to another (a rewind or a
 * branch, made as a fork), this session's from now on, without the expiry:
 * at that point it is only a lower bound, since later requests of the
 * conversation read that part of the cache and renewed it.
 */
export function restoredCache(value: unknown, sessionId: string): Cache | null {
  const restored = asCache(value)
  if (restored === null) return null
  return restored.sessionId === sessionId ? restored : { ...restored, expiresAt: null, ttl: null, sessionId }
}

/**
 * The kept value of this session's conversation, or null when none is kept,
 * it is malformed, or it belongs to another conversation (one a `/clear` left
 * behind in the same process).
 */
export async function currentCache($: EngineInterface): Promise<Cache | null> {
  const { value } = await $.state.get(CACHE)
  const kept = asCache(value)
  return kept !== null && kept.sessionId === (await $.session.id()) ? kept : null
}

/**
 * The one write of the kept value. It always passes `lasts: "transcript"`: a
 * single write without it would stop the value coming back with the
 * conversation.
 */
async function keepCache($: EngineInterface, value: Cache) {
  await $.state.set(CACHE, value, { lasts: 'transcript' })
}

/** One main-thread request that got a response, as the block judges it. */
export type Request = {
  turnId: string
  /** The response's token counts. */
  usage: ModelUsage
  /** `$.session.model()` when the request was sent. */
  model: string
  /** Whether Claude Code's figures before the request said the conversation was rewritten. */
  isRewritten: boolean
  /** `lastMissCauses` in Claude Code's figures before the request: an earlier miss's. */
  causesBefore: readonly unknown[] | undefined
  /** Claude Code's figures after the response: its causes of the latest miss, the expiry and lifetime. */
  after: SessionPromptCache | undefined
  sessionId: string
}

/**
 * Whether a request missed the cache: it read less than three quarters of
 * what the previous main request read and wrote. A request that hits reads
 * all of it, or nearly (a switch back to a model's earlier cache); a model
 * switch in a short conversation still reads the system prompt and tools that
 * every session keeps cached, about two thirds. Never the first request of a
 * conversation (nothing kept) or the first after a rewrite.
 */
export function isMiss(kept: Cache | null, request: Pick<Request, 'usage' | 'isRewritten'>): boolean {
  if (kept === null || kept.compacted || request.isRewritten) return false
  return request.usage.cache_read_input_tokens < kept.cached * MISS_BELOW
}

/**
 * The causes Claude Code gave for this request's miss: `lastMissCauses` after
 * it, when they differ from before it. Claude Code keeps an earlier miss's
 * causes through the requests that hit after it, so unchanged causes may not
 * be this request's; two misses in a row with the same causes lose them.
 */
export function freshCauses(before: readonly unknown[] | undefined, after: readonly unknown[] | undefined): readonly unknown[] {
  if (after === undefined) return []
  const isUnchanged =
    before !== undefined && before.length === after.length && before.every((cause, i) => cause === after[i])
  return isUnchanged ? [] : after
}

/**
 * The kept value after a request: what it read and wrote, the expiry and
 * lifetime Claude Code reported after it, the model it was sent with, and the
 * turn's misses. A miss's causes are those Claude Code gave for it
 * (freshCauses), with `model_changed` when the model is not the last
 * request's: Claude Code does not always give it. A miss joins one already
 * kept for the same turn; with no miss, the turn's kept miss stays and another
 * turn's goes.
 */
export function afterRequest(kept: Cache | null, request: Request): Cache {
  const { usage, turnId, after } = request
  const previous = kept?.miss ?? null
  const isSameTurn = previous !== null && previous.turnId === turnId
  let miss: CacheMiss | null = isSameTurn ? previous : null
  if (isMiss(kept, request)) {
    const isModelChanged = kept !== null && kept.model !== '' && kept.model !== request.model
    const given = freshCauses(request.causesBefore, after?.lastMissCauses)
    const causes = keptCauses([...given, ...(isModelChanged ? ['model_changed'] : [])])
    const written = usage.cache_creation_input_tokens
    miss = isSameTurn
      ? { turnId, causes: unitedCauses(previous.causes, causes), written: previous.written + written }
      : { turnId, causes, written }
  }
  return {
    cached: usage.cache_read_input_tokens + usage.cache_creation_input_tokens,
    model: request.model,
    miss,
    compacted: false,
    expiresAt: after?.expiresAt ?? null,
    ttl: after?.expiresAt === undefined ? null : after.ttl,
    sessionId: request.sessionId,
  }
}

/** The one timer that redraws the pill when its text would next change. */
let timer: Timer | undefined

/**
 * Sets the redraw timer `ms` from now, replacing the one set before; with
 * null, none. The pill calls it each time it draws.
 */
export function armTimer($: EngineInterface, ms: number | null) {
  timer?.cancel()
  timer = ms === null ? undefined : $.clock.after(ms, () => $.ui.invalidate('ui.render'))
}

export function registerCacheBlock(on: On) {
  // Each main-thread request that got a response: judged against the last
  // one, then kept. A subagent's request, or one with no response, changes
  // nothing. The response passes on unchanged.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) return yield* next(e)
    const model = await $.session.model()
    const before = (await $.session.usage()).promptCache
    const result = yield* next(e)
    if (result.usage === null) return result
    const request: Request = {
      turnId: e.turnId,
      usage: result.usage,
      model,
      isRewritten: before !== undefined && before.recacheTokens === undefined,
      causesBefore: before?.lastMissCauses,
      after: (await $.session.usage()).promptCache,
      sessionId: await $.session.id(),
    }
    await keepCache($, afterRequest(await currentCache($), request))
    return result
  })

  // A compaction of the main conversation shows at once, and the next
  // request is not judged, even after a swap that loses Claude Code's sign of
  // it. The matcher leaves out `precompute` and keeps this hook apart from the
  // context block's.
  on('session.compact', { trigger: ['manual', 'auto', 'plugin'] }, async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined || result.skip !== undefined) return result
    const kept = await currentCache($)
    if (kept !== null && !kept.compacted) await keepCache($, { ...kept, compacted: true })
    return result
  })

  // The app does not redraw the band on a model switch; its picker runs
  // `/model`, so the warning shows once the command has run.
  on('command.run', { command: 'model' }, async ($, e, next) => {
    const result = await next(e)
    $.ui.invalidate('ui.render')
    return result
  })

  // Claude Code's figures moved: draw them, which sets the timer again.
  on('session.measure', { changed: 'promptCache' }, async ($, e, next) => {
    $.ui.invalidate('ui.render')
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    timer?.cancel()
    timer = undefined
    return next(e)
  })

  // A value the engine restores at a process start (restoredCache). Should the
  // check fail, the restored value counts as nothing kept.
  on('state.set', { plugin: 'session-state', key: 'cache' }, async ($, e, next) => {
    if (next.origin.plugin !== 'engine') return next(e)
    return next({ ...e, value: restoredCache(e.value, await $.session.id()) })
  }).catch(($, e, next) => {
    if (next.called || next.origin.plugin !== 'engine') return next(e)
    return next({ ...e, value: null })
  })
}
