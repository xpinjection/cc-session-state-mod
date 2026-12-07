// How the subagents card spells an agent's time and model.

/** How an ended agent's run ended. */
export type End = 'completed' | 'failed' | 'stopped'

const SECOND = 1_000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE

/**
 * A run's length, rounded down: under a minute in seconds (`45 s`), under an
 * hour in whole minutes (`2 min`), from an hour in hours and minutes (`1h 5m`).
 */
export function duration(ms: number): string {
  const length = Math.max(0, ms)
  if (length < MINUTE) return `${Math.floor(length / SECOND)} s`
  if (length < HOUR) return `${Math.floor(length / MINUTE)} min`
  return `${Math.floor(length / HOUR)}h ${Math.floor((length % HOUR) / MINUTE)}m`
}

/** The sign before an active agent's time. */
const ACTIVE_SIGN = '●'

/** The sign before an ended agent's time, by how it ended. */
const ENDED_SIGN: Readonly<Record<End, string>> = {
  completed: '✓',
  failed: '✗',
  stopped: '■',
}

/** An active agent's time since it started: `● 2 min`. */
export function activeTime(ms: number): string {
  return `${ACTIVE_SIGN} ${duration(ms)}`
}

/** An ended agent's time, its sign telling how it ended: `✓ 2 min`, `✗ 45 s`, `■ 1h 5m`. */
export function endedTime(end: End, ms: number): string {
  return `${ENDED_SIGN[end]} ${duration(ms)}`
}

/** `claude-<family>-<major>-<minor>`, a date or a bracketed suffix (`[1m]`) allowed after it. */
const MODEL = /^claude-([a-z]+)-(\d+)-(\d+)(?:-\d{8})?(?:\[[^\]]*\])?$/

/** A model id as a name: `claude-haiku-5-5` is `Haiku 5.5`; an id of any other form as given. */
export function modelName(id: string): string {
  const match = MODEL.exec(id)
  if (match === null) return id
  const [, family = '', major, minor] = match
  return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${major}.${minor}`
}
