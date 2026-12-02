'use client'

import {
  CATALOG_DISCOVERY_AVAILABILITY,
  CATALOG_DISCOVERY_TRANSLATION,
  type CatalogDiscoveryScope,
} from '@bookswap/shared'
import {
  AVAILABILITY_LABELS,
  DISCOVERY_LANGUAGES,
  TRANSLATION_LABELS,
  type DiscoveryFilters,
} from '@/app/lib/discovery-filters'
import { SelectField } from '@/components/Form/FormFields'
import { LanguageSelect } from '@/components/Form/LanguageSelect'

const SCOPE_OPTIONS = [
  { value: 'CIRCLE', label: 'Мої та друзів' },
  { value: 'ALL', label: 'Усіх користувачів' },
] as const

type CatalogFiltersProps = {
  scope: CatalogDiscoveryScope
  filters: DiscoveryFilters
  onScopeChange: (scope: CatalogDiscoveryScope) => void
  onFiltersChange: (filters: Partial<DiscoveryFilters>) => void
}

/**
 * Whose books, and — in the circle — the filters as chips: one pressed per group, the row scrolls
 * sideways on a phone. The language keeps its searchable list: ten languages are no row of chips.
 * The legacy «Усіх користувачів» refuses filters, so it shows the friendship rule instead.
 */
export function CatalogFilters({
  scope,
  filters,
  onScopeChange,
  onFiltersChange,
}: CatalogFiltersProps) {
  return (
    <div className="catalog-filters">
      <SelectField
        id="catalog-scope"
        label="Показувати книжки"
        inline
        value={scope}
        options={SCOPE_OPTIONS}
        onValueChange={onScopeChange}
      />

      {scope === 'CIRCLE' ? (
        <div className="catalog-chips">
          <ChipGroup
            label="Доступність"
            values={CATALOG_DISCOVERY_AVAILABILITY}
            labels={AVAILABILITY_LABELS}
            value={filters.availability}
            onPick={(availability) => {
              onFiltersChange({ availability })
            }}
          />
          <ChipGroup
            label="Переклад"
            values={CATALOG_DISCOVERY_TRANSLATION}
            labels={TRANSLATION_LABELS}
            value={filters.translation}
            onPick={(translation) => {
              onFiltersChange({ translation })
            }}
          />
          {/* Only the languages the discovery API accepts (`DISCOVERY_LANGUAGES`), by name. */}
          <LanguageSelect
            id="catalog-language"
            label="Мова"
            inline
            emptyLabel="Будь-яка"
            codes={DISCOVERY_LANGUAGES}
            value={filters.language}
            onChange={(language) => {
              onFiltersChange({ language })
            }}
          />
        </div>
      ) : (
        <p className="catalog-filters__note">
          Книжки інших користувачів видно, якщо їхня бібліотека публічна. Позичати можна після
          додавання власника в друзі.
        </p>
      )}
    </div>
  )
}

type ChipGroupProps<T extends string> = {
  label: string
  values: readonly T[]
  labels: Record<T, string>
  value: T
  onPick: (value: T) => void
}

/** A group of chips, one pressed: the group's name is said first, as the inline fields say theirs. */
function ChipGroup<T extends string>({ label, values, labels, value, onPick }: ChipGroupProps<T>) {
  return (
    <div className="catalog-chips__group" role="group" aria-label={label}>
      <span className="catalog-chips__label" aria-hidden="true">
        {label}
      </span>
      {values.map((option) => (
        <button
          key={option}
          type="button"
          className="catalog-chip"
          aria-pressed={option === value}
          onClick={() => {
            if (option !== value) onPick(option)
          }}
        >
          {labels[option]}
        </button>
      ))}
    </div>
  )
}
