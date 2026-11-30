/** @jest-environment jsdom */

import { renderHook } from '@testing-library/react'
import type { VisibleLibraryResponse } from '@bookswap/shared'
import type { ResourceState } from '@/app/lib/resource-state'
import { useFriendShelf } from './use-friend-shelf'

jest.mock('@/app/lib/use-library', () => ({ useFriendLibrary: jest.fn() }))

const { useFriendLibrary } = jest.requireMock<{ useFriendLibrary: jest.Mock }>(
  '@/app/lib/use-library',
)

const SHELF = {
  owner: { id: 'user-2', displayName: 'Марта', handle: 'marta', avatarUrl: null },
  groups: [],
} as VisibleLibraryResponse

function serveState(state: ResourceState<VisibleLibraryResponse>): void {
  useFriendLibrary.mockReturnValue({ state, reload: jest.fn() })
}

describe('useFriendShelf', () => {
  it('keeps the shelf on screen while it is read again, and under a failure that may pass', () => {
    serveState({ status: 'ready', data: SHELF })

    const { result, rerender } = renderHook(() => useFriendShelf('user-2'))

    serveState({ status: 'loading' })
    rerender()
    expect(result.current.shelf).toBe(SHELF)

    serveState({ status: 'error', message: 'Немає звʼязку' })
    rerender()
    expect(result.current.shelf).toBe(SHELF)
    expect(result.current.backgroundErrorMessage).toBe('Немає звʼязку')
  })

  it.each([403, 404])(
    'drops the remembered shelf when a re-read answers %i: what the viewer may no longer see',
    (httpStatus) => {
      serveState({ status: 'ready', data: SHELF })

      const { result, rerender } = renderHook(() => useFriendShelf('user-2'))

      serveState({ status: 'error', message: 'Ця бібліотека недоступна', httpStatus })
      rerender()

      expect(result.current.shelf).toBeUndefined()
      expect(result.current.backgroundErrorMessage).toBeUndefined()
    },
  )
})
