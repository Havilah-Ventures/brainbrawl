'use client';

import { AVATARS, type AvatarId } from '@quizcrown/contracts';
import { Check, Lock } from 'lucide-react';
import { useId } from 'react';
import formStyles from '@/components/ui/form.module.css';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import styles from './entry.module.css';

interface AvatarPickerProps {
  value: AvatarId | null;
  taken: readonly AvatarId[];
  onChange: (id: AvatarId) => void;
}

/**
 * Choose a avatar (design guide §11, §13.3). Native radios: arrow keys move between free ones.
 * Taken avatars are greyed, locked and announced as taken, never shown by colour alone.
 */
export function AvatarPicker({ value, taken, onChange }: AvatarPickerProps) {
  const groupId = useId();
  const chosen = AVATARS.find((b) => b.id === value);
  return (
    <fieldset className="grid gap-3 border-0 p-0">
      <legend className={cn(formStyles.sectionLabel, 'mb-3 w-full')}>
        {t('setup.player.pick')}
        {chosen ? <b>{chosen.name}</b> : null}
      </legend>
      <div className={styles.picker}>
        {AVATARS.map((avatar) => {
          const isTaken = taken.includes(avatar.id);
          return (
            <label key={avatar.id} className={cn(styles.pick, isTaken && styles.taken)}>
              <input
                className={formStyles.srOnlyInput}
                type="radio"
                name={groupId}
                value={avatar.id}
                checked={value === avatar.id}
                disabled={isTaken}
                aria-label={isTaken ? t('setup.player.taken', { name: avatar.name }) : avatar.name}
                onChange={() => {
                  onChange(avatar.id);
                }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element -- fixed SVGs need no optimisation */}
              <img src={`/avatars/${avatar.id}.svg`} alt="" width={56} height={56} />
              {isTaken ? (
                <span className={styles.lock} aria-hidden="true">
                  <Lock />
                </span>
              ) : (
                <span className={styles.flag} aria-hidden="true">
                  <Check />
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
