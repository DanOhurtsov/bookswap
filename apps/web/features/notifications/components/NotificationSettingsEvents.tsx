'use client'

import type { NotificationChannels } from '@bookswap/shared'
import { channelStates } from '@/app/lib/notification-preferences'
import {
  channelColumns,
  digestNote,
  eventRows,
  saveBar,
  type EventCell,
  type EventRow,
} from '../model/notification-settings-view'
import type { NotificationSettingsForm } from '../model/use-notification-settings'
import { NotificationSettingsAlert } from './NotificationSettingsAlert'

type EventsProps = {
  channels: NotificationChannels
  form: NotificationSettingsForm
}

/**
 * The canvas card «Про що повідомляти»: the matrix «тип події × канал» (§7.6), then «Зберегти» and
 * «Скасувати зміни». One markup for every width: a table from a tablet up, three chips under each
 * event on a phone — so every event is in the page once, whatever the screen.
 *
 * A failed save is said in the bar, above its buttons: the bar sticks to the screen while the
 * changes are unsaved, so the banner is where the person is, wherever they scrolled. The ticks stay
 * as they were — the form keeps them until a save succeeds or «Скасувати зміни» drops them.
 */
export function NotificationSettingsEvents({ channels, form }: EventsProps) {
  const states = channelStates(channels)
  const busy = form.busy !== undefined
  const rows = eventRows({ matrix: form.matrix, states, busy })
  const saveFailure = form.failure?.action === 'save' ? form.failure.error : undefined
  const bar = saveBar({
    busy,
    saving: form.busy === 'save',
    failed: saveFailure !== undefined,
    changes: form.pending.length,
  })

  return (
    <section className="nst-card" aria-labelledby="nst-events-title">
      <div className="nst-card__head">
        <h2 id="nst-events-title">Про що повідомляти</h2>
        <p>
          Кожен канал вмикається окремо. Вимкнені всюди події не зникають — вони просто нікуди не
          надсилаються й не потрапляють у список на сайті.
        </p>
      </div>

      {/* Its own frame, so a matrix that does not fit scrolls inside it, never the page (BS-133). */}
      <div className="matrix-scroll">
        <div className="nst-events__columns" aria-hidden="true">
          <span>Подія</span>
          {channelColumns(states).map((column) => (
            <span key={column.channel} className="nst-events__column">
              {column.label}
              {column.note !== undefined && <small>{column.note}</small>}
            </span>
          ))}
        </div>

        {rows.map((row) => (
          <EventLine key={row.type} row={row} onToggle={form.toggle} />
        ))}
      </div>

      <p className="nst-events__digest">{digestNote()}</p>

      <div className="nst-actions" data-sticky={bar.sticky}>
        {saveFailure !== undefined && (
          <NotificationSettingsAlert title="Не вдалося зберегти зміни" error={saveFailure} />
        )}
        <div className="nst-actions__buttons">
          <button
            type="button"
            data-ui="button"
            className="library-button library-button--primary"
            disabled={bar.disabled}
            onClick={form.save}
          >
            {bar.label}
          </button>
          <button
            type="button"
            data-ui="button"
            className="library-button"
            disabled={bar.disabled}
            onClick={form.reset}
          >
            Скасувати зміни
          </button>
        </div>
      </div>
    </section>
  )
}

type EventLineProps = {
  row: EventRow
  onToggle: NotificationSettingsForm['toggle']
}

function EventLine({ row, onToggle }: EventLineProps) {
  const titleId = `nst-event-${row.type}`

  return (
    <div className="nst-event" role="group" aria-labelledby={titleId}>
      <div className="nst-event__text">
        <span id={titleId} className="nst-event__title">
          {row.title}
        </span>
        {row.hint !== undefined && <span className="nst-event__hint">{row.hint}</span>}
      </div>

      {row.cells.map((cell) => (
        <Cell
          key={cell.channel}
          cell={cell}
          onToggle={() => {
            onToggle(row.type, cell.channel)
          }}
        />
      ))}
    </div>
  )
}

/**
 * A native checkbox drawn as the canvas chip. Its name is `aria-label` — event and channel — because
 * what a sighted reader takes from the row and the column (or the chip's word on a phone) a screen
 * reader would otherwise announce as «checkbox, not checked», tied to nothing.
 */
function Cell({ cell, onToggle }: { cell: EventCell; onToggle: () => void }) {
  return (
    <label className="nst-cell">
      <input
        type="checkbox"
        checked={cell.checked}
        disabled={cell.disabled}
        aria-label={cell.ariaLabel}
        onChange={onToggle}
      />
      <span className="nst-cell__label" aria-hidden="true">
        {cell.label}
      </span>
    </label>
  )
}
