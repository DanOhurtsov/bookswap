import type { BookLookupResult } from '@bookswap/shared'
import { isbnAutofillMessage, isbnAutofillOf } from './isbn-autofill'
import { EMPTY_MANUAL_FORM, type ManualFormValues } from './manual-form'

const RECORD: BookLookupResult = {
  title: 'Маруся Чурай',
  authors: ['Ліна Костенко'],
  publishedYear: 2019,
  language: 'uk',
  publisher: 'А-ба-ба-га-ла-ма-га',
  pageCount: 224,
  format: 'HARDCOVER',
  coverUrl: 'https://covers.example/1.jpg',
  source: 'GOOGLE_BOOKS',
  externalId: 'vol-1',
}

function values(over: Partial<ManualFormValues> = {}): ManualFormValues {
  return { ...EMPTY_MANUAL_FORM, isbn: '9786175851124', ...over }
}

describe('«Заповнити за ISBN»', () => {
  it('порожня форма бере все, що знає запис; рік — року видання, не першого видання твору', () => {
    const { patch, filled } = isbnAutofillOf(values(), RECORD, false)

    expect(patch).toEqual({
      title: 'Маруся Чурай',
      authors: ['Ліна Костенко'],
      lang: 'uk',
      publisher: 'А-ба-ба-га-ла-ма-га',
      year: '2019',
      pageCount: '224',
      format: 'HARDCOVER',
      coverUrl: 'https://covers.example/1.jpg',
    })
    expect(filled).toEqual([
      'title',
      'authors',
      'lang',
      'publisher',
      'year',
      'pageCount',
      'format',
      'coverUrl',
    ])
  })

  it('введене людиною не перезаписується; «Це переклад?» запис не чіпає', () => {
    const { patch } = isbnAutofillOf(
      values({ title: 'Моя назва', authors: ['Моя Авторка'], year: '2001', textKind: 'ORIGINAL' }),
      RECORD,
      false,
    )

    expect(patch).not.toHaveProperty('title')
    expect(patch).not.toHaveProperty('authors')
    expect(patch).not.toHaveProperty('year')
    expect(patch).not.toHaveProperty('textKind')
    expect(patch).not.toHaveProperty('firstPubYear')
  })

  it('порожні рядки авторів — не автори: їх замінює запис', () => {
    expect(isbnAutofillOf(values({ authors: ['', ' '] }), RECORD, false).patch.authors).toEqual([
      'Ліна Костенко',
    ])
  })

  it('наявний твір: назва й автори не з форми — запис їх не заповнює', () => {
    const { patch } = isbnAutofillOf(values(), RECORD, true)

    expect(patch).not.toHaveProperty('title')
    expect(patch).not.toHaveProperty('authors')
    expect(patch.publisher).toBe('А-ба-ба-га-ла-ма-га')
  })

  it('невідоме в записі лишається невідомим у формі', () => {
    expect(isbnAutofillOf(values(), { title: 'Лише назва' }, false)).toEqual({
      patch: { title: 'Лише назва' },
      filled: ['title'],
    })
  })

  it('повідомлення називає саме заповнене — або каже, що нового немає', () => {
    expect(isbnAutofillMessage(['title', 'authors', 'publisher'])).toBe(
      'Заповнено за ISBN: назва, автори, видавництво. Перевірте дані.',
    )
    expect(isbnAutofillMessage([])).toBe('Нових даних за цим ISBN немає: знайдене вже є у формі.')
  })
})
