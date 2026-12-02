'use client'

import { SearchIcon, XIcon } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useRef, type FormEvent } from 'react'
import { loadBarcodeScannerPanel } from '@/features/catalog/add-book/index.client'
import type { CatalogTyping } from '../model/use-catalog-typing'

/**
 * The scanner of «Додати книжку», split out of the first chunk the same way: `next/dynamic` keeps it —
 * and its lazy `@zxing/*` import — out until the page is in the browser.
 */
export const CatalogScanner = dynamic(loadBarcodeScannerPanel, { ssr: false })

/** «Сканувати ISBN»: a caption beside the icon from a tablet up, the icon alone on a phone. */
export const SCAN_LABEL = 'Сканувати ISBN'

type CatalogSearchBarProps = {
  typing: CatalogTyping
  error: string | undefined
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClear: () => void
  onScanned: (isbn: string) => void
}

/**
 * The canvas's big search: the field searches while typing (`useCatalogTyping`), Enter at once, ✕
 * empties it and returns to the overview. The scanner sits in the same grid row, so its error spans
 * the row under them.
 */
export function CatalogSearchBar({
  typing,
  error,
  onSubmit,
  onClear,
  onScanned,
}: CatalogSearchBarProps) {
  const field = useRef<HTMLInputElement>(null)

  return (
    <div className="catalog-search">
      <form className="catalog-search__form" role="search" noValidate onSubmit={onSubmit}>
        <div
          className="catalog-search__box"
          data-invalid={error === undefined ? undefined : 'true'}
        >
          <SearchIcon aria-hidden="true" className="catalog-search__icon" />
          <label className="sr-only" htmlFor="catalog-query">
            Назва, автор або ISBN
          </label>
          <input
            ref={field}
            id="catalog-query"
            name="q"
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Назва, автор або ISBN"
            value={typing.draft}
            aria-invalid={error === undefined ? undefined : true}
            aria-describedby={error === undefined ? undefined : 'catalog-query-error'}
            onChange={(event) => {
              typing.setDraft(event.target.value)
            }}
            {...typing.composition}
          />
          {typing.draft !== '' && (
            <button
              type="button"
              className="catalog-search__clear"
              aria-label="Очистити пошук"
              onClick={() => {
                onClear()
                field.current?.focus()
              }}
            >
              <XIcon aria-hidden="true" />
            </button>
          )}
        </div>
      </form>

      <CatalogScanner
        label={SCAN_LABEL}
        className="catalog-button catalog-button--secondary catalog-search__scan"
        onValidIsbn={onScanned}
      />

      {error !== undefined && (
        <p id="catalog-query-error" className="catalog-search__error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
