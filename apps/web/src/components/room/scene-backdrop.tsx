'use client';

import type { SceneId } from '@quizcrown/contracts';
import { SCENE_IMAGES } from '@/lib/scenes';
import { useMounted } from '@/lib/use-mounted';
import styles from './scene-backdrop.module.css';

/**
 * The room's scene behind the lobby, the round intro and the podium (ADR-0044): the room alone,
 * without the crown, so nothing busy sits under the words; the crown has its own moment. Dimmed
 * so every text colour keeps its contrast (docs/design/scenes.json). Loads after the screen is
 * interactive and carries no meaning.
 */
export function SceneBackdrop({ scene }: { scene: SceneId }) {
  const mounted = useMounted();
  if (!mounted) return null;
  const { roomPhone, roomDesk } = SCENE_IMAGES[scene];
  return (
    <div className={styles.backdrop} aria-hidden="true" data-scene={scene}>
      <picture>
        <source media="(min-width: 1024px)" srcSet={roomDesk} />
        {/* eslint-disable-next-line @next/next/no-img-element -- one fixed picture; next/image's loader would weigh more */}
        <img
          src={roomPhone}
          alt=""
          width={780}
          height={1160}
          decoding="async"
          fetchPriority="low"
          className={styles.image}
        />
      </picture>
    </div>
  );
}
