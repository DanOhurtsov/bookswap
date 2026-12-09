'use client'

import { HISTORY_FILTER_LABELS, type HistoryFilter } from '../model/copy-history-events'
import type { HistoryStat } from '../model/copy-history-view'

/** Canvas `.stat` ×3: the number, what it counts and, where it matters, over what. */
export function CopyHistoryStats({ stats }: { stats: HistoryStat[] }) {
  return (
    <ul className="copy-history-stats" aria-label="Підсумок">
      {stats.map((stat) => (
        <li key={stat.key} className="copy-history-stat">
          <b className="copy-history-stat__value">{stat.value}</b>
          <span className="copy-history-stat__label">{stat.label}</span>
          {stat.basis !== null && <span className="copy-history-stat__basis">{stat.basis}</span>}
        </li>
      ))}
    </ul>
  )
}

const FILTERS: readonly HistoryFilter[] = ['all', 'loans']

type CopyHistoryFilterProps = {
  filter: HistoryFilter
  onFilter: (filter: HistoryFilter) => void
}

/** Canvas chips: which events to show. The summary above them counts everything either way. */
export function CopyHistoryFilterChips({ filter, onFilter }: CopyHistoryFilterProps) {
  return (
    <div className="copy-history-chips" role="group" aria-label="Тип подій">
      {FILTERS.map((value) => (
        <button
          key={value}
          type="button"
          data-ui="button"
          className="copy-history-chip"
          aria-pressed={value === filter}
          onClick={() => {
            onFilter(value)
          }}
        >
          {HISTORY_FILTER_LABELS[value]}
        </button>
      ))}
    </div>
  )
}
