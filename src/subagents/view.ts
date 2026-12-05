// What the subagents pill shows, from the agents read from the transcript, the
// agents Claude Code lists and the time: pure, so every state is tested
// without the engine.
import type { AgentInfo } from 'claude-code'

import type { SubagentEnd, SubagentRecord, Subagents } from '../../types'
import { short } from '../context/format'
import { duration, endedTime, modelName } from './format'

/** A line of the hover card; `openId` names the agent its `open` button shows. */
export type ViewLine = { text: string; isDim?: boolean; openId?: string }

/** What the pill shows. */
export type SubagentsView = {
  /** How many agents count. */
  count: number
  /** How many of them are active. */
  active: number
  /** The hover card's lines. */
  card: ViewLine[]
}

/** A listed agent's statuses that make it active: waiting to start, running, or held on its own work. */
const ACTIVE: ReadonlySet<AgentInfo['status']> = new Set(['pending', 'running', 'waiting'])

/** A listed agent's statuses that tell how it ended. */
const ENDED: Readonly<Partial<Record<AgentInfo['status'], SubagentEnd>>> = {
  completed: 'completed',
  failed: 'failed',
  killed: 'stopped',
}

/** How many ended agents the card lists. */
const ENDED_SHOWN = 5

/** How long a label line may be, in characters, its ellipsis included. */
const LABEL_LENGTH = 80

/** How often the pill is drawn again while an agent is active or its end is awaited. */
export const TICK = 5_000

/** How long after an agent's last turn its end is looked for once Claude Code no longer lists it. */
const AWAIT_END = 60_000

/** One agent that counts: what the transcript read of it, what the list shows of it, or both. */
type Counted = { id: string; record?: SubagentRecord; listed?: AgentInfo }

/** Whether the list shows an agent the main conversation started. */
const isMainAgent = (agent: AgentInfo) => agent.kind === 'local_agent' && agent.parentId === undefined

/** The agents that count: every agent read, then each main-conversation agent listed that no Agent call names. */
function countedAgents(value: Subagents, list: readonly AgentInfo[]): Counted[] {
  const listed = new Map(list.map(agent => [agent.id, agent]))
  const read = new Set(value.agents.map(record => record.id))
  const fromRecords: Counted[] = value.agents.map(record => {
    const agent = listed.get(record.id)
    return agent === undefined ? { id: record.id, record } : { id: record.id, record, listed: agent }
  })
  const listedOnly = list
    .filter(agent => isMainAgent(agent) && !read.has(agent.id))
    .sort((a, b) => a.startTime - b.startTime)
    .map(agent => ({ id: agent.id, listed: agent }))
  return [...fromRecords, ...listedOnly]
}

const isActive = (agent: Counted) => agent.listed !== undefined && ACTIVE.has(agent.listed.status)

/** The time part of an agent's line, or null when not known. */
function timeOf(agent: Counted, value: Subagents, now: number): string | null {
  const { record, listed } = agent
  if (isActive(agent) && listed !== undefined) return duration(now - listed.startTime)
  const end = record?.end ?? (listed === undefined ? undefined : ENDED[listed.status]) ?? 'completed'
  if (record?.tookMs !== null && record?.tookMs !== undefined) return endedTime(end, record.tookMs)
  const endedAt = value.endedAt[agent.id]
  if (listed !== undefined && endedAt !== undefined) return endedTime(end, endedAt - listed.startTime)
  return null
}

/** The context size part of an agent's line, or null when not known. */
function contextOf(agent: Counted): string | null {
  const { record, listed } = agent
  if (isActive(agent) && listed !== undefined) {
    if (listed.tokenCount <= 0) return null
    const window = listed.contextWindowSize
    if (window === undefined || window <= 0) return short(listed.tokenCount)
    return `${short(listed.tokenCount)} (${Math.round((listed.tokenCount / window) * 100)}%)`
  }
  const tokens = record?.tokens ?? (listed !== undefined && listed.tokenCount > 0 ? listed.tokenCount : null)
  return tokens === null ? null : short(tokens)
}

/** A progress label's first line, cut to fit the card. */
function labelLine(label: string): string {
  const first = (label.trim().split('\n')[0] ?? '').trim()
  return first.length > LABEL_LENGTH ? `${first.slice(0, LABEL_LENGTH - 1).trimEnd()}…` : first
}

/** An agent's lines in the card: type, model, time and context size; its task; while active, its progress. */
function agentLines(agent: Counted, value: Subagents, now: number): ViewLine[] {
  const { record, listed } = agent
  const model = listed?.model ?? record?.model ?? null
  const parts = [
    listed?.type ?? record?.type ?? 'general-purpose',
    model === null ? null : modelName(model),
    timeOf(agent, value, now),
    contextOf(agent),
  ].filter((part): part is string => part !== null && part !== '')
  const head: ViewLine = { text: parts.join(' · ') }
  if (listed?.hasRow === true || value.startedIds.includes(agent.id)) head.openId = agent.id

  const description = (record?.description ?? listed?.description ?? '').trim()
  const lines: ViewLine[] = [head]
  if (description !== '') lines.push({ text: description, isDim: true })
  if (isActive(agent) && listed !== undefined) {
    const label = labelLine(listed.label)
    if (label !== '' && listed.label.trim() !== description) lines.push({ text: label, isDim: true })
  }
  return lines
}

/** The card's first line: `7 subagents · 2 active`, `7 subagents`, `1 subagent`. */
function heading(count: number, active: number): string {
  const agents = `${count} ${count === 1 ? 'subagent' : 'subagents'}`
  return active > 0 ? `${agents} · ${active} active` : agents
}

/**
 * The pill's count, active number and card, or null while it is hidden: no
 * agent counts. The card lists the active agents newest first, then the five
 * ended agents that started last, newest first, then how many earlier ones it
 * leaves out.
 */
export function subagentsView(value: Subagents, list: readonly AgentInfo[], now: number): SubagentsView | null {
  const counted = countedAgents(value, list)
  if (counted.length === 0) return null
  const active = counted.filter(isActive).sort((a, b) => (b.listed?.startTime ?? 0) - (a.listed?.startTime ?? 0))
  const ended = counted.filter(agent => !isActive(agent)).reverse()
  const shown = ended.slice(0, ENDED_SHOWN)
  const left = ended.length - shown.length

  const card: ViewLine[] = [
    { text: heading(counted.length, active.length) },
    ...[...active, ...shown].flatMap(agent => agentLines(agent, value, now)),
    ...(left > 0 ? [{ text: `… ${left} earlier`, isDim: true }] : []),
  ]
  return { count: counted.length, active: active.length, card }
}

/**
 * When the pill should be drawn again, in milliseconds from `now`: every 5
 * seconds while an agent that counts is active, or while one has ended with
 * no end held (listed as ended, or its last turn less than a minute ago);
 * otherwise never.
 */
export function nextRead(value: Subagents, list: readonly AgentInfo[], now: number): number | null {
  const counted = countedAgents(value, list)
  const isAwaited = (agent: Counted) => {
    if (agent.record === undefined || agent.record.end !== null) return false
    if (agent.listed !== undefined && ENDED[agent.listed.status] !== undefined) return true
    const endedAt = value.endedAt[agent.id]
    return endedAt !== undefined && now - endedAt < AWAIT_END
  }
  return counted.some(agent => isActive(agent) || isAwaited(agent)) ? TICK : null
}
