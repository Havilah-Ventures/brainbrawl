import { useId } from 'react';
import styles from './form.module.css';

interface SegmentedProps<T extends string | number> {
  /** Visible label, rendered as the group's legend. */
  label: string;
  options: readonly { value: T; label: string }[];
  /** Null while nothing is chosen yet. */
  value: T | null;
  onChange: (value: T) => void;
}

/**
 * One choice from a few presets (design guide §12). Native radios, so arrow keys and screen
 * readers work without extra code.
 */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: SegmentedProps<T>) {
  const groupId = useId();
  return (
    <fieldset className="grid gap-2 border-0 p-0">
      <legend className={`${styles.sectionLabel} mb-2`}>{label}</legend>
      <div className={styles.segmented}>
        {options.map((option) => (
          <label key={option.value} className={styles.segment}>
            <input
              className={styles.srOnlyInput}
              type="radio"
              name={groupId}
              checked={option.value === value}
              onChange={() => {
                onChange(option.value);
              }}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
