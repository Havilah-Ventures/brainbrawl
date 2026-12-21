import { describe, expect, it } from 'vitest';
import { canonicalRedirect } from './canonical';

const SITE = 'https://quizcrown.vercel.app';

describe('canonicalRedirect', () => {
  it('sends another host to the same path and query on the public address', () => {
    const to = canonicalRedirect(
      new URL('https://old-address.vercel.app/join/K7RX4M?via=qr'),
      SITE,
    );
    expect(to?.href).toBe('https://quizcrown.vercel.app/join/K7RX4M?via=qr');
  });

  it('leaves the public address alone', () => {
    expect(canonicalRedirect(new URL('https://quizcrown.vercel.app/r/K7RX4M'), SITE)).toBeNull();
  });

  it('does nothing when there is no public address (previews, development)', () => {
    expect(canonicalRedirect(new URL('http://localhost:3000/'), null)).toBeNull();
  });
});
