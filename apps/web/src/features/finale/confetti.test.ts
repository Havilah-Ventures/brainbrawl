import { describe, expect, it } from 'vitest';
import { confettiPieces } from './confetti-pieces';

describe('confettiPieces', () => {
  it('is the same burst every time, so every phone shows the same thing', () => {
    expect(confettiPieces(20)).toEqual(confettiPieces(20));
    expect(confettiPieces(20, 1)).not.toEqual(confettiPieces(20, 2));
  });

  it('keeps every piece on screen, short and small', () => {
    for (const p of confettiPieces(200)) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(100);
      expect(p.delay).toBeLessThanOrEqual(700);
      expect(p.duration).toBeGreaterThanOrEqual(2200);
      expect(p.duration).toBeLessThanOrEqual(3600);
      expect(Math.abs(p.drift)).toBeLessThanOrEqual(70);
      expect(p.width).toBeLessThanOrEqual(11);
    }
  });
});
