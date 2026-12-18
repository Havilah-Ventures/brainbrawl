import { describe, expect, it } from 'vitest';
import { CLOCK_SAMPLES, ServerClock, addSample, offsetFrom } from './clock';

describe('offsetFrom', () => {
  it('is zero before any sample', () => {
    expect(offsetFrom([])).toBe(0);
  });

  it('assumes the server stamped the reply halfway through the trip', () => {
    // Sent at 1000, back at 1200; the server said 6100: halfway is 1100, so +5000.
    expect(offsetFrom([{ sentAt: 1000, receivedAt: 1200, serverNow: 6100 }])).toBe(5000);
  });

  it('trusts the fastest round trip', () => {
    const samples = [
      { sentAt: 0, receivedAt: 900, serverNow: 5900 }, // slow: says +5450
      { sentAt: 2000, receivedAt: 2040, serverNow: 7020 }, // fast: says +5000
      { sentAt: 4000, receivedAt: 4600, serverNow: 9000 }, // slow: says +4700
    ];
    expect(offsetFrom(samples)).toBe(5000);
  });

  it('works when the phone is ahead of the server', () => {
    expect(offsetFrom([{ sentAt: 10_000, receivedAt: 10_100, serverNow: 7050 }])).toBe(-3000);
  });
});

describe('addSample', () => {
  it(`keeps the last ${String(CLOCK_SAMPLES)}`, () => {
    let samples: ReturnType<typeof addSample> = [];
    for (let i = 0; i < 8; i++)
      samples = addSample(samples, { sentAt: i, receivedAt: i + 1, serverNow: i });
    expect(samples.map((s) => s.sentAt)).toEqual([3, 4, 5, 6, 7]);
  });

  it('ignores a reply that arrived before it was sent, or a missing server time', () => {
    expect(addSample([], { sentAt: 10, receivedAt: 5, serverNow: 1 })).toEqual([]);
    expect(addSample([], { sentAt: 1, receivedAt: 5, serverNow: Number.NaN })).toEqual([]);
  });
});

describe('ServerClock', () => {
  it('turns local time into estimated database time', () => {
    const clock = new ServerClock();
    expect(clock.now(1000)).toBe(1000);
    clock.record({ sentAt: 1000, receivedAt: 1100, serverNow: 3050 });
    expect(clock.offsetMs).toBe(2000);
    expect(clock.now(5000)).toBe(7000);
  });
});
