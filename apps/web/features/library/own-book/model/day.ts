/**
 * Calendar days as `YYYY-MM-DD` strings. A due date or an acquisition day has no time of day, so it is
 * never turned into a `Date`: a date-only value in a `Date` is midnight UTC, the day before in a
 * western time zone.
 */

const DAY_MS = 86_400_000

const pad = (value: number): string => String(value).padStart(2, '0')

/** `2026-08-15` → `15.08.2026`. */
export function formatDay(day: string): string {
  const [year, month, date] = day.split('-')

  return `${date ?? ''}.${month ?? ''}.${year ?? ''}`
}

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

/** Ukrainian count agreement: 1 день, 2 дні, 5 днів, 11 днів, 21 день. */
export function plural(count: number, [one, few, many]: readonly [string, string, string]): string {
  const last = count % 10
  const lastTwo = count % 100
  const word =
    last === 1 && lastTwo !== 11
      ? one
      : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)
        ? few
        : many

  return `${String(count)} ${word}`
}

export const pluralDays = (count: number): string => plural(count, ['день', 'дні', 'днів'])
