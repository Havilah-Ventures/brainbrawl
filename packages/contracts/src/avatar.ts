import { z } from 'zod';
import { AVATAR_IDS } from './avatars.ts';

export { AVATARS, AVATAR_IDS } from './avatars.ts';

export const AvatarId = z.enum(AVATAR_IDS);
export type AvatarId = z.infer<typeof AvatarId>;

/**
 * How a player looks (ADR-0008). The model already has room for `builder` and `upload`
 * (Phase 3); Phase 1 accepts presets only, so anything else is rejected here.
 */
export const Avatar = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('preset'), presetId: AvatarId }),
]);
export type Avatar = z.infer<typeof Avatar>;
