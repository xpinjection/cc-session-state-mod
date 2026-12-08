// Which subscription windows the session's account has, as the running
// process's latest main-thread reply reported them: the value both limit
// pills read to hide a window the account lacks (an API key, a cloud provider,
// a plan without the 5-hour window), its checked read, its one write, and the
// turn.complete hook that sets it.
import type { EngineInterface, On, SessionRateLimit } from 'claude-code'

import type { ReportedWindows } from '../../types'
import type { WindowKind } from './shared'

const WINDOWS = { plugin: 'session-state', key: 'windows' } as const

/** Which of the windows the limit pills show `rateLimits` reports; a kind beside them is ignored. */
export function windowsOf(rateLimits: readonly SessionRateLimit[]): ReportedWindows {
  const has = (kind: WindowKind) => rateLimits.some(limit => limit.kind === kind)
  return { fiveHour: has('five_hour'), sevenDay: has('seven_day') }
}

/**
 * A held value, or null when the value is not one: an older version of the
 * mod may have written it, so it is input, checked before use.
 */
export function asWindows(value: unknown): ReportedWindows | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { fiveHour, sevenDay } = value as Record<string, unknown>
  if (typeof fiveHour !== 'boolean' || typeof sevenDay !== 'boolean') return null
  return { fiveHour, sevenDay }
}

/**
 * The windows the running process's latest main-thread reply reported, or
 * null before its first reply (or when the value is malformed): the pills then
 * show the stored readings as they would with the windows reported.
 */
export async function reportedWindows($: EngineInterface): Promise<ReportedWindows | null> {
  const { value } = await $.state.get(WINDOWS)
  return asWindows(value)
}

/**
 * The one write of the session value. It never passes `lasts`: the value
 * describes the account of the running process, and a new process (a restart,
 * a resume, a rewind, a branch) has no windows reported until its first reply,
 * so it must not inherit an earlier process's verdict.
 */
export async function holdWindows($: EngineInterface, value: ReportedWindows) {
  await $.state.set(WINDOWS, value)
}

/** Whether two values say the same of both windows. */
function isSameWindows(a: ReportedWindows | null, b: ReportedWindows | null): boolean {
  if (a === null || b === null) return a === b
  return a.fiveHour === b.fiveHour && a.sevenDay === b.sevenDay
}

export function registerWindows(on: On) {
  // A main-thread turn that got a reply: Claude Code's rate limits then list
  // the windows the last response reported. A subagent's turn, or one
  // interrupted or failed before any reply (no `usage`), changes nothing. The
  // matcher names every end reason, so it hears every turn while standing
  // apart from the context block's bare hook. A write only when the value
  // changes, so the band redraws only then. The event passes on first and
  // resolves as it did, whatever happens after.
  on('turn.complete', { reason: ['answer', 'aborted', 'refusal', 'error'] }, async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined || e.usage === undefined) return result
    try {
      const windows = windowsOf((await $.session.usage()).rateLimits)
      if (!isSameWindows(windows, await reportedWindows($))) await holdWindows($, windows)
    } catch {
      // The pills keep what they decided until the next reply.
    }
    return result
  })
}
