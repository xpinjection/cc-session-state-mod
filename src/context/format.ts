// Token counts in short form, as the pill and its card show them.

/** One decimal, a trailing `.0` dropped: 98.3 -> "98.3", 5 -> "5". */
function oneDecimal(value: number): string {
  return String(Math.round(value * 10) / 10)
}

/**
 * A token count in short form: under 1,000 as is; under 100,000 in thousands
 * with one decimal; under 1,000,000 in whole thousands; from 1,000,000 in
 * millions with one decimal. A trailing `.0` is dropped, and a count that
 * rounds up to the next step is shown in it (999,600 is `1M`, not `1000k`).
 */
export function short(tokens: number): string {
  const count = Math.round(Math.abs(tokens))
  if (count < 1_000) return String(count)
  if (count < 100_000) {
    const thousands = Math.round(count / 100) / 10
    if (thousands < 100) return `${oneDecimal(thousands)}k`
  }
  if (count < 1_000_000) {
    const thousands = Math.round(count / 1_000)
    if (thousands < 1_000) return `${thousands}k`
  }
  return `${oneDecimal(count / 1_000_000)}M`
}

/**
 * A change in short form with its sign (`+5.3k`, `-412k`), or null when
 * there is nothing to show: no change known, or a change of zero.
 */
export function signed(change: number | null): string | null {
  if (change === null || Math.round(change) === 0) return null
  return `${change > 0 ? '+' : '-'}${short(change)}`
}
