// The seven-day block: this session's reading of the account's 7-day window,
// merged with the readings the mod's other sessions on the computer shared
// through the store, held as a session value the pill draws from, and the one
// timer that redraws the pill as time passes and looks at the store again.
// The reading's check, merge rule and store write are the five-hour block's.
import type { EngineInterface, On, Timer } from 'claude-code'

import type { SevenDayReading } from '../../types'
import { shareReading } from '../five-hour/block'
import { asReading, isSameReading, merge, ownReading } from '../five-hour/shared'

const SEVEN_DAY = { plugin: 'session-state', key: 'sevenDay' } as const

/** The store key the mod's sessions share the latest 7-day reading under. */
const STORE_KEY = 'sevenDay'

/** The session's latest 7-day reading, or null while it has none. */
export async function heldSevenDay($: EngineInterface): Promise<SevenDayReading | null> {
  const { value } = await $.state.get(SEVEN_DAY)
  return asReading(value)
}

/**
 * The one write of the session value. It never passes `lasts`, unlike the
 * conversation's kept values: the reading belongs to the account, not to the
 * conversation, so a rewind or a branch must not bring back an old one, and
 * after a restart the store has the latest anyway.
 */
export async function holdSevenDay($: EngineInterface, value: SevenDayReading) {
  await $.state.set(SEVEN_DAY, value)
}

/**
 * Sets the session value to `value` merged into it, when that changes it, and
 * resolves to the session value as it then stands.
 */
async function holdMerged($: EngineInterface, value: SevenDayReading | null, now: number): Promise<SevenDayReading | null> {
  const held = await heldSevenDay($)
  const merged = merge(held, value, now)
  if (merged !== null && !isSameReading(merged, held)) await holdSevenDay($, merged)
  return merged
}

/** The 7-day reading the store holds, or null when it holds none or a malformed one; rejects as the store does. */
async function storedSevenDay($: EngineInterface): Promise<SevenDayReading | null> {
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
    const stored = await storedSevenDay($).catch(() => null)
    hasLooked = true
    hasReading = (await holdMerged($, stored, now)) !== null
  } catch {
    // The pill draws what it has.
  }
  if (!hasReading) {
    armLook($, MINUTE)
    return
  }
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // A session that cannot redraw, as one that has ended, keeps what it shows.
  }
}

export function registerSevenDayBlock(on: On) {
  // Every measurement carries the rate limits as of the last response: this
  // session's 7-day reading, shared through the store and held. The matcher
  // names every usage unit, so it matches every measurement while standing
  // apart from the five-hour block's bare hook. The event passes on first and
  // resolves as it did, whatever happens after. No session.end hook: a pending
  // timer at most makes one guarded store read and a redraw as the process ends,
  // and a look that finds no reading after the end sets another a minute later,
  // one read of the local store a minute until the process exits.
  on('session.measure', { changed: ['context', 'rateLimits', 'cost', 'promptCache'] }, async ($, e, next) => {
    const result = await next(e)
    try {
      const now = await $.clock.now()
      const own = ownReading(e.rateLimits, 'seven_day', now)
      if (own === null) return result
      const stored = await shareReading($, STORE_KEY, own, now).catch(() => null)
      await holdMerged($, merge(own, stored, now), now)
    } catch {
      // The pill keeps what it has.
    }
    return result
  })
}
