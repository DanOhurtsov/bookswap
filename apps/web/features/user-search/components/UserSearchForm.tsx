'use client'

import { useId, type FormEvent } from 'react'
import { LoaderCircleIcon, SearchIcon } from 'lucide-react'

type UserSearchFormProps = {
  text: string
  loading: boolean
  /** The validation message: shown in place of the hint, and the field is marked invalid. */
  error: string | undefined
  onTextChange: (text: string) => void
  onSubmit: () => void
}

/** The visible label «Ім’я або email», the field, «Знайти» and the hint under them. */
export function UserSearchForm({
  text,
  loading,
  error,
  onTextChange,
  onSubmit,
}: UserSearchFormProps) {
  const fieldId = useId()
  const noteId = useId()

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form
      role="search"
      aria-label="Пошук людей"
      className="user-search__form"
      onSubmit={handleSubmit}
      noValidate
    >
      <label className="user-search__label" htmlFor={fieldId}>
        Ім’я або email
      </label>
      <div className="user-search__field-row">
        <div className="user-search__box">
          <SearchIcon className="user-search__box-icon" aria-hidden="true" />
          <input
            id={fieldId}
            className="user-search__input"
            type="search"
            name="query"
            autoComplete="off"
            placeholder="Наприклад, Олена або olena@mail.com"
            value={text}
            aria-invalid={error !== undefined || undefined}
            aria-describedby={noteId}
            onChange={(event) => onTextChange(event.target.value)}
          />
        </div>
        <button
          type="submit"
          className="user-search__button user-search__button--primary"
          disabled={loading}
          aria-busy={loading || undefined}
        >
          {loading && <LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" />}
          {loading ? 'Шукаємо…' : 'Знайти'}
        </button>
      </div>
      {/* One place under the field: the hint, or what is wrong with the text instead of it. */}
      {error === undefined ? (
        <p id={noteId} className="user-search__hint">
          Щонайменше два символи імені або повна email-адреса.
        </p>
      ) : (
        <p id={noteId} className="user-search__hint user-search__hint--error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
