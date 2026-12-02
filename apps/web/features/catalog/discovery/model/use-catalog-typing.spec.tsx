/** @jest-environment jsdom */

import { act, renderHook } from '@testing-library/react'
import {
  CATALOG_QUERY_TOO_LONG,
  CATALOG_TYPING_DELAY_MS,
  checkCatalogQuery,
  normalizeCatalogQuery,
  useCatalogTyping,
} from './use-catalog-typing'

function setup(submitted = '') {
  const onSearch = jest.fn()
  const onClear = jest.fn()
  const view = renderHook(
    (props: { submitted: string }) => useCatalogTyping({ ...props, onSearch, onClear }),
    {
      initialProps: { submitted },
    },
  )

  return { ...view, onSearch, onClear }
}

function type(result: { current: ReturnType<typeof useCatalogTyping> }, text: string) {
  act(() => {
    result.current.setDraft(text)
  })
}

function wait(ms: number) {
  act(() => {
    jest.advanceTimersByTime(ms)
  })
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

it('normalizes the query: NFC, one space between words, no edges', () => {
  expect(normalizeCatalogQuery('  Сергій   Жадан ')).toBe('Сергій Жадан')
  expect(normalizeCatalogQuery('Йосип')).toBe('Йосип'.normalize('NFC'))
})

it('searches 300 ms after the last change of the text, once, for the normalized text', () => {
  const { result, onSearch } = setup()

  type(result, 'Жа')
  wait(200)
  type(result, 'Жадан ')
  wait(CATALOG_TYPING_DELAY_MS - 1)
  expect(onSearch).not.toHaveBeenCalled()

  wait(1)
  expect(onSearch).toHaveBeenCalledTimes(1)
  expect(onSearch).toHaveBeenCalledWith('Жадан')
})

it('does nothing below two characters', () => {
  const { result, onSearch, onClear } = setup()

  type(result, 'Ж')
  wait(1000)

  expect(onSearch).not.toHaveBeenCalled()
  expect(onClear).not.toHaveBeenCalled()
})

it('returns to the overview once the field is emptied — after the same pause', () => {
  const { result, onClear } = setup('Жадан')

  type(result, '')
  wait(CATALOG_TYPING_DELAY_MS - 1)
  expect(onClear).not.toHaveBeenCalled()

  wait(1)
  expect(onClear).toHaveBeenCalledTimes(1)
})

it('starts nothing for the search already on screen, whitespace aside', () => {
  const { result, onSearch } = setup('Жадан')

  type(result, ' Жадан  ')
  wait(1000)

  expect(onSearch).not.toHaveBeenCalled()
})

it('waits while an IME composes, and searches the finished word after the pause', () => {
  const { result, onSearch } = setup()

  act(() => {
    result.current.composition.onCompositionStart()
  })
  type(result, 'にほ')
  wait(1000)
  expect(onSearch).not.toHaveBeenCalled()
  expect(result.current.isComposing()).toBe(true)

  type(result, '日本')
  act(() => {
    result.current.composition.onCompositionEnd()
  })
  expect(result.current.isComposing()).toBe(false)
  wait(CATALOG_TYPING_DELAY_MS)

  expect(onSearch).toHaveBeenCalledTimes(1)
  expect(onSearch).toHaveBeenCalledWith('日本')
})

it('drops the pending search when an explicit one takes over', () => {
  const { result, onSearch } = setup()

  type(result, 'Жадан')
  act(() => {
    result.current.cancel()
  })
  wait(1000)

  expect(onSearch).not.toHaveBeenCalled()
})

it('follows an address it did not write (Back, a link, the scanner), and keeps what it typed itself', () => {
  const { result, rerender } = setup('Жадан')

  rerender({ submitted: '9789660394599' })
  expect(result.current.draft).toBe('9789660394599')

  type(result, 'Тигролови ')
  rerender({ submitted: 'Тигролови' })
  expect(result.current.draft).toBe('Тигролови ')

  rerender({ submitted: '' })
  expect(result.current.draft).toBe('')
})

describe('a text over the 200 characters the API accepts', () => {
  const limit = 'ж'.repeat(200)
  const over = 'ж'.repeat(201)

  it('is one check for Enter and typing: short, long, or the query to search', () => {
    expect(checkCatalogQuery('Ж')).toEqual({
      ok: false,
      reason: 'short',
      message: 'Мінімум два символи',
    })
    expect(checkCatalogQuery(over)).toEqual({
      ok: false,
      reason: 'long',
      message: 'Запит задовгий: не більше 200 символів.',
    })
    expect(checkCatalogQuery(limit)).toEqual({ ok: true, query: limit })
  })

  it('pasted: said at once, the text kept, nothing searched; fixed to 200: the error goes, the search runs after the pause', () => {
    const { result, onSearch, onClear } = setup('Жадан')

    type(result, over)
    expect(result.current.tooLong).toBe(CATALOG_QUERY_TOO_LONG)
    expect(result.current.draft).toBe(over)
    wait(1000)
    expect(onSearch).not.toHaveBeenCalled()
    expect(onClear).not.toHaveBeenCalled()

    type(result, limit)
    expect(result.current.tooLong).toBeUndefined()
    wait(CATALOG_TYPING_DELAY_MS - 1)
    expect(onSearch).not.toHaveBeenCalled()

    wait(1)
    expect(onSearch).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledWith(limit)
  })

  it('drops the search still pending for the text before it', () => {
    const { result, onSearch } = setup()

    type(result, 'Жадан')
    wait(CATALOG_TYPING_DELAY_MS - 100)
    type(result, over)
    wait(1000)

    expect(onSearch).not.toHaveBeenCalled()
  })

  it('is measured normalized: spaces around and between the words do not count', () => {
    const { result, onSearch } = setup()
    const padded = `   ${'ж'.repeat(100)}     ${'ж'.repeat(99)}   `

    type(result, padded)
    expect(padded.length).toBeGreaterThan(200)
    expect(result.current.tooLong).toBeUndefined()
    wait(CATALOG_TYPING_DELAY_MS)

    expect(onSearch).toHaveBeenCalledWith(`${'ж'.repeat(100)} ${'ж'.repeat(99)}`)
  })

  it('waits for an IME like any other text, and is said once the word is composed', () => {
    const { result, onSearch } = setup()

    act(() => {
      result.current.composition.onCompositionStart()
    })
    type(result, over)
    act(() => {
      result.current.composition.onCompositionEnd()
    })
    wait(1000)

    expect(result.current.tooLong).toBe(CATALOG_QUERY_TOO_LONG)
    expect(onSearch).not.toHaveBeenCalled()
  })
})
