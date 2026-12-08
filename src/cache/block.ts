// The cache block: how it judges the main conversation's requests, the hooks
// that keep its value (kept.ts) right through requests, compactions and
// restores and that stop or move keeping the cache warm (warm.ts), and the
// one timer that redraws the pill as time passes. Claude Code's own figures
// are read while drawing (pill.tsx); the kept value holds their expiry and
// lifetime, to draw from before they come (after a restart or a resume).
import type { EngineInterface, ModelUsage, On, SessionPromptCache, Timer } from 'claude-code'

import type { Cache, CacheMiss } from '../../types'
import { keptCauses, unitedCauses } from './causes'
import { currentCache, keepCache, restoredCache } from './kept'
import { afterResponse, armPingQuietly, currentWarming, endWarming, stopWarming } from './warm'

export { asCache, currentCache, restoredCache } from './kept'

/** The share of what was cached a request must read not to count as a miss. */
const MISS_BELOW = 0.75

/** One main-thread request that got a response, as the block judges it. */
export type Request = {
  turnId: string
  /** The response's token counts. */
  usage: ModelUsage
  /** `$.session.model()` when the request was sent. */
  model: string
  /** The model that answered, by the id the API reports: a fallback's when one answered. */
  answeredBy?: string
  /** Whether Claude Code's figures before the request said the conversation was rewritten. */
  isRewritten: boolean
  /** `lastMissCauses` in Claude Code's figures before the request: an earlier miss's. */
  causesBefore: readonly unknown[] | undefined
  /** Claude Code's figures after the response: its causes of the latest miss, the expiry and lifetime. */
  after: SessionPromptCache | undefined
  /** Why the model stopped. */
  stopReason: StopReason
  sessionId: string
}

/** Why a response's model stopped, as `turn.step` reports it; null when no response arrived. */
export type StopReason = 'end_turn' | 'max_tokens' | 'stop_sequence' | 'tool_use' | 'pause_turn' | 'compaction' | 'refusal' | 'model_context_window_exceeded' | null

/** The stop reasons of a response that ends its turn with a reply: it calls no tool and does not pause. */
const REPLIES: readonly StopReason[] = ['end_turn', 'stop_sequence', 'max_tokens', 'refusal']

/**
 * Whether a request missed the cache: it read less than three quarters of
 * what the previous main request read and wrote. A request that hits reads
 * all of it, or nearly (a switch back to a model's earlier cache); a model
 * switch in a short conversation still reads the system prompt and tools that
 * every session keeps cached, about two thirds. Never the first request of a
 * conversation (nothing kept), the first after a rewrite, or one that read
 * and wrote nothing: it sent no cache marks, as when caching is off for its
 * model, so it never asked for the cache.
 */
export function isMiss(kept: Cache | null, request: Pick<Request, 'usage' | 'isRewritten'>): boolean {
  if (kept === null || kept.compacted || request.isRewritten) return false
  const { cache_read_input_tokens: read, cache_creation_input_tokens: written } = request.usage
  if (read === 0 && written === 0) return false
  return read < kept.cached * MISS_BELOW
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
 * turn's misses, and whether a turn of the conversation has ended with a
 * reply (the keep-warm button waits for one). A miss's causes are those Claude Code gave for it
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
  const cached = usage.cache_read_input_tokens + usage.cache_creation_input_tokens
  return {
    cached,
    // A request that cached nothing keeps the model that answered it, which
    // the cache off card names, so a fallback's caching off is not put on the
    // session's model.
    model: cached === 0 ? (request.answeredBy ?? request.model) : request.model,
    miss,
    compacted: false,
    expiresAt: after?.expiresAt ?? null,
    ttl: after?.expiresAt === undefined ? null : after.ttl,
    replied: (kept?.replied ?? false) || REPLIES.includes(request.stopReason),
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
  // one, then kept; the reason warming stopped goes, and a pending retry with
  // it, since the response renewed the cache. A subagent's request, or one
  // with no response, changes nothing; a keep-warm ping raises none. The
  // response passes on unchanged.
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
      answeredBy: result.usage.model,
      isRewritten: before !== undefined && before.recacheTokens === undefined,
      causesBefore: before?.lastMissCauses,
      after: (await $.session.usage()).promptCache,
      stopReason: result.stopReason,
      sessionId: await $.session.id(),
    }
    await keepCache($, afterRequest(await currentCache($), request))
    try {
      await afterResponse($)
    } catch {
      // Warming keeps what it held; the next response tries again.
    }
    return result
  })

  // A compaction of the main conversation shows at once, the next request is
  // not judged, even after a swap that loses Claude Code's sign of it, and
  // warming stops. The matcher leaves out `precompute` and keeps this hook
  // apart from the context block's.
  on('session.compact', { trigger: ['manual', 'auto', 'plugin'] }, async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined || result.skip !== undefined) return result
    const kept = await currentCache($)
    if (kept !== null && !kept.compacted) await keepCache($, { ...kept, compacted: true })
    try {
      await stopWarming($, 'compacted')
    } catch {
      // The check before the next ping stops it (warm.ts, rule 3).
    }
    return result
  })

  // The app does not redraw the band on a model switch; its picker runs
  // `/model`, so the warning shows once the command has run, and warming
  // stops when the model is no longer the last request's. Each ping checks
  // the model too, for a switch that did not come through here.
  on('command.run', { command: 'model' }, async ($, e, next) => {
    const result = await next(e)
    $.ui.invalidate('ui.render')
    try {
      if ((await currentWarming($))?.state === 'on') {
        const kept = await currentCache($)
        const model = await $.session.model()
        if (kept !== null && kept.model !== '' && kept.model !== model) await stopWarming($, 'model')
      }
    } catch {
      // The check before the next ping stops it (warm.ts, rule 4).
    }
    return result
  })

  // Claude Code's figures moved: draw them, which sets the timer again. Once
  // the event has passed on, a 5-minute cache stops warming; otherwise the
  // next ping follows the expiry. Both read Claude Code's live figures, since
  // a measurement raised as a response arrives carries those from before it.
  on('session.measure', { changed: 'promptCache' }, async ($, e, next) => {
    $.ui.invalidate('ui.render')
    const result = await next(e)
    try {
      if ((await currentWarming($))?.state === 'on') {
        if ((await $.session.usage()).promptCache?.ttl === '5m') await stopWarming($, 'lifetime')
        await armPingQuietly($)
      }
    } catch {
      // The check before the next ping stops it (warm.ts, rule 2).
    }
    return result
  })

  // The session's end: no timer runs on, and no ping of its warming goes out
  // after it, even one in flight that would set the timer again.
  on('session.end', async ($, e, next) => {
    timer?.cancel()
    timer = undefined
    endWarming(e.sessionId)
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
