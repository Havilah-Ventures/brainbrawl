'use client';

import { ROOM_CODE_LENGTH, normaliseRoomCodeInput } from '@brainbrawl/contracts';
import { useId } from 'react';
import formStyles from '@/components/ui/form.module.css';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import styles from './entry.module.css';

interface CodeFieldProps {
  value: string;
  onChange: (code: string) => void;
  /** Called once the sixth character is typed. */
  onComplete: (code: string) => void;
  invalid: boolean;
  /** Id of the message that describes the field. */
  describedBy: string;
}

/**
 * The room code (design guide §13.2): one real input, so typing, pasting and screen readers all
 * just work, drawn as six cells. Upper-cases, and drops spaces and look-alikes as you type.
 */
export function CodeField({ value, onChange, onComplete, invalid, describedBy }: CodeFieldProps) {
  const id = useId();
  const cells = Array.from({ length: ROOM_CODE_LENGTH }, (_, position) => ({
    position,
    char: value[position] ?? '',
  }));
  return (
    <div className={formStyles.field}>
      <label className={formStyles.label} htmlFor={id}>
        {t('join.code.label')}
      </label>
      <div className={cn(styles.code, invalid && styles.invalid)}>
        <div className={styles.cells} aria-hidden="true">
          {cells.map(({ position, char }) => (
            <span
              key={position}
              className={cn(
                styles.cell,
                position === Math.min(value.length, ROOM_CODE_LENGTH - 1) && styles.active,
              )}
            >
              {char}
            </span>
          ))}
        </div>
        <input
          id={id}
          className={styles.codeInput}
          value={value}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the one thing to do on this screen (design guide §13.2)
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="text"
          enterKeyHint="go"
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(event) => {
            const code = normaliseRoomCodeInput(event.target.value).slice(0, ROOM_CODE_LENGTH);
            onChange(code);
            if (code.length === ROOM_CODE_LENGTH && code !== value) onComplete(code);
          }}
        />
      </div>
    </div>
  );
}
