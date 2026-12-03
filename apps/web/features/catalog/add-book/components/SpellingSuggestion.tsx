interface SpellingSuggestionProps {
  text: string
  onPick: (text: string) => void
}

/**
 * «Можливо, ви шукали «…»?» під полем пошуку — інформаційна смуга канви з кнопкою «Шукати «…»». Не
 * модальне вікно й не `alert`: підказка нічого не вимагає, лише пропонує інший запит.
 */
export function SpellingSuggestion({ text, onPick }: SpellingSuggestionProps) {
  return (
    <div className="add-search__spelling">
      <p>
        Можливо, ви шукали <b>«{text}»</b>?
      </p>
      <button
        type="button"
        data-ui="button"
        className="manual-button manual-button--secondary"
        onClick={() => {
          onPick(text)
        }}
      >
        Шукати «{text}»
      </button>
    </div>
  )
}
