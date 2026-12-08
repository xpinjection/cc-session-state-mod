// Shared fixtures for the mod's tests: what the engine answers beneath the
// plugin, and the band's site as a surface mounts it. Imported by tests only.
import type {
  AgentInfo,
  AgentSpawnInput,
  CommandInfo,
  ModelForkRequest,
  On,
  PromptOrigin,
  PromptSubmitInput,
  PromptSubmitResult,
  SessionContextBreakdown,
  SessionContextUsage,
  SessionMeasureInput,
  SessionMessage,
  SessionPromptCache,
  SessionRateLimit,
  SkillPromptResult,
  UsageUnit,
} from 'claude-code'
import { mock, type Engine, type MockClock } from 'claude-code/testing'

import type { Cache, FiveHourReading, Reading, SevenDayReading, SkillLoad, Skills, SubagentRecord, Subagents } from '../types'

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

/** A session's start as the desktop app reports it: with no surface (CLAUDE.md, Desktop app behaviour). */
export const START = { cwd: '/project', surface: null, isInteractive: true } as const

/** A time on `day` December 2026 in the computer's time zone, as the cards' days and clock times read it. */
export function localTime(day: number, hours: number, minutes: number, seconds = 0): number {
  return new Date(2026, 11, day, hours, minutes, seconds).getTime()
}

/** `localTime` with the day fixed: a time on `day` December 2026 in the computer's time zone. */
export function onDay(day: number): (hours: number, minutes: number, seconds?: number) => number {
  return (hours, minutes, seconds = 0) => localTime(day, hours, minutes, seconds)
}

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
  /** The rate limits the last response reported; none when not given, as off a subscription or before the first response. */
  rateLimits?: SessionRateLimit[]
  /**
   * What a summary breakdown (`$.session.usage({ breakdown: 'summary' })`)
   * reports about compaction; none when not given, as with no session bound,
   * and a call with a breakdown then answers as the plain call does.
   */
  compaction?: { isAutoCompactEnabled: boolean; autoCompactThreshold?: number }
  /** While true, a call with a breakdown rejects; the plain call still answers. */
  isSummaryRefused?: boolean
  /** When given, each `$.session.usage` call's `breakdown` is added to it, null for a plain call, by every block. */
  usageCalls?: (string | null)[]
}

/**
 * A summary breakdown as Claude Code gives one, its compaction fields from
 * `world` and the rest as a session with nothing itemized.
 */
function summaryBreakdown(world: World, compaction: NonNullable<World['compaction']>): SessionContextBreakdown {
  const window = world.context.window
  const tokens = world.context.tokens ?? 0
  return {
    categories: [],
    totalTokens: tokens,
    maxTokens: window,
    rawMaxTokens: window,
    autocompactSource: 'model-default',
    percentage: Math.round((tokens / window) * 100),
    gridRows: [],
    model: 'claude-opus-5-5',
    memoryFiles: [],
    mcpTools: [],
    agents: [],
    isAutoCompactEnabled: compaction.isAutoCompactEnabled,
    ...(compaction.autoCompactThreshold === undefined ? {} : { autoCompactThreshold: compaction.autoCompactThreshold }),
    apiUsage: null,
  }
}

/**
 * Stands for the engine beneath the plugin: the session's id, context
 * figures and rate limits from `world`, a summary breakdown when the call
 * asks for one and `world` gives its compaction fields, and the events' own
 * results.
 */
export function engine(on: On, world: World) {
  on('session.usage', (_, e) => {
    const isSummary = e?.breakdown !== undefined
    world.usageCalls?.push(e?.breakdown ?? null)
    if (isSummary && world.isSummaryRefused === true) return { deny: 'the breakdown cannot be worked out' }
    const context =
      isSummary && world.compaction !== undefined
        ? { ...world.context, breakdown: summaryBreakdown(world, world.compaction) }
        : world.context
    return { value: { startedAt: 0, context, rateLimits: world.rateLimits ?? [], promptCache: world.promptCache } }
  })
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

/** What `$.command.list()` answers beneath the plugin, changed by the test between events. */
export type CommandsStandIn = {
  /** Whether `/compact` is listed: Claude Code takes it out while compaction is off altogether. */
  hasCompact: boolean
  /** While true, `$.command.list()` rejects. */
  isRefused: boolean
  /** How many times the plugin asked for the list. */
  calls: number
}

/**
 * Stands for the engine's `$.command.list()` beneath the plugin: `/model`,
 * and `/compact` while `hasCompact`; a switch makes it reject.
 */
export function commands(on: On, hasCompact = true): CommandsStandIn {
  const held: CommandsStandIn = { hasCompact, isRefused: false, calls: 0 }
  const compact: CommandInfo = { name: 'compact', description: 'Clear the conversation but keep a summary', source: 'builtin' }
  const model: CommandInfo = { name: 'model', description: 'Set the model', source: 'builtin' }
  on('command.list', () => {
    held.calls += 1
    if (held.isRefused) return { deny: 'the commands cannot be listed' }
    return { value: held.hasCompact ? [compact, model] : [model] }
  })
  return held
}

/** A summary breakdown's compaction fields: auto-compact on at `at` tokens. */
export const autoCompactOn = (at: number) => ({ isAutoCompactEnabled: true, autoCompactThreshold: at })

/** A summary breakdown's compaction fields: auto-compact off, with no point. */
export const AUTO_COMPACT_OFF = { isAutoCompactEnabled: false } as const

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
    replied: true,
    sessionId: 'session-1',
    ...fields,
  }
}

/** Claude Code's figures for a warm 1-hour cache that would write 741,000 tokens again. */
export function promptCache(fields: Partial<SessionPromptCache> = {}): SessionPromptCache {
  return { isWarm: true, expiresAt: 3_600_000, ttl: '1h', recacheTokens: 741_000, ...fields }
}

/**
 * Claude Code's figures after a main-thread request on a model whose prompt
 * caching is off: no expiry, whatever was warm before, and the tokens that
 * request sent (adapt-cache-pill-to-settings).
 */
export function cachingOffFigures(recacheTokens = 118_157): SessionPromptCache {
  return { isWarm: false, ttl: '1h', recacheTokens }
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
  /** Why the model stopped; `end_turn`, a reply, when not given. */
  stopReason?: 'end_turn' | 'tool_use' | 'max_tokens' | 'stop_sequence' | 'refusal' | 'pause_turn'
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
      stopReason: response === null ? null : (response.stopReason ?? 'end_turn'),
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

/** One answer the fork stand-in gives a call to `$.model.fork`. */
export type ForkAnswer =
  | { kind: 'answered'; read: number; write: number }
  | { kind: 'api-error'; status: number | null }
  | { kind: 'empty-reply'; read: number; write: number }
  | { kind: 'nothing-to-fork' }
  | { kind: 'reject' }

/** The fork stand-in as a test turns it. */
export type ForksStandIn = {
  /** Each call's request, in order. */
  calls: ModelForkRequest[]
  /** The answers the next calls get, first one first; once none is left, `answer`. */
  queue: ForkAnswer[]
  /** What every call gets once `queue` is empty: answered, reading 741,000 and writing 300. */
  answer: ForkAnswer
  /** While true, each call waits for `release()` before it answers. */
  isHeld: boolean
  /** Lets every held call answer. */
  release: () => void
}

const forkUsage = (read: number, write: number) => ({
  input_tokens: 34,
  output_tokens: 4,
  cache_read_input_tokens: read,
  cache_creation_input_tokens: write,
})

/**
 * Stands for `$.model.fork`: answers each call with the next queued answer,
 * recording its request. With `renew` given, a fork that read the cache moves
 * `world`'s expiry as Claude Code does: to when it was sent plus the
 * lifetime. A `reject` answer refuses the call, so it rejects.
 */
export function forks(on: On, renew?: { world: CacheWorld; clock: { now: () => number } }): ForksStandIn {
  let held: Promise<void> | undefined
  let releaseHeld: (() => void) | undefined
  const standIn: ForksStandIn = {
    calls: [],
    queue: [],
    answer: { kind: 'answered', read: 741_000, write: 300 },
    isHeld: false,
    release: () => {
      releaseHeld?.()
      held = undefined
      releaseHeld = undefined
    },
  }
  on('model.fork', async (_, e) => {
    standIn.calls.push(e)
    const sentAt = renew?.clock.now() ?? 0
    const answer = standIn.queue.shift() ?? standIn.answer
    if (standIn.isHeld) {
      held ??= new Promise<void>(resolve => {
        releaseHeld = resolve
      })
      await held
    }
    if (answer.kind === 'reject') return { deny: 'refused by the test' }
    if (answer.kind === 'nothing-to-fork') return { value: { isAnswered: false, reason: 'nothing-to-fork' } }
    if (answer.kind === 'api-error') {
      return {
        value: { isAnswered: false, reason: 'api-error', status: answer.status, error: 'overloaded', usage: forkUsage(0, 0) },
      }
    }
    const figures = renew?.world.promptCache
    if (renew !== undefined && figures?.expiresAt !== undefined && answer.read > 0) {
      renew.world.promptCache = { ...figures, expiresAt: sentAt + (figures.ttl === '1h' ? 3_600_000 : 300_000) }
    }
    const usage = forkUsage(answer.read, answer.write)
    if (answer.kind === 'empty-reply') return { value: { isAnswered: false, reason: 'empty-reply', usage } }
    return { value: { isAnswered: true, text: 'warm', usage } }
  })
  return standIn
}

/** What the cache pill shows on the desktop app, or null when it is hidden. */
export type CacheShown = {
  /** The pill's text; null when the mark shows alone. */
  text: string | null
  /** The text's theme color: `warning` (amber), `error` (red) or none. */
  color: unknown
  isDim: boolean
  missed: boolean
  /** Whether the dim `warming` mark shows, before `missed`. */
  warming: boolean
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
  const main = texts.find(text => textOf(text) !== 'missed' && textOf(text) !== 'warming')
  const [card] = elementsOf(pill, el => el.props?.position === 'absolute')
  return {
    text: main === undefined ? null : textOf(main),
    color: main?.props?.color,
    isDim: main?.props?.dimColor === true,
    missed: texts.some(text => textOf(text) === 'missed' && text.props?.color === 'warning'),
    warming: texts.some(text => textOf(text) === 'warming' && text.props?.dimColor === true),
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

/** The mod's store as the stand-in holds it, and the switches a test turns. */
export type StoreStandIn = {
  /** The value under `key`, as a session would read it back; undefined when unset. */
  value: (key: string) => unknown
  /** The version `key` stands at: 0 while unset, one more at each write. */
  version: (key: string) => number
  /** Another session's plain write of `key`, as if it had written the file. */
  put: (key: string, value: unknown) => void
  /** While true, every read rejects, as a store that cannot be read. */
  isReadRefused: boolean
  /** While true, every write rejects, as one that cannot get the store's lock. */
  isWriteRefused: boolean
  /** Runs once, just before the next write is judged: where a test puts another session's write. */
  beforeWrite: (() => void) | undefined
  /** Every write the plugin asked for, landed or not, in order. */
  writes: { key: string; value: unknown; ifVersion?: number; isSet: boolean }[]
  /** The key of every read the plugin asked for, answered or not, in order. */
  reads: string[]
}

/**
 * Stands for the mod's store beneath the plugin, in memory: reads, versioned
 * or not, writes, conditional or not, `seed` held at the start (each at version 1), and
 * switches that make reads or writes reject. `mock.store` has no switches.
 */
export function store(on: On, seed: Readonly<Record<string, unknown>> = {}): StoreStandIn {
  const entries = new Map<string, { value: unknown; version: number }>()
  const asJson = (value: unknown): unknown => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)))
  for (const [key, value] of Object.entries(seed)) entries.set(key, { value: asJson(value), version: 1 })
  const write = (key: string, value: unknown) =>
    entries.set(key, { value: asJson(value), version: (entries.get(key)?.version ?? 0) + 1 })

  const held: StoreStandIn = {
    value: key => asJson(entries.get(key)?.value),
    version: key => entries.get(key)?.version ?? 0,
    put: write,
    isReadRefused: false,
    isWriteRefused: false,
    beforeWrite: undefined,
    writes: [],
    reads: [],
  }

  on('store.get', (_, e) => {
    held.reads.push(e.key)
    if (held.isReadRefused) return { deny: 'the store cannot be read' }
    const entry = entries.get(e.key)
    const value = asJson(entry?.value)
    return e.isVersioned === true ? { value, version: entry?.version ?? 0 } : { value }
  })
  on('store.set', (_, e) => {
    if (held.isWriteRefused) return { deny: 'the store is locked' }
    const before = held.beforeWrite
    held.beforeWrite = undefined
    before?.()
    const version = entries.get(e.key)?.version ?? 0
    const isSet = e.ifVersion === undefined || e.ifVersion === version
    held.writes.push({ key: e.key, value: asJson(e.value), ...(e.ifVersion === undefined ? {} : { ifVersion: e.ifVersion }), isSet })
    if (isSet) write(e.key, e.value)
    if (e.ifVersion === undefined) return { value: undefined }
    return { value: { isSet, version: entries.get(e.key)?.version ?? 0 } }
  })
  return held
}

/** A well-formed 5-hour reading: 45% of a window resetting at `resetsAt`, read at `at`. */
export function fiveHour(fields: Partial<FiveHourReading> = {}): FiveHourReading {
  return { percentUsed: 45, resetsAt: 2 * 3_600_000, at: 0, ...fields }
}

/**
 * A measurement whose rate limits hold a 5-hour window of `percentUsed`
 * resetting at `resetsAt` (in milliseconds), beside a weekly one.
 */
export function measured(percentUsed: number, resetsAt: number): SessionMeasureInput {
  return {
    context: { window: 266_000 },
    rateLimits: [
      { kind: 'five_hour', percentUsed, resetsAt: new Date(resetsAt).toISOString() },
      { kind: 'seven_day', percentUsed: 6, resetsAt: new Date(resetsAt + 5 * 86_400_000).toISOString() },
    ],
    changed: ['rateLimits'],
  }
}

/**
 * `input` with its rate limits narrowed to the 5-hour window: what a test of
 * the five-hour block's own writes and timer measures, so the seven-day block
 * neither writes nor redraws there.
 */
export function fiveHourOnly(input: SessionMeasureInput): SessionMeasureInput {
  return { ...input, rateLimits: input.rateLimits.filter(limit => limit.kind === 'five_hour') }
}

/** A well-formed 7-day reading: 45% of a week resetting at `resetsAt`, read at `at`. */
export function sevenDay(fields: Partial<SevenDayReading> = {}): SevenDayReading {
  return { percentUsed: 45, resetsAt: 3 * 86_400_000, at: 0, ...fields }
}

/**
 * A measurement whose rate limits hold a 7-day window of `percentUsed`
 * resetting at `resetsAt` (in milliseconds) and no 5-hour window, naming the
 * units in `changed`.
 */
export function measuredWeek(percentUsed: number, resetsAt: number, changed: UsageUnit[] = ['rateLimits']): SessionMeasureInput {
  return {
    context: { window: 266_000 },
    rateLimits: [{ kind: 'seven_day', percentUsed, resetsAt: new Date(resetsAt).toISOString() }],
    changed,
  }
}

/**
 * Rate limits as a response reports them: one window of each of `kinds`
 * (`five_hour`, `seven_day`, or any other), 10% used, resetting an hour on.
 */
export function limitsOf(...kinds: string[]): SessionRateLimit[] {
  return kinds.map(kind => ({ kind, percentUsed: 10, resetsAt: new Date(3_600_000).toISOString() }))
}

/** What the 5-hour pill shows on the desktop app, or null when it is hidden. */
export type FiveHourShown = {
  /** The parts' texts, left to right: `5h`, the share, the time left. */
  texts: string[]
  /** The share's theme color: `warning` (amber), `error` (red) or none. */
  color: unknown
  /** The bar's SVG source and what it says. */
  bar: string
  alt: unknown
  /** The pill's fill. */
  fill: unknown
  card: string[]
  /** Whether the card is hidden until the pill is hovered. */
  isCardOnHover: boolean
}

/** Mounts the band on the desktop app and reads the 5-hour pill. */
export async function fiveHourShown($: Engine): Promise<FiveHourShown | null> {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const tree = await ui.drawn()
  await ui.unmount()
  const [pill] = elementsOf(tree, el => el.props?.key === 'five-hour')
  if (pill === undefined) return null
  const children = (pill.children ?? []).filter((child): child is Drawn => typeof child === 'object' && child !== null)
  const texts = children.filter(child => child.type === 'Text')
  const svg = children.find(child => child.type === 'Svg')
  const [card] = elementsOf(pill, el => el.props?.position === 'absolute')
  return {
    texts: texts.map(textOf),
    color: texts[1]?.props?.color,
    bar: String(svg?.props?.source),
    alt: svg?.props?.alt,
    fill: pill.props?.backgroundColor,
    card: elementsOf(card, el => el.type === 'Text').map(textOf),
    isCardOnHover: card?.props?.display === 'none' && card.hover?.display === 'flex',
  }
}

/** What the 7-day pill shows on the desktop app, or null when it is hidden. */
export type SevenDayShown = {
  /** The parts' texts, left to right: `7d`, the share. */
  texts: string[]
  /** The share's theme color: `warning` (amber), `error` (red) or none. */
  color: unknown
  /** The parts' kinds, left to right: `Text` alone, with no bar or icon. */
  types: unknown[]
  /** The pill's fill and outline. */
  fill: unknown
  outline: unknown
  card: ShownLine[]
  /** Whether the card is hidden until the pill is hovered. */
  isCardOnHover: boolean
}

/** Mounts the band on the desktop app and reads the 7-day pill. */
export async function sevenDayShown($: Engine): Promise<SevenDayShown | null> {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const tree = await ui.drawn()
  await ui.unmount()
  const [pill] = elementsOf(tree, el => el.props?.key === 'seven-day')
  if (pill === undefined) return null
  const [card] = elementsOf(pill, el => el.props?.position === 'absolute')
  const parts = (pill.children ?? []).filter(
    (child): child is Drawn => typeof child === 'object' && child !== null && child !== card,
  )
  const texts = parts.filter(child => child.type === 'Text')
  const lines = (card?.children ?? []).filter((child): child is Drawn => typeof child === 'object' && child !== null)
  return {
    texts: texts.map(textOf),
    color: texts[1]?.props?.color,
    types: parts.map(part => part.type),
    fill: pill.props?.backgroundColor,
    outline: pill.props?.borderColor,
    card: lines.map(shownLine),
    isCardOnHover: card?.props?.display === 'none' && card.hover?.display === 'flex',
  }
}

/** The keys of the pills the band shows on the desktop app, in order. */
export async function pillKeys($: Engine): Promise<unknown[]> {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const tree = await ui.drawn()
  await ui.unmount()
  return elementsOf(tree, el => el.props?.borderStyle === 'round' && el.props?.key !== undefined).map(el => el.props?.key)
}

/**
 * A subagent as `$.agent.list()` lists it: by default a running Explore agent
 * on Haiku the main conversation started at 0, with no token reading yet.
 */
export function listedAgent(fields: Partial<AgentInfo> = {}): AgentInfo {
  return {
    id: 'agent-1',
    description: 'Find the agent API',
    type: 'Explore',
    status: 'running',
    kind: 'local_agent',
    taskStatus: 'running',
    label: fields.description ?? 'Find the agent API',
    startTime: 0,
    cwd: '/project',
    model: 'claude-haiku-5-5',
    contextWindowSize: 200_000,
    tokenCount: 0,
    tokenSamples: [],
    hasRow: true,
    ...fields,
  }
}

/** One agent as the subagents block holds it: by default an Explore agent with no end known. */
export function subagent(fields: Partial<SubagentRecord> = {}): SubagentRecord {
  return {
    id: 'agent-1',
    type: 'Explore',
    description: 'Find the agent API',
    model: 'claude-haiku-5-5',
    end: null,
    tookMs: null,
    tokens: null,
    ...fields,
  }
}

/** The subagents block's session value: by default read, with no agent. */
export function subagents(fields: Partial<Subagents> = {}): Subagents {
  return { agents: [], lastRow: 'row-0', isRead: true, hasSpawned: false, endedAt: {}, startedIds: [], ...fields }
}

/** A plain row of the main conversation: a prompt or an answer. */
export function textRow(role: 'user' | 'assistant', text: string): SessionMessage {
  return { role, text, toolUses: [] }
}

/**
 * The assistant row of an Agent call that launched agent `id` in the
 * background, as the desktop app's Agent tool does (transcript `a6548be4…`).
 */
export function launchRow(
  id: string,
  fields: { description?: string; type?: string; model?: string } = {},
): SessionMessage {
  const description = fields.description ?? `Task of ${id}`
  return {
    role: 'assistant',
    text: '',
    toolUses: [
      {
        tool_use_id: `toolu_${id}`,
        tool: 'Agent',
        input: { description, subagent_type: fields.type ?? 'Explore', model: 'haiku', prompt: 'Do the task.' },
        agentId: id,
        result: {
          isAsync: true,
          status: 'async_launched',
          agentId: id,
          description,
          resolvedModel: fields.model ?? 'claude-haiku-5-5',
          outputFile: `C:/tasks/${id}.output`,
          canReadOutputFile: true,
          canContinueAgent: true,
        },
        text: 'Async agent launched successfully.',
      },
    ],
  }
}

/**
 * The assistant row of an Agent call that started teammate `id` in the
 * session's team: the call answers with the teammate's record, status
 * `teammate_spawned` (the engine's AgentTeammateRecord), and its tool use
 * names the teammate's id as any Agent call's does. Nothing in its input marks
 * a teammate.
 */
export function teammateRow(id: string, name = 'scout'): SessionMessage {
  return {
    role: 'assistant',
    text: '',
    toolUses: [
      {
        tool_use_id: `toolu_${id}`,
        tool: 'Agent',
        input: { description: `Join the team as ${name}`, subagent_type: 'general-purpose', name, prompt: 'Help the team.' },
        agentId: id,
        result: {
          status: 'teammate_spawned',
          agentId: id,
          agent_id: id,
          teammate_id: `${name}@session`,
          name,
          team_name: 'session',
          agent_type: 'general-purpose',
          model: 'claude-opus-5-5',
          prompt: 'Help the team.',
        },
        text: 'Spawned successfully.',
      },
    ],
  }
}

/** A teammate as `$.agent.list()` lists it: by default `scout`, waiting for a message between its turns. */
export function listedTeammate(fields: Partial<AgentInfo> = {}): AgentInfo {
  return listedAgent({
    id: 't1',
    teammateId: 'scout@session',
    name: 'scout',
    description: 'Join the team as scout',
    type: 'general-purpose',
    status: 'idle',
    kind: 'in_process_teammate',
    taskStatus: 'running',
    model: 'claude-opus-5-5',
    ...fields,
  })
}

/**
 * The agent a command runs in, forked from the main conversation, as
 * `$.agent.list()` lists it: a `local_agent` with no `parentId`, which raises
 * no `agent.spawn` and has no Agent call in the transcript. By default running
 * since 0, before its first token reading.
 */
export function forkedCommandAgent(fields: Partial<AgentInfo> = {}): AgentInfo {
  return listedAgent({
    id: 'fork-1',
    description: 'Run /review',
    type: 'general-purpose',
    model: 'claude-opus-5-5',
    contextWindowSize: 1_000_000,
    ...fields,
  })
}

/**
 * The user row of agent `id`'s task notification, as the main conversation
 * gets it while idle (transcript `a6548be4…`): its status, final context size
 * and time.
 */
export function notificationRow(id: string, status: string, tokens: number, durationMs: number): SessionMessage {
  return textRow(
    'user',
    [
      '<task-notification>',
      `<task-id>${id}</task-id>`,
      `<tool-use-id>toolu_${id}</tool-use-id>`,
      `<output-file>C:/tasks/${id}.output</output-file>`,
      `<status>${status}</status>`,
      `<summary>Agent "Task of ${id}" finished</summary>`,
      '<note>The same task-id may notify more than once.</note>',
      '<result>The report.</result>',
      `<usage><subagent_tokens>${tokens}</subagent_tokens><tool_uses>2</tool_uses><duration_ms>${durationMs}</duration_ms></usage>`,
      '</task-notification>',
    ].join('\n'),
  )
}

/** The main conversation's transcript and the session's agents as the stand-ins hold them, and the switches a test turns. */
export type AgentsStandIn = {
  /** The transcript's rows, oldest first, each with its uuid (`row-1`, `row-2`, …). */
  rows: SessionMessage[]
  /** Adds rows at the end of the transcript, each given the next uuid. */
  add: (...rows: SessionMessage[]) => void
  /** What `$.agent.list()` answers. */
  list: AgentInfo[]
  /** Rows no longer read on from (cleared, rewound, left behind): an `after` one answers `{ deny }`. */
  gone: Set<string>
  /** While true, every transcript read rejects. */
  isReadRefused: boolean
  /** While true, `$.agent.list()` rejects. */
  isListRefused: boolean
  /** Every transcript read the plugin asked for, as it asked. */
  reads: { last?: number; after?: string }[]
}

/**
 * Stands for the engine's `$.agent.list()` and `$.session.messages()` beneath
 * the plugin: the main conversation's rows from `rows`, ranged reads (`last`,
 * `after`) giving each row its uuid, a plain read none; an `after` from a row
 * that is gone or unknown answers `{ deny }`; switches make either reject.
 */
export function agents(on: On, rows: readonly SessionMessage[] = []): AgentsStandIn {
  let next = 0
  const held: AgentsStandIn = {
    rows: [],
    add: (...added) => {
      for (const row of added) {
        next += 1
        held.rows.push({ ...row, uuid: `row-${next}` })
      }
    },
    list: [],
    gone: new Set(),
    isReadRefused: false,
    isListRefused: false,
    reads: [],
  }
  held.add(...rows)

  on('session.messages', (_, e) => {
    held.reads.push({ ...(e.last === undefined ? {} : { last: e.last }), ...(e.after === undefined ? {} : { after: e.after }) })
    if (held.isReadRefused) return { deny: 'the transcript cannot be read' }
    if (e.after !== undefined) {
      const index = held.rows.findIndex(row => row.uuid === e.after)
      if (index < 0 || held.gone.has(e.after)) return { value: { deny: `no row ${e.after} to read on from` } }
      return { value: held.rows.slice(index + 1) }
    }
    if (e.last !== undefined) return { value: held.rows.slice(-e.last) }
    return { value: held.rows.map(({ uuid: _uuid, ...row }) => row) }
  })
  on('agent.list', () => (held.isListRefused ? { deny: 'the agents cannot be listed' } : { value: held.list }))
  return held
}

/** One button of a drawn card line: its key, its label and whether it is dim. */
export type ShownButton = { key: unknown; label: unknown; isDim: boolean }

/** One line of a hover card as drawn: its text, whether dim, and its buttons, in order, if any. */
export type ShownLine = { text: string; isDim: boolean; buttons?: ShownButton[] }

/** What the subagents pill shows on the desktop app, or null when it is hidden. */
export type SubagentsShown = {
  /** The parts' texts, left to right: the count, then `· 2 active` while any is. */
  texts: string[]
  /** The robot's SVG source and what it says. */
  icon: string
  alt: unknown
  /** The pill's fill. */
  fill: unknown
  card: ShownLine[]
  /** Whether the card is hidden until the pill is hovered. */
  isCardOnHover: boolean
}

/** Reads one drawn card line: a Text alone, or a row of a Text and its Buttons. */
function shownLine(element: Drawn): ShownLine {
  const [line] = element.type === 'Text' ? [element] : elementsOf(element, el => el.type === 'Text')
  const buttons = elementsOf(element, el => el.type === 'Button')
  return {
    text: textOf(line),
    isDim: line?.props?.dimColor === true,
    ...(buttons.length === 0
      ? {}
      : {
          buttons: buttons.map(button => ({
            key: button.props?.key,
            label: button.props?.label,
            isDim: button.props?.dimColor === true,
          })),
        }),
  }
}

/** Mounts the band on the desktop app and reads the subagents pill. */
export async function subagentsShown($: Engine): Promise<SubagentsShown | null> {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const tree = await ui.drawn()
  await ui.unmount()
  const [pill] = elementsOf(tree, el => el.props?.key === 'subagents')
  if (pill === undefined) return null
  const children = (pill.children ?? []).filter((child): child is Drawn => typeof child === 'object' && child !== null)
  const svg = children.find(child => child.type === 'Svg')
  const [card] = elementsOf(pill, el => el.props?.position === 'absolute')
  const lines = (card?.children ?? []).filter((child): child is Drawn => typeof child === 'object' && child !== null)
  return {
    texts: children.filter(child => child.type === 'Text').map(textOf),
    icon: String(svg?.props?.source),
    alt: svg?.props?.alt,
    fill: pill.props?.backgroundColor,
    card: lines.map(shownLine),
    isCardOnHover: card?.props?.display === 'none' && card.hover?.display === 'flex',
  }
}

/** A spawn of an Explore agent by the main conversation, as Claude Code raises it; `toolu_<id>` names the agent the engine starts. */
export function spawnOf(id: string, fields: Partial<AgentSpawnInput> = {}): AgentSpawnInput {
  return {
    tool_use_id: `toolu_${id}`,
    prompt: 'Do the task.',
    description: `Task of ${id}`,
    subagentType: 'Explore',
    provider: { plugin: 'engine', tier: 'core' },
    model: 'haiku',
    parentModel: 'claude-opus-5-5',
    background: true,
    fork: false,
    ...fields,
  }
}

/** A session as the subagents block sees it, with what the test drives and reads. */
export type SubagentsSession = {
  /** The transcript and the agent list beneath the plugin. */
  held: AgentsStandIn
  clock: MockClock
  /** When each redraw the plugin asked for came. */
  redraws: number[]
  /** Each write of the session value: its value and `lasts`. */
  values: { value: Subagents | null; lasts: unknown }[]
  /** The session value as last written; null before any write. */
  value: () => Subagents | null
  /** Each agent `$.ui.view` was asked to show. */
  views: (string | undefined)[]
  /** What `$.ui.view` answers. */
  viewAnswer: { deny?: string }
  /** While true, the engine refuses every spawn. */
  isSpawnRefused: boolean
  /** Draws the band once, as the app does when it shows it. */
  draw: () => Promise<void>
  /** Raises an agent's start and resolves to its result. */
  spawn: (input: AgentSpawnInput) => Promise<unknown>
  /** Raises the start of agent `id`'s turn and resolves to its result. */
  agentTurnStart: (id: string) => Promise<unknown>
  /** Raises the end of agent `id`'s turn and resolves to its result. */
  agentTurn: (id: string) => Promise<unknown>
  /** Moves the clock on, firing the timers due. */
  advance: (ms: number) => Promise<void>
}

/**
 * Answers the skills block's session value as a read that found no skill
 * until the plugin writes its own, so the block makes no read of its own and
 * runs no timer: a session whose transcript holds no skill load, as the
 * subagents tests' do.
 */
export function readSkillsBlock(on: On) {
  on('state.get', { plugin: 'session-state', key: 'skills' }, async (_, e, next) => {
    const held = await next(e)
    if (held.value?.version !== 0) return held
    return { value: { value: skills(), version: 1 } }
  })
}

/**
 * The engine beneath a session at `now` whose main conversation's transcript
 * holds `rows`: the clock, the transcript and agent list stand-ins, spawns
 * the engine starts as `toolu_<id>` names them, the session's figures, and
 * every redraw, session value write and view switch the plugin asks for. The
 * skills block holds a read that found no skill (readSkillsBlock).
 */
export function subagentsSession($: Engine, on: On, rows: readonly SessionMessage[] = [], now = 0): SubagentsSession {
  quiet(on)
  on('session.id', () => ({ value: 'session-1' }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  const clock = mock.clock(on, { now })
  const held = agents(on, rows)
  const redraws: number[] = []
  on('ui.invalidate', (_, e) => {
    if (e.event === 'ui.render') redraws.push(clock.now())
    return { value: undefined }
  })
  readSkillsBlock(on)
  const values: SubagentsSession['values'] = []
  on('state.set', { plugin: 'session-state', key: 'subagents' }, (_, e, next) => {
    values.push({ value: e.value as Subagents | null, lasts: e.lasts })
    return next(e)
  })
  const session: SubagentsSession = {
    held,
    clock,
    redraws,
    values,
    value: () => values.at(-1)?.value ?? null,
    views: [],
    viewAnswer: {},
    isSpawnRefused: false,
    draw: async () => {
      const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
      await ui.drawn()
      await ui.unmount()
    },
    spawn: input => $.agent.spawn(input),
    agentTurnStart: id => $.turn.start({ text: '', turnId: `turn-${id}`, agentId: id }),
    agentTurn: id => $.turn.complete({ ...TURN, turnId: `turn-${id}`, agentId: id }),
    advance: ms => clock.advance(ms),
  }
  on('ui.view', (_, e) => {
    session.views.push(e.agentId)
    return { value: session.viewAnswer.deny === undefined ? {} : { deny: session.viewAnswer.deny } }
  })
  on('agent.spawn', (_, e) =>
    session.isSpawnRefused ? { deny: 'no agents here' } : { model: 'claude-haiku-5-5', agentId: e.tool_use_id.replace(/^toolu_/, '') },
  )
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  return session
}

/**
 * The user row of a skill or prompt command the person typed, as Claude Code
 * writes it: `<command-message>` first, then `<command-name>`, then
 * `<command-args>` when given (add-skills-block, Findings).
 */
export function typedSkillRow(name: string, args?: string): SessionMessage {
  const argsTag = args === undefined ? '' : `\n<command-args>${args}</command-args>`
  return textRow('user', `<command-message>${name}</command-message>\n<command-name>/${name}</command-name>${argsTag}`)
}

/** The user row of a built-in that runs locally (`/compact`, `/model`): `<command-name>` first, indented. */
export function localCommandRow(name: string, args = ''): SessionMessage {
  return textRow(
    'user',
    `<command-name>/${name}</command-name>\n            <command-message>${name}</command-message>\n            <command-args>${args}</command-args>`,
  )
}

/** The user row a local built-in's output leaves after its command row. */
export function localOutputRow(output: string): SessionMessage {
  return textRow('user', `<local-command-stdout>${output}</local-command-stdout>`)
}

/** The plain `/name` row of a typed skill that ran as a fork or refused to run. */
export function plainCommandRow(name: string): SessionMessage {
  return textRow('user', `/${name}`)
}

/** How a Skill call was answered: the skill loaded, it ran in a fork, it failed, or no answer yet. */
export type SkillAnswer = 'loaded' | 'forked' | 'error' | 'unanswered'

/** What a Skill call's use or result carries for each answer: its record and the text the model read. */
function skillOutcome(skill: string, answer: Exclude<SkillAnswer, 'unanswered'>) {
  if (answer === 'loaded') return { result: { success: true, commandName: skill }, text: `Launching skill: ${skill}` }
  if (answer === 'forked') {
    const result = { success: true, commandName: skill, status: 'forked', agentId: 'afork1', result: 'done' }
    return { result, text: `Skill "${skill}" completed (forked execution).\n\nResult:\ndone` }
  }
  const text = `<tool_use_error>Unknown skill: ${skill}</tool_use_error>`
  return { result: text, text, isError: true as const }
}

/**
 * The assistant row of a Skill call `id` asking for `skill`, as Claude Code
 * writes it: answered with its record, or, read before its answer, with no
 * result or text (add-skills-block, Findings).
 */
export function skillCallRow(id: string, skill: string, fields: { args?: string; answer?: SkillAnswer } = {}): SessionMessage {
  const answer = fields.answer ?? 'loaded'
  const input = fields.args === undefined ? { skill } : { skill, args: fields.args }
  const use = { tool_use_id: id, tool: 'Skill', input }
  return { role: 'assistant', text: '', toolUses: [answer === 'unanswered' ? use : { ...use, ...skillOutcome(skill, answer) }] }
}

/** The user row that carries Skill call `id`'s answer. */
export function skillAnswerRow(id: string, skill: string, answer: Exclude<SkillAnswer, 'unanswered'> = 'loaded'): SessionMessage {
  const outcome = skillOutcome(skill, answer)
  return {
    role: 'user',
    text: '',
    toolUses: [],
    toolResults: [{ tool_use_id: id, text: outcome.text, isError: outcome.isError === true, result: outcome.result }],
  }
}

/** A load of `name`, its id `toolu_<name>` unless given. */
export function skillLoad(name: string, fields: Partial<SkillLoad> = {}): SkillLoad {
  return { id: `toolu_${name}`, name, ...fields }
}

/** The skills block's session value after a read that found nothing: no load, none active. */
export function skills(fields: Partial<Skills> = {}): Skills {
  return { loads: [], pending: [], lastRow: 'row-0', isRead: true, active: [], seen: [], origins: {}, ...fields }
}

/**
 * Answers the subagents block's session value as a read that found no agent
 * until the plugin writes its own, so the block makes no read of its own and
 * runs no timer: a session whose main conversation started no agent, as the
 * skills tests' do.
 */
export function readSubagentsBlock(on: On) {
  on('state.get', { plugin: 'session-state', key: 'subagents' }, async (_, e, next) => {
    const held = await next(e)
    if (held.value?.version !== 0) return held
    return { value: { value: subagents(), version: 1 } }
  })
}

/** Where a skill's prompt comes from, as Claude Code tells `skill.prompt`. */
export type SkillSourceFields = { source?: string; pluginName?: string; path?: string }

/** How the engine answers a Skill call: the skill loaded, ran in a fork, failed, or the call was refused. */
export type SkillCallAnswer = 'loaded' | 'forked' | 'error' | 'denied'

/** The engine's hold at the bottom of an event, while the test raises what Claude Code raises within it. */
type BottomGate = { reached: () => void; held: Promise<void> }

/** A session as the skills block sees it, with what the test drives and reads. */
export type SkillsSession = {
  /** The main conversation's transcript beneath the plugin. */
  held: AgentsStandIn
  clock: MockClock
  /** Each write of the session value: its value and `lasts`. */
  values: { value: Skills | null; lasts: unknown }[]
  /** The session value as last written; null before any write. */
  value: () => Skills | null
  /** Each prompt's text as it reached the engine beneath the plugin. */
  submitted: string[]
  /** Each skill prompt's text as it reached the engine beneath the plugin. */
  expanded: string[]
  /** While set, the engine drops the next prompt with this reason, before any skill is expanded. */
  dropReason: string | null
  /** While set, the engine fails the next prompt with this error, before any skill is expanded. */
  rejectReason: string | null
  /** Draws the band once, as the app does when it shows it. */
  draw: () => Promise<void>
  /**
   * The person's message typed at the prompt box, as the desktop app raises
   * it: `composer`, with no `turnId` unless given. A `/name` line is a
   * command; with `skill`, it loads that skill: its row enters the transcript
   * and Claude Code expands its prompt while the message enters, after
   * `within`, what else happens while it enters (another prompt, say).
   */
  type: (
    text: string,
    fields?: { skill?: SkillSourceFields; turnId?: string; origin?: PromptOrigin; within?: () => Promise<unknown> },
  ) => Promise<PromptSubmitResult>
  /**
   * A Skill call, of the main conversation or, with `agentId`, an agent's.
   * The main conversation's call row enters the transcript as it starts; a
   * skill that loads or forks has its prompt expanded within the call; the
   * answer row enters as the call resolves, or with `isAnswerLate` only once
   * `landAnswer` is called.
   */
  callSkill: (
    id: string,
    skill: string,
    fields?: { args?: string; agentId?: string; answer?: SkillCallAnswer; isAnswerLate?: boolean } & SkillSourceFields,
  ) => Promise<unknown>
  /** Puts a late Skill call's answer in the transcript: its use answered, and the row carrying its answer. */
  landAnswer: (id: string) => void
  /** A skill's prompt expanded with no command typed and no Skill call of the main conversation: a preload, say. */
  expand: (skill: string, fields?: SkillSourceFields) => Promise<SkillPromptResult>
  /** Moves the clock on, firing the timers due. */
  advance: (ms: number) => Promise<void>
}

/** The prompt text Claude Code expands for a skill, as the stand-in gives it. */
const skillText = (skill: string) => `Base directory for this skill: /skills/${skill}\n\nDo what ${skill} says.`

/**
 * The engine beneath a session whose main conversation's transcript holds
 * `rows`: the clock, the transcript stand-in, the person's messages, Skill
 * calls and skill prompts in the order Claude Code raises them (add-skills-block,
 * Findings), and every session value write. The subagents block holds a read
 * that found no agent (readSubagentsBlock).
 */
export function skillsSession($: Engine, on: On, rows: readonly SessionMessage[] = [], now = 0): SkillsSession {
  quiet(on)
  on('session.id', () => ({ value: 'session-1' }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('ui.invalidate', () => ({ value: undefined }))
  const clock = mock.clock(on, { now })
  const held = agents(on, rows)
  readSubagentsBlock(on)
  const values: SkillsSession['values'] = []
  on('state.set', { plugin: 'session-state', key: 'skills' }, (_, e, next) => {
    values.push({ value: e.value as Skills | null, lasts: e.lasts })
    return next(e)
  })

  let gate: BottomGate | null = null
  /** Holds the event now being raised at the bottom; resolves once it got there, with what lets it go on. */
  const holdAtBottom = () => {
    let reached: () => void = () => undefined
    let release: () => void = () => undefined
    const atBottom = new Promise<void>(resolve => (reached = resolve))
    gate = { reached: () => reached(), held: new Promise<void>(resolve => (release = resolve)) }
    return { atBottom, release: () => release() }
  }
  const passBottom = async () => {
    const held = gate
    gate = null
    if (held === null) return
    held.reached()
    await held.held
  }
  const expandWithin = (skill: string, fields: SkillSourceFields) =>
    $.skill.prompt({
      skill,
      text: skillText(skill),
      frontmatter: {},
      source: fields.source ?? 'projectSettings',
      ...(fields.pluginName === undefined ? {} : { pluginName: fields.pluginName }),
      ...(fields.path === undefined ? {} : { path: fields.path }),
    })

  const late = new Map<string, () => void>()
  const answers = new Map<string, SkillCallAnswer>()

  const session: SkillsSession = {
    held,
    clock,
    values,
    value: () => values.at(-1)?.value ?? null,
    submitted: [],
    expanded: [],
    dropReason: null,
    rejectReason: null,
    draw: async () => {
      const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
      await ui.drawn()
      await ui.unmount()
    },
    type: async (text, fields = {}) => {
      const [name = '', ...rest] = text.startsWith('/') ? text.slice(1).split(' ') : []
      const args = rest.join(' ')
      const input: PromptSubmitInput = {
        text,
        origin: fields.origin ?? { kind: 'composer' },
        wait: false,
        ...(name === '' ? {} : { command: { name, args } }),
        ...(fields.turnId === undefined ? {} : { turnId: fields.turnId }),
      }
      const isStopped = session.dropReason !== null || session.rejectReason !== null
      if (fields.skill === undefined || name === '' || isStopped) return $.prompt.submit(input)
      const { atBottom, release } = holdAtBottom()
      const submitted = $.prompt.submit(input)
      await atBottom
      await fields.within?.()
      held.add(typedSkillRow(name, args === '' ? undefined : args))
      await expandWithin(name, fields.skill)
      release()
      return submitted
    },
    callSkill: async (id, skill, fields = {}) => {
      const answer = fields.answer ?? 'loaded'
      const isMain = fields.agentId === undefined
      answers.set(id, answer)
      if (isMain) held.add(skillCallRow(id, skill, { ...(fields.args === undefined ? {} : { args: fields.args }), answer: 'unanswered' }))
      const input = {
        tool: 'Skill' as const,
        tool_use_id: id,
        skill,
        ...(fields.args === undefined ? {} : { args: fields.args }),
        ...(fields.agentId === undefined ? {} : { agentId: fields.agentId }),
      }
      const isExpanded = answer === 'loaded' || answer === 'forked'
      const hold = isExpanded ? holdAtBottom() : null
      const called = $.tool.call(input)
      if (hold !== null) {
        await hold.atBottom
        await expandWithin(skill, fields)
        hold.release()
      }
      const result = await called
      if (isMain && answer !== 'denied') {
        const land = () => {
          const index = held.rows.findIndex(row => row.toolUses.some(use => use.tool_use_id === id))
          const row = held.rows[index]
          const answered = skillCallRow(id, skill, { ...(fields.args === undefined ? {} : { args: fields.args }), answer })
          if (row !== undefined) held.rows[index] = { ...answered, uuid: row.uuid }
          held.add(skillAnswerRow(id, skill, answer))
        }
        if (fields.isAnswerLate === true) late.set(id, land)
        else land()
      }
      return result
    },
    landAnswer: id => {
      late.get(id)?.()
      late.delete(id)
    },
    expand: (skill, fields = {}) => expandWithin(skill, fields),
    advance: ms => clock.advance(ms),
  }

  on('prompt.submit', async (_, e) => {
    if (session.dropReason !== null) {
      const reason = session.dropReason
      session.dropReason = null
      return { drop: reason }
    }
    if (session.rejectReason !== null) {
      const reason = session.rejectReason
      session.rejectReason = null
      throw new Error(reason)
    }
    await passBottom()
    session.submitted.push(e.text)
    return { text: e.text }
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('skill.prompt', (_, e) => {
    session.expanded.push(e.text)
    return { text: e.text }
  })
  on('tool.call', { tool: 'Skill' }, async (_, e) => {
    const answer = answers.get(e.tool_use_id) ?? 'loaded'
    if (answer === 'denied') return { deny: 'Permission to use Skill has been denied.' }
    if (answer !== 'error') await passBottom()
    if (answer === 'error') return { result: { success: false, commandName: e.skill }, text: `Unknown skill: ${e.skill}`, isError: true }
    if (answer === 'forked') {
      return {
        result: { success: true, commandName: e.skill, status: 'forked' as const, agentId: 'afork1', result: 'done' },
        text: `Skill "${e.skill}" completed (forked execution).\n\nResult:\ndone`,
      }
    }
    return { result: { success: true, commandName: e.skill }, text: `Launching skill: ${e.skill}` }
  })
  return session
}

/** What the skills pill shows on the desktop app, or null when it is hidden. */
export type SkillsShown = {
  /** The parts' texts, left to right: the count, then `· 1 active` while any is. */
  texts: string[]
  /** The book's SVG source and what it says. */
  icon: string
  alt: unknown
  /** The pill's fill. */
  fill: unknown
  card: ShownLine[]
  /** Whether the card is hidden until the pill is hovered. */
  isCardOnHover: boolean
}

/** Mounts the band on the desktop app and reads the skills pill. */
export async function skillsShown($: Engine): Promise<SkillsShown | null> {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const tree = await ui.drawn()
  await ui.unmount()
  const [pill] = elementsOf(tree, el => el.props?.key === 'skills')
  if (pill === undefined) return null
  const children = (pill.children ?? []).filter((child): child is Drawn => typeof child === 'object' && child !== null)
  const svg = children.find(child => child.type === 'Svg')
  const [card] = elementsOf(pill, el => el.props?.position === 'absolute')
  const lines = (card?.children ?? []).filter((child): child is Drawn => typeof child === 'object' && child !== null)
  return {
    texts: children.filter(child => child.type === 'Text').map(textOf),
    icon: String(svg?.props?.source),
    alt: svg?.props?.alt,
    fill: pill.props?.backgroundColor,
    card: lines.map(shownLine),
    isCardOnHover: card?.props?.display === 'none' && card.hover?.display === 'flex',
  }
}
