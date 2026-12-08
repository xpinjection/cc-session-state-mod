// What the subagents pill shows, from the agents read from the transcript, the
// agents Claude Code lists and the time: pure, so every state is tested
// without the engine.
import type { AgentInfo } from 'claude-code'

import type { SubagentEnd, SubagentRecord, Subagents } from '../../types'
import { short } from '../context/format'
import { modelName } from '../model-name'
import { activeTime, endedTime } from './format'

/** A button of the card's page line: its label and the page, from 0, that a press shows. */
export type PageTurn = { label: 'newer' | 'older'; page: number }

/**
 * A line of the hover card; `openId` names the agent its `open` button shows,
 * and `turns` are the page line's buttons, in order.
 */
export type ViewLine = { text: string; isDim?: boolean; openId?: string; turns?: PageTurn[] }

/** The page the pill holds: the page it last drew, from 0, and every agent id it has counted in this process. */
export type HeldPage = { readonly page: number; readonly seen: readonly string[] }

/** The first page, before any agent counted: where a new process and a reload start. Frozen, since it is shared. */
export const FIRST_PAGE: HeldPage = Object.freeze({ page: 0, seen: Object.freeze([]) })

/** What the pill shows. */
export type SubagentsView = {
  /** How many agents count. */
  count: number
  /** How many of them are active. */
  active: number
  /** The hover card's lines. */
  card: ViewLine[]
  /** The page the card shows, from 0. */
  page: number
  /** Every agent id counted in this process, this drawing's included: what the pill holds as seen. */
  seen: string[]
  /** The card's least width, in cells: room for the widest agent's line beside its `open` button. */
  cardWidth: number
}

/** A listed agent's statuses that make it active: waiting to start, running, or held on its own work. */
const ACTIVE: ReadonlySet<AgentInfo['status']> = new Set(['pending', 'running', 'waiting'])

/** A listed agent's statuses that tell how it ended. */
const ENDED: Readonly<Partial<Record<AgentInfo['status'], SubagentEnd>>> = {
  completed: 'completed',
  failed: 'failed',
  killed: 'stopped',
}

/** How many agents a page of the card lists. */
export const PAGE_SIZE = 5

/** The card's width, in cells: at least wide enough for a `general-purpose` agent's line, and at most this wide. */
const CARD_WIDTH = { least: 64, most: 100 }

/**
 * Cells an agent's line needs beside its text: its `open` button (8, as the
 * band's room for a button), the gap before it, and the card's padding and
 * border. A character counts as a cell, the width of a `0`, which most glyphs
 * do not exceed.
 */
const LINE_ROOM = 13

/** The card widens in steps of this many cells, so a time that ticks on rarely moves its edge. */
const WIDTH_STEP = 4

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
  const fromRecords: Counted[] = value.agents.map(record => {
    const agent = listed.get(record.id)
    return agent === undefined ? { id: record.id, record } : { id: record.id, record, listed: agent }
  })
  const fromList = listedOnly(value, list)
    .sort((a, b) => a.startTime - b.startTime)
    .map(agent => ({ id: agent.id, listed: agent }))
  return [...fromRecords, ...fromList]
}

const isActive = (agent: Counted) => agent.listed !== undefined && ACTIVE.has(agent.listed.status)

/**
 * When an agent started, as far as the mod can tell: the list's start while
 * Claude Code lists it; otherwise, when it ended in this process, its end less
 * its length, or its end alone when its length is not known; otherwise null,
 * a record from an earlier process, which started before every agent listed.
 */
function startOf(agent: Counted, value: Subagents): number | null {
  if (agent.listed !== undefined) return agent.listed.startTime
  const endedAt = value.endedAt[agent.id]
  return endedAt === undefined ? null : endedAt - (agent.record?.tookMs ?? 0)
}

/**
 * The ended agents, those that started last first: reverse transcript order,
 * then a stable sort by start, so the agents with no start known come last and
 * keep that order among themselves.
 */
function endedNewestFirst(counted: readonly Counted[], value: Subagents): Counted[] {
  return counted
    .filter(agent => !isActive(agent))
    .reverse()
    .map(agent => ({ agent, start: startOf(agent, value) ?? -Infinity }))
    .sort((a, b) => (a.start === b.start ? 0 : b.start - a.start))
    .map(({ agent }) => agent)
}

/** The time part of an agent's line, or null when not known. */
function timeOf(agent: Counted, value: Subagents, now: number): string | null {
  const { record, listed } = agent
  if (isActive(agent) && listed !== undefined) return activeTime(now - listed.startTime)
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

/** A progress label's first line, trimmed. */
function firstLine(label: string): string {
  return (label.trim().split('\n')[0] ?? '').trim()
}

/** A progress label's first line, cut to fit the card. */
function labelLine(label: string): string {
  const first = firstLine(label)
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
    // Left out when it repeats the description: the whole label, or its first line before the cut.
    const repeats = listed.label.trim() === description || firstLine(listed.label) === description
    const label = labelLine(listed.label)
    if (label !== '' && !repeats) lines.push({ text: label, isDim: true })
  }
  return lines
}

/** The card's first line: `7 subagents · 2 active`, `7 subagents`, `1 subagent`. */
function heading(count: number, active: number): string {
  const agents = `${count} ${count === 1 ? 'subagent' : 'subagents'}`
  return active > 0 ? `${agents} · ${active} active` : agents
}

/** The last page, from 0, for `count` agents. */
function lastPage(count: number): number {
  return Math.max(0, Math.ceil(count / PAGE_SIZE) - 1)
}

/**
 * The page to draw for the agents counted, by id: the first once one counts
 * that the pill has not counted before, since a new agent started; otherwise
 * the page it drew, or the last page when fewer count than that page needs.
 * An agent that leaves the count and comes back, as when Claude Code's list
 * cannot be read once, is not new.
 */
export function pageShown(held: HeldPage, ids: readonly string[]): number {
  const seen = new Set(held.seen)
  if (ids.some(id => !seen.has(id))) return 0
  return Math.min(Math.max(0, Math.floor(held.page)), lastPage(ids.length))
}

/**
 * The card's last line with more agents than a page: where the page's agents
 * stand in the list and how many count (`6–10 of 12`, or `11 of 11` for a page
 * of one), with `newer` while an earlier page exists and `older` while a
 * later one does.
 */
function pageLine(page: number, count: number): ViewLine {
  const first = page * PAGE_SIZE + 1
  const last = Math.min(count, (page + 1) * PAGE_SIZE)
  const turns: PageTurn[] = [
    ...(page > 0 ? [{ label: 'newer' as const, page: page - 1 }] : []),
    ...(page < lastPage(count) ? [{ label: 'older' as const, page: page + 1 }] : []),
  ]
  const place = first === last ? `${first}` : `${first}–${last}`
  return { text: `${place} of ${count}`, isDim: true, turns }
}

/**
 * The pill's count, active number and card, or null while it is hidden: no
 * agent counts. The card lists every agent, the active ones newest first,
 * then the ended ones, those that started last first, five to a page; with
 * more than five it ends with the page line. `held` is the page the pill
 * holds, which `pageShown` turns into the page drawn.
 */
export function subagentsView(
  value: Subagents,
  list: readonly AgentInfo[],
  now: number,
  held: HeldPage = FIRST_PAGE,
): SubagentsView | null {
  const counted = countedAgents(value, list)
  if (counted.length === 0) return null
  const active = counted.filter(isActive).sort((a, b) => (b.listed?.startTime ?? 0) - (a.listed?.startTime ?? 0))
  const ended = endedNewestFirst(counted, value)
  const ids = counted.map(agent => agent.id)
  const page = pageShown(held, ids)
  const shown = [...active, ...ended].slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  // Every agent's line counts, not only the page's, so the width holds as the pages turn.
  const widest = Math.max(...counted.map(agent => agentLines(agent, value, now)[0]?.text.length ?? 0))
  const fitted = Math.ceil((widest + LINE_ROOM) / WIDTH_STEP) * WIDTH_STEP
  const cardWidth = Math.min(CARD_WIDTH.most, Math.max(CARD_WIDTH.least, fitted))

  const card: ViewLine[] = [
    { text: heading(counted.length, active.length) },
    ...shown.flatMap(agent => agentLines(agent, value, now)),
    ...(counted.length > PAGE_SIZE ? [pageLine(page, counted.length)] : []),
  ]
  const seen = [...new Set([...held.seen, ...ids])]
  return { count: counted.length, active: active.length, card, page, cardWidth, seen }
}

/**
 * The main-conversation agents the list shows that no Agent call names,
 * active or ended: each counts only while listed, so its end and its leaving
 * the list reach no hook.
 */
export function listedOnly(value: Subagents, list: readonly AgentInfo[]): AgentInfo[] {
  const read = new Set(value.agents.map(record => record.id))
  return list.filter(agent => isMainAgent(agent) && !read.has(agent.id))
}

/**
 * When the pill should be drawn again, in milliseconds from `now`: every 5
 * seconds while an agent that counts is active, while one has ended with no
 * end held (listed as ended, or its last turn less than a minute ago), or
 * while the list shows one that no Agent call names; otherwise never.
 */
export function nextRead(value: Subagents, list: readonly AgentInfo[], now: number): number | null {
  const counted = countedAgents(value, list)
  const isAwaited = (agent: Counted) => {
    if (agent.record === undefined || agent.record.end !== null) return false
    if (agent.listed !== undefined && ENDED[agent.listed.status] !== undefined) return true
    const endedAt = value.endedAt[agent.id]
    return endedAt !== undefined && now - endedAt < AWAIT_END
  }
  const isWatched = counted.some(agent => isActive(agent) || isAwaited(agent)) || listedOnly(value, list).length > 0
  return isWatched ? TICK : null
}
