import { z } from 'zod';

// TV and big screen (ADR-0035, design guide §21). A screen pairs with a 4-digit code it shows, or
// with a one-time link the host's phone makes; the host's phone always decides.

export const SCREEN_CODE_PATTERN = /^[0-9]{4}$/;
export const ScreenCode = z.string().regex(SCREEN_CODE_PATTERN);
/** A pairing link's secret: 32 characters of base64url, after the `#`. */
export const ScreenLinkToken = z.string().regex(/^[A-Za-z0-9_-]{32}$/);

export const PairScreenInput = z.strictObject({ roomId: z.uuid(), code: ScreenCode });
export const ScreenLinkInput = z.strictObject({ roomId: z.uuid() });
export const RedeemScreenLinkInput = z.strictObject({ token: ScreenLinkToken });
export const UnpairScreenInput = z.strictObject({ roomId: z.uuid(), screenId: z.uuid() });
export const ButtonsOnlyInput = z.strictObject({ roomId: z.uuid(), on: z.boolean() });

/** The code a screen shows, and when it changes. */
export const ScreenCodeReply = z.strictObject({ code: ScreenCode, expiresAt: z.number() });
export type ScreenCodeReply = z.infer<typeof ScreenCodeReply>;
