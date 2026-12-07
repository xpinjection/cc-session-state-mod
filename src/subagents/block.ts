// The subagents block: the main conversation's agents read from its transcript
// through Claude Code, with what the agent list last showed of the ended ones
// folded in, held as a session value the pill draws from; the hooks that note
// agents starting and ending; and the one timer that reads on and redraws.
import type { AgentInfo, EngineInterface, On, SessionMessage, Timer } from 'claude-code'

import type { SubagentRecord, Subagents } from '../../types'
import { resetPage } from './page'
import { applyRows, foldListed, isSameAgents } from './transcript'
import { listedOnly, nextRead } from './view'

const SUBAGENTS = { plugin: 'session-state', key: 'subagents' } as const

/** The most rows one read asks for: the engine's own limit. */
const FULL_READ = 4096

/** How long after a spawn, or a subagent's turn start, the pill is drawn again, so the list holds the new agent. */
const AFTER_SPAWN = 1_000

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isCount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0

/** One held agent, or null when it is not one (a value from an older shape of the mod). */
function asRecord(value: unknown): SubagentRecord | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.type !== 'string') return null
  if (typeof value.description !== 'string') return null
  const end = value.end === 'completed' || value.end === 'failed' || value.end === 'stopped' ? value.end : null
  return {
    id: value.id,
    type: value.type,
    description: value.description,
    model: typeof value.model === 'string' ? value.model : null,
    end,
    tookMs: isCount(value.tookMs) ? (value.tookMs as number) : null,
    tokens: isCount(value.tokens) ? (value.tokens as number) : null,
  }
}

/**
 * The session value as the block reads it, or null when it holds none or
 * one it cannot read. The engine never restores it, but a hot reload keeps
 * what an older version of the mod held.
 */
export function asSubagents(value: unknown): Subagents | null {
  if (!isRecord(value) || !Array.isArray(value.agents)) return null
  const endedAt: Record<string, number> = {}
  if (isRecord(value.endedAt)) {
    for (const [id, at] of Object.entries(value.endedAt)) if (typeof at === 'number' && Number.isFinite(at)) endedAt[id] = at
  }
  return {
    agents: value.agents.map(asRecord).filter((record): record is SubagentRecord => record !== null),
    lastRow: typeof value.lastRow === 'string' ? value.lastRow : null,
    isRead: value.isRead === true,
    hasSpawned: value.hasSpawned === true,
    endedAt,
    startedIds: Array.isArray(value.startedIds) ? value.startedIds.filter((id): id is string => typeof id === 'string') : [],
  }
}

/** The session value, or null while the block holds none. */
export async function heldSubagents($: EngineInterface): Promise<Subagents | null> {
  const { value } = await $.state.get(SUBAGENTS)
  return asSubagents(value)
}

/**
 * The one write of the session value. It never passes `lasts`, unlike the
 * context and cache blocks' kept values: the agents are read again from the
 * transcript in each new process, so a rewind, a branch or a resume must not
 * bring back what an earlier process read.
 */
export async function holdSubagents($: EngineInterface, value: Subagents) {
  await $.state.set(SUBAGENTS, value)
}

/** The value before anything was read: no agents, the whole transcript still to read. */
function unread(): Subagents {
  return { agents: [], lastRow: null, isRead: false, hasSpawned: false, endedAt: {}, startedIds: [] }
}

/** The uuid of the last row read, or `fallback` when the read gave none. */
function lastUuid(rows: readonly SessionMessage[], fallback: string | null): string | null {
  return rows[rows.length - 1]?.uuid ?? fallback
}

/** What a transcript read leaves of the value: the agents, the last row read and whether it worked. */
type Read = Pick<Subagents, 'agents' | 'lastRow' | 'isRead'>

/**
 * Reads the main conversation's transcript on from `value`: the rows after
 * its last row, or the newest 4096 when it has none or that row no longer
 * anchors (a `{ deny }`), merged into its agents by id. A read that rejects
 * or is denied leaves the agents as they were, marked not read.
 */
export async function readTranscript($: EngineInterface, value: Subagents | null): Promise<Read> {
  const held = value ?? unread()
  try {
    if (held.lastRow !== null) {
      const after = await $.session.messages({ after: held.lastRow })
      if (Array.isArray(after)) return { agents: applyRows(held.agents, after), lastRow: lastUuid(after, held.lastRow), isRead: true }
    }
    const rows = await $.session.messages({ last: FULL_READ })
    if (Array.isArray(rows)) return { agents: applyRows(held.agents, rows), lastRow: lastUuid(rows, null), isRead: true }
  } catch {
    // Read again when the next agent starts or ends.
  }
  return { agents: held.agents, lastRow: held.lastRow, isRead: false }
}

/** Whether two values read the same. */
function isSameValue(a: Subagents, b: Subagents | null): boolean {
  return (
    b !== null &&
    a.lastRow === b.lastRow &&
    a.isRead === b.isRead &&
    a.hasSpawned === b.hasSpawned &&
    JSON.stringify(a.endedAt) === JSON.stringify(b.endedAt) &&
    JSON.stringify(a.startedIds) === JSON.stringify(b.startedIds) &&
    isSameAgents(a.agents, b.agents)
  )
}

/**
 * The agents this process knows, with `ids` added: Claude Code still shows
 * them once they leave the list, and none an earlier process started.
 */
function withStarted(startedIds: readonly string[], ids: readonly string[]): string[] {
  const added = ids.filter(id => !startedIds.includes(id))
  return added.length === 0 ? [...startedIds] : [...startedIds, ...added]
}

/** Sets the session value to `change` applied to the latest one, when that changes it; resolves to the value as it then stands. */
async function updateSubagents($: EngineInterface, change: (value: Subagents) => Subagents): Promise<Subagents> {
  const held = await heldSubagents($)
  const next = change(held ?? unread())
  if (!isSameValue(next, held)) await holdSubagents($, next)
  return next
}

/** The one timer that reads the transcript on and redraws the pill. */
let timer: Timer | undefined

/** When it fires, in `$.clock.now()`'s milliseconds; `-Infinity` for at once. */
let dueAt = Number.POSITIVE_INFINITY

/**
 * Sets the timer `ms` from `now`, unless it is already set to fire as soon or
 * sooner: a drawing never puts off or clears what a hook asked for. With
 * null, nothing changes. A 0 needs no time: it fires at once.
 */
export function armRead($: EngineInterface, ms: number | null, now?: number) {
  if (ms === null) return
  const at = ms <= 0 ? Number.NEGATIVE_INFINITY : (now ?? 0) + ms
  if (timer !== undefined && dueAt <= at) return
  timer?.cancel()
  dueAt = at
  timer = $.clock.after(Math.max(0, ms), () => {
    timer = undefined
    dueAt = Number.POSITIVE_INFINITY
    void readOn($)
  })
}

/** Asks for the band to be drawn again; a session that cannot redraw keeps what it shows. */
function redraw($: EngineInterface) {
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // Nothing to redraw.
  }
}

/** The agents Claude Code lists, or null when it cannot list them. */
async function listedAgents($: EngineInterface): Promise<AgentInfo[] | null> {
  try {
    return await $.agent.list()
  } catch {
    return null
  }
}

/**
 * What the last read found of the listed agents that no Agent call names, by
 * id and status (listedOnlyKey); none before the first read, as the pill has
 * drawn none of them.
 */
let lastListedOnly = '[]'

/** The listed agents no Agent call names, by id and status, in a form two reads compare. */
function listedOnlyKey(value: Subagents, list: readonly AgentInfo[]): string {
  const shown = listedOnly(value, list).map(agent => `${agent.id}:${agent.status}`)
  return JSON.stringify(shown.sort())
}

/**
 * The timer's work: reads the transcript on, folds in what the list shows of
 * the ended agents, and sets the session value when that changed it. It
 * redraws, which sets the next timer, when the agents changed, when the
 * listed agents no Agent call names changed (one ended, or left the list,
 * which no hook hears), or when one is still watched (active, its end
 * awaited, or listed with no Agent call); a read that finds nothing new
 * changes nothing on screen, so it draws nothing.
 */
export async function readOn($: EngineInterface) {
  try {
    const before = await heldSubagents($)
    const read = await readTranscript($, before)
    const list = await listedAgents($)
    const listedIds = (list ?? []).filter(agent => agent.kind === 'local_agent' && agent.parentId === undefined).map(agent => agent.id)
    const after = await updateSubagents($, latest => ({
      ...latest,
      ...read,
      agents: list === null ? read.agents : foldListed(read.agents, list, latest.endedAt),
      startedIds: withStarted(latest.startedIds, listedIds),
    }))
    // A list that cannot be read tells nothing of those agents.
    const listedKey = list === null ? lastListedOnly : listedOnlyKey(after, list)
    const isListedChanged = listedKey !== lastListedOnly
    lastListedOnly = listedKey
    if (!isSameAgents(after.agents, before?.agents ?? []) || isListedChanged) {
      redraw($)
      return
    }
    const hasAgents = after.agents.length > 0 || (list ?? []).length > 0
    if (hasAgents && nextRead(after, list ?? [], await $.clock.now()) !== null) redraw($)
  } catch {
    // The pill keeps what it shows; the next drawing sets the next read.
  }
}

/** Whether a spawn starts an agent of the main conversation: not under an agent, not a teammate, not a workflow's. */
function isMainSpawn(e: { parentAgentId?: string; isTeammate?: true; workflow?: unknown }): boolean {
  return e.parentAgentId === undefined && e.isTeammate !== true && e.workflow === undefined
}

export function registerSubagentsBlock(on: On) {
  // A new process and a reload of the mod start the card on its first page.
  resetPage()

  // An agent starts: the main conversation's marks the session as using
  // agents and notes the agent as one this process can open; any draws the
  // pill again a second on, once the list holds it.
  // The event passes on first and resolves as it did, whatever happens after.
  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    try {
      if (result.deny !== undefined) return result
      const { agentId } = result
      if (isMainSpawn(e)) {
        await updateSubagents($, value => ({
          ...value,
          hasSpawned: true,
          startedIds: agentId === undefined ? value.startedIds : withStarted(value.startedIds, [agentId]),
        }))
      }
      armRead($, AFTER_SPAWN, await $.clock.now())
    } catch {
      // The pill keeps what it has.
    }
    return result
  })

  // A subagent's turn starts: read on a second later, once the list holds it.
  // An agent a command runs in, forked from the main conversation, raises no
  // `agent.spawn` and has no Agent call: this is how the block learns of it.
  // The event passes on first and resolves as it did, whatever happens after.
  on('turn.start', { agentId: /./ }, async ($, e, next) => {
    const result = await next(e)
    try {
      armRead($, AFTER_SPAWN, await $.clock.now())
    } catch {
      // The pill keeps what it has.
    }
    return result
  })

  // A subagent's turn ends (the context block holds the bare hook for the
  // main thread's): note when, and read on at once, while the list still
  // shows the agent with its final figures.
  on('turn.complete', { agentId: /./ }, async ($, e, next) => {
    const result = await next(e)
    try {
      const { agentId } = e
      if (agentId === undefined) return result
      const now = await $.clock.now()
      await updateSubagents($, value => ({ ...value, endedAt: { ...value.endedAt, [agentId]: now } }))
      armRead($, 0)
    } catch {
      // The pill keeps what it has.
    }
    return result
  })
}
