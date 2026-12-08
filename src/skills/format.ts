// How the skills card spells where a skill comes from.

/**
 * Claude Code's word for where a skill comes from, as the card reads it. A
 * plugin's skill has none, since its name carries its plugin's prefix, and nor
 * does a skill that ships with Claude Code.
 */
const SOURCE_WORDS: Readonly<Record<string, string | null>> = {
  projectSettings: 'project',
  userSettings: 'user',
  policySettings: 'managed',
  mcp: 'MCP',
  syncedSkills: 'claude.ai',
  plugin: null,
  'built-in': null,
}

/**
 * Where a skill comes from, in the card's words: `project`, `user`,
 * `managed`, `MCP`, `claude.ai`, or any other source as Claude Code names
 * it; null for a plugin's skill and a built-in one.
 */
export function sourceWord(source: string): string | null {
  return Object.hasOwn(SOURCE_WORDS, source) ? (SOURCE_WORDS[source] ?? null) : source
}
