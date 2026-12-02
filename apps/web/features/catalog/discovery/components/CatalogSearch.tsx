'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { discoverySearchKeyOf, type CatalogDiscoverySearch } from '@/app/lib/use-catalog'
import { useCatalogAddress } from '../model/use-catalog-address'
import { checkCatalogQuery, useCatalogTyping } from '../model/use-catalog-typing'
import { CatalogFilters } from './CatalogFilters'
import { CatalogOverview } from './CatalogOverview'
import { CatalogResults } from './CatalogResults'
import { CatalogSearchBar } from './CatalogSearchBar'

type CatalogSearchProps = { viewerId: string }

/**
 * The search, the filters and — picked by the address — the overview of the circle (no query) or the
 * results of a query. Everything that decides the list lives in the address; the field holds a draft
 * that typing sends there after a pause, and Enter at once.
 */
export function CatalogSearch({ viewerId }: CatalogSearchProps) {
  const queryClient = useQueryClient()
  const address = useCatalogAddress()
  /** Enter's refusal of a text too short; one too long the field says by itself (`typing.tooLong`). */
  const [shortError, setShortError] = useState<string | undefined>(undefined)
  const typing = useCatalogTyping({
    submitted: address.query,
    onSearch: (q) => {
      setShortError(undefined)
      address.replace({ q })
    },
    onClear: () => {
      setShortError(undefined)
      address.replace({ q: '' })
    },
  })
  const search: CatalogDiscoverySearch = {
    viewerId,
    query: address.query,
    pageSize: address.pageSize,
    scope: address.scope,
    filters: address.filters,
  }
  const isOverview = address.scope === 'CIRCLE' && address.query.trim() === ''
  const newHref = `/catalog/new?q=${encodeURIComponent(address.query)}`

  /** An explicit search: the pending one is dropped, and the same search again is asked from scratch. */
  function searchFor(text: string): void {
    typing.cancel()
    setShortError(undefined)

    if (text === address.query && address.page === 1) {
      void queryClient.resetQueries({ queryKey: discoverySearchKeyOf(search) })
    } else {
      address.push({ q: text })
    }
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    // The Enter that confirms an IME's word is not a search.
    if (typing.isComposing()) return

    const text = typing.normalized

    // The circle browses without text; the legacy `ALL` scope still needs a query.
    if (address.scope === 'CIRCLE' && text === '') {
      searchFor('')
      return
    }

    const check = checkCatalogQuery(text)

    if (!check.ok) {
      typing.cancel()
      // Too long is said already, and goes once the text is fixed; Enter must not leave it behind.
      if (check.reason === 'short') setShortError(check.message)
      return
    }

    searchFor(check.query)
  }

  // A valid ISBN from the scanner is searched at once; the field follows the address.
  const showScanned = (isbn: string) => {
    searchFor(isbn)
  }

  return (
    <>
      <CatalogSearchBar
        typing={typing}
        // A text over the limit is said while it is typed; Enter's own error is for the rest.
        error={typing.tooLong ?? shortError}
        onSubmit={submit}
        onClear={() => {
          typing.setDraft('')
          if (address.query !== '') searchFor('')
        }}
        onScanned={showScanned}
      />

      <CatalogFilters
        scope={address.scope}
        filters={address.filters}
        onScopeChange={(scope) => {
          address.push({ scope })
        }}
        onFiltersChange={(filters) => {
          address.push({ filters })
        }}
      />

      {isOverview ? (
        <CatalogOverview
          search={search}
          address={address}
          newHref={newHref}
          onScanned={showScanned}
        />
      ) : (
        <CatalogResults
          search={search}
          address={address}
          newHref={newHref}
          onScanned={showScanned}
        />
      )}
    </>
  )
}
