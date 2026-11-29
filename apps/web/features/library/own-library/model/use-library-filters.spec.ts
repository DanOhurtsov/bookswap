/** @jest-environment jsdom */

import { act, renderHook } from '@testing-library/react'
import type { LibraryQueryRequest } from '@bookswap/shared'
import { useLibraryFilters } from './use-library-filters'

function setup(initial: LibraryQueryRequest = {}) {
  const onApply = jest.fn()
  const rendered = renderHook(
    ({ applied }: { applied: LibraryQueryRequest }) => useLibraryFilters({ applied, onApply }),
    { initialProps: { applied: initial } },
  )

  return { ...rendered, onApply }
}

describe('useLibraryFilters', () => {
  it('starts with an empty field when nothing is applied', () => {
    const { result } = setup()

    expect(result.current.query).toBe('')
    expect(result.current.errors).toEqual({})
  })

  it('starts the field from the search the address already holds', () => {
    const { result } = setup({ q: 'Шантарам', status: 'AVAILABLE', lang: 'uk' })

    expect(result.current.query).toBe('Шантарам')
    expect(result.current.applied).toEqual({ q: 'Шантарам', status: 'AVAILABLE', lang: 'uk' })
  })

  it('typing changes only the field and applies nothing', () => {
    const { result, onApply } = setup()

    act(() => {
      result.current.setQuery('Шантарам')
    })

    expect(result.current.query).toBe('Шантарам')
    expect(onApply).not.toHaveBeenCalled()
  })

  describe('Enter', () => {
    it('trims the typed search and applies it with the applied status and language', () => {
      const { result, onApply } = setup({ status: 'AVAILABLE', lang: 'uk' })

      act(() => {
        result.current.setQuery('  Шантарам  ')
      })
      act(() => {
        result.current.submitSearch()
      })

      expect(onApply).toHaveBeenLastCalledWith({ status: 'AVAILABLE', lang: 'uk', q: 'Шантарам' })
      expect(result.current.query).toBe('Шантарам')
    })

    it('an empty or blank field drops the search', () => {
      const { result, onApply } = setup({ q: 'Шантарам', status: 'AVAILABLE' })

      act(() => {
        result.current.setQuery('   ')
      })
      act(() => {
        result.current.submitSearch()
      })

      expect(onApply).toHaveBeenLastCalledWith({ status: 'AVAILABLE' })
    })

    it('one letter is too short: an error on the field, nothing applied; a valid search clears it', () => {
      const { result, onApply } = setup()

      act(() => {
        result.current.setQuery('а')
      })
      act(() => {
        result.current.submitSearch()
      })

      expect(Object.keys(result.current.errors)).toEqual(['q'])
      expect(onApply).not.toHaveBeenCalled()

      act(() => {
        result.current.setQuery('аб')
      })
      act(() => {
        result.current.submitSearch()
      })

      expect(result.current.errors).toEqual({})
      expect(onApply).toHaveBeenLastCalledWith({ q: 'аб' })
    })
  })

  describe('a status or a language', () => {
    it('applies at once with the applied search, not the typed one, and keeps what is typed', () => {
      const { result, onApply } = setup({ q: 'Шантарам' })

      act(() => {
        result.current.setQuery('Тінь вітру')
      })
      act(() => {
        result.current.selectStatus('AVAILABLE')
      })

      expect(onApply).toHaveBeenLastCalledWith({ q: 'Шантарам', status: 'AVAILABLE' })
      expect(result.current.query).toBe('Тінь вітру')

      act(() => {
        result.current.selectLang('uk')
      })

      expect(onApply).toHaveBeenLastCalledWith({ q: 'Шантарам', lang: 'uk' })
      expect(result.current.query).toBe('Тінь вітру')
    })

    it('a one-letter draft does not block either filter, and keeps its own error', () => {
      const { result, onApply } = setup()

      act(() => {
        result.current.setQuery('а')
      })
      act(() => {
        result.current.submitSearch()
      })
      act(() => {
        result.current.selectStatus('AVAILABLE')
      })

      expect(onApply).toHaveBeenLastCalledWith({ status: 'AVAILABLE' })

      act(() => {
        result.current.selectLang('uk')
      })

      expect(onApply).toHaveBeenLastCalledWith({ lang: 'uk' })
      expect(result.current.query).toBe('а')
      expect(Object.keys(result.current.errors)).toEqual(['q'])
    })

    it('«Будь-який» drops that filter only', () => {
      const { result, onApply } = setup({ q: 'Шантарам', status: 'AVAILABLE', lang: 'uk' })

      act(() => {
        result.current.selectStatus('')
      })

      expect(onApply).toHaveBeenLastCalledWith({ q: 'Шантарам', lang: 'uk' })

      act(() => {
        result.current.selectLang('')
      })

      expect(onApply).toHaveBeenLastCalledWith({ q: 'Шантарам', status: 'AVAILABLE' })
    })

    it('an unknown status is refused with an error of its own', () => {
      const { result, onApply } = setup()

      act(() => {
        result.current.selectStatus('NOT_A_STATUS')
      })

      expect(Object.keys(result.current.errors)).toEqual(['status'])
      expect(onApply).not.toHaveBeenCalled()
    })
  })

  it('«×» empties the field and drops the search; the status and the language stay', () => {
    const { result, onApply } = setup({ q: 'Шантарам', status: 'AVAILABLE', lang: 'uk' })

    act(() => {
      result.current.setQuery('а')
    })
    act(() => {
      result.current.submitSearch()
    })
    act(() => {
      result.current.clearSearch()
    })

    expect(onApply).toHaveBeenLastCalledWith({ status: 'AVAILABLE', lang: 'uk' })
    expect(result.current.query).toBe('')
    expect(result.current.errors).toEqual({})
  })

  it('reset empties the field and its error and drops every filter at once, with no search applied too', () => {
    const { result, onApply } = setup({ status: 'AVAILABLE', lang: 'uk' })

    act(() => {
      result.current.setQuery('а')
    })
    act(() => {
      result.current.submitSearch()
    })

    expect(Object.keys(result.current.errors)).toEqual(['q'])

    act(() => {
      result.current.resetFilters()
    })

    expect(onApply).toHaveBeenCalledTimes(1)
    expect(onApply).toHaveBeenLastCalledWith({})
    expect(result.current.query).toBe('')
    expect(result.current.errors).toEqual({})
  })

  it('follows the applied search when it changes under the form, and drops what was typed', () => {
    const { result, rerender } = setup({ q: 'Шантарам' })

    act(() => {
      result.current.setQuery('щось інше')
    })
    rerender({ applied: { q: 'Тінь вітру' } })

    expect(result.current.query).toBe('Тінь вітру')

    rerender({ applied: {} })

    expect(result.current.query).toBe('')
  })

  it('keeps what is typed while only the status or the language changes under it', () => {
    const { result, rerender } = setup({ q: 'Шантарам' })

    act(() => {
      result.current.setQuery('щось інше')
    })
    rerender({ applied: { q: 'Шантарам', status: 'AVAILABLE' } })

    expect(result.current.query).toBe('щось інше')
    expect(result.current.applied.status).toBe('AVAILABLE')
  })
})
