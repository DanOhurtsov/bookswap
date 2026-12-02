'use client'

import Link from 'next/link'
import { ArchiveIcon, ChevronLeftIcon, EllipsisIcon, PencilIcon, Trash2Icon } from 'lucide-react'
import { ShelfCover } from '@/components/ShelfCover'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { CopyPanel } from '../model/copy-panel'
import type { OwnBookView } from '../model/own-book-view'
import type { Removal } from '../model/use-copy-removal'

/** The way back to the library: «‹ Моя бібліотека / Назва» (the title only where there is room). */
export function OwnBookTrail({ title }: { title: string }) {
  return (
    <nav className="own-book-trail" aria-label="Навігація">
      <Link className="own-book-trail__back" href="/library">
        <ChevronLeftIcon aria-hidden="true" />
        Моя бібліотека
      </Link>
      <span className="own-book-trail__here">
        <span aria-hidden="true">/</span>
        <span aria-current="page">{title}</span>
      </span>
    </nav>
  )
}

type OwnBookHeaderProps = {
  view: OwnBookView
  panel: CopyPanel
  busy: boolean
  onEdit: () => void
  onRemove: (removal: Removal) => void
}

/** Canvas header card: the cover, the state in a word, the book, and what can be done to the copy. */
export function OwnBookHeader({ view, panel, busy, onEdit, onRemove }: OwnBookHeaderProps) {
  return (
    <section className="own-book-card own-book-hero" aria-labelledby="own-book-title">
      <span className="own-book-hero__cover">
        <ShelfCover
          bookId={view.coverBookId}
          url={view.coverUrl}
          title={view.title}
          authors={view.authorNames}
        />
      </span>

      <div className="own-book-hero__text">
        <span className={`own-book-badge own-book-badge--${panel.tone}`}>{panel.badge}</span>
        <div>
          <h1 id="own-book-title" className="own-book-hero__title">
            {view.title}
          </h1>
          <p className="own-book-hero__author">
            {view.authorNames === '' ? 'Автора не вказано' : view.authorNames}
          </p>
          {view.editionLine !== '' && <p className="own-book-hero__edition">{view.editionLine}</p>}
          <Link className="own-book-hero__work" href={view.workHref}>
            Загальна сторінка книги
          </Link>
        </div>
      </div>

      <div className="own-book-hero__actions">
        <button
          type="button"
          data-ui="button"
          className="own-book-button own-book-hero__edit"
          disabled={busy}
          onClick={onEdit}
        >
          <PencilIcon aria-hidden="true" />
          Редагувати
        </button>
        {view.canRemove && <RemoveMenu disabled={busy} onRemove={onRemove} />}
      </div>
    </section>
  )
}

/**
 * «⋯»: what takes the copy off the shelf. Only while it is at home with no loan holding it — the
 * server refuses both otherwise. Archive keeps the loans; delete is for a copy that never had one.
 */
function RemoveMenu({
  disabled,
  onRemove,
}: {
  disabled: boolean
  onRemove: (removal: Removal) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            data-ui="button"
            className="own-book-button own-book-button--icon"
            aria-label="Інші дії з книжкою"
            disabled={disabled}
          />
        }
      >
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Прибрати з полиці</DropdownMenuLabel>
          <DropdownMenuItem
            onClick={() => {
              onRemove('archive')
            }}
          >
            <ArchiveIcon aria-hidden="true" />
            Архівувати
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => {
              onRemove('delete')
            }}
          >
            <Trash2Icon aria-hidden="true" />
            Видалити
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
