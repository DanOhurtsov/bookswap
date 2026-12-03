import type { Edition } from '@bookswap/shared'
import { editionChoice, workSummary } from './edition-refine-view'

const EDITION: Edition = {
  id: 'e-1',
  workId: 'w-1',
  translationId: null,
  publisher: null,
  year: null,
  isbn13: null,
  pageCount: null,
  coverUrl: null,
  format: null,
  textKind: 'UNKNOWN',
  lang: null,
  translator: null,
  revision: 3,
}

describe('workSummary', () => {
  it('the first publication and the original language, each only when known', () => {
    expect(workSummary({ firstPubYear: 1840, origLang: 'uk' })).toBe(
      'Уперше видано 1840 · мова оригіналу — українська',
    )
    expect(workSummary({ firstPubYear: null, origLang: 'uk' })).toBe('мова оригіналу — українська')
    expect(workSummary({ firstPubYear: null, origLang: null })).toBeUndefined()
  })
})

describe('editionChoice', () => {
  it('the publisher and the printing year as the title, everything else known as details', () => {
    expect(
      editionChoice({
        ...EDITION,
        publisher: 'Наука',
        year: 2019,
        lang: 'uk',
        format: 'HARDCOVER',
        pageCount: 336,
        isbn13: '9783161484100',
      }),
    ).toEqual({
      id: 'e-1',
      title: 'Наука, 2019',
      details: 'українська · тверда обкладинка · 336 с. · ISBN 9783161484100',
    })
  })

  it('nothing is guessed: unknown values are absent, and an empty title says so', () => {
    expect(editionChoice(EDITION)).toEqual({
      id: 'e-1',
      title: 'Видавництво й рік не вказані',
      details: undefined,
    })
    expect(editionChoice({ ...EDITION, year: 2001 }).title).toBe('2001')
  })

  it('a translator only for a translation', () => {
    const translated = { ...EDITION, translator: 'Іван Франко' }

    expect(editionChoice({ ...translated, textKind: 'TRANSLATION' }).details).toBe(
      'переклад: Іван Франко',
    )
    expect(editionChoice({ ...translated, textKind: 'ORIGINAL' }).details).toBeUndefined()
  })
})
