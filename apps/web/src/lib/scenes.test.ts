import { SceneId } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import { READY_SCENES, SCENE_IMAGES, sceneOf, showsScene } from './scenes';

describe('scenes (ADR-0044)', () => {
  it('offers every scene, the Crown Room first', () => {
    expect(READY_SCENES[0]).toBe('crownRoom');
    expect([...READY_SCENES].sort()).toEqual([...SceneId.options].sort());
  });

  it('has the room at both sizes and the crown in it for every scene', () => {
    for (const id of SceneId.options) {
      expect(SCENE_IMAGES[id].roomPhone).toMatch(/room-phone\.webp$/);
      expect(SCENE_IMAGES[id].roomDesk).toMatch(/room-desk\.webp$/);
      expect(SCENE_IMAGES[id].crown).toMatch(/scene-phone\.webp$/);
    }
  });

  it('falls back to the Crown Room', () => {
    expect(sceneOf({})).toBe('crownRoom');
    expect(sceneOf({ scene: 'observatory' })).toBe('observatory');
  });

  it('shows the scene in the lobby, the round intro and the podium only', () => {
    expect(showsScene(null)).toBe(true);
    expect(showsScene({ kind: 'lobby' })).toBe(true);
    expect(showsScene({ kind: 'round', beat: 'waiting' })).toBe(true);
    expect(showsScene({ kind: 'round', beat: 'intro' })).toBe(true);
    expect(showsScene({ kind: 'finale', beat: 'podium' })).toBe(true);
    // Questions, reveals and standings stay plain, so nothing competes with the answers.
    expect(showsScene({ kind: 'round', beat: 'question' })).toBe(false);
    expect(showsScene({ kind: 'round', beat: 'timesUp' })).toBe(false);
    expect(showsScene({ kind: 'result' })).toBe(false);
    // The crown moment draws its own scene; awards and results stay plain.
    expect(showsScene({ kind: 'finale', beat: 'crown' })).toBe(false);
    expect(showsScene({ kind: 'finale', beat: 'awards' })).toBe(false);
    expect(showsScene({ kind: 'finale', beat: 'results' })).toBe(false);
    // Waiting to join a game in play: still the lobby's room.
    expect(showsScene({ kind: 'late' })).toBe(true);
  });
});
