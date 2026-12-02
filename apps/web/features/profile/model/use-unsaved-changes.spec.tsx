/** @jest-environment jsdom */

import { act, fireEvent, renderHook, waitFor } from '@testing-library/react'
import { useUnsavedChanges } from './use-unsaved-changes'

function renderGuard(initial: { dirty: boolean; locked?: boolean }) {
  const leave = jest.fn()
  const go = jest.fn()
  const hook = renderHook(({ dirty, locked }) => useUnsavedChanges({ dirty, locked, leave, go }), {
    initialProps: { dirty: initial.dirty, locked: initial.locked ?? false },
  })

  return { ...hook, leave, go }
}

function closeTab(): Event {
  const event = new Event('beforeunload', { cancelable: true })

  window.dispatchEvent(event)

  return event
}

beforeEach(() => {
  // jsdom keeps one history per file: no test starts on a guard another one left.
  window.history.replaceState(null, '')
})

describe('useUnsavedChanges', () => {
  it('без змін «Скасувати» одразу виходить, а закриття вкладки не питає', () => {
    const { result, leave } = renderGuard({ dirty: false })

    act(() => {
      result.current.cancel()
    })

    expect(leave).toHaveBeenCalledTimes(1)
    expect(result.current.confirming).toBe(false)
    expect(closeTab().defaultPrevented).toBe(false)
  })

  it('зі змінами — спершу питає; «Продовжити редагування» лишає у формі, «Скасувати зміни» виходить', async () => {
    const { result, leave } = renderGuard({ dirty: true })

    act(() => {
      result.current.cancel()
    })
    expect(result.current.confirming).toBe(true)
    expect(leave).not.toHaveBeenCalled()

    act(() => {
      result.current.keepEditing()
    })
    expect(result.current.confirming).toBe(false)

    act(() => {
      result.current.cancel()
    })
    act(() => {
      result.current.discard()
    })
    // Once the guard entry has been taken back (see «системне «Назад»» below).
    await waitFor(() => {
      expect(leave).toHaveBeenCalledTimes(1)
    })
  })

  it('Esc — це «Скасувати», а при відкритому питанні — «Продовжити редагування»', () => {
    const { result, leave } = renderGuard({ dirty: true })

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(result.current.confirming).toBe(true)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(result.current.confirming).toBe(false)
    expect(leave).not.toHaveBeenCalled()
  })

  it('Esc, який уже використало спливне вікно, форму не скасовує', () => {
    const { leave } = renderGuard({ dirty: false })
    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })

    event.preventDefault()
    act(() => {
      document.dispatchEvent(event)
    })

    expect(leave).not.toHaveBeenCalled()
  })

  it('зі змінами закриття вкладки отримує попередження браузера', () => {
    const { rerender } = renderGuard({ dirty: true })

    expect(closeTab().defaultPrevented).toBe(true)

    rerender({ dirty: false, locked: false })

    expect(closeTab().defaultPrevented).toBe(false)
  })

  it('поки збереження триває, нічого не виходить', () => {
    const { result, leave } = renderGuard({ dirty: false, locked: true })

    act(() => {
      result.current.cancel()
    })
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(leave).not.toHaveBeenCalled()
  })

  describe('посилання на іншу сторінку', () => {
    function link(href: string, attributes: Record<string, string> = {}): HTMLAnchorElement {
      const anchor = document.createElement('a')

      anchor.href = href
      anchor.textContent = 'Друзі'
      for (const [name, value] of Object.entries(attributes)) anchor.setAttribute(name, value)
      document.body.append(anchor)

      return anchor
    }

    /**
     * A click as the browser sends it; `true` when nothing stopped the default navigation. The
     * navigation itself is then stopped: jsdom would follow `#bio` a moment later, adding a history
     * entry under the next test.
     */
    function click(anchor: HTMLAnchorElement, init: MouseEventInit = {}): boolean {
      // Stays `false` when the click never bubbles up to the window: the form stopped it.
      let followed = false
      const settle = (event: Event) => {
        followed = !event.defaultPrevented
        event.preventDefault()
      }

      window.addEventListener('click', settle)
      act(() => {
        anchor.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }),
        )
      })
      window.removeEventListener('click', settle)

      return followed
    }

    afterEach(() => {
      document.body.replaceChildren()
    })

    it('зі змінами питає «Вийти без збереження?»; «так» веде за посиланням', async () => {
      const { result, go, leave } = renderGuard({ dirty: true })

      expect(click(link('/friends?tab=all'))).toBe(false)
      expect(result.current.question).toEqual({ kind: 'leave', href: '/friends?tab=all' })

      act(() => {
        result.current.discard()
      })

      await waitFor(() => {
        expect(go).toHaveBeenCalledWith('/friends?tab=all')
      })
      expect(leave).not.toHaveBeenCalled()
      expect(result.current.question).toBeNull()
    })

    it('«Продовжити редагування» лишає у формі й нікуди не веде', () => {
      const { result, go } = renderGuard({ dirty: true })

      click(link('/library'))
      act(() => {
        result.current.keepEditing()
      })

      expect(result.current.question).toBeNull()
      expect(go).not.toHaveBeenCalled()
    })

    it('не питає: без змін, під час збереження, нова вкладка, інший сайт, лише якір', () => {
      const clean = renderGuard({ dirty: false })

      expect(click(link('/library'))).toBe(true)
      expect(clean.result.current.question).toBeNull()
      clean.unmount()

      const saving = renderGuard({ dirty: true, locked: true })

      expect(click(link('/library'))).toBe(true)
      saving.unmount()

      const { result } = renderGuard({ dirty: true })

      expect(click(link('/library'), { metaKey: true })).toBe(true)
      expect(click(link('/library', { target: '_blank' }))).toBe(true)
      expect(click(link('https://example.org/'))).toBe(true)
      expect(click(link('#bio'))).toBe(true)
      expect(result.current.question).toBeNull()
    })
  })

  describe('системне «Назад»', () => {
    /** The browser's «Назад», answered by the hook once the `popstate` has arrived. */
    async function pressBack(): Promise<void> {
      const arrived = new Promise((resolve) => {
        window.addEventListener('popstate', resolve, { once: true })
      })

      window.history.back()
      await act(async () => {
        await arrived
      })
    }

    it('без змін не додає запису в історію', () => {
      const before = window.history.length

      renderGuard({ dirty: false })

      expect(window.history.length).toBe(before)
    })

    it('зі змінами питає «Вийти без збереження?» і щоразу знову після «Продовжити редагування»', async () => {
      const { result, rerender, leave, go } = renderGuard({ dirty: false })
      const before = window.history.length

      rerender({ dirty: true, locked: false })
      rerender({ dirty: true, locked: false })
      // One guard, however many renders.
      expect(window.history.length).toBe(before + 1)

      await pressBack()

      expect(result.current.question).toEqual({ kind: 'back' })
      // The guard is back on: the next «Назад» is caught too, and nothing piles up.
      expect(window.history.length).toBe(before + 1)

      act(() => {
        result.current.keepEditing()
      })
      expect(result.current.question).toBeNull()

      await pressBack()

      expect(result.current.question).toEqual({ kind: 'back' })
      expect(window.history.length).toBe(before + 1)
      expect(leave).not.toHaveBeenCalled()
      expect(go).not.toHaveBeenCalled()
    })

    it('«Вийти без збереження» веде через запис форми на сторінку перед нею', async () => {
      const { result, rerender } = renderGuard({ dirty: false })
      const travel = jest.spyOn(window.history, 'go')

      rerender({ dirty: true, locked: false })
      await pressBack()
      act(() => {
        result.current.discard()
      })

      expect(travel).toHaveBeenCalledWith(-2)
      // The page before may be another document: the browser's own warning must not ask again.
      expect(closeTab().defaultPrevented).toBe(false)
      travel.mockRestore()
    })

    it('після збереження вихід спершу забирає свій запис з історії', async () => {
      const { result, rerender, leave } = renderGuard({ dirty: false })
      const before = window.history.length

      rerender({ dirty: true, locked: false })
      rerender({ dirty: false, locked: false })
      act(() => {
        result.current.leave()
      })

      expect(leave).not.toHaveBeenCalled()
      await waitFor(() => {
        expect(leave).toHaveBeenCalledTimes(1)
      })
      expect(window.history.state).toBeNull()
      // The guard is now only ahead of the form's own entry; `replace` in `leave` stands on that one.
      expect(window.history.length).toBe(before + 1)
    })

    it('коли зміни повернули назад, «Назад» іде далі без питання', async () => {
      const { result, rerender } = renderGuard({ dirty: false })
      const back = jest.spyOn(window.history, 'back')

      rerender({ dirty: true, locked: false })
      rerender({ dirty: false, locked: false })
      await pressBack()

      expect(result.current.question).toBeNull()
      // The person's «Назад» and the one that finishes it.
      expect(back).toHaveBeenCalledTimes(2)
      back.mockRestore()
    })
  })
})
