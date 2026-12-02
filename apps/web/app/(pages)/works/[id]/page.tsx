'use client'

import { useParams } from 'next/navigation'
import { WorkScreen } from '@/features/catalog/work/index.client'

/**
 * §1.1: reads the route param and composes; the work page lives in `features/catalog/work`.
 *
 * A client page, as before the redesign (legacy, CONVENTIONS §2.2): its specs render it with the
 * router mocked. Moving the param read to a server `params` prop is a separate change.
 */
export default function WorkPage() {
  const parameters = useParams<{ id: string }>()

  return <WorkScreen workId={parameters.id} />
}
