// The confetti's pieces, kept apart from the component so they can be tested without a DOM.

/** The arena's confetti colours (design guide §8, "sparks-purple-cyan"), with gold for the crown. */
const COLOURS = [
  'var(--qc-color-purple-400)',
  'var(--qc-semantic-accent-electric)',
  'var(--qc-semantic-accent-highlight)',
  '#ffffff',
] as const;

export interface ConfettiPiece {
  /** Across the screen, in %. */
  x: number;
  /** After the champion rises, in ms. */
  delay: number;
  duration: number;
  /** Sideways drift while falling, in px. */
  drift: number;
  /** Turns while falling, in degrees. */
  spin: number;
  width: number;
  height: number;
  round: boolean;
  colour: (typeof COLOURS)[number];
}

/**
 * The same burst on every phone: a small seeded generator, so the pieces don't depend on
 * chance and the layout never shifts between renders.
 */
export function confettiPieces(count: number, seed = 7): ConfettiPiece[] {
  let state = seed;
  const next = () => {
    // mulberry32
    state = (state + 0x6d2b79f5) | 0;
    let r = Math.imul(state ^ (state >>> 15), 1 | state);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    x: Math.round(next() * 1000) / 10,
    delay: Math.round(next() * 700),
    duration: 2200 + Math.round(next() * 1400),
    drift: Math.round((next() - 0.5) * 140),
    spin: 360 + Math.round(next() * 900),
    width: 6 + Math.round(next() * 5),
    height: 9 + Math.round(next() * 8),
    round: next() < 0.3,
    colour: COLOURS[Math.floor(next() * COLOURS.length)] ?? COLOURS[0],
  }));
}
