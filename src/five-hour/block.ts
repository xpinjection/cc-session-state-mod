// The five-hour block: this session's reading of the account's 5-hour window,
// merged with the readings the mod's other sessions on the computer shared
// through the store, held as a session value the pill draws from, and the one
// timer that redraws the pill as time passes and looks at the store again.
import type { EngineInterface, On, Timer } from 'claude-code'

import type { FiveHourReading, LimitReading } from '../../types'
import { asReading, isSameReading, merge, ownReading } from './shared'

const FIVE_HOUR = { plugin: 'session-state', key: 'fiveHour' } as const

/** The store key the mod's sessions share the latest reading under. */
const STORE_KEY = 'fiveHour'

/** The session's latest reading, or null while it has none. */
export async function heldReading($: EngineInterface): Promise<FiveHourReading | null> {
  const { value } = await $.state.get(FIVE_HOUR)
  return asReading(value)
}

/**
 * The one write of the session value. It never passes `lasts`, unlike the
 * other blocks' kept values: the reading belongs to the account, not to the
 * conversation, so a rewind or a branch must not bring back an old one, and
 * after a restart the store has the latest anyway.
 */
async function holdReading($: EngineInterface, value: FiveHourReading) {
  await $.state.set(FIVE_HOUR, value)
}

/**
 * Sets the session value to `value` merged into it, when that changes it, and
 * resolves to the session value as it then stands.
 */
async function holdMerged($: EngineInterface, value: FiveHourReading | null, now: number): Promise<FiveHourReading | null> {
  const held = await heldReading($)
  const merged = merge(held, value, now)
  if (merged !== null && !isSameReading(merged, held)) await holdReading($, merged)
  return merged
}

/**
 * Merges `own` into the reading stored under `key`: a versioned read, then a
 * write only while the key still stands at that version, read and tried once
 * more when another session wrote in between. No write when the merge is what
 * is stored. Resolves to what the store holds as far as this session knows;
 * rejects as the store does. The seven-day block shares its reading through it
 * too, under a key of its own.
 */
export async function shareReading($: EngineInterface, key: string, own: LimitReading, now: number): Promise<LimitReading | null> {
  let stored: LimitReading | null = null
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const read = await $.store.get(key, { isVersioned: true })
    stored = asReading(read.value)
    const next = merge(stored, own, now)
    if (next === null || isSameReading(next, stored)) return stored
    const { isSet } = await $.store.set(key, next, { ifVersion: read.version })
    if (isSet) return next
  }
  return stored
}

/** The reading the store holds, or null when it holds none or a malformed one; rejects as the store does. */
async function storedReading($: EngineInterface): Promise<FiveHourReading | null> {
  return asReading(await $.store.get(STORE_KEY))
}

/** The one timer that redraws the pill and looks at the store; undefined once it fired. */
let timer: Timer | undefined

/** The longest delay the pill asks for (`nextLook`): a hidden pill's wait before it looks again. */
const MINUTE = 60_000

/** Set once the timer has read the store in this load of the mod. */
let hasLooked = false

/** Whether the timer has looked at the store since the mod loaded. */
export function hasLookedAtStore(): boolean {
  return hasLooked
}

/**
 * Sets the timer `ms` from now, replacing the one set before; with null, none.
 * The pill calls it each time it draws. A look still pending is kept when
 * the new delay is a minute or more: no delay is longer, so the pending one
 * comes no later, and a hidden pill's minute-long wait would otherwise start
 * over at every redraw the other pills ask for, and never end.
 */
export function armLook($: EngineInterface, ms: number | null) {
  if (ms !== null && ms >= MINUTE && timer !== undefined) return
  timer?.cancel()
  timer =
    ms === null
      ? undefined
      : $.clock.after(ms, () => {
          timer = undefined
          void look($)
        })
}

/** Set by the session's end, so a look still under way then sets no other. */
let hasEnded = false

/**
 * The timer's work: takes the store's reading into the session value when it
 * wins, then redraws, which sets the next timer. A store that cannot be read
 * leaves the session value as it was. With no reading anywhere there is
 * nothing to draw: no redraw, and the look sets the next one itself, a minute
 * later, so another session's first reading shows within a minute.
 */
async function look($: EngineInterface) {
  let hasReading = true
  try {
    const now = await $.clock.now()
    const stored = await storedReading($).catch(() => null)
    hasLooked = true
    hasReading = (await holdMerged($, stored, now)) !== null
  } catch {
    // The pill draws what it has.
  }
  if (!hasReading) {
    if (!hasEnded) armLook($, MINUTE)
    return
  }
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // A session that cannot redraw, as one that has ended, keeps what it shows.
  }
}

export function registerFiveHourBlock(on: On) {
  // Every measurement carries the rate limits as of the last response: this
  // session's reading, shared through the store and held. The event passes on
  // first and resolves as it did, whatever happens after.
  on('session.measure', async ($, e, next) => {
    const result = await next(e)
    try {
      const now = await $.clock.now()
      const own = ownReading(e.rateLimits, 'five_hour', now)
      if (own === null) return result
      const stored = await shareReading($, STORE_KEY, own, now).catch(() => null)
      await holdMerged($, merge(own, stored, now), now)
    } catch {
      // The pill keeps what it has.
    }
    return result
  })

  // Every reason a session ends, so this hook stands apart from the cache
  // block's bare one.
  on('session.end', { reason: ['clear', 'resume', 'logout', 'prompt_input_exit', 'other', 'unload'] }, async ($, e, next) => {
    hasEnded = true
    timer?.cancel()
    timer = undefined
    return next(e)
  })
}
