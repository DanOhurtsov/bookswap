import { daysBetween, formatShortDay, pluralDays, pluralWord } from './calendar'

describe('calendar', () => {
  it('пише день так, як макет: 30.10.26', () => {
    expect(formatShortDay('2026-10-30')).toBe('30.10.26')
  })

  it('рахує календарні дні через межу місяця й року', () => {
    expect(daysBetween('2026-01-10', '2026-02-08')).toBe(29)
    expect(daysBetween('2025-12-31', '2026-01-01')).toBe(1)
    expect(daysBetween('2026-02-08', '2026-02-05')).toBe(-3)
  })

  it('узгоджує слово з числом', () => {
    expect([1, 2, 5, 11, 12, 21, 22, 25, 111].map(pluralDays)).toEqual([
      '1 день',
      '2 дні',
      '5 днів',
      '11 днів',
      '12 днів',
      '21 день',
      '22 дні',
      '25 днів',
      '111 днів',
    ])
    expect(pluralWord(0, ['позика', 'позики', 'позик'])).toBe('позик')
  })
})
