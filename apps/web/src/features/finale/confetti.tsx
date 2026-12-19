import type { CSSProperties } from 'react';
import { confettiPieces } from './confetti-pieces';
import styles from './finale.module.css';

const PIECES = confettiPieces(72);

/** Falls once, when the champion's pedestal rises (`--first-at` on the screen). Off with reduced motion. */
export function Confetti() {
  return (
    <div className={styles.confetti} aria-hidden="true">
      {PIECES.map((p, i) => (
        <i
          key={`piece-${String(i)}`}
          style={
            {
              '--x': `${String(p.x)}%`,
              '--d': `${String(p.delay)}ms`,
              '--dur': `${String(p.duration)}ms`,
              '--drift': `${String(p.drift)}px`,
              '--spin': `${String(p.spin)}deg`,
              '--w': `${String(p.width)}px`,
              '--h': `${String(p.round ? p.width : p.height)}px`,
              '--r': p.round ? '50%' : '2px',
              '--c': p.colour,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
