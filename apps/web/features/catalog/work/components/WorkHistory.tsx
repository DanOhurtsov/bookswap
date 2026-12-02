'use client'

import { useId } from 'react'
import { useWorkHistory } from '@/app/lib/use-history'
import { FormStatus } from '@/components/Form/FormStatus'
import { HistoryEntryLine } from '@/components/HistoryEntryLine'

/**
 * §6.6, Stage 10 Q16: «Хто брав цю книжку» — current and past actual handovers (filter 10b). The name
 * promises no reading: the history proves only a handover (R-3), and friends' reading statuses are not
 * shown here and will not be (R-8).
 *
 * The spec calls this more useful than a copy's history — and that is why it is on the work page: «is
 * it worth asking for this book» is asked before a particular volume is chosen. The scope is friends'
 * copies and the viewer's own; others' never get here, and the server filters them by §9.
 *
 * The canvas «Work Page upd» does not draw it; it stands after «У друзів» (PO decision, 02.12.2026).
 */
export function WorkHistory({ workId }: { workId: string }) {
  const headingId = useId()
  const { state } = useWorkHistory(workId)

  return (
    <section className="work-card" aria-labelledby={headingId}>
      <div className="work-card__head">
        <h2 id={headingId}>Хто брав цю книжку</h2>
      </div>

      {state.status === 'loading' && <p className="status status--pending">Завантажую…</p>}

      {state.status === 'error' && <FormStatus error={new Error(state.message)} />}

      {state.status === 'ready' &&
        (state.data.entries.length === 0 ? (
          <p className="work-card__muted">Серед ваших друзів цю книжку ще ніхто не позичав.</p>
        ) : (
          <ul className="copies work-history">
            {state.data.entries.map((item, index) => (
              <HistoryEntryLine
                // An anonymous entry has no `loanId` on purpose (§6.6): two slices of someone else's
                // history would otherwise be glued into one person.
                key={item.entry.names ? item.entry.loanId : `anon-${String(index)}`}
                entry={item.entry}
              />
            ))}
          </ul>
        ))}
    </section>
  )
}
