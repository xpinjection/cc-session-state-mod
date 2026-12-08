// The skills block: the main conversation's skill loads read from its
// transcript through Claude Code, with the skills active in the current turn
// as this process's hooks saw them load, held as a session value the pill
// draws from; the hooks that note loads and the person's messages; and the
// one timer that reads on.
import type { EngineInterface, On, PromptSubmitInput, PromptSubmitResult, SessionMessage, Timer } from 'claude-code'

import type { PendingSkillCall, SkillLoad, SkillOrigin, Skills } from '../../types'
import { resetPage } from './page'
import { applySkillRows } from './transcript'

const SKILLS = { plugin: 'session-state', key: 'skills' } as const

/** The most rows one read asks for: the engine's own limit. */
const FULL_READ = 4096

/** How long after a load, or the person's message, the transcript is read on: its rows are in by then. */
export const AFTER_LOAD = 1_000

/** How many reads in a row a Skill call still waiting on its answer may arm. */
const PENDING_READS = 5

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''

/** One held load, or null when it is not one (a value from an older shape of the mod). */
function asLoad(value: unknown): SkillLoad | null {
  if (!isRecord(value) || !isText(value.id) || !isText(value.name)) return null
  return { id: value.id, name: value.name }
}

/** One held pending call, or null when it is not one. */
function asPending(value: unknown): PendingSkillCall | null {
  if (!isRecord(value) || !isText(value.id) || !isText(value.name)) return null
  return { id: value.id, name: value.name }
}

/** The held origins, each checked; one that does not read is left out. */
function asOrigins(value: unknown): Record<string, SkillOrigin> {
  const origins: Record<string, SkillOrigin> = {}
  if (!isRecord(value)) return origins
  for (const [name, origin] of Object.entries(value)) {
    if (isRecord(origin) && isText(origin.source)) origins[name] = { source: origin.source, plugin: isText(origin.plugin) ? origin.plugin : null }
  }
  return origins
}

/**
 * The session value as the block reads it, or null when it holds none or
 * one it cannot read. The engine never restores it, but a hot reload keeps
 * what an older version of the mod held.
 */
export function asSkills(value: unknown): Skills | null {
  if (!isRecord(value) || !Array.isArray(value.loads)) return null
  const strings = (list: unknown) => (Array.isArray(list) ? list.filter(isText) : [])
  return {
    loads: value.loads.map(asLoad).filter((load): load is SkillLoad => load !== null),
    pending: Array.isArray(value.pending) ? value.pending.map(asPending).filter((call): call is PendingSkillCall => call !== null) : [],
    lastRow: isText(value.lastRow) ? value.lastRow : null,
    isRead: value.isRead === true,
    active: strings(value.active),
    seen: strings(value.seen),
    origins: asOrigins(value.origins),
  }
}

/** The session value, or null while the block holds none. */
export async function heldSkills($: EngineInterface): Promise<Skills | null> {
  const { value } = await $.state.get(SKILLS)
  return asSkills(value)
}

/**
 * The one write of the session value. It never passes `lasts`, unlike the
 * context and cache blocks' kept values: the loads are read again from the
 * transcript in each new process, and which skills are active belongs to the
 * running process, so a rewind, a branch, a resume or a restart must not
 * bring back what an earlier process held.
 */
export async function holdSkills($: EngineInterface, value: Skills) {
  await $.state.set(SKILLS, value)
}

/** The value before anything was read: no loads, the whole transcript still to read. */
function unread(): Skills {
  return { loads: [], pending: [], lastRow: null, isRead: false, active: [], seen: [], origins: {} }
}

/** Whether two values read the same. */
function isSameValue(a: Skills, b: Skills | null): boolean {
  return b !== null && JSON.stringify(a) === JSON.stringify(b)
}

/** The changes of the session value, one after another: each reads the value the one before it wrote. */
let changing: Promise<unknown> = Promise.resolve()

/**
 * Sets the session value to `change` applied to the latest one, when that
 * changes it; resolves to the value as it then stands. Changes run one after
 * another, so a hook's change and a read's never both start from the same
 * value and one overwrites the other. A hook's change made before anything
 * was read in this process also asks for the first read, at once: the
 * drawing asks for it only while no value is held.
 */
async function updateSkills($: EngineInterface, change: (value: Skills) => Skills, isHook = true): Promise<Skills> {
  const run = changing.then(async () => {
    const held = await heldSkills($)
    const next = change(held ?? unread())
    if (!isSameValue(next, held)) await holdSkills($, next)
    return { held, next }
  })
  changing = run.catch(() => undefined)
  const { held, next } = await run
  if (held === null && isHook) armRead($, 0)
  return next
}

/** The uuid of the last row read, or `fallback` when the read gave none. */
function lastUuid(rows: readonly SessionMessage[], fallback: string | null): string | null {
  return rows[rows.length - 1]?.uuid ?? fallback
}

/** What a transcript read leaves of the value: the loads, the calls still pending, the last row read and whether it worked. */
type Read = Pick<Skills, 'loads' | 'pending' | 'lastRow' | 'isRead'>

/**
 * Reads the main conversation's transcript on from `value`: the rows after
 * its last row, or the newest 4096 when it has none or that row no longer
 * anchors (a `{ deny }`), merged into its loads by load id. A read that
 * rejects or is denied leaves the loads as they were, marked not read.
 */
export async function readTranscript($: EngineInterface, value: Skills | null): Promise<Read> {
  const held = value ?? unread()
  const before = { loads: held.loads, pending: held.pending }
  try {
    if (held.lastRow !== null) {
      const after = await $.session.messages({ after: held.lastRow })
      if (Array.isArray(after)) return { ...applySkillRows(before, after), lastRow: lastUuid(after, held.lastRow), isRead: true }
    }
    const rows = await $.session.messages({ last: FULL_READ })
    if (Array.isArray(rows)) return { ...applySkillRows(before, rows), lastRow: lastUuid(rows, null), isRead: true }
  } catch {
    // Read again when the next skill loads.
  }
  return { ...before, lastRow: held.lastRow, isRead: false }
}

/** The one timer that reads the transcript on. */
let timer: Timer | undefined

/** When it fires, in `$.clock.now()`'s milliseconds; `-Infinity` for at once. */
let dueAt = Number.POSITIVE_INFINITY

/** How many reads in a row have left a Skill call pending since a hook last asked for one. */
let pendingReads = 0

/**
 * Sets the timer `ms` from `now`, unless it is already set to fire as soon or
 * sooner: a drawing never puts off what a hook asked for. A 0 needs no time:
 * it fires at once.
 */
export function armRead($: EngineInterface, ms: number, now?: number) {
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

/** A hook's read, a second on: once a load's rows, or the person's message's, are in the transcript. */
async function armHookRead($: EngineInterface) {
  pendingReads = 0
  armRead($, AFTER_LOAD, await $.clock.now())
}

/**
 * The timer's work: reads the transcript on and sets the session value when
 * that changed it, which redraws the pill. A read that leaves a Skill call
 * waiting on its answer reads again a second on, five times at most in a row.
 */
export async function readOn($: EngineInterface) {
  try {
    const before = await heldSkills($)
    const read = await readTranscript($, before)
    // A read that works holds what this process saw load: those names need no keeping.
    const found = new Set(read.loads.map(load => load.name))
    const after = await updateSkills(
      $,
      latest => ({ ...latest, ...read, seen: read.isRead ? latest.seen.filter(name => !found.has(name)) : latest.seen }),
      false,
    )
    if (after.pending.length > 0 && after.isRead && pendingReads < PENDING_READS) {
      pendingReads += 1
      armRead($, AFTER_LOAD, await $.clock.now())
    }
  } catch {
    // The pill keeps what it shows; the next load reads again.
  }
}

/** `names` with `name` loaded again: moved to the end, the latest. */
function withLoaded(names: readonly string[], name: string): string[] {
  return [...names.filter(held => held !== name), name]
}

/** Puts back the skills a prompt that did not enter cleared, ahead of any loaded since. */
async function restoreActive($: EngineInterface, before: readonly string[]) {
  await updateSkills($, value => ({ ...value, active: [...before, ...value.active.filter(name => !before.includes(name))] }))
}

/**
 * Whether a prompt is the person's own message that starts a turn: typed at
 * the prompt box (`composer`, as the desktop app and the terminal give it) or
 * through Remote Control (`bridge`), with no turn running. A message typed
 * over a running turn carries its `turnId`; a background agent's notice is
 * `task-notification`.
 */
function isPersonsTurn(e: PromptSubmitInput): boolean {
  return isTyped(e) && e.turnId === undefined
}

/** Whether the person sent a prompt: at the prompt box or through Remote Control. */
const isTyped = (e: PromptSubmitInput) => e.origin.kind === 'composer' || e.origin.kind === 'bridge'

/**
 * The command the person's message is typing, from its `prompt.submit` until
 * that event's `next` resolves: a typed skill's `skill.prompt` comes within.
 * The running process's alone.
 */
let typedInFlight: string | null = null

export function registerSkillsBlock(on: On) {
  // A new process and a reload of the mod start the card on its first page.
  resetPage()
  typedInFlight = null

  // The person's message: one that starts a turn ends the skills active so
  // far, before it enters, so a skill it types is added after the clear; the
  // command it types is noted until it has entered. A dropped prompt puts the
  // active skills back. Any other prompt changes nothing.
  // The event resolves as it did, whatever happens around it.
  on('prompt.submit', async ($, e, next) => {
    const command = isTyped(e) && e.command !== undefined ? e.command.name : null
    // The active skills the clear took, read in the same change that clears them.
    const cleared: { before: string[] | null } = { before: null }
    if (isPersonsTurn(e)) {
      try {
        await updateSkills($, value => {
          cleared.before = value.active
          return value.active.length === 0 ? value : { ...value, active: [] }
        })
      } catch {
        // The active skills stay as they were.
      }
    }
    const { before } = cleared
    // Only a prompt that types a command notes it: another prompt entering
    // meanwhile, such as a background agent's notice, leaves it in flight.
    if (command !== null) typedInFlight = command
    let result: PromptSubmitResult
    try {
      result = await next(e).finally(() => {
        if (command !== null && typedInFlight === command) typedInFlight = null
      })
    } catch (error) {
      // The prompt did not enter, so no turn started: the active skills come back.
      if (before !== null) await restoreActive($, before).catch(() => undefined)
      throw error
    }
    try {
      if (before === null) return result
      if (result.drop !== undefined) await restoreActive($, before)
      else await armHookRead($)
    } catch {
      // The pill keeps what it has.
    }
    return result
  })

  // A Skill call of the main conversation that loaded its skill: active at
  // once, and read on a second later, once its rows are in. A subagent's
  // call, one that failed or was refused, and one that ran in a fork change
  // nothing. The event passes on first and resolves as it did.
  on('tool.call', { tool: 'Skill' }, async ($, e, next) => {
    const result = await next(e)
    try {
      if (e.agentId !== undefined || 'deny' in result || result.isError === true) return result
      if (isRecord(result.result) && result.result.status === 'forked') return result
      const name = e.skill
      if (!isText(name)) return result
      await updateSkills($, value => ({ ...value, active: withLoaded(value.active, name), seen: withLoaded(value.seen, name) }))
      await armHookRead($)
    } catch {
      // The pill keeps what it has.
    }
    return result
  })

  // A skill's prompt expanded: where it comes from is noted, and the skill the
  // person's message typed is active at once, read on a second later. A
  // typed skill that runs as a fork raises no `prompt.submit`, and a
  // subagent's load or a preload comes with no command typed: each only
  // notes the origin. The text passes on unchanged.
  on('skill.prompt', async ($, e, next) => {
    const isTypedNow = typedInFlight !== null && typedInFlight === e.skill
    const result = await next(e)
    try {
      const origin: SkillOrigin = { source: e.source, plugin: isText(e.pluginName) ? e.pluginName : null }
      await updateSkills($, value => ({
        ...value,
        origins: { ...value.origins, [e.skill]: origin },
        active: isTypedNow ? withLoaded(value.active, e.skill) : value.active,
        seen: isTypedNow ? withLoaded(value.seen, e.skill) : value.seen,
      }))
      if (isTypedNow) await armHookRead($)
    } catch {
      // The pill keeps what it has.
    }
    return result
  })
}
