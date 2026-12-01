import { EDITION_FORMAT_LABELS } from '@/app/lib/labels'
import type { ManualFieldErrors, ManualFieldName, ManualFormValues } from './manual-form'

/** The fields under «Додатково», collapsed until wanted — or until one of them has an error. */
const EXTRA_FIELDS: readonly ManualFieldName[] = ['coverUrl', 'firstPubYear']

/** How many fields need fixing: the form-level error (`form`) belongs to no field. */
export function manualErrorCount(errors: ManualFieldErrors): number {
  return Object.entries(errors).filter(([key, message]) => key !== 'form' && message !== undefined)
    .length
}

/** «Перевірте 1 поле / 3 поля / 5 полів» — the Ukrainian plural of the count. */
export function manualErrorSummary(count: number): string {
  const lastTwo = count % 100
  const last = count % 10
  const noun =
    last === 1 && lastTwo !== 11
      ? 'поле'
      : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)
        ? 'поля'
        : 'полів'

  return `Перевірте ${String(count)} ${noun}`
}

/** A failed «Додати до бібліотеки» opens «Додатково» when an error would otherwise hide inside it. */
export function manualExtraHasError(errors: ManualFieldErrors): boolean {
  return EXTRA_FIELDS.some((name) => errors[name] !== undefined)
}

export interface ManualPreview {
  title: string
  authors: string
  /** Publisher, edition year and binding, as far as they are known. */
  details: string
  coverUrl: string | null
}

const clean = (value: string): string => value.trim()

/** An existing work the form adds an edition of: its title and authors come from the catalog. */
export interface ManualPresetWork {
  title: string
  authors: readonly string[]
}

/**
 * «Так книжка виглядатиме» beside the desktop form: what the draft says right now. An existing work's
 * title and authors come from the catalog, not from the draft.
 */
export function manualPreviewOf(
  values: ManualFormValues,
  preset?: ManualPresetWork,
): ManualPreview {
  const title = preset === undefined ? clean(values.title) : preset.title
  // Blank rows are not authors: `buildManualTarget` drops them too.
  const authors = (preset === undefined ? values.authors : preset.authors)
    .map(clean)
    .filter((name) => name !== '')
  const details = [
    clean(values.publisher),
    clean(values.year),
    values.format === '' ? '' : EDITION_FORMAT_LABELS[values.format],
  ].filter((part) => part !== '')
  const coverUrl = clean(values.coverUrl)

  return {
    title: title === '' ? 'Назва книжки' : title,
    authors: authors.length === 0 ? 'Автор' : authors.join(', '),
    details: details.length === 0 ? 'Видавництво, рік' : details.join(', '),
    coverUrl: coverUrl === '' ? null : coverUrl,
  }
}
