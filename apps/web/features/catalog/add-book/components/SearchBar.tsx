'use client'

import { SearchIcon } from 'lucide-react'
import dynamic from 'next/dynamic'
import type { FormEvent } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { loadBarcodeScannerPanel } from '../lib/load-barcode-scanner-panel'
import type { AutoSearch } from '../model/use-auto-search'
import { SpellingSuggestion } from './SpellingSuggestion'

/**
 * Bundle-split boundary (§9): `next/dynamic` keeps the scanner panel — and its lazy `@zxing/*` import —
 * out of the initial `/catalog/new` chunk graph. The loader lives in its own module so tests can mock it.
 */
const BarcodeScannerPanel = dynamic(loadBarcodeScannerPanel, { ssr: false })

/** The scan button's caption, which is also its name. */
const SCAN_LABEL = 'Сканувати штрихкод'

type SearchBarProps = {
  /** react-hook-form registration of the `q` field. */
  registration: UseFormRegisterReturn<'q'>
  /** IME composition handlers of the auto-search. */
  composition: AutoSearch['composition']
  error: string | undefined
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  /** Changing it remounts the scanner panel: an explicit search stops a camera that is still running. */
  scannerResetToken: number
  onScanned: (isbn: string) => void
  spellingText: string | undefined
  onPickSpelling: (text: string) => void
}

/**
 * The canvas's search: the field with its icon, «Шукати» and «Сканувати штрихкод» in one row (the scanner
 * sits in the same grid, `display: contents`), the hint and the field's error under them, then the
 * spelling hint. A phone puts the field on a row of its own and the two buttons under it.
 */
export function SearchBar({
  registration,
  composition,
  error,
  onSubmit,
  scannerResetToken,
  onScanned,
  spellingText,
  onPickSpelling,
}: SearchBarProps) {
  const describedBy =
    error === undefined ? 'search-query-hint' : 'search-query-hint search-query-error'

  return (
    <div className="add-search__bar">
      <form className="add-search__form" role="search" noValidate onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="search-query">
          Назва, автор або ISBN
        </label>
        <div className="add-search__box" data-invalid={error === undefined ? undefined : 'true'}>
          <SearchIcon aria-hidden="true" className="add-search__icon" />
          <input
            id="search-query"
            // Not `search`: its native ✕ and Escape would clear the query behind the auto-search's back.
            type="text"
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Назва, автор або ISBN"
            aria-invalid={error === undefined ? undefined : true}
            aria-describedby={describedBy}
            {...registration}
            {...composition}
          />
        </div>
        <button type="submit" data-ui="button" className="manual-button manual-button--primary">
          Шукати
        </button>
      </form>

      <BarcodeScannerPanel
        key={scannerResetToken}
        label={SCAN_LABEL}
        className="manual-button manual-button--secondary add-search__scan"
        onValidIsbn={onScanned}
      />

      <p id="search-query-hint" className="add-search__hint">
        Мінімум два символи. ISBN можна вводити з дефісами чи без.
      </p>
      {error !== undefined && (
        <p id="search-query-error" className="add-search__error" role="alert">
          {error}
        </p>
      )}

      {spellingText !== undefined && (
        <SpellingSuggestion text={spellingText} onPick={onPickSpelling} />
      )}
    </div>
  )
}
