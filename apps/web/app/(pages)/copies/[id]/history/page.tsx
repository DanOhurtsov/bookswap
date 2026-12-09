import { CopyHistoryScreen } from '@/features/copy-history/index.client'

/** §1.1 and §2.2: reads the route param and composes; the screen, a client component, reads and draws. */
export default async function CopyHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  return <CopyHistoryScreen copyId={id} />
}
