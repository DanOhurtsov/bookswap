'use client'

import type { HistoryFilter } from '../model/copy-history-events'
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

/**
 * The canvas has a third chip, «Зміни примірника»: changes of the copy itself are in no answer the
 * page reads (the history is its loans, §6.6), so it is not offered.
 */
const FILTERS: readonly { value: HistoryFilter; label: string }[] = [
  { value: 'all', label: 'Усі події' },
  { value: 'loans', label: 'Позики' },
]

type CopyHistoryFilterProps = {
  filter: HistoryFilter
  onFilter: (filter: HistoryFilter) => void
}

/** Canvas chips: which events to show. The summary above them counts everything either way. */
export function CopyHistoryFilterChips({ filter, onFilter }: CopyHistoryFilterProps) {
  return (
    <div className="copy-history-chips" role="group" aria-label="Тип подій">
      {FILTERS.map(({ value, label }) => (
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
          {label}
        </button>
      ))}
    </div>
  )
}
