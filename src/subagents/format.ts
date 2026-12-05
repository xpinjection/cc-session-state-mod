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

/** The words before an ended agent's time, by how it ended. */
const ENDED: Readonly<Record<End, string>> = {
  completed: 'took',
  failed: 'failed after',
  stopped: 'stopped after',
}

/** An ended agent's time: `took 2 min`, `failed after 45 s`, `stopped after 1h 5m`. */
export function endedTime(end: End, ms: number): string {
  return `${ENDED[end]} ${duration(ms)}`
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
