import styles from './arena-backdrop.module.css';

/** The Nexus Arena behind every screen. Purely decorative, so it is hidden from assistive tech. */
export function ArenaBackdrop() {
  return <div className={styles.arena} aria-hidden="true" />;
}
