'use client'

import Link from 'next/link'
import { CircleAlertIcon, FileTextIcon, ListChecksIcon, ShieldCheckIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { LIBRARY_IMPORT_LIMITS } from '@bookswap/shared'
import { useLibraryImportUpload } from '../model/use-library-import-upload'
import { ImportFailureNotice } from './ImportFailureNotice'
import { ImportFilePicker } from './ImportFilePicker'
import { ImportPageHead } from './ImportPageHead'

const CSV_TEMPLATE_PATH = '/library-import-template.csv'
const XLSX_TEMPLATE_PATH = '/library-import-template.xlsx'

/**
 * Stage 8f-3, extended for `.xlsx` in 8f-4, drawn after canvas «Imports Page upd»: the entry point
 * into an import.
 *
 * Choosing a file — picked or dropped — only remembers it; «Перевірити файл» is what sends it, so a
 * dropped file is never uploaded by accident. The limits are read from the shared constants, never
 * retyped: a second copy here would go stale the first time the contract moves.
 */
export function CsvImportUpload() {
  const upload = useLibraryImportUpload()
  const [file, setFile] = useState<File | null>(null)
  // A problem with the file itself — refused locally or by the server's reader — is shown at the
  // file; anything else (a 429, a lost session) is a notice with its own next step.
  const fileProblem =
    upload.localError ??
    (upload.uploadFailure?.kind === 'file' ? upload.uploadFailure.message : undefined)
  const otherFailure = upload.uploadFailure?.kind === 'file' ? undefined : upload.uploadFailure

  function choose(next: File): void {
    setFile(next)
    upload.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()

    if (file === null) return

    upload.upload(file)
  }

  return (
    <main className="page page--content canvas-theme import-page import-page--upload">
      <ImportPageHead
        step="file"
        title="Імпорт бібліотеки"
        lede="Перенесіть книжки з таблиці CSV або Excel, щоб не додавати кожну вручну."
      />

      <form
        className="import-card import-upload"
        onSubmit={submit}
        noValidate
        aria-busy={upload.isUploading}
      >
        <ImportFilePicker
          file={file}
          isChecking={upload.isUploading}
          isRefused={fileProblem !== undefined}
          onChoose={choose}
        />

        {fileProblem !== undefined && (
          <p className="import-file-error" role="alert">
            <CircleAlertIcon aria-hidden="true" />
            {fileProblem}
          </p>
        )}

        {otherFailure !== undefined && (
          <ImportFailureNotice
            failure={otherFailure}
            onRetry={() => {
              if (file !== null) upload.upload(file)
            }}
          />
        )}

        <div className="import-upload__actions">
          <button
            type="submit"
            data-ui="button"
            className="import-button import-button--primary"
            disabled={file === null || upload.isUploading}
          >
            Перевірити файл
          </button>
        </div>

        <ImportTips />
      </form>
    </main>
  )
}

/** The canvas's three notes under the zone, each about this import as it really works. */
function ImportTips() {
  return (
    <ul className="import-tips">
      <li>
        <FileTextIcon aria-hidden="true" />
        <span>
          <b>Шаблон</b>
          Колонки та їхній порядок — точно як у шаблоні:{' '}
          <Link href={XLSX_TEMPLATE_PATH}>Excel (.xlsx)</Link> або{' '}
          <Link href={CSV_TEMPLATE_PATH}>CSV</Link>. Обовʼязковий лише ISBN-13.
        </span>
      </li>
      <li>
        <ListChecksIcon aria-hidden="true" />
        <span>
          <b>Обмеження</b>
          До {LIBRARY_IMPORT_LIMITS.maxDataRows} рядків і {LIBRARY_IMPORT_LIMITS.maxCopies}{' '}
          примірників разом, у рядку — від {LIBRARY_IMPORT_LIMITS.quantityMin} до{' '}
          {LIBRARY_IMPORT_LIMITS.quantityMax}. CSV — у кодуванні UTF-8, у книзі Excel — один аркуш
          без формул.
        </span>
      </li>
      <li>
        <ShieldCheckIcon aria-hidden="true" />
        <span>
          <b>Нічого не зламається</b>
          Спершу покажемо всі рядки — помилки можна виправити або пропустити. До бібліотеки нічого
          не потрапить, доки ви не підтвердите імпорт.
        </span>
      </li>
    </ul>
  )
}
