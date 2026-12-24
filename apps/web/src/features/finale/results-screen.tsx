import dynamic from 'next/dynamic';
import type { CommandResult, GameSettings, RoomSnapshot } from '@quizcrown/contracts';
import { Crown, Hand, LogOut, Settings2, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { t } from '@/copy';
import { errorText } from '@/features/entry/error-text';
import wide from '@/room/wide.module.css';
import gameStyles from '@/features/game/game.module.css';
import { playerMap } from '@/features/game/parts';
import { HostSetup } from '@/features/host/host-setup';
import {
  leaveRoomAction,
  startGameAction,
  updateSettingsAction,
  voteRematchAction,
} from '@/features/lobby/actions';
import { cn } from '@/lib/cn';
import { formatPlace, formatPoints } from '@/lib/format';
import { RESULTS_TOP, reactionFor } from '@/room/finale-view';
import { type ShareCardContent, shareCardContent } from '@/room/share-card';
import type { SettingsOptions } from '@/server/ruleset';
import { useCrownMoment } from '@/features/crown/use-crown-moment';
import { FeedbackCard } from './feedback-card';
import styles from './finale.module.css';
import { drawShareCard, shareCard } from './share-card-canvas';

// Only crew members' and crown matches' results load it.
const ResultsCrew = dynamic(() =>
  import('@/features/crown/results-crew').then((m) => m.ResultsCrew),
);

interface ResultsScreenProps {
  snapshot: RoomSnapshot;
  options: SettingsOptions;
  /** The Daily is on: a guest's next step after their own room (design guide §16). */
  daily: boolean;
  /** Crews are on (ADR-0033): a quick game offers to keep the group (design guide §20, C3). */
  crews?: boolean;
  showToast: (text: string, tone?: 'info' | 'error') => void;
  onLeft: () => void;
}

/** Screen 13: your result, the final standings, and the rematch vote (the Phase 1 metric). */
export function ResultsScreen({
  snapshot,
  options,
  daily,
  crews = false,
  showToast,
  onLeft,
}: ResultsScreenProps) {
  const [busy, setBusy] = useState(false);
  const [voted, setVoted] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [editing, setEditing] = useState<GameSettings | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const roomId = snapshot.room.id;
  const game = snapshot.game;
  const standings = game?.standings ?? [];
  const players = playerMap(snapshot);
  const meId = snapshot.me?.playerId ?? '';
  const isHost = snapshot.me?.isHost ?? false;
  const mine = standings.find((s) => s.playerId === meId);
  const me = players.get(meId);
  const votes = game?.rematchVotes ?? [];
  const inForRematch = voted || votes.includes(meId);
  const host = players.get(snapshot.room.hostPlayerId ?? '');
  const shown = showAll ? standings : standings.slice(0, RESULTS_TOP);
  const card = useMemo(() => shareCardContent(snapshot), [snapshot]);
  // After a steal, the rematch names who lost the crown (design guide §20, C9).
  const moment = useCrownMoment(snapshot.room.crown?.counts && game ? game.id : null);
  const robbed = moment?.kind === 'stolen' ? moment : null;

  // Draw the card ahead of the tap: the share sheet must open soon after it.
  useEffect(() => {
    if (card) void renderCard(card).catch(() => undefined);
  }, [card]);

  async function share(content: ShareCardContent) {
    setSharing(true);
    try {
      await shareCard(await renderCard(content), content, t('share.title'));
    } catch {
      showToast(t('final.shareFailed'), 'error');
    } finally {
      setSharing(false);
    }
  }

  async function run(action: () => Promise<CommandResult<unknown>>): Promise<boolean> {
    setBusy(true);
    try {
      const result = await action();
      if (!result.ok) showToast(errorText(result.error), 'error');
      return result.ok;
    } catch {
      showToast(t('state.error.title'), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <HostSetup
        options={options}
        value={editing}
        onChange={setEditing}
        busy={busy}
        error={editError}
        submitLabel={t('setup.host.save')}
        onBack={() => {
          setEditing(null);
        }}
        onSubmit={() => {
          setEditError(null);
          setBusy(true);
          updateSettingsAction({ roomId, settings: editing })
            .then((result) => {
              if (result.ok) setEditing(null);
              else setEditError(errorText(result.error));
            })
            .catch(() => {
              setEditError(t('state.error.title'));
            })
            .finally(() => {
              setBusy(false);
            });
        }}
      />
    );
  }

  return (
    <div className={cn(styles.screen, wide.wide)}>
      <h1 className="sr-only">{t('final.title')}</h1>
      <div className={wide.main}>
        {mine && me ? (
          <section className={styles.youCard} aria-label={t('final.title')}>
            <AvatarPortrait id={me.avatar.presetId} size={64} you decorative />
            <div>
              <p className={styles.placeLine}>
                <span>{formatPlace(mine.rank)}</span> {t('final.of', { n: standings.length })}
              </p>
              <p className="text-text-secondary text-sm">{reactionText(snapshot, meId)}</p>
            </div>
            <dl className={styles.stats}>
              <div>
                <dt>{t('final.stats.points')}</dt>
                <dd>{formatPoints(mine.score)}</dd>
              </div>
              <div>
                <dt>{t('final.stats.correct')}</dt>
                <dd>
                  {t('final.stats.correctValue', {
                    n: mine.rightAnswers,
                    total: game?.questionCount ?? 0,
                  })}
                </dd>
              </div>
              <div>
                <dt>{t('final.stats.streak')}</dt>
                <dd>{mine.bestStreak}</dd>
              </div>
            </dl>
          </section>
        ) : (
          <p className="text-text-secondary text-center">{t('final.sitOut')}</p>
        )}

        {/* B6 and ADR-0028: Rematch first, above the standings and the rating. */}
        <div className={styles.bottom}>
          <div className={styles.meter} role="status">
            {votes.length > 0 ? (
              <span className={styles.stack} aria-hidden="true">
                {votes.slice(0, 5).map((id) => {
                  const voter = players.get(id);
                  return voter ? (
                    <AvatarPortrait key={id} id={voter.avatar.presetId} size={26} decorative />
                  ) : null;
                })}
              </span>
            ) : null}
            <span>
              {votes.length === 0
                ? t('final.rematch.none')
                : votes.length === 1
                  ? t('final.rematch.meterOne', { n: 1 })
                  : t('final.rematch.meterMany', { n: votes.length })}
            </span>
          </div>

          {isHost ? (
            <>
              <Button
                type="button"
                size="lg"
                block
                disabled={busy}
                onClick={() => {
                  void run(() => startGameAction({ roomId }));
                }}
              >
                {robbed?.previousIsMe
                  ? t('final.rematch.takeBackStart', { n: votes.length })
                  : robbed?.previous
                    ? t('final.rematch.wantsBackStart', {
                        holder: robbed.previous.nickname,
                        n: votes.length,
                      })
                    : t('final.rematch.start', { n: votes.length })}
              </Button>
              <Button
                type="button"
                variant="secondary"
                block
                disabled={busy}
                onClick={() => {
                  setEditError(null);
                  setEditing(snapshot.room.settings);
                }}
              >
                <Settings2 aria-hidden="true" />
                {t('final.rematch.settings')}
              </Button>
            </>
          ) : mine ? (
            inForRematch ? (
              <p className="text-center font-semibold" role="status">
                {t('final.rematch.voted')}
              </p>
            ) : (
              <Button
                type="button"
                size="lg"
                block
                disabled={busy}
                onClick={() => {
                  setVoted(true);
                  void run(() => voteRematchAction({ roomId })).then((ok) => {
                    if (!ok) setVoted(false);
                  });
                }}
              >
                <Hand aria-hidden="true" />
                {robbed?.previousIsMe
                  ? t('final.rematch.takeBack')
                  : robbed?.previous
                    ? t('final.rematch.wantsBack', { holder: robbed.previous.nickname })
                    : t('final.rematch.vote')}
              </Button>
            )
          ) : null}
          {!isHost && host ? (
            <p className="text-text-secondary text-center text-sm">
              {t('final.rematch.waiting', { host: host.nickname })}
            </p>
          ) : null}

          {/* The crew's part, after Rematch (ADR-0028's order stays): C3 and C9. */}
          {snapshot.room.crown || (crews && !snapshot.room.solo) ? (
            <ResultsCrew snapshot={snapshot} showToast={showToast} />
          ) : null}

          {/* Every room recruits (ADR-0028): a guest can host their own game in two taps. */}
          {!isHost ? (
            <Button asChild variant="secondary" block>
              <Link href="/host?via=room">
                <Crown aria-hidden="true" />
                {t('final.hostOwn')}
              </Link>
            </Button>
          ) : null}
          {!isHost && daily ? (
            <Button asChild variant="ghost" block>
              <Link href="/daily">{t('home.daily.play')}</Link>
            </Button>
          ) : null}

          <div className={card ? styles.pair : undefined}>
            {card ? (
              <Button
                type="button"
                variant="secondary"
                block
                disabled={sharing}
                onClick={() => {
                  void share(card);
                }}
              >
                <Share2 aria-hidden="true" />
                {t('final.share')}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              block
              onClick={() => {
                setLeaving(true);
              }}
            >
              <LogOut aria-hidden="true" />
              {t('final.leave')}
            </Button>
          </div>
          <Link className={styles.newsLink} href="/news?from=results">
            {t('final.news')}
          </Link>
        </div>
      </div>
      <div className={wide.side}>
        <h2 className={styles.sectionLabel} id="final-standings">
          {t('final.standings')}
        </h2>
        <ol className={gameStyles.board} aria-labelledby="final-standings">
          {shown.map((s) => {
            const player = players.get(s.playerId);
            if (!player) return null;
            const you = s.playerId === meId;
            return (
              <li
                key={s.playerId}
                className={cn(
                  gameStyles.row,
                  styles.finalRow,
                  you && gameStyles.isYou,
                  s.rank === 1 && gameStyles.isFirst,
                )}
              >
                <span className={gameStyles.rank}>{s.rank}</span>
                <AvatarPortrait id={player.avatar.presetId} size={40} you={you} decorative />
                <span className={gameStyles.name}>
                  {you ? t('board.you', { name: player.nickname }) : player.nickname}
                </span>
                <span className={gameStyles.rowScore}>{formatPoints(s.score)}</span>
              </li>
            );
          })}
        </ol>
        {standings.length > RESULTS_TOP ? (
          <button
            type="button"
            className={styles.more}
            aria-expanded={showAll}
            onClick={() => {
              setShowAll(!showAll);
            }}
          >
            {showAll
              ? t('final.showTop', { n: RESULTS_TOP })
              : t('final.seeAll', { n: standings.length })}
          </button>
        ) : null}

        {mine && game ? (
          <FeedbackCard
            key={game.id}
            gameId={game.id}
            questions={(game.final?.questions ?? []).map((q) => ({
              no: q.no,
              text: q.text,
              target: { kind: 'round', roundId: q.roundId },
            }))}
            showToast={showToast}
          />
        ) : null}
      </div>

      <ConfirmDialog
        open={leaving}
        title={t('lobby.leave.title')}
        body={t('lobby.leave.body')}
        cancelLabel={t('lobby.leave.cancel')}
        confirmLabel={t('lobby.leave.confirm')}
        busy={busy}
        onCancel={() => {
          setLeaving(false);
        }}
        onConfirm={() => {
          void run(() => leaveRoomAction({ roomId })).then((ok) => {
            setLeaving(false);
            if (ok) onLeft();
          });
        }}
      />
    </div>
  );
}

/** One drawing per card: the tap reuses the one made when the screen opened. */
let drawn: { key: string; png: Promise<Blob> } | null = null;

function renderCard(card: ShareCardContent): Promise<Blob> {
  const key = JSON.stringify(card);
  if (drawn?.key !== key) {
    const png = drawShareCard(card);
    drawn = { key, png };
    png.catch(() => {
      if (drawn?.png === png) drawn = null; // a failed drawing is tried again on the tap
    });
  }
  return drawn.png;
}

function reactionText(snapshot: RoomSnapshot, meId: string): string {
  const reaction = reactionFor(snapshot.game?.standings ?? [], meId);
  if (reaction.kind === 'win') return t('final.react.win');
  if (reaction.kind === 'close') {
    const name = snapshot.players.find((p) => p.id === reaction.leaderId)?.nickname ?? '';
    return t('final.react.close', { gap: formatPoints(reaction.gap), name });
  }
  return t('final.react.other');
}
