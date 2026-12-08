// The mod's kept values: its type contract for `$.state`. Self-contained:
// the validator refuses imports here.

/**
 * What the context share was measured against, as Claude Code reported it
 * with the reading: auto-compact on at `at` tokens, auto-compact off with
 * `/compact` offered, or compaction off altogether.
 */
export type Compaction = { mode: 'auto'; at: number } | { mode: 'manual' } | { mode: 'off' }

/**
 * The context block's latest reading of the main conversation's context,
 * kept with the conversation (`lasts: "transcript"`).
 */
export type Reading = {
  /** The context size in tokens, as Claude Code reports it. */
  tokens: number
  /** The model's context window in tokens. */
  window: number
  /**
   * The share in use, a whole percentage: of the auto-compact point while
   * `compaction` says auto-compact is on, else of the window.
   */
  percent: number
  /**
   * What the share was measured against; absent (a reading kept before it
   * was read) or null when not known, and the share is then the window's.
   */
  compaction?: Compaction | null
  /** The change since the last turn's reading; null when there is none to show. */
  change: number | null
  /** True while the size is known to be out of date (after a compaction). */
  stale: boolean
  /** The session whose conversation the reading belongs to: a fork's restore becomes the fork's. */
  sessionId: string
}

/**
 * The size of the main conversation's latest response during a turn, held as
 * a session value without `lasts`: it is work of the running process, so a
 * rewind, a branch, a resume or a restart never brings a size from the middle
 * of a turn back. The turn's end keeps a reading and drops it.
 */
export type LiveSize = {
  /** The response's input side in tokens: uncached, cache-written and cache-read together. */
  tokens: number
  /** The model's context window in tokens when the response came. */
  window: number
  /** The share of the window in use, a whole percentage. */
  percent: number
  /** The turn whose response it is. */
  turnId: string
  /** The session it was read in. */
  sessionId: string
}

/**
 * A cause Claude Code gives for a prompt cache miss: its `PromptCacheMissCause`,
 * spelled out (src/cache/causes.ts holds them to it).
 */
export type MissCause =
  | 'system_prompt_changed'
  | 'tools_changed'
  | 'model_changed'
  | 'fast_mode_changed'
  | 'cache_scope_or_ttl_changed'
  | 'betas_changed'
  | 'effort_changed'
  | 'thinking_mode_changed'
  | 'thinking_display_changed'
  | 'auto_mode_changed'
  | 'overage_changed'
  | 'extra_body_changed'
  | 'defer_loading_changed'
  | 'messages_rewritten'
  | 'ttl_expired_5m'
  | 'ttl_expired_1h'
  | 'likely_server_side'
  | 'unknown'

/** A main-thread turn's misses of the prompt cache, kept until the next turn's first response. */
export type CacheMiss = {
  /** The turn that missed. */
  turnId: string
  /** Claude Code's causes, each once; none when it gave none. */
  causes: MissCause[]
  /** The tokens the turn's misses wrote to the cache again, summed. */
  written: number
}

/**
 * What the cache block keeps of the main conversation's prompt cache, kept
 * with the conversation (`lasts: "transcript"`). Claude Code's own figures
 * are read while drawing; the value holds their expiry and lifetime
 * (`expiresAt`, `ttl`), to draw from before the figures come.
 */
export type Cache = {
  /** The tokens the last main-thread request read from and wrote to the cache. */
  cached: number
  /** `$.session.model()` when that request was sent. */
  model: string
  /** The current turn's misses; null when it has none. */
  miss: CacheMiss | null
  /** True when a main-thread compaction came after that request. */
  compacted: boolean
  /**
   * When the cache expires, as Claude Code reported it after that request or
   * after a later keep-warm ping that found the cache warm and moved the
   * expiry on, in `$.clock.now()`'s milliseconds; null when it reported none,
   * or the value was restored into a rewind or a branch. Drawn from only while
   * Claude Code reports nothing (after a restart or a resume).
   */
  expiresAt: number | null
  /** The cache's lifetime as Claude Code reported it with `expiresAt`; null with `expiresAt`. */
  ttl: '5m' | '1h' | null
  /**
   * True once a main-thread response of the conversation ended its turn with
   * a reply (no tool call): before that, a ping has no assistant message to
   * read the conversation's cache up to, so the card offers no keep-warm
   * button.
   */
  replied: boolean
  /** The session whose conversation the value belongs to: a fork's restore becomes the fork's. */
  sessionId: string
}

/** Why the cache block stopped keeping the cache warm before its window ended. */
export type WarmingStop =
  | 'gone'
  | 'failed'
  | 'lifetime'
  | 'compacted'
  | 'model'
  | 'expired'
  | 'nothing-to-fork'

/**
 * The cache block's keep-warm window, armed by a press on the cache pill's
 * card, held as a session value without `lasts`: it is work of the running
 * process, so a rewind, a branch, a resume or a restart never brings an old
 * window back.
 */
export type Warming =
  | {
      state: 'on'
      /** When the press armed it, in `$.clock.now()`'s milliseconds. */
      armedAt: number
      /** When the window ends: the pressed length (2, 4 or 8 hours) after the press; its length is `until - armedAt`. */
      until: number
      /** How many pings were answered and read the cache. */
      pings: number
      /** The tokens those pings read from the cache, summed. */
      read: number
      /** How many retries of the current ping were sent or are due. */
      retries: number
      /** When a ping the API refused is sent again; null when none is due. */
      retryAt: number | null
      /** The session the window belongs to. */
      sessionId: string
    }
  | {
      state: 'stopped'
      reason: WarmingStop
      /** The HTTP status of a failed ping; null for none or another reason. */
      status: number | null
      /** How many retries of a failed ping were sent. */
      retries: number
      /** The session the window belonged to. */
      sessionId: string
    }

/** A reading of one of the account's rate-limit windows, as a session took it. */
export type LimitReading = {
  /** The share of the window used, 0 to 100, as Claude Code reports it. */
  percentUsed: number
  /** When the window resets, in `$.clock.now()`'s milliseconds. */
  resetsAt: number
  /** When a session took the reading, in `$.clock.now()`'s milliseconds. */
  at: number
}

/**
 * The latest reading of the account's 5-hour rate-limit window that any of
 * the mod's sessions on the computer took. Shared through the mod's store
 * (key `fiveHour`) and held as a session value without `lasts`: it belongs
 * to the account, not to a conversation.
 */
export type FiveHourReading = LimitReading

/**
 * The latest reading of the account's 7-day (weekly) rate-limit window that
 * any of the mod's sessions on the computer took. Shared through the mod's
 * store (key `sevenDay`) and held as a session value without `lasts`: it
 * belongs to the account, not to a conversation.
 */
export type SevenDayReading = LimitReading

/**
 * Which of the subscription windows the running process's latest main-thread
 * reply reported, held as a session value without `lasts`: it describes the
 * account of the running process, which a rewind, a branch, a resume or a
 * restart starts afresh. Null until that process's first reply.
 */
export type ReportedWindows = {
  /** True when the reply reported a 5-hour window. */
  fiveHour: boolean
  /** True when the reply reported a 7-day window. */
  sevenDay: boolean
}

/** How a subagent's run ended. */
export type SubagentEnd = 'completed' | 'failed' | 'stopped'

/**
 * One agent the main conversation started, as the subagents block read it
 * from the transcript, with an end Claude Code listed where the transcript
 * holds none.
 */
export type SubagentRecord = {
  /** The agent's id, as the Agent call and `$.agent.list()` name it. */
  id: string
  /** Its agent type (`Explore`, `general-purpose`, ...). */
  type: string
  /** The Agent call's short description of the task. */
  description: string
  /** The model id it ran on; null when not known. */
  model: string | null
  /** How it ended; null while no end is known. */
  end: SubagentEnd | null
  /** How long it ran, in milliseconds; null when not known. */
  tookMs: number | null
  /** The context size its last request reached, in tokens; null when not known. */
  tokens: number | null
}

/**
 * What the subagents block read of the main conversation's agents, held as
 * a session value without `lasts`: it is read again from the transcript in
 * each new process, so nothing may bring an old one back.
 */
export type Subagents = {
  /** The agents the main conversation started, in start order. */
  agents: SubagentRecord[]
  /** The uuid of the last transcript row read; null before the first read. */
  lastRow: string | null
  /** False after a read failed in a new process, until one succeeds. */
  isRead: boolean
  /** True once this process saw the main conversation start an agent. */
  hasSpawned: boolean
  /** When each agent's last turn ended, in `$.clock.now()`'s milliseconds, by agent id. */
  endedAt: Record<string, number>
  /**
   * The agents this process started or saw listed, by id: the ones Claude
   * Code can still show, listed or not.
   */
  startedIds: string[]
}

/** One load of a skill into the main conversation, as the skills block read it from the transcript. */
export type SkillLoad = {
  /** The load's own id: the typed command row's uuid, or the Skill call's `tool_use_id`. */
  id: string
  /** The skill's name as loaded, a plugin's prefix included (`commit-commands:commit`). */
  name: string
}

/** A Skill call of the main conversation read before its answer: what its answer row completes. */
export type PendingSkillCall = {
  /** The call's `tool_use_id`. */
  id: string
  /** The skill it asked for, as `input.skill` named it. */
  name: string
}

/** Where a skill comes from, as `skill.prompt` reported it in the running process. */
export type SkillOrigin = {
  /** Claude Code's word for the source (`projectSettings`, `plugin`, `built-in`, ...). */
  source: string
  /** The plugin that provides it; null when none. */
  plugin: string | null
}

/**
 * What the skills block read of the main conversation's skill loads, with
 * the skills active in the current turn, held as a session value without
 * `lasts`: the loads are read again from the transcript in each new process,
 * and what is active is the running process's, so nothing may bring an old
 * one back.
 */
export type Skills = {
  /** The main conversation's loads, in transcript order. */
  loads: SkillLoad[]
  /** Skill calls read before their answer. */
  pending: PendingSkillCall[]
  /** The uuid of the last transcript row read; null before the first read. */
  lastRow: string | null
  /** False after a read failed, until one succeeds. */
  isRead: boolean
  /** The names loaded in the main conversation since the person's latest message that started a turn. */
  active: string[]
  /**
   * The names this process saw load into the main conversation since the last
   * read that worked, the latest last: counted while reads fail.
   */
  seen: string[]
  /** What `skill.prompt` reported of each skill in this process, by name. */
  origins: Record<string, SkillOrigin>
}

declare module 'claude-code' {
  interface PluginState {
    'session-state': {
      reading: Reading | null
      liveSize: LiveSize | null
      cache: Cache | null
      warming: Warming | null
      fiveHour: FiveHourReading | null
      sevenDay: SevenDayReading | null
      windows: ReportedWindows | null
      subagents: Subagents | null
      skills: Skills | null
    }
  }
}
