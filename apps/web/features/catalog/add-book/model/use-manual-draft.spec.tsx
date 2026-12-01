/** @jest-environment jsdom */

import { act, renderHook } from '@testing-library/react'
import { EMPTY_MANUAL_FORM, type ManualFormValues } from './manual-form'
import { useManualDraft } from './use-manual-draft'

/**
 * The manual draft with plain fields: errors show only after the first «Додати до бібліотеки» and then
 * follow every change; a failed submit opens «Додатково» around its own error and focuses the summary.
 */
const INITIAL: ManualFormValues = {
  ...EMPTY_MANUAL_FORM,
  title: 'Кобзар',
  authors: ['Тарас Шевченко'],
}

function renderDraft(initial: ManualFormValues = INITIAL, presetWorkId?: string) {
  return renderHook(() => useManualDraft(initial, presetWorkId))
}

it('до першої спроби додати помилок не видно, хоч поле й невалідне', () => {
  const { result } = renderDraft({ ...INITIAL, title: '' })

  act(() => {
    result.current.change('year', '20x0')
  })

  expect(result.current.values.year).toBe('20x0')
  expect(result.current.errors).toEqual({})
})

it('успішне додавання повертає ціль з усього введеного', () => {
  const { result } = renderDraft()

  act(() => {
    result.current.change('publisher', 'Наука')
  })

  let target: ReturnType<typeof result.current.submit>

  act(() => {
    target = result.current.submit()
  })

  expect(target).toMatchObject({ work: { title: 'Кобзар' }, edition: { publisher: 'Наука' } })
  expect(result.current.errors).toEqual({})
})

it('невдале додавання показує помилки й відкриває «Додатково» лише навколо його власної помилки', () => {
  const { result } = renderDraft({ ...INITIAL, title: '' })

  let target: ReturnType<typeof result.current.submit>

  act(() => {
    target = result.current.submit()
  })

  expect(target).toBeUndefined()
  expect(result.current.errors).toEqual({ title: 'Вкажіть назву' })
  expect(result.current.isExtraOpen).toBe(false)

  act(() => {
    result.current.change('firstPubYear', 'x')
  })
  act(() => {
    result.current.submit()
  })

  expect(result.current.isExtraOpen).toBe(true)
})

it('після спроби помилки оновлюються під час набору: виправлене зникає, нове з’являється', () => {
  const { result } = renderDraft({ ...INITIAL, title: '' })

  act(() => {
    result.current.submit()
  })
  act(() => {
    result.current.change('title', 'Кобзар')
  })

  expect(result.current.errors).toEqual({})

  act(() => {
    result.current.change('year', '20x0')
  })

  expect(result.current.errors).toEqual({ year: 'Потрібне ціле число' })
})

it('невдале додавання переводить фокус на підсумок — і вперше, і повторно', () => {
  const summary = document.createElement('div')

  summary.tabIndex = -1
  document.body.append(summary)

  const { result } = renderDraft({ ...INITIAL, title: '' })

  act(() => {
    result.current.registerSummary(summary)
    result.current.submit()
  })

  expect(document.activeElement).toBe(summary)

  act(() => {
    summary.blur()
    result.current.submit()
  })

  expect(document.activeElement).toBe(summary)
  summary.remove()
})

it('«Заповнити»: кілька полів одним кроком, решта чернетки лишається', () => {
  const { result } = renderDraft()

  act(() => {
    result.current.fill({ publisher: 'Наука', year: '2019' })
  })

  expect(result.current.values).toEqual({ ...INITIAL, publisher: 'Наука', year: '2019' })
})

it('з наявним твором назва не потрібна', () => {
  const { result } = renderDraft({ ...EMPTY_MANUAL_FORM }, 'work-1')

  let target: ReturnType<typeof result.current.submit>

  act(() => {
    target = result.current.submit()
  })

  expect(target).toMatchObject({ work: { workId: 'work-1' } })
})
