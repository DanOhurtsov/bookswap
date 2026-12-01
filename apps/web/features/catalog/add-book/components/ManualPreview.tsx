'use client'

import { ShelfCover } from '@/components/ShelfCover'
import type { ManualPreview as ManualPreviewView } from '../model/manual-form-view'

/** One colour for every draft: the drawn cover must not change hue while the title is typed. */
const PREVIEW_COVER_ID = 'manual-add-preview'

type ManualPreviewProps = {
  preview: ManualPreviewView
}

/**
 * «Так книжка виглядатиме» — desktop only, beside the form. It repeats what the fields already say, so it
 * is not a live region: a screen reader hears each value once, in its field.
 */
export function ManualPreview({ preview }: ManualPreviewProps) {
  return (
    <aside className="manual-preview" aria-label="Попередній перегляд">
      <p className="manual-preview__label">Так книжка виглядатиме</p>
      <div className="manual-preview__card">
        <div className="manual-preview__cover">
          <ShelfCover
            bookId={PREVIEW_COVER_ID}
            url={preview.coverUrl}
            title={preview.title}
            authors={preview.authors}
          />
        </div>
        <div className="manual-preview__text">
          <p className="manual-preview__title">{preview.title}</p>
          <p>{preview.authors}</p>
          <p className="manual-preview__details">{preview.details}</p>
        </div>
        <p className="manual-preview__note">
          Каталог BookSwap спільний для всіх, тож перевірте написання.
        </p>
      </div>
    </aside>
  )
}
