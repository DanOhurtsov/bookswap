'use client'

import type { LibraryImportDraftResponse } from '@bookswap/shared'
import { cn } from '@/lib/utils'
import {
  IMPORT_ROW_FILTERS,
  IMPORT_ROW_FILTER_LABELS,
  countImportRows,
  type ImportRowFilter,
} from '../model/import-draft-state'
import { importStats } from '../model/import-draft-view'

type ImportDraftFiltersProps = {
  draft: LibraryImportDraftResponse
  filter: ImportRowFilter
  onFilterChange: (filter: ImportRowFilter) => void
}

/**
 * Canvas «Imports Page upd»: the three counts over the rows and the chips that filter them.
 *
 * Both read the server's own tally (`counts`), and a card is only a shortcut to its chip — the
 * same four categories the URL keeps in `?rows=`, never a new one. Every number here counts rows;
 * copies are the bar's business under the table.
 */
export function ImportDraftFilters({ draft, filter, onFilterChange }: ImportDraftFiltersProps) {
  return (
    <>
      <div className="import-stats">
        {importStats(draft).map((stat) => (
          <button
            key={stat.filter}
            type="button"
            data-ui="button"
            className={cn('import-stat', `import-stat--${stat.tone}`)}
            onClick={() => {
              onFilterChange(stat.filter)
            }}
          >
            <b>{stat.count}</b>
            <span>{stat.label}</span>
          </button>
        ))}
      </div>

      <div className="import-chips" role="group" aria-label="Фільтр рядків">
        {IMPORT_ROW_FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            data-ui="button"
            className="import-chip"
            aria-pressed={filter === value}
            onClick={() => {
              onFilterChange(value)
            }}
          >
            {IMPORT_ROW_FILTER_LABELS[value]}{' '}
            <span className="import-chip__count">{countImportRows(draft, value)}</span>
          </button>
        ))}
      </div>
    </>
  )
}
