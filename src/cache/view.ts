// What the cache pill shows, from Claude Code's prompt cache figures, the
// time, the session's model and the block's kept value: pure, so every state
// is tested without the engine.
import type { SessionPromptCache } from 'claude-code'

import type { Cache, Warming, WarmingStop } from '../../types'
import type { BandButton, CardLine } from '../band'
import { short } from '../context/format'
import { modelName, shortId } from '../model-name'
import { causeWords } from './causes'
import { clockTime, minutesLeft, minutesShown } from './format'
import type { Tone } from './hourglass'
import { LENGTHS, nextPingAt, type WarmingOn } from './warm'

/** The pill's states, in the order the first that applies wins. */
export type CacheState =
  | 'caching-off'
  | 'missed-only'
  | 'compacted'
  | 'expired'
  | 'model-changed'
  | 'near-expiry'
  | 'warm'

/** What the view reads. */
export type CacheInput = {
  /** `$.session.usage().promptCache`: absent before Claude Code reports one. */
  figures: SessionPromptCache | undefined
  /** `$.clock.now()`. */
  now: number
  /** `$.session.model()`. */
  model: string
  /** The block's kept value for this conversation; null when none. */
  kept: Cache | null
  /** This session's keep-warm window; null or absent when none. */
  warming?: Warming | null
}

/** What the card's keep-warm buttons do: the pill hands them in. */
export type WarmActions = {
  /** A press on one of the lengths, on the idle line or the restart line: a window of `length` from now. */
  keepWarm: (length: number) => Promise<unknown> | void
  stop: () => Promise<unknown> | void
}

const NO_ACTIONS: WarmActions = { keepWarm: () => undefined, stop: () => undefined }

/** What the pill shows. */
export type CacheView = {
  state: CacheState
  /** The icon's and the tint's tone. */
  tone: Tone
  /** The pill's text, in the tone's color; null when the mark shows alone. */
  text: string | null
  /** Whether the amber `missed` mark shows beside the text. */
  isMissed: boolean
  /** Whether the dim `warming` mark shows beside the text, before `missed`. */
  isWarming: boolean
  /** The hover card's lines. */
  card: CardLine[]
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** How long before the expiry the pill warns, by the cache's lifetime. */
const WARNING: Readonly<Record<SessionPromptCache['ttl'], number>> = { '1h': 10 * MINUTE, '5m': MINUTE }

const LIFETIME: Readonly<Record<SessionPromptCache['ttl'], string>> = {
  '1h': '1-hour lifetime',
  '5m': '5-minute lifetime',
}

/**
 * The figures the pill draws from: Claude Code's when it reports a cache with
 * an expiry; before that (after a restart or a resume), the expiry and
 * lifetime the last response or a later warm ping left, kept, with the tokens
 * the last response left in the cache; else none.
 */
export function drawnFigures(
  figures: SessionPromptCache | undefined,
  kept: Cache | null,
): { figures: SessionPromptCache; isKept: boolean } | null {
  if (figures?.expiresAt !== undefined) return { figures, isKept: false }
  if (kept === null || kept.expiresAt === null || kept.ttl === null) return null
  return {
    figures: { isWarm: true, expiresAt: kept.expiresAt, ttl: kept.ttl, recacheTokens: kept.cached },
    isKept: true,
  }
}

/**
 * Whether the conversation's last main-thread request read nothing from the
 * cache and wrote nothing to it: it sent no cache marks, so caching was off
 * for its model. Read from the kept value alone, it holds before Claude
 * Code's figures come, after a restart or a resume too.
 */
function isCachingOff(kept: Cache | null): boolean {
  return kept !== null && kept.cached === 0
}

/**
 * Whether the pill shows at all: once there are figures to draw from, or
 * before that when a miss is kept or caching is off. Needs neither the clock
 * nor the model.
 */
export function isShown(figures: SessionPromptCache | undefined, kept: Cache | null): boolean {
  return isCachingOff(kept) || drawnFigures(figures, kept) !== null || (kept?.miss ?? null) !== null
}

/**
 * The first state that applies, or null when the pill is hidden: caching off
 * first, whatever the figures; with no figures, only a kept miss shows; then
 * compacted, expired, model changed, near expiry, and time left.
 */
export function cacheState(input: CacheInput): CacheState | null {
  const { now, model, kept } = input
  if (isCachingOff(kept)) return 'caching-off'
  const figures = drawnFigures(input.figures, kept)?.figures
  if (figures?.expiresAt === undefined) return kept?.miss ? 'missed-only' : null
  if (kept?.compacted === true || figures.recacheTokens === undefined) return 'compacted'
  if (figures.expiresAt <= now) return 'expired'
  if (kept !== null && kept.model !== '' && kept.model !== model) return 'model-changed'
  if (figures.expiresAt - now < WARNING[figures.ttl]) return 'near-expiry'
  return 'warm'
}

/** What the pill shows, or null when it is hidden; `actions` are the keep-warm buttons' presses. */
export function cacheView(input: CacheInput, actions: WarmActions = NO_ACTIONS): CacheView | null {
  const state = cacheState(input)
  if (state === null) return null
  const { now, model, kept } = input
  const drawn = drawnFigures(input.figures, kept)
  const parts = describe(state, drawn?.figures, now, model, kept)

  const miss = kept?.miss ?? null
  const warming = input.warming ?? null
  const card = [...parts.card, ...warmingLines(state, drawn, kept, warming, actions)]
  if (drawn?.isKept === true && state !== 'compacted' && state !== 'caching-off') {
    card.push({ text: 'As the last response left it', isDim: true })
  }
  if (miss !== null) {
    card.push({ text: `This turn missed the cache: ${causeWords(miss.causes)}` })
    card.push({ text: `It wrote ${short(miss.written)} again`, isDim: true })
  }
  return { state, tone: parts.tone, text: parts.text, isMissed: miss !== null, isWarming: warming?.state === 'on', card }
}

/**
 * Whether the card offers the keep-warm lengths, on the idle line or the
 * restart line: for a 1-hour cache Claude Code reports in the running process,
 * warm or near expiry, once a turn of the conversation ended with a reply.
 */
export function canKeepWarm(
  state: CacheState,
  drawn: { figures: SessionPromptCache; isKept: boolean } | null,
  kept: Cache | null,
): boolean {
  return (
    (state === 'warm' || state === 'near-expiry') &&
    drawn !== null &&
    !drawn.isKept &&
    drawn.figures.ttl === '1h' &&
    kept?.replied === true
  )
}

const STOP_WORDS: Readonly<Record<Exclude<WarmingStop, 'failed'>, string>> = {
  gone: 'the cache was already gone',
  lifetime: 'the cache lasts 5 minutes now',
  compacted: 'compacted',
  model: 'model changed',
  expired: 'the cache expired before the next ping',
  'nothing-to-fork': 'nothing to fork until the turn ends',
}

/** Why warming stopped, as the card says it after `Warming stopped: `. */
export function stopWords(stopped: Extract<Warming, { state: 'stopped' }>): string {
  if (stopped.reason !== 'failed') return STOP_WORDS[stopped.reason]
  const status = stopped.status === null ? '' : ` (${stopped.status})`
  const retries = stopped.retries === 0 ? '' : ` after ${stopped.retries} ${stopped.retries === 1 ? 'retry' : 'retries'}`
  return `the ping failed${status}${retries}`
}

/** How many pings were answered and what they read: `No ping yet`, `1 ping read 741k`, `3 pings read 2.2M`. */
function pingWords(warming: WarmingOn): string {
  if (warming.pings === 0) return 'No ping yet'
  return `${warming.pings} ${warming.pings === 1 ? 'ping' : 'pings'} read ${short(warming.read)}`
}

/** One button per length, in order (`2h`, `4h`, `8h`), each pressing `keepWarm` with its own length. */
function lengthButtons(actions: WarmActions): BandButton[] {
  return LENGTHS.map(length => {
    const label = `${length / HOUR}h`
    return { key: `warm-${label}`, label, onPress: () => actions.keepWarm(length) }
  })
}

/**
 * The card's keep-warm lines: while warming, its end and next ping with
 * `stop`, then the pings, then `Restart from now` with the lengths when they
 * can be offered; else `Keep it warm while you're away` with the lengths when
 * they can be offered, then why warming stopped, dimmed. The two lines with
 * the lengths never show together, so their buttons share keys.
 */
function warmingLines(
  state: CacheState,
  drawn: { figures: SessionPromptCache; isKept: boolean } | null,
  kept: Cache | null,
  warming: Warming | null,
  actions: WarmActions,
): CardLine[] {
  if (warming?.state === 'on') {
    const expiresAt = drawn?.figures.expiresAt
    const next = expiresAt === undefined ? '' : ` · next ping at ${clockTime(nextPingAt(warming, expiresAt))}`
    const lines: CardLine[] = [
      { text: `Warming until ${clockTime(warming.until)}${next}`, buttons: [{ key: 'warm-stop', label: 'stop', onPress: actions.stop }] },
      { text: pingWords(warming), isDim: true },
    ]
    if (canKeepWarm(state, drawn, kept)) lines.push({ text: 'Restart from now', buttons: lengthButtons(actions) })
    return lines
  }
  const lines: CardLine[] = []
  if (canKeepWarm(state, drawn, kept)) {
    lines.push({
      text: "Keep it warm while you're away",
      buttons: lengthButtons(actions),
    })
  }
  if (warming?.state === 'stopped') lines.push({ text: `Warming stopped: ${stopWords(warming)}`, isDim: true })
  return lines
}

function describe(
  state: CacheState,
  figures: SessionPromptCache | undefined,
  now: number,
  model: string,
  kept: Cache | null,
): { tone: Tone; text: string | null; card: CardLine[] } {
  if (state === 'caching-off') {
    const off = kept === null || kept.model === '' ? 'Prompt caching is off' : `Prompt caching is off for ${modelName(kept.model)}`
    return {
      tone: 'dim',
      text: 'cache off',
      card: [{ text: off }, { text: 'Each message sends the whole conversation uncached', isDim: true }],
    }
  }
  if (state === 'missed-only') {
    return { tone: 'dim', text: null, card: [{ text: 'Cache figures come with the next response' }] }
  }
  // Every later state has an expiry and the tokens to rewrite (cacheState's
  // order); the extra tests only tell the type checker so.
  if (state === 'compacted' || figures?.expiresAt === undefined || figures.recacheTokens === undefined) {
    return {
      tone: 'dim',
      text: 'compacted',
      card: [{ text: 'Compacted' }, { text: 'The next message writes a new, smaller cache', isDim: true }],
    }
  }
  const tokens = short(figures.recacheTokens)
  const at = clockTime(figures.expiresAt)
  const left = figures.expiresAt - now
  switch (state) {
    // A 5-minute cache lapses between most turns, so its expiry is dimmed, not an alarm.
    case 'expired':
      return {
        tone: figures.ttl === '5m' ? 'dim' : 'red',
        text: `expired · ${tokens} to rewrite`,
        card: [{ text: `Cache expired at ${at}` }, { text: `The next message writes ${tokens} again`, isDim: true }],
      }
    case 'model-changed': {
      // Two ids of one model (a window suffix, a date, another provider
      // prefix) give the same name: the ids tell them apart, shortened as
      // other ids are so that an ARN does not stretch the card.
      const named = [modelName(kept?.model ?? ''), modelName(model)]
      const [earlier, current] = named[0] === named[1] ? [shortId(kept?.model ?? ''), shortId(model)] : named
      return {
        tone: 'amber',
        text: `model changed · ${tokens} to rewrite`,
        card: [
          { text: `Model changed: ${earlier} → ${current}` },
          { text: `The cache stays with ${earlier}: the next message writes ${tokens} again`, isDim: true },
          { text: `Switch back before ${at} and the cache still serves`, isDim: true },
        ],
      }
    }
    case 'near-expiry':
      return {
        tone: 'amber',
        text: `${minutesLeft(left)} · ${tokens} at stake`,
        card: [
          { text: `Cache expires at ${at}` },
          { text: `Send before then, or the next message writes ${tokens} again`, isDim: true },
        ],
      }
    case 'warm':
      return {
        tone: 'calm',
        text: minutesLeft(left),
        card: [
          { text: `Cache warm until ${at} · ${LIFETIME[figures.ttl]}` },
          { text: `If it lapses, the next message writes ${tokens} again`, isDim: true },
        ],
      }
  }
}

/**
 * How long until the pill's text next changes, in milliseconds, or null when
 * nothing counts down (hidden, the mark alone, compacted, expired). While
 * warm: when the minutes shown drop, or at the expiry under a minute. The
 * warning threshold falls on one of those minutes.
 */
export function nextChange(input: CacheInput): number | null {
  const state = cacheState(input)
  const expiresAt = drawnFigures(input.figures, input.kept)?.figures.expiresAt
  if (expiresAt === undefined || (state !== 'warm' && state !== 'near-expiry' && state !== 'model-changed')) {
    return null
  }
  const left = expiresAt - input.now
  const minutes = minutesShown(left)
  return minutes >= 1 ? left - minutes * MINUTE + 1 : left
}
