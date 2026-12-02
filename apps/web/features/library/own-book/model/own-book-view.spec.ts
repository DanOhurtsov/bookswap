import { ownBookFixture } from '../own-book.test-helpers'
import { toOwnBookView } from './own-book-view'

const marta = { id: 'friend-1', displayName: 'Марта', handle: 'marta', avatarUrl: null }

describe('toOwnBookView', () => {
  it('names the book and points at the general page of the work', () => {
    const view = toOwnBookView(ownBookFixture())

    expect(view).toMatchObject({
      title: 'Кобзар',
      authorNames: 'Тарас Шевченко',
      editionLine: 'А-БА-БА-ГА-ЛА-МА-ГА, 2019 · українська · тверда обкладинка',
      workHref: '/works/work-1',
      workId: 'work-1',
      coverBookId: 'edition-1',
      note: 'з автографом',
    })
  })

  it('lists the copy’s facts in the owner’s words and leaves out what the edition does not say', () => {
    const facts = toOwnBookView(ownBookFixture()).facts

    expect(facts).toEqual([
      { label: 'Стан', value: 'Добрий стан' },
      { label: 'Кому показувати', value: 'Друзям' },
      { label: 'Видання', value: 'А-БА-БА-ГА-ЛА-МА-ГА, 2019' },
      { label: 'Обкладинка', value: 'Тверда' },
      { label: 'Мова', value: 'Українська' },
      { label: 'Коли зʼявилася', value: '01.03.2026' },
      { label: 'Додано', value: '01.03.2026' },
    ])
  })

  it('writes the acquisition day as day.month.year without going through a Date', () => {
    const fact = (acquiredAt: string | null) =>
      toOwnBookView(ownBookFixture({ acquiredAt })).facts.find(
        ({ label }) => label === 'Коли зʼявилася',
      )

    expect(fact('2026-08-05')?.value).toBe('05.08.2026')
    expect(fact(null)).toBeUndefined()
  })

  it('keeps an absent note absent', () => {
    expect(toOwnBookView(ownBookFixture({ note: null })).note).toBeNull()
  })

  it('lets the owner switch «Можна попросити» only while the book is at home and free of loans', () => {
    expect(toOwnBookView(ownBookFixture()).availability).toEqual({
      checked: true,
      disabled: false,
      hint: 'Вимкніть, якщо тимчасово не даєте книжку. Друзі й далі бачать її на полиці.',
    })
    expect(toOwnBookView(ownBookFixture({ status: 'UNAVAILABLE' })).availability).toMatchObject({
      checked: false,
      disabled: false,
    })
    expect(
      toOwnBookView(ownBookFixture({ status: 'LENT_OUT', isHome: false, holder: marta }))
        .availability,
    ).toEqual({
      checked: false,
      disabled: true,
      hint: 'Поки книжка не вдома, змінити не можна.',
    })
    expect(toOwnBookView(ownBookFixture({ status: 'RESERVED' })).availability).toMatchObject({
      disabled: true,
      hint: 'Поки є домовленість про передачу, змінити не можна.',
    })
  })

  it('does not promise friends can ask for a book only its owner sees', () => {
    expect(toOwnBookView(ownBookFixture({ visibility: 'PRIVATE' })).availability.hint).toBe(
      'Зараз книжку бачите лише ви, тож попросити її ніхто не може. Кому показувати — у «Редагувати».',
    )
  })

  it('offers archive and delete only for a copy at home that no loan holds', () => {
    expect(toOwnBookView(ownBookFixture()).canRemove).toBe(true)
    expect(toOwnBookView(ownBookFixture({ isHome: false, holder: marta })).canRemove).toBe(false)
    expect(
      toOwnBookView(
        ownBookFixture({
          status: 'RESERVED',
          activeLoan: { id: 'loan-1', status: 'APPROVED', counterpart: marta },
        }),
      ).canRemove,
    ).toBe(false)
  })
})
