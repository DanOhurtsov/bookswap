'use client'

export { AddBookScreen } from './components/AddBookScreen'
/** BS-79: the work page's «Це моє видання» starts from the same preference with the same fallback. */
export { initialCopyVisibility } from './model/copy-visibility'

/**
 * Search-result components shared with the catalog discovery page. Discovery
 * shows available user copies; the add-book wizard also searches metadata and
 * external providers. They share presentation and paging where appropriate.
 */
/** The ISBN scanner, loaded on demand: `/catalog` searches what it reads, as the wizard does. */
export { loadBarcodeScannerPanel } from './lib/load-barcode-scanner-panel'
export { ExternalResultCard } from './components/ExternalResultCard'
export { ExternalSearchStatus } from './components/ExternalSearchStatus'
export { LocalResultCard } from './components/LocalResultCard'
export { ResultCardGrid } from './components/ResultCardShell'
export { SearchPagination } from './components/SearchPagination'
export { SearchResultsList, type LocalCardActions } from './components/SearchResultsList'
export { type ExternalSearchState } from './model/external-search-state'
export { searchPageView } from './model/search-page-view'
export { buildUnifiedResults, type LocalCandidate } from './model/unified-results'
