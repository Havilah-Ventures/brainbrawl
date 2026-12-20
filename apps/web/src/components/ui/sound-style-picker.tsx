'use client';

import { useSyncExternalStore } from 'react';
import { t } from '@/copy';
import { SOUND_STYLES, setSoundStyle, soundStyle, subscribeSound } from '@/lib/sound';
import { Segmented } from './segmented';

const OPTIONS = SOUND_STYLES.map((style) => ({ value: style, label: t(`sound.style.${style}`) }));

/** Classic, Arcade or Soft, for this device (design guide §14). Choosing one plays a sample. */
export function SoundStylePicker() {
  const style = useSyncExternalStore(subscribeSound, soundStyle, () => 'classic' as const);
  return (
    <Segmented label={t('sound.style')} options={OPTIONS} value={style} onChange={setSoundStyle} />
  );
}
