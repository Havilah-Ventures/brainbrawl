import { Referral } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import { inviteLink } from './invite';

describe('inviteLink', () => {
  it('marks the link with how it was passed on', () => {
    expect(inviteLink('https://quizcrown.vercel.app', 'K7RX4M', 'qr')).toBe(
      'https://quizcrown.vercel.app/join/K7RX4M?via=qr',
    );
  });

  it('uses only values the join command accepts', () => {
    for (const via of Referral.options) {
      const url = new URL(inviteLink('https://quizcrown.vercel.app', 'K7RX4M', via));
      expect(Referral.safeParse(url.searchParams.get('via')).success).toBe(true);
    }
  });
});
