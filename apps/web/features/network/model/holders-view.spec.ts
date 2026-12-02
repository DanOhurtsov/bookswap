import type { Edition, NetworkCopy, WorkHolderGroup } from '@bookswap/shared'
import { friendsByEdition, friendsByText, toHoldersView } from './holders-view'

const olena = { id: 'f-1', displayName: 'Олена', handle: 'olena', avatarUrl: null }
const taras = { id: 'f-2', displayName: 'Тарас', handle: 'taras', avatarUrl: null }

function copyOf(id: string, over: Partial<NetworkCopy> = {}): NetworkCopy {
  return {
    id,
    editionId: 'e-1',
    translationId: null,
    status: 'AVAILABLE',
    expectedReturnAt: null,
    canRequest: true,
    ...over,
  }
}

function edition(id: string, publisher: string | null, year: number | null): Edition {
  return {
    id,
    workId: 'w-1',
    translationId: null,
    textKind: 'ORIGINAL',
    publisher,
    year,
    isbn13: null,
    pageCount: null,
    coverUrl: null,
    format: null,
    lang: 'uk',
    translator: null,
    revision: 1,
  }
}

const original: WorkHolderGroup = {
  translationId: null,
  textKind: 'ORIGINAL',
  language: 'uk',
  translator: null,
  owners: [
    { owner: olena, relation: 'FRIEND', availableCopies: 1, copies: [copyOf('c-1')] },
    {
      owner: taras,
      relation: 'FRIEND',
      availableCopies: 0,
      copies: [copyOf('c-2', { status: 'LENT_OUT', expectedReturnAt: '2026-11-20' })],
    },
  ],
}

const english: WorkHolderGroup = {
  translationId: 't-en',
  textKind: 'TRANSLATION',
  language: 'en',
  translator: 'Reilly Costigan-Humes',
  owners: [
    {
      owner: olena,
      relation: 'FRIEND',
      availableCopies: 0,
      copies: [copyOf('c-3', { editionId: 'e-9', translationId: 't-en', status: 'UNAVAILABLE' })],
    },
  ],
}

const unknownText: WorkHolderGroup = {
  translationId: null,
  textKind: 'UNKNOWN',
  language: null,
  translator: null,
  owners: [
    {
      owner: taras,
      relation: 'FRIEND',
      availableCopies: 1,
      copies: [copyOf('c-4', { editionId: 'e-8' })],
    },
  ],
}

describe('toHoldersView', () => {
  it('один рядок на друга, хоч би в скількох перекладах були його примірники', () => {
    const view = toHoldersView([original, english], [edition('e-1', 'Meridian Czernowitz', 2017)])

    expect(view.rows.map((row) => row.owner.displayName)).toEqual(['Олена', 'Тарас'])
    expect(view.rows[0]?.copies.map((copy) => copy.copy.id)).toEqual(['c-1', 'c-3'])
  })

  it('статус словами: вдома, зайнята до короткої дати, тимчасово не дає', () => {
    const view = toHoldersView([original, english], [])

    expect(view.rows[0]?.copies.map(({ status, tone }) => [status, tone])).toEqual([
      ['Вдома', 'home'],
      ['Тимчасово не даю', 'off'],
    ])
    expect(view.rows[1]?.copies[0]).toMatchObject({ status: 'Зайнята до 20.11.26', tone: 'busy' })
  })

  it('зайнята без дати називає статус, а не вигадує дату', () => {
    const view = toHoldersView(
      [
        {
          ...original,
          owners: [{ ...original.owners[1]!, copies: [copyOf('c-2', { status: 'RESERVED' })] }],
        },
      ],
      [],
    )

    expect(view.rows[0]?.copies[0]?.status).toBe('Домовлено про передачу')
  })

  it('видання — «видавець, рік»; невідоме видання називає текст групи, не вигадуючи оригіналу', () => {
    const view = toHoldersView(
      [original, english, unknownText],
      [edition('e-1', 'Meridian Czernowitz', 2017), edition('e-9', null, null)],
    )

    expect(view.rows[0]?.copies.map((copy) => copy.edition)).toEqual([
      'Meridian Czernowitz, 2017',
      'англійська, Reilly Costigan-Humes',
    ])
    expect(view.rows[1]?.copies.map((copy) => copy.edition)).toEqual([
      'Meridian Czernowitz, 2017',
      'Оригінал чи переклад — невідомо',
    ])
  })

  it('підсумок рахує людей, а не примірники, і вільних серед них', () => {
    expect(toHoldersView([original, english], []).summary).toBe('Є в 2 друзів · вільна в 1')
    expect(toHoldersView([english], []).summary).toBe('Є в 1 друга · вільна в 0')
    expect(toHoldersView([], []).summary).toBe('')
  })
})

describe('лічильники «У друзів» для видань і текстів', () => {
  it('видання: різні друзі з примірником цього видання', () => {
    const counts = friendsByEdition([original, english])

    expect(counts.get('e-1')).toBe(2)
    expect(counts.get('e-9')).toBe(1)
    expect(counts.get('e-404')).toBeUndefined()
  })

  it('текст: оригінал і переклад окремо; невідомий текст не рахується як оригінал', () => {
    expect(friendsByText([original, english, unknownText])).toEqual({
      original: 2,
      translations: new Map([['t-en', 1]]),
    })
    expect(friendsByText([]).original).toBe(0)
  })
})
