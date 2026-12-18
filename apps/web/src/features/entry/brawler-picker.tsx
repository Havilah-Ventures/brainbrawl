'use client';

import { BRAWLERS, type BrawlerId } from '@brainbrawl/contracts';
import { Check, Lock } from 'lucide-react';
import { useId } from 'react';
import formStyles from '@/components/ui/form.module.css';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import styles from './entry.module.css';

interface BrawlerPickerProps {
  value: BrawlerId | null;
  taken: readonly BrawlerId[];
  onChange: (id: BrawlerId) => void;
}

/**
 * Choose a Brawler (design guide §11, §13.3). Native radios: arrow keys move between free ones.
 * Taken Brawlers are greyed, locked and announced as taken, never shown by colour alone.
 */
export function BrawlerPicker({ value, taken, onChange }: BrawlerPickerProps) {
  const groupId = useId();
  const chosen = BRAWLERS.find((b) => b.id === value);
  return (
    <fieldset className="grid gap-3 border-0 p-0">
      <legend className={cn(formStyles.sectionLabel, 'mb-3 w-full')}>
        {t('setup.player.pick')}
        {chosen ? <b>{chosen.name}</b> : null}
      </legend>
      <div className={styles.picker}>
        {BRAWLERS.map((brawler) => {
          const isTaken = taken.includes(brawler.id);
          return (
            <label key={brawler.id} className={cn(styles.pick, isTaken && styles.taken)}>
              <input
                className={formStyles.srOnlyInput}
                type="radio"
                name={groupId}
                value={brawler.id}
                checked={value === brawler.id}
                disabled={isTaken}
                aria-label={
                  isTaken ? t('setup.player.taken', { name: brawler.name }) : brawler.name
                }
                onChange={() => {
                  onChange(brawler.id);
                }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element -- fixed SVGs need no optimisation */}
              <img src={`/avatars/${brawler.id}.svg`} alt="" width={56} height={56} />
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
