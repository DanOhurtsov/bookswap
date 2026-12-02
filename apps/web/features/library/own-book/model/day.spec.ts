import { daysBetween, formatDay, plural, pluralDays } from './day'

describe('calendar days', () => {
  it('writes a day as day.month.year', () => {
    expect(formatDay('2026-08-05')).toBe('05.08.2026')
  })

  it('counts whole days across a month and a year, both ways', () => {
    expect(daysBetween('2026-11-28', '2026-12-02')).toBe(4)
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
    expect(daysBetween('2026-12-02', '2026-11-27')).toBe(-5)
    expect(daysBetween('2026-12-02', '2026-12-02')).toBe(0)
  })

  it('agrees the count in Ukrainian, teens included', () => {
    expect(pluralDays(1)).toBe('1 день')
    expect(pluralDays(3)).toBe('3 дні')
    expect(pluralDays(5)).toBe('5 днів')
    expect(pluralDays(11)).toBe('11 днів')
    expect(pluralDays(12)).toBe('12 днів')
    expect(pluralDays(21)).toBe('21 день')
    expect(pluralDays(22)).toBe('22 дні')
    expect(plural(2, ['раз', 'рази', 'разів'])).toBe('2 рази')
  })
})
