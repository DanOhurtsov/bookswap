'use client'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { WISHLIST_SORTS, WISHLIST_SORT_LABELS, type WishlistSort } from '../model/wishlist-view'

type SortOption = { value: WishlistSort; label: string }

const OPTIONS: readonly SortOption[] = WISHLIST_SORTS.map((value) => ({
  value,
  label: WISHLIST_SORT_LABELS[value],
}))

type WishlistSortSelectProps = {
  sort: WishlistSort
  onSort: (sort: WishlistSort) => void
}

/** The shelf's order control (`.shelf-select`), with the wishlist's two orders. */
export function WishlistSortSelect({ sort, onSort }: WishlistSortSelectProps) {
  return (
    <div className="shelf-select shelf-select--sort wishlist-toolbar__sort">
      <label htmlFor="wishlist-sort" className="sr-only">
        Сортування
      </label>
      <Select
        value={OPTIONS.find((option) => option.value === sort) ?? null}
        isItemEqualToValue={(one: SortOption, other: SortOption) => one.value === other.value}
        onValueChange={(option: SortOption | null) => {
          if (option !== null) onSort(option.value)
        }}
      >
        <SelectTrigger id="wishlist-sort">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
