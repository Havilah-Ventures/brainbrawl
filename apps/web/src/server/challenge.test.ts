import { describe, expect, it } from 'vitest';
import { readChallenge, signChallenge } from './challenge';
import { hashIp } from './rate-limit';

const SECRET = hashFor('a-test-secret-that-is-long-enough-to-count');

/** The command context's keyed hash, as the server builds it. */
function hashFor(secret: string) {
  return (value: string) => hashIp(value, secret);
}

describe('challenge tokens', () => {
  it('round-trips a date and a score, and nothing else', () => {
    const token = signChallenge({ date: '2026-12-22', score: 6 }, SECRET);
    expect(token).toMatch(/^20261222-6-[\w-]{16}$/);
    expect(readChallenge(token, SECRET)).toEqual({ date: '2026-12-22', score: 6 });
  });

  it('drops a changed score, date or signature', () => {
    const token = signChallenge({ date: '2026-12-22', score: 2 }, SECRET);
    expect(readChallenge(token.replace('-2-', '-7-'), SECRET)).toBeNull();
    expect(readChallenge(token.replace('20261222', '20261223'), SECRET)).toBeNull();
    expect(readChallenge(`${token.slice(0, -1)}x`, SECRET)).toBeNull();
  });

  it('drops a token signed with another secret', () => {
    const token = signChallenge(
      { date: '2026-12-22', score: 5 },
      hashFor('another-secret-entirely-long-enough'),
    );
    expect(readChallenge(token, SECRET)).toBeNull();
  });

  it('drops anything that is not a token', () => {
    for (const bad of [
      null,
      undefined,
      '',
      'hello',
      '20261322-5-abcdefghijklmnop',
      'x'.repeat(80),
    ]) {
      expect(readChallenge(bad, SECRET)).toBeNull();
    }
    // A real-looking date that doesn't exist, even correctly signed.
    expect(
      readChallenge(signChallenge({ date: '2026-02-30', score: 1 }, SECRET), SECRET),
    ).toBeNull();
  });
});
