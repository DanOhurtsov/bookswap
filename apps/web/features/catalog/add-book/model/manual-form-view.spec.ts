import { EMPTY_MANUAL_FORM, type ManualFormValues } from './manual-form'
import {
  manualErrorCount,
  manualErrorSummary,
  manualExtraHasError,
  manualPreviewOf,
} from './manual-form-view'

function values(over: Partial<ManualFormValues> = {}): ManualFormValues {
  return { ...EMPTY_MANUAL_FORM, ...over }
}

describe('підсумок помилок', () => {
  it('рахує лише поля: помилка рівня форми не є полем', () => {
    expect(manualErrorCount({ title: 'x', isbn: 'y', form: 'z' })).toBe(2)
    expect(manualErrorCount({ title: undefined })).toBe(0)
  })

  it('українська множина: поле, поля, полів', () => {
    expect(manualErrorSummary(1)).toBe('Перевірте 1 поле')
    expect(manualErrorSummary(2)).toBe('Перевірте 2 поля')
    expect(manualErrorSummary(4)).toBe('Перевірте 4 поля')
    expect(manualErrorSummary(5)).toBe('Перевірте 5 полів')
    expect(manualErrorSummary(11)).toBe('Перевірте 11 полів')
    expect(manualErrorSummary(12)).toBe('Перевірте 12 полів')
    expect(manualErrorSummary(21)).toBe('Перевірте 21 поле')
    expect(manualErrorSummary(22)).toBe('Перевірте 22 поля')
  })

  it('«Додатково» відкривається лише для власних полів', () => {
    expect(manualExtraHasError({ coverUrl: 'x' })).toBe(true)
    expect(manualExtraHasError({ firstPubYear: 'x' })).toBe(true)
    expect(manualExtraHasError({ title: 'x', year: 'y', form: 'z' })).toBe(false)
  })
})

describe('попередній перегляд', () => {
  it('порожня форма: що буде в кожному рядку', () => {
    expect(manualPreviewOf(values())).toEqual({
      title: 'Назва книжки',
      authors: 'Автор',
      details: 'Видавництво, рік',
      coverUrl: null,
    })
  })

  it('заповнена: назва, автори без порожніх рядків, видавництво, рік і палітурка', () => {
    expect(
      manualPreviewOf(
        values({
          title: ' Маруся Чурай ',
          authors: ['Ліна Костенко', ' ', 'Друга Особа'],
          publisher: 'А-ба-ба-га-ла-ма-га',
          year: '2019',
          format: 'HARDCOVER',
          coverUrl: ' https://example.com/c.jpg ',
        }),
      ),
    ).toEqual({
      title: 'Маруся Чурай',
      authors: 'Ліна Костенко, Друга Особа',
      details: 'А-ба-ба-га-ла-ма-га, 2019, тверда',
      coverUrl: 'https://example.com/c.jpg',
    })
  })

  it('наявний твір: назва й автори з каталогу, не з чернетки', () => {
    const preview = manualPreviewOf(values({ title: 'Інше', authors: ['Хтось'] }), {
      title: 'Кобзар',
      authors: ['Тарас Шевченко'],
    })

    expect(preview).toMatchObject({ title: 'Кобзар', authors: 'Тарас Шевченко' })
  })
})
