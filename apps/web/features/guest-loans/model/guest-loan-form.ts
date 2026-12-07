import type { FieldErrors } from '@/app/lib/validation'

/** The fields a guest loan's form shows an error under. */
export type GuestLoanFieldErrors = {
  externalBorrowerId?: string
  handedAt?: string
  dueAt?: string
}

/**
 * The schema's errors, said in the form's words and under the field they are about.
 *
 * The shared schema speaks for the API: an empty choice and an empty date come back as zod's own
 * English («Too small…», «Invalid ISO date»), and «не раніше дати передачі» is a rule of the whole
 * body (`form`), which no field shows. Here each lands under its field, in Ukrainian; the rule of
 * the two dates lands under «Повернути до», the date that breaks it.
 */
export function guestLoanFieldErrors(errors: FieldErrors): GuestLoanFieldErrors {
  const dueAt = errors.dueAt === undefined ? errors.form : 'Вкажіть дату повернення'

  return {
    ...(errors.externalBorrowerId === undefined ? {} : { externalBorrowerId: 'Виберіть контакт' }),
    ...(errors.handedAt === undefined ? {} : { handedAt: 'Вкажіть дату передачі' }),
    ...(dueAt === undefined ? {} : { dueAt }),
  }
}

/**
 * «Перевірте 1 поле / 2 поля» (canvas «Підсумок помилок»); `undefined` when nothing needs fixing.
 * The form has three fields, so «полів» (5 and up) never comes.
 */
export function guestLoanErrorSummary(errors: GuestLoanFieldErrors): string | undefined {
  const count = Object.values(errors).filter((message) => message !== undefined).length

  if (count === 0) return undefined

  return `Перевірте ${String(count)} ${count === 1 ? 'поле' : 'поля'}`
}

/** A confirmation request the form has just created, as the owner filled it in. */
export type RequestedGuestLoan = {
  confirmationId: string
  /** The contact's alias at the moment of the request: the owner's own word for the guest. */
  contactAlias: string
  /** `YYYY-MM-DD`, as the form sent them. */
  handedAt: string
  dueAt?: string
}

/**
 * A `YYYY-MM-DD` day in words. In UTC, as the form and the server count days, so no zone moves it;
 * «р.» is held to its year by a no-break space, so a line never starts with it.
 */
const dayInWords = (day: string): string =>
  new Date(`${day}T00:00:00.000Z`)
    .toLocaleDateString('uk-UA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
    .replace(/ р\.$/, '\u00a0р.')

/**
 * Canvas «Позику створено»: what was recorded, in one line — «Книжка» · кому. Віддали …, повернути
 * до … («віддали», as the field says: the owner's word, which the guest has yet to confirm). Seen
 * only by the owner, in the owner's own dialog: the alias never leaves it. The day in words ends
 * with «р.», so the line takes no period of its own.
 */
export function requestedGuestLoanLine(title: string, requested: RequestedGuestLoan): string {
  const handed = `Віддали ${dayInWords(requested.handedAt)}`
  const due = requested.dueAt === undefined ? '' : `, повернути до ${dayInWords(requested.dueAt)}`

  return `«${title}» · ${requested.contactAlias}. ${handed}${due}`
}
