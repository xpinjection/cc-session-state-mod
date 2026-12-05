// Shared fixtures for the mod's tests: what the engine answers beneath the
// plugin, and the band's site as a surface mounts it. Imported by tests only.
import type { On, SessionContextUsage, SessionMessage, SessionPromptCache } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import type { Cache, Reading } from '../types'

/** The band above the prompt, as a surface asks the plugin to draw it. */
export const BAND = {
  plugin: 'session-state',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 12,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 12 },
    view: {},
  },
} as const

/** A main-thread turn that ended with an answer, after a model request. */
export const TURN = {
  answer: 'Done.',
  durationMs: 1200,
  isAborted: false,
  turnId: 'turn-1',
  reason: 'answer',
  usage: {
    input_tokens: 12,
    output_tokens: 40,
    cache_read_input_tokens: 48_000,
    cache_creation_input_tokens: 300,
    model: 'claude-opus-5-5',
  },
} as const

/** A main-thread turn interrupted before any reply: nothing counted. */
export const INTERRUPTED = {
  answer: '',
  durationMs: 400,
  isAborted: true,
  turnId: 'turn-2',
  reason: 'aborted',
} as const

export const START = { cwd: '/project', surface: 'desktop', isInteractive: true } as const

/** The message a compaction leaves. */
export const SUMMARY: SessionMessage = {
  role: 'user',
  text: 'Summary of the conversation.',
  toolUses: [],
}

/** The session as the engine reports it, changed by the test between events. */
export type World = {
  context: SessionContextUsage
  sessionId: string
  /** The prompt cache's figures; none when not given. */
  promptCache?: SessionPromptCache
}

/**
 * Stands for the engine beneath the plugin: the session's id and context
 * figures from `world`, and the events' own results.
 */
export function engine(on: On, world: World) {
  on('session.usage', () => ({
    value: { startedAt: 0, context: world.context, rateLimits: [], promptCache: world.promptCache },
  }))
  on('session.id', () => ({ value: world.sessionId }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
}

/**
 * Stands for the engine with `value` kept in session `session-1`, the
 * session `reading()` belongs to.
 */
export function kept(on: On, value: unknown) {
  on('state.get', () => ({ value: { value: value as Reading | null, version: 1 } }))
  on('session.id', () => ({ value: 'session-1' }))
  quiet(on)
}

/** A well-formed reading, as the block keeps one. */
export function reading(fields: Partial<Reading> = {}): Reading {
  return {
    tokens: 98_420,
    window: 266_000,
    percent: 37,
    change: 5_300,
    stale: false,
    sessionId: 'session-1',
    ...fields,
  }
}

/** A drawn element as plain data: its tag, props, hover overrides and children. */
export type Drawn = {
  type?: string
  props?: Record<string, unknown>
  hover?: Record<string, unknown>
  children?: unknown[]
}

/** Every element of a drawn tree, outermost first, that `match` accepts. */
export function elementsOf(tree: unknown, match: (element: Drawn) => boolean): Drawn[] {
  if (typeof tree !== 'object' || tree === null) return []
  const element = tree as Drawn
  const own = match(element) ? [element] : []
  return [...own, ...(element.children ?? []).flatMap(child => elementsOf(child, match))]
}

/** What the context pill shows on the desktop app, or null when it is hidden. */
export type Shown = {
  size: string
  isDim: boolean
  change: string | null
  card: string[]
}

const textOf = (element: Drawn | undefined) =>
  (element?.children ?? []).filter(child => typeof child === 'string').join('')

/** Mounts the band on the desktop app and reads the context pill. */
export async function shown($: Engine): Promise<Shown | null> {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const tree = await ui.drawn()
  await ui.unmount()
  const [pill] = elementsOf(tree, el => el.props?.key === 'context')
  if (pill === undefined) return null
  const parts = (pill.children ?? []).filter(
    (child): child is Drawn => typeof child === 'object' && (child as Drawn).type === 'Text',
  )
  const [card] = elementsOf(pill, el => el.props?.position === 'absolute')
  return {
    size: textOf(parts[0]),
    isDim: parts[0]?.props?.dimColor === true,
    change: parts[1] === undefined ? null : textOf(parts[1]),
    card: elementsOf(card, el => el.type === 'Text').map(textOf),
  }
}

/**
 * Stands for a reading the engine restored ahead of `session.start`, as the
 * block's restore hook passed it on (`restoredReading`): the kept value reads
 * so until the plugin writes its own. The test's `$` has no `state` noun to
 * raise the restore itself.
 */
export function restored(on: On, value: unknown) {
  on('state.get', { plugin: 'session-state', key: 'reading' }, async (_, e, next) => {
    const kept = await next(e)
    if (kept.value?.version !== 0) return kept
    return { value: { value: value as Reading | null, version: 1 } }
  })
}

/** A well-formed kept value of the cache block, as it keeps one. */
export function cache(fields: Partial<Cache> = {}): Cache {
  return {
    cached: 741_000,
    model: 'claude-opus-5-5',
    miss: null,
    compacted: false,
    expiresAt: null,
    ttl: null,
    sessionId: 'session-1',
    ...fields,
  }
}

/** Claude Code's figures for a warm 1-hour cache that would write 741,000 tokens again. */
export function promptCache(fields: Partial<SessionPromptCache> = {}): SessionPromptCache {
  return { isWarm: true, expiresAt: 3_600_000, ttl: '1h', recacheTokens: 741_000, ...fields }
}

/** The session as the engine reports it to the cache block, changed by the test between events. */
export type CacheWorld = {
  /** `$.session.usage().promptCache`; absent before Claude Code reports one. */
  promptCache: SessionPromptCache | undefined
  model: string
  sessionId: string
}

/**
 * Stands for the engine of a session with nothing to show yet: no context
 * size and no prompt cache.
 */
export function quiet(on: On) {
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 266_000 }, rateLimits: [] } }))
}

/** Stands for the engine beneath the plugin: the cache figures, the model and the session id from `world`. */
export function cacheEngine(on: On, world: CacheWorld) {
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 1_000_000 }, rateLimits: [], promptCache: world.promptCache },
  }))
  on('session.id', () => ({ value: world.sessionId }))
  on('session.model', () => ({ value: world.model }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
}

/**
 * A model request's response as the API reports it: what it read from and
 * wrote to the cache, and the figures Claude Code reports once it is in
 * (left as they were when not given). Null: no response arrived.
 */
export type Response = {
  read: number
  write: number
  after?: SessionPromptCache
  /** The model id the API reports; the session's when not given. */
  apiModel?: string
} | null

/** Where a request is made: its turn, its place in the turn, and a subagent's id. */
export type RequestAt = { turnId: string; index?: number; agentId?: string }

/**
 * Stands for the engine sending each model request: answers `turn.step` with
 * the response `send` is given, updating `world`'s figures as Claude Code
 * does. Returns `send`, which raises one request and resolves to its result.
 */
export function requests($: Engine, on: On, world: CacheWorld) {
  let response: Response = null
  on('turn.step', async function* (_, e) {
    if (response?.after !== undefined) world.promptCache = response.after
    return {
      turnId: e.turnId,
      index: e.index,
      answer: '',
      toolUses: [],
      stopReason: response === null ? null : 'end_turn',
      usage:
        response === null
          ? null
          : {
              input_tokens: 2,
              output_tokens: 40,
              cache_read_input_tokens: response.read,
              cache_creation_input_tokens: response.write,
              model: response.apiModel ?? world.model,
            },
    }
  })
  return async (at: RequestAt, answer: Response) => {
    response = answer
    const stream = $.turn.step({
      turnId: at.turnId,
      index: at.index ?? 0,
      model: world.model,
      messageCount: 3,
      ...(at.agentId === undefined ? {} : { agentId: at.agentId }),
    })
    return resultOf(stream)
  }
}

/** Reads a streaming event to its end and resolves to its result, the stream's return value. */
export async function resultOf<C, R>(stream: AsyncGenerator<C, R>): Promise<R> {
  let step = await stream.next()
  while (step.done !== true) step = await stream.next()
  return step.value
}

/** What the cache pill shows on the desktop app, or null when it is hidden. */
export type CacheShown = {
  /** The pill's text; null when the mark shows alone. */
  text: string | null
  /** The text's theme color: `warning` (amber), `error` (red) or none. */
  color: unknown
  isDim: boolean
  missed: boolean
  /** The hourglass's SVG source. */
  icon: string
  /** The pill's fill. */
  fill: unknown
  card: string[]
}

/** Mounts the band on the desktop app and reads the cache pill. */
export async function cacheShown($: Engine): Promise<CacheShown | null> {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const tree = await ui.drawn()
  await ui.unmount()
  const [pill] = elementsOf(tree, el => el.props?.key === 'cache')
  if (pill === undefined) return null
  const children = (pill.children ?? []).filter((child): child is Drawn => typeof child === 'object' && child !== null)
  const texts = children.filter(child => child.type === 'Text')
  const main = texts.find(text => textOf(text) !== 'missed')
  const [card] = elementsOf(pill, el => el.props?.position === 'absolute')
  return {
    text: main === undefined ? null : textOf(main),
    color: main?.props?.color,
    isDim: main?.props?.dimColor === true,
    missed: texts.some(text => textOf(text) === 'missed' && text.props?.color === 'warning'),
    icon: String(children.find(child => child.type === 'Svg')?.props?.source),
    fill: pill.props?.backgroundColor,
    card: elementsOf(card, el => el.type === 'Text').map(textOf),
  }
}

/**
 * Stands for a cache value the engine restored ahead of `session.start`, as
 * the block's restore hook passed it on (`restoredCache`): the kept value
 * reads so until the plugin writes its own.
 */
export function restoredKept(on: On, value: unknown) {
  on('state.get', { plugin: 'session-state', key: 'cache' }, async (_, e, next) => {
    const kept = await next(e)
    if (kept.value?.version !== 0) return kept
    return { value: { value: value as Cache | null, version: 1 } }
  })
}

/** A slash command as the person runs it from the prompt box: `/command args`. */
export function slash(command: string, args = '') {
  return { command, args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } } as const
}
