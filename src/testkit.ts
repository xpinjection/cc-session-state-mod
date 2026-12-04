// Shared fixtures for the mod's tests: what the engine answers beneath the
// plugin, and the band's site as a surface mounts it. Imported by tests only.
import type { On, SessionContextUsage, SessionMessage } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import type { Reading } from '../types'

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
}

/**
 * Stands for the engine beneath the plugin: the session's id and context
 * figures from `world`, and the events' own results.
 */
export function engine(on: On, world: World) {
  on('session.usage', () => ({
    value: { startedAt: 0, context: world.context, rateLimits: [] },
  }))
  on('session.id', () => ({ value: world.sessionId }))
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
