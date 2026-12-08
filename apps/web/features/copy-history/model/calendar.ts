/**
 * Calendar days as `YYYY-MM-DD` strings. A due date has no time of day, so it is never turned into a
 * `Date`: a date-only value in a `Date` is midnight UTC, the day before in a western time zone.
 *
 * The same arithmetic as `features/library/own-book/model/day.ts`, which is that feature's own; the
 * canvas here writes the year in two digits.
 */

const DAY_MS = 86_400_000

const pad = (value: number): string => String(value).padStart(2, '0')

/** The calendar day an instant falls on where the reader is. */
export function localDay(iso: string): string {
  const at = new Date(iso)

  return `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
}

/** Today where the reader is. Impure, so the screen asks once and hands it to the pure views. */
export function today(): string {
  return localDay(new Date().toISOString())
}

/** Whole days from `from` to `to`: positive when `to` is later. */
export function daysBetween(from: string, to: string): number {
  const toUtc = (day: string): number => {
    const [year = 0, month = 1, date = 1] = day.split('-').map(Number)

    return Date.UTC(year, month - 1, date)
  }

  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS)
}

/** The canvas's `30.10.26`. */
export function formatShortDay(day: string): string {
  const [year = '', month = '', date = ''] = day.split('-')

  return `${date}.${month}.${year.slice(-2)}`
}

/** Ukrainian count agreement, the word alone: 1 день, 2 дні, 5 днів, 11 днів, 21 день. */
export function pluralWord(
  count: number,
  [one, few, many]: readonly [string, string, string],
): string {
  const last = count % 10
  const lastTwo = count % 100

  if (last === 1 && lastTwo !== 11) return one

  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many
}

export const pluralDays = (count: number): string =>
  `${String(count)} ${pluralWord(count, ['день', 'дні', 'днів'])}`
