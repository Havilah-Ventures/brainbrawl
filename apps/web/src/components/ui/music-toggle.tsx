'use client';

import { t } from '@/copy';
import { cn } from '@/lib/cn';
import { setMusicChoice } from '@/lib/sound';
import { useMusicOn, type MusicWhere } from '@/room/use-music';
import styles from './sound-toggle.module.css';

/**
 * Music on or off for this device (ADR-0044), beside the sound switch. Pressed means on. A note,
 * crossed out when off. `onToggled` records the switch (music_toggled).
 */
export function MusicToggle({
  where,
  onToggled,
  className,
}: {
  where: MusicWhere;
  onToggled?: (on: boolean) => void;
  className?: string;
}) {
  const on = useMusicOn(where);
  return (
    <button
      type="button"
      className={cn(styles.toggle, className)}
      aria-pressed={on}
      aria-label={t('music.label')}
      title={on ? t('music.on') : t('music.off')}
      data-testid="music-toggle"
      onClick={() => {
        setMusicChoice(!on, where.screenPaired ? where.roomId : undefined);
        onToggled?.(!on);
      }}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 17V5l10-2v12" />
        <circle cx="6.5" cy="17" r="2.5" />
        <circle cx="16.5" cy="15" r="2.5" />
        {on ? null : <path d="M3 3l18 18" />}
      </svg>
    </button>
  );
}
