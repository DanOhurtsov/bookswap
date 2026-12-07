import { Suspense } from 'react'
import { CsvImportDraft, ImportDraftPending } from '@/features/library/csv-import/index.client'

/**
 * §1.1: reads the route param, composes, and leaves the rest — the page frame included — to the
 * feature.
 *
 * `Suspense` because the draft screen keeps its row filter in the URL
 * (`useSearchParams`, §3.8) — the boundary is what lets the page render
 * statically around it instead of opting the whole route into dynamic
 * rendering. Its fallback is the screen's own waiting state, frame and all.
 */
export default async function LibraryImportDraftPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  return (
    <Suspense fallback={<ImportDraftPending />}>
      <CsvImportDraft importId={id} />
    </Suspense>
  )
}
