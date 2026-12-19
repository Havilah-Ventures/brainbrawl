'use client';

import { Volume2, VolumeX } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import { setSoundOn, soundOn, subscribeSound } from '@/lib/sound';
import styles from './sound-toggle.module.css';

/** Sound on or off for this device (design guide §14). Pressed means on. */
export function SoundToggle({ compact = false }: { compact?: boolean }) {
  const on = useSyncExternalStore(subscribeSound, soundOn, () => true);
  const Icon = on ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      className={cn(styles.toggle, compact && styles.compact)}
      aria-pressed={on}
      aria-label={t('sound.label')}
      title={on ? t('sound.on') : t('sound.off')}
      onClick={() => {
        setSoundOn(!on);
      }}
    >
      <Icon aria-hidden="true" />
    </button>
  );
}
