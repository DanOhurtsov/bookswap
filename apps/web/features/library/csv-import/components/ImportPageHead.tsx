import Link from 'next/link'
import { CheckIcon, ChevronLeftIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * The two real stages of an import. The canvas draws three — «Файл», «Колонки», «Перевірка» — but
 * columns are never mapped here: the file follows the template exactly (R4), so there is no step
 * between sending it and reviewing its rows.
 */
const IMPORT_STEPS = [
  { id: 'file', label: 'Файл' },
  { id: 'review', label: 'Перевірка' },
] as const

export type ImportStep = (typeof IMPORT_STEPS)[number]['id']

type ImportPageHeadProps = {
  step: ImportStep
  title: string
  /** Only what is known for certain: the draft's own facts, never a file name the API does not keep. */
  lede?: ReactNode
  /** Beside the title on wide screens, under it on a phone. */
  actions?: ReactNode
}

/** Canvas «Imports Page upd»: the way back to the library, the title and where the import stands. */
export function ImportPageHead({ step, title, lede, actions }: ImportPageHeadProps) {
  return (
    <>
      <nav className="import-trail" aria-label="Навігація">
        <Link className="import-trail__back" href="/library">
          <ChevronLeftIcon aria-hidden="true" />
          Моя бібліотека
        </Link>
        <span className="import-trail__sep" aria-hidden="true">
          /
        </span>
        {step === 'file' ? (
          <span aria-current="page">Імпорт</span>
        ) : (
          <>
            <Link className="import-trail__link" href="/library/imports">
              Імпорт
            </Link>
            <span className="import-trail__sep" aria-hidden="true">
              /
            </span>
            <span aria-current="page">Перевірка</span>
          </>
        )}
      </nav>

      <header className="import-head">
        <div className="import-head__text">
          <h1>{title}</h1>
          {lede !== undefined && <p>{lede}</p>}
        </div>
        {actions}
      </header>

      <ImportSteps step={step} />
    </>
  )
}

/**
 * The numbered steps on a wide screen, «Крок 1 з 2 · Файл» over a bar on a phone. Both are in the
 * document; CSS shows one, and `display: none` takes the other out of the accessibility tree too.
 */
function ImportSteps({ step }: { step: ImportStep }) {
  const current = IMPORT_STEPS.findIndex((candidate) => candidate.id === step)
  const label = IMPORT_STEPS[current]?.label ?? ''

  return (
    <>
      <ol className="import-steps" aria-label="Кроки імпорту">
        {IMPORT_STEPS.map((candidate, index) => (
          <li
            key={candidate.id}
            className={cn(
              'import-steps__step',
              index < current && 'is-done',
              index === current && 'is-current',
            )}
            aria-current={index === current ? 'step' : undefined}
          >
            <span className="import-steps__mark" aria-hidden="true">
              {index < current ? <CheckIcon /> : index + 1}
            </span>
            {candidate.label}
            {index < current && <span className="sr-only"> — готово</span>}
          </li>
        ))}
      </ol>

      <div className="import-steps-compact">
        <p>
          Крок {current + 1} з {IMPORT_STEPS.length} · {label}
        </p>
        <span
          className={cn('import-steps-compact__bar', `import-steps-compact__bar--${step}`)}
          aria-hidden="true"
        />
      </div>
    </>
  )
}
