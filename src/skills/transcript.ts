// The main conversation's skill loads as its transcript holds them: each
// skill or prompt command the person typed, and each Skill call that loaded a
// skill into the conversation. Pure: rows in, loads out.
import type { SessionMessage } from 'claude-code'

import type { PendingSkillCall, SkillLoad } from '../../types'

/** What the transcript gave so far: the loads, and the Skill calls still waiting on their answer. */
export type SkillRows = { loads: SkillLoad[]; pending: PendingSkillCall[] }

/** The tool that loads a skill. */
const SKILL_TOOL = 'Skill'

/**
 * A typed skill or prompt command's row: `<command-message>` first, then
 * `<command-name>` with its slash (then `<command-args>` when given). A
 * built-in that runs locally writes `<command-name>` first, and a typed skill
 * that forks or refuses writes a plain `/name`: neither matches.
 */
const TYPED_ROW = /^\s*<command-message>([^<]*)<\/command-message>\s*<command-name>\/([^<]*)<\/command-name>/

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value : null)

/**
 * Whether a Skill call's record says the skill loaded into the conversation:
 * success, a skill named, and not run in a fork (`status: 'forked'`).
 */
function isLoaded(result: unknown): boolean {
  return isRecord(result) && result.success === true && text(result.commandName) !== null && result.status !== 'forked'
}

/** The load a typed row holds, or null when the row is no typed skill. */
function typedLoad(row: SessionMessage): SkillLoad | null {
  if (row.role !== 'user' || typeof row.uuid !== 'string' || typeof row.text !== 'string') return null
  const match = TYPED_ROW.exec(row.text)
  if (match === null) return null
  const message = (match[1] ?? '').trim()
  const name = (match[2] ?? '').trim()
  if (name === '' || message !== name) return null
  return { id: row.uuid, name }
}

/**
 * The loads after `rows` are read on top of `held`, merged by load id: a
 * typed skill's row adds a load; so does a Skill call answered as loaded,
 * and one not answered yet is held pending until
 * the row with its answer completes it. A failed, refused or forked call adds
 * nothing. A load already held is not added again, and held loads the rows no
 * longer hold (left behind a compaction) stay, in transcript order.
 */
export function applySkillRows(held: SkillRows, rows: readonly SessionMessage[]): SkillRows {
  const loads = [...held.loads]
  const ids = new Set(loads.map(load => load.id))
  const pending = new Map(held.pending.map(call => [call.id, call]))
  const add = (load: SkillLoad) => {
    pending.delete(load.id)
    if (ids.has(load.id)) return
    ids.add(load.id)
    loads.push(load)
  }

  for (const row of rows) {
    if (!isRecord(row)) continue
    if (row.role === 'assistant' && Array.isArray(row.toolUses)) {
      for (const use of row.toolUses) {
        if (!isRecord(use) || use.tool !== SKILL_TOOL || typeof use.tool_use_id !== 'string') continue
        const input = isRecord(use.input) ? use.input : {}
        const name = text(input.skill) ?? (isRecord(use.result) ? text(use.result.commandName) : null)
        if (name === null) continue
        const isAnswered = use.result !== undefined || use.text !== undefined || use.isError === true
        if (!isAnswered) {
          if (!ids.has(use.tool_use_id)) pending.set(use.tool_use_id, { id: use.tool_use_id, name })
          continue
        }
        if (use.isError !== true && isLoaded(use.result)) add({ id: use.tool_use_id, name })
        else pending.delete(use.tool_use_id)
      }
    } else if (row.role === 'user') {
      const typed = typedLoad(row)
      if (typed !== null) add(typed)
      for (const answer of Array.isArray(row.toolResults) ? row.toolResults : []) {
        if (!isRecord(answer) || typeof answer.tool_use_id !== 'string') continue
        const call = pending.get(answer.tool_use_id)
        if (call === undefined) continue
        if (answer.isError !== true && isLoaded(answer.result)) add({ id: call.id, name: call.name })
        else pending.delete(call.id)
      }
    }
  }
  return { loads, pending: [...pending.values()] }
}
