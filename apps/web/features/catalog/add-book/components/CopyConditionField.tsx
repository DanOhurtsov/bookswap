import { CONDITION, type Condition } from '@bookswap/shared'
import { CONDITION_LABELS } from '@/app/lib/labels'

type CopyConditionFieldProps = {
  /** `''` — the operation on screen was sent without a condition: none is shown chosen. */
  value: Condition | ''
  /** While an add is unresolved nothing new may be chosen: a retry resends the operation as it was. */
  isLocked: boolean
  onChange: (condition: Condition) => void
}

/** «Стан примірника» of the new copy as the canvas's segmented choice: native radios, one per condition. */
export function CopyConditionField({ value, isLocked, onChange }: CopyConditionFieldProps) {
  return (
    <fieldset className="add-choices" disabled={isLocked}>
      <legend>Стан примірника</legend>
      <div className="add-choices__options">
        {CONDITION.map((condition) => (
          <label key={condition} className="add-choice">
            <input
              type="radio"
              name="copy-condition"
              value={condition}
              checked={value === condition}
              onChange={() => {
                onChange(condition)
              }}
            />
            <span>{CONDITION_LABELS[condition]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
