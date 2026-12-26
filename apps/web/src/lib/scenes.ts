import type { SceneId } from '@quizcrown/contracts';

/**
 * The scenes a host can pick (ADR-0044), in the order the picker shows them. The Crown Room is
 * the default and always first; each other scene joined once the owner approved its images.
 */
export const READY_SCENES: readonly SceneId[] = [
  'crownRoom',
  'library',
  'observatory',
  'nightGarden',
];

/**
 * Each scene's pictures (ADR-0044). The room alone, without the crown, fills the page behind the
 * lobby, the round intro and the podium: phone 780 × 1160 below 1024 px, desk 1800 × 1125 from
 * there. The crown on its stand, in that room, is the crown moment's picture (phone size).
 */
export const SCENE_IMAGES: Readonly<
  Record<SceneId, { roomPhone: string; roomDesk: string; crown: string }>
> = {
  crownRoom: {
    roomPhone: '/brand/scenes/crown-room/room-phone.webp',
    roomDesk: '/brand/scenes/crown-room/room-desk.webp',
    crown: '/brand/crown-room/scene-phone.webp',
  },
  library: {
    roomPhone: '/brand/scenes/library/room-phone.webp',
    roomDesk: '/brand/scenes/library/room-desk.webp',
    crown: '/brand/scenes/library/scene-phone.webp',
  },
  observatory: {
    roomPhone: '/brand/scenes/observatory/room-phone.webp',
    roomDesk: '/brand/scenes/observatory/room-desk.webp',
    crown: '/brand/scenes/observatory/scene-phone.webp',
  },
  nightGarden: {
    roomPhone: '/brand/scenes/night-garden/room-phone.webp',
    roomDesk: '/brand/scenes/night-garden/room-desk.webp',
    crown: '/brand/scenes/night-garden/scene-phone.webp',
  },
};

/** The room's scene: the Crown Room when none is set. */
export function sceneOf(settings: { scene?: SceneId | undefined }): SceneId {
  return settings.scene ?? 'crownRoom';
}

/** The moments a room shows its scene behind the screen (ADR-0044); questions and reveals stay plain. */
export type SceneMoment =
  | { kind: 'lobby' | 'nextGame' | 'late' }
  | { kind: 'round'; beat: string }
  | { kind: 'result' }
  | { kind: 'finale'; beat: string };

export function showsScene(stage: SceneMoment | null): boolean {
  if (
    stage === null ||
    stage.kind === 'lobby' ||
    stage.kind === 'late' ||
    stage.kind === 'nextGame'
  )
    return true;
  if (stage.kind === 'round') return stage.beat === 'waiting' || stage.beat === 'intro';
  if (stage.kind === 'finale') return stage.beat === 'podium';
  return false;
}
