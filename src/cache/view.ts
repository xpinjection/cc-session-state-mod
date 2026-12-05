// What the cache pill shows, from Claude Code's prompt cache figures, the
// time, the session's model and the block's kept value: pure, so every state
// is tested without the engine.
import type { SessionPromptCache } from 'claude-code'

import type { Cache } from '../../types'
import type { CardLine } from '../band'
import { short } from '../context/format'
import { causeWords } from './causes'
import { clockTime, minutesLeft, minutesShown } from './format'
import type { Tone } from './hourglass'

/** The pill's states, in the order the first that applies wins. */
export type CacheState =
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
}

/** What the pill shows. */
export type CacheView = {
  state: CacheState
  /** The icon's and the tint's tone. */
  tone: Tone
  /** The pill's text, in the tone's color; null when the mark shows alone. */
  text: string | null
  /** Whether the amber `missed` mark shows beside the text. */
  isMissed: boolean
  /** The hover card's lines. */
  card: CardLine[]
}

const MINUTE = 60_000

/** How long before the expiry the pill warns, by the cache's lifetime. */
const WARNING: Readonly<Record<SessionPromptCache['ttl'], number>> = { '1h': 10 * MINUTE, '5m': MINUTE }

const LIFETIME: Readonly<Record<SessionPromptCache['ttl'], string>> = {
  '1h': '1-hour lifetime',
  '5m': '5-minute lifetime',
}

/**
 * The figures the pill draws from: Claude Code's when it reports a cache with
 * an expiry; before that (after a restart or a resume), the expiry and
 * lifetime the last response left, kept, with the tokens it left in the
 * cache; else none.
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
 * Whether the pill shows at all: once there are figures to draw from, or
 * before that when a miss is kept. Needs neither the clock nor the model.
 */
export function isShown(figures: SessionPromptCache | undefined, kept: Cache | null): boolean {
  return drawnFigures(figures, kept) !== null || (kept?.miss ?? null) !== null
}

/**
 * The first state that applies, or null when the pill is hidden: with no
 * figures, only a kept miss shows; then compacted, expired, model changed,
 * near expiry, and time left.
 */
export function cacheState(input: CacheInput): CacheState | null {
  const { now, model, kept } = input
  const figures = drawnFigures(input.figures, kept)?.figures
  if (figures?.expiresAt === undefined) return kept?.miss ? 'missed-only' : null
  if (kept?.compacted === true || figures.recacheTokens === undefined) return 'compacted'
  if (figures.expiresAt <= now) return 'expired'
  if (kept !== null && kept.model !== '' && kept.model !== model) return 'model-changed'
  if (figures.expiresAt - now < WARNING[figures.ttl]) return 'near-expiry'
  return 'warm'
}

/** What the pill shows, or null when it is hidden. */
export function cacheView(input: CacheInput): CacheView | null {
  const state = cacheState(input)
  if (state === null) return null
  const { now, model, kept } = input
  const drawn = drawnFigures(input.figures, kept)
  const parts = describe(state, drawn?.figures, now, model, kept)

  const miss = kept?.miss ?? null
  const card = [...parts.card]
  if (drawn?.isKept === true && state !== 'compacted') {
    card.push({ text: 'As the last response left it', isDim: true })
  }
  if (miss !== null) {
    card.push({ text: `This turn missed the cache: ${causeWords(miss.causes)}` })
    card.push({ text: `It wrote ${short(miss.written)} again`, isDim: true })
  }
  return { state, tone: parts.tone, text: parts.text, isMissed: miss !== null, card }
}

function describe(
  state: CacheState,
  figures: SessionPromptCache | undefined,
  now: number,
  model: string,
  kept: Cache | null,
): { tone: Tone; text: string | null; card: CardLine[] } {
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
    case 'expired':
      return {
        tone: 'red',
        text: `expired · ${tokens} to rewrite`,
        card: [{ text: `Cache expired at ${at}` }, { text: `The next message writes ${tokens} again`, isDim: true }],
      }
    case 'model-changed': {
      const earlier = kept?.model ?? ''
      return {
        tone: 'amber',
        text: `model changed · ${tokens} to rewrite`,
        card: [
          { text: `Model changed: ${earlier} → ${model}` },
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
