import { describe, expect, it } from 'vitest';
import { PairScreenInput, RedeemScreenLinkInput, ScreenCode } from '../src';

const roomId = '9f1c2c55-3d2a-4c1e-8a57-0b6f6d3f9e11';

describe('screen pairing (ADR-0035)', () => {
  it('takes a code of exactly 4 digits', () => {
    expect(ScreenCode.safeParse('0481').success).toBe(true);
    expect(ScreenCode.safeParse('481').success).toBe(false);
    expect(ScreenCode.safeParse('48a1').success).toBe(false);
    expect(PairScreenInput.safeParse({ roomId, code: '4817' }).success).toBe(true);
  });

  it("takes a link's secret of 32 base64url characters only", () => {
    expect(RedeemScreenLinkInput.safeParse({ token: 'a'.repeat(32) }).success).toBe(true);
    expect(RedeemScreenLinkInput.safeParse({ token: 'a'.repeat(31) }).success).toBe(false);
    expect(RedeemScreenLinkInput.safeParse({ token: `${'a'.repeat(31)}/` }).success).toBe(false);
  });
});
