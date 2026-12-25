import type { RoomSnapshot } from '@quizcrown/contracts';
import { t } from '@/copy';
import { CATEGORIES } from '@/features/host/categories';
import { formatPlace, formatPoints } from '@/lib/format';
import { RESULTS_TOP } from './finale-view';

// What the share card says (design guide §13): pure, so it's tested without a canvas. Nicknames
// and scores only (ADR-0009; names only in the crown room, ADR-0043): no room code, no date,
// nothing else about anyone.

export interface ShareCardRow {
  rank: number;
  nickname: string;
  score: string;
  /** The sharer's row, marked "You" in words. */
  isMe: boolean;
}

export interface ShareCardContent {
  championLabel: string;
  champions: { nickname: string }[];
  championPoints: string;
  /** The top 4, plus the sharer's own row after them when they placed lower. */
  rows: ShareCardRow[];
  /** "10 questions · Music, Sports", and a shorter form for when that doesn't fit. */
  details: { full: string; short: string };
  tagline: string;
  alt: string;
  fileName: string;
}

/** The card for a finished game, or null when there's nothing to show yet. */
export function shareCardContent(snapshot: RoomSnapshot): ShareCardContent | null {
  const game = snapshot.game;
  if (game?.status !== 'finished') return null;
  const players = new Map(snapshot.players.map((p) => [p.id, p]));
  const meId = snapshot.me?.playerId;

  const placed = game.standings.flatMap((s) => {
    const player = players.get(s.playerId);
    if (!player) return [];
    return [
      {
        rank: s.rank,
        nickname: player.nickname,
        points: s.score,
        score: formatPoints(s.score),
        isMe: s.playerId === meId,
      },
    ];
  });
  const leaders = placed.filter((p) => p.rank === 1);
  const top = leaders[0];
  if (!top) return null;

  const shown = placed.slice(0, RESULTS_TOP);
  const mine = placed.find((p) => p.isMe);
  if (mine && !shown.includes(mine)) shown.push(mine);

  const questions = t('share.questions', { n: game.questionCount });
  const names = CATEGORIES.filter((c) => game.categories.includes(c.id)).map((c) => t(c.label));
  const categories =
    names.length === 1 ? (names[0] ?? '') : t('share.categories', { n: names.length });

  return {
    championLabel: leaders.length > 1 ? t('share.champions') : t('share.champion'),
    champions: leaders.map((p) => ({ nickname: p.nickname })),
    championPoints: t('share.points', { points: top.score }),
    rows: shown.map(({ rank, nickname, score, isMe }) => ({ rank, nickname, score, isMe })),
    details: {
      full: `${questions} · ${names.join(', ')}`,
      short: `${questions} · ${categories}`,
    },
    tagline: t('app.tagline'),
    alt: t('share.alt', {
      rows: shown
        .map((p) =>
          t('share.altRow', { place: formatPlace(p.rank), name: p.nickname, points: p.score }),
        )
        .join('; '),
    }),
    fileName: t('share.fileName'),
  };
}
