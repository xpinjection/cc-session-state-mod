// What the cache block keeps of the main conversation's prompt cache, kept
// with the conversation: its check, its read and its one write. Apart from
// block.ts so that warm.ts reads it too, and writes it after a warm ping,
// without the two importing each other.
import type { EngineInterface } from 'claude-code'

import type { Cache, CacheMiss } from '../../types'
import { isCause } from './causes'

const CACHE = { plugin: 'session-state', key: 'cache' } as const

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
  // Values kept before these were added have none: the expiry and lifetime
  // read as none, and `replied` as true, since their conversations had
  // requests and replies in all but a first turn's first steps.
  const expiresAt = value.expiresAt === undefined ? null : value.expiresAt
  const ttl = value.ttl === undefined ? null : value.ttl
  const replied = value.replied === undefined ? true : value.replied
  const isWellFormed =
    isCount(cached) &&
    isText(model, 0) &&
    miss !== undefined &&
    typeof compacted === 'boolean' &&
    (expiresAt === null || isCount(expiresAt)) &&
    (ttl === null || isTtl(ttl)) &&
    typeof replied === 'boolean' &&
    isText(sessionId, 1)
  return isWellFormed ? { cached, model, miss, compacted, expiresAt, ttl, replied, sessionId } : null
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
export async function keepCache($: EngineInterface, value: Cache) {
  await $.state.set(CACHE, value, { lasts: 'transcript' })
}
