import type { RoomSnapshot } from '@quizcrown/contracts';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import styles from './game.module.css';

export type Player = RoomSnapshot['players'][number];

/** One pip per question: done, now, to come (design guide §13.6). */
export function Pips({
  total,
  done,
  now,
  label,
}: {
  total: number;
  done: number;
  now?: number;
  label: string;
}) {
  return (
    <div className={styles.pips} role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <i
          key={`pip-${String(i)}`}
          className={cn(i < done && styles.done, i + 1 === now && styles.now)}
        />
      ))}
    </div>
  );
}

/** Players by id, for names and avatars on every screen. */
export function playerMap(snapshot: RoomSnapshot): Map<string, Player> {
  return new Map(snapshot.players.map((p) => [p.id, p]));
}

export function myScore(snapshot: RoomSnapshot): number {
  const me = snapshot.me?.playerId;
  return snapshot.game?.standings.find((s) => s.playerId === me)?.score ?? 0;
}

export const SLOTS = ['a', 'b', 'c', 'd'] as const;

export function secondsUntil(at: number, now: number): number {
  return Math.max(0, Math.ceil((at - now) / 1000));
}

export function answerLabel(slot: number, text: string, extra?: string): string {
  const base = t('question.answerLabel', { letter: (SLOTS[slot] ?? 'a').toUpperCase(), text });
  return extra ? `${base}, ${extra}` : base;
}

/** The host's Next on a reveal or the standings (ADR-0034); the player's own in solo. */
export interface NextControl {
  onNext: () => void;
  busy: boolean;
}

export function NextButton({ next, solo = false }: { next: NextControl; solo?: boolean }) {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={next.onNext}
      disabled={next.busy}
      aria-busy={next.busy}
      aria-label={solo ? t('game.next.solo') : t('game.next.label')}
    >
      {t('game.next')}
      <ArrowRight aria-hidden="true" />
    </Button>
  );
}
