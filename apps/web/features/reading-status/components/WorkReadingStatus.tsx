'use client'

import { useId } from 'react'
import { FormStatus } from '@/components/Form/FormStatus'
import { READING_STATUS_LABELS, WAS_BORROWED_LABEL } from '@/app/lib/labels'
import { useReadingStatus } from '../model/use-reading-status'
import { ReadingStatusSegments } from './ReadingStatusSegments'

const HEADING = 'Мій статус читання'

type WorkReadingStatusProps = {
  /** The signed-in viewer: the work page renders this only below its session guard. */
  userId: string
  workId: string
}

/**
 * Stage 10 (10j.2, §0.15): the viewer's OWN reading status on the work page (canvas «Work Page upd»):
 * the three choices as segments. The own-book page keeps `ReadingStatusPanel` and the shelf cards keep
 * `ShelfReadingStatus` — the same `useReadingStatus`, so a save here is seen there without a reload.
 *
 * Nobody else's status is shown here (R-8). Its failures stay inside this section: a status that
 * cannot be loaded or saved must not take the rest of the page down with it.
 *
 * Key it by viewer and work: another account or a merge redirect is another private resource.
 */
export function WorkReadingStatus({ userId, workId }: WorkReadingStatusProps) {
  const { view, retryLoad, save, retrySave } = useReadingStatus({ userId, workId })
  const id = useId()
  const headingId = `${id}-heading`

  return (
    <section className="friends-section reading-status-panel" aria-labelledby={headingId}>
      <div className="reading-status-panel__head">
        <h2 id={headingId}>{HEADING}</h2>
        {view.kind === 'ready' && (
          <span role="status" className="reading-status-panel__note">
            {view.saving !== undefined
              ? 'Зберігаю…'
              : view.saved !== undefined
                ? `Збережено: «${READING_STATUS_LABELS[view.saved]}».`
                : ''}
          </span>
        )}
      </div>

      {view.kind === 'loading' && <p className="status status--pending">Завантажую статус…</p>}

      {view.kind === 'error' && (
        <div role="alert" className="reading-status-panel__failure">
          <p className="status status--error">{view.message}</p>
          <button type="button" onClick={retryLoad}>
            Спробувати ще раз
          </button>
        </div>
      )}

      {view.kind === 'ready' && (
        <>
          <ReadingStatusSegments
            name={id}
            labelledBy={headingId}
            // A choice being saved shows as chosen; a failed one falls back to the confirmed status.
            value={view.saving ?? view.current}
            isBusy={view.saving !== undefined}
            onChange={save}
          />

          <div className="reading-status-panel__foot">
            <p className="form__aside">Статус бачите лише ви.</p>
            {view.wasBorrowed && (
              <span className="reading-status-panel__tag">{WAS_BORROWED_LABEL}</span>
            )}
          </div>

          <FormStatus error={view.saveError} />

          {view.failed !== undefined && (
            <button type="button" onClick={retrySave}>
              Спробувати ще раз
            </button>
          )}
        </>
      )}
    </section>
  )
}
