import type { Edition, Translation } from '@bookswap/shared'
import {
  DESCRIPTION_FOLD_LENGTH,
  editionRow,
  editionsCount,
  foldedDescription,
  isLongDescription,
  originalRow,
  translationRow,
  translationsCount,
  workMetaLine,
} from './work-view'

function edition(over: Partial<Edition> = {}): Edition {
  return {
    id: 'e-1',
    workId: 'w-1',
    translationId: null,
    textKind: 'ORIGINAL',
    publisher: 'Meridian Czernowitz',
    year: 2017,
    isbn13: '9786177552317',
    pageCount: 336,
    coverUrl: null,
    format: 'HARDCOVER',
    lang: 'uk',
    translator: null,
    revision: 1,
    ...over,
  }
}

function translation(over: Partial<Translation> = {}): Translation {
  return {
    id: 't-en',
    workId: 'w-1',
    translator: 'Reilly Costigan-Humes',
    lang: 'en',
    sourceLang: 'uk',
    year: 2021,
    isAbridged: false,
    hasNotes: false,
    notes: null,
    editionCount: 1,
    revision: 1,
    ...over,
  }
}

const work = { title: 'Інтернат', origLang: 'uk', firstPubYear: 2017 }

describe('лічильники з українськими формами множини', () => {
  it.each([
    [1, '1 видання', '1 переклад'],
    [3, '3 видання', '3 переклади'],
    [5, '5 видань', '5 перекладів'],
    [11, '11 видань', '11 перекладів'],
    [21, '21 видання', '21 переклад'],
  ])('%i', (count, editions, translations) => {
    expect(editionsCount(count)).toBe(editions)
    expect(translationsCount(count)).toBe(translations)
  })
})

describe('workMetaLine', () => {
  it('рік першого видання й кількість видань; без року — лише кількість', () => {
    expect(workMetaLine({ firstPubYear: 2017 }, 3)).toBe('2017 · 3 видання')
    expect(workMetaLine({ firstPubYear: null }, 0)).toBe('0 видань')
  })
})

describe('опис', () => {
  it('короткий показується цілим і не згортається', () => {
    expect(isLongDescription('Коротко.')).toBe(false)
    expect(foldedDescription('Коротко.')).toBe('Коротко.')
  })

  it('довгий згортається по слову з трикрапкою', () => {
    const long = `${'слово '.repeat(80)}кінець`

    expect(isLongDescription(long)).toBe(true)
    const folded = foldedDescription(long)

    expect(folded.length).toBeLessThanOrEqual(DESCRIPTION_FOLD_LENGTH + 1)
    expect(folded.endsWith('слово…')).toBe(true)
  })
})

describe('editionRow', () => {
  it('назва — «видавець, рік», рядок — мова, обкладинка, сторінки, ISBN', () => {
    const row = editionRow(edition(), new Map([['e-1', 2]]))

    expect(row).toEqual({
      id: 'e-1',
      title: 'Meridian Czernowitz, 2017',
      line: 'українська · тверда · 336 с. · ISBN 9786177552317',
      friends: { text: 'У друзів: 2', hasFriends: true },
    })
  })

  it('невідомих даних не вигадує', () => {
    const row = editionRow(
      edition({
        publisher: null,
        year: null,
        lang: null,
        format: null,
        pageCount: null,
        isbn13: null,
      }),
      new Map(),
    )

    expect(row?.title).toBe('Видання без вихідних даних')
    expect(row?.line).toBe('')
    expect(row?.friends).toEqual({ text: 'Немає в друзів', hasFriends: false })
  })

  it('поки друзі невідомі, про друзів не каже нічого', () => {
    expect(editionRow(edition(), undefined).friends).toBeUndefined()
  })
})

describe('«Оригінал і переклади»', () => {
  it('оригінал: мова твору, назва, рік і видання саме оригінального тексту', () => {
    const editions = [
      edition(),
      edition({ id: 'e-2', textKind: 'TRANSLATION', translationId: 't-en' }),
    ]

    expect(originalRow(work, editions, { original: 3, translations: new Map() })).toEqual({
      translationId: null,
      language: 'Українська',
      isOriginal: true,
      line: 'Інтернат · 2017 · 1 видання',
      notes: null,
      friends: { text: 'У друзів: 3', hasFriends: true },
    })
    expect(originalRow(work, [], { original: 0, translations: new Map() }).line).toBe(
      'Інтернат · 2017 · 0 видань',
    )
  })

  it('переклад несе ознаки §10.3 — повний чи скорочений, примітки — і кількість видань', () => {
    expect(
      translationRow(translation(), { original: 0, translations: new Map([['t-en', 1]]) }),
    ).toMatchObject({
      language: 'Англійська',
      line: 'Reilly Costigan-Humes · 2021 · повний · 1 видання',
      friends: { text: 'У друзів: 1', hasFriends: true },
    })

    const german = translationRow(
      translation({
        id: 't-de',
        lang: 'de',
        translator: 'Juri Durkot',
        year: null,
        isAbridged: true,
        hasNotes: true,
        editionCount: 0,
        notes: 'Спірний переклад назви',
      }),
      { original: 0, translations: new Map() },
    )

    expect(german).toMatchObject({
      language: 'Німецька',
      line: 'Juri Durkot · скорочений · з примітками · видань не додано',
      notes: 'Спірний переклад назви',
      friends: { text: 'Немає в друзів', hasFriends: false },
    })
  })

  it('невідома мова оригіналу так і названа', () => {
    expect(originalRow({ ...work, origLang: null }, [], undefined).language).toBe(
      'Мова оригіналу невідома',
    )
  })

  it('поки друзі невідомі, про друзів не каже нічого', () => {
    expect(originalRow(work, [], undefined).friends).toBeUndefined()
    expect(translationRow(translation(), undefined).friends).toBeUndefined()
  })
})
