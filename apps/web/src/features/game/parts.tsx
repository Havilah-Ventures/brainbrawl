import type { RoomSnapshot } from '@quizcrown/contracts';
import { t } from '@/copy';

export type Player = RoomSnapshot['players'][number];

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
