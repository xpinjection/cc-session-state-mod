// The main conversation's agents as its transcript holds them: each Agent call
// that started an agent, not a teammate, with its end where a completed record
// or a task notification gives one. Pure: rows in, records out.
import type { AgentInfo, SessionMessage } from 'claude-code'

import type { SubagentEnd, SubagentRecord } from '../../types'

/** The tool that starts a subagent; `Task` is its older name. */
const AGENT_TOOLS: ReadonlySet<string> = new Set(['Agent', 'Task'])

/** What a row tells of one agent's end; null where it tells nothing. */
type EndRead = { end: SubagentEnd; tookMs: number | null; tokens: number | null }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** A non-negative whole number, else null. */
function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
}

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null)

/**
 * One Agent call's agent, or null when it started none that counts: refused,
 * launched remotely, or a teammate. Nothing in the call's input marks a
 * teammate; only its answer does.
 */
function fromCall(use: SessionMessage['toolUses'][number]): { record: SubagentRecord; end: EndRead | null } | null {
  if (!AGENT_TOOLS.has(use.tool)) return null
  const id = text(use.agentId)
  if (id === null) return null
  const result = isRecord(use.result) ? use.result : {}
  if (result.status === 'remote_launched' || result.status === 'teammate_spawned') return null
  const record: SubagentRecord = {
    id,
    type: text(result.agentType) ?? text(use.input.subagent_type) ?? 'general-purpose',
    description: text(use.input.description) ?? text(result.description) ?? '',
    model: text(result.resolvedModel),
    end: null,
    tookMs: null,
    tokens: null,
  }
  if (use.isError === true) return { record, end: { end: 'failed', tookMs: null, tokens: null } }
  if (result.status === 'completed') {
    const tookMs = count(result.totalDurationMs) ?? count(use.durationMs)
    return { record, end: { end: 'completed', tookMs, tokens: count(result.totalTokens) } }
  }
  return { record, end: null }
}

/** The value of `<tag>…</tag>` in `block`, trimmed; null when absent. */
function tag(block: string, name: string): string | null {
  const match = new RegExp(`<${name}>([^<]*)</${name}>`).exec(block)
  return match === null ? null : (match[1] ?? '').trim()
}

/** A whole number written as digits, else null. */
function digits(value: string | null): number | null {
  return value !== null && /^\d+$/.test(value) ? Number(value) : null
}

/** How a notification's status reads as an end; an unknown status reads as none. */
const STATUS: Readonly<Record<string, SubagentEnd>> = {
  completed: 'completed',
  failed: 'failed',
  killed: 'stopped',
  stopped: 'stopped',
}

/** The task notifications a user row's text holds: each agent id with its end. */
export function notificationsOf(rowText: string): { id: string; end: EndRead }[] {
  const blocks = rowText.match(/<task-notification>[\s\S]*?<\/task-notification>/g) ?? []
  return blocks.flatMap(block => {
    const id = tag(block, 'task-id')
    const status = tag(block, 'status')
    const end = status === null ? undefined : STATUS[status]
    if (id === null || id === '' || end === undefined) return []
    return [{ id, end: { end, tookMs: digits(tag(block, 'duration_ms')), tokens: digits(tag(block, 'subagent_tokens')) } }]
  })
}

/** `record` with an end read put on it; figures the read lacks stay as they were. */
function withEnd(record: SubagentRecord, read: EndRead): SubagentRecord {
  return { ...record, end: read.end, tookMs: read.tookMs ?? record.tookMs, tokens: read.tokens ?? record.tokens }
}

/**
 * The agents after `rows` are read on top of `held`, merged by agent id: an
 * Agent call adds its agent, or updates a held one with what it gives; an
 * end, a time or a token count the rows do not give stays as held. A task
 * notification ends the agent of its id, the last one winning; one for an id
 * no call names is ignored. Held agents the rows no longer hold (left behind
 * a compaction) stay, and the start order is kept.
 */
export function applyRows(held: readonly SubagentRecord[], rows: readonly SessionMessage[]): SubagentRecord[] {
  const agents = [...held]
  const at = new Map(agents.map((record, index) => [record.id, index]))
  for (const row of rows) {
    if (row.role === 'assistant') {
      for (const use of row.toolUses) {
        const call = fromCall(use)
        if (call === null) continue
        const index = at.get(call.record.id)
        const before = index === undefined ? undefined : agents[index]
        const merged: SubagentRecord =
          before === undefined
            ? call.record
            : { ...call.record, end: before.end, tookMs: before.tookMs, tokens: before.tokens }
        const next = call.end === null ? merged : withEnd(merged, call.end)
        if (index === undefined) {
          at.set(next.id, agents.length)
          agents.push(next)
        } else {
          agents[index] = next
        }
      }
    } else {
      for (const notification of notificationsOf(row.text)) {
        const index = at.get(notification.id)
        const before = index === undefined ? undefined : agents[index]
        if (index === undefined || before === undefined) continue
        agents[index] = withEnd(before, notification.end)
      }
    }
  }
  return agents
}

/** How a listed agent's ended status reads as an end; an active one reads as none. */
const LISTED_END: Readonly<Partial<Record<AgentInfo['status'], SubagentEnd>>> = {
  completed: 'completed',
  failed: 'failed',
  killed: 'stopped',
}

/**
 * The agents with what Claude Code lists of the ended ones folded in, for
 * an end the transcript may never hold: the end by the listed status, the
 * time from when its last turn ended (`endedAt`) to its start, the tokens
 * from its last `tokenCount` (none while 0). Active and unlisted agents are
 * left alone; a figure the list cannot give stays as held.
 */
export function foldListed(
  agents: readonly SubagentRecord[],
  list: readonly AgentInfo[],
  endedAt: Readonly<Record<string, number>>,
): SubagentRecord[] {
  const listed = new Map(list.map(agent => [agent.id, agent]))
  return agents.map(record => {
    const agent = listed.get(record.id)
    const end = agent === undefined ? undefined : LISTED_END[agent.status]
    if (agent === undefined || end === undefined) return record
    const endedAtMs = endedAt[record.id]
    return {
      ...record,
      end,
      tookMs: endedAtMs === undefined ? record.tookMs : Math.max(0, endedAtMs - agent.startTime),
      tokens: agent.tokenCount > 0 ? agent.tokenCount : record.tokens,
    }
  })
}

/** Whether two lists of agents read the same. */
export function isSameAgents(a: readonly SubagentRecord[], b: readonly SubagentRecord[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}
