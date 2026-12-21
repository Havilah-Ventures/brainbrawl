import { Referral } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import { inviteLink, referralFrom } from './invite';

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

describe('referralFrom', () => {
  it('reads how the page was reached', () => {
    expect(referralFrom('?via=room')).toBe('room');
    expect(referralFrom('?code=K7RX4M&via=qr')).toBe('qr');
  });

  it.each(['', '?via=', '?via=ad', '?via=ROOM'])('ignores %s', (search) => {
    expect(referralFrom(search)).toBeUndefined();
  });
});
