'use client'

import { READING_STATUS, type ReadingStatus } from '@bookswap/shared'
import { READING_STATUS_LABELS } from '@/app/lib/labels'

type ReadingStatusSegmentsProps = {
  /** Shared by the radios: one group per control. */
  name: string
  /** The id of the visible heading that names the group. */
  labelledBy: string
  /** `null` — nothing set yet: no option is chosen. */
  value: ReadingStatus | null
  /** A save in flight: the group says so, and a second choice is ignored by `useReadingStatus`. */
  isBusy: boolean
  onChange: (status: ReadingStatus) => void
}

/**
 * The reading status on the work and own-book pages (canvas «Work Page upd»): three segments, native
 * radios under the labels — arrow keys move between them, the group is one Tab stop.
 *
 * The radios are never disabled while a save is in flight: a disabled radio drops the keyboard focus to
 * the page. `useReadingStatus.save` already ignores a choice made while another one is being saved.
 */
export function ReadingStatusSegments({
  name,
  labelledBy,
  value,
  isBusy,
  onChange,
}: ReadingStatusSegmentsProps) {
  return (
    <div
      className="reading-segments"
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-busy={isBusy || undefined}
    >
      {READING_STATUS.map((status) => (
        <label key={status} className="reading-segments__option">
          <input
            type="radio"
            name={name}
            value={status}
            checked={value === status}
            onChange={() => {
              onChange(status)
            }}
          />
          <span>{READING_STATUS_LABELS[status]}</span>
        </label>
      ))}
    </div>
  )
}
