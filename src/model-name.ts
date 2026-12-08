// How the band names a model, wherever a block names one: the cache card's
// model lines and the subagents card's agent lines.

/**
 * A Claude model in an id: `claude-<family>-<major>[-<minor>]`, or a gateway's
 * `claude-<family>-<major>.<minor>` (`claude-sonnet-4.5`). A version number is
 * one or two digits that no digit follows, so a date after the major
 * (`claude-opus-4-20250514`) is not read as a minor version.
 */
const NEW_FORM = /claude-([a-z]+)-(\d{1,2})(?!\d)(?:[-.](\d{1,2})(?!\d))?/

/** The older order, `claude-<major>[-<minor>]-<family>`: `claude-3-5-haiku-20241022`. */
const OLD_FORM = /claude-(\d{1,2})(?:-(\d{1,2}))?-([a-z]+)/

/** The longest id shown whole; a longer one keeps its start and its end. */
const MAX_SHOWN = 32
const HEAD = 15
const TAIL = 16

/**
 * A model id as the band names it: the family and version (`Sonnet 4.5`)
 * when the id's last `/` segment holds a Claude model, whatever provider
 * prefix (`us.anthropic.`), date, version (`-v1:0`, `@20250929`) or suffix
 * (`[1m]`) surrounds it; any other id as given, and one longer than 32
 * characters as its first 15 and last 16 with an ellipsis between, since an
 * ARN's end tells profiles apart.
 */
export function modelName(id: string): string {
  const segment = id.slice(id.lastIndexOf('/') + 1)
  const newForm = NEW_FORM.exec(segment)
  if (newForm !== null) {
    const [, family = '', major = '', minor] = newForm
    return named(family, major, minor)
  }
  const oldForm = OLD_FORM.exec(segment)
  if (oldForm !== null) {
    const [, major = '', minor, family = ''] = oldForm
    return named(family, major, minor)
  }
  return shortId(id)
}

/**
 * An id as given, and one longer than 32 characters as its first 15 and
 * last 16 with an ellipsis between, so it never stretches a card.
 */
export function shortId(id: string): string {
  return id.length > MAX_SHOWN ? `${id.slice(0, HEAD)}…${id.slice(-TAIL)}` : id
}

/** `Sonnet 4.5`, or `Opus 4` with no minor version. */
function named(family: string, major: string, minor: string | undefined): string {
  const version = minor === undefined ? major : `${major}.${minor}`
  return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${version}`
}
