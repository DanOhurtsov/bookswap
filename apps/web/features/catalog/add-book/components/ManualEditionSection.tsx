'use client'

import { EDITION_FORMAT, type EditionFormat, type EditionTextKind } from '@bookswap/shared'
import { EDITION_FORMAT_LABELS } from '@/app/lib/labels'
import { TextField } from '@/components/Form/FormFields'
import { LanguageSelect } from '@/components/Form/LanguageSelect'
import { TEXT_KIND_LABELS, type ManualFieldName } from '../model/manual-form'
import type { ManualDraft } from '../model/use-manual-draft'

const TEXT_KIND_ORDER: readonly EditionTextKind[] = ['UNKNOWN', 'ORIGINAL', 'TRANSLATION']

/** `''` — the binding is not known. */
const FORMAT_CHOICES: readonly { value: '' | EditionFormat; label: string }[] = [
  { value: '', label: 'Не вказано' },
  ...EDITION_FORMAT.map((format) => ({ value: format, label: EDITION_FORMAT_LABELS[format] })),
]

type ManualEditionSectionProps = {
  draft: ManualDraft
  /** An existing work owns its first publication year: the field is not offered. */
  hasPresetWork: boolean
}

/** «Видання»: the printing in the person's hands — publisher, year, language, binding, translation. */
export function ManualEditionSection({ draft, hasPresetWork }: ManualEditionSectionProps) {
  const { values, errors } = draft

  return (
    <section className="manual-add__card" aria-labelledby="manual-edition-heading">
      <h2 id="manual-edition-heading">Видання</h2>
      <div className="manual-add__pair">
        <ManualText draft={draft} name="publisher" id="manual-publisher" label="Видавництво" />
        <ManualText
          draft={draft}
          name="year"
          id="manual-year"
          label="Рік видання"
          inputMode="numeric"
        />
      </div>
      <div className="manual-add__pair">
        <LanguageSelect
          id="manual-lang"
          label="Мова видання"
          emptyLabel="Не вказано"
          value={values.lang}
          {...(errors.lang === undefined ? {} : { error: errors.lang })}
          onChange={(value) => {
            draft.change('lang', value)
          }}
        />
        <ManualText
          draft={draft}
          name="pageCount"
          id="manual-pages"
          label="Сторінок"
          inputMode="numeric"
        />
      </div>

      <fieldset className="manual-choices">
        <legend>Палітурка</legend>
        {FORMAT_CHOICES.map((choice) => (
          <label key={choice.value} className="manual-choice">
            <input
              type="radio"
              name="manual-format"
              value={choice.value}
              checked={values.format === choice.value}
              onChange={() => {
                draft.change('format', choice.value)
              }}
            />
            <span>{choice.label}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="manual-choices">
        <legend>Це переклад?</legend>
        {TEXT_KIND_ORDER.map((kind) => (
          <label key={kind} className="manual-choice">
            <input
              type="radio"
              name="manual-text-kind"
              value={kind}
              checked={values.textKind === kind}
              onChange={() => {
                draft.change('textKind', kind)
              }}
            />
            <span>{TEXT_KIND_LABELS[kind]}</span>
          </label>
        ))}
      </fieldset>

      {values.textKind === 'TRANSLATION' && <ManualTranslationFields draft={draft} />}

      <details
        className="manual-add__extra"
        open={draft.isExtraOpen}
        onToggle={(event) => {
          draft.setExtraOpen(event.currentTarget.open)
        }}
      >
        <summary>Додатково</summary>
        <div className="manual-add__extra-body">
          <ManualText
            draft={draft}
            name="coverUrl"
            id="manual-cover"
            label="Обкладинка (посилання)"
            type="url"
          />
          {!hasPresetWork && (
            <ManualText
              draft={draft}
              name="firstPubYear"
              id="manual-first-year"
              label="Рік першого видання твору"
              inputMode="numeric"
            />
          )}
        </div>
      </details>
    </section>
  )
}

/**
 * The translation, optional even when «Так — це переклад» is chosen: left empty it creates nothing,
 * started it is checked like any translation (`buildManualTarget`).
 */
function ManualTranslationFields({ draft }: { draft: ManualDraft }) {
  const { values, errors } = draft

  return (
    <div className="manual-add__group" role="group" aria-labelledby="manual-translation-heading">
      <p className="manual-add__group-title" id="manual-translation-heading">
        Переклад <span>— необов’язково</span>
      </p>
      <ManualText draft={draft} name="translator" id="manual-translator" label="Перекладач" />
      <div className="manual-add__pair">
        <LanguageSelect
          id="manual-translation-lang"
          label="Мова перекладу"
          emptyLabel="Така сама, як мова видання"
          value={values.translationLang}
          {...(errors.translationLang === undefined ? {} : { error: errors.translationLang })}
          onChange={(value) => {
            draft.change('translationLang', value)
          }}
        />
        <LanguageSelect
          id="manual-translation-source"
          label="З якої мови перекладено"
          emptyLabel="Не вказано"
          value={values.translationSourceLang}
          {...(errors.translationSourceLang === undefined
            ? {}
            : { error: errors.translationSourceLang })}
          onChange={(value) => {
            draft.change('translationSourceLang', value)
          }}
        />
      </div>
    </div>
  )
}

/** The fields of this section that are free text typed into one input. */
type ManualTextName = Extract<
  ManualFieldName,
  'publisher' | 'year' | 'pageCount' | 'coverUrl' | 'firstPubYear' | 'translator'
>

type ManualTextProps = {
  draft: ManualDraft
  name: ManualTextName
  id: string
  label: string
  inputMode?: 'numeric'
  type?: 'url'
}

function ManualText({ draft, name, id, label, inputMode, type }: ManualTextProps) {
  const error = draft.errors[name]

  return (
    <TextField
      id={id}
      label={label}
      autoComplete="off"
      value={draft.values[name]}
      {...(inputMode === undefined ? {} : { inputMode })}
      {...(type === undefined ? {} : { type })}
      {...(error === undefined ? {} : { error })}
      onChange={(event) => {
        draft.change(name, event.target.value)
      }}
    />
  )
}
