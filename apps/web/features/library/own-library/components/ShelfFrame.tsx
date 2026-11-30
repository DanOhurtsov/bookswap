'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { LayoutGridIcon, ListIcon } from 'lucide-react'
import type { LibraryView } from '@/app/lib/use-library'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { isLibraryView, type ShelfSort } from '../model/library-address'
import { SORT_LABELS, effectiveSort, sortsFor, type ShelfLayout } from '../model/shelf-view'

/**
 * A tab chosen while the tab row had the focus. Crossing to or from «Чужі в мене» mounts another
 * shelf, and this frame with it, so the focus would drop to the page; the chosen tab takes it back.
 */
let tabFocusedOnMount: LibraryView | null = null

/** The four shelves. «Не вдома», not «У друзів»: the shelf holds the books with guests too. */
const SHELF_TABS: ReadonlyArray<{ value: LibraryView; label: string }> = [
  { value: 'own', label: 'Мої книжки' },
  { value: 'out', label: 'Не вдома' },
  { value: 'borrowed', label: 'Чужі в мене' },
  { value: 'archive', label: 'Архів' },
]

/** What every shelf shares and the screen above it owns: the tab, the order and the layout. */
export type ShelfFrameControls = {
  view: LibraryView
  sort: ShelfSort
  layout: ShelfLayout
  onSelectView: (view: LibraryView) => void
  onSort: (sort: ShelfSort) => void
  onLayout: (layout: ShelfLayout) => void
}

type ShelfFrameProps = {
  controls: ShelfFrameControls
  /** The open tab's badge: only for a shelf that is read and not narrowed by a filter. */
  tabCount: number | undefined
  /** The count above the cards, once the shelf is read. */
  resultLabel: string | undefined
  isLoading: boolean
  /** The own shelf's search and filters, first in the toolbar. */
  filters?: ReactNode
  children: ReactNode
}

/**
 * The canvas's frame of a shelf: the shelf tabs, the toolbar (search and filters where the shelf has
 * them, the order, grid or list), the count, then the open shelf. The badge is on the open tab only:
 * the other shelves are not read until they are opened, and a number that is not known is not drawn.
 */
export function ShelfFrame({
  controls,
  tabCount,
  resultLabel,
  isLoading,
  filters,
  children,
}: ShelfFrameProps) {
  const { view, onSelectView } = controls
  const tabList = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (tabFocusedOnMount !== view) return
    tabFocusedOnMount = null
    tabList.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
  }, [view])

  return (
    <Tabs
      className="shelf-tabs"
      value={view}
      onValueChange={(next) => {
        if (typeof next !== 'string' || !isLibraryView(next)) return
        if (tabList.current?.contains(document.activeElement) === true) tabFocusedOnMount = next
        onSelectView(next)
      }}
    >
      <TabsList
        ref={tabList}
        variant="line"
        aria-label="Розділи полиці"
        className="shelf-tabs__list"
      >
        {SHELF_TABS.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className="shelf-tabs__tab">
            {tab.label}
            {/* Hidden from assistive technology: the tab keeps one name, and the live count above
                the cards already says the number. */}
            {tab.value === view && tabCount !== undefined && (
              <span className="shelf-tabs__count" aria-hidden="true">
                {tabCount}
              </span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>

      <div className="shelf-toolbar">
        {filters}
        <SortSelect controls={controls} />
        <LayoutToggle layout={controls.layout} onLayout={controls.onLayout} />
      </div>

      <p className="shelf-result" aria-live="polite">
        {resultLabel}
      </p>

      <TabsContent value={view} className="shelf-panel" aria-busy={isLoading}>
        {children}
      </TabsContent>
    </Tabs>
  )
}

type SortOption = { value: ShelfSort; label: string }

function SortSelect({ controls }: { controls: ShelfFrameControls }) {
  const options: SortOption[] = sortsFor(controls.view).map((value) => ({
    value,
    label: SORT_LABELS[value],
  }))
  const current = effectiveSort(controls.view, controls.sort)

  return (
    <div className="shelf-select shelf-select--sort">
      <label htmlFor="shelf-sort" className="sr-only">
        Сортування
      </label>
      <Select
        value={options.find((option) => option.value === current) ?? null}
        isItemEqualToValue={(one: SortOption, other: SortOption) => one.value === other.value}
        onValueChange={(option: SortOption | null) => {
          if (option !== null) controls.onSort(option.value)
        }}
      >
        <SelectTrigger id="shelf-sort">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

const LAYOUTS: ReadonlyArray<{ value: ShelfLayout; label: string; icon: typeof ListIcon }> = [
  { value: 'grid', label: 'Сіткою', icon: LayoutGridIcon },
  { value: 'list', label: 'Списком', icon: ListIcon },
]

function LayoutToggle({
  layout,
  onLayout,
}: {
  layout: ShelfLayout
  onLayout: (layout: ShelfLayout) => void
}) {
  return (
    <div className="shelf-layout" role="group" aria-label="Вигляд">
      {LAYOUTS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          data-ui="button"
          className="shelf-layout__button"
          aria-label={label}
          aria-pressed={layout === value}
          onClick={() => {
            onLayout(value)
          }}
        >
          <Icon aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}
