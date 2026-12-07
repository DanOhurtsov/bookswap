import {
  guestLoanErrorSummary,
  guestLoanFieldErrors,
  requestedGuestLoanLine,
} from './guest-loan-form'

describe('guestLoanFieldErrors', () => {
  it('порожній контакт і порожня дата — українською, під своїми полями, а не текстом zod', () => {
    expect(
      guestLoanFieldErrors({
        externalBorrowerId: 'Too small: expected string to have >=1 characters',
        handedAt: 'Invalid ISO date',
      }),
    ).toEqual({ externalBorrowerId: 'Виберіть контакт', handedAt: 'Вкажіть дату передачі' })
  })

  it('правило «не раніше дати передачі» (помилка всього тіла) стає помилкою «Повернути до»', () => {
    expect(
      guestLoanFieldErrors({ form: 'Строк повернення не може бути раніше дати передачі' }),
    ).toEqual({ dueAt: 'Строк повернення не може бути раніше дати передачі' })
  })

  it('некоректна дата повернення має власне повідомлення', () => {
    expect(guestLoanFieldErrors({ dueAt: 'Invalid ISO date' })).toEqual({
      dueAt: 'Вкажіть дату повернення',
    })
  })

  it('без помилок — порожньо; помилка `copyId` (не поле форми) нікуди не потрапляє', () => {
    expect(guestLoanFieldErrors({})).toEqual({})
    expect(guestLoanFieldErrors({ copyId: 'Too small' })).toEqual({})
  })
})

describe('guestLoanErrorSummary', () => {
  it('рахує поля з помилкою: 1 поле, 2 і 3 поля; нічого — коли помилок нема', () => {
    expect(guestLoanErrorSummary({})).toBeUndefined()
    expect(guestLoanErrorSummary({ handedAt: 'x' })).toBe('Перевірте 1 поле')
    expect(guestLoanErrorSummary({ handedAt: 'x', externalBorrowerId: 'y' })).toBe(
      'Перевірте 2 поля',
    )
    expect(guestLoanErrorSummary({ handedAt: 'x', externalBorrowerId: 'y', dueAt: 'z' })).toBe(
      'Перевірте 3 поля',
    )
  })
})

describe('requestedGuestLoanLine', () => {
  it('книжка, контакт і дата передачі словами, без зсуву дня через часовий пояс', () => {
    expect(
      requestedGuestLoanLine('Кобзар', {
        confirmationId: 'conf-1',
        contactAlias: 'Синтетичний Гість',
        handedAt: '2026-12-01',
      }),
    ).toBe('«Кобзар» · Синтетичний Гість. Віддали 1 грудня 2026\u00a0р.')
  })

  it('із датою повернення — додає її', () => {
    expect(
      requestedGuestLoanLine('Кобзар', {
        confirmationId: 'conf-1',
        contactAlias: 'Синтетичний Гість',
        handedAt: '2026-12-01',
        dueAt: '2026-12-31',
      }),
    ).toBe(
      '«Кобзар» · Синтетичний Гість. Віддали 1 грудня 2026\u00a0р., повернути до 31 грудня 2026\u00a0р.',
    )
  })
})
