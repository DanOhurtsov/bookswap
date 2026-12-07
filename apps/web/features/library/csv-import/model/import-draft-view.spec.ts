import { buildDraft, buildRow } from '../library-import.test-helpers'
import {
  commitBarView,
  committedHeading,
  describeNotReady,
  draftLede,
  importRowView,
  importStats,
  pluralForm,
  shownRowsLabel,
} from './import-draft-view'

const ROWS = ['рядок', 'рядки', 'рядків'] as const

describe('pluralForm', () => {
  it.each([
    [1, 'рядок'],
    [2, 'рядки'],
    [4, 'рядки'],
    [5, 'рядків'],
    [11, 'рядків'],
    [12, 'рядків'],
    [21, 'рядок'],
    [22, 'рядки'],
    [111, 'рядків'],
    [0, 'рядків'],
  ])('agrees %i with «%s»', (count, expected) => {
    expect(pluralForm(count, ROWS)).toBe(expected)
  })
})

describe('draftLede', () => {
  it('names the rows and the day of upload — never a file name the API does not keep', () => {
    const draft = buildDraft({
      rows: [
        buildRow({ rowNumber: 1, status: 'READY_EXISTING_EDITION', rowVersion: 'v1' }),
        buildRow({ rowNumber: 2, status: 'INVALID', rowVersion: 'v2', withValues: false }),
      ],
    })

    expect(draftLede(draft)).toBe('2 рядки · завантажено 19.09.26')
  })
})

describe('shownRowsLabel', () => {
  it.each([
    [1, 1, 'Показано 1 з 1 рядка'],
    [9, 128, 'Показано 9 з 128 рядків'],
    [0, 21, 'Показано 0 з 21 рядка'],
    [3, 3, 'Показано 3 з 3 рядків'],
  ])('%i of %i reads «%s»', (shown, total, expected) => {
    expect(shownRowsLabel(shown, total)).toBe(expected)
  })
})

describe('importStats', () => {
  it('counts rows per category from the server tally, in the order of the canvas', () => {
    const draft = buildDraft({
      rows: [
        buildRow({ rowNumber: 1, status: 'READY_EXISTING_EDITION', rowVersion: 'v1' }),
        buildRow({ rowNumber: 2, status: 'READY_CREATE_CHAIN', rowVersion: 'v2' }),
        buildRow({ rowNumber: 3, status: 'NEEDS_REVIEW', rowVersion: 'v3' }),
        buildRow({ rowNumber: 4, status: 'SKIPPED', rowVersion: 'v4' }),
      ],
    })

    expect(importStats(draft)).toEqual([
      { filter: 'ready', tone: 'ready', count: 2, label: 'готові рядки' },
      { filter: 'attention', tone: 'attention', count: 1, label: 'рядок потребує уваги' },
      { filter: 'skipped', tone: 'skipped', count: 1, label: 'пропущений рядок' },
    ])
  })
})

describe('commitBarView', () => {
  it('counts copies in the title and rows in the detail — two numbers, two names', () => {
    const draft = buildDraft({
      rows: [
        buildRow({
          rowNumber: 1,
          status: 'READY_EXISTING_EDITION',
          rowVersion: 'v1',
          cells: { quantity: '3' },
        }),
        buildRow({ rowNumber: 2, status: 'SKIPPED', rowVersion: 'v2' }),
      ],
      copyCount: 3,
    })

    expect(commitBarView(draft)).toEqual({
      title: 'Буде додано: 3 примірники',
      detail: 'з 1 готового рядка · пропущено: 1',
      isReady: true,
    })
  })

  it('takes readiness from the server even where the counts would say otherwise', () => {
    // Every row is ready, yet the server refuses: its word stands, with the real number.
    // Only the live `readiness.copyCount` may pass the cap (R7a) — the parse-time figure cannot.
    const built = buildDraft({
      rows: [buildRow({ rowNumber: 1, status: 'READY_CREATE_CHAIN', rowVersion: 'v1' })],
      canCommit: false,
      blockers: [],
    })
    const draft = { ...built, readiness: { ...built.readiness, copyCount: 501 } }

    expect(commitBarView(draft)).toEqual({
      title: 'Буде додано: 501 примірник',
      detail: 'Примірників у чернетці більше, ніж можна імпортувати за раз: 501.',
      isReady: false,
    })
  })
})

describe('committedHeading', () => {
  it('names what the commit created, in copies', () => {
    expect(committedHeading(1)).toBe('Додано 1 примірник')
    expect(committedHeading(12)).toBe('Додано 12 примірників')
    expect(committedHeading(22)).toBe('Додано 22 примірники')
  })

  it('claims no number it does not have', () => {
    expect(committedHeading(null)).toBe('Імпорт завершено')
  })
})

describe('describeNotReady', () => {
  it('names the first blocker the server gives', () => {
    const draft = buildDraft({
      rows: [
        buildRow({ rowNumber: 1, status: 'READY_CREATE_CHAIN', rowVersion: 'v1' }),
        buildRow({ rowNumber: 2, status: 'READY_CREATE_CHAIN', rowVersion: 'v2' }),
      ],
      canCommit: false,
      blockers: [{ reason: 'CONFLICTING_EDITION_ROWS', rowNumbers: [1, 2] }],
    })

    expect(describeNotReady(draft)).toMatch(/той самий ISBN по-різному \(рядки 1, 2\)/)
  })

  it('counts the rows still waiting for the person', () => {
    const draft = buildDraft({
      rows: [
        buildRow({ rowNumber: 1, status: 'NEEDS_REVIEW', rowVersion: 'v1' }),
        buildRow({ rowNumber: 2, status: 'INVALID', rowVersion: 'v2', withValues: false }),
        buildRow({ rowNumber: 3, status: 'READY_CREATE_CHAIN', rowVersion: 'v3' }),
      ],
    })

    expect(describeNotReady(draft)).toBe('Ще треба розібратися з рядками: 2.')
  })
})

describe('importRowView', () => {
  it('reads the parsed values where the server has them', () => {
    const row = buildRow({
      rowNumber: 1,
      status: 'READY_EXISTING_EDITION',
      rowVersion: 'v1',
      cells: { title: 'Тигролови', quantity: '2', note: 'з полиці у вітальні' },
    })
    const values = row.values === null ? null : { ...row.values, authors: ['Іван Багряний'] }

    expect(importRowView({ ...row, values })).toEqual({
      title: 'Тигролови',
      authors: 'Іван Багряний',
      isbn: '9780306406157',
      copies: '2 примірники',
      status: 'Є в каталозі',
      tone: 'ready',
      note: 'з полиці у вітальні',
    })
  })

  it('falls back to the cells of a row the server could not parse', () => {
    const row = buildRow({
      rowNumber: 3,
      status: 'INVALID',
      rowVersion: 'v3',
      withValues: false,
      cells: { isbn13: '', title: '', authors: 'Леся Українка|Олена Пчілка', quantity: 'abc' },
    })

    expect(importRowView(row)).toEqual({
      title: 'Без назви',
      authors: 'Леся Українка, Олена Пчілка',
      isbn: '—',
      copies: 'примірників: abc',
      status: 'Помилка в даних',
      tone: 'invalid',
      note: undefined,
    })
  })

  it('says nothing about copies when the row brings exactly one', () => {
    const row = buildRow({ rowNumber: 1, status: 'SKIPPED', rowVersion: 'v1' })

    expect(importRowView(row)).toMatchObject({ copies: undefined, tone: 'skipped', authors: '—' })
  })
})
