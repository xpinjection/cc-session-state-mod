// The mod's kept values: its type contract for `$.state`.

/**
 * The context block's latest reading of the main conversation's context,
 * kept with the conversation (`lasts: "transcript"`).
 */
export type Reading = {
  /** The context size in tokens, as Claude Code reports it. */
  tokens: number
  /** The model's context window in tokens. */
  window: number
  /** The share of the window in use, a whole percentage. */
  percent: number
  /** The change since the last turn's reading; null when there is none to show. */
  change: number | null
  /** True while the size is known to be out of date (after a compaction). */
  stale: boolean
  /** The session whose conversation the reading belongs to: a fork's restore becomes the fork's. */
  sessionId: string
}

declare module 'claude-code' {
  interface PluginState {
    'session-state': { reading: Reading | null }
  }
}
