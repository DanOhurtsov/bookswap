'use client'

import Link from 'next/link'
import {
  CalendarIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  HourglassIcon,
  UserIcon,
  type LucideIcon,
} from 'lucide-react'
import type { EventMarker, HistoryEvent, HistoryYear } from '../model/copy-history-events'

/** The canvas's icons: the calendar of a loan in progress, the result of one that ended. */
const MARKER_ICONS: Readonly<Record<EventMarker, LucideIcon>> = {
  current: CalendarIcon,
  overdue: ClockIcon,
  returned: CircleCheckIcon,
  late: ClockIcon,
  lost: CircleAlertIcon,
  waiting: HourglassIcon,
  closed: CircleXIcon,
  guest: UserIcon,
}

/** Canvas `.tl2` inside a card, one per year: the newest year first, the events newest first. */
export function CopyHistoryTimeline({ years }: { years: HistoryYear[] }) {
  return (
    <>
      {years.map((year) => (
        <section
          key={year.key}
          className="copy-history-year"
          aria-labelledby={`copy-history-year-${year.key}`}
        >
          <h2 id={`copy-history-year-${year.key}`} className="copy-history-year__title">
            {year.label}
          </h2>
          <div className="copy-history-card copy-history-year__card">
            <ol className="copy-history-events">
              {year.events.map((event) => (
                <HistoryEventRow key={event.key} event={event} />
              ))}
            </ol>
          </div>
        </section>
      ))}
    </>
  )
}

function HistoryEventRow({ event }: { event: HistoryEvent }) {
  const Icon = MARKER_ICONS[event.marker]

  return (
    <li className="copy-history-event">
      <span className="copy-history-event__marker" data-marker={event.marker} aria-hidden="true">
        <Icon />
      </span>
      <div className="copy-history-event__text">
        <p className="copy-history-event__head">
          {event.href === null ? (
            <span className="copy-history-event__title">{event.title}</span>
          ) : (
            // Two loans of the same reader read the same title: the dates make each link's name its own.
            <Link className="copy-history-event__title" href={event.href}>
              {event.title}
              <span className="sr-only">, {event.dates}</span>
            </Link>
          )}
          <span
            className="copy-history-event__dates"
            aria-hidden={event.href !== null || undefined}
          >
            {event.dates}
          </span>
        </p>
        {event.note !== '' && (
          <p className="copy-history-event__note" data-tone={event.noteTone}>
            {event.note}
          </p>
        )}
      </div>
    </li>
  )
}
