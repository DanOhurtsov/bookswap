'use client'

import { useRef, type FormEvent } from 'react'
import { SearchIcon, XIcon } from 'lucide-react'
import { COPY_STATUS } from '@bookswap/shared'
import { LanguageSelect } from '@/components/Form/LanguageSelect'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { COPY_STATUS_LABELS } from '@/app/lib/labels'
import type { LibraryFilters } from '../model/use-library-filters'

type LibraryFilterFormProps = {
  filters: LibraryFilters
}

type StatusOption = { value: string; label: string }

/**
 * The statuses of the API's `?status=` (§8) — what the address has always carried. The canvas's own
 * list («Є запит», «Прострочено») is not a copy status, and the overdue one has no data behind it.
 */
const STATUS_OPTIONS: StatusOption[] = [
  { value: '', label: 'Будь-який статус' },
  ...COPY_STATUS.map((status) => ({ value: status, label: COPY_STATUS_LABELS[status] })),
]

/**
 * The own shelf's filters (BS-135): the search, the status and the language. Each one is read by the
 * server, so each applies the way it sends one request: the search when it is submitted (Enter, or
 * «×» to clear it), a status or a language as soon as it is picked. The selects show the address, so
 * a narrowed shelf never looks like the whole one; the field shows what is typed.
 */
export function LibraryFilterForm({ filters }: LibraryFilterFormProps) {
  const { applied, query, errors } = filters
  const input = useRef<HTMLInputElement>(null)
  const status = applied.status ?? ''

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    filters.submitSearch()
  }

  return (
    <>
      {/* One text field and no button: Enter submits it (implicit submission). */}
      <form className="shelf-search-form" role="search" onSubmit={handleSubmit} noValidate>
        <div className="shelf-search" data-invalid={errors.q === undefined ? undefined : ''}>
          <SearchIcon aria-hidden="true" className="shelf-search__icon" />
          <label htmlFor="filter-q" className="sr-only">
            Назва або автор
          </label>
          <input
            ref={input}
            id="filter-q"
            type="search"
            className="shelf-search__input"
            placeholder="Назва або автор"
            autoComplete="off"
            enterKeyHint="search"
            value={query}
            aria-invalid={errors.q === undefined ? undefined : true}
            aria-describedby={errors.q === undefined ? undefined : 'filter-q-error'}
            onChange={(event) => {
              filters.setQuery(event.target.value)
            }}
          />
          {/* Also for an emptied field over an applied search: the shelf is still narrowed. */}
          {(query !== '' || applied.q !== undefined) && (
            <button
              type="button"
              data-ui="button"
              className="shelf-search__clear"
              aria-label="Очистити пошук"
              onClick={() => {
                filters.clearSearch()
                input.current?.focus()
              }}
            >
              <XIcon aria-hidden="true" />
            </button>
          )}
        </div>
        {errors.q !== undefined && (
          <p className="shelf-search__error" id="filter-q-error" role="alert">
            {errors.q}
          </p>
        )}
      </form>

      <div className="shelf-select shelf-select--status">
        <label htmlFor="filter-status" className="sr-only">
          Статус
        </label>
        <Select
          value={STATUS_OPTIONS.find((option) => option.value === status) ?? null}
          isItemEqualToValue={(one: StatusOption, other: StatusOption) => one.value === other.value}
          onValueChange={(option: StatusOption | null) => {
            if (option !== null) filters.selectStatus(option.value)
          }}
        >
          <SelectTrigger id="filter-status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="shelf-select shelf-select--lang">
        <LanguageSelect
          id="filter-lang"
          label="Мова"
          emptyLabel="Будь-яка мова"
          value={applied.lang ?? ''}
          {...(errors.lang === undefined ? {} : { error: errors.lang })}
          onChange={(lang) => {
            filters.selectLang(lang)
          }}
        />
      </div>
    </>
  )
}
