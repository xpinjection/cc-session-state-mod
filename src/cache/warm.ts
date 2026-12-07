// Keeping a 1-hour prompt cache warm while the person is away: the 2-, 4- or
// 8-hour window a press on the cache pill's card arms, its one ping timer,
// the ping (a tool-less fork of the main thread's last request, which reads
// the conversation from the cache and so renews it) and the judgement of what
// a ping read. The pure parts decide; the rest reads the engine and acts. The
// idea comes from the cache-tax mod (karanb192/cache-tax, MIT).
import type { EngineInterface, ModelForkResult, SessionPromptCache, Timer } from 'claude-code'

import type { Cache, Warming, WarmingStop } from '../../types'
import { currentCache, keepCache } from './kept'

const WARMING = { plugin: 'session-state', key: 'warming' } as const

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/**
 * How long a press can keep the cache warm, in order: the card's `2h`, `4h`
 * and `8h`. Two hours is the shortest, since with no press the cache already
 * lasts up to an hour; eight the longest, at most 10 pings.
 */
export const LENGTHS: readonly number[] = [2 * HOUR, 4 * HOUR, 8 * HOUR]

/** How long before the expiry a ping goes out: the pill's own warning threshold for a 1-hour cache. */
export const THRESHOLD = 10 * MINUTE

/** The waits before each retry of a ping the API refused as busy or failing. */
export const RETRY_DELAYS: readonly number[] = [MINUTE, 2 * MINUTE, 4 * MINUTE]

/** A retry goes out only while it lands at least this long before the expiry. */
const RETRY_MARGIN = MINUTE

/**
 * The ping's one message. It names no `effort`: a level other than the
 * session's could write the whole conversation again, so it asks for haste.
 */
export const PING_PROMPT =
  'You have no tools here. Reply with the single word warm, straight away, without thinking it over.'

const STOPS: readonly string[] = ['gone', 'failed', 'lifetime', 'compacted', 'model', 'expired', 'nothing-to-fork']

/** Longer than any session id Claude Code gives; a longer value is refused. */
const MAX_TEXT = 200

export type WarmingOn = Extract<Warming, { state: 'on' }>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

const isRetries = (value: unknown): value is number => isCount(value) && value <= RETRY_DELAYS.length

const isStatus = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599)

const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= MAX_TEXT

/**
 * A held warming value as the block writes one, or null when the value is
 * not one: every value read back is checked before use.
 */
export function asWarming(value: unknown): Warming | null {
  if (!isRecord(value)) return null
  if (value.state === 'on') {
    const { armedAt, until, pings, read, retries, retryAt, sessionId } = value
    const isWellFormed =
      isCount(armedAt) &&
      isCount(until) &&
      until > armedAt &&
      isCount(pings) &&
      isCount(read) &&
      isRetries(retries) &&
      (retryAt === null || isCount(retryAt)) &&
      isId(sessionId)
    return isWellFormed ? { state: 'on', armedAt, until, pings, read, retries, retryAt, sessionId } : null
  }
  if (value.state === 'stopped') {
    const { reason, status, retries, sessionId } = value
    const isWellFormed =
      typeof reason === 'string' && STOPS.includes(reason) && isStatus(status) && isRetries(retries) && isId(sessionId)
    return isWellFormed ? { state: 'stopped', reason: reason as WarmingStop, status, retries, sessionId } : null
  }
  return null
}

/**
 * The warming value of this session, or null when none is held, it is
 * malformed, or it belongs to another session (one a `/clear` left behind).
 */
export async function currentWarming($: EngineInterface): Promise<Warming | null> {
  const { value } = await $.state.get(WARMING)
  const held = asWarming(value)
  if (held === null) return null
  return held.sessionId === (await $.session.id()) ? held : null
}

/**
 * The one write of the warming value. It never passes `lasts`, unlike the
 * kept cache value: warming is work of the running process, so a rewind, a
 * branch, a resume or a restart must never bring an old window back.
 */
export async function holdWarming($: EngineInterface, value: Warming | null) {
  await $.state.set(WARMING, value)
}

/** A window of `length` that has just been armed at `now`. */
export function armed(now: number, sessionId: string, length: number): WarmingOn {
  return { state: 'on', armedAt: now, until: now + length, pings: 0, read: 0, retries: 0, retryAt: null, sessionId }
}

/** The window stopped for `reason`; `status` for a failed ping. */
export function stoppedBy(warming: WarmingOn, reason: WarmingStop, status: number | null = null): Warming {
  return { state: 'stopped', reason, status, retries: warming.retries, sessionId: warming.sessionId }
}

/**
 * When the next ping is due: 10 minutes before the expiry, or a pending
 * retry's time when that is later. A request that renewed the cache meanwhile
 * moves the expiry, so the ping follows it and a pending retry is dropped.
 */
export function nextPingAt(warming: WarmingOn, expiresAt: number): number {
  const due = expiresAt - THRESHOLD
  return warming.retryAt === null ? due : Math.max(due, warming.retryAt)
}

/** The expiry an answered ping was sent for, in the window it was sent for. */
export type PingedFor = { armedAt: number; expiresAt: number }

/** What a check before a ping reads. */
export type WarmCheck = {
  warming: WarmingOn
  /** Claude Code's figures, read when the check is made. */
  figures: SessionPromptCache | undefined
  /** The cache block's kept value for this conversation. */
  kept: Cache | null
  /** `$.session.model()`. */
  model: string
  now: number
  /**
   * The expiry the last answered ping was sent for, and its window: no second
   * ping of that window goes out for it. Null for none.
   */
  pingedFor: PingedFor | null
}

/** What warming does next: end, stop for a reason, wait until a time, or ping now. */
export type WarmStep =
  | { kind: 'end' }
  | { kind: 'stop'; reason: WarmingStop }
  | { kind: 'wait'; at: number }
  | { kind: 'ping' }

/**
 * The checks before a ping, in order: the window's end; the lifetime; a
 * compaction; another model; an expiry already passed (a timer that fired
 * late); then the next ping's time, which ends warming when it falls at or
 * after the window's end. Claude Code moves its expiry as soon as a ping is
 * answered; should it ever not, no second ping goes out for the same expiry,
 * and warming stops once it passes.
 */
export function warmStep({ warming, figures, kept, model, now, pingedFor }: WarmCheck): WarmStep {
  if (now >= warming.until) return { kind: 'end' }
  if (figures?.expiresAt === undefined) return { kind: 'stop', reason: 'expired' }
  if (figures.ttl !== '1h') return { kind: 'stop', reason: 'lifetime' }
  if (kept?.compacted === true || figures.recacheTokens === undefined) return { kind: 'stop', reason: 'compacted' }
  if (kept !== null && kept.model !== '' && kept.model !== model) return { kind: 'stop', reason: 'model' }
  if (figures.expiresAt <= now) return { kind: 'stop', reason: 'expired' }
  const at = nextPingAt(warming, figures.expiresAt)
  if (at >= warming.until) return { kind: 'end' }
  const isPinged = pingedFor?.armedAt === warming.armedAt && pingedFor.expiresAt === figures.expiresAt
  if (isPinged && warming.retryAt === null) return { kind: 'wait', at: figures.expiresAt }
  return at > now ? { kind: 'wait', at } : { kind: 'ping' }
}

/** What a ping's result says about the cache. */
export type Readback =
  | { kind: 'warm'; read: number }
  | { kind: 'gone' }
  | { kind: 'busy'; status: number | null }
  | { kind: 'failed'; status: number | null }
  | { kind: 'nothing-to-fork' }

/**
 * Judges a ping's result (null: the call rejected). An API error with no
 * status, 429 or a 5xx is the API busy or failing, worth a retry; any other is
 * a failure, as is a fork cut off before any response came (an abort or an
 * empty reply that read and wrote nothing). Any other result read the cache
 * warm when it read something and wrote less than a tenth of that; else the
 * cache was already gone.
 */
export function readback(result: ModelForkResult | null): Readback {
  if (result === null) return { kind: 'failed', status: null }
  if (!result.isAnswered && result.reason === 'nothing-to-fork') return { kind: 'nothing-to-fork' }
  if (!result.isAnswered && result.reason === 'api-error') {
    const { status } = result
    return status === null || status === 429 || status >= 500 ? { kind: 'busy', status } : { kind: 'failed', status }
  }
  const { cache_read_input_tokens: read, cache_creation_input_tokens: written } = result.usage
  if (!result.isAnswered && read === 0 && written === 0) return { kind: 'failed', status: null }
  return read === 0 || written >= read / 10 ? { kind: 'gone' } : { kind: 'warm', read }
}

/**
 * When a refused ping goes out again after `retries` retries, or null when
 * they are used up or the next would land inside the expiry's last minute.
 */
export function retryAt(retries: number, now: number, expiresAt: number): number | null {
  const delay = RETRY_DELAYS[retries]
  if (delay === undefined) return null
  const at = now + delay
  return at <= expiresAt - RETRY_MARGIN ? at : null
}

/** The warming value after a ping came back at `now`, with Claude Code's expiry as it stands then. */
export function afterPing(warming: WarmingOn, back: Readback, now: number, expiresAt: number | undefined): Warming {
  switch (back.kind) {
    case 'warm':
      return { ...warming, pings: warming.pings + 1, read: warming.read + back.read, retries: 0, retryAt: null }
    case 'gone':
      return stoppedBy(warming, 'gone')
    case 'nothing-to-fork':
      return stoppedBy(warming, 'nothing-to-fork')
    case 'failed':
      return stoppedBy(warming, 'failed', back.status)
    case 'busy': {
      const at = expiresAt === undefined ? null : retryAt(warming.retries, now, expiresAt)
      return at === null ? stoppedBy(warming, 'failed', back.status) : { ...warming, retries: warming.retries + 1, retryAt: at }
    }
  }
}

/** The one timer for pings, apart from the pill's redraw timer. */
let pingTimer: Timer | undefined

/** True while a ping is out: only one goes out at a time. */
let isPinging = false

/** The expiry the last answered ping was sent for, and its window (WarmCheck). */
let pingedFor: PingedFor | null = null

/**
 * The window stopped in this process, by `armedAt`: by the person, or by a
 * ping result that could not be recorded. It sends no ping even though its
 * stop is not written.
 */
let stoppedWindow: number | null = null

/** The session whose end this module copy heard: none of its windows sets a timer or pings again. */
let endedSession: string | null = null

/** Whether `warming` may still ping: not a window the person stopped, nor one of a session that ended. */
function isLive(warming: WarmingOn): boolean {
  return warming.armedAt !== stoppedWindow && warming.sessionId !== endedSession
}

/** Cancels the ping timer. */
export function cancelPing() {
  pingTimer?.cancel()
  pingTimer = undefined
}

/** At the session's end: the timer goes, and no window of that session sets one or pings again. */
export function endWarming(sessionId: string) {
  endedSession = sessionId
  cancelPing()
}

/** Reads what a check before a ping needs. */
async function checkOf($: EngineInterface, warming: WarmingOn): Promise<WarmCheck> {
  return {
    warming,
    figures: (await $.session.usage()).promptCache,
    kept: await currentCache($),
    model: await $.session.model(),
    now: await $.clock.now(),
    pingedFor,
  }
}

/**
 * Sets the ping timer for the next check: at the next ping's time, or at once
 * when warming should ping, end or stop now. It writes nothing, so a drawing
 * may call it; the timer's own check does the rest. With warming not on, or
 * stopped or ended in this process (isLive), no timer runs.
 */
export async function armPing($: EngineInterface) {
  const warming = await currentWarming($)
  if (warming?.state !== 'on' || !isLive(warming)) {
    cancelPing()
    return
  }
  const check = await checkOf($, warming)
  const step = warmStep(check)
  const delay = step.kind === 'wait' ? step.at - check.now : 0
  cancelPing()
  // A check that fails leaves the value as it was: the next drawing or
  // measurement sets the timer again.
  pingTimer = $.clock.after(delay, () => {
    checkWarming($).catch(() => undefined)
  })
}

/**
 * The timer's check: reads Claude Code's figures, the kept value, the model
 * and the time again, so a request that renewed the cache since the timer was
 * set moves the ping instead of sending it.
 */
async function checkWarming($: EngineInterface) {
  pingTimer = undefined
  if (isPinging) return
  const warming = await currentWarming($)
  if (warming?.state !== 'on' || !isLive(warming)) return
  const check = await checkOf($, warming)
  const step = warmStep(check)
  if (step.kind === 'wait') return armPing($)
  if (step.kind === 'ping') return ping($, warming)
  await replaceWarming($, warming, step.kind === 'end' ? null : stoppedBy(warming, step.reason))
}

/** Writes `value` only while the window `expected` is still the one held. */
async function replaceWarming($: EngineInterface, expected: WarmingOn, value: Warming | null) {
  const held = await currentWarming($)
  if (held?.state !== 'on' || held.armedAt !== expected.armedAt) return
  await holdWarming($, value)
}

/**
 * One ping: the fork, then its readback applied to the window it was sent
 * for. A stop, a new press or a new session meanwhile drops the result. The
 * write redraws the pill, which no measurement does after a fork. The flag is
 * checked and set before anything is awaited, so two checks that overlap send
 * one ping. Right before the fork the window is read again, so a stop, a
 * compaction, a model switch or the session's end since the check sends
 * nothing.
 *
 * A result other than warm that is not recorded would leave the same ping
 * due at once, sent again and again until the cache expires: that window
 * sends no further ping in this process (isLive), as after a stop that could
 * not be written. A warm one needs no stop: `pingedFor` keeps its expiry from
 * being pinged twice. Neither does a window no longer held (a restart, a stop
 * or an end meanwhile), which sends nothing anyway: it leaves the one stopped
 * slot to the window held, whose stop may not have been written.
 */
async function ping($: EngineInterface, warming: WarmingOn) {
  if (isPinging) return
  isPinging = true
  let back: Readback | null = null
  let isRecorded = false
  let isReplaced = false
  try {
    const current = await currentWarming($)
    const isSame = current?.state === 'on' && current.armedAt === warming.armedAt && isLive(current)
    if (!isSame) return
    const sentFor = (await $.session.usage()).promptCache?.expiresAt
    let result: ModelForkResult | null = null
    try {
      result = await $.model.fork({ prompt: PING_PROMPT })
    } catch {
      result = null
    }
    back = readback(result)
    const now = await $.clock.now()
    const figures = (await $.session.usage()).promptCache
    const expiresAt = figures?.expiresAt
    if (back.kind === 'warm' && sentFor !== undefined) pingedFor = { armedAt: warming.armedAt, expiresAt: sentFor }
    if (back.kind === 'warm') await renewKept($, figures)
    const held = await currentWarming($)
    if (held?.state === 'on' && held.armedAt === warming.armedAt) {
      await holdWarming($, afterPing(held, back, now, expiresAt))
      isRecorded = true
    } else isReplaced = true
  } catch {
    // The value stays as it was; the next check reads it again.
  } finally {
    isPinging = false
  }
  if (!isRecorded && !isReplaced && back !== null && back.kind !== 'warm') stoppedWindow = warming.armedAt
  await armPing($)
}

/**
 * After a ping that found the cache warm: the kept value takes the expiry and
 * lifetime from Claude Code's `figures` after the fork, when that expiry is
 * later than the kept one, so a restart or a resume shows what the ping gave.
 * Nothing else changes, since a ping is not one of the conversation's
 * requests. The kept value is read again right before, and written through
 * `keepCache`, so it stays with the conversation. A failure leaves it as it
 * was.
 */
async function renewKept($: EngineInterface, figures: SessionPromptCache | undefined) {
  try {
    if (figures?.expiresAt === undefined) return
    const kept = await currentCache($)
    if (kept === null || (kept.expiresAt !== null && figures.expiresAt <= kept.expiresAt)) return
    await keepCache($, { ...kept, expiresAt: figures.expiresAt, ttl: figures.ttl })
  } catch {
    // The kept expiry stays as it was.
  }
}

/**
 * A press on one of the lengths, `Keep it warm while you're away` or
 * `Restart from now`: arms a window of `length` from now, in place of any held.
 * A ping out meanwhile applies its result only to the window it was sent for.
 * A write that fails changes nothing.
 */
export async function pressKeepWarm($: EngineInterface, length: number) {
  try {
    await holdWarming($, armed(await $.clock.now(), await $.session.id(), length))
  } catch {
    return
  }
  pingedFor = null
  stoppedWindow = null
  await armPingQuietly($)
}

/**
 * A press on `stop`: no further ping of this window goes out, even when the
 * write fails; the card then still shows the window, and `stop` can be pressed
 * again.
 */
export async function pressStop($: EngineInterface) {
  cancelPing()
  try {
    const held = await currentWarming($)
    if (held?.state === 'on') stoppedWindow = held.armedAt
    await holdWarming($, null)
  } catch {
    // The window's pings stay stopped (isLive); the card shows what the value says.
  }
}

/**
 * `armPing` for a drawing, a press or a hook, which must not fail for it: a
 * failure leaves no timer until the next drawing or measurement sets one.
 */
export async function armPingQuietly($: EngineInterface) {
  try {
    await armPing($)
  } catch {
    // Set again by the next drawing or measurement.
  }
}

/** Stops warming for `reason` when it is on; nothing otherwise. */
export async function stopWarming($: EngineInterface, reason: WarmingStop) {
  const held = await currentWarming($)
  if (held?.state !== 'on') return
  cancelPing()
  await holdWarming($, stoppedBy(held, reason))
}

/**
 * After a main-thread response, which renewed the cache: the reason warming
 * stopped goes, and so does a pending retry, so the next ping is a new one with
 * its own retries.
 */
export async function afterResponse($: EngineInterface) {
  const held = await currentWarming($)
  if (held?.state === 'stopped') await holdWarming($, null)
  else if (held?.state === 'on' && (held.retries !== 0 || held.retryAt !== null)) {
    await holdWarming($, { ...held, retries: 0, retryAt: null })
  }
}
