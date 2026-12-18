import { z } from 'zod';
import { BRAWLER_IDS } from './avatars.ts';

export { BRAWLERS, BRAWLER_IDS } from './avatars.ts';

export const BrawlerId = z.enum(BRAWLER_IDS);
export type BrawlerId = z.infer<typeof BrawlerId>;

/**
 * How a player looks (ADR-0008). The model already has room for `builder` and `upload`
 * (Phase 3); Phase 1 accepts presets only, so anything else is rejected here.
 */
export const Avatar = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('preset'), presetId: BrawlerId }),
]);
export type Avatar = z.infer<typeof Avatar>;
