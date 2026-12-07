'use client'

import { FileSpreadsheetIcon, LoaderCircleIcon, UploadIcon } from 'lucide-react'
import { useState, type DragEvent } from 'react'
import { LIBRARY_IMPORT_LIMITS, LIBRARY_IMPORT_XLSX_LIMITS } from '@bookswap/shared'
import { cn } from '@/lib/utils'
import { formatKib } from '../model/import-draft-state'
import { IMPORT_FILE_ACCEPT, formatFileSize } from '../model/import-file'

type ImportFilePickerProps = {
  file: File | null
  /** The chosen file is being checked: nothing can be swapped under the request. */
  isChecking: boolean
  /** The last check refused the file itself, so the zone says so in colour too. */
  isRefused: boolean
  onChoose: (file: File) => void
}

const INPUT_ID = 'import-file'
const HINT_ID = 'import-file-hint'

/**
 * Canvas «Imports Page upd», the drop zone: a file can be dropped on it or picked through it, and
 * both arrive at the same `onChoose` — one way in, so a dropped file meets exactly the checks a
 * picked one does. Nothing is sent from here: the person still presses «Перевірити файл».
 *
 * The input itself is visually hidden and stays the one control a keyboard reaches; the visible
 * «Вибрати файл» is its label, so a click on it opens the same picker.
 */
export function ImportFilePicker({ file, isChecking, isRefused, onChoose }: ImportFilePickerProps) {
  const [isDragging, setDragging] = useState(false)

  function take(files: FileList | null): void {
    const chosen = files?.[0]

    if (chosen !== undefined) onChoose(chosen)
  }

  /**
   * Cancelled for every file drag, a running check included: a file drag the page does not take is
   * the browser's to finish, and it would open the file in place of this page — taking the check
   * in flight with it. While the check runs the zone only says it takes nothing (`none`).
   */
  function allowDrop(event: DragEvent<HTMLDivElement>): void {
    if (!event.dataTransfer.types.includes('Files')) return

    event.preventDefault()
    event.dataTransfer.dropEffect = isChecking ? 'none' : 'copy'
    if (!isChecking) setDragging(true)
  }

  return (
    <div
      className={cn(
        'import-drop',
        file !== null && 'import-drop--chosen',
        isDragging && 'is-dragging',
        isRefused && 'is-refused',
      )}
      onDragEnter={allowDrop}
      onDragOver={allowDrop}
      onDragLeave={(event) => {
        // Moving between the zone's own children fires a leave too; only leaving the zone counts.
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        ) {
          return
        }

        setDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        // Swallowed while a check runs: the chosen file stays, and no second request starts.
        if (isChecking) return

        take(event.dataTransfer.files)
      }}
    >
      <input
        id={INPUT_ID}
        type="file"
        accept={IMPORT_FILE_ACCEPT}
        className="sr-only import-drop__input"
        aria-describedby={HINT_ID}
        disabled={isChecking}
        onChange={(event) => {
          take(event.target.files)
          // Emptied, so choosing the same file again — after fixing it on disk — is a change too.
          event.target.value = ''
        }}
      />

      {file === null ? (
        <EmptyZone isDragging={isDragging} />
      ) : (
        <ChosenFile file={file} isChecking={isChecking} />
      )}

      <p id={HINT_ID} className="import-drop__hint">
        {/* The caps come from the shared contract, never retyped: a second copy of «48 КіБ» would
            go stale the first time the contract moves. Both are named, because a workbook is a
            compressed archive and has a cap of its own. */}
        CSV до {formatKib(LIBRARY_IMPORT_LIMITS.maxBytes)} або Excel (.xlsx) до{' '}
        {formatKib(LIBRARY_IMPORT_XLSX_LIMITS.maxBytes)}
      </p>
    </div>
  )
}

function EmptyZone({ isDragging }: { isDragging: boolean }) {
  return (
    <>
      <span className="import-drop__icon" aria-hidden="true">
        <UploadIcon />
      </span>
      <p className="import-drop__title">
        <span className="import-drop__title-wide">
          {isDragging ? 'Відпустіть файл тут' : 'Перетягніть файл сюди'}
        </span>
        <span className="import-drop__title-narrow">Виберіть файл</span>
      </p>
      <label htmlFor={INPUT_ID} className="import-button import-button--primary import-drop__pick">
        Вибрати файл
      </label>
    </>
  )
}

/** The chosen file by its own name and size — the only facts about it the browser has. */
function ChosenFile({ file, isChecking }: { file: File; isChecking: boolean }) {
  return (
    <div className="import-chosen">
      <span className="import-chosen__icon" aria-hidden="true">
        <FileSpreadsheetIcon />
      </span>
      <span className="import-chosen__text">
        <b>{file.name}</b>
        {/* A live region as soon as a file is chosen, so «Перевіряємо файл…» is announced. */}
        <span className="import-chosen__meta" role="status">
          {isChecking ? (
            <>
              <LoaderCircleIcon aria-hidden="true" className="motion-safe:animate-spin" />
              Перевіряємо файл…
            </>
          ) : (
            formatFileSize(file.size)
          )}
        </span>
      </span>
      <label htmlFor={INPUT_ID} className="import-button import-drop__pick">
        Замінити файл
      </label>
    </div>
  )
}
