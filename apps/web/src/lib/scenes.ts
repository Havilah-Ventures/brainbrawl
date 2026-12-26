import type { SceneId } from '@quizcrown/contracts';

/**
 * The scenes a host can pick today (ADR-0044), in the order the picker shows them. A scene joins
 * this list once its images are approved; the Crown Room is the default and always first.
 */
export const READY_SCENES: readonly SceneId[] = ['crownRoom'];

/** The room's scene: the Crown Room when none is set. */
export function sceneOf(settings: { scene?: SceneId | undefined }): SceneId {
  return settings.scene ?? 'crownRoom';
}
